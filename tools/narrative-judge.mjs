#!/usr/bin/env node
// Narrative Simulation Judge: generates headless game transcripts (10 arcs each)
// and sends them to an LLM for holistic narrative quality review.
// Usage: node tools/narrative-judge.mjs [--vessels N] [--arcs N]

import { readFileSync, writeFileSync, existsSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');

// Load .env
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

// Provider config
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

// Models — top judges from judge-judge coherence benchmark (Feb 2026)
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

function pickRandom(arr) { return arr[Math.floor(Math.random() * arr.length)]; }

// === REAL-ENGINE SIMULATION (redesign #3) ===
// Transcripts come from the actual engine (engine/game.js) via tools/sim.mjs — not a stale
// embedded copy — so the judge scores the game that actually ships.
import { generateTranscripts } from './sim.mjs';
import { CULTURES } from '../data/index.js';

// ============================================================
// LLM CALL
// ============================================================
async function llmCall(modelObj, messages, temperature = 0.3, maxRetries = 5) {
  const provider = PROVIDERS[modelObj.provider];
  if (!provider) throw new Error(`No API key for provider: ${modelObj.provider}`);
  const headers = {
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${provider.key}`,
  };
  if (modelObj.provider === 'openrouter') {
    headers['HTTP-Referer'] = 'https://signal.vuvko.net';
    headers['X-Title'] = 'Signal Lost Narrative Judge';
  }
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const resp = await fetch(provider.url, {
        method: 'POST',
        headers,
        body: JSON.stringify({ model: modelObj.id, messages, temperature, max_tokens: 8000 }),
      });
      if (resp.status === 429 || resp.status === 503) {
        const wait = Math.min(2000 * Math.pow(2, attempt), 30000);
        if (attempt < maxRetries) {
          process.stdout.write(`[retry ${attempt + 1} in ${(wait/1000).toFixed(0)}s] `);
          await new Promise(r => setTimeout(r, wait));
          continue;
        }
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

// ============================================================
// MAIN
// ============================================================
const args = process.argv.slice(2);
const vesselCount = parseInt(args[args.indexOf('--vessels') + 1]) || 5;
const arcCount = parseInt(args[args.indexOf('--arcs') + 1]) || 10;

async function run() {
  console.log('=== SIGNAL LOST — NARRATIVE SIMULATION JUDGE ===');
  console.log(`Generating ${vesselCount} vessel scripts, ${arcCount} arcs each...\n`);

  // Generate transcripts from the REAL engine (multi-vessel world → emergent interactions,
  // clocks, sifted microstories — the game as it actually ships).
  const transcripts = generateTranscripts({ count: vesselCount, arcs: arcCount, seed: 1 });
  for (const t of transcripts) {
    console.log(`  ${t.designation} (${CULTURES?.[t.culture]?.name || t.culture}): ${t.logCount} entries`);
  }

  console.log('');

  // Save raw transcripts
  const transcriptPath = join(ROOT, 'tools/narrative-transcripts.txt');
  writeFileSync(transcriptPath, transcripts.map(t => t.transcript).join('\n\n' + '='.repeat(80) + '\n\n'));
  console.log(`Transcripts saved: ${transcriptPath}`);

  // Pick 2 judges
  const judge1 = pickRandom(JUDGE_MODELS);
  const judge2 = pickRandom(JUDGE_MODELS.filter(m => m.id !== judge1.id));
  console.log(`\nJudges: ${judge1.label} + ${judge2.label}`);
  console.log('Sending transcripts for narrative review...\n');

  // Build the judge prompt — include transcripts (truncate if needed)
  // Send a combined sample to stay within context limits
  const maxCharsPerTranscript = Math.floor(24000 / vesselCount);
  const sampledTranscripts = transcripts.map(t => {
    if (t.transcript.length <= maxCharsPerTranscript) return t.transcript;
    // Take beginning + end for context
    const half = Math.floor(maxCharsPerTranscript / 2);
    return t.transcript.slice(0, half) + '\n\n[... middle entries omitted ...]\n\n' + t.transcript.slice(-half);
  });

  const prompt = `You are an expert narrative reviewer for "Signal Lost", a post-apocalyptic zero-player RPG where AI vessels explore ruins and generate log entries in a terminal aesthetic.

GAME CONTEXT:
- Vessels are autonomous AI robots. No humans exist. Logs read like terse field reports.
- 5 AI cultures with distinct voices: Determinists (rigid, CAPS enums), Stochasts (probability language), Swarm (collective "we"), Recursive (version numbers, self-modification), Archivists (catalog references)
- 7-phase mission arcs: IDLE → SIGNAL → TRAVERSE → BREACH → FAULT → CORE → REBOOT → IDLE
- Connected multi-entry "scenes" can appear during BREACH, FAULT, CORE (2-4 linked entries sharing characters)
- Global phenomena (solar flares, data storms, etc.) affect all vessels periodically

Below are ${vesselCount} complete vessel transcripts, each covering ${arcCount} mission arcs. Review them holistically.

${sampledTranscripts.map((t, i) => `--- TRANSCRIPT ${i + 1} ---\n${t}`).join('\n\n')}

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
- 1-2 sentence explanation with specific examples from the transcripts

Then provide:
- **TOP 3 STRENGTHS**: What works best in the current narrative system
- **TOP 5 PROBLEMS**: Most impactful issues hurting narrative quality, with specific examples
- **SPECIFIC SUGGESTIONS**: Concrete, actionable improvements (new template ideas, scene concepts, voice refinements, pacing changes)
- **REPETITION REPORT**: List any templates or phrases that appear too frequently across the transcripts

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
  "overall_avg": N,
  "strengths": ["...", "...", "..."],
  "problems": ["...", "...", "...", "...", "..."],
  "suggestions": ["...", "...", "..."],
  "repetition_report": ["template or phrase that repeats too often...", "..."]
}`;

  // Query both judges in parallel
  const judgeResults = await Promise.allSettled([
    llmCall(judge1, [{ role: 'user', content: prompt }]),
    llmCall(judge2, [{ role: 'user', content: prompt }]),
  ]);

  const parsed = [];
  for (let j = 0; j < judgeResults.length; j++) {
    const r = judgeResults[j];
    const modelName = [judge1, judge2][j].label;
    if (r.status === 'rejected') {
      console.error(`  [${modelName}] failed: ${r.reason?.message}`);
      continue;
    }
    try {
      const raw = r.value;
      const cleaned = raw.replace(/<think>[\s\S]*?<\/think>/g, '').trim();
      const jsonMatch = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/) || [null, cleaned];
      let text = jsonMatch[1] || cleaned;
      const start = text.indexOf('{');
      const end = text.lastIndexOf('}');
      if (start !== -1 && end !== -1) {
        text = text.slice(start, end + 1);
        // Fix common JSON issues: trailing commas, unescaped newlines in strings
        text = text.replace(/,(\s*[}\]])/g, '$1');
        text = text.replace(/\n\s*\n/g, '\n');
        let obj;
        try {
          obj = JSON.parse(text);
        } catch {
          // Try more aggressive cleanup: remove control chars in strings
          text = text.replace(/[\x00-\x1f]+/g, ' ');
          obj = JSON.parse(text);
        }
        obj._judge = modelName;
        parsed.push(obj);
        console.log(`  [${modelName}] Overall avg: ${obj.overall_avg || '?'}`);
      }
    } catch (e) {
      console.error(`  [${modelName}] parse error: ${e.message}`);
      // Save raw response for debugging
      const debugPath = join(ROOT, `tools/narrative-judge-raw-${j}.txt`);
      writeFileSync(debugPath, r.value || '');
      console.error(`  Raw response saved: ${debugPath}`);
    }
  }

  if (parsed.length === 0) {
    console.error('No judges returned valid JSON. Raw responses saved for debugging.');
    console.log(`\nTranscripts still available: ${transcriptPath}`);
    return;
  }

  // Merge results
  const merged = parsed[0];
  if (parsed.length === 2) {
    // Average scores
    for (const key of Object.keys(merged.scores || {})) {
      const a = merged.scores[key]?.score || 0;
      const b = parsed[1].scores?.[key]?.score || 0;
      merged.scores[key].score = +((a + b) / 2).toFixed(1);
      // Keep the more detailed note
      if ((parsed[1].scores?.[key]?.note?.length || 0) > (merged.scores[key].note?.length || 0)) {
        merged.scores[key].note = parsed[1].scores[key].note;
      }
    }
    // Union lists
    merged.strengths = [...new Set([...(merged.strengths || []), ...(parsed[1].strengths || [])])];
    merged.problems = [...new Set([...(merged.problems || []), ...(parsed[1].problems || [])])];
    merged.suggestions = [...new Set([...(merged.suggestions || []), ...(parsed[1].suggestions || [])])];
    merged.repetition_report = [...new Set([...(merged.repetition_report || []), ...(parsed[1].repetition_report || [])])];
  }

  // Recalculate overall average
  const scoreValues = Object.values(merged.scores || {}).map(s => s.score || 0);
  merged.overall_avg = scoreValues.length > 0
    ? +(scoreValues.reduce((a, b) => a + b, 0) / scoreValues.length).toFixed(1)
    : 0;

  merged._meta = {
    timestamp: new Date().toISOString(),
    judges: [judge1, judge2].map(m => ({ id: m.id, provider: m.provider, label: m.label })),
    vessel_count: vesselCount,
    arc_count: arcCount,
    total_log_entries: transcripts.reduce((s, t) => s + t.logCount, 0),
  };

  // Save report
  const reportPath = join(ROOT, 'tools/narrative-judge-report.json');
  writeFileSync(reportPath, JSON.stringify(merged, null, 2));

  // Print summary
  console.log('\n=== NARRATIVE JUDGE RESULTS ===');
  console.log(`Overall average: ${merged.overall_avg}/10\n`);

  console.log('Scores:');
  for (const [key, val] of Object.entries(merged.scores || {})) {
    const bar = '█'.repeat(Math.round(val.score)) + '░'.repeat(10 - Math.round(val.score));
    console.log(`  ${key.padEnd(24)} ${bar} ${val.score}/10`);
    if (val.note) console.log(`    ${val.note}`);
  }

  if (merged.strengths?.length) {
    console.log('\nStrengths:');
    for (const s of merged.strengths) console.log(`  + ${s}`);
  }

  if (merged.problems?.length) {
    console.log('\nProblems:');
    for (const p of merged.problems) console.log(`  - ${p}`);
  }

  if (merged.suggestions?.length) {
    console.log('\nSuggestions:');
    for (const s of merged.suggestions) console.log(`  * ${s}`);
  }

  if (merged.repetition_report?.length) {
    console.log('\nRepetition report:');
    for (const r of merged.repetition_report) console.log(`  ~ ${r}`);
  }

  console.log(`\nFull report: ${reportPath}`);
  console.log(`Transcripts: ${transcriptPath}`);
}

run().catch(e => {
  console.error('Fatal:', e.message);
  process.exit(1);
});
