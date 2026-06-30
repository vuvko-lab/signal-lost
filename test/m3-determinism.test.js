// M3 go-criteria (§11): the same seed reproduces the same sifted story exactly; different
// seeds diverge into recognizably different stories. Validates full determinism + emergence.
import { test } from 'node:test';
import assert from 'node:assert/strict';

globalThis.localStorage = {
  _s: {}, getItem(k) { return this._s[k] ?? null; },
  setItem(k, v) { this._s[k] = String(v); }, removeItem(k) { delete this._s[k]; }, clear() { this._s = {}; },
};

const { setSeed } = await import('../data/index.js');
const game = await import('../engine/game.js');

// Run a fully deterministic simulation and return the sequence of surfaced microstories.
function runSim(seed, { vessels = 4, steps = 1500 } = {}) {
  let t = 0;
  globalThis.Date.now = () => t;
  setSeed(seed);
  game.clearSave();
  game.createWorld('OPR-SIM');
  const monitored = [];
  for (let i = 0; i < vessels; i++) monitored.push(game.connectFromField());

  const stories = [];
  const st = game.getState();
  for (let step = 0; step < steps; step++) {
    t += 1000;
    for (const v of [...st.vessels]) {
      if (t >= v.nextTick) {
        const before = v.log.length;
        game.tick(v);
        for (let i = before; i < v.log.length; i++) {
          if (v.log[i].microstory) stories.push(`${v.log[i].microstory}|${v.log[i].text}`);
        }
      }
    }
  }
  return stories;
}

test('same seed reproduces the same sifted story exactly', () => {
  const a = runSim(2024);
  const b = runSim(2024);
  assert.deepEqual(a, b, 'identical seed → identical microstory sequence');
});

test('different seeds diverge into recognizably different stories', () => {
  const a = runSim(2024);
  const b = runSim(9999);
  // They should not be identical sequences (emergent divergence).
  assert.notDeepEqual(a, b);
  // And the runs should actually produce stories (the engine is alive).
  assert.ok(a.length > 0 && b.length > 0, 'both runs surface microstories');
});
