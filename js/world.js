// === WORLD STATE ===
// Four kinds of layer. Each keeps its own marks. An upper layer gains a mark
// only when enough has happened below it (RISES), and every mark it holds is
// visible to everything underneath.
//
//   world
//     ├─ places                 a vessel sees the place it is in
//     └─ factions ─ vessels     a vessel sees its own faction, never another's
//
// Nothing here is written to storage. Reloading the page makes a new world.

import { ZONE_TYPES, ZONE_NAMES, CULTURES, CULTURE_KEYS } from './data.js';
import { MARKS, RISES, KEEPERS, RELICS, BEASTS } from './storylets.js';
import { pick, randInt, chance } from './rng.js';

const MAX_PLACES = 10;
const MAX_ENTRIES = 3000;

let world = null;
export const getWorld = () => world;

const layer = (kind, id, name) => ({ kind, id, name, marks: {}, tally: {}, leads: {}, since: 0 });

export function createWorldState(operatorId) {
  world = {
    ...layer('world', 'world', 'the world'),
    operator: { id: operatorId, signal: 2 },
    hour: 6,
    sat: 5,
    places: [], factions: {}, agents: [],
    things: {},        // keepers and relics, by id
    entries: [],       // the chronicle, oldest first
    seen: {},          // storylet id -> times logged
    trials: {},        // storylet id -> { full, cost, miss }
    patterns: {},      // 'cause>effect' -> count
    ids: 0,
  };
  for (const key of CULTURE_KEYS) {
    world.factions[key] = { ...layer('faction', `f_${key}`, factionName(key)), key, reach: randInt(3, 5) };
  }
  // One of each kind of ground, so every archetype has somewhere to happen.
  const types = ['city', 'orbital', 'reactor', 'waste', 'architect', 'launch'];
  for (const type of types) addPlace(type);
  return world;
}

const PLURAL = { determinist: 'the Determinists', stochast: 'the Stochasts', swarm: 'the Swarm', recursive: 'the Recursive', archivist: 'the Archivists' };
const factionName = key => PLURAL[key] || CULTURES[key].name;

const newId = prefix => `${prefix}${++world.ids}`;
export const today = () => 1 + Math.floor(world.hour / 24);

export function addPlace(type) {
  if (world.places.length >= MAX_PLACES) return null;
  const used = new Set(world.places.map(p => p.name));
  const names = ZONE_NAMES.filter(n => !used.has(n));
  const kinds = ZONE_TYPES.filter(z => !type || z.type === type);
  const kind = pick(kinds);
  const place = { ...layer('place', newId('p'), pick(names)), tag: kind.type, what: kind.name, desc: kind.desc, beast: pick(BEASTS), claimedBy: null, since: today() };
  world.places.push(place);
  addKeeper(place);
  addRelic(place);
  return place;
}

const addThing = (kind, name, place) => {
  const t = { ...layer(kind, newId(kind[0]), name), place: place.id, holder: null, since: today() };
  world.things[t.id] = t;
  return t;
};

export function addKeeper(place) {
  const used = new Set(Object.values(world.things).map(t => t.name));
  const all = KEEPERS[place.tag];
  const free = all.filter(n => !used.has(n));
  place.keeper = free.length ? addThing('keeper', pick(free), place).id
    : addThing('keeper', `${pick(all)} of ${place.name}`, place).id;
  delete place.marks.keeper_gone;
  delete place.marks.met;
}

export function addRelic(place) {
  const next = nextRelic();
  if (!next) return;
  if (next.id) Object.assign(next, { place: place.id, holder: null });
  place.relic = next.id || addThing('relic', pick(next.names), place).id;
}

// Relics nobody has found yet, or else one that was sold and can turn up again.
function nextRelic() {
  const things = Object.values(world.things);
  const used = new Set(things.map(t => t.name));
  const names = RELICS.filter(n => !used.has(n));
  if (names.length) return { names };
  return things.find(t => t.kind === 'relic' && !t.place && !world.agents.some(a => a.relic === t.id)) || null;
}

// === LOOKUP ===

export const placeById = id => world.places.find(p => p.id === id);
export const agentById = id => world.agents.find(a => a.id === id);
export function entity(id) {
  if (id === 'world') return world;
  return placeById(id) || agentById(id) || world.things[id] || Object.values(world.factions).find(f => f.id === id) || null;
}
export const living = () => world.agents.filter(a => !a.lost);

// === MARKS ===

// `source` is the entry that caused the mark, so consequences can point back.
export function addMark(target, mark, source) {
  if (!target) return;
  // A place that is already flooded does not flood again. A vessel can doubt twice.
  if (target.marks[mark] && target.kind !== 'agent') { target.marks[mark].n++; return []; }
  if (target.marks[mark]) target.marks[mark].n++;
  else target.marks[mark] = { n: 1, day: today(), source };
  if (mark === 'keeper_gone' && target.keeper) delete target.marks.met;
  const risen = [];
  for (let rule = RISES[mark]; rule; rule = rule.and) {
    const upper = rule.to === 'world' ? world : world.factions[target.culture || target.claimedBy];
    if (!upper || upper.marks[rule.mark]) continue;
    upper.tally[mark] = (upper.tally[mark] || 0) + 1;
    if (upper.tally[mark] < rule.count) continue;
    upper.tally[mark] = 0;
    addMark(upper, rule.mark, source);
    risen.push({ layer: upper, mark: rule.mark });
  }
  return risen;
}

export const clearMark = (target, mark) => { if (target) delete target.marks[mark]; };

// === VIEW ===
// What a storylet's conditions are tested against: the layers one vessel (or a
// faction, or the world) can see, plus a few marks worked out from numbers.

export function viewOf({ agent = null, place = null, faction = null, story = null }) {
  const layers = { world, place, faction, agent, story };
  const derived = {
    world: { mapped: world.places.length >= MAX_PLACES, searched: !nextRelic() },
    agent: { weary: agent && agent.energy <= 2 },
    faction: {
      spent: faction && faction.reach <= 0 && !faction.marks.fallen,
      idea: faction && Object.keys(faction.marks).some(m => m.startsWith('idea_')),
    },
  };
  return { ...layers, derived };
}

const SCOPES = ['story', 'agent', 'place', 'faction', 'world'];

// Returns the mark (truthy) if it is visible, searching nearest layer first.
export function findMark(view, spec) {
  const [scope, mark] = spec.includes(':') ? spec.split(':') : [null, spec];
  for (const s of scope ? [scope] : SCOPES) {
    const found = view[s]?.marks?.[mark] || view.derived[s]?.[mark];
    if (found) return found;
  }
  return null;
}

// Direct links: earlier events that named this storylet and made it likelier.
export const leadsTo = (view, id) =>
  SCOPES.reduce((sum, s) => sum + (view[s]?.leads?.[id] || 0), 0);

// How much everything visible favours or discourages a storylet's themes.
export function oddsFor(view, tags = []) {
  let odds = 1;
  if (!tags.length) return odds;
  for (const s of SCOPES) {
    for (const mark of Object.keys(view[s]?.marks || {})) {
      const table = MARKS[mark]?.odds;
      if (table) for (const tag of tags) odds *= table[tag] ?? 1;
    }
  }
  return Math.min(12, Math.max(0.05, odds));
}

// === FACTIONS AND GROUND ===

export function changeReach(faction, by) {
  if (faction) faction.reach = Math.max(0, Math.min(6, faction.reach + by));
}

export function claim(place, key, source) {
  place.claimedBy = key;
  clearMark(place, 'claimed');
  return addMark(place, 'claimed', source);
}

export function release(key, count) {
  for (const p of world.places.filter(p => p.claimedBy === key).slice(0, count)) {
    p.claimedBy = null;
    clearMark(p, 'claimed');
  }
}

export function loseAgent(agent, place, source) {
  agent.lost = { day: today(), place: place.id };
  agent.lastSource = source;
  if (agent.relic) {
    const relic = world.things[agent.relic];
    relic.holder = null;
    if (!place.relic) { place.relic = relic.id; relic.place = place.id; clearMark(place, 'emptied'); }
    agent.relic = null;
  }
  place.lostAgent = agent.id;
  addMark(place, 'wreck', source);
  return addMark(agent, 'lost', source);
}

// === CHRONICLE ===

export function record(entry) {
  const e = { id: world.entries.length ? world.entries[world.entries.length - 1].id + 1 : 1, day: today(), hour: world.hour % 24, refs: [], ...entry };
  e.refs = [...new Set([...e.refs, ...[...e.text.matchAll(/\[\[(\w+)\|/g)].map(m => m[1])])];
  world.entries.push(e);
  if (world.entries.length > MAX_ENTRIES) world.entries.splice(0, world.entries.length - MAX_ENTRIES);
  return e;
}

export const passTime = () => { world.hour += randInt(1, 4) + (chance(0.2) ? 6 : 0); };
