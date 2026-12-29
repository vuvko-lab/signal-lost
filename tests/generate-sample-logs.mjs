#!/usr/bin/env node
// === SIGNAL LOST: SAMPLE JOURNAL ===
// Prints one world's journal, for reading or for an LLM review.
// Run: node tests/generate-sample-logs.mjs [--seed 1] [--minutes 30] [--output journal.txt]

import { writeFileSync } from 'node:fs';

let now = 1e12;
Date.now = () => now;
const G = await import('../js/game.js');
const { living, agentById } = await import('../js/world.js');

const args = process.argv.slice(2);
const arg = (name, def) => { const i = args.indexOf(`--${name}`); return i === -1 ? def : args[i + 1]; };

G.createWorld('SAMPLE', Number(arg('seed', 1)));
G.createVessel();
G.createVessel();
for (const end = now + Number(arg('minutes', 30)) * 60000; now < end; now += 1000) {
  for (const a of living()) if (now >= a.nextTick) G.tick(a);
  G.worldTick();
  if (now % 450000 === 0) G.decaySat();
}

const w = G.getState();
const text = w.entries.map(e => {
  const who = e.agent ? agentById(e.agent).name : e.section;
  const cause = e.because && w.entries.find(x => x.id === e.because);
  return `D${String(e.day).padStart(3, '0')} ${String(e.hour).padStart(2, '0')}h  ${who}  ${e.label}${e.tier ? ` [${e.tier}]` : ''}\n`
    + `  ${e.text.replace(/\[\[\w+\|([^\]]+)\]\]/g, '$1')}${cause ? `\n  because: ${cause.label}` : ''}`;
}).join('\n\n');

if (arg('output')) writeFileSync(arg('output'), `${text}\n`);
else console.log(text);
