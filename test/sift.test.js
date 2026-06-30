// M2 — relationships/impressions persistence + retrospective pattern runner (§6.2, §7.2).
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {}, clear() {} };

const { initStore, transact } = await import('../engine/store.js');
const sift = await import('../engine/sift.js');

beforeEach(() => initStore());

// Helper: write a minimal attempt event with a monotonic t.
let _t = 0;
function event(over) {
  _t += 1;
  transact([{ ':db/id': -1, kind: 'event', type: 'attempt', t: _t, ...over }]);
  return _t;
}

test('relationships: bump creates then accumulates charge', () => {
  assert.equal(sift.getCharge('A', 'B'), 0);
  sift.bumpRelationship('A', 'B', 2);
  sift.bumpRelationship('A', 'B', -3);
  assert.equal(sift.getCharge('A', 'B'), -1);
  assert.equal(sift.getCharge('B', 'A'), 0); // directional
});

test('impressions: fold into charge and are queryable with their cause', () => {
  const cause = event({ actor: 'A', target: 'B', outcome: 'miss' });
  sift.addImpression('B', 'A', -2, cause);
  assert.equal(sift.getCharge('B', 'A'), -2);
  assert.ok(sift.hasGrudge('B', 'A'));
  const imps = sift.impressionsOf('B', 'A');
  assert.equal(imps.length, 1);
  assert.equal(imps[0].cause_event_id, cause);
});

test('pattern: cascade of failures needs 3+ misses on the same rating', () => {
  for (let i = 0; i < 3; i++) event({ actor: 'EXO-7', action_rating: 'hardware', outcome: 'miss' });
  event({ actor: 'EXO-7', action_rating: 'interface', outcome: 'miss' }); // different rating
  const matches = sift.sift().filter(m => m.pattern === 'cascade_of_failures');
  assert.equal(matches.length, 1);
  assert.equal(matches[0].actor, 'EXO-7');
  assert.match(matches[0].text, /HARDWARE/);
});

test('pattern: cascade does NOT fire on 2 misses', () => {
  event({ actor: 'X', action_rating: 'research', outcome: 'miss' });
  event({ actor: 'X', action_rating: 'research', outcome: 'miss' });
  const matches = sift.sift().filter(m => m.pattern === 'cascade_of_failures');
  assert.equal(matches.length, 0);
});

test('pattern: betrayed signal fires when trust is followed by harm', () => {
  const aid = event({ actor: 'A', target: 'B', type: 'interaction', outcome: 'success' });
  sift.addImpression('B', 'A', +2, aid); // B trusts A (A helped)
  const harm = event({ actor: 'A', target: 'B', type: 'interaction', outcome: 'miss' });
  sift.addImpression('B', 'A', -3, harm); // later, A fails/harms B

  const matches = sift.sift().filter(m => m.pattern === 'betrayed_signal');
  assert.equal(matches.length, 1);
  assert.equal(matches[0].actor, 'B');
  assert.equal(matches[0].target, 'A');
});

test('pattern: betrayed signal is GUARDED by reconciliation (not-join)', () => {
  const aid = event({ actor: 'A', target: 'B', outcome: 'success' });
  sift.addImpression('B', 'A', +2, aid);
  const harm = event({ actor: 'A', target: 'B', outcome: 'miss' });
  sift.addImpression('B', 'A', -3, harm);
  const reconcile = event({ actor: 'A', target: 'B', outcome: 'success' }); // they make up after
  sift.addImpression('B', 'A', +2, reconcile);

  const matches = sift.sift().filter(m => m.pattern === 'betrayed_signal');
  assert.equal(matches.length, 0, 'reconciliation after the betrayal cancels the pattern');
});

test('pattern: pyrrhic breach fires when a goal fills with danger ≥ 75%', () => {
  transact([{ ':db/id': -1, kind: 'clock_fill', clock_kind: 'goal', actor: 'NASOD-2', danger_ratio: 0.8, phase: 'BREACH', t: 1 }]);
  transact([{ ':db/id': -2, kind: 'clock_fill', clock_kind: 'goal', actor: 'OTHER', danger_ratio: 0.3, phase: 'CORE', t: 2 }]);
  const matches = sift.sift().filter(m => m.pattern === 'pyrrhic_breach');
  assert.equal(matches.length, 1);
  assert.equal(matches[0].actor, 'NASOD-2');
});

test('pattern: last of a culture fires at exactly one vessel', () => {
  const matches = sift.sift({ cultureCounts: { swarm: 1, determinist: 3 } })
    .filter(m => m.pattern === 'last_of_a_culture');
  assert.equal(matches.length, 1);
  assert.match(matches[0].text, /swarm/);
});
