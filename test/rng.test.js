// M0 — seedable RNG is deterministic under a seed and resets to Math.random.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setSeed, rand, randInt } from '../data/index.js';

test('rng: same seed produces same stream', () => {
  setSeed(42);
  const a = [rand(), rand(), rand()];
  setSeed(42);
  const b = [rand(), rand(), rand()];
  assert.deepEqual(a, b);
});

test('rng: different seeds diverge', () => {
  setSeed(1);
  const a = rand();
  setSeed(2);
  const b = rand();
  assert.notEqual(a, b);
});

test('rng: randInt stays within bounds and is seed-stable', () => {
  setSeed(7);
  const seq = Array.from({ length: 50 }, () => randInt(1, 20));
  assert.ok(seq.every(n => n >= 1 && n <= 20));
  setSeed(7);
  const seq2 = Array.from({ length: 50 }, () => randInt(1, 20));
  assert.deepEqual(seq, seq2);
  setSeed(null); // restore live randomness for other tests
});
