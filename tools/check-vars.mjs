#!/usr/bin/env node
// Validate that every template's {tag}s are known — registry-driven (redesign #2/#4).
// Imports the flat template registry instead of regex-scanning a source file, so it covers
// EVERY bucket (phase, nested outcome, relay, interaction, objective, consequence, pattern)
// regardless of file/formatting/nesting — the old line-scan silently missed nested + multi-
// string lines (e.g. PHASE_OUTCOME_TEMPLATES). Pattern templates use the sift-supplied tags.

import { allTemplates } from '../data/registry.js';

// Tags fillTemplate (engine/game.js) resolves, plus the sift pattern tags.
const KNOWN = new Set([
  'designation', 'culture_speech', 'zone', 'loot', 'npc', 'weather', 'obstacle',
  'integrity', 'energy', 'hardware', 'interface', 'research', 'directive', 'glitch',
  'arc_count', 'sat_health', 'rand_direction', 'glitch_event',
  'creature', 'vehicle', 'structure', 'found_message', 'msg',
  'self', 'other', 'other_hp', 'other_arc', 'culture_speech_other',
  'position', 'effect', 'outcome', 'consequence',                  // BitD resolved fact (§8)
  'decay_noun', 'elegiac_close', 'ruin_place', 'spark',            // PD banks (§15)
  'actor', 'target', 'rating', 'phase', 'culture', 'count', 'bodies', 'clock', // sift (#1/§7)
  'name', 'zone',                                                              // phenomenon patterns
]);

function tagOk(raw) {
  if (KNOWN.has(raw)) return true;
  if (raw.startsWith('rand:') || raw.startsWith('s_')) return true;   // inline RNG, scene vars
  if (raw === 'clock:goal' || raw === 'clock:danger') return true;    // clock dial tags
  return false;
}

const all = allTemplates();
const broken = [];
for (const { key, template } of all) {
  for (const m of template.matchAll(/\{([^}]+)\}/g)) {
    if (!tagOk(m[1])) broken.push({ key, tag: m[1], template: template.slice(0, 90) });
  }
}

if (broken.length === 0) {
  console.log(`No broken variables found! (checked ${all.length} templates across the registry)`);
} else {
  console.log(`Found ${broken.length} unknown variables:`);
  for (const b of broken) console.log(`  [${b.key}] {${b.tag}}  in  "${b.template}…"`);
  process.exit(1);
}
