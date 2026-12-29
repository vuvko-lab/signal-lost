// === GAME: TIME, MISSIONS, OPERATOR ===
// Moves each vessel through a mission one entry at a time, runs the slow clock
// for factions and the world, and carries out what the operator does.
// Conditions and draws are in director.js, state in world.js.

import { CHASSIS_SIZES, CHASSIS_LOCOMOTION, CHASSIS_TYPES, CULTURES, CULTURE_KEYS, DESIGNATIONS, DIRECTIVES, GLITCHES } from './data.js';
import { MARKS, STORYLETS, STORIES, WORDS } from './storylets.js';
import {
  createWorldState, getWorld, living, placeById, agentById, viewOf, pickOther, addMark, changeBond, loseAgent, record, passTime,
} from './world.js';
import { draw, play, resolveTrial, startStory, storyletById, candidates, rivalFor, link } from './director.js';
import { sift } from './sift.js';
import { seedRandom, random, pick, pickWeighted, randInt, chance } from './rng.js';

export const PHASES = ['IDLE', 'SIGNAL', 'TRAVERSE', 'BREACH', 'FAULT', 'CORE', 'REBOOT'];

const LENGTH = { IDLE: [1, 2], SIGNAL: [1, 1], TRAVERSE: [2, 3], BREACH: [1, 1], FAULT: [1, 1], CORE: [1, 1], REBOOT: [1, 1] };

// Seconds between entries at 1x. An open trial waits, so the operator can act.
const DELAY = { IDLE: [22, 34], SIGNAL: [16, 24], TRAVERSE: [18, 28], BREACH: [16, 24], FAULT: [14, 20], CORE: [16, 24], REBOOT: [18, 28] };
const TRIAL_WINDOW = [22, 28];
const WORLD_DELAY = [80, 140];

const MAX_SIGNAL = 3;
const TICKS_PER_SIGNAL = 5;
const MAX_VESSELS = 10;
const POPULATION = 6;     // vessels in the world, whether or not anyone listens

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
  while (living().length < POPULATION) createVessel(false);
  return w;
}

export const getState = getWorld;
export const getVessel = agentById;
export const getVessels = living;

export function createVessel(watched = true) {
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
    mission: { phase: 'IDLE', done: 0, target: 1, count: 0, story: null, pending: null, boosted: false, turnBack: false },
    recent: [], lost: null, watched, bonds: {}, tools: {}, whisper: null, bodies: 1, history: [], told: {},
    nextTick: Date.now() + randInt(3, watched ? 6 : 40) * 1000 / speed(),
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
export function objectiveOf(a) {
  const pending = a.mission.pending;
  if (pending?.storylet.section === 'CAST') return 'Leaving the body';
  if (pending?.storylet.section === 'CALL') return `A call from ${link(pending.other)}`;
  return a.mission.story?.title || 'Charging';
}

// === VESSEL TICK ===

const agentView = (a, other = pickOther(a)) => ({
  ...viewOf({ agent: a, place: placeById(a.place), faction: getWorld().factions[a.culture], story: a.mission.story, other }),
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
  // Time runs at the pace of what the operator hears.
  if (agent.watched) { passTime(); w.ticks++; }
  if (agent.watched && w.ticks % TICKS_PER_SIGNAL === 0 && w.sat > 0) w.operator.signal = Math.min(MAX_SIGNAL, w.operator.signal + 1);

  const m = agent.mission;
  const phase = m.phase;
  let entries;

  const pending = m.pending;
  const view = agentView(agent, pending ? pending.other : undefined);

  if (pending && pending.storylet.section === 'CALL') {
    // Answering a call is a detour: the mission waits.
    m.pending = null;
    pending.entry.trial.open = false;
    entries = m.turnBack ? play(storyletById.call_turned, view)
      : pending.other.lost ? play(storyletById.call_late, view)
        : finish(agent, view, pending).entries;
    m.turnBack = false;
  } else if (pending?.storylet.section === 'CAST') {
    m.pending = null;
    // Every body a mind has left makes the next crossing harder.
    const result = finish(agent, view, pending, -1 - agent.bodies - (w.sat <= 2 ? 1 : 0));
    entries = result.entries;
    if (result.tier === 'miss') entries.push(...lose(agent));
    else { m.count++; Object.assign(m, { story: null, phase: 'IDLE', done: 0, target: 1 }); }
  } else if (m.turnBack && m.story) {
    if (pending) pending.entry.trial.open = false;
    m.pending = null;
    m.turnBack = false;
    m.story.marks.withdrew = { n: 1 };
    m.story.sections = [...m.story.sections.slice(0, m.story.index + 1), 'REBOOT'];
    advance(agent);
    entries = [];
  } else if (m.pending) {
    const result = finish(agent, view, pending);
    entries = result.entries;
    m.pending = null;
    if (phase === 'BREACH' && result.tier !== 'full') m.story.sections.splice(m.story.index + 1, 0, 'FAULT');
    if (phase === 'CORE') m.story.marks[result.tier] = { n: 1 };
    advance(agent);
  } else {
    entries = [];
  }

  // A trial that was called off goes straight on to the return.
  if (!entries.length) {
    const now = pending ? agentView(agent) : view;
    // One call is heard by one vessel at a time, or everyone would turn up at once.
    const calling = now.derived.other.hurt && w.hour - (now.other.calledAt ?? -99) > 12 && agent.integrity > 3 && (m.phase === 'IDLE' || m.phase === 'TRAVERSE')
      && !agent.recent.slice(0, 5).some(id => id.startsWith('call_')) && chance(0.6);
    const s = (calling && draw('CALL', now)) || draw(m.phase, now);
    const played = s.section;
    if (played === 'CALL') now.other.calledAt = w.hour;
    entries = play(s, now);
    remember(agent.recent, s.id);
    if (s.check) m.pending = { storylet: s, entry: entries[0], other: now.other };
    if (played === 'IDLE') { agent.energy = Math.min(10, agent.energy + 2); if (chance(0.25)) agent.integrity = Math.min(10, agent.integrity + 1);
      if (agent.resting) { agent.integrity = Math.min(10, agent.integrity + 2); agent.resting = false; } }
    if (played === 'TRAVERSE') agent.energy = Math.max(0, agent.energy - 1);
    if (!s.check && played !== 'CALL' && ++m.done >= m.target) advance(agent);
  }

  if (agent.integrity <= 0 && !agent.lost) {
    m.turnBack = false;
    if (w.sat > 0) {
      entries.push(...play(storyletById.cast_out, view));
      m.pending = { storylet: storyletById.cast_out, entry: entries[entries.length - 1], other: view.other };
    } else entries.push(...lose(agent));
  }
  if (!agent.lost) entries.push(...sift(agent, view));
  agent.nextTick = wait(m.pending ? TRIAL_WINDOW : DELAY[m.phase]);
  on.onEntries?.(entries);
  if (agent.lost && agent.watched) on.onLost?.(agent.id);
  on.onChange?.();
  return entries;
}

// Decides a trial, and keeps it in the vessel's history for the sifter.
function finish(agent, view, { storylet, entry }, extra = 0) {
  const result = resolveTrial(storylet, view, entry, { bonus: extra, boosted: agent.mission.boosted });
  agent.mission.boosted = false;
  if (storylet.section !== 'CAST') {
    agent.history.push({ skill: storylet.check, tier: result.tier, section: storylet.section, entry: result.entries[0].id });
    if (agent.history.length > 12) agent.history.shift();
  }
  return result;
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
  if (living().length < POPULATION && chance(0.5)) createVessel(false);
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
  const unwatched = living().filter(a => !a.watched);
  return unwatched.length ? listen(pick(unwatched).id) : createVessel();
}

export function listen(id) {
  const agent = agentById(id);
  if (!agent || agent.lost || agent.watched) return null;
  agent.watched = true;
  return { agent, entries: [] };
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

// === OPERATOR SUPPORT ===
// Three ways to support one vessel. Each costs a point of signal, and a weak uplink can
// lose it. The vessel finds the result in its world and never learns who sent it.

const MAX_MESSAGE = 80;

// Sends one kind of support. `act` runs once it has arrived, with the storylet's entry.
function support(id, section, extra, act) {
  const w = getWorld();
  const agent = agentById(id);
  if (!agent || agent.lost) return { ok: false, reason: 'closed' };
  if (w.sat === 0) return { ok: false, reason: 'dark' };
  if (w.operator.signal < 1) return { ok: false, reason: 'signal' };
  w.operator.signal--;
  if (w.sat <= 2 && random() < (w.sat === 1 ? 0.5 : 0.3)) { on.onChange?.(); return { ok: false, reason: 'lost' }; }

  const view = { ...agentView(agent), ...extra };
  const s = extra.choose?.(view) || draw(section, view);
  const entries = play(s, view);
  remember(agent.recent, s.id);
  act?.(agent, entries[0]);
  on.onEntries?.(entries);
  on.onChange?.();
  return { ok: true };
}

// Strengthens the next trial, whether it is open now or still to come.
export function boost(id) {
  if (agentById(id)?.mission.boosted) return { ok: false, reason: 'boosted' };
  return support(id, 'BOOST', {}, agent => { agent.mission.boosted = true; });
}

// Makes the vessel look again at where it is. At a trial, it finds something that fits.
export function ping(id) {
  const skill = agentById(id)?.mission.pending?.storylet.check;
  return support(id, 'PING', {
    choose: view => {
      const useful = skill && candidates('PING', view).filter(c => c.storylet.fx.tool === skill);
      return useful?.length ? pickWeighted(useful, c => c.weight).storylet : null;
    },
  });
}

// Leaves a message where the vessel will find it. It acts on the first word it knows.
export function inject(id, message) {
  const msg = message.replace(/[[\]{}|"]/g, '').replace(/\s+/g, ' ').trim().slice(0, MAX_MESSAGE);
  if (!msg) return { ok: false, reason: 'empty' };
  const word = WORDS.find(o => o.match.test(msg));
  return support(id, 'INJECT', { msg }, (agent, entry) => {
    if (word?.stories) agent.whisper = { stories: word.stories, entry: entry.id, missions: 3 };
    else if (word) OBEY[word.does](agent, entry.id);
    addMark(agent, 'heard', entry.id);
  });
}

// The words worth suggesting: the ones that could change something for this vessel now.
export function wordsFor(id) {
  const agent = agentById(id);
  const { pending, story, phase } = agent.mission;
  const useful = {
    withdraw: pending ? pending.storylet.section !== 'CAST' : story && phase !== 'REBOOT',
    forgive: Object.values(agent.bonds).some(b => b.n < 0),
    help: living().some(a => a !== agent && a.integrity <= 3),
    rest: agent.integrity < 10,
    doubt: true,
  };
  const wreck = getWorld().places.some(p => p.marks.wreck);
  return WORDS.filter(o => (o.does ? useful[o.does] : wreck || !o.stories.includes('vigil'))).map(o => o.say);
}

const OBEY = {
  withdraw(agent) {
    const { pending, story, phase } = agent.mission;
    if (pending ? pending.storylet.section !== 'CAST' : story && phase !== 'REBOOT') agent.mission.turnBack = true;
  },
  forgive(agent, source) {
    const worst = Object.keys(agent.bonds).sort((a, b) => agent.bonds[a].n - agent.bonds[b].n)[0];
    if (worst && agent.bonds[worst].n < 0) changeBond(agent, agentById(worst), -agent.bonds[worst].n + 1, source);
  },
  help(agent) { for (const s of ['call_near', 'call_grudge_go']) agent.leads[s] = 6; },
  rest(agent) { agent.resting = true; },
  doubt(agent, source) { addMark(agent, 'doubt', source); },
};

export function labelOf(id) {
  if (storyletById[id]) return storyletById[id].label;
  if (STORIES[id]) return STORIES[id].label;
  if (id === 'lost') return 'Signal lost';
  return id;
}

export { STORYLETS, addMark };
