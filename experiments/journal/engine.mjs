// Journal prototype engine: seeded, no DOM, no network, so it can run in the game as is.
import { THREADS, ECHOES, QUIET, VOICES } from './storylets.mjs';

export function rng(seed) { // mulberry32
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const cap = s => s.charAt(0).toUpperCase() + s.slice(1);

export function render(text, { culture, self }) {
  const v = VOICES[culture];
  let t = typeof text === 'string' ? text : (text[culture] || text.any);
  if (culture === 'swarm') t = t.replaceAll('{I} was', 'we were');
  t = t.replaceAll('{my_cap}', cap(v.my)).replaceAll('{our_any}', 'our')
    .replaceAll('{self}', self).replaceAll('{my}', v.my).replaceAll('{me}', v.me)
    .replace(/(^|[.!?]"?\s+)\{I\}/g, (_, p) => p + cap(v.I)).replaceAll('{I}', v.I);
  return t;
}

// Two threads interleave. A thread never speaks twice in a row, a check is
// followed by a quiet entry or an echo, and echoes need a flag set by a roll.
export function generate({ seed, culture, self, length = 14 }) {
  const r = rng(seed);
  const pull = arr => arr.splice(Math.floor(r() * arr.length), 1)[0];
  const names = Object.keys(THREADS);
  const threads = [pull(names), pull(names)].map(name => ({ name, beats: [...THREADS[name]] }));
  const quiet = [...QUIET], echoes = [...ECHOES], flags = new Set();
  const skills = { hardware: 1, interface: 1, research: 1 };
  skills[['hardware', 'interface', 'research'][Math.floor(r() * 3)]] = 2;
  const out = [];
  let last = null, afterCheck = false;

  const emit = (s, extra = {}) => {
    (s.sets || []).forEach(f => flags.add(f));
    out.push({ n: out.length + 1, id: extra.id || s.id, kind: s.kind || extra.kind || 'note', thread: extra.thread || null,
      gist: (extra.setup ? extra.setup + ' ' : '') + s.gist, roll: extra.roll || null, links: s.links, text: render(s.text, { culture, self }) });
  };

  while (out.length < length) {
    const left = length - out.length;
    const beatsLeft = threads.reduce((a, t) => a + t.beats.length, 0);
    const ready = echoes.filter(e => e.needs.every(f => flags.has(f)));
    const breathe = afterCheck || (left > beatsLeft && r() < 0.35);
    afterCheck = false;
    const next = threads.filter(t => t.beats.length && t.name !== last);
    if ((breathe && left > beatsLeft) || !next.length) {
      // Echoes wait at least one entry after their cause, so they read as consequences.
      const e = ready.find(x => out.length - x.readySince >= 2) || (!quiet.length && ready[0]);
      if (e) { echoes.splice(echoes.indexOf(e), 1); emit(e, { kind: 'echo' }); }
      else emit(pull(quiet), { kind: 'quiet' });
      last = null;
    } else {
      const t = next.sort((a, b) => b.beats.length - a.beats.length)[r() < 0.7 ? 0 : next.length - 1];
      const b = t.beats.shift();
      if (b.check) {
        const roll = 2 + Math.floor(r() * 6) + Math.floor(r() * 6) + skills[b.check];
        const tier = roll >= 10 ? 'full' : roll >= 7 ? 'partial' : 'miss';
        emit(b[tier], { id: `${b.id}:${tier}`, setup: b.gist, thread: t.name, kind: 'check', roll: { skill: b.check, total: roll, tier } });
        afterCheck = true;
      } else emit(b, { thread: t.name });
      last = t.name;
    }
    for (const e of echoes) if (e.readySince === undefined || !e.needs.every(f => flags.has(f))) {
      e.readySince = e.needs.every(f => flags.has(f)) ? out.length : undefined;
    }
  }
  for (const e of ECHOES) delete e.readySince;
  return out;
}
