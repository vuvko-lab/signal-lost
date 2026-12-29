#!/usr/bin/env node
// === SIGNAL LOST: WORLD SIMULATION ===
// Runs many worlds without an operator, measures them, and fails on broken text,
// broken links, or a seed that does not replay.
// Run: node tests/simulate.mjs [--worlds 40] [--hours 6]

import { fork } from 'node:child_process';
import { availableParallelism } from 'node:os';

let now = 1e12;
const realNow = Date.now;
Date.now = () => now;

const G = await import('../js/game.js');
const { living, entity } = await import('../js/world.js');
const { CULTURE_KEYS } = await import('../js/data.js');

const args = process.argv.slice(2);
const arg = (name, def) => { const i = args.indexOf(`--${name}`); return i === -1 ? def : Number(args[i + 1]); };
const WORLDS = arg('worlds', 40);
const HOURS = arg('hours', 6);
const DECAY = 450 * 1000;

// `poke` lets a check act as the operator.
function runWorld(seed, hours, poke = () => {}) {
  now = 1e12;
  const born = {}, lives = [];
  G.setCallbacks({ onLost: id => lives.push((now - (born[id] ?? 1e12)) / 60000) });
  G.createWorld('TEST', seed);
  G.createVessel();
  G.createVessel();
  let decay = now + DECAY;
  for (const end = now + hours * 3600000; now < end; now += 1000) {
    for (const a of living()) {
      born[a.id] ??= now;
      if (now >= a.nextTick) G.tick(a);
    }
    G.worldTick();
    if (now >= decay) { G.decaySat(); decay = now + DECAY; }
    poke(G.getState());
  }
  return { world: G.getState(), lives };
}

const journal = w => w.entries.map(e => `${e.id} ${e.text}`).join('\n');

function problems(w) {
  const bad = [];
  const ids = new Set(w.entries.map(e => e.id));
  for (const e of w.entries) {
    if (/undefined|null|NaN|\{|\}/.test(e.text) || /(^|[^\w"'!.])\?/.test(e.text)) bad.push(`text: ${e.text}`);
    for (const [, id] of e.text.matchAll(/\[\[(\w+)\|/g)) if (!entity(id)) bad.push(`link ${id}: ${e.text}`);
    if (e.because && w.entries[0].id <= e.because && !ids.has(e.because)) bad.push(`cause ${e.because} of ${e.id}`);
  }
  return bad;
}

if (process.send) {
  const out = [];
  for (let s = arg('from', 1); s <= WORLDS; s += arg('step', 1)) {
    const { world: w, lives } = runWorld(s, HOURS);
    const drawn = {};
    for (const e of w.entries) drawn[e.storylet] = (drawn[e.storylet] || 0) + 1;
    out.push({
      entries: w.entries.length, caused: w.entries.filter(e => e.because).length,
      tiers: w.entries.map(e => e.tier).filter(Boolean), lives, drawn, bad: problems(w),
    });
  }
  process.send(out, () => process.exit());
} else {
  const started = realNow();
  const step = Math.min(WORLDS, availableParallelism(), 8);
  const parts = await Promise.all(Array.from({ length: step }, (_, i) => new Promise((resolve, reject) => {
    const child = fork(process.argv[1], ['--worlds', WORLDS, '--hours', HOURS, '--from', i + 1, '--step', step].map(String));
    let result;
    child.on('message', m => { result = m; });
    child.on('exit', code => (result ? resolve(result) : reject(new Error(`worker ${i} exited with ${code}`))));
  })));
  const all = parts.flat();
  const sum = f => all.reduce((n, r) => n + f(r), 0);
  const entries = sum(r => r.entries);
  const lives = all.flatMap(r => r.lives).sort((a, b) => a - b);
  const tiers = all.flatMap(r => r.tiers);
  const share = t => `${Math.round(100 * tiers.filter(x => x === t).length / tiers.length)}%`;
  const drawn = {};
  for (const r of all) for (const [k, n] of Object.entries(r.drawn)) drawn[k] = (drawn[k] || 0) + n;

  console.log(`${all.length} worlds of ${HOURS} h`);
  console.log(`entries per hour      ${(entries / all.length / HOURS).toFixed(0)}`);
  console.log(`entries with a cause  ${Math.round(100 * sum(r => r.caused) / entries)}%`);
  console.log(`vessels lost          ${(sum(r => r.lives.length) / all.length).toFixed(1)} per world, median life ${lives.length ? lives[lives.length >> 1].toFixed(0) : '-'} min`);
  console.log(`trials                held ${share('full')}, at a cost ${share('cost')}, failed ${share('miss')}`);
  const rate = f => (Object.entries(drawn).filter(([k]) => f(k)).reduce((n, [, c]) => n + c, 0) / all.length).toFixed(1);
  console.log(`per world             ${rate(k => k.startsWith('call_'))} calls, ${rate(k => k === 'cast_out') / 2} minds sent, ${Object.keys(drawn).filter(k => k.startsWith('st_')).map(k => `${rate(x => x === k)} ${k.slice(3)}`).join(', ')}, ${rate(k => k === 'w_unsealed')} disasters`);
  console.log(`never drawn           ${G.STORYLETS.filter(s => !drawn[s.id]).map(s => s.id).join(', ') || 'none'}`);

  const failures = all.flatMap(r => r.bad);
  const check = (name, ok) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}`); if (!ok) failures.push(name); };
  check('no broken text, links or causes', failures.length === 0);
  const one = journal(runWorld(5, 1).world);
  check('a seed replays the same journal', one === journal(runWorld(5, 1).world));
  check('another seed does not', one !== journal(runWorld(6, 1).world));

  // An operator who presses everything.
  const did = { steady: 0, callBack: 0, teach: 0 };
  const { world } = runWorld(7, 3, w => {
    if (w.operator.signal < 1) return;
    if (now % 3 && w.operator.signal >= 2) {
      const key = CULTURE_KEYS[(now / 1000) % CULTURE_KEYS.length];
      const idea = G.teachable(key)[0];
      if (idea && G.teach(key, idea).ok) did.teach++;
      return;
    }
    const open = living().filter(a => a.mission.pending && !a.mission.steady && !a.mission.turnBack);
    const call = open.find(a => a.mission.pending.storylet.section === 'CALL');
    const at = call || open[0];
    if (at) { const act = call || at.mission.count % 2 === 0 ? 'callBack' : 'steady'; if (G[act](at.id).ok) did[act]++; }
  });
  check(`operator actions work (${JSON.stringify(did)})`, Object.values(did).every(n => n > 0) && problems(world).length === 0);
  check('a vessel can be told to abandon a call', world.entries.some(e => e.storylet === 'call_turned'));

  for (const f of failures.slice(0, 20)) console.log(`  ${f}`);
  console.log(`${((realNow() - started) / 1000).toFixed(1)} s`);
  process.exit(failures.length ? 1 : 0);
}
