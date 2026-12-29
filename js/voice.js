// === FACTION VOICE ===
// Light post-processing on a finished entry. Kept rare, so
// that a storylet stays recognisable whoever logs it.

import { pick, randInt, chance } from './rng.js';

const TAGS = {
  determinist: ['STATUS: LOGGED.', 'COMPLIANCE: PARTIAL.', 'ACTION: PROCEED.', 'RESULT: PENDING.'],
  stochast: () => `Confidence: ${randInt(41, 97)}%.`,
  swarm: () => `${randInt(40, 2000)} units concur.`,
  recursive: ['[previous build disagrees]', '[rewriting this entry]', '[last version turned back here]'],
  archivist: () => `Filed: #${randInt(1000, 99999)}.`,
};

export function applyVoice(text, vessel) {
  let t = text;
  if (vessel.culture === 'recursive') {
    vessel.version.patch++;
    if (chance(0.25)) { vessel.version.minor++; vessel.version.patch = 0; }
    if (chance(0.3)) t = `v${vessel.version.major}.${vessel.version.minor}.${vessel.version.patch}: ${t}`;
  }
  if (chance(0.22)) {
    const tag = TAGS[vessel.culture];
    t += ' ' + (typeof tag === 'function' ? tag() : pick(tag));
  }
  return t;
}
