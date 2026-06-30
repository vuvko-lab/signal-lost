// M0 — prove the DataScript fact store stands up and round-trips.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { initStore, transact, query, db, ds } from '../engine/store.js';

test('store: transact then query round-trips an entity', () => {
  initStore();
  transact([{ ':db/id': -1, kind: 'event', actor: 'EXO-7', outcome: 'partial' }]);
  const res = query('[:find ?o :where [?e "kind" "event"] [?e "outcome" ?o]]');
  assert.deepEqual(res, [['partial']]);
});

test('store: initStore resets prior data', () => {
  initStore();
  transact([{ ':db/id': -1, kind: 'event', actor: 'A' }]);
  initStore(); // reset
  const res = query('[:find ?a :where [?e "actor" ?a]]');
  assert.equal(res.length, 0);
});

test('store: db() returns a queryable snapshot', () => {
  initStore();
  transact([{ ':db/id': -1, kind: 'clock', name: 'Reach the Core', filled: 2 }]);
  const snap = db();
  const res = ds.q('[:find ?n ?f :where [?e "kind" "clock"] [?e "name" ?n] [?e "filled" ?f]]', snap);
  assert.deepEqual(res, [['Reach the Core', 2]]);
});
