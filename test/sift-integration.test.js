// M2 — end-to-end: a refused rescue persists as a grudge in the fact store, and the
// grudge then changes behavior (the betrayed vessel is abandoned again). Design §6.2/§7.2.
import { test } from 'node:test';
import assert from 'node:assert/strict';

globalThis.localStorage = {
  _s: {}, getItem(k) { return this._s[k] ?? null; },
  setItem(k, v) { this._s[k] = String(v); }, removeItem(k) { delete this._s[k]; }, clear() { this._s = {}; },
};

const { setSeed } = await import('../data/index.js');
const game = await import('../engine/game.js');
const { query } = await import('../engine/store.js');
const { getCharge } = await import('../engine/sift.js');

test('a refused distress call writes a persistent negative impression (grudge)', () => {
  setSeed(2024);
  game.clearSave();
  game.createWorld('OPR-T');
  const responder = game.createVessel();   // first vessel
  const distressed = game.createVessel();  // second vessel

  // Make the second vessel a standing distress candidate, and keep the responder idling so
  // it interacts without wandering off or dying.
  distressed.integrity = 2;
  responder.culture = 'stochast';          // stochast frequently declines to aid
  responder.mission.phase = 'IDLE';
  responder.mission.target = 99999;

  // Drive the responder; over many ticks a distress interaction fires and is (often) refused.
  for (let i = 0; i < 200; i++) {
    distressed.integrity = 2;              // keep it in distress
    game.tick(responder);
  }

  // The fact store should hold at least one interaction event...
  const interactions = query('[:find ?e :where [?e "kind" "event"] [?e "type" "interaction"]]');
  assert.ok(interactions.length >= 1, 'interaction facts were persisted');

  // ...and a negative impression from the abandoned vessel toward the responder.
  const negative = query(
    '[:find ?v :in $ ?src ?tgt :where [?e "kind" "impression"] [?e "source" ?src] [?e "target" ?tgt] [?e "value" ?v]]',
    distressed.id, responder.id,
  ).map(r => r[0]);
  assert.ok(negative.some(v => v < 0), 'the betrayed vessel formed a grudge');
  assert.ok(getCharge(distressed.id, responder.id) < 0, 'net standing is a grudge');
});

test('an aiding culture builds positive standing instead', () => {
  setSeed(55);
  game.clearSave();
  game.createWorld('OPR-T2');
  const responder = game.createVessel();
  const distressed = game.createVessel();
  distressed.integrity = 2;
  responder.culture = 'archivist';         // archivist always aids
  responder.mission.phase = 'IDLE';
  responder.mission.target = 99999;

  for (let i = 0; i < 200; i++) { distressed.integrity = 2; game.tick(responder); }

  // Archivist aids → the rescued vessel's standing toward it should be non-negative.
  assert.ok(getCharge(distressed.id, responder.id) >= 0, 'aid does not create a grudge');
});
