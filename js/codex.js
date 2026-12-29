// === WORLD CODEX ===
// The layers, made readable. Holds only what has been reported in an entry.

import { CULTURES, CULTURE_DESCRIPTIONS } from './data.js';
import { MARKS } from './storylets.js';
import { getState, labelOf } from './game.js';
import { entity, placeById, agentById } from './world.js';
import { entryHTML, stamp, setTeach } from './ui.js';

let page = 'world';

const $ = id => document.getElementById(id);
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const linkTo = e => `<a href="#" class="codex-link" data-entity="${e.id}">${esc(cap(e.name))}</a>`;

export function setupCodex() {
  $('codex-btn').addEventListener('click', () => openCodex());
  $('codex-close').addEventListener('click', closeCodex);
  $('codex-overlay').addEventListener('click', e => { if (e.target.id === 'codex-overlay') closeCodex(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeCodex(); });
  // One listener for every codex link and cause link, wherever it is drawn.
  document.addEventListener('click', e => {
    const link = e.target.closest('[data-entity]');
    if (link) { e.preventDefault(); return openCodex(link.dataset.entity); }
    const cause = e.target.closest('.entry-cause');
    if (cause) openEntry(Number(cause.dataset.entry));
  });
}

export function openCodex(id = page) {
  page = id;
  $('codex-overlay').classList.remove('hidden');
  render();
  $('codex-page').scrollTop = 0;
}

export const closeCodex = () => $('codex-overlay').classList.add('hidden');

// Opens the page an entry belongs to, at that entry.
function openEntry(id) {
  const e = getState().entries.find(x => x.id === id);
  if (!e) return;
  openCodex(e.agent || (e.section === 'WORLD' ? 'world' : getState().factions[e.faction]?.id) || 'world');
  const el = $('codex-page').querySelector(`[data-entry-id="${id}"]`);
  if (el) { el.classList.add('found'); el.scrollIntoView({ block: 'center' }); }
}

// Called when something changed. Leaves the reader's place alone.
export function refreshCodex() {
  if ($('codex-overlay').classList.contains('hidden')) return;
  const box = $('codex-page');
  const top = box.scrollTop;
  const height = box.scrollHeight;
  render();
  box.scrollTop = top > 40 ? top + box.scrollHeight - height : top;
}

function render() {
  const w = getState();
  const known = new Set(w.entries.flatMap(e => e.refs));
  const group = (title, list) => list.length
    ? `<h3>${title}</h3>${list.map(e => `<button data-entity="${e.id}" class="${e.id === page ? 'current' : ''}${e.lost || e.marks?.fallen || e.marks?.gone ? ' gone' : ''}">${esc(cap(e.name))}</button>`).join('')}` : '';
  const things = Object.values(w.things).filter(t => known.has(t.id));
  $('codex-index').innerHTML =
    group('', [w, { id: 'signs', name: 'signs' }])
    + group('FACTIONS', Object.values(w.factions))
    + group('PLACES', w.places.filter(p => known.has(p.id)))
    + group('VESSELS', w.agents)
    + group('KEEPERS', things.filter(t => t.kind === 'keeper'))
    + group('RELICS', things.filter(t => t.kind === 'relic'));
  const e = entity(page);
  $('codex-page').innerHTML = page === 'signs' ? signsPage(w) : e ? entityPage(w, e) : '';
  if (e?.kind === 'faction') setTeach($('codex-page').querySelector('.codex-teach'), e.key);
}

// === PAGES ===

function about(w, e) {
  switch (e.kind) {
    case 'world': return `Day ${1 + Math.floor(w.hour / 24)}. ${w.places.length} places, ${w.agents.filter(a => !a.lost).length} vessels on the band, ${w.agents.filter(a => a.lost).length} lost. Seed ${w.seed}.`;
    case 'place': return `${e.what}. ${e.desc}${e.roads.length ? ` Roads to ${e.roads.map(id => linkTo(placeById(id))).join(', ')}.` : ''}${e.claimedBy ? ` Held by ${linkTo(w.factions[e.claimedBy])}.` : ''}`;
    case 'faction': return `${CULTURE_DESCRIPTIONS[e.key]} Reach: ${'&#9632;'.repeat(e.reach)}${'&#9633;'.repeat(6 - e.reach)}`;
    case 'agent': {
      const relic = w.things[e.relic];
      return `${CULTURES[e.culture].name} of ${linkTo(w.factions[e.culture])}. Directive: "${esc(e.directive)}" Glitch: ${esc(e.glitch)}. ${e.mission.count} missions.${e.bodies > 1 ? ` Body number ${e.bodies}.` : ''}`
        + (relic ? ` Carries ${linkTo(relic)}.` : '') + (e.lost ? ` Lost on day ${e.lost.day} at ${linkTo(placeById(e.lost.place))}.` : '');
    }
    case 'keeper': {
      const p = placeById(e.place);
      const here = p.keeper === e.id && !p.marks.keeper_gone;
      return `Keeper of ${linkTo(p)}. ${here ? 'Still there, as far as anyone has reported.' : 'Gone.'}`;
    }
    case 'relic': {
      const holder = agentById(e.holder) || Object.values(w.factions).find(f => f.id === e.holder);
      return holder ? `Carried by ${linkTo(holder)}.` : e.place ? `Last reported at ${linkTo(placeById(e.place))}.` : 'Whereabouts unknown.';
    }
  }
  return '';
}

function marksList(w, e) {
  const rows = Object.entries(e.marks).filter(([m]) => MARKS[m]).map(([m, info]) => {
    const from = w.entries.find(x => x.id === info.source);
    return `<li>${MARKS[m].text} ${from ? `<button class="entry-cause" data-entry="${from.id}">since ${esc(from.label.toLowerCase())}, ${stamp(from)}</button>` : ''}</li>`;
  });
  return rows.length ? `<h3>WHAT HOLDS TRUE</h3><ul class="codex-marks">${rows.join('')}</ul>` : '';
}

// How a vessel feels about the others, with the entry that made it so.
function bondsList(w, e) {
  const rows = Object.entries(e.bonds || {}).map(([id, b]) => {
    const from = w.entries.find(x => x.id === b.source);
    return `<li>${b.n > 0 ? 'Trusts' : 'Holds a grudge against'} ${linkTo(agentById(id))}. ${from ? `<button class="entry-cause" data-entry="${from.id}">since ${esc(from.label.toLowerCase())}, ${stamp(from)}</button>` : ''}</li>`;
  });
  return rows.length ? `<h3>BONDS</h3><ul class="codex-marks">${rows.join('')}</ul>` : '';
}

function entityPage(w, e) {
  const own = e.kind === 'world' ? x => !x.agent
    : e.kind === 'faction' ? x => x.refs.includes(e.id) || (!x.agent && x.faction === e.key)
    : x => x.refs.includes(e.id);
  const list = w.entries.filter(own).slice(-60).reverse();
  const speaker = x => x.agent && x.agent !== e.id ? `<div class="entry-by">${linkTo(agentById(x.agent))}</div>` : '';
  return `<h2>${esc(cap(e.name))}</h2><p class="codex-about">${about(w, e)}</p>
    ${e.kind === 'faction' ? '<p class="codex-teach"></p>' : ''}
    ${e.kind === 'agent' && !e.watched && !e.lost ? `<button class="cmd-btn codex-listen" data-listen="${e.id}">LISTEN</button>` : ''}
    ${marksList(w, e)}
    ${bondsList(w, e)}
    <h3>${e.kind === 'world' ? 'WORLD JOURNAL' : 'ACCOUNTS'}</h3>
    ${list.map(x => `<div class="codex-entry" data-entry-id="${x.id}">${speaker(x)}${entryHTML({ ...x, trial: null })}</div>`).join('') || '<p class="codex-about">No reports yet.</p>'}`;
}

// What the operator has learned to expect, counted from this world only.
function signsPage(w) {
  const trials = Object.entries(w.trials).sort((a, b) => labelOf(a[0]).localeCompare(labelOf(b[0])));
  const patterns = Object.entries(w.patterns).sort((a, b) => b[1] - a[1]).slice(0, 40).map(([key, n]) => [...key.split('>'), n]);
  return `<h2>Signs</h2><p class="codex-about">What you have seen often enough to recognise. This world only.</p>
    <h3>MOMENTS THAT COULD GO EITHER WAY</h3>
    ${trials.length ? `<table class="signs"><tr><th></th><th>held</th><th>cost</th><th>failed</th></tr>${trials.map(([id, t]) =>
      `<tr><td>${esc(labelOf(id))}</td><td>${t.full}</td><td>${t.cost}</td><td>${t.miss}</td></tr>`).join('')}</table>` : '<p class="codex-about">None yet.</p>'}
    <h3>WHAT HAS FOLLOWED WHAT</h3>
    ${patterns.length ? `<table class="signs">${patterns.map(([a, b, n]) =>
      `<tr><td>${esc(labelOf(a))}</td><td>&#8594; ${esc(labelOf(b))}</td><td>${n}</td></tr>`).join('')}</table>` : '<p class="codex-about">Nothing yet.</p>'}`;
}
