// M3 — faction clocks: per-culture long-term agenda, advanced by missions/phenomena,
// reshaping (never failing) the world when filled (§5.3, §12).
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

globalThis.localStorage = {
  _s: {}, getItem(k) { return this._s[k] ?? null; },
  setItem(k, v) { this._s[k] = String(v); }, removeItem(k) { delete this._s[k]; }, clear() { this._s = {}; },
};
let _t = 0; globalThis.Date.now = () => (_t += 1000);

const { setSeed, CULTURE_KEYS } = await import('../data/index.js');
const game = await import('../engine/game.js');

beforeEach(() => { setSeed(7); game.clearSave(); });

test('createWorld seeds one faction clock per culture', () => {
  const st = game.createWorld('OPR-F');
  const fc = st.world.faction_clocks;
  assert.equal(Object.keys(fc).length, CULTURE_KEYS.length);
  for (const c of CULTURE_KEYS) {
    assert.equal(fc[c].kind, 'faction');
    assert.equal(fc[c].size, 8);
    assert.equal(fc[c].filled, 0);
  }
});

test('completing a mission advances the vessel culture\'s faction clock', () => {
  const st = game.createWorld('OPR-F');
  const v = game.createVessel();
  const before = st.world.faction_clocks[v.culture].filled;

  // Stage a vessel one tick from finishing its arc (→ IDLE = mission complete).
  v.mission = {
    phase: 'REBOOT', arc: { phases: ['REBOOT'], phase_index: 0 },
    progress: 5, target: 1, arc_count: 0, danger_clocks: {}, goal_clock: null,
  };
  game.tick(v);

  assert.equal(st.world.faction_clocks[v.culture].filled, before + 1);
});

test('a filled faction clock reshapes the world and resets (never fails)', () => {
  const st = game.createWorld('OPR-F');
  const v = game.createVessel();
  st.world.faction_clocks[v.culture].filled = st.world.faction_clocks[v.culture].size - 1; // brink

  v.mission = {
    phase: 'REBOOT', arc: { phases: ['REBOOT'], phase_index: 0 },
    progress: 5, target: 1, arc_count: 0, danger_clocks: {}, goal_clock: null,
  };
  game.tick(v);

  // Reset to 0 (perpetual), a surge recorded for that culture, and a zone now controlled.
  assert.equal(st.world.faction_clocks[v.culture].filled, 0);
  assert.equal(st.world.faction_surge.culture, v.culture);
  assert.ok(st.world.zones.some(z => z.controlled_by === v.culture), 'a zone shifted control');
});
