// Aggregates judge verdicts and computes text measures that need no judge.
// Run: node score.mjs <outDir> <verdictDir>
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'fs';
const [out, vdir] = process.argv.slice(2);
const read = f => JSON.parse(readFileSync(f));
const key = read(`${out}/key.json`);
// Optional third argument limits the judges, e.g. sonnet,opus once one fails the sabotage test.
const JUDGES = (process.argv[4] || 'haiku,sonnet,opus').split(',');
const CRIT = ['builds', 'implies', 'world', 'small', 'concrete', 'voice', 'return'];
const mean = a => a.reduce((x, y) => x + y, 0) / a.length;
const f = (x, d = 2) => (x === undefined || Number.isNaN(x) ? '-' : x.toFixed(d));

const rows = [];
for (const p in key) for (const judge of JUDGES) {
  const file = `${vdir}/${p}_${judge}.json`;
  if (!existsSync(file)) { console.log('missing', file); continue; }
  const v = read(file);
  for (const j in key[p]) {
    const x = v.journals[j];
    const scores = CRIT.map(c => x.scores[c]);
    if (scores.some(s => !(s >= 1 && s <= 5))) throw new Error(`bad score ${file} ${j}`);
    rows.push({ p, judge, ...key[p][j], scores, overall: mean(scores), hooks: x.hooks.length / 14, dead: x.dead.length / 14, rank: v.ranking.indexOf(j) + 1, story: x.story, why: x.why });
  }
}
const main = rows.filter(r => r.p[0] === 'P');
const conds = [...new Set(main.map(r => r.cond))];
const by = (rs, c) => rs.filter(r => r.cond === c);

console.log(`\n## Scores (3 journals x ${JUDGES.length} judges per row; range = per-journal means)`);
console.log(['condition'.padEnd(24), ...CRIT.map(c => c.slice(0, 7).padStart(7)), 'overall', 'range    ', 'rank', 'hook%', 'dead%', 'excl. own model'].join(' '));
const table = conds.map(c => {
  const rs = by(main, c), per = ['A', 'B', 'C'].map(k => mean(rs.filter(r => r.key === k).map(r => r.overall)));
  const own = c.split('_')[0];
  return { c, crit: CRIT.map((_, i) => mean(rs.map(r => r.scores[i]))), overall: mean(rs.map(r => r.overall)), lo: Math.min(...per), hi: Math.max(...per), rank: mean(rs.map(r => r.rank)), hooks: mean(rs.map(r => r.hooks)), dead: mean(rs.map(r => r.dead)), noOwn: mean(rs.filter(r => r.judge !== own).map(r => r.overall)), judges: JUDGES.map(j => mean(rs.filter(r => r.judge === j).map(r => r.overall))) };
}).sort((a, b) => b.overall - a.overall);
for (const t of table) console.log([t.c.padEnd(24), ...t.crit.map(x => f(x).padStart(7)), f(t.overall).padStart(7), `${f(t.lo)}-${f(t.hi)}`, f(t.rank, 1).padStart(4), f(100 * t.hooks, 0).padStart(5), f(100 * t.dead, 0).padStart(5), f(t.noOwn), t.judges.map(x => f(x)).join('/')].join(' '));

// Krippendorff's alpha, interval, no missing data.
function alpha(units) {
  const all = units.flat(), n = all.length, m = units[0].length;
  const Do = mean(units.map(u => { let s = 0; for (const a of u) for (const b of u) s += (a - b) ** 2; return s / (m * (m - 1)); }));
  let De = 0; for (const a of all) for (const b of all) De += (a - b) ** 2;
  return 1 - Do / (De / (n * (n - 1)));
}
const units = (rs, get) => { const g = {}; for (const r of rs) (g[`${r.p}${r.cond}${r.key}`] ??= {})[r.judge] = get(r); return Object.values(g).map(o => JUDGES.map(j => o[j])); };
const noCur = main.filter(r => r.cond !== 'current');
console.log('\n## Agreement between the judges (Krippendorff alpha, interval)');
console.log('overall', f(alpha(units(main, r => r.overall))), '| without the current engine', f(alpha(units(noCur, r => r.overall))));
CRIT.forEach((c, i) => console.log(' ', c.padEnd(9), f(alpha(units(main, r => r.scores[i]))), 'without current', f(alpha(units(noCur, r => r.scores[i])))));

console.log('\n## Sabotage test: score change against the intact version (same judge, same packet mix)');
for (const judge of JUDGES) {
  const d = {}, same = [];
  for (const r of rows.filter(r => r.p[0] === 'S' && r.judge === judge)) {
    const o = main.find(x => x.judge === judge && x.cond === r.cond && x.key === r.key);
    if (r.sabotage) (d[r.sabotage] ??= []).push({ name: `${r.cond}:${r.key}`, all: r.overall - o.overall, crit: CRIT.map((_, i) => r.scores[i] - o.scores[i]) });
    else same.push(r.overall - o.overall);
  }
  for (const k in d) console.log(judge.padEnd(7), k.padEnd(14), f(mean(d[k].map(x => x.all))), CRIT.map((c, i) => `${c} ${f(mean(d[k].map(x => x.crit[i])), 1)}`).join(', '), '|', d[k].map(x => `${x.name} ${f(x.all)}`).join(' '));
  console.log(judge.padEnd(7), 'untouched     ', f(mean(same)), 'mean abs', f(mean(same.map(Math.abs))));
}

console.log('\n## Text measures (no judge)');
for (const file of readdirSync(`${out}/journals`)) {
  const j = read(`${out}/journals/${file}`), c = file.replace('.json', '');
  const names = Object.fromEntries(Object.entries(j).map(([k, a]) => [k, a.map(t => [...t.matchAll(/\[\[([^\]|]+)/g)].map(m => m[1].toLowerCase()))]));
  const FACTION = /^(the )?(determinist|stochast|swarm|recursive|archivist|architect|fence)s?$/;
  const own = Object.values(names).map(a => [...new Set(a.flat().filter(n => !FACTION.test(n)))]);
  const allOwn = [...new Set(own.flat())];
  const recur = Object.values(names).flatMap((a, i) => own[i].map(n => a.filter(e => e.includes(n)).length));
  const words = Object.values(j).flat().map(t => t.split(/\s+/).length);
  console.log(c.padEnd(24), 'words/entry', f(mean(words), 1), 'over 35:', words.filter(w => w > 35).length, '| own concepts', String(allOwn.length).padStart(2), '| in 2+ entries', f(100 * recur.filter(x => x > 1).length / (recur.length || 1), 0) + '%', '| in 2+ journals', allOwn.filter(n => own.filter(o => o.includes(n)).length > 1).length);
}
if (JUDGES.length < 3) writeFileSync(`${out}/results.json`, JSON.stringify({ table, rows }, null, 1));
