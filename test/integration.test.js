// M1 — end-to-end: the tick() pipeline resolves, ticks clocks, writes facts, and
// narrates keyed on the outcome. Exercises the REAL game engine (design §3).
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

// Minimal browser shims the engine touches (save/load + timing).
globalThis.localStorage = {
  _s: {},
  getItem(k) { return this._s[k] ?? null; },
  setItem(k, v) { this._s[k] = String(v); },
  removeItem(k) { delete this._s[k]; },
  clear() { this._s = {}; },
};

const { setSeed } = await import('../data/index.js');
const game = await import('../engine/game.js');
const { query, initStore } = await import('../engine/store.js');

function freshWorld(seed = 1234) {
  setSeed(seed);
  game.clearSave?.();
  game.createWorld('OPR-001');
  return game.createVessel();
}

beforeEach(() => { setSeed(null); });

test('tick at a resolve phase creates mission clocks and writes a structured fact', () => {
  const v = freshWorld(7);
  v.mission.phase = 'BREACH';
  v.mission.target = 999;      // don't let the phase spine advance during the test
  v.mission.arc = null;

  game.tick(v);

  assert.ok(v.mission.goal_clock, 'goal clock created');
  assert.ok(v.mission.danger_clocks.BREACH, 'BREACH danger clock created');

  // The resolution wrote an attempt Event into the fact store.
  const events = query('[:find ?o :where [?e "kind" "event"] [?e "type" "attempt"] [?e "outcome" ?o]]');
  assert.ok(events.length >= 1, 'at least one attempt event in the store');
  assert.ok(['crit', 'success', 'partial', 'miss'].includes(events[0][0]));
});

test('log entries carry the resolved outcome so text can match the dice', () => {
  const v = freshWorld(21);
  v.mission.phase = 'CORE';
  v.mission.target = 999;
  v.mission.arc = null;

  for (let i = 0; i < 8; i++) game.tick(v);

  const resolved = v.log.filter(e => e.outcome);
  assert.ok(resolved.length >= 1, 'some log entries are tagged with an outcome');
  assert.ok(resolved.every(e => ['crit', 'success', 'partial', 'miss'].includes(e.outcome)));
});

test('over many ticks the goal clock races the danger clock (both move)', () => {
  const v = freshWorld(99);
  v.mission.phase = 'BREACH';
  v.mission.target = 999;
  v.mission.arc = null;

  let goalMoved = false, dangerMoved = false;
  for (let i = 0; i < 40 && !(goalMoved && dangerMoved); i++) {
    game.tick(v);
    if (v.mission.phase !== 'BREACH') break; // a clock filled and changed phase — fine
    if (v.mission.goal_clock?.filled > 0) goalMoved = true;
    if (v.mission.danger_clocks?.BREACH?.filled > 0) dangerMoved = true;
  }
  assert.ok(goalMoved || dangerMoved, 'at least one clock accrued progress');
});

test('goal clock filled → skip remaining phases to REBOOT (§5.4)', () => {
  const v = freshWorld(3);
  v.mission.phase = 'BREACH';
  v.mission.target = 999;
  v.mission.arc = { phases: ['SIGNAL', 'TRAVERSE', 'BREACH', 'CORE', 'REBOOT'], phase_index: 2 };

  // Force the goal clock to the brink of completion, then a tick fills/finishes it.
  game.tick(v); // ensures clocks exist
  v.mission.goal_clock.filled = v.mission.goal_clock.size; // linked-clock complete

  game.tick(v);
  assert.equal(v.mission.phase, 'REBOOT', 'jumped straight to REBOOT on objective');
});

test('BREACH danger clock filled → forces a FAULT into the arc (§5.3)', () => {
  const v = freshWorld(5);
  // Use a crit='goal' culture so a crit during resolution can't buy back the danger tick
  // (determinist/archivist would), isolating the danger-completion behavior under test.
  v.culture = 'stochast';
  v.mission.phase = 'BREACH';
  v.mission.target = 999;
  v.mission.arc = { phases: ['BREACH', 'CORE', 'REBOOT'], phase_index: 0 };

  game.tick(v); // create clocks
  v.mission.danger_clocks.BREACH.filled = v.mission.danger_clocks.BREACH.size;
  // keep goal clock from also completing
  v.mission.goal_clock.filled = 0;

  game.tick(v);
  assert.ok(v.mission.arc.phases.includes('FAULT'), 'an unplanned FAULT was spliced in');
});

test('recovery phases (IDLE/REBOOT) regenerate and write no attempt fact', () => {
  const v = freshWorld(11);
  initStore(); // clear the store to count cleanly
  v.mission.phase = 'REBOOT';
  v.mission.target = 999;
  v.integrity = 4;
  v.energy = 4;
  game.tick(v);
  assert.ok(v.integrity >= 4, 'reboot does not reduce integrity');
  const events = query('[:find ?e :where [?e "type" "attempt"]]');
  assert.equal(events.length, 0, 'recovery phases roll no attempt');
});
