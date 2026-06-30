// Phenomena redesign: random phenomena are cooldown-gated (no back-to-back), some are
// EMERGENT (caused by a vessel cracking a quarantined section), all are siftable facts, and
// the sifter attributes an unleashing to its causer.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

globalThis.localStorage = {
  _s: {}, getItem(k) { return this._s[k] ?? null; },
  setItem(k, v) { this._s[k] = String(v); }, removeItem(k) { delete this._s[k]; }, clear() { this._s = {}; },
};
let _t = 0; globalThis.Date.now = () => _t;

const { setSeed } = await import('../data/index.js');
const game = await import('../engine/game.js');
const { query } = await import('../engine/store.js');
const sift = await import('../engine/sift.js');

beforeEach(() => { setSeed(9); game.clearSave(); });

test('a random phenomenon writes a siftable fact and is cooldown-gated', () => {
  _t = 0;
  game.createWorld('OPR-P');
  game.createVessel();
  const st = game.getState();
  st.global_events.next_event_at = 0;     // allow firing now

  _t = 10_000;
  const first = game.checkGlobalEvent();
  assert.ok(first, 'a phenomenon fired');
  const facts = query('[:find ?id :where [?e "kind" "event"] [?e "type" "phenomenon"] [?e "phenomenon" ?id]]');
  assert.ok(facts.length >= 1, 'phenomenon written as a structured fact');

  // Immediately eligible again by the timer, but the SAME phenomenon is on cooldown → the
  // recent-history + cooldown guards prevent it repeating right away.
  st.global_events.next_event_at = 0;
  _t = 20_000;
  const second = game.checkGlobalEvent();
  assert.ok(!second || second.id !== first.id, 'the same phenomenon does not fire back-to-back');
});

test('an emergent phenomenon fires when a vessel cracks a quarantined zone, attributed to it', () => {
  _t = 0;
  game.createWorld('OPR-E');
  const v = game.createVessel();
  const st = game.getState();
  // Put the vessel in a waste zone, breaching, and force a success so it "opens" the section.
  const waste = st.world.zones.find(z => z.type === 'waste')
    || (st.world.zones[0].type = 'waste', st.world.zones[0]);
  v.location = waste.label; v.locationData = waste; v.body_node = waste.label;
  v.mission.phase = 'BREACH';

  // Drive ticks; emergent nanoswarm should fire on a successful BREACH in the waste.
  let fired = false;
  for (let i = 0; i < 120 && !fired; i++) {
    _t += 1000;
    v.location = waste.label; v.locationData = waste; v.mission.phase = 'BREACH'; v.mission.target = 999;
    v.integrity = 8; v.energy = 8;            // keep it alive and breaching
    game.tick(v);
    fired = query('[:find ?e :where [?e "type" "phenomenon"] [?e "trigger" "emergent"]]').length > 0;
  }
  assert.ok(fired, 'an emergent phenomenon was unleashed by the breach');

  const emergent = query('[:find ?actor ?zone :where [?e "type" "phenomenon"] [?e "trigger" "emergent"] [?e "actor" ?actor] [?e "zone" ?zone]]');
  assert.equal(emergent[0][0], v.id, 'attributed to the causing vessel');

  // The sifter surfaces the unleashing.
  const matches = sift.sift({ nameOf: id => (id === v.id ? 'CULPRIT' : id) }).filter(m => m.pattern === 'unleashed');
  assert.ok(matches.length >= 1, 'unleashed pattern surfaces');
  assert.match(matches[0].text, /CULPRIT/);
});
