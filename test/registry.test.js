// #4 — flat addressable template registry: every bucket reachable by one explicit key.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  TEMPLATE_BUCKETS, listBuckets, getBucket, bucketSource, allTemplates,
} from '../data/registry.js';
import { PHASE_OUTCOME_TEMPLATES, PHASE_TEMPLATES } from '../data/templates.js';

test('registry addresses phase, outcome, relay, interaction, pattern buckets by key', () => {
  assert.ok(getBucket('phase/SIGNAL'), 'phase bucket');
  assert.ok(getBucket('outcome/SIGNAL/partial'), 'nested outcome bucket');
  assert.ok(getBucket('relay/BREACH'), 'relay bucket');
  assert.ok(getBucket('interaction/distress') || getBucket('interaction/relay'), 'interaction bucket');
  assert.ok(getBucket('pattern/revenant'), 'pattern bucket');
  assert.equal(getBucket('nope/missing'), null);
});

test('buckets are LIVE references to the underlying tables', () => {
  assert.equal(getBucket('phase/SIGNAL'), PHASE_TEMPLATES.SIGNAL);
  assert.equal(getBucket('outcome/SIGNAL/partial'), PHASE_OUTCOME_TEMPLATES.SIGNAL.partial);
});

test('bucketSource maps a key back to file + table + key path (for injection)', () => {
  assert.deepEqual(bucketSource('outcome/SIGNAL/partial'),
    { file: 'templates.js', table: 'PHASE_OUTCOME_TEMPLATES', path: ['SIGNAL', 'partial'] });
  assert.deepEqual(bucketSource('pattern/revenant'),
    { file: 'patterns-text.js', table: 'PATTERN_TEMPLATES', path: ['revenant'] });
});

test('listBuckets/allTemplates cover everything, with no empty bucket', () => {
  const keys = listBuckets();
  assert.ok(keys.length > 30, `expected many buckets, got ${keys.length}`);
  for (const k of keys) assert.ok(getBucket(k).length > 0, `bucket ${k} is non-empty`);
  const flat = allTemplates();
  assert.ok(flat.every(x => typeof x.template === 'string' && x.key));
  assert.ok(flat.length > keys.length, 'more templates than buckets');
});
