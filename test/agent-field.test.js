// M3.5 — the operator connects to autonomous agents from a persistent field, rather than
// spawning them; disconnecting returns them alive; the field survives save/load (§17).
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

globalThis.localStorage = {
  _s: {}, getItem(k) { return this._s[k] ?? null; },
  setItem(k, v) { this._s[k] = String(v); }, removeItem(k) { delete this._s[k]; }, clear() { this._s = {}; },
};
let _t = 0; globalThis.Date.now = () => (_t += 1000);

const { setSeed } = await import('../data/index.js');
const game = await import('../engine/game.js');

beforeEach(() => { setSeed(3); game.clearSave(); });

test('createWorld pre-seeds a field of un-monitored agents', () => {
  const st = game.createWorld('OPR-A');
  assert.ok(Array.isArray(st.world.field));
  assert.ok(st.world.field.length >= 6, 'world is already populated');
  assert.equal(st.vessels.length, 0, 'nobody is monitored yet');
});

test('connectFromField monitors an existing field agent (does not spawn)', () => {
  const st = game.createWorld('OPR-B');
  const fieldIds = st.world.field.map(a => a.id);
  const before = st.world.field.length;

  const agent = game.connectFromField();
  assert.ok(fieldIds.includes(agent.id), 'connected agent came from the field');
  assert.ok(st.vessels.includes(agent), 'agent is now monitored');
  assert.ok(!st.world.field.includes(agent), 'agent left the field');
  // Field replenishes so SCAN always has someone.
  assert.ok(st.world.field.length >= before - 1);
});

test('disconnect returns the agent to the field ALIVE', () => {
  const st = game.createWorld('OPR-C');
  const agent = game.connectFromField();
  const id = agent.id;

  const returned = game.disconnectVessel(id);
  assert.equal(returned.id, id);
  assert.ok(!st.vessels.some(v => v.id === id), 'no longer monitored');
  assert.ok(st.world.field.some(a => a.id === id), 'back in the field, still exists');
});

test('an agent persists in the field across save/load', () => {
  const st = game.createWorld('OPR-D');
  const agent = game.connectFromField();
  const id = agent.id;
  game.disconnectVessel(id);   // back to field + save()

  const loaded = game.load();
  assert.ok(loaded, 'save round-trips');
  assert.ok(loaded.world.field.some(a => a.id === id), 'the agent is still living in the field');
});

test('all agents (monitored + field) have unique designations', () => {
  const st = game.createWorld('OPR-E');
  game.connectFromField();
  game.connectFromField();
  const names = [...st.vessels, ...st.world.field].map(a => a.designation);
  assert.equal(new Set(names).size, names.length, 'no duplicate designations across the population');
});
