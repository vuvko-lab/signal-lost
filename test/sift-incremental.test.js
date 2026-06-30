// M3 — incremental sifting (foreshadows) + surprise ranking (§7.3).
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {}, clear() {} };
const { initStore, transact } = await import('../engine/store.js');
const sift = await import('../engine/sift.js');

beforeEach(() => initStore());

test('foreshadow: doom_imminent fires when a danger clock is one tick from full', () => {
  const out = sift.incrementalSift({
    nameOf: () => 'HEXA-4',
    live: { nearDoom: [{ actor: 'v1', clock: 'Security Alert' }], coLocated: [] },
  }).filter(m => m.pattern === 'doom_imminent');
  assert.equal(out.length, 1);
  assert.match(out[0].text, /Security Alert/);
  assert.equal(out[0].kind, 'foreshadow');
});

test('foreshadow: revenge_proximity needs a grudge AND co-location', () => {
  // No grudge yet → no foreshadow even when co-located.
  let out = sift.incrementalSift({ live: { coLocated: [{ a: 'A', b: 'B' }] } })
    .filter(m => m.pattern === 'revenge_proximity');
  assert.equal(out.length, 0);

  sift.bumpRelationship('A', 'B', -4); // A now resents B
  out = sift.incrementalSift({ nameOf: x => x, live: { coLocated: [{ a: 'A', b: 'B' }] } })
    .filter(m => m.pattern === 'revenge_proximity');
  assert.equal(out.length, 1);
  assert.equal(out[0].actor, 'A');
  assert.equal(out[0].target, 'B');
});

test('foreshadow: cascade_warning fires at exactly 2 misses, not 3', () => {
  for (let i = 0; i < 2; i++) transact([{ ':db/id': -1, kind: 'event', outcome: 'miss', actor: 'X', action_rating: 'hardware', t: i }]);
  const out = sift.incrementalSift({ nameOf: x => x }).filter(m => m.pattern === 'cascade_warning');
  assert.equal(out.length, 1);
});

test('selectUnexpected: rarer + less-seen patterns win', () => {
  const matches = [
    { pattern: 'common', surprise: 1 },
    { pattern: 'rare', surprise: 3 },
  ];
  // With nothing seen, the higher-surprise one wins.
  assert.equal(sift.selectUnexpected(matches, {}).pattern, 'rare');
  // Once 'rare' has been shown a lot, 'common' becomes the unexpected one.
  assert.equal(sift.selectUnexpected(matches, { rare: 10 }).pattern, 'common');
});

test('selectUnexpected: empty input → null', () => {
  assert.equal(sift.selectUnexpected([], {}), null);
});
