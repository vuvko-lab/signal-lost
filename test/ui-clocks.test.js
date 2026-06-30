// M1 — clock dial markup (design §5 UI). renderClocksHTML is pure string-building, so we
// can assert the rendered segments without a DOM.
import { test } from 'node:test';
import assert from 'node:assert/strict';

globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {}, clear() {} };
const { renderClocksHTML } = await import('../js/ui.js');

function vesselWithClocks() {
  return {
    mission: {
      phase: 'BREACH',
      goal_clock: { name: 'Reach the Core', kind: 'goal', size: 6, filled: 2 },
      danger_clocks: {
        BREACH: { name: 'Security Alert', kind: 'danger', size: 4, filled: 3 },
        FAULT: { name: 'Cascade Failure', kind: 'danger', size: 8, filled: 1 },
      },
    },
  };
}

test('renderClocksHTML: shows goal clock and the active phase danger clock', () => {
  const html = renderClocksHTML(vesselWithClocks());
  assert.match(html, /clock-goal/);
  assert.match(html, /Reach the Core/);
  assert.match(html, /clock-danger/);
  assert.match(html, /Security Alert/);
  // Only the active phase's danger clock (BREACH), not FAULT's.
  assert.doesNotMatch(html, /Cascade Failure/);
});

test('renderClocksHTML: filled segment count matches clock.filled', () => {
  const html = renderClocksHTML(vesselWithClocks());
  const goalFilled = (html.match(/clock-goal[\s\S]*?<\/div>/)[0].match(/clock-seg filled/g) || []).length;
  assert.equal(goalFilled, 2);
});

test('renderClocksHTML: no clocks → idle placeholder', () => {
  const html = renderClocksHTML({ mission: { phase: 'IDLE', danger_clocks: {} } });
  assert.match(html, /no active clocks/);
});
