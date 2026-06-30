// M4 go-criteria (§13.3): a vessel hears a mesh distress call it cannot physically reach,
// an unanswered_call fact is written, and the sifter surfaces the gap. Plus: degrading the
// satellite partitions mesh interactions.
import { test } from 'node:test';
import assert from 'node:assert/strict';

globalThis.localStorage = {
  _s: {}, getItem(k) { return this._s[k] ?? null; },
  setItem(k, v) { this._s[k] = String(v); }, removeItem(k) { delete this._s[k]; }, clear() { this._s = {}; },
};
let _t = 0; globalThis.Date.now = () => (_t += 1000);

const { setSeed } = await import('../data/index.js');
const game = await import('../engine/game.js');
const { query } = await import('../engine/store.js');
const sift = await import('../engine/sift.js');
const { physicallyReachable } = await import('../engine/world.js');

test('heard-but-unreachable distress → unanswered_call fact the sifter surfaces', () => {
  setSeed(42);
  game.clearSave();
  const st = game.createWorld('OPR-W');
  const responder = game.connectFromField();
  const distressed = game.connectFromField();

  // Find a non-adjacent zone pair so the bodies cannot reach each other.
  const labels = st.world.zones.map(z => z.label);
  let pair = null;
  for (const a of labels) for (const b of labels) {
    if (a !== b && !physicallyReachable(st.world, a, b)) { pair = [a, b]; break; }
    if (pair) break;
  }
  assert.ok(pair, 'the 5-zone graph has a non-adjacent pair');

  const setZone = (v, label) => { v.location = label; v.body_node = label; v.locationData = st.world.zones.find(z => z.label === label); };
  setZone(responder, pair[0]);
  setZone(distressed, pair[1]);
  st.world.satellite_health = 5;            // global mesh → the call is HEARD
  responder.mission.phase = 'IDLE';
  responder.mission.target = 99999;

  for (let i = 0; i < 250; i++) {
    distressed.integrity = 2;               // stays in distress
    setZone(responder, pair[0]);            // pin positions (IDLE doesn't move, but be safe)
    setZone(distressed, pair[1]);
    game.tick(responder);
  }

  const calls = query('[:find ?e :where [?e "kind" "event"] [?e "type" "unanswered_call"]]');
  assert.ok(calls.length >= 1, 'an unanswered call was recorded');

  const surfaced = sift.sift({ nameOf: id => id }).filter(m => m.pattern === 'unanswered_call');
  assert.ok(surfaced.length >= 1, 'the sifter surfaces the unreached gap');
});
