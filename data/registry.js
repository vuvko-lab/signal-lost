// === FLAT TEMPLATE REGISTRY (redesign #4) ===
// Every template bucket in the game, addressed by ONE explicit key — e.g. 'phase/SIGNAL',
// 'outcome/SIGNAL/partial', 'relay/BREACH', 'interaction/distress', 'objective/CORE',
// 'consequence/harm', 'pattern/revenant'. This is the single uniform surface for the
// LLM-as-judge pipeline (enumerate, validate, dedup, generate, inject) and for any tool that
// needs to reason about templates without knowing which file/shape they live in.
//
// TEMPLATE_BUCKETS values are the LIVE arrays (by reference) — reading reflects current
// content; in-memory edits write through. BUCKET_SOURCES records where each bucket lives on
// disk (file + export name + key path) so the injector can append to the right place.

import {
  PHASE_TEMPLATES, PHASE_OUTCOME_TEMPLATES, RELAY_TEMPLATES, INTERACTION_TEMPLATES,
  PHASE_OBJECTIVES, RELAY_OBJECTIVES, CONSEQUENCE_PHRASES,
} from './templates.js';
import { PATTERN_TEMPLATES } from './patterns-text.js';

export const TEMPLATE_BUCKETS = {};   // key → live string[]
export const BUCKET_SOURCES = {};     // key → { file, table, path: [...keys] }

function register(key, arr, file, table, path) {
  TEMPLATE_BUCKETS[key] = arr;
  BUCKET_SOURCES[key] = { file, table, path };
}

// One-level tables: { KEY: [strings] }
for (const [phase, arr] of Object.entries(PHASE_TEMPLATES)) register(`phase/${phase}`, arr, 'templates.js', 'PHASE_TEMPLATES', [phase]);
for (const [phase, arr] of Object.entries(RELAY_TEMPLATES)) register(`relay/${phase}`, arr, 'templates.js', 'RELAY_TEMPLATES', [phase]);
for (const [type, arr] of Object.entries(INTERACTION_TEMPLATES)) register(`interaction/${type}`, arr, 'templates.js', 'INTERACTION_TEMPLATES', [type]);
for (const [phase, arr] of Object.entries(PHASE_OBJECTIVES)) register(`objective/${phase}`, arr, 'templates.js', 'PHASE_OBJECTIVES', [phase]);
for (const [phase, arr] of Object.entries(RELAY_OBJECTIVES)) register(`relay-objective/${phase}`, arr, 'templates.js', 'RELAY_OBJECTIVES', [phase]);
for (const [type, arr] of Object.entries(CONSEQUENCE_PHRASES)) register(`consequence/${type}`, arr, 'templates.js', 'CONSEQUENCE_PHRASES', [type]);
for (const [id, arr] of Object.entries(PATTERN_TEMPLATES)) register(`pattern/${id}`, arr, 'patterns-text.js', 'PATTERN_TEMPLATES', [id]);

// Two-level table: { PHASE: { outcome: [strings] } }
for (const [phase, outs] of Object.entries(PHASE_OUTCOME_TEMPLATES)) {
  for (const [outcome, arr] of Object.entries(outs)) {
    register(`outcome/${phase}/${outcome}`, arr, 'templates.js', 'PHASE_OUTCOME_TEMPLATES', [phase, outcome]);
  }
}

// --- read API ---------------------------------------------------------------
export function listBuckets() { return Object.keys(TEMPLATE_BUCKETS); }
export function getBucket(key) { return TEMPLATE_BUCKETS[key] || null; }
export function bucketSource(key) { return BUCKET_SOURCES[key] || null; }

// Every (key, template) pair — the flat view tools iterate for validation/dedup/generation.
export function allTemplates() {
  const out = [];
  for (const [key, arr] of Object.entries(TEMPLATE_BUCKETS)) {
    for (const t of arr) out.push({ key, template: t });
  }
  return out;
}
