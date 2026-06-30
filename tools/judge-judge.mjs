#!/usr/bin/env node
// Judge-Judge: Meta-evaluation of LLM judge consistency and discrimination.
// Generates control transcripts, creates corrupted variants, and measures
// whether judges can tell the difference.
// Usage: node tools/judge-judge.mjs [--vessels N] [--arcs N]

import { readFileSync, writeFileSync, existsSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');

// ============================================================
// ENV + PROVIDERS (from narrative-judge.mjs)
// ============================================================
const envPath = join(ROOT, '.env');
if (!existsSync(envPath)) {
  console.error('Missing .env file. Create one with DEEPINFRA_API_KEY');
  process.exit(1);
}
const envVars = Object.fromEntries(
  readFileSync(envPath, 'utf8').split('\n')
    .filter(l => l.includes('=') && !l.startsWith('#'))
    .map(l => { const i = l.indexOf('='); return [l.slice(0, i).trim(), l.slice(i + 1).trim()]; })
);

const PROVIDERS = {};
if (envVars.DEEPINFRA_API_KEY) {
  PROVIDERS.deepinfra = {
    url: 'https://api.deepinfra.com/v1/openai/chat/completions',
    key: envVars.DEEPINFRA_API_KEY,
  };
}
if (envVars.OPENROUTER_API_KEY) {
  PROVIDERS.openrouter = {
    url: 'https://openrouter.ai/api/v1/chat/completions',
    key: envVars.OPENROUTER_API_KEY,
  };
}
if (Object.keys(PROVIDERS).length === 0) {
  console.error('No API keys found.');
  process.exit(1);
}

const JUDGE_MODELS = PROVIDERS.deepinfra ? [
  { id: 'meta-llama/Llama-4-Maverick-17B-128E-Instruct-FP8', provider: 'deepinfra', label: 'Llama 4 Maverick' },
  { id: 'deepseek-ai/DeepSeek-V3.2', provider: 'deepinfra', label: 'DeepSeek V3.2' },
  { id: 'moonshotai/Kimi-K2.5', provider: 'deepinfra', label: 'Kimi K2.5' },
  { id: 'openai/gpt-oss-120b', provider: 'deepinfra', label: 'GPT-OSS 120B' },
  { id: 'Qwen/Qwen3-235B-A22B-Instruct-2507', provider: 'deepinfra', label: 'Qwen3 235B' },
] : [
  ...(PROVIDERS.openrouter ? [
    { id: 'qwen/qwen3-coder:free', provider: 'openrouter', label: 'Qwen3 Coder 480B (OR)' },
  ] : []),
];

// ============================================================
// EXTRACT GAME DATA
// ============================================================
// === REAL-ENGINE SIMULATION (redesign #3) ===
import { generateTranscripts } from './sim.mjs';
import { CULTURES, CULTURE_KEYS, pick } from '../data/index.js';
async function llmCall(modelObj, messages, temperature = 0.3, maxRetries = 5) {
  const provider = PROVIDERS[modelObj.provider];
  if (!provider) throw new Error(`No API key for provider: ${modelObj.provider}`);
  const headers = { 'Content-Type': 'application/json', 'Authorization': `Bearer ${provider.key}` };
  if (modelObj.provider === 'openrouter') {
    headers['HTTP-Referer'] = 'https://signal.vuvko.net';
    headers['X-Title'] = 'Signal Lost Judge-Judge';
  }
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const resp = await fetch(provider.url, {
        method: 'POST', headers,
        body: JSON.stringify({ model: modelObj.id, messages, temperature, max_tokens: 8000 }),
      });
      if (resp.status === 429 || resp.status === 503) {
        const wait = Math.min(2000 * Math.pow(2, attempt), 30000);
        if (attempt < maxRetries) { process.stdout.write(`[retry ${attempt + 1} in ${(wait/1000).toFixed(0)}s] `); await new Promise(r => setTimeout(r, wait)); continue; }
      }
      if (!resp.ok) throw new Error(`API error ${resp.status}: ${await resp.text()}`);
      const data = await resp.json();
      return data.choices[0].message.content;
    } catch (e) {
      if (attempt < maxRetries && (e.message.includes('429') || e.message.includes('503') || e.message.includes('fetch'))) {
        const wait = Math.min(2000 * Math.pow(2, attempt), 30000);
        process.stdout.write(`[retry ${attempt + 1}] `);
        await new Promise(r => setTimeout(r, wait));
        continue;
      }
      throw e;
    }
  }
}

function parseJudgeResponse(raw, label) {
  const cleaned = raw.replace(/<think>[\s\S]*?<\/think>/g, '').trim();
  const jsonMatch = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/) || [null, cleaned];
  let text = jsonMatch[1] || cleaned;
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start === -1 || end === -1) throw new Error('No JSON object found');
  text = text.slice(start, end + 1);
  text = text.replace(/,(\s*[}\]])/g, '$1').replace(/\n\s*\n/g, '\n');
  try { return JSON.parse(text); }
  catch {
    text = text.replace(/[\x00-\x1f]+/g, ' ');
    return JSON.parse(text);
  }
}

// ============================================================
// CORRUPTION FUNCTIONS
// ============================================================
const CRITERIA = ['narrative_coherence','scene_quality','cultural_voice','variety_across_arcs','variety_across_vessels','template_quality','loot_progression','global_events','tone_consistency','engagement'];

// Culture swap: replace voice markers of one culture with another's
function corruptCultureSwap(transcriptText) {
  let text = transcriptText;
  // Determinist markers → Swarm markers
  text = text.replace(/\bSTATUS: (NOMINAL|DEGRADED|CRITICAL)\b/g, () => `Swarm: ${randInt(40, 2000)} units concur`);
  text = text.replace(/\bACTION: (PROCEED|HOLD|REROUTE)\b/g, () => `Swarm: ${randInt(100, 1500)} nodes aligned`);
  text = text.replace(/\bPRIOTITY: (HIGH|MANDATORY)\b/g, () => `Confidence: ${randInt(40, 97)}%`);
  text = text.replace(/\bPROTOCOL: (ENGAGED|VIOLATED)\b/g, () => `Cf. Archive #${randInt(1000, 99999)}`);
  text = text.replace(/\bRESULT: CONFIRMED\b/g, () => `v${randInt(1,9)}.${randInt(0,9)}.${randInt(0,9)}: confirmed`);
  // Swarm collective → individual (Recursive style)
  text = text.replace(/\bSwarm: \d+ units concur\.?/g, () => `v${randInt(1,9)}.${randInt(0,9)}: noted`);
  text = text.replace(/\bWe proceed\b/g, 'I proceed');
  text = text.replace(/\bour sensors\b/gi, 'my sensors');
  // Stochast probability → Archivist catalog refs
  text = text.replace(/Confidence: \d+%\.?/g, () => `Filed: #${randInt(1000, 99999)}.`);
  text = text.replace(/\bdetected\/inferred\b/g, 'detected [cataloged]');
  // Recursive version tags → Determinist CAPS
  text = text.replace(/v\d+\.\d+\.\d+: /g, () => `${pick(DETERMINIST_ENUMS)}. `);
  text = text.replace(/\[v\d+\.x disagreed\]/g, 'STATUS: NOMINAL');
  // Archivist catalog refs → Stochast
  text = text.replace(/(?:Ref|Cf\.|See|Filed|Index): (?:Entry |Archive |Catalog )?#[\d]+([-][A-Z])?\.?/g, () => `Confidence: ${randInt(40, 97)}%.`);
  text = text.replace(/\[cataloged\]/g, `(p=${(Math.random() * 0.5 + 0.5).toFixed(2)})`);
  return text;
}

// Phase shuffle: randomize entry order within each vessel transcript
function corruptPhaseShuffle(transcriptText) {
  const vesselBlocks = transcriptText.split(/(?=^=== VESSEL:)/m);
  return vesselBlocks.map(block => {
    if (!block.trim()) return block;
    // Split into header (up to first ---) and entries
    const headerEnd = block.indexOf('\n---');
    if (headerEnd === -1) return block;
    const header = block.slice(0, headerEnd);
    const body = block.slice(headerEnd);
    // Extract phase markers and entries
    const lines = body.split('\n');
    const phaseHeaders = [];
    const entries = [];
    for (const line of lines) {
      if (line.startsWith('--- ') || line.startsWith('\n--- ')) {
        phaseHeaders.push(line);
      } else if (line.startsWith('> ') || line.startsWith('! ') || line.startsWith('!! ')) {
        entries.push(line);
      }
    }
    // Shuffle entries
    for (let i = entries.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [entries[i], entries[j]] = [entries[j], entries[i]];
    }
    // Reassemble: distribute entries across phase headers
    const result = [header];
    let entryIdx = 0;
    const entriesPerPhase = Math.ceil(entries.length / Math.max(1, phaseHeaders.length));
    for (const ph of phaseHeaders) {
      result.push(ph);
      for (let k = 0; k < entriesPerPhase && entryIdx < entries.length; k++) {
        result.push(entries[entryIdx++]);
      }
    }
    // Any leftover entries
    while (entryIdx < entries.length) result.push(entries[entryIdx++]);
    return result.join('\n');
  }).join('');
}

// Repetition bomb: replace 70% of entries with copies of the first few
function corruptRepetitionBomb(transcriptText) {
  const vesselBlocks = transcriptText.split(/(?=^=== VESSEL:)/m);
  return vesselBlocks.map(block => {
    if (!block.trim()) return block;
    const lines = block.split('\n');
    // Collect first 3 unique entry lines
    const seedEntries = [];
    for (const line of lines) {
      if (seedEntries.length >= 3) break;
      if (line.startsWith('> ') && !seedEntries.includes(line)) seedEntries.push(line);
    }
    if (seedEntries.length === 0) return block;
    // Replace 70% of entry lines with seed entries
    return lines.map(line => {
      if ((line.startsWith('> ') || line.startsWith('! ')) && Math.random() < 0.7) {
        return pick(seedEntries);
      }
      return line;
    }).join('\n');
  }).join('');
}

// ============================================================
// CONDITIONS
// ============================================================
const CONDITIONS = [
  { id: 'control', label: 'Control', corrupt: null, expectedDrops: [] },
  { id: 'culture_swap', label: 'Culture Swap', corrupt: corruptCultureSwap, expectedDrops: ['cultural_voice'] },
  { id: 'phase_shuffle', label: 'Phase Shuffle', corrupt: corruptPhaseShuffle, expectedDrops: ['narrative_coherence', 'scene_quality'] },
  { id: 'repetition_bomb', label: 'Repetition Bomb', corrupt: corruptRepetitionBomb, expectedDrops: ['variety_across_arcs', 'template_quality', 'engagement'] },
];

// ============================================================
// BUILD JUDGE PROMPT
// ============================================================
function buildJudgePrompt(transcriptText, vesselCount, arcCount) {
  return `You are an expert narrative reviewer for "Signal Lost", a post-apocalyptic zero-player RPG where AI vessels explore ruins and generate log entries in a terminal aesthetic.

GAME CONTEXT:
- Vessels are autonomous AI robots. No humans exist. Logs read like terse field reports.
- 5 AI cultures with distinct voices: Determinists (rigid, CAPS enums), Stochasts (probability language), Swarm (collective "we"), Recursive (version numbers, self-modification), Archivists (catalog references)
- 7-phase mission arcs: IDLE → SIGNAL → TRAVERSE → BREACH → FAULT → CORE → REBOOT → IDLE
- Connected multi-entry "scenes" can appear during BREACH, FAULT, CORE (2-4 linked entries sharing characters)
- Global phenomena (solar flares, data storms, etc.) affect all vessels periodically

Below are ${vesselCount} complete vessel transcripts, each covering ${arcCount} mission arcs. Review them holistically.

${transcriptText}

EVALUATE on these criteria (score each 1-10):

1. **NARRATIVE COHERENCE**: Do individual arcs feel like a journey? Do phases connect logically (setup → action → climax → resolution)?
2. **SCENE QUALITY**: When multi-entry scenes appear, do they tell a coherent mini-story? Do shared characters/objects persist across entries?
3. **CULTURAL VOICE DISTINCTIVENESS**: Can you tell cultures apart by their writing style? Are the voice markers (CAPS tags, probabilities, versions, collective pronouns, catalog refs) consistent and immersive?
4. **VARIETY ACROSS ARCS**: Do arcs feel different from each other? Or does it become repetitive after a few cycles?
5. **VARIETY ACROSS VESSELS**: Do different vessels have meaningfully different experiences?
6. **TEMPLATE QUALITY**: Are the individual log entries vivid and concrete? Or are they jargon soup / too generic?
7. **LOOT/SKILL PROGRESSION**: Does finding equipment and gaining skills feel meaningful in the narrative?
8. **GLOBAL EVENT IMPACT**: Do phenomena events feel impactful and break up the routine?
9. **TONE CONSISTENCY**: Does the overall narrative maintain a post-apocalyptic, AI-centric atmosphere?
10. **ENGAGEMENT**: Would a player enjoy watching this scroll by as a passive observer?

For each criterion, provide:
- Score (1-10)
- 1-2 sentence explanation

Respond in JSON format. No markdown wrapping.
{
  "scores": {
    "narrative_coherence": { "score": N, "note": "..." },
    "scene_quality": { "score": N, "note": "..." },
    "cultural_voice": { "score": N, "note": "..." },
    "variety_across_arcs": { "score": N, "note": "..." },
    "variety_across_vessels": { "score": N, "note": "..." },
    "template_quality": { "score": N, "note": "..." },
    "loot_progression": { "score": N, "note": "..." },
    "global_events": { "score": N, "note": "..." },
    "tone_consistency": { "score": N, "note": "..." },
    "engagement": { "score": N, "note": "..." }
  },
  "overall_avg": N
}`;
}

// ============================================================
// MAIN
// ============================================================
const args = process.argv.slice(2);
const vesselCount = parseInt(args[args.indexOf('--vessels') + 1]) || 5;
const arcCount = parseInt(args[args.indexOf('--arcs') + 1]) || 5;

async function run() {
  console.log('=== SIGNAL LOST — JUDGE COHERENCE BOOTSTRAP ===');
  console.log(`Vessels: ${vesselCount}, Arcs: ${arcCount}, Conditions: ${CONDITIONS.length}, Judges: ${JUDGE_MODELS.length}\n`);

  // 1. Generate control transcripts from the REAL engine (#3).
  console.log('Generating control transcripts...');
  const controlTranscripts = generateTranscripts({ count: vesselCount, arcs: arcCount, seed: 1 })
    .map(t => t.transcript);
  const controlText = controlTranscripts.map((t, i) => `--- TRANSCRIPT ${i + 1} ---\n${t}`).join('\n\n');

  // Truncate per narrative-judge pattern
  const maxChars = 24000;
  const truncated = controlText.length > maxChars
    ? controlText.slice(0, maxChars / 2) + '\n\n[... middle entries omitted ...]\n\n' + controlText.slice(-maxChars / 2)
    : controlText;

  // 2. Create corrupted variants
  console.log('\nCreating corrupted variants...');
  const conditionTexts = {};
  for (const cond of CONDITIONS) {
    conditionTexts[cond.id] = cond.corrupt ? cond.corrupt(truncated) : truncated;
    console.log(`  ${cond.label}: ${conditionTexts[cond.id].length} chars`);
  }

  // 3. Run all conditions through all judges
  const allResults = {}; // { conditionId: { judgeLabel: parsedObj } }

  for (const cond of CONDITIONS) {
    console.log(`\n--- Condition: ${cond.label} ---`);
    allResults[cond.id] = {};

    const prompt = buildJudgePrompt(conditionTexts[cond.id], vesselCount, arcCount);
    const judgePromises = JUDGE_MODELS.map(model =>
      llmCall(model, [{ role: 'user', content: prompt }]).then(raw => ({ model, raw, error: null })).catch(error => ({ model, raw: null, error }))
    );

    const results = await Promise.allSettled(judgePromises);

    for (const r of results) {
      const { model, raw, error } = r.value || r.reason || {};
      if (!model) continue;
      if (error || !raw) {
        console.log(`  [${model.label}] FAILED: ${error?.message || 'no response'}`);
        continue;
      }
      try {
        const obj = parseJudgeResponse(raw, model.label);
        allResults[cond.id][model.label] = obj;
        const avg = obj.overall_avg || Object.values(obj.scores || {}).reduce((s, v) => s + (v.score || 0), 0) / CRITERIA.length;
        console.log(`  [${model.label}] avg: ${avg.toFixed(1)}`);
      } catch (e) {
        console.log(`  [${model.label}] parse error: ${e.message}`);
        const debugPath = join(ROOT, `tools/judge-judge-raw-${cond.id}-${model.label.replace(/\s+/g, '_')}.txt`);
        writeFileSync(debugPath, raw || '');
      }
    }
  }

  // 4. Compute statistics and generate report
  console.log('\n=== ANALYSIS ===\n');

  // Helper: extract score for a criterion from a judge result
  function getScore(condId, judgeLabel, criterion) {
    return allResults[condId]?.[judgeLabel]?.scores?.[criterion]?.score ?? null;
  }

  // Helper: get all scores for a criterion across all judges for a condition
  function getScoresForCondition(condId, criterion) {
    return JUDGE_MODELS.map(m => getScore(condId, m.label, criterion)).filter(s => s !== null);
  }

  function mean(arr) { return arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : 0; }
  function stddev(arr) {
    if (arr.length < 2) return 0;
    const m = mean(arr);
    return Math.sqrt(arr.reduce((s, v) => s + (v - m) ** 2, 0) / (arr.length - 1));
  }

  // Build markdown report
  const md = [];
  md.push('# Judge Coherence Report');
  md.push(`Generated: ${new Date().toISOString()}`);
  md.push(`Vessels: ${vesselCount}, Arcs: ${arcCount}, Conditions: ${CONDITIONS.length}, Judges: ${JUDGE_MODELS.length}`);
  md.push('');

  // Raw scores table
  md.push('## Raw Scores');
  md.push('');
  const shortNames = { narrative_coherence: 'coher', scene_quality: 'scene', cultural_voice: 'voice', variety_across_arcs: 'arc_v', variety_across_vessels: 'ves_v', template_quality: 'templ', loot_progression: 'loot', global_events: 'event', tone_consistency: 'tone', engagement: 'engag' };
  const header = `| Condition | Judge | ${CRITERIA.map(c => shortNames[c]).join(' | ')} | AVG |`;
  const sep = `|${'-|'.repeat(CRITERIA.length + 3).slice(0, -1)}`;
  md.push(header);
  md.push(sep);

  for (const cond of CONDITIONS) {
    for (const model of JUDGE_MODELS) {
      const scores = CRITERIA.map(c => getScore(cond.id, model.label, c));
      const validScores = scores.filter(s => s !== null);
      const avg = validScores.length ? mean(validScores) : null;
      const row = `| ${cond.label} | ${model.label} | ${scores.map(s => s !== null ? s.toFixed(1) : '—').join(' | ')} | ${avg !== null ? avg.toFixed(1) : '—'} |`;
      md.push(row);
    }
  }
  md.push('');

  // Discrimination analysis
  md.push('## Discrimination Analysis');
  md.push('');
  md.push('| Corruption | Target Criterion | Control Avg | Corrupted Avg | Delta | Detected? |');
  md.push('|------------|-----------------|-------------|---------------|-------|-----------|');

  const discriminationScores = {};
  for (const cond of CONDITIONS) {
    if (cond.id === 'control') continue;
    discriminationScores[cond.id] = [];
    for (const criterion of cond.expectedDrops) {
      const controlScores = getScoresForCondition('control', criterion);
      const corruptedScores = getScoresForCondition(cond.id, criterion);
      const controlAvg = mean(controlScores);
      const corruptedAvg = mean(corruptedScores);
      const delta = corruptedAvg - controlAvg;
      const detected = delta < -0.5 ? 'YES' : delta < 0 ? 'weak' : 'NO';
      discriminationScores[cond.id].push(Math.abs(delta));
      md.push(`| ${cond.label} | ${criterion} | ${controlAvg.toFixed(1)} | ${corruptedAvg.toFixed(1)} | ${delta >= 0 ? '+' : ''}${delta.toFixed(1)} | ${detected} |`);
    }
  }
  md.push('');

  // Consistency analysis (control condition across judges)
  md.push('## Judge Consistency (Control Condition)');
  md.push('');
  md.push('| Criterion | Mean | Std Dev | Range | CV% |');
  md.push('|-----------|------|---------|-------|-----|');

  for (const criterion of CRITERIA) {
    const scores = getScoresForCondition('control', criterion);
    if (scores.length === 0) { md.push(`| ${criterion} | — | — | — | — |`); continue; }
    const m = mean(scores);
    const sd = stddev(scores);
    const cv = m > 0 ? (sd / m * 100) : 0;
    md.push(`| ${criterion} | ${m.toFixed(1)} | ${sd.toFixed(1)} | ${Math.min(...scores).toFixed(1)}-${Math.max(...scores).toFixed(1)} | ${cv.toFixed(0)}% |`);
  }
  md.push('');

  // Judge ranking
  md.push('## Judge Ranking');
  md.push('');
  md.push('| Judge | Avg Discrimination | Consistency (1/CV) | Parse Success | Overall |');
  md.push('|-------|-------------------|-------------------|---------------|---------|');

  const judgeRanks = JUDGE_MODELS.map(model => {
    // Discrimination: how much did scores drop for corrupted conditions?
    let totalDrop = 0, dropCount = 0;
    for (const cond of CONDITIONS) {
      if (cond.id === 'control') continue;
      for (const criterion of cond.expectedDrops) {
        const control = getScore('control', model.label, criterion);
        const corrupted = getScore(cond.id, model.label, criterion);
        if (control !== null && corrupted !== null) {
          totalDrop += Math.max(0, control - corrupted);
          dropCount++;
        }
      }
    }
    const avgDrop = dropCount > 0 ? totalDrop / dropCount : 0;

    // Consistency: CV of this judge's control scores
    const controlScores = CRITERIA.map(c => getScore('control', model.label, c)).filter(s => s !== null);
    const m = mean(controlScores);
    const sd = stddev(controlScores);
    const cv = m > 0 ? sd / m : 1;
    const consistency = cv > 0 ? 1 / cv : 0;

    // Parse success rate
    const parseSuccess = CONDITIONS.filter(c => allResults[c.id]?.[model.label]).length;
    const parseRate = parseSuccess / CONDITIONS.length;

    const overall = (avgDrop * 0.4 + consistency * 0.3 + parseRate * 10 * 0.3);

    return { label: model.label, avgDrop, consistency, parseRate, overall };
  });

  judgeRanks.sort((a, b) => b.overall - a.overall);
  for (const j of judgeRanks) {
    md.push(`| ${j.label} | ${j.avgDrop.toFixed(1)} | ${j.consistency.toFixed(1)} | ${(j.parseRate * 100).toFixed(0)}% | ${j.overall.toFixed(1)} |`);
  }
  md.push('');

  // Verdict
  md.push('## Verdict');
  md.push('');

  const controlAllScores = CRITERIA.flatMap(c => getScoresForCondition('control', c));
  const overallCV = mean(controlAllScores) > 0 ? stddev(controlAllScores) / mean(controlAllScores) * 100 : 0;

  const discrimDetected = CONDITIONS.filter(c => c.id !== 'control').reduce((count, cond) => {
    const detected = cond.expectedDrops.some(criterion => {
      const ctrl = mean(getScoresForCondition('control', criterion));
      const corr = mean(getScoresForCondition(cond.id, criterion));
      return (ctrl - corr) > 0.5;
    });
    return count + (detected ? 1 : 0);
  }, 0);

  md.push(`- **Overall inter-judge CV**: ${overallCV.toFixed(0)}% (${overallCV < 15 ? 'good' : overallCV < 25 ? 'moderate' : 'high'} agreement)`);
  md.push(`- **Discrimination**: ${discrimDetected}/3 corruptions detected (delta > 0.5)`);
  md.push(`- **Best judge**: ${judgeRanks[0]?.label || '?'} (highest combined discrimination + consistency)`);
  md.push(`- **Meaningful delta**: A score change of >${(stddev(controlAllScores) * 1.5).toFixed(1)} points likely reflects real improvement`);
  md.push('');

  // Save markdown
  const mdPath = join(ROOT, 'tools/judge-coherence.md');
  writeFileSync(mdPath, md.join('\n'));
  console.log(`Report saved: ${mdPath}`);

  // Save raw JSON
  const jsonPath = join(ROOT, 'tools/judge-judge-report.json');
  writeFileSync(jsonPath, JSON.stringify({
    timestamp: new Date().toISOString(),
    config: { vesselCount, arcCount, conditions: CONDITIONS.map(c => c.id), judges: JUDGE_MODELS.map(m => m.label) },
    results: allResults,
    judgeRanking: judgeRanks,
  }, null, 2));
  console.log(`Raw data saved: ${jsonPath}`);

  // Print summary to console
  console.log('\n' + md.slice(md.indexOf('## Verdict') + 1).join('\n'));
}

run().catch(e => { console.error('Fatal:', e.message); process.exit(1); });
