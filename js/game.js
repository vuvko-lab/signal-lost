// === GAME: TIME, MISSIONS, OPERATOR ===
// Moves each vessel through a mission one entry at a time, runs the slow clock
// for factions and the world, and carries out what the operator does.
// Conditions and draws are in director.js, state in world.js.

import { CHASSIS_SIZES, CHASSIS_LOCOMOTION, CHASSIS_TYPES, CULTURES, CULTURE_KEYS, DESIGNATIONS, DIRECTIVES, GLITCHES } from './data.js';
import { IDEAS, MARKS, STORYLETS } from './storylets.js';
import {
  createWorldState, getWorld, living, placeById, agentById, viewOf, addMark, loseAgent, record, passTime,
} from './world.js';
import { draw, play, resolveTrial, startStory, storyletById, ideasFor, learnIdea, rivalFor, link } from './director.js';
import { seedRandom, random, pick, pickWeighted, randInt, chance } from './rng.js';

export const PHASES = ['IDLE', 'SIGNAL', 'TRAVERSE', 'BREACH', 'FAULT', 'CORE', 'REBOOT'];

const LENGTH = { IDLE: [1, 2], SIGNAL: [1, 1], TRAVERSE: [2, 3], BREACH: [1, 1], FAULT: [1, 1], CORE: [1, 1], REBOOT: [1, 1] };

// Seconds between entries at 1x. An open trial waits, so the operator can act.
const DELAY = { IDLE: [22, 34], SIGNAL: [16, 24], TRAVERSE: [18, 28], BREACH: [16, 24], FAULT: [14, 20], CORE: [16, 24], REBOOT: [18, 28] };
const TRIAL_WINDOW = [22, 28];
const WORLD_DELAY = [80, 140];

const MAX_SIGNAL = 3;
const TICKS_PER_SIGNAL = 5;
const MAX_VESSELS = 8;
const COST = { steady: 1, callBack: 1, teach: 2 };

let speed = () => 1;
let on = {};
export function setCallbacks({ speedMultiplier, ...rest }) {
  if (speedMultiplier) speed = speedMultiplier;
  on = rest;
}

const wait = ([min, max]) => Date.now() + randInt(min, max) * 1000 / speed();

// === CREATION ===

export function createWorld(operatorId, seed = Math.floor(Math.random() * 2 ** 32)) {
  seedRandom(seed);
  const w = createWorldState(operatorId || `${pick(['OPR', 'CMD', 'SYS', 'NET', 'ADM'])}-${randInt(100, 999)}`);
  w.seed = seed;
  w.nextWorldTick = wait(WORLD_DELAY);
  w.ticks = 0;
  w.recent = [];
  return w;
}

export const getState = getWorld;
export const getVessel = agentById;
export const getVessels = living;

export function createVessel() {
  const w = getWorld();
  if (living().length >= MAX_VESSELS) return null;
  const used = new Set(w.agents.map(a => a.name));
  const free = DESIGNATIONS.filter(d => !used.has(d));
  const name = free.length ? pick(free) : `${pick(DESIGNATIONS)}-${w.agents.length}`;
  // Factions with fewer vessels watched, and more reach, send more of them.
  const keys = CULTURE_KEYS.filter(k => !w.factions[k].marks.fallen);
  const culture = pickWeighted(keys.length ? keys : CULTURE_KEYS,
    k => (1 + w.factions[k].reach) / (1 + 3 * living().filter(a => a.culture === k).length));
  const skills = { hardware: 1, interface: 1, research: 1 };
  skills[pick(Object.keys(skills))]++;
  const agent = {
    kind: 'agent', id: `a${++w.ids}`, name, designation: name, marks: {}, tally: {}, leads: {}, times: {},
    culture, directive: pick(DIRECTIVES), glitch: pick(GLITCHES),
    chassis: { size: pick(CHASSIS_SIZES), locomotion: pick(CHASSIS_LOCOMOTION), type: pick(CHASSIS_TYPES) },
    integrity: randInt(7, 10), energy: 8, skills, relic: null, place: pick(w.places).id,
    version: { major: randInt(1, 5), minor: 0, patch: 0 },
    mission: { phase: 'IDLE', done: 0, target: 1, count: 0, story: null, pending: null, steady: false, turnBack: false },
    recent: [], lost: null, watched: true,
    nextTick: Date.now() + randInt(3, 6) * 1000 / speed(),
  };
  w.agents.push(agent);
  const e = record({
    storylet: null, label: 'Signal acquired', section: 'IDLE', agent: agent.id, faction: culture, refs: [agent.id],
    text: `${link(agent)} is on the band. ${CULTURES[culture].name}, ${agent.chassis.size} ${agent.chassis.type} shell, charging at ${link(placeById(agent.place))}. Directive: "${agent.directive}"`,
  });
  return { agent, entries: [e] };
}

// === VIEWS FOR THE INTERFACE ===

export const locationOf = a => { const p = placeById(a.place); return `${p.name} — ${p.what}`; };
export const objectiveOf = a => a.mission.story?.title || 'Charging';

// === VESSEL TICK ===

const agentView = a => ({
  ...viewOf({ agent: a, place: placeById(a.place), faction: getWorld().factions[a.culture], story: a.mission.story }),
  recent: a.recent,
  rival: a.mission.story ? null : rivalFor(a.culture),
});

function remember(list, id) {
  list.unshift(id);
  if (list.length > 14) list.pop();
}

function enter(agent, phase) {
  const m = agent.mission;
  if (phase === 'SIGNAL') m.story = startStory(agent);
  if (phase === 'IDLE') { m.count++; m.story = null; }
  m.phase = phase;
  m.done = 0;
  m.target = randInt(...LENGTH[phase]);
}

function advance(agent) {
  const m = agent.mission;
  if (m.phase === 'IDLE') return enter(agent, 'SIGNAL');
  m.story.index++;
  enter(agent, m.story.sections[m.story.index] || 'IDLE');
}

export function tick(agent) {
  const w = getWorld();
  if (agent.lost) return [];
  passTime();
  w.ticks++;
  if (w.ticks % TICKS_PER_SIGNAL === 0 && w.sat > 0) w.operator.signal = Math.min(MAX_SIGNAL, w.operator.signal + 1);

  const m = agent.mission;
  const phase = m.phase;
  let entries;

  if (m.pending && m.turnBack) {
    m.pending.entry.trial.open = false;
    m.pending = null;
    m.turnBack = false;
    m.story.marks.withdrew = { n: 1 };
    m.story.sections = [...m.story.sections.slice(0, m.story.index + 1), 'REBOOT'];
    advance(agent);
    entries = [];
  } else if (m.pending) {
    const { storylet, entry } = m.pending;
    const result = resolveTrial(storylet, agentView(agent), entry, m.steady ? 3 : 0);
    entries = result.entries;
    m.pending = null;
    m.steady = false;
    if (phase === 'BREACH' && result.tier !== 'full') m.story.sections.splice(m.story.index + 1, 0, 'FAULT');
    if (phase === 'CORE') m.story.marks[result.tier] = { n: 1 };
    advance(agent);
  } else {
    entries = [];
  }

  // A trial that was called off goes straight on to the return.
  if (!entries.length) {
    const s = draw(m.phase, agentView(agent));
    const played = m.phase;
    entries = play(s, agentView(agent));
    remember(agent.recent, s.id);
    if (s.check) m.pending = { storylet: s, entry: entries[0] };
    if (played === 'IDLE') { agent.energy = Math.min(10, agent.energy + 2); if (chance(0.5)) agent.integrity = Math.min(10, agent.integrity + 1); }
    if (played === 'TRAVERSE') agent.energy = Math.max(0, agent.energy - 1);
    if (!s.check && ++m.done >= m.target) advance(agent);
  }

  if (agent.integrity <= 0) entries.push(...lose(agent));
  agent.nextTick = wait(m.pending ? TRIAL_WINDOW : DELAY[m.phase]);
  on.onEntries?.(entries);
  if (agent.lost) on.onLost?.(agent.id);
  on.onChange?.();
  return entries;
}

function lose(agent) {
  const w = getWorld();
  const place = placeById(agent.place);
  const id = w.entries[w.entries.length - 1].id + 1;
  const e = record({
    storylet: 'lost', label: 'Signal lost', section: 'LOST', agent: agent.id, faction: agent.culture, refs: [agent.id, place.id],
    text: `${link(agent)} stopped transmitting at ${link(place)}. The last line received is a temperature.`,
  });
  const risen = loseAgent(agent, place, id) || [];
  return [e, ...risen.map(({ layer, mark }) => record({
    storylet: null, label: 'Accumulated', section: layer.kind.toUpperCase(), agent: null, faction: layer.key || null,
    because: id, refs: [layer.id], risen: mark,
    text: layer.kind === 'world' ? MARKS[mark].text : `${link({ id: layer.id, name: layer.name.replace(/^t/, 'T') })}: ${MARKS[mark].text.toLowerCase()}`,
  }))];
}

// === SLOW CLOCK ===
// Factions and the world draw their own storylets, whoever is watching.

export function worldTick() {
  const w = getWorld();
  if (!w || Date.now() < w.nextWorldTick) return [];
  w.nextWorldTick = wait(WORLD_DELAY);
  const spent = Object.values(w.factions).find(f => f.reach <= 0 && !f.marks.fallen);
  const faction = spent || pick(Object.values(w.factions));
  const section = spent || chance(0.6) ? 'FACTION' : 'WORLD';
  const view = {
    ...viewOf({ place: pick(w.places), faction: section === 'FACTION' ? faction : null }),
    rival: section === 'FACTION' ? rivalFor(faction.key) : null,
    recent: w.recent,
  };
  const s = draw(section, view);
  const entries = s ? play(s, view) : [];
  if (s) remember(w.recent, s.id);
  on.onEntries?.(entries);
  // The band is never empty for long.
  if (living().filter(a => a.watched).length < 2 && chance(0.7)) {
    const found = scan();
    if (found) on.onArrival?.(found);
  }
  on.onChange?.();
  return entries;
}

// Picks up a vessel nobody is watching, or a new one.
export function scan() {
  const unwatched = living().find(a => !a.watched);
  if (unwatched) { unwatched.watched = true; return { agent: unwatched, entries: [] }; }
  return createVessel();
}

export function stopWatching(id) {
  const a = agentById(id);
  if (a) a.watched = false;
}

export function decaySat() {
  const w = getWorld();
  w.sat = Math.max(0, w.sat - 1);
  on.onChange?.();
}

// === OPERATOR ===
// Three small influences. Each spends signal, and a weak uplink can lose it.

function spend(cost) {
  const w = getWorld();
  if (w.sat === 0) return { ok: false, reason: 'dark' };
  if (w.operator.signal < cost) return { ok: false, reason: 'signal' };
  w.operator.signal -= cost;
  if (w.sat <= 2 && random() < (w.sat === 1 ? 0.5 : 0.3)) return { ok: false, reason: 'lost' };
  return { ok: true };
}

function atTrial(id, act, cost) {
  const m = agentById(id)?.mission;
  if (!m?.pending || m.steady || m.turnBack) return { ok: false, reason: 'closed' };
  const result = spend(cost);
  if (result.ok) act(m);
  on.onChange?.();
  return result;
}

export const steady = id => atTrial(id, m => { m.steady = true; }, COST.steady);
export const callBack = id => atTrial(id, m => { m.turnBack = true; }, COST.callBack);

export const teachable = key => ideasFor(getWorld().factions[key]);

export function teach(key, idea) {
  const w = getWorld();
  const faction = w.factions[key];
  if (!ideasFor(faction).includes(idea)) return { ok: false, reason: 'closed' };
  const result = spend(COST.teach);
  if (result.ok) {
    const e = record({
      storylet: `learn_${idea}`, label: `Learned ${IDEAS[idea].name}`, section: 'FACTION', agent: null, faction: key, refs: [faction.id],
      text: `${link({ id: faction.id, name: faction.name.replace(/^t/, 'T') })} have learned ${IDEAS[idea].name}. They believe they thought of it themselves.`,
    });
    learnIdea(faction, idea, e.id);
    on.onEntries?.([e]);
  }
  on.onChange?.();
  return result;
}

export function labelOf(id) {
  if (storyletById[id]) return storyletById[id].label;
  if (id === 'lost') return 'Signal lost';
  return id.startsWith('learn_') ? `Learned ${IDEAS[id.slice(6)].name}` : id;
}

export { STORYLETS, addMark };
