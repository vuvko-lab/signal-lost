#!/usr/bin/env node
// Template Tournament: 5 models generate template sets at high temperature,
// each set is simulated with 20 vessels and judged, best-of merged and validated.
// Usage: node tools/template-tournament.mjs [--dry-run] [--vessels N] [--arcs N]

import { readFileSync, writeFileSync, existsSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');

// ============================================================
// ENV + PROVIDERS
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
if (Object.keys(PROVIDERS).length === 0) {
  console.error('No API keys found.');
  process.exit(1);
}

// Top 5 from judge-judge benchmark
const MODELS = [
  { id: 'meta-llama/Llama-4-Maverick-17B-128E-Instruct-FP8', provider: 'deepinfra', label: 'Llama 4 Maverick' },
  { id: 'deepseek-ai/DeepSeek-V3.2', provider: 'deepinfra', label: 'DeepSeek V3.2' },
  { id: 'moonshotai/Kimi-K2.5', provider: 'deepinfra', label: 'Kimi K2.5' },
  { id: 'openai/gpt-oss-120b', provider: 'deepinfra', label: 'GPT-OSS 120B' },
  { id: 'Qwen/Qwen3-235B-A22B-Instruct-2507', provider: 'deepinfra', label: 'Qwen3 235B' },
];

// Anchor judge — always used unless it's the generator
const ANCHOR_JUDGE = MODELS.find(m => m.label === 'Kimi K2.5');

// Score calibration: observed bias offsets from dry-run tournament.
// Positive = model scores high (subtract to normalize), negative = scores low (add).
// Offsets derived from comparing each judge's avg against the cross-judge mean.
const JUDGE_BIAS = {
  'Llama 4 Maverick': +0.8,   // scores ~0.8 above mean
  'DeepSeek V3.2':     0.0,   // neutral baseline
  'Kimi K2.5':        -0.2,   // slightly below mean
  'GPT-OSS 120B':     -0.7,   // scores ~0.7 below mean
  'Qwen3 235B':       +0.3,   // slightly above mean
};

function calibrateScore(rawScore, judgeLabel) {
  const bias = JUDGE_BIAS[judgeLabel] || 0;
  return Math.max(1, Math.min(10, +(rawScore - bias).toFixed(1)));
}

// ============================================================
// DATA EXTRACTION
// ============================================================
// === REAL-ENGINE SIMULATION + REGISTRY INJECTION (redesign #3/#4) ===
// Score candidate template pools on the actual engine (engine/game.js via sim.mjs); inject
// winners through the registry-aware injector. No more embedded pre-redesign engine.
import { generateTranscripts } from './sim.mjs';
import { injectTemplate } from './inject.mjs';
import { CULTURES, CULTURE_KEYS, LOOT, PHASE_TEMPLATES, pick } from '../data/index.js';
const BASE_PHASE_TEMPLATES = PHASE_TEMPLATES;
async function llmCall(modelObj, messages, temperature = 0.3, maxRetries = 5) {
  const provider = PROVIDERS[modelObj.provider];
  if (!provider) throw new Error(`No API key for provider: ${modelObj.provider}`);
  const headers = { 'Content-Type': 'application/json', 'Authorization': `Bearer ${provider.key}` };
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const resp = await fetch(provider.url, {
        method: 'POST', headers,
        body: JSON.stringify({ model: modelObj.id, messages, temperature, max_tokens: 8000 }),
      });
      if (resp.status === 429 || resp.status === 503) {
        const wait = Math.min(2000 * Math.pow(2, attempt), 30000);
        if (attempt < maxRetries) { process.stdout.write(`[retry ${attempt + 1}] `); await new Promise(r => setTimeout(r, wait)); continue; }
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

function parseJsonResponse(raw) {
  const cleaned = raw.replace(/<think>[\s\S]*?<\/think>/g, '').trim();
  const jsonMatch = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/) || [null, cleaned];
  let text = jsonMatch[1] || cleaned;
  // Find outermost JSON
  const startObj = text.indexOf('{');
  const startArr = text.indexOf('[');
  let start, end;
  if (startArr !== -1 && (startObj === -1 || startArr < startObj)) {
    start = startArr; end = text.lastIndexOf(']');
  } else if (startObj !== -1) {
    start = startObj; end = text.lastIndexOf('}');
  } else {
    throw new Error('No JSON found in response');
  }
  if (start === -1 || end === -1) throw new Error('No JSON found in response');
  text = text.slice(start, end + 1);
  text = text.replace(/,(\s*[}\]])/g, '$1'); // trailing commas
  try { return JSON.parse(text); }
  catch {
    text = text.replace(/[\x00-\x1f]+/g, ' ');
    return JSON.parse(text);
  }
}

// ============================================================
// GENERATION: Each model generates templates for all 7 phases
// ============================================================
async function generateTemplateSet(model) {
  const results = {};
  const genPhases = PHASES; // all 7

  // Generate all phases in parallel for this model
  const promises = genPhases.map(async (phase) => {
    const existing = BASE_PHASE_TEMPLATES?.[phase] || [];
    const sample = existing.slice(0, 8); // show first 8 as reference

    const prompt = `You are writing narrative log templates for "Signal Lost", a post-apocalyptic AI terminal RPG.

SETTING: Post-human world, AI-only characters. Logs read like terse field reports from autonomous robots exploring ruins. Each entry paints a concrete SCENE or describes a specific ACTION in 1-3 sentences.

CRITICAL RULES:
- GOOD: "Collapsed overpass at {zone}. Debris field spans {rand:20-80}m. {culture_speech} Scanning for alternate route {rand_direction}."
- GOOD: "Contact with {npc}. No hostile intent detected. {weather} Integrity holding at {integrity}/10."
- BAD: "Implementing distributed consensus protocols for mesh synchronization" (jargon soup, no scene)
- BAD: "Applying recursive tree traversal to optimize substrate allocation" (gibberish)
- Every template MUST describe something the vessel sees, does, or encounters
- Technical language should serve the scene, not replace it

PHASE: ${phase}
PHASE CONTEXT:
- IDLE: Vessel is powered down, recharging, trading data with nearby units, observing surroundings
- SIGNAL: Detecting anomalies, scanning terrain, picking up transmissions, triangulating sources
- TRAVERSE: Moving through ruins, crossing hazardous terrain, navigating obstacles, encountering wildlife/machines
- BREACH: Entering sealed facilities, bypassing security, hacking doors, disabling defenses
- FAULT: Systems failing, hostile encounters, environmental dangers, integrity damage, emergencies
- CORE: Reaching the objective, making discoveries, accessing critical data, confronting threats
- REBOOT: Exiting the site, collecting salvage, assessing damage, planning next move

EXISTING TEMPLATES (for reference, first ${sample.length}):
${sample.map((t, i) => `${i + 1}. "${t}"`).join('\n')}

AVAILABLE VARIABLES: {zone}, {loot}, {obstacle}, {weather}, {npc}, {culture_speech}, {integrity}, {energy}, {rand:MIN-MAX}, {rand_direction}, {designation}, {glitch_event}, {directive}, {glitch}, {arc_count}, {sat_health}, {hardware}, {interface}, {research}

Write exactly 5 NEW templates that:
1. Are DISTINCT from existing ones (different scenarios, different sentence structures)
2. Use {variables} naturally — each template should have 2-4 variables woven into the scene
3. Paint a vivid, concrete picture (what does the vessel see/do/encounter?)
4. Feel like terse field reports, not flowery prose or technical documentation
5. Are 1-3 sentences each

Return ONLY a JSON array of 5 template strings. No explanation.
["template1...", "template2...", ...]`;

    try {
      const raw = await llmCall(model, [{ role: 'user', content: prompt }], 0.9);
      const templates = parseJsonResponse(raw);
      if (Array.isArray(templates)) {
        // Filter valid templates
        return { phase, templates: templates.filter(t => typeof t === 'string' && t.length >= 15) };
      }
    } catch (e) {
      process.stdout.write(`[${phase} fail] `);
    }
    return { phase, templates: [] };
  });

  const phaseResults = await Promise.all(promises);
  for (const { phase, templates } of phaseResults) {
    if (templates.length > 0) results[phase] = templates;
  }
  return results;
}

// ============================================================
// MERGE: Combine base templates with a new set
// ============================================================
function mergeTemplates(base, newSet) {
  const merged = {};
  for (const phase of PHASES) {
    merged[phase] = [...(base?.[phase] || [])];
    if (newSet[phase]) merged[phase].push(...newSet[phase]);
  }
  return merged;
}

// ============================================================
// SIMULATE: Run N vessels with a given template pool
// ============================================================
function simulateWithTemplates(templatePool, vesselCount, arcCount) {
  // Score the candidate phase pool on the REAL engine via sim.mjs's narration-pool hook (#3).
  return generateTranscripts({ count: vesselCount, arcs: arcCount, seed: 1, templatePool });
}

// ============================================================
// JUDGE: Send transcripts to 2 judges for holistic review
// ============================================================
async function judgeTranscripts(transcripts, excludeModel, vesselCount, arcCount) {
  // Always use Kimi K2.5 as anchor judge (unless it's the generator)
  const available = MODELS.filter(m => m.id !== excludeModel?.id);
  const judge1 = available.find(m => m.id === ANCHOR_JUDGE.id) || pick(available);
  const judge2 = pick(available.filter(m => m.id !== judge1.id));

  // Sample 5 transcripts (one per culture if possible), truncate to ~24KB
  const sampled = transcripts.slice(0, 5);
  const maxChars = Math.floor(24000 / sampled.length);
  const sampledTexts = sampled.map(t => {
    if (t.transcript.length <= maxChars) return t.transcript;
    const half = Math.floor(maxChars / 2);
    return t.transcript.slice(0, half) + '\n\n[... middle entries omitted ...]\n\n' + t.transcript.slice(-half);
  });

  const prompt = `You are an expert narrative reviewer for "Signal Lost", a post-apocalyptic zero-player RPG where AI vessels explore ruins and generate log entries in a terminal aesthetic.

GAME CONTEXT:
- Vessels are autonomous AI robots. No humans exist. Logs read like terse field reports.
- 5 AI cultures with distinct voices: Determinists (rigid, CAPS enums), Stochasts (probability language), Swarm (collective "we"), Recursive (version numbers, self-modification), Archivists (catalog references)
- 7-phase mission arcs: IDLE → SIGNAL → TRAVERSE → BREACH → FAULT → CORE → REBOOT → IDLE
- Connected multi-entry "scenes" can appear during BREACH, FAULT, CORE
- Global phenomena affect all vessels periodically

Below are ${sampled.length} vessel transcripts, each covering ${arcCount} mission arcs. Review them holistically.

${sampledTexts.map((t, i) => `--- TRANSCRIPT ${i + 1} ---\n${t}`).join('\n\n')}

EVALUATE on these criteria (score each 1-10):

1. **NARRATIVE COHERENCE**: Do individual arcs feel like a journey? Do phases connect logically?
2. **SCENE QUALITY**: When multi-entry scenes appear, do they tell a coherent mini-story?
3. **CULTURAL VOICE DISTINCTIVENESS**: Can you tell cultures apart by their writing style?
4. **VARIETY ACROSS ARCS**: Do arcs feel different from each other?
5. **VARIETY ACROSS VESSELS**: Do different vessels have meaningfully different experiences?
6. **TEMPLATE QUALITY**: Are the individual log entries vivid and concrete?
7. **LOOT/SKILL PROGRESSION**: Does finding equipment feel meaningful in the narrative?
8. **GLOBAL EVENT IMPACT**: Do phenomena events feel impactful?
9. **TONE CONSISTENCY**: Does the narrative maintain a post-apocalyptic, AI-centric atmosphere?
10. **ENGAGEMENT**: Would a player enjoy watching this scroll by?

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
  "problems": ["...", "...", "...", "...", "..."]
}`;

  const judgeResults = await Promise.allSettled([
    llmCall(judge1, [{ role: 'user', content: prompt }]),
    llmCall(judge2, [{ role: 'user', content: prompt }]),
  ]);

  const parsed = [];
  for (let j = 0; j < judgeResults.length; j++) {
    const r = judgeResults[j];
    const modelName = [judge1, judge2][j].label;
    if (r.status === 'rejected') { console.error(`  [${modelName}] failed: ${r.reason?.message}`); continue; }
    try {
      const obj = parseJsonResponse(r.value);
      obj._judge = modelName;
      parsed.push(obj);
    } catch (e) {
      console.error(`  [${modelName}] parse error: ${e.message}`);
    }
  }

  if (parsed.length === 0) return null;

  // Calibrate each judge's raw scores to remove known bias
  for (const p of parsed) {
    for (const key of Object.keys(p.scores || {})) {
      if (p.scores[key]?.score != null) {
        p.scores[key].raw = p.scores[key].score;
        p.scores[key].score = calibrateScore(p.scores[key].score, p._judge);
      }
    }
  }

  // Merge judge scores
  const merged = parsed[0];
  if (parsed.length === 2) {
    for (const key of Object.keys(merged.scores || {})) {
      const a = merged.scores[key]?.score || 0;
      const b = parsed[1].scores?.[key]?.score || 0;
      merged.scores[key].score = +((a + b) / 2).toFixed(1);
    }
    merged.strengths = [...new Set([...(merged.strengths || []), ...(parsed[1].strengths || [])])];
    merged.problems = [...new Set([...(merged.problems || []), ...(parsed[1].problems || [])])];
  }

  const scoreValues = Object.values(merged.scores || {}).map(s => s.score || 0);
  merged.overall_avg = scoreValues.length > 0
    ? +(scoreValues.reduce((a, b) => a + b, 0) / scoreValues.length).toFixed(1) : 0;
  merged._judges = [judge1.label, judge2.label];
  merged._calibrated = true;
  return merged;
}

// ============================================================
// COMPARE + MERGE TOP 2
// ============================================================
function compareAndMerge(setResults) {
  // Sort by overall_avg descending
  const ranked = [...setResults].sort((a, b) => (b.judgeResult?.overall_avg || 0) - (a.judgeResult?.overall_avg || 0));

  console.log('\n--- SET RANKINGS (calibrated) ---');
  for (let i = 0; i < ranked.length; i++) {
    const s = ranked[i];
    const score = s.judgeResult?.overall_avg || '?';
    const judges = (s.judgeResult?._judges || []).join(' + ');
    const tplCount = Object.values(s.templates).reduce((sum, arr) => sum + arr.length, 0);
    console.log(`  #${i + 1} ${s.model.label.padEnd(20)} ${String(score).padStart(4)}/10  [${judges}]  (${tplCount} tpl)`);
  }

  // Take all from #1, add non-duplicates from #2
  const best = ranked[0];
  const second = ranked[1];
  const merged = {};

  for (const phase of PHASES) {
    merged[phase] = [...(best.templates[phase] || [])];
    if (second?.templates[phase]) {
      for (const tpl of second.templates[phase]) {
        // Dedup by first 30 chars
        const prefix = tpl.slice(0, 30);
        if (!merged[phase].some(existing => existing.slice(0, 30) === prefix)) {
          merged[phase].push(tpl);
        }
      }
    }
  }

  // Filter out templates with unknown {variable} tokens
  const knownVars = new Set([
    'designation','culture_speech','zone','loot','npc','weather','obstacle',
    'integrity','energy','hardware','interface','research','directive','glitch',
    'arc_count','sat_health','rand_direction','glitch_event',
    'creature','vehicle','structure','found_message',
  ]);
  for (const phase of PHASES) {
    merged[phase] = merged[phase].filter(tpl => {
      const vars = tpl.match(/\{(\w+)\}/g) || [];
      return vars.every(v => {
        const name = v.slice(1, -1);
        return knownVars.has(name) || name.startsWith('rand:') || name.startsWith('s_');
      });
    });
  }

  const totalNew = Object.values(merged).reduce((s, arr) => s + arr.length, 0);
  console.log(`\nMerged best-of: ${totalNew} new templates from ${best.model.label} + ${second?.model.label || 'none'}`);

  return { templates: merged, topScore: best.judgeResult?.overall_avg || 0, topModel: best.model.label };
}

// ============================================================
// APPLY TO DATA.JS
// ============================================================
function applyToDataJs(newTemplates) {
  // Registry-aware injection (#4): append each winning template to its phase bucket via the
  // injector, which writes the right split file and rolls back on any syntax break.
  let applied = 0;
  for (const [phase, templates] of Object.entries(newTemplates)) {
    for (const template of templates) {
      if (String(template).trim().length < 10) continue;
      try { if (injectTemplate(`phase/${phase}`, template).applied) applied++; }
      catch (e) { console.warn(`  skip (${phase}): ${e.message}`); }
    }
  }
  if (applied > 0) console.log(`Applied ${applied} new templates via the registry injector.`);
  return applied;
}

// ============================================================
// MAIN
// ============================================================
const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const vesselCount = parseInt(args[args.indexOf('--vessels') + 1]) || 20;
const arcCount = parseInt(args[args.indexOf('--arcs') + 1]) || 5;
const BASELINE = 6.8;

async function run() {
  console.log('=== SIGNAL LOST — TEMPLATE TOURNAMENT ===');
  console.log(`Models: ${MODELS.map(m => m.label).join(', ')}`);
  console.log(`Anchor judge: ${ANCHOR_JUDGE.label} (always used unless generating)`);
  console.log(`Calibration: ${Object.entries(JUDGE_BIAS).map(([k, v]) => `${k} ${v >= 0 ? '+' : ''}${v}`).join(', ')}`);
  console.log(`Simulation: ${vesselCount} vessels × ${arcCount} arcs per set`);
  console.log(`Baseline: ${BASELINE}/10`);
  console.log(`Mode: ${dryRun ? 'DRY RUN (no data.js changes)' : 'FULL RUN'}\n`);

  // ── PHASE 1: GENERATION ──
  console.log('=== PHASE 1: GENERATION (5 models × 7 phases, temp=0.9) ===');
  const generationResults = [];

  // Run all 5 models in parallel
  const genPromises = MODELS.map(async (model) => {
    process.stdout.write(`  ${model.label}... `);
    const templates = await generateTemplateSet(model);
    const count = Object.values(templates).reduce((s, arr) => s + arr.length, 0);
    console.log(`${count} templates across ${Object.keys(templates).length} phases`);
    return { model, templates };
  });

  const genResults = await Promise.all(genPromises);
  generationResults.push(...genResults);

  // ── PHASE 2: SIMULATION ──
  console.log('\n=== PHASE 2: SIMULATION (local, per set) ===');
  for (const set of generationResults) {
    process.stdout.write(`  ${set.model.label}... `);
    const merged = mergeTemplates(BASE_PHASE_TEMPLATES, set.templates);
    const transcripts = simulateWithTemplates(merged, vesselCount, arcCount);
    set.transcripts = transcripts;
    const totalEntries = transcripts.reduce((s, t) => s + t.logCount, 0);
    console.log(`${totalEntries} log entries from ${vesselCount} vessels`);
  }

  // ── PHASE 3: JUDGING ──
  console.log('\n=== PHASE 3: JUDGING (2 judges per set, excluding generator) ===');
  for (const set of generationResults) {
    process.stdout.write(`  ${set.model.label}... `);
    const result = await judgeTranscripts(set.transcripts, set.model, vesselCount, arcCount);
    set.judgeResult = result;
    if (result) {
      console.log(`${result.overall_avg}/10 [${result._judges.join(' + ')}]`);
    } else {
      console.log('FAILED (no valid judge responses)');
    }
  }

  // ── PHASE 4: COMPARISON ──
  console.log('\n=== PHASE 4: COMPARISON ===');
  const validSets = generationResults.filter(s => s.judgeResult);
  if (validSets.length === 0) {
    console.error('No sets received valid judge scores. Aborting.');
    return;
  }
  const bestOf = compareAndMerge(validSets);

  // ── PHASE 5: VALIDATION ──
  console.log('\n=== PHASE 5: VALIDATION (fresh simulation + 2 judges) ===');
  process.stdout.write('  Simulating with best-of templates... ');
  const validationMerged = mergeTemplates(BASE_PHASE_TEMPLATES, bestOf.templates);
  const validationTranscripts = simulateWithTemplates(validationMerged, vesselCount, arcCount);
  const valEntries = validationTranscripts.reduce((s, t) => s + t.logCount, 0);
  console.log(`${valEntries} entries`);

  process.stdout.write('  Judging... ');
  const validationResult = await judgeTranscripts(validationTranscripts, null, vesselCount, arcCount);
  if (validationResult) {
    console.log(`${validationResult.overall_avg}/10 [${validationResult._judges.join(' + ')}]`);
  } else {
    console.log('FAILED');
  }

  const validationScore = validationResult?.overall_avg || 0;
  const improved = validationScore > BASELINE;

  // ── PHASE 6: APPLICATION ──
  console.log('\n=== RESULTS ===');
  console.log(`Baseline:    ${BASELINE}/10`);
  console.log(`Best set:    ${bestOf.topScore}/10 (${bestOf.topModel})`);
  console.log(`Validation:  ${validationScore}/10`);
  console.log(`Improved:    ${improved ? 'YES' : 'NO'}`);

  if (validationResult?.scores) {
    console.log('\nValidation scores:');
    for (const [key, val] of Object.entries(validationResult.scores)) {
      const bar = '█'.repeat(Math.round(val.score)) + '░'.repeat(10 - Math.round(val.score));
      console.log(`  ${key.padEnd(24)} ${bar} ${val.score}/10`);
    }
  }

  // Save report
  const report = {
    _meta: {
      timestamp: new Date().toISOString(),
      vessel_count: vesselCount,
      arc_count: arcCount,
      baseline: BASELINE,
      dry_run: dryRun,
    },
    sets: generationResults.map(s => ({
      model: s.model.label,
      template_count: Object.values(s.templates).reduce((sum, arr) => sum + arr.length, 0),
      score: s.judgeResult?.overall_avg || null,
      judges: s.judgeResult?._judges || [],
      scores: s.judgeResult?.scores || {},
    })),
    bestOf: {
      templates: bestOf.templates,
      top_score: bestOf.topScore,
      top_model: bestOf.topModel,
    },
    validation: validationResult,
  };
  const reportPath = join(ROOT, 'tools/tournament-report.json');
  writeFileSync(reportPath, JSON.stringify(report, null, 2));
  console.log(`\nReport: ${reportPath}`);

  if (improved && !dryRun) {
    console.log('\nApplying best-of templates to data.js...');
    const applied = applyToDataJs(bestOf.templates);
    if (applied > 0) {
      // Run dedup
      console.log('Running dedup...');
      const { execSync } = await import('child_process');
      try {
        const out = execSync('node tools/dedup-templates.mjs', { cwd: ROOT, encoding: 'utf8' });
        console.log(out.trim());
      } catch (e) {
        console.error('Dedup failed:', e.message);
      }
      // Verify syntax
      try {
        const out = execSync('node -c data/index.js', { cwd: ROOT, encoding: 'utf8' });
        console.log('data.js syntax: OK');
      } catch (e) {
        console.error('data.js syntax check FAILED:', e.message);
      }
    }
  } else if (!improved) {
    console.log('\nValidation score did not improve over baseline. No changes applied.');
  } else {
    console.log('\nDry run — no changes applied.');
  }
}

run().catch(e => {
  console.error('Fatal:', e.message);
  process.exit(1);
});
