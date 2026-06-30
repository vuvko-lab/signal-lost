// M6 — public-domain seeding (§15): expansion banks, found-artifact fragments with provenance,
// and the Action × Domain spark oracle.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  setSeed, DECAY_NOUNS, ELEGIAC_CLOSES, RUIN_PLACES, PD_ARTIFACTS,
  SPARK_ACTIONS, SPARK_DOMAINS, sparkOracle,
} from '../data/index.js';

test('expansion banks are non-empty original vocabulary', () => {
  for (const bank of [DECAY_NOUNS, ELEGIAC_CLOSES, RUIN_PLACES, SPARK_ACTIONS, SPARK_DOMAINS]) {
    assert.ok(Array.isArray(bank) && bank.length >= 8);
    assert.ok(bank.every(s => typeof s === 'string' && s.length > 0));
  }
});

test('every found-artifact fragment carries a public-domain source', () => {
  assert.ok(PD_ARTIFACTS.length >= 5);
  for (const a of PD_ARTIFACTS) {
    assert.ok(a.text && a.text.length > 0, 'has text');
    assert.ok(a.source && /\(\d{4}\)|KJV/.test(a.source), `has a dated/PD source: ${a.source}`);
  }
});

test('found-artifacts exclude the Forster trap (life+70 not PD until 2041, §15.2)', () => {
  // The Machine Stops is US-PD-by-date but NOT PD in life+70 territories — must not be quoted.
  assert.ok(!PD_ARTIFACTS.some(a => /Forster|Machine Stops/i.test(a.source)));
});

test('sparkOracle returns an Action × Domain pairing, deterministic under seed', () => {
  setSeed(1);
  const a = sparkOracle();
  assert.match(a, / × /);
  const [act, dom] = a.split(' × ');
  assert.ok(SPARK_ACTIONS.includes(act));
  assert.ok(SPARK_DOMAINS.includes(dom));
  setSeed(1);
  assert.equal(sparkOracle(), a, 'same seed reproduces');
  setSeed(null);
});
