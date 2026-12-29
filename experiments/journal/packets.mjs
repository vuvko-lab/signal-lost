// Turns out/journals/*.json into blind judge packets.
//   judge packets: <packetDir>/P1..P5.md (every journal once) and S1..S2.md (sabotage test)
//   the answer key: out/key.json, kept away from the judges
// Run: node packets.mjs <outDir> <packetDir>
//
// A packet never shows the same simulated story twice, so a judge can't mark
// the fifth telling down for being familiar.
import { mkdirSync, readFileSync, writeFileSync } from 'fs';
import { rng } from './engine.mjs';

const [out, dir] = process.argv.slice(2);
mkdirSync(dir, { recursive: true });
const load = n => JSON.parse(readFileSync(`${out}/journals/${n}.json`));
const SAME_STORY = ['storylets', 'sonnet_grounded-plain', 'haiku_grounded-craft', 'sonnet_grounded-craft', 'opus_grounded-craft'];
const OWN_STORY = ['current', 'haiku_free-plain', 'sonnet_free-plain', 'opus_free-plain', 'sonnet_free-craft'];
const KEYS = ['A', 'B', 'C'];
const r = rng(2026);
const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

// Shuffled so that the order differs everywhere and no entry stays in place.
const derange = a => { let b; do b = shuffle(a); while (b.some((x, i) => x === a[i])); return b; };
// Every codex name is replaced by a different name from the same journal.
const swapLinks = a => {
  const names = [...new Set(a.join(' ').match(/\[\[[^\]]+\]\]/g))];
  const to = derange(names);
  return a.map(t => t.replace(/\[\[[^\]]+\]\]/g, m => to[names.indexOf(m)]));
};

const CRITERIA = {
  builds: 'Entries add up. Later entries are changed by earlier ones, and at least one question grows over the journal. 1 = the entries could be put in any order. 5 = the order matters and something has turned by the end.',
  implies: 'Single entries suggest more than they state, through a linked concept, the setting or a message from someone else. 1 = every entry is only what it says. 5 = many entries leave you with a specific question.',
  world: 'You learn particular things about this world and who lives in it. 1 = you could not say anything specific about the world afterwards. 5 = you could describe several inhabitants or places and what they are like.',
  small: 'Each entry is one small thing and easy to take in at a glance. 1 = dense, cluttered or padded. 5 = nothing you would cut.',
  concrete: 'Details are specific and could not be pasted into another journal. 1 = generic genre filler. 5 = details you would remember tomorrow.',
  voice: 'You can tell who is writing from what it notices and how. 1 = no one in particular. 5 = a distinct character.',
  return: 'You would check back tomorrow to see the next entry. 1 = no. 5 = definitely.',
};

function packet(id, items) {
  const order = shuffle(items);
  const crit = shuffle(Object.entries(CRITERIA));
  const text = `# Packet ${id}

You are one ordinary reader, not an expert panel. Below are ${order.length} field journals from a game nobody plays: the reader only watches, for a quiet few minutes a day. Each journal belongs to one machine mind in a ruined world. Text in [[double brackets]] is a link the reader could open to learn more. The journals come from different sources of very different quality. Some may be damaged. Do not guess where they come from.

Work on one journal at a time, in the order given. For each journal:
1. "story": in one sentence, what is slowly going on in it. Write "none" if nothing is.
2. "hooks": the numbers of the entries that left you with a specific question or a wish to open a link.
3. "dead": the numbers of the entries that gave you nothing, or did not make sense. A deliberately quiet entry that works as a pause is not dead.
4. "scores": whole numbers from 1 to 5 for every criterion below. Use the whole range. Being longer is not better.
5. "why": one sentence, quoting a few words from the journal as evidence.
After all journals, "ranking": the journal labels from the one you would most like to keep reading to the one you would least.

Criteria:
${crit.map(([k, v]) => `- ${k}: ${v}`).join('\n')}

${order.map((x, i) => `## Journal J${i + 1}\n${x.entries.map((t, n) => `${n + 1}. ${t}`).join('\n')}`).join('\n\n')}

Output one JSON object and nothing else:
{"journals": {"J1": {"story": "", "hooks": [], "dead": [], "scores": {${crit.map(([k]) => `"${k}": 0`).join(', ')}}, "why": ""}, ...}, "ranking": ["J?", ...]}
`;
  writeFileSync(`${dir}/${id}.md`, text);
  return Object.fromEntries(order.map((x, i) => [`J${i + 1}`, { cond: x.cond, key: x.key, sabotage: x.sabotage || null }]));
}

const key = {};
const item = (cond, k) => ({ cond, key: k, entries: load(cond)[k].map(t => t.replace(/\[\[[^\]|]+\|([^\]]+)\]\]/g, '[[$1]]')) });
const layout = p => KEYS.flatMap((k, i) => [item(SAME_STORY[(p + i) % 5], k), item(OWN_STORY[(p + 2 * i) % 5], k)]);
for (let p = 0; p < 5; p++) key[`P${p + 1}`] = packet(`P${p + 1}`, layout(p));

// Sabotage test: the same packets with some journals quietly damaged.
const sabotage = (items, plan) => items.map(x => {
  const how = plan[x.cond];
  return how ? { ...x, sabotage: how, entries: (how === 'shuffled' ? derange : swapLinks)(x.entries) } : x;
});
key.S1 = packet('S1', sabotage(layout(0), { storylets: 'shuffled', 'opus_free-plain': 'shuffled', 'haiku_grounded-craft': 'links swapped' }));
key.S2 = packet('S2', sabotage(layout(3), { storylets: 'links swapped', 'sonnet_free-plain': 'shuffled', 'opus_grounded-craft': 'shuffled', 'sonnet_grounded-craft': 'shuffled' }));
writeFileSync(`${out}/key.json`, JSON.stringify(key, null, 1));
