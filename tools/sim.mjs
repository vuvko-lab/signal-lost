// === HEADLESS SIMULATION OVER THE REAL ENGINE (redesign #3) ===
// The judge/tournament tools used to embed their own ~480-line copy of the PRE-redesign engine
// (skillCheck/PHASE_EFFECTS), so they scored a game that no longer ships. This module drives
// the REAL engine (engine/game.js) headless — same BitD resolution, clocks, sifting, mind/body,
// world topology the player sees — and emits transcripts in the format the judges expect.
// Everything stays deterministic under a seed.

// Browser shims the engine touches (must be in place before any engine call).
globalThis.localStorage ||= {
  _s: {}, getItem(k) { return this._s[k] ?? null; },
  setItem(k, v) { this._s[k] = String(v); }, removeItem(k) { delete this._s[k]; }, clear() { this._s = {}; },
};
let _t = 0;
globalThis.Date.now = () => _t;

const { setSeed, CULTURES } = await import('../data/index.js');
const game = await import('../engine/game.js');

// Run one multi-vessel world and return a transcript per connected vessel. A real world means
// the transcripts show interactions, grudges, surfaced microstories — the emergent game.
// `templatePool` (optional {phase:[templates]}): score a CANDIDATE phase pool on the real
// engine (template-tournament). Restored to normal narration afterward.
export function generateTranscripts({ count = 5, arcs = 3, seed = 1, templatePool = null } = {}) {
  _t = 0;
  setSeed(seed);
  game.setNarrationPool(templatePool);
  game.clearSave();
  game.createWorld('OPR-SIM');
  const vessels = [];
  for (let i = 0; i < count; i++) vessels.push(game.connectFromField());

  const st = game.getState();
  const maxTicks = count * arcs * 60;  // safety cap (egocasts/infomorphs can stall arc progress)
  let ticks = 0;
  while (ticks < maxTicks && st.vessels.some(v => v.mission.arc_count < arcs)) {
    _t += 1000;
    for (const v of [...st.vessels]) if (_t >= v.nextTick) game.tick(v);
    ticks++;
    if (ticks % 15 === 0) game.checkGlobalEvent();
  }

  const result = vessels.map(v => ({
    culture: v.culture,
    designation: v.designation,
    transcript: formatTranscript(v),
    logCount: v.log.length,
  }));
  game.setNarrationPool(null);  // restore normal narration
  return result;
}

// Single isolated vessel of a given culture (no interactions) — for callers that want one
// transcript per culture rather than an emergent world.
export function simulateVessel(culture, targetArcs = 3, seed = 1) {
  _t = 0;
  setSeed(seed);
  game.clearSave();
  game.createWorld('OPR-SIM');
  const v = game.createVessel();
  if (culture) v.culture = culture;
  const st = game.getState();
  let ticks = 0;
  const max = targetArcs * 60;
  while (v.mission.arc_count < targetArcs && ticks < max && st.vessels.includes(v)) {
    _t = Math.max(_t + 1000, v.nextTick + 1);
    game.tick(v);
    ticks++;
    if (ticks % 15 === 0) game.checkGlobalEvent();
  }
  return v;
}

// Transcript format — walks the vessel's real log (now carrying clocks, outcomes, microstories).
export function formatTranscript(vessel) {
  const cultureName = CULTURES?.[vessel.culture]?.name || vessel.culture;
  const lines = [
    `=== VESSEL: ${vessel.designation} | Culture: ${cultureName} | Chassis: ${vessel.chassis.size} ${vessel.chassis.locomotion} ${vessel.chassis.type} ===`,
    `Directive: ${vessel.directive}`,
    `Glitch: ${vessel.glitch}`,
    `Arcs completed: ${vessel.mission.arc_count} | Bodies worn: ${vessel.body_count || 1} | Coherence: ${vessel.coherence ?? 10}/10`,
    `Final stats: ${vessel.integrity}/10 hull, ${vessel.energy}/10 energy | Skills: HW:${vessel.skills.hardware} IF:${vessel.skills.interface} RS:${vessel.skills.research}`,
    `Inventory: ${vessel.inventory.map(i => i.name).join(', ') || 'empty'}`,
    '',
  ];
  let currentPhase = '';
  for (const entry of vessel.log) {
    if (entry.phase !== currentPhase) {
      currentPhase = entry.phase;
      lines.push(`\n--- ${entry.phase} ---`);
    }
    const prefix = entry.microstory ? '*' : entry.isEvent ? '!' : '>';
    const tag = entry.outcome ? `[${entry.outcome}] ` : '';
    lines.push(`${prefix} ${tag}${entry.text}`);
  }
  return lines.join('\n');
}
