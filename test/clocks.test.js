// M1 — BitD clocks (design §5).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  createClock, isComplete, tickClock, advanceGoal, advanceDanger,
  goalClockSize, dangerClockSize, mostFilledDanger, dangerFill, buyback,
} from '../engine/clocks.js';

test('createClock: defaults and clamping of bad sizes', () => {
  const c = createClock({ name: 'Reach the Core', kind: 'goal', size: 6 });
  assert.equal(c.filled, 0);
  assert.equal(c.size, 6);
  assert.equal(c.kind, 'goal');
  const bad = createClock({ name: 'x', size: 5 }); // not 4/6/8
  assert.equal(bad.size, 6);
});

test('tickClock: clamps at bounds and reports completion + overflow', () => {
  const c = createClock({ name: 'Security Alert', size: 4 });
  let r = tickClock(c, 3);
  assert.equal(r.filled, 3);
  assert.equal(r.completed, false);
  r = tickClock(c, 3); // would be 6, clamps to 4
  assert.equal(c.filled, 4);
  assert.equal(r.completed, true);
  assert.equal(r.overflow, 2);
  assert.equal(r.delta, 1); // only 1 actually applied
});

test('tickClock: negative delta cannot go below zero', () => {
  const c = createClock({ name: 'x', size: 4 });
  tickClock(c, 2);
  tickClock(c, -5);
  assert.equal(c.filled, 0);
});

test('advanceGoal: success at standard adds 2, crit adds 3', () => {
  const c = createClock({ name: 'goal', kind: 'goal', size: 8 });
  advanceGoal(c, 'success', 'standard');
  assert.equal(c.filled, 2);
  advanceGoal(c, 'crit', 'standard');
  assert.equal(c.filled, 5);
  advanceGoal(c, 'miss', 'great');
  assert.equal(c.filled, 5); // miss adds nothing
});

test('advanceDanger: adds severity, completes the doom clock', () => {
  const c = createClock({ name: 'Cascade Failure', size: 6 });
  advanceDanger(c, 3);
  advanceDanger(c, 3);
  assert.ok(isComplete(c));
});

test('goalClockSize / dangerClockSize scale with depth and phase', () => {
  assert.equal(goalClockSize(0, 4), 6);
  assert.equal(goalClockSize(6), 8);
  assert.equal(dangerClockSize('FAULT'), 8);
  assert.equal(dangerClockSize('SIGNAL'), 4);
});

test('mostFilledDanger / dangerFill pick the highest fill ratio', () => {
  const a = createClock({ name: 'a', size: 8 }); a.filled = 4; // 0.5
  const b = createClock({ name: 'b', size: 4 }); b.filled = 3; // 0.75
  const goal = createClock({ name: 'g', kind: 'goal', size: 4 }); goal.filled = 4; // ignored
  const clocks = [a, b, goal];
  assert.equal(mostFilledDanger(clocks), b);
  assert.equal(dangerFill(clocks), 0.75);
});

test('buyback: removes one tick from the most-filled danger clock', () => {
  const a = createClock({ name: 'a', size: 4 }); a.filled = 3;
  const b = createClock({ name: 'b', size: 4 }); b.filled = 1;
  const hit = buyback([a, b]);
  assert.equal(hit, a);
  assert.equal(a.filled, 2);
  // when nothing has progress, buyback is a no-op
  const empty = createClock({ name: 'c', size: 4 });
  assert.equal(buyback([empty]), null);
});
