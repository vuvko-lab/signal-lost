// === DIRECTOR: DRAWS STORYLETS ===
// Finds the storylets whose conditions hold, weighs them by everything the
// vessel can see, draws one, and writes its consequences back into the layers.

import { STORYLETS, ARCHETYPES, IDEAS, MARKS } from './storylets.js';
import {
  getWorld, placeById, agentById, living, viewOf, findMark, oddsFor, leadsTo, addMark, clearMark,
  addPlace, addKeeper, addRelic, changeReach, claim, release, record, today, changeBond, newBody, forget,
} from './world.js';
import { pick, pickWeighted, randInt, random } from './rng.js';
import { applyVoice } from './voice.js';

export const storyletById = Object.fromEntries(STORYLETS.map(s => [s.id, s]));

// === SLOTS ===

const link = e => e && `[[${e.id}|${e.name}]]`;

function slots(view) {
  const w = getWorld();
  const { agent, place, faction, story } = view;
  const gone = w.agents.filter(a => a.lost);
  const lost = agentById(story?.lost) || (place?.marks.wreck || place?.marks.grave ? agentById(place.lostAgent) : null)
    || gone.filter(a => a.culture === faction?.key).pop() || null;
  const { other } = view;
  return {
    self: link(agent), place: link(place), other: link(other), lost: link(lost), faction: link(faction),
    rival: link(w.factions[story?.rival || view.rival]),
    keeper: link(w.things[place?.keeper]),
    relic: link(w.things[story?.relic || place?.relic]),
    carried: link(w.things[agent?.relic]),
    beast: place?.beast, directive: agent?.directive, newplace: null,
    idea: faction && ideasFor(faction).length ? IDEAS[pick(ideasFor(faction))].name : null,
    otherplace: link(placeById(other?.place)), shell: link(agentById(place?.shellOf)), culprit: link(agentById(w.culprit)),
  };
}

export const describe = (text, view) => fill(text, slots(view));

const slotNames = text => [...text.matchAll(/\{(\w+)\}/g)].map(m => m[1]);
const CHOICE = /\{([^{}]*\/[^{}]*)\}/g; // {a/b/c}

function fill(text, s) {
  return text.replace(CHOICE, (_, list) => pick(list.split('/'))).replace(/\{(\w+)\}/g, (_, k) => s[k] ?? '?')
    // A name at the start of a sentence takes a capital, inside its link too.
    .replace(/(^|[.!?]"? )(\[\[\w+\|)?([a-z])/g, (_, before, open = '', ch) => before + open + ch.toUpperCase())
    .replace(/(\]\])?([.!?])\.(?= |$)/g, '$1$2');
}

// === CONDITIONS AND ODDS ===

function eligible(s, view, filled) {
  if (s.story && !s.story.includes(view.story?.archetype)) return false;
  if (s.place && !s.place.includes(view.place?.tag)) return false;
  if (s.culture && !s.culture.includes(view.agent?.culture)) return false;
  if (s.needs?.some(m => !findMark(view, m))) return false;
  if (s.bans?.some(m => findMark(view, m))) return false;
  return slotNames(s.text).every(k => filled[k]);
}

// A storylet that asks for more is a better answer to the moment, so it gets
// better odds. One this vessel has logged before gets worse odds, and much worse
// if it was recent: a line should come back mostly in someone else's journal.
function weigh(s, view) {
  const recent = view.recent?.indexOf(s.id) ?? -1;
  const fresh = recent === -1 ? 1 : recent < 6 ? 0.05 : 0.4;
  const specific = 1 + 0.6 * (s.needs?.length || 0) + 0.3 * ((s.story ? 1 : 0) + (s.place ? 1 : 0));
  const times = view.agent?.times[s.id] || 0;
  return ((s.weight ?? 1) + leadsTo(view, s.id)) * specific * fresh * oddsFor(view, s.tags) / (1 + times);
}

export function candidates(section, view) {
  const filled = slots(view);
  return STORYLETS.filter(s => s.section === section && eligible(s, view, filled))
    .map(s => ({ storylet: s, weight: weigh(s, view) })).filter(c => c.weight > 0);
}

export function draw(section, view) {
  const list = candidates(section, view);
  return list.length ? pickWeighted(list, c => c.weight).storylet : null;
}

// === STORIES ===

const START = ['SIGNAL', 'TRAVERSE', 'BREACH', 'CORE', 'REBOOT'];

export function startStory(agent) {
  const w = getWorld();
  const faction = w.factions[agent.culture];
  const options = [];
  for (const [id, a] of Object.entries(ARCHETYPES)) {
    for (const place of w.places) {
      if (a.place && !a.place.includes(place.tag)) continue;
      const view = viewOf({ agent, place, faction });
      if (a.needs?.some(m => !findMark(view, m)) || a.bans?.some(m => findMark(view, m))) continue;
      const filled = slots(view);
      if (!slotNames(a.title).every(k => filled[k])) continue;
      const again = agent.lastStory === id ? 0.35 : 1;
      const uplink = a.satWeight ? 0.4 + (5 - w.sat) * 0.35 : 1;
      options.push({ id, place, weight: a.weight * again * uplink * oddsFor(view, a.tags) / (a.place ? a.place.length : 3) });
    }
  }
  const { id, place } = pickWeighted(options, o => o.weight);
  const rivals = Object.keys(w.factions).filter(k => k !== agent.culture && !w.factions[k].marks.fallen);
  const story = {
    archetype: id, place: place.id, relic: place.relic, marks: {},
    lost: place.marks.wreck ? place.lostAgent : null,
    rival: rivals.length ? pick(rivals) : null,
    sections: [...START], index: 0,
  };
  agent.place = place.id;
  agent.lastStory = id;
  const view = viewOf({ agent, place, faction, story });
  story.title = fill(ARCHETYPES[id].title, slots(view));
  return story;
}

// === LOGGING ===

// Which earlier entry made this storylet possible, if any.
function causeOf(s, view) {
  const w = getWorld();
  for (const spec of s.needs || []) {
    if (spec.startsWith('story:')) continue;
    const mark = findMark(view, spec);
    if (!mark?.source) continue;
    const from = w.entries.find(e => e.id === mark.source);
    if (from) return from;
  }
  return null;
}

function learnPattern(s, cause, agent) {
  const w = getWorld();
  if (agent) agent.times[s.id] = (agent.times[s.id] || 0) + 1;
  w.seen[s.id] = (w.seen[s.id] || 0) + 1;
  if (cause?.storylet && cause.storylet !== s.id) {
    const key = `${cause.storylet}>${s.id}`;
    w.patterns[key] = (w.patterns[key] || 0) + 1;
  }
}

function log(s, body, view, filled, extra = {}) {
  const cause = extra.tier ? null : causeOf(s, view);
  if (!extra.tier) learnPattern(s, cause, view.agent);
  const plain = fill(body.text, filled);
  const text = view.agent ? applyVoice(plain, view.agent) : plain;
  return record({
    storylet: s.id, label: s.label, section: s.section, text,
    agent: view.agent?.id || null,
    faction: view.faction?.key || null,
    because: cause?.id || null,
    refs: [view.agent?.id, view.agent && view.place?.id].filter(Boolean),
    ...extra,
  });
}

// === EFFECTS ===

function apply(fx, view, filled, source, echoed = false) {
  const w = getWorld();
  const { agent, place, faction, story } = view;
  const rival = w.factions[story?.rival || view.rival];
  const risen = [];
  const clamp = (v, max) => Math.max(0, Math.min(max, v));
  const target = scope => scope === 'elsewhere' ? pick(w.places.filter(p => p !== place)) : view[scope];

  for (const spec of fx.clear || []) { const [scope, m] = spec.split(':'); clearMark(target(scope), m); }
  for (const spec of fx.mark || []) { const [scope, m] = spec.split(':'); risen.push(...(addMark(target(scope), m, source) || [])); }
  if (agent) {
    if (fx.hull) agent.integrity = clamp(agent.integrity + fx.hull, 10);
    if (fx.energy) agent.energy = clamp(agent.energy + fx.energy, 10);
    if (fx.skill && agent.skills[fx.skill] < 3) agent.skills[fx.skill]++;
    if (fx.take && story.relic) {
      // Whatever it was carrying is left where the new one was.
      if (agent.relic) Object.assign(w.things[agent.relic], { holder: null, place: place.id });
      place.relic = agent.relic || null;
      agent.relic = story.relic;
      Object.assign(w.things[story.relic], { holder: agent.id, place: null });
      story.marks.taken = { n: 1 };
    }
    if (fx.sell && agent.relic) { Object.assign(w.things[agent.relic], { holder: rival?.id || null, place: null }); agent.relic = null; }
    if (fx.spread && view.other) spreadIdea(faction, w.factions[view.other.culture], source);
    if (view.other) {
      if (fx.help && !view.other.lost) view.other.integrity = clamp(view.other.integrity + fx.help, 10);
      if (fx.bond) changeBond(view.other, agent, fx.bond, echoed ? source + 1 : source);
      if (fx.feel) changeBond(agent, view.other, fx.feel, source);
    }
    if (fx.forget) forget(agent);
    if (fx.newBody) filled.newplace = link(newBody(agent, source));
    if (fx.unseal) w.culprit = agent.id;
  }
  for (const [spec, by] of Object.entries(fx.leads || {})) {
    const [scope, id] = spec.split(':');
    const at = view[scope];
    if (at) at.leads[id] = Math.min(6, (at.leads[id] || 0) + by);
  }
  if (fx.learn) learnIdea(faction, Object.keys(IDEAS).find(k => IDEAS[k].name === filled.idea), source);
  if (fx.sat) w.sat = clamp(w.sat + fx.sat, 5);
  if (fx.reach) changeReach(faction, fx.reach);
  if (fx.rivalReach) changeReach(rival, fx.rivalReach);
  if (fx.claim) risen.push(...(claim(place, faction.key, source) || []));
  if (fx.rivalClaim && rival) risen.push(...(claim(place, rival.key, source) || []));
  if (fx.release) release(faction.key, fx.release);
  if (fx.ebb) w.places.forEach(p => clearMark(p, 'flooded'));
  if (fx.hush) w.places.forEach(p => clearMark(p, 'stirring'));
  if (fx.allEnergy) living().forEach(a => { a.energy = clamp(a.energy + fx.allEnergy, 10); });
  if (fx.allHull) living().forEach(a => { a.integrity = Math.max(1, a.integrity + fx.allHull); });
  if (fx.blame) {
    const culprit = agentById(w.culprit);
    changeReach(w.factions[culprit?.culture], -1);
    if (culprit) living().filter(a => a !== culprit && random() < 0.4).forEach(a => changeBond(a, culprit, -2, source));
  }
  if (fx.newPlace) filled.newplace = link(addPlace() || pick(w.places.filter(p => p !== place))); // the map has a size: later corridors join known places
  if (fx.newKeeper) { addKeeper(place); filled.keeper = link(w.things[place.keeper]); }
  if (fx.newRelic) { addRelic(place); filled.relic = link(w.things[place.relic]) || 'a photograph of the same cupboard'; }
  return risen;
}

// An upper layer has accumulated something: that is an event of its own.
function logRisen(risen, because) {
  return risen.map(({ layer, mark }) => record({
    storylet: null, label: 'Accumulated', section: layer.kind.toUpperCase(),
    text: layer.kind === 'world' ? MARKS[mark].text : fill(`${link(layer)}: ${MARKS[mark].text.charAt(0).toLowerCase()}${MARKS[mark].text.slice(1)}`, {}),
    agent: null, faction: layer.key || null, because, refs: [layer.id], risen: mark,
  }));
}

const nextEntryId = () => { const e = getWorld().entries; return e.length ? e[e.length - 1].id + 1 : 1; };

// What the other vessel writes in its own journal about the same event.
function echo(text, view, because) {
  if (!text || !view.other || view.other.lost) return [];
  const { agent, other } = view;
  return [record({
    storylet: null, label: 'From the other side', section: 'CALL', agent: other.id, faction: other.culture, because, refs: [other.id],
    text: applyVoice(fill(text, { ...slots(view), other: link(agent) }), other),
  })];
}

// Log a storylet and apply it. Returns every entry written, the storylet first.
export function play(s, view) {
  const filled = slots(view);
  const source = nextEntryId();
  if (s.check) {
    const past = getWorld().trials[s.id];
    // Fair warning: would a failure here be more than the hull can take?
    const lethal = view.agent.integrity + (s.miss.fx?.hull || 0) <= 0;
    const e = log(s, s, view, filled, { trial: { skill: s.check, past: past ? { ...past } : null, open: true, lethal, call: s.section === 'CALL', cast: s.section === 'CAST' } });
    return [e];
  }
  for (const l of ['world', 'place', 'faction', 'agent']) if (view[l]?.leads) delete view[l].leads[s.id];
  const cause = causeOf(s, view); // before its own effects clear the mark
  const risen = s.fx ? apply(s.fx, view, filled, source, !!s.echo) : [];
  const e = log(s, s, view, filled, { because: cause?.id || null });
  return [e, ...echo(s.echo, view, e.id), ...logRisen(risen, e.id)];
}

// 2d6 + skill. 10 or more holds, 7 to 9 costs something, less than 7 misses.
export function resolveTrial(s, view, trialEntry, bonus = 0) {
  const w = getWorld();
  const { agent } = view;
  const roll = randInt(1, 6) + randInt(1, 6) + agent.skills[s.check] + bonus
    - (agent.marks.limp ? 1 : 0) - (agent.energy <= 2 ? 1 : 0);
  const tier = roll >= 10 ? 'full' : roll >= 7 ? 'cost' : 'miss';
  const tally = w.trials[s.id] ||= { full: 0, cost: 0, miss: 0 };
  tally[tier]++;
  trialEntry.trial.open = false;
  const filled = slots(view);
  const source = nextEntryId();
  const risen = apply(s[tier].fx || {}, view, filled, source, !!s[tier].echo);
  const e = log(s, s[tier], view, filled, { tier, because: null });
  return { tier, entries: [e, ...echo(s[tier].echo, view, e.id), ...logRisen(risen, e.id)] };
}

// === IDEAS ===

const MAX_IDEAS = 3;

export function ideasFor(faction) {
  if (faction.marks.fallen) return [];
  return Object.keys(IDEAS).filter(k => !faction.marks[`idea_${k}`]);
}

export function learnIdea(faction, idea, source) {
  const held = Object.entries(faction.marks).filter(([m]) => m.startsWith('idea_')).sort((a, b) => a[1].day - b[1].day);
  if (held.length >= MAX_IDEAS) clearMark(faction, held[0][0]);
  addMark(faction, `idea_${idea}`, source);
}

function spreadIdea(from, to, source) {
  if (!from || !to || from === to || to.marks.fallen) return;
  const known = Object.keys(from.marks).filter(m => m.startsWith('idea_') && !to.marks[m]);
  if (known.length && random() < 0.6) learnIdea(to, pick(known).slice(5), source);
}

export function rivalFor(key) {
  const w = getWorld();
  const keys = Object.keys(w.factions).filter(k => k !== key && !w.factions[k].marks.fallen);
  return keys.length ? pick(keys) : null;
}

export { link, today };
