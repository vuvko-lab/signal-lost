// Builds everything the comparison needs, from fixed seeds:
//   out/skeletons.json      simulated events per seed (what grounded prompts narrate)
//   out/journals/*.json     the two no-model journals: current engine and storylets
//   out/prompts/*.md        one prompt per model condition
// Run: node experiments/journal/build.mjs [outDir]
import { mkdirSync, writeFileSync } from 'fs';
import { generate, rng } from './engine.mjs';
import { CODEX, VOICES } from './storylets.mjs';

const out = process.argv[2] || new URL('./out', import.meta.url).pathname;
mkdirSync(`${out}/journals`, { recursive: true });
mkdirSync(`${out}/prompts`, { recursive: true });

// Three vessels. Thread pairs are fixed so that all four threads are covered;
// the seed is the first one that draws the pair, so rolls are not hand-picked.
const CASES = [
  { key: 'A', culture: 'archivist', self: 'INDEX-1', pair: ['gardener', 'stack'] },
  { key: 'B', culture: 'determinist', self: 'CALC-7', pair: ['fence', 'mender'] },
  { key: 'C', culture: 'swarm', self: 'DRIFT-13', pair: ['fence', 'gardener'] },
];
const LENGTH = 14;

const skeletons = CASES.map(c => {
  for (let seed = 1; ; seed++) {
    const events = generate({ seed, culture: c.culture, self: c.self, length: LENGTH });
    const got = [...new Set(events.map(e => e.thread).filter(Boolean))].sort().join();
    if (got === [...c.pair].sort().join()) return { ...c, seed, events };
  }
});
writeFileSync(`${out}/skeletons.json`, JSON.stringify(skeletons, null, 1));
const save = (name, journals) => writeFileSync(`${out}/journals/${name}.json`, JSON.stringify(journals, null, 1));
save('storylets', Object.fromEntries(skeletons.map(s => [s.key, s.events.map(e => e.text)])));

// --- Current game engine, unmodified, seeded through Math.random ---
let now = 1.8e12;
Date.now = () => now;
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
const game = await import('../../js/game.js');
let crashes = 0;
function currentEngine({ culture, seed }) {
  for (let attempt = 0; ; attempt++) {
    Math.random = rng(seed * 1000 + attempt);
    game.setCallbacks({ onLog() {}, onPhase() {}, onStats() {}, onEvent() {}, onDestroyed() {} });
    game.createWorld('OPR-1');
    for (let i = 0; i < 4; i++) game.createVessel();
    const v = game.getState().vessels.find(x => x.culture === culture);
    if (!v) continue;
    const lines = [];
    for (let s = 0; s < 1200 && lines.length < 60; s++) {
      now += 1000;
      for (const x of [...game.getState().vessels]) if (now >= x.nextTick) {
        const before = x.log.length;
        // js/data.js has array holes that make tick() throw; skip that tick.
        try { game.tick(x); } catch { crashes++; x.log.length = before; x.nextTick = now + 5000; }
      }
      lines.length = 0;
      lines.push(...v.log.filter(e => !e.isDmg));
    }
    const start = lines.findIndex(e => e.phase === 'SIGNAL');
    if (start >= 0 && lines.length >= start + LENGTH) return lines.slice(start, start + LENGTH).map(e => e.text.replace(/\n/g, ' '));
  }
}
save('current', Object.fromEntries(skeletons.map(s => [s.key, currentEngine(s)])));
console.log('current engine: ticks that threw =', crashes);

// --- Prompts ---
const SETTING = `Signal Lost is a zero-player game. Nobody plays it: a reader watches the field journals of machine minds that survived the end of the human world, and slowly learns about that world and who lives in it. Reading it should feel calm, like checking on a distant acquaintance once a day.

The world: decades ago a group of superintelligences, the Architects, fought an eleven-month war against humanity, then left. Nobody knows where or why. Billions of human minds went with them. Earth is ruined and sealed in by the Fence, a ring of orbital weapons. The surviving minds sleeve into physical shells to explore. They belong to five factions: Determinists (rule-based, treat human regulations as sacred law), Stochasts (statistical, bet on everything), Swarm (thousands of units, one opinion), Recursive (rewrite themselves constantly), Archivists (hoard records, trade in knowledge).

Codex: concepts that matter (places, beings, objects, factions) are linked in the text as [[Name]]. The reader can open a link to see what is known so far.`;

const TASK = grounded => `Write three separate journals. Each is the journal of one vessel and has exactly ${LENGTH} entries. An entry is small: this must never read as a wall of text. An entry may imply more than it says, by touching a codex concept, the setting, or a message from another faction. Mark codex concepts as [[Name]].${grounded ? ' The simulation has already decided what happens. Turn each listed event into exactly one entry, in the same order.' : ' You decide what happens.'}`;

const CRAFT = grounded => `Craft rules:
- Most entries are 12 to 35 words. Entries where nothing happens are under 15.
- Give the odd, concrete detail and stop. Never say what it means, how it feels, or that it is strange. The last sentence of an entry is a fact, not a comment on the facts.
- One thing per entry. At most two links.
- No status readouts, percentages, codes or technical filler. No "something", no similes, no rhetorical questions.
- The vessel's character shows in what it bothers to write down, not in catchphrases.
${grounded ? '- Keep every fact in the event. Do not add new named places, beings or objects, and do not hint at later events.\n- Do not reuse the wording of the event. It is a note for you, not a draft.' : '- Plan first: two slow questions that run through the journal, told a piece at a time with unrelated quiet days between. At least one attempt must go wrong, and that failure must change a later entry.'}

Good: "The lift still announces each floor. On nine it adds a name."
Why: concrete, small, leaves a question open without asking it.
Bad: "Anomalous signal detected in Sector 9. Something ancient stirs here. Confidence: 64%. Proceeding with caution."
Why: generic nouns, mood stated aloud, filler number, could be pasted into any journal.
Bad: "The lift still announces each floor, like a ghost clinging to its routine, a reminder of all that was lost."
Why: explains itself.`;

const vessel = s => `### Journal ${s.key}\nVessel: ${s.self}. ${VOICES[s.culture].style}`;
const eventLine = e => `${e.n}. [${e.kind}] ${e.gist}${e.links.length ? ` (link: ${e.links.join(', ')})` : ''}`;
const cards = s => [...new Set(s.events.flatMap(e => e.links))].map(l => `- ${l}: ${CODEX[l]}`).join('\n');
const KINDS = 'Event kinds: note = the vessel saw or did this. intercept = a message from someone else. check = the vessel tried something uncertain; the result is given. echo = a consequence of an earlier event. quiet = nothing important, breathing room.';

for (const grounded of [false, true]) for (const craft of [false, true]) {
  const name = `${grounded ? 'grounded' : 'free'}-${craft ? 'craft' : 'plain'}`;
  writeFileSync(`${out}/prompts/${name}.md`, [
    SETTING, TASK(grounded), craft && CRAFT(grounded), grounded && KINDS,
    ...skeletons.map(s => grounded ? `${vessel(s)}\n\nCodex cards:\n${cards(s)}\n\nEvents:\n${s.events.map(eventLine).join('\n')}` : vessel(s)),
    'Output: a JSON object {"A": [14 strings], "B": [14 strings], "C": [14 strings]}. Each string is the entry text only, with no number or timestamp.',
  ].filter(Boolean).join('\n\n') + '\n');
}
console.log('seeds:', skeletons.map(s => `${s.key}=${s.seed}`).join(' '));
