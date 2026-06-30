// === BitD CLOCKS (redesign §5) ===
// A clock is a segmented progress dial. The mission is a *race*: the goal clock vs the
// active danger clock(s) — objective-before-doom is the core tension of every arc.
// This module is the pure clock layer (create / tick / query). Mission-affecting
// completion side effects (phase skip/insert, faction reshape) are dispatched by game.js,
// which owns mission state — see handleClockCompletion there.

import { CLOCK_SIZES, PHASE_DANGER_SIZE } from '../data/index.js';
import { goalTicks } from './resolve.js';

let _clockSeq = 0;

// kind ∈ {goal, danger, faction, race}; size ∈ {4,6,8}; filled ∈ [0,size].
export function createClock({ name, kind = 'danger', size = 6, owner = null, links = [] }) {
  if (!CLOCK_SIZES.includes(size)) size = 6;
  return { id: `clock_${++_clockSeq}`, name, kind, size, filled: 0, owner, links: [...links] };
}

export function isComplete(clock) {
  return !!clock && clock.filled >= clock.size;
}

// Add (or remove, with a negative delta) ticks, clamped to [0,size].
// Returns { delta (applied), filled, completed, overflow }.
export function tickClock(clock, delta) {
  const before = clock.filled;
  clock.filled = Math.max(0, Math.min(clock.size, before + delta));
  const applied = clock.filled - before;
  return {
    delta: applied,
    filled: clock.filled,
    completed: isComplete(clock),
    overflow: Math.max(0, before + delta - clock.size),
  };
}

// Goal clock advances by effect on success/crit, effect−1 on partial (§5.2).
export function advanceGoal(clock, outcome, effect) {
  return tickClock(clock, goalTicks(outcome, effect));
}

// Danger clock advances by surviving-complication severity (§5.2).
export function advanceDanger(clock, severity) {
  return tickClock(clock, Math.max(0, severity | 0));
}

// --- sizing (§5.1) -----------------------------------------------------------

// Goal-clock size scales with mission depth: deeper arcs are "daunting" (8).
export function goalClockSize(arcCount = 0, phaseCount = 4) {
  if (arcCount >= 6 || phaseCount >= 6) return 8;
  if (arcCount >= 2 || phaseCount >= 4) return 6;
  return 4;
}

export function dangerClockSize(phase) {
  return PHASE_DANGER_SIZE[phase] || 6;
}

// --- queries used by the resolution context (§4.2) ---------------------------

// The most-filled active danger clock (by fill ratio).
export function mostFilledDanger(clocks = []) {
  let best = null, bestRatio = -1;
  for (const c of clocks) {
    if (c.kind !== 'danger') continue;
    const ratio = c.size ? c.filled / c.size : 0;
    if (ratio > bestRatio) { bestRatio = ratio; best = c; }
  }
  return best;
}

// Fill ratio (0..1) of the most-filled danger clock — feeds ctx.dangerClockFill.
export function dangerFill(clocks = []) {
  const c = mostFilledDanger(clocks);
  return c && c.size ? c.filled / c.size : 0;
}

// Crit buy-back (§5.2): remove one tick from the most-filled danger clock.
// Returns the clock affected (or null if none had progress).
export function buyback(clocks = []) {
  const c = mostFilledDanger(clocks);
  if (c && c.filled > 0) { c.filled -= 1; return c; }
  return null;
}

// Test seam: reset the id counter so ids are predictable across test files.
export function _resetClockSeq() { _clockSeq = 0; }
