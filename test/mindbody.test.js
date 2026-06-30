// M5 — mind/body: egocast on body-death, infomorph drift, sleeving a new chassis, true death
// without mesh, memory surviving the body, and cross-body patterns (§14).
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

globalThis.localStorage = {
  _s: {}, getItem(k) { return this._s[k] ?? null; },
  setItem(k, v) { this._s[k] = String(v); }, removeItem(k) { delete this._s[k]; }, clear() { this._s = {}; },
};
let _t = 0; globalThis.Date.now = () => (_t += 1000);

const { setSeed } = await import('../data/index.js');
const game = await import('../engine/game.js');
const { initStore, transact } = await import('../engine/store.js');
const sift = await import('../engine/sift.js');

beforeEach(() => { setSeed(5); game.clearSave(); });

function lone(culture, sat = 5) {
  game.createWorld('OPR-M');
  const st = game.getState();
  st.world.satellite_health = sat;
  const v = game.connectFromField();
  v.culture = culture;
  v.mission.phase = 'IDLE';      // recovery phase: tick won't add harm, integrity stays as set
  v.mission.target = 99999;
  return { st, v };
}

test('body-death WITH mesh + a willing mind → egocast to infomorph (mind survives)', () => {
  const { st, v } = lone('archivist', 5); // archivist almost always egocasts
  v.integrity = 0;
  game.tick(v);
  assert.ok(st.vessels.includes(v), 'mind still present');
  assert.equal(v.infomorph, true, 'now a bodiless infomorph');
  assert.equal(v.transfers, 1);
});

test('body-death WITHOUT mesh → true death (mind lost, removed)', () => {
  const { st, v } = lone('archivist', 0); // SAT 0 → no mesh, no egocast possible
  const id = v.id;
  v.integrity = 0;
  game.tick(v);
  assert.ok(!st.vessels.some(x => x.id === id), 'removed from monitored vessels');
});

test('an infomorph sleeves a fresh chassis, keeping its memory', () => {
  const { st, v } = lone('archivist', 5);
  // Give the mind a strong grudge before it loses its body.
  sift.addImpression(v.id, 'TRAITOR', -5, 1);
  v.integrity = 0;
  game.tick(v);                 // → infomorph
  assert.equal(v.infomorph, true);
  v.sleeve_countdown = 1;
  game.tick(v);                 // → sleeve
  assert.equal(v.infomorph, false, 'back in a body');
  assert.ok(v.integrity > 0, 'new chassis has integrity');
  assert.equal(v.body_count, 2);
  // The strong grudge survived the body that formed it (memory is mind-side, §14.6).
  assert.ok(sift.getCharge(v.id, 'TRAITOR') < 0, 'memory persisted across bodies');
});

test('body implants are lost when the mind sleeves a new chassis (§14.3)', () => {
  const { st, v } = lone('archivist', 5);
  // Install a hardware implant (+2 actuation), boosting the body skill.
  v.skills.hardware = 1;
  v.implants = [{ name: 'servo actuators', skill: 'hardware', bonus: 2 }];
  v.skills.hardware = 3; // base 1 + implant 2
  v.integrity = 0;
  game.tick(v);            // egocast → infomorph
  v.sleeve_countdown = 1;
  game.tick(v);            // sleeve → implant lost
  assert.equal(v.implants.length, 0, 'implants gone with the old body');
  assert.equal(v.skills.hardware, 1, 'the implant bonus unwound to the innate rating');
});

test('forgetWeakestImpression drops the least-charged memory first', () => {
  initStore();
  sift.addImpression('M', 'weak', -1, 1);
  sift.addImpression('M', 'strong', -5, 2);
  const dropped = sift.forgetWeakestImpression('M');
  assert.equal(dropped, -1, 'the weak impression goes first');
  assert.equal(sift.getCharge('M', 'strong'), -5, 'the strong one remains');
  assert.equal(sift.getCharge('M', 'weak'), 0, 'the weak one is gone');
});

test('cross-body patterns: Revenant, Ship of Theseus, Lineage', () => {
  initStore();
  // A mind that transferred once and holds a grudge → Revenant.
  transact([{ ':db/id': -1, kind: 'event', type: 'transfer', t: 1, actor: 'GHOST' }]);
  sift.addImpression('GHOST', 'BETRAYER', -4, 1);
  // A mind that transferred twice → Ship of Theseus.
  transact([{ ':db/id': -1, kind: 'event', type: 'transfer', t: 2, actor: 'DRIFT' }]);
  transact([{ ':db/id': -1, kind: 'event', type: 'transfer', t: 3, actor: 'DRIFT' }]);
  // A mind that sleeved into its 3rd body → Lineage.
  transact([{ ':db/id': -1, kind: 'event', type: 'sleeve', t: 4, actor: 'CHAIN', body_count: 3 }]);

  const ids = sift.sift({ nameOf: x => x }).map(m => m.pattern);
  assert.ok(ids.includes('revenant'));
  assert.ok(ids.includes('ship_of_theseus'));
  assert.ok(ids.includes('lineage'));
});
