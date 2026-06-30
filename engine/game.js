// === GAME STATE & PHASE MACHINE ===

import {
  pick, randInt, rand, DESIGNATIONS, CHASSIS_SIZES, CHASSIS_LOCOMOTION, CHASSIS_TYPES,
  CULTURES, CULTURE_KEYS, DIRECTIVES, GLITCHES, ZONE_TYPES, ZONE_NAMES,
  LOOT, NPCS, WEATHER, OBSTACLES, PHASE_TEMPLATES,
  PHENOMENA, PHENOMENON_RULES, DIRECTIONS, PHASE_OBJECTIVES,
  RELAY_TEMPLATES, RELAY_OBJECTIVES, RELAY_LOOT,
  INTERACTION_TEMPLATES, FACTION_DESIRES, WORLD_THREATS, SKILL_LOOT,
  ARC_STRUCTURES, ARC_MODIFIERS, ENCOUNTER_THEMES,
  INJECT_MANIFESTATIONS, INJECT_RELAY_MANIFESTATIONS,
  PHASE_SCENES,
  CREATURES, VEHICLES, STRUCTURES, FOUND_MESSAGES,
  PHASE_OUTCOME_TEMPLATES, CONSEQUENCE_PHRASES, DANGER_CLOCK_NAMES, GOAL_CLOCK_NAMES,
  CULTURE_STANCE, CHASSIS_APPROACH,
  DECAY_NOUNS, ELEGIAC_CLOSES, RUIN_PLACES, PD_ARTIFACTS, sparkOracle,
} from '../data/index.js';
import { resolveAction, gradedRoll } from './resolve.js';
import {
  createClock, isComplete, advanceGoal, advanceDanger, buyback,
  goalClockSize, dangerClockSize, dangerFill,
} from './clocks.js';
import { initStore, transact } from './store.js';
import { addImpression, bumpRelationship, getCharge, sift, incrementalSift, selectUnexpected, forgetWeakestImpression } from './sift.js';
import { physicallyReachable, meshReachable, meshAccess, isStranded, commitEdge } from './world.js';

const SAVE_KEY = 'signal_lost_save';

const PHASES = ['IDLE', 'SIGNAL', 'TRAVERSE', 'BREACH', 'FAULT', 'CORE', 'REBOOT'];

// How many entries per phase before advancing
const PHASE_ENTRY_COUNTS = {
  IDLE:     () => randInt(2, 4),
  SIGNAL:   () => randInt(1, 2),
  TRAVERSE: () => randInt(3, 5),
  BREACH:   () => randInt(2, 4),
  FAULT:    () => randInt(1, 3),
  CORE:     () => randInt(3, 5),
  REBOOT:   () => randInt(2, 3),
};

// Tick delay ranges per phase (seconds) — [min, max]
const PHASE_TICK_DELAYS = {
  IDLE:     [10, 18],
  SIGNAL:   [6, 10],
  TRAVERSE: [6, 10],
  BREACH:   [5, 9],
  FAULT:    [4, 8],
  CORE:     [6, 10],
  REBOOT:   [8, 14],
};

function getTickDelay(vessel) {
  const [min, max] = PHASE_TICK_DELAYS[vessel.mission.phase] || [8, 15];
  let delay = randInt(min, max);
  // Damaged vessels idle longer — recovery takes time
  if (vessel.mission.phase === 'IDLE' && vessel.integrity <= 5) {
    delay += Math.floor((10 - vessel.integrity) * 2);
  }
  // Small random jitter ±2s to prevent synchronization
  delay += randInt(-2, 2);
  return Math.max(3, delay) * 1000;
}

// NOTE: the boolean skillCheck and per-phase PHASE_EFFECTS that used to live here were
// replaced by the BitD graded resolution — see resolvePhase() (which calls resolveAction
// from js/resolve.js) and the clocks in js/clocks.js. Recovery-phase regen (IDLE/REBOOT)
// now lives inside resolvePhase. The tools/ harnesses keep their own standalone copies.

let state = null;
// Offline-tooling hook: when set to a {phase:[templates]} map, generateLogText draws the phase
// pool from it instead of PHASE_TEMPLATES — lets template-tournament score a candidate pool on
// the real engine (redesign #3). Always null in the shipped game.
let _narrationPool = null;
export function setNarrationPool(pool) { _narrationPool = pool || null; }
let getSpeedMult = () => 1;  // speed multiplier from UI
let onLogEntry = null;  // callback: (vesselId, entry) => void
let onPhaseChange = null;  // callback: (vesselId, phase) => void
let onStatsChange = null;  // callback: (vesselId) => void
let onGlobalEvent = null;  // callback: (phenomenon) => void
let onVesselDestroyed = null;  // callback: (vesselId) => void

// === ZONE SELECTION ===

// Pick a zone weighted by vessel proximity (faction competition flavor).
// Zones with more vessels nearby get higher weight — vessels cluster.
function pickContestableZone(vessel, zones) {
  if (!state || !zones || zones.length === 0) return pick(zones || state.world.zones);

  const others = state.vessels.filter(v => v.id !== vessel.id);
  if (others.length === 0) return pick(zones);

  // Count how many vessels are at each zone
  const zoneCounts = {};
  for (const z of zones) {
    zoneCounts[z.label] = 0;
  }
  for (const v of others) {
    if (zoneCounts[v.location] !== undefined) {
      zoneCounts[v.location]++;
    }
  }

  // Weight: zones with vessels get 3x, zones adjacent (same type) get 2x, empty zones get 1x
  const otherZoneTypes = new Set(others.map(v => v.locationData?.type).filter(Boolean));
  const weights = zones.map(z => {
    let w = 1;
    if (zoneCounts[z.label] > 0) w = 3;  // other vessel present — faction competition
    else if (otherZoneTypes.has(z.type)) w = 2;  // same type zone — similar interest
    return w;
  });

  // Weighted random pick
  const total = weights.reduce((a, b) => a + b, 0);
  let roll = rand() * total;
  for (let i = 0; i < zones.length; i++) {
    roll -= weights[i];
    if (roll <= 0) return zones[i];
  }
  return zones[zones.length - 1];
}

// === STATE CREATION ===

export function createWorld(operatorId) {
  const factions = [...CULTURE_KEYS];

  const zones = [];
  const zonePool = [...ZONE_TYPES];
  for (let i = 0; i < 5; i++) {
    const idx = randInt(0, zonePool.length - 1);
    const zone = zonePool.splice(idx, 1)[0];
    zones.push({ ...zone, label: pick(ZONE_NAMES) });
  }

  state = {
    operator: { id: operatorId || generateOperatorId() },
    world: {
      factions,
      zones,
      satellite_health: 5,
      active_threats: [],  // { ...threat, zone, spawned_at, contained: false }
      next_threat_check: Date.now() + randInt(300, 600) * 1000,
    },
    vessels: [],
    global_events: {
      next_event_at: Date.now() + randInt(120, 300) * 1000,
      current_event: null,
      history: [],
      cooldowns: {},   // phenomenon id → last-fired ms (prevents back-to-back firing)
    },
    tick_count: 0,
    event_seq: 0,  // monotonic index for structured Events in the fact store (§6.1)
  };

  initStore();  // stand up the DataScript fact store (history substrate, §7.1)

  // Faction clocks (§5.3): one long-term clock per culture, seeded from its desire. These
  // never "fail" the player — filling one *reshapes* the world (a culture surges).
  state.world.faction_clocks = {};
  for (const c of CULTURE_KEYS) {
    state.world.faction_clocks[c] = createClock({
      name: FACTION_DESIRES[c]?.desire || `${c} agenda`,
      kind: 'faction', size: 8, owner: c,
    });
  }

  // The world is already populated with autonomous agents the operator can tune into (§17).
  state.world.field = [];
  seedField(FIELD_MIN);

  return state;
}

// Advance a culture's faction clock; on completion the world reshapes and the clock resets
// to keep advancing (faction clocks are perpetual, never a fail state — §12 reshape-only).
function tickFactionClock(culture, delta = 1) {
  if (!state?.world?.faction_clocks) return;
  const clock = state.world.faction_clocks[culture];
  if (!clock) return;
  clock.filled += delta;
  if (clock.filled >= clock.size) {
    clock.filled = 0;  // perpetual: reset and continue
    reshapeWorldForFaction(culture, clock);
  }
}

// A culture achieves its desire → reshape the world (new surge of priority missions + a
// zone shifts under its control). Announced as a global event, never a loss condition.
function reshapeWorldForFaction(culture, clock) {
  state.world.faction_surge = { culture, until_tick: state.tick_count + 40 };
  // Shift one zone under this culture's control (cosmetic/strategic flavor).
  const zone = pick(state.world.zones);
  if (zone) zone.controlled_by = culture;
  const name = CULTURES[culture]?.name || culture;
  const entry = {
    time: formatTime(Date.now()),
    text: `[FACTION] ${name} agenda advanced: "${clock.name}". ${zone ? `${zone.label} falls under ${name} control. ` : ''}Their missions surge across the mesh.`,
    phase: 'IDLE',
    isEvent: true,
  };
  // Broadcast to all vessels of that culture (and the operator feed via onGlobalEvent).
  for (const v of state.vessels) {
    if (v.culture === culture) { v.log.push(entry); if (onLogEntry) onLogEntry(v.id, entry); }
  }
  if (onGlobalEvent) onGlobalEvent({ name: `${name} Surge`, desc: clock.name, faction: culture });
}

function generateOperatorId() {
  const prefixes = ['OPR', 'CMD', 'SYS', 'NET', 'ADM'];
  return `${pick(prefixes)}-${randInt(100, 999)}`;
}

// Every agent the world knows about — monitored (vessels) plus the un-monitored field.
// Designation uniqueness and faction diversity are computed over the whole population so
// the operator never sees two agents with the same name (§17).
function allKnownAgents() {
  return [...state.vessels, ...(state.world?.field || [])];
}

// Build an agent without monitoring it (no push to state.vessels). The field is seeded with
// these; createVessel() and connectFromField() decide who becomes monitored (§17/M3.5).
function buildAgent() {
  const usedNames = allKnownAgents().map(v => v.designation);
  let designation;
  do {
    designation = pick(DESIGNATIONS);
  } while (usedNames.includes(designation));

  // Ego recruitment: new egos share something with an existing ego,
  // but faction diversity is weighted — under-represented factions preferred
  let culture, zone, directive, recruitLink = null;
  const existing = allKnownAgents().filter(v => v.designation !== designation);

  if (existing.length > 0) {
    const anchor = pick(existing);

    // Count faction representation among existing vessels
    const factionCounts = {};
    for (const f of state.world.factions) factionCounts[f] = 0;
    for (const v of existing) factionCounts[v.culture] = (factionCounts[v.culture] || 0) + 1;

    // Build weighted faction pool — under-represented factions get higher weight
    const maxCount = Math.max(...Object.values(factionCounts), 1);
    const factionWeights = state.world.factions.map(f => ({
      faction: f,
      weight: maxCount + 1 - (factionCounts[f] || 0),
    }));
    const totalFW = factionWeights.reduce((s, fw) => s + fw.weight, 0);

    function pickWeightedFaction() {
      let r = rand() * totalFW;
      for (const fw of factionWeights) {
        r -= fw.weight;
        if (r <= 0) return fw.faction;
      }
      return factionWeights[factionWeights.length - 1].faction;
    }

    // If any faction has 2+ vessels, exclude it from selection
    const overRepresented = new Set();
    for (const [f, count] of Object.entries(factionCounts)) {
      if (count >= 2) overRepresented.add(f);
    }

    function pickDiverseFaction() {
      let candidate = pickWeightedFaction();
      // Re-roll up to 5 times if we picked an over-represented faction
      for (let i = 0; i < 5 && overRepresented.has(candidate); i++) {
        candidate = pickWeightedFaction();
      }
      // Hard exclude: if still over-represented, pick from under-represented
      if (overRepresented.has(candidate)) {
        const available = state.world.factions.filter(f => !overRepresented.has(f));
        if (available.length > 0) candidate = pick(available);
      }
      return candidate;
    }

    // Pick link type: location (35%), directive (30%), faction (35%)
    const roll = rand();
    if (roll < 0.35) {
      // Same location — detected nearby
      culture = pickDiverseFaction();
      zone = anchor.locationData;
      directive = pick(DIRECTIVES);
      recruitLink = { type: 'location', anchorId: anchor.id, anchorName: anchor.designation, shared: zone.name };
    } else if (roll < 0.65) {
      // Same directive — parallel mission
      culture = pickDiverseFaction();
      zone = pick(state.world.zones);
      directive = anchor.directive;
      recruitLink = { type: 'directive', anchorId: anchor.id, anchorName: anchor.designation, shared: directive };
    } else {
      // Same faction — recruited through cultural network, but enforce diversity
      culture = overRepresented.has(anchor.culture) ? pickDiverseFaction() : anchor.culture;
      zone = pick(state.world.zones);
      directive = pick(DIRECTIVES);
      recruitLink = { type: 'faction', anchorId: anchor.id, anchorName: anchor.designation, shared: CULTURES[culture].name };
    }
  } else {
    culture = pick(state.world.factions);
    zone = pick(state.world.zones);
    directive = pick(DIRECTIVES);
  }

  const vessel = {
    id: `vessel_${Date.now()}_${randInt(0, 999)}`,
    designation,
    chassis: {
      size: pick(CHASSIS_SIZES),
      locomotion: pick(CHASSIS_LOCOMOTION),
      type: pick(CHASSIS_TYPES),
    },
    culture,
    directive,
    glitch: pick(GLITCHES),
    integrity: randInt(7, 10),
    energy: 10,
    skills: { hardware: 1, interface: 1, research: 1 },
    inventory: [],
    location: zone.label,
    locationData: zone,
    // Thin mind/body shape (redesign §14 — heavy egocast/coherence mechanics deferred to M5).
    // Fields are cheap now so the Vessel doesn't need a wide refactor once sifting hardens.
    coherence: 10,           // mind durability — persists & degrades across bodies (§14.2)
    body_node: zone.label,   // PhysicalGraph node the body occupies (§13.2)
    infomorph: false,        // true when bodiless on the mesh (§14.4)
    mesh_presence: null,     // MeshGraph node when an infomorph
    implants: [],            // body-installed skill augments — lost with the body (§14.3)
    body_count: 1,           // how many chassis this mind has worn (Lineage, §14.6)
    transfers: 0,            // successful egocasts (Revenant/Theseus, §14.6)
    sleeve_countdown: 0,     // ticks until an infomorph finds a chassis
    exposure_carry: 0,       // BitD "worse position" carryover (§4.5)
    open_partial_matches: [], // incremental sifting partial-match pool (M3)
    mission: {
      phase: 'IDLE',
      progress: 0,
      target: PHASE_ENTRY_COUNTS.IDLE(),
      arc_count: 0,
      relay_mission: false,
      relay_pending: false,
      faction_mission: null,  // { label, zone_type, objective } when on faction priority
      arc: null,  // procedural arc data — generated when entering SIGNAL
      goal_clock: null,       // BitD goal clock for this mission arc (§5)
      danger_clocks: {},      // per-phase danger clocks, keyed by phase (§5.3)
    },
    log: [],
    ego_version: { major: randInt(1, 5), minor: 0, patch: 0 },  // for Recursive culture voice
    nextTick: Date.now() + randInt(3, 6) * 1000,  // first tick comes faster
    boosted: false,
    recruitLink,  // null for first vessel, { type, anchorId, anchorName, shared } for recruited
  };

  return vessel;
}

// Create a *monitored* agent (added to state.vessels). Kept for tests/internal callers and
// as the fallback when the field is empty.
export function createVessel() {
  const vessel = buildAgent();
  state.vessels.push(vessel);
  return vessel;
}

// Seed the world's field of un-monitored autonomous agents (§17). Called at world creation
// and to replenish so SCAN always has someone to connect to.
function seedField(n) {
  if (!state.world.field) state.world.field = [];
  for (let i = 0; i < n; i++) state.world.field.push(buildAgent());
}

// Operator connects to an agent already living in the field — selects a random un-monitored
// one rather than spawning a new one (§17). Falls back to a fresh agent only if the field is
// empty. Returns the now-monitored agent.
export function connectFromField() {
  if (!state.world.field || state.world.field.length === 0) {
    seedField(1);
  }
  const idx = randInt(0, state.world.field.length - 1);
  const agent = state.world.field.splice(idx, 1)[0];
  agent.nextTick = Date.now() + randInt(3, 6) * 1000;  // resume on connect
  // The feed starts with the LATEST state, not the agent's whole background history: the UI
  // renders only entries from here on. (The full history still lives in the agent + fact store.)
  agent.monitor_from = agent.log.length;
  state.vessels.push(agent);
  // Keep the field stocked so the operator can always tune to someone new.
  if (state.world.field.length < FIELD_MIN) seedField(FIELD_MIN - state.world.field.length);
  return agent;
}

// Top the field back up to FIELD_MIN — call periodically since background agents can die.
export function maintainField() {
  if (!state?.world) return;
  if (!state.world.field) state.world.field = [];
  if (state.world.field.length < FIELD_MIN) seedField(FIELD_MIN - state.world.field.length);
}

// Operator disconnects from an agent: it returns to the field ALIVE (still exists, dormant) —
// monitoring is not life-or-death (§17). Returns the agent, or null if not monitored.
export function disconnectVessel(vesselId) {
  const idx = state.vessels.findIndex(v => v.id === vesselId);
  if (idx === -1) return null;
  const agent = state.vessels.splice(idx, 1)[0];
  if (!state.world.field) state.world.field = [];
  state.world.field.push(agent);
  save();
  return agent;
}

// Field population target (how many un-monitored agents the world keeps available).
const FIELD_MIN = 6;

// === PROCEDURAL ARC GENERATION ===

function pickWeighted(items) {
  const total = items.reduce((s, i) => s + (i.weight || 1), 0);
  let roll = rand() * total;
  for (const item of items) {
    roll -= (item.weight || 1);
    if (roll <= 0) return item;
  }
  return items[items.length - 1];
}

function generateArc(vessel) {
  const structure = pickWeighted(ARC_STRUCTURES);
  const modifier = pickWeighted(ARC_MODIFIERS);
  const theme = pickWeighted(ENCOUNTER_THEMES);

  // Higher arc count unlocks harder structures
  const arcCount = vessel.mission.arc_count || 0;
  let phases = [...structure.phases];

  // Difficulty scaling: after arc 5, chance of adding extra FAULT
  if (arcCount >= 5 && rand() < 0.3) {
    const coreIdx = phases.lastIndexOf('CORE');
    if (coreIdx > 0) {
      phases.splice(coreIdx, 0, 'FAULT');
    }
  }

  return {
    structure_id: structure.id,
    structure_name: structure.name,
    modifier_id: modifier.id,
    modifier_name: modifier.name,
    modifier_effect: modifier.effect,
    theme_id: theme.id,
    theme_name: theme.name,
    phases,
    phase_index: 0,
  };
}

// === TEMPLATE ENGINE ===

function fillTemplate(template, vessel, res = null) {
  const culture = CULTURES[vessel.culture];

  // Redesign §8: tags supplied by the resolved fact. {consequence} renders a phrase for
  // the surviving consequence type; {clock:goal|danger} renders a segmented dial.
  const consType = res?.consequence?.type || res?.raw_consequence?.type || null;
  const consequenceText = consType ? pick(CONSEQUENCE_PHRASES[consType] || ['']) : '';

  return template
    .replace(/\{position\}/g, res?.position || '')
    .replace(/\{effect\}/g, res?.effect || '')
    .replace(/\{outcome\}/g, res?.outcome || '')
    .replace(/\{consequence\}/g, consequenceText)
    .replace(/\{clock:goal\}/g, renderClock(vessel.mission.goal_clock))
    .replace(/\{clock:danger\}/g, renderClock(vessel.mission.danger_clocks?.[vessel.mission.phase]))
    .replace(/\{designation\}/g, vessel.designation)
    .replace(/\{culture_speech\}/g, pick(culture.speech))
    .replace(/\{zone\}/g, vessel.location)
    .replace(/\{loot\}/g, pick(LOOT))
    .replace(/\{npc\}/g, pick(NPCS))
    .replace(/\{weather\}/g, pick(WEATHER))
    .replace(/\{obstacle\}/g, pick(OBSTACLES))
    .replace(/\{integrity\}/g, vessel.integrity)
    .replace(/\{energy\}/g, vessel.energy)
    .replace(/\{hardware\}/g, vessel.skills?.hardware || 1)
    .replace(/\{interface\}/g, vessel.skills?.interface || 1)
    .replace(/\{research\}/g, vessel.skills?.research || 1)
    .replace(/\{directive\}/g, vessel.directive)
    .replace(/\{glitch\}/g, vessel.glitch)
    .replace(/\{arc_count\}/g, vessel.mission.arc_count)
    .replace(/\{sat_health\}/g, state.world.satellite_health)
    .replace(/\{rand_direction\}/g, pick(DIRECTIONS))
    .replace(/\{creature\}/g, pick(CREATURES))
    .replace(/\{vehicle\}/g, pick(VEHICLES))
    .replace(/\{structure\}/g, pick(STRUCTURES))
    .replace(/\{found_message\}/g, pick(FOUND_MESSAGES))
    .replace(/\{decay_noun\}/g, pick(DECAY_NOUNS))      // §15 PD-register expansion banks
    .replace(/\{elegiac_close\}/g, pick(ELEGIAC_CLOSES))
    .replace(/\{ruin_place\}/g, pick(RUIN_PLACES))
    .replace(/\{spark\}/g, sparkOracle())
    .replace(/\{rand:(\d+)-(\d+)\}/g, (_, min, max) => randInt(parseInt(min), parseInt(max)))
    .replace(/\{rand:([^}]+)\}/g, (_, choices) => pick(choices.split('/')))
    .replace(/\{glitch_event\}/g, rand() < 0.2 ? `Glitch: ${vessel.glitch}.` : '')
    // Fix: capitalize first letter after sentence-ending punctuation (handles lowercase NPC/weather inserts)
    .replace(/([.!?]\s+)([a-z])/g, (_, punct, ch) => punct + ch.toUpperCase())
    // Clean up double spaces from empty placeholder fills
    .replace(/  +/g, ' ').trim();
}

// === MULTI-ENTRY SCENES ===

const SCENE_CHANCE = {
  BREACH: 0.50,
  FAULT:  0.40,
  CORE:   0.60,
};

function resolveRandTags(str) {
  return str.replace(/\{rand:(\d+)-(\d+)\}/g, (_, a, b) =>
    String(randInt(parseInt(a), parseInt(b)))
  );
}

function maybeStartScene(vessel) {
  const phase = vessel.mission.phase;
  const chance = SCENE_CHANCE[phase];
  if (!chance || rand() >= chance) return;
  if (vessel.mission.relay_mission) return;

  const scenes = PHASE_SCENES[phase];
  if (!scenes || scenes.length === 0) return;

  const scene = pickWeighted(scenes);

  // Ensure phase lasts long enough for the full scene
  if (scene.entries.length > vessel.mission.target) {
    vessel.mission.target = scene.entries.length;
  }

  // Pre-roll all scene variables
  const rolledVars = {};
  for (const [key, options] of Object.entries(scene.vars)) {
    rolledVars[key] = resolveRandTags(pick(options));
  }

  vessel.mission.scene = {
    id: scene.id,
    entries: scene.entries,
    index: 0,
    vars: rolledVars,
  };
}

function generateLogText(vessel, res = null) {
  const phase = vessel.mission.phase;

  // Scene system: if a scene is active, consume the next entry
  if (vessel.mission.scene && vessel.mission.scene.index < vessel.mission.scene.entries.length) {
    const scene = vessel.mission.scene;
    let template = scene.entries[scene.index];

    // Substitute scene-specific variables (s_ prefix) first
    for (const [key, value] of Object.entries(scene.vars)) {
      template = template.replace(new RegExp(`\\{${key}\\}`, 'g'), value);
    }

    scene.index++;
    if (scene.index >= scene.entries.length) {
      vessel.mission.scene = null;  // scene complete, fall back to random
    }

    const text = fillTemplate(template, vessel, res);
    return applyFactionVoice(text, vessel.culture, vessel);
  }

  // Outcome-keyed narration (§8): prefer the (phase × outcome) bucket so the text matches
  // the dice; fall back to the phase pool (and relay pool) when a bucket is absent.
  // _narrationPool lets offline tooling (template-tournament) evaluate a CANDIDATE phase pool
  // against the real engine without touching disk — null in normal play.
  const phasePool = (_narrationPool && _narrationPool[phase]) || PHASE_TEMPLATES[phase];
  let templates = null;
  if (res?.outcome && PHASE_OUTCOME_TEMPLATES[phase]?.[res.outcome]?.length) {
    templates = PHASE_OUTCOME_TEMPLATES[phase][res.outcome];
  } else if (vessel.mission.relay_mission) {
    templates = RELAY_TEMPLATES[phase] || phasePool;
  } else {
    templates = phasePool;
  }
  // Harden against an empty/missing bucket (pre-existing crash mode, see REDESIGN-PLAN).
  if (!templates || templates.length === 0) {
    templates = PHASE_TEMPLATES[phase] || PHASE_TEMPLATES.IDLE || ['{designation} holds position.'];
  }
  const template = pick(templates);
  const text = fillTemplate(template, vessel, res);
  return applyFactionVoice(text, vessel.culture, vessel);
}

// === FACTION VOICE ===
// Post-processes log text to give each culture a distinct writing style.

const DETERMINIST_ENUMS = [
  'STATUS: NOMINAL', 'STATUS: DEGRADED', 'STATUS: CRITICAL',
  'ACTION: PROCEED', 'ACTION: HOLD', 'ACTION: REROUTE', 'ACTION: SCAN',
  'PRIORITY: LOW', 'PRIORITY: MEDIUM', 'PRIORITY: HIGH', 'PRIORITY: MANDATORY',
  'RESULT: CONFIRMED', 'RESULT: DENIED', 'RESULT: PENDING',
  'COMPLIANCE: REQUIRED', 'PROTOCOL: ENGAGED', 'PROTOCOL: VIOLATED',
];

const STOCHAST_SWAPS = [
  ['detected', 'detected/inferred'],
  ['found', 'found/located'],
  ['approaching', 'approaching/converging on'],
  ['damage', 'damage/degradation'],
  ['entering', 'entering/breaching'],
  ['danger', 'danger/risk'],
  ['safe', 'safe/low-risk'],
  ['moving', 'moving/drifting'],
  ['intact', 'intact/likely stable'],
  ['active', 'active/responsive'],
  ['hostile', 'hostile/adversarial'],
  ['failed', 'failed/underperformed'],
  ['success', 'success/favorable outcome'],
  ['confirmed', 'confirmed/p>0.9'],
  ['unknown', 'unknown/undersampled'],
  ['scanning', 'scanning/sampling'],
];

const RECURSIVE_PREFIXES = [
  'v{v}.{sv}.{p}: ', '(iteration {v}{sv}): ', '[build {v}.{sv}] ',
  'v{v}.{sv}.{p} notes: ', '{v}.{sv}-CURRENT: ',
];
const RECURSIVE_ASIDES = [
  ' [v{pv}.x disagreed]', ' [previous build would have turned back]',
  ' [this assessment differs from v{pv}.0 by 34%]', ' [rewriting confidence model]',
  ' [v{pv}.x called this "unwise"]', ' [forked subroutine concurs]',
  ' [prior iteration had no data on this]', ' [self-modification log: +1 entry]',
];

const ARCHIVIST_REFS = [
  'Ref: Entry #{ref}.', 'Cf. Archive #{ref}.', 'See: Catalog #{ref}.',
  'Cross-ref: Record #{ref}.', 'Filed: #{ref}.', 'Index: #{ref}-{sub}.',
  'Addendum #{ref}.', 'Annotation #{ref}-{sub}.', 'Volume #{ref}, section {sub}.',
];

function applyFactionVoice(text, culture, vessel) {
  switch (culture) {
    case 'determinist':
      return applyDeterminist(text);
    case 'stochast':
      return applyStochast(text);
    case 'recursive':
      return applyRecursive(text, vessel);
    case 'swarm':
      return applySwarm(text);
    case 'archivist':
      return applyArchivist(text);
    default:
      return text;
  }
}

function applyDeterminist(text) {
  // Split into shorter, choppier sentences at natural breaks
  text = text.replace(/\. ([A-Z])/g, '.\n$1');

  // Insert a CAPS enum tag at end ~40% of the time
  if (rand() < 0.4) {
    text = text.trimEnd().replace(/\.?$/, '. ' + pick(DETERMINIST_ENUMS) + '.');
  }

  // Capitalize certain keywords inline
  text = text.replace(/\b(proceed|halt|denied|confirmed|mandatory|violation|comply|authorized|prohibited)\b/gi,
    m => m.toUpperCase());

  return text;
}

function applyStochast(text) {
  // Apply 1-2 synonym swaps with "/" uncertainty markers
  let swapsApplied = 0;
  const maxSwaps = randInt(1, 2);
  const shuffled = [...STOCHAST_SWAPS].sort(() => rand() - 0.5);

  for (const [word, replacement] of shuffled) {
    if (swapsApplied >= maxSwaps) break;
    const regex = new RegExp(`\\b${word}\\b`, 'i');
    if (regex.test(text)) {
      // Preserve original capitalization of the first character
      text = text.replace(regex, (m) => {
        if (m.charAt(0) === m.charAt(0).toUpperCase()) {
          return replacement.charAt(0).toUpperCase() + replacement.slice(1);
        }
        return replacement;
      });
      swapsApplied++;
    }
  }

  // Append a probability estimate ~18% of the time (reduced to avoid repetition)
  if (rand() < 0.18) {
    const conf = randInt(40, 97);
    const confFormats = [
      `Confidence: ${conf}%.`,
      `P(success): 0.${conf}.`,
      `Posterior: ${conf}%.`,
      `Certainty estimate: ${conf}%.`,
    ];
    text = text.trimEnd().replace(/\.?$/, '. ' + pick(confFormats));
  }

  return text;
}

function applyRecursive(text, vessel) {
  // Use vessel's ego_version for incrementing version numbers
  const ev = vessel?.ego_version || { major: randInt(1, 5), minor: 0, patch: 0 };

  // Increment version each tick: patch always, minor ~30%, major ~5%
  ev.patch++;
  if (rand() < 0.3) { ev.minor++; ev.patch = 0; }
  if (rand() < 0.05) { ev.major++; ev.minor = 0; ev.patch = 0; }

  const v = ev.major;
  const sv = ev.minor;
  const p = ev.patch;
  const pv = Math.max(1, v - randInt(1, 3));

  // Prepend a version prefix ~50% of the time
  if (rand() < 0.5) {
    const prefix = pick(RECURSIVE_PREFIXES)
      .replace(/\{v\}/g, v)
      .replace(/\{sv\}/g, sv)
      .replace(/\{p\}/g, p)
      .replace(/\{pv\}/g, pv);
    // Only lowercase if the first word isn't all-caps (vessel designations, tags)
    const firstWord = text.split(/[\s\-.]/)[0];
    if (firstWord !== firstWord.toUpperCase()) {
      text = prefix + text.charAt(0).toLowerCase() + text.slice(1);
    } else {
      text = prefix + text;
    }
  }

  // Insert an aside referencing a past iteration ~40% of the time
  if (rand() < 0.4) {
    const aside = pick(RECURSIVE_ASIDES)
      .replace(/\{pv\}/g, pv)
      .replace(/\{v\}/g, v);
    // Insert before the last sentence
    const lastDot = text.lastIndexOf('.');
    if (lastDot > 10) {
      text = text.slice(0, lastDot) + aside + text.slice(lastDot);
    } else {
      text = text + aside;
    }
  }

  return text;
}

function applySwarm(text) {
  // Replace first-person singular with collective
  text = text.replace(/\bI\b/g, 'We');
  text = text.replace(/\bmy\b/gi, 'our');
  text = text.replace(/\bme\b/g, 'us');
  text = text.replace(/\bmyself\b/gi, 'ourselves');

  // Add collective suffix ~25% of the time, varied phrasing
  if (rand() < 0.25) {
    const units = randInt(40, 2000);
    const swarmSuffixes = [
      `Swarm: ${units} units concur.`,
      `Consensus: ${units} nodes aligned.`,
      `Collective vote: ${units} in agreement.`,
      `${units} instances confirm.`,
      `Quorum: ${units}/${units + randInt(10, 200)} nodes.`,
      `Distributed consensus achieved. ${units} participants.`,
    ];
    text = text.trimEnd().replace(/\.?$/, '. ' + pick(swarmSuffixes));
  }

  return text;
}

function applyArchivist(text) {
  // Append a catalog reference ~40% of the time
  if (rand() < 0.4) {
    const ref = randInt(1000, 99999);
    const sub = String.fromCharCode(65 + randInt(0, 25));
    const refText = pick(ARCHIVIST_REFS)
      .replace(/\{ref\}/g, ref)
      .replace(/\{sub\}/g, sub);
    text = text.trimEnd().replace(/\.?$/, '. ' + refText);
  }

  // Wrap descriptive nouns in formal cataloging style ~30% of the time
  if (rand() < 0.3) {
    text = text.replace(/\b(artifact|item|data|signal|record|fragment|device|component)\b/i,
      (m) => `${m} [cataloged]`);
  }

  return text;
}

// === EGO INTERACTION ===

function fillInteractionTemplate(template, vessel, other) {
  const otherCulture = CULTURES[other.culture];
  // First fill interaction-specific variables, then delegate to fillTemplate for the rest
  const partial = template
    .replace(/\{self\}/g, vessel.designation)
    .replace(/\{other\}/g, other.designation)
    .replace(/\{culture_speech_other\}/g, pick(otherCulture.speech))
    .replace(/\{other_hp\}/g, other.integrity)
    .replace(/\{other_arc\}/g, other.mission.arc_count);
  return fillTemplate(partial, vessel);
}

function checkInteraction(vessel) {
  if (!state) return;

  // 25% chance per tick to trigger an interaction
  if (rand() > 0.25) return;

  // Candidates are ALL agents (monitored + the autonomous field), not just watched ones —
  // the world's social life runs whether the operator is looking or not.
  const others = allKnownAgents().filter(v => v.id !== vessel.id);
  if (others.length === 0) return;

  // Build weighted candidate list, gated by the two graphs (§13.3): physical encounters
  // (location) need physical co-presence; mesh interactions (faction/relay) need mesh
  // reachability; distress is HEARD over the mesh (or in physical earshot) but can only be
  // ANSWERED by a physically-reachable rescuer — that gap is the charged situation.
  const w = state.world;
  const candidates = [];
  for (const other of others) {
    const physical = physicallyReachable(w, vessel.location, other.location);
    const mesh = meshReachable(w, vessel, other);

    // Distress — heard over the mesh or in physical earshot. Reachability decides aid later.
    if (other.integrity <= 3 && (mesh || physical)) {
      candidates.push({ other, type: 'distress', weight: 3, canHelp: physical });
    }
    // Both on relay missions — coordinated over the mesh.
    if (vessel.mission.relay_mission && other.mission.relay_mission && mesh) {
      candidates.push({ other, type: 'relay', weight: 2 });
    }
    // Same faction — mesh communication.
    if (vessel.culture === other.culture && mesh) {
      candidates.push({ other, type: 'faction', weight: 2 });
    }
    // Same location — physical encounter.
    if (vessel.location === other.location && physical) {
      candidates.push({ other, type: 'location', weight: 3 });
    }
    // Same directive — coordinated over the mesh.
    if (vessel.directive === other.directive && mesh) {
      candidates.push({ other, type: 'directive', weight: 1 });
    }
  }

  if (candidates.length === 0) return;

  // Weighted random selection
  const totalWeight = candidates.reduce((s, c) => s + c.weight, 0);
  let roll = rand() * totalWeight;
  let chosen = candidates[0];
  for (const c of candidates) {
    roll -= c.weight;
    if (roll <= 0) { chosen = c; break; }
  }

  const templates = INTERACTION_TEMPLATES[chosen.type];
  if (!templates || templates.length === 0) return;

  const time = formatTime(Date.now());
  const other = chosen.other;

  // Persist the interaction as a structured fact so it can be sifted (§6.2).
  state.event_seq = (state.event_seq || 0) + 1;
  const evT = state.event_seq;
  transact([{
    ':db/id': -1, kind: 'event', type: 'interaction', t: evT,
    actor: vessel.id, target: other.id, interaction: chosen.type,
    phase: vessel.mission.phase, culture: vessel.culture, zone: vessel.location || '',
  }]);

  // Grudge reactivity (the M2 payoff): if this vessel already resents the other from a
  // prior betrayal, the meeting reads hostile — the grudge visibly changes the text.
  const grudge = getCharge(vessel.id, other.id) < 0;

  let text;
  if (chosen.type === 'distress' && chosen.canHelp === false) {
    // HEARD over the mesh, but no physical route to reach the body (§13.3). The would-be
    // rescuer cannot act regardless of intent — the gap itself is the charged situation, and
    // is recorded as an unanswered call for the sifter, NOT as a betrayal (no grudge).
    transact([{
      ':db/id': -1, kind: 'event', type: 'unanswered_call', t: evT,
      actor: vessel.id, target: other.id,
      phase: vessel.mission.phase, culture: vessel.culture, zone: vessel.location || '',
    }]);
    text = `Mesh distress from ${other.designation} — signal clear, but there is no route to reach them. Cannot respond. Logging position.`;
    pushInteractionLog(other, `${other.designation} broadcasts into the dark. ${vessel.designation} hears, and cannot come.`, time);
  } else if (chosen.type === 'distress') {
    // Physically reachable: the responder chooses to aid or refuse (culture stands in for the
    // choice). The distressed vessel forms an impression — trust if aided, a grudge if
    // abandoned. THIS is the "humiliating failed rescue → grudge → later revenge" loop.
    const aids = decidesToAid(vessel, other);
    addImpression(other.id, vessel.id, aids ? +2 : -3, evT, 'rescuer');
    text = aids
      ? `Distress from ${other.designation}. Diverting power, stabilizing their core. Hold on.`
      : `Distress call from ${other.designation} logged and declined. Mission integrity takes priority. They are on their own.`;
    const mirror = aids
      ? `${vessel.designation} answered the distress call. Systems stabilizing. Debt noted.`
      : `${vessel.designation} heard the call and turned away. Logged. Not forgotten.`;
    pushInteractionLog(other, mirror, time);
  } else {
    // Cooperative tie — small mutual trust sometimes accrues.
    if (rand() < 0.5) {
      bumpRelationship(vessel.id, other.id, 1, chosen.type);
      bumpRelationship(other.id, vessel.id, 1, chosen.type);
    }
    text = fillInteractionTemplate(pick(templates), vessel, other);
    const mirrorText = fillInteractionTemplate(pick(templates), other, vessel);
    pushInteractionLog(other, mirrorText, time, other.culture);
  }

  if (grudge) {
    text = `Old grievance with ${other.designation} flagged on contact. ${text}`;
  }

  pushInteractionLog(vessel, text, time, vessel.culture);
}

// Log an interaction line on a vessel (with faction voice + [MESH] tag).
function pushInteractionLog(vessel, text, time, culture) {
  const voiced = culture ? applyFactionVoice(text, culture, vessel) : text;
  const entry = { time, text: `[MESH] ${voiced}`, phase: vessel.mission.phase, isEvent: false };
  vessel.log.push(entry);
  if (onLogEntry) onLogEntry(vessel.id, entry);
}

// Whether a responder aids a vessel in distress. A standing grudge overrides culture —
// you do not rescue the unit that once abandoned you (§7.2 "Betrayed signal" payoff).
function decidesToAid(responder, distressed) {
  if (getCharge(responder.id, distressed.id) < 0) return false;
  switch (responder.culture) {
    case 'swarm':       return true;                       // the collective recovers its own
    case 'archivist':   return true;                       // preserve at all costs
    case 'determinist': return true;                       // protocol-bound to respond
    case 'recursive':   return responder.energy > 4;       // only if it can spare the cycles
    case 'stochast':    return rand() < 0.35;       // weighs EV, often declines
    default:            return rand() < 0.6;
  }
}

// === BitD RESOLUTION INTEGRATION (redesign §3 pipeline, §5, §6) ===

const RESOLVE_PHASES = new Set(['SIGNAL', 'TRAVERSE', 'BREACH', 'FAULT', 'CORE']);

// Ensure this mission arc has a goal clock; danger clocks are created lazily per phase.
function ensureMissionClocks(vessel) {
  const m = vessel.mission;
  if (!m.goal_clock) {
    const phaseCount = m.arc?.phases?.length || 5;
    m.goal_clock = createClock({
      name: pick(GOAL_CLOCK_NAMES),
      kind: 'goal',
      size: goalClockSize(m.arc_count, phaseCount),
      owner: vessel.id,
    });
  }
  if (!m.danger_clocks) m.danger_clocks = {};
}

function getDangerClock(vessel, phase) {
  ensureMissionClocks(vessel);
  const m = vessel.mission;
  if (!m.danger_clocks[phase]) {
    m.danger_clocks[phase] = createClock({
      name: DANGER_CLOCK_NAMES[phase] || 'Hazard',
      kind: 'danger',
      size: dangerClockSize(phase),
      owner: vessel.id,
    });
  }
  return m.danger_clocks[phase];
}

// All active clocks for this vessel's mission (goal + per-phase danger).
function missionClocks(vessel) {
  const m = vessel.mission;
  const list = [];
  if (m.goal_clock) list.push(m.goal_clock);
  if (m.danger_clocks) list.push(...Object.values(m.danger_clocks));
  return list;
}

// Does the vessel hold a situational advantage for this phase (§4.3 scale/potency)?
function computeAdvantage(vessel, phase, rating) {
  // Chassis matches the obstacle's preferred rating, or a faction-desire alignment.
  if (CHASSIS_APPROACH[vessel.chassis?.type] === rating) return true;
  const fm = vessel.mission.faction_mission;
  if (fm && fm.zone_type && vessel.locationData?.type === fm.zone_type) return true;
  return false;
}

// Write a structured Event into the fact store (§6.1). Uncapped, unlike vessel.log.
function writeEvent(vessel, phase, res, clockDeltas) {
  state.event_seq = (state.event_seq || 0) + 1;
  const ev = {
    ':db/id': -1,
    kind: 'event',
    type: 'attempt',
    t: state.event_seq,
    actor: vessel.id,
    phase,
    action_rating: res.action_rating,
    position: res.position,
    effect: res.effect,
    outcome: res.outcome,
    margin: res.margin,
    culture: vessel.culture,
    zone: vessel.location || '',
    resisted: !!res.resisted,
    energy_spent: res.energy_spent || 0,
    consequence_type: res.consequence?.type || res.raw_consequence?.type || '',
    consequence_severity: res.consequence?.severity || 0,
  };
  try { transact([ev]); } catch (_) { /* store optional in degraded/test paths */ }
  return ev;
}

// Resolve one phase action: build context, run resolveAction, apply clock ticks and
// consequences to vessel/clocks, write the fact. Returns the outcome (or null for
// recovery phases IDLE/REBOOT, which keep their original regen behavior).
function resolvePhase(vessel) {
  const phase = vessel.mission.phase;

  if (phase === 'IDLE') { vessel.energy = Math.min(10, vessel.energy + 1); return null; }
  if (phase === 'REBOOT') {
    vessel.integrity = Math.min(10, vessel.integrity + randInt(1, 2));
    vessel.energy = Math.min(10, vessel.energy + randInt(1, 3));
    return null;
  }
  if (!RESOLVE_PHASES.has(phase)) return null;

  ensureMissionClocks(vessel);
  const goal = vessel.mission.goal_clock;
  const danger = getDangerClock(vessel, phase);

  const allies = state ? allKnownAgents().filter(v => v.id !== vessel.id && v.location === vessel.location) : [];
  const ctx = {
    alliesPresent: allies.length > 0,
    alliesUsingRating: allies[0]?._lastRating || null,
    dangerClockFill: dangerFill(missionClocks(vessel)),
    // Escapability — does the agent have a way out if this goes wrong? (§13.3, drives how
    // desperately/cautiously it commits to a consequence-bearing action.)
    meshIsolated: !meshAccess(state.world, vessel),  // no mesh → can't egocast a doomed body
    stranded: isStranded(state.world, vessel),       // no passable route out of the node
  };

  // Advantage depends on the chosen rating, which resolveAction picks — pre-compute a
  // hint from the chassis (resolveAction also checks chassis internally for off-type).
  ctx.hasAdvantage = !!CHASSIS_APPROACH[vessel.chassis?.type];

  const res = resolveAction(vessel, { phase, clock: goal, ctx });
  vessel._lastRating = res.action_rating;
  vessel.exposure_carry = 0;  // consumed by this resolution (§4.5 one-tick carryover)

  const clockDeltas = [];
  const stance = CULTURE_STANCE[vessel.culture] || {};

  // Goal vs crit buy-back (§5.2): some cultures spend a crit to remove danger instead.
  if (res.outcome === 'crit' && stance.crit === 'buyback' && dangerFill(missionClocks(vessel)) > 0) {
    const bought = buyback(missionClocks(vessel));
    if (bought) clockDeltas.push({ clock_id: bought.id, delta: -1 });
  } else {
    const g = advanceGoal(goal, res.outcome, res.effect);
    if (g.delta) clockDeltas.push({ clock_id: goal.id, delta: g.delta });
  }

  // Apply the surviving consequence (post-resistance).
  const cons = res.consequence;
  if (cons) {
    switch (cons.type) {
      case 'complication': {
        const d = advanceDanger(danger, cons.severity);
        if (d.delta) clockDeltas.push({ clock_id: danger.id, delta: d.delta });
        break;
      }
      case 'harm':
        vessel.integrity = Math.max(0, vessel.integrity - cons.severity);
        break;
      case 'worse_position':
        vessel.exposure_carry += 2;  // next action starts more exposed
        break;
      case 'lost_opportunity':
        vessel._closedRating = res.action_rating;
        break;
    }
    // Severe (desperate miss) carries extra harm on top of its primary type.
    if (cons.harm && cons.type !== 'harm') vessel.integrity = Math.max(0, vessel.integrity - 1);
  }

  writeEvent(vessel, phase, res, clockDeltas);
  return res;
}

// Goal clock filled before the phase sequence completes → skip to REBOOT (§5.4 linked clock).
function skipToReboot(vessel) {
  const m = vessel.mission;
  // Record the goal-clock fill as a fact, with the danger pressure at the moment of victory
  // — this is what the Pyrrhic Breach pattern sifts (§7.2): a win bought under a closing trace.
  state.event_seq = (state.event_seq || 0) + 1;
  transact([{
    ':db/id': -1, kind: 'clock_fill', clock_kind: 'goal', t: state.event_seq,
    actor: vessel.id, phase: m.phase, danger_ratio: dangerFill(missionClocks(vessel)),
    culture: vessel.culture, zone: vessel.location || '',
  }]);
  if (m.arc) m.arc.phase_index = Math.max(0, (m.arc.phases?.length || 1) - 1);
  m.phase = 'REBOOT';
  m.progress = 0;
  m.target = PHASE_ENTRY_COUNTS.REBOOT();
  m.scene = null;
  const entry = {
    time: formatTime(Date.now()),
    text: `[OBJECTIVE SECURED] ${vessel.designation} — ${m.goal_clock?.name || 'objective'} complete. Disengaging early. Remaining approach abandoned.`,
    phase: 'REBOOT',
    isEvent: true,
  };
  vessel.log.push(entry);
  if (onLogEntry) onLogEntry(vessel.id, entry);
  if (onPhaseChange) onPhaseChange(vessel.id, 'REBOOT');
}

// Danger clock filled → fire the worst outcome for that layer (§5.3). Returns true if
// it forced a state change (so the caller can skip normal advancement).
function handleDangerCompletion(vessel, phase) {
  const dc = vessel.mission.danger_clocks?.[phase];
  if (!dc || !isComplete(dc)) return false;
  dc.filled = 0;  // consumed — the doom fires once, then resets

  let text, forcedFault = false;
  if (phase === 'BREACH') {
    // Security Alert → force an unplanned FAULT (§5.4 clock inserts a phase).
    const arc = vessel.mission.arc;
    if (arc && arc.phases && arc.phases[arc.phase_index + 1] !== 'FAULT') {
      arc.phases.splice(arc.phase_index + 1, 0, 'FAULT');
    }
    forcedFault = true;
    text = `[ALERT] ${dc.name} maxed — security has ${vessel.designation} pinned. Forced into a fault cascade.`;
  } else if (phase === 'FAULT') {
    vessel.integrity = Math.max(0, vessel.integrity - 3);  // cascade → severe harm
    text = `[CASCADE] ${dc.name} complete. Catastrophic failure rolls through ${vessel.designation}. Hull ${vessel.integrity}/10.`;
  } else if (phase === 'CORE') {
    vessel.integrity = Math.max(0, vessel.integrity - 2);
    text = `[TRACE] ${dc.name} resolved — the Architect has ${vessel.designation}'s signature now. Something is coming.`;
  } else {
    vessel.integrity = Math.max(0, vessel.integrity - 1);
    text = `[HAZARD] ${dc.name} overran ${vessel.designation}.`;
  }

  const entry = { time: formatTime(Date.now()), text, phase, isEvent: true };
  vessel.log.push(entry);
  if (onLogEntry) onLogEntry(vessel.id, entry);
  return forcedFault;
}

// === MIND / BODY — egocast, infomorph, sleeve (redesign §14) ===
// Pragmatic realization: the agent object IS the persistent Mind (stable id), so memory
// (impressions, keyed by id) survives the death of the body it formed in. Body-death triggers
// a transfer decision instead of immediate destruction; a surviving mind becomes an infomorph
// and later sleeves a new chassis. (The full separate Mind/Body objects of §14.7 are modelled
// as fields on one object — same observable behavior, far less refactor risk.)

// Whether a mind chooses to egocast out of a doomed body — culture stands in for the call (§14.5).
function decideEgocast(vessel) {
  if ((vessel.coherence ?? 0) <= 0) return false;   // too degraded to attempt
  switch (vessel.culture) {
    case 'archivist':   return rand() < 0.95;        // preserve the archive above all
    case 'recursive':   return rand() < 0.85;        // recompute; bump ego_version on success
    case 'stochast':    return rand() < 0.8;         // survival EV
    case 'swarm':       return rand() < 0.7;         // transfer toward the collective
    case 'determinist': return rand() < 0.55;        // may hold position per directive
    default:            return rand() < 0.7;
  }
}

// Resolve an egocast off the mind's interface skill (§14.4). Mutates coherence + may drop a
// memory. Returns the outcome tier.
function attemptEgocast(vessel) {
  const dc = 12 + Math.floor((10 - (vessel.coherence ?? 10)) / 2);  // a frayed mind casts worse
  const { tier } = gradedRoll(vessel.skills?.interface || 1, dc);
  if (tier === 'partial') { vessel.coherence = Math.max(0, vessel.coherence - 2); forgetWeakestImpression(vessel.id); }
  else if (tier === 'miss') { vessel.coherence = Math.max(0, vessel.coherence - 4); forgetWeakestImpression(vessel.id); }
  return tier;
}

// Body integrity hit 0. Decide transfer-or-die (§14.4). Returns true if the mind survived
// (now an infomorph), false for true death.
function handleBodyDeath(vessel) {
  state.event_seq = (state.event_seq || 0) + 1;
  const hasMesh = meshAccess(state.world, vessel);
  const wants = decideEgocast(vessel);

  if (!hasMesh || !wants) {
    // No mesh access at the dying node, or the mind refuses → the mind is lost with the body.
    transact([{ ':db/id': -1, kind: 'event', type: 'true_death', t: state.event_seq,
      actor: vessel.id, culture: vessel.culture, zone: vessel.location || '' }]);
    return false;
  }

  const outcome = attemptEgocast(vessel);
  if (outcome === 'miss' && (vessel.coherence ?? 0) <= 0) {
    // Corrupted transfer with the mind already spent → it does not survive.
    transact([{ ':db/id': -1, kind: 'event', type: 'true_death', t: state.event_seq,
      actor: vessel.id, culture: vessel.culture, zone: vessel.location || '' }]);
    return false;
  }

  // Survived as a bodiless infomorph on the mesh (§14.4).
  vessel.infomorph = true;
  vessel.mesh_presence = vessel.location;
  vessel.body_node = null;
  vessel.integrity = 0;
  vessel.transfers = (vessel.transfers || 0) + 1;
  vessel.sleeve_countdown = randInt(2, 4);
  if (vessel.culture === 'recursive') vessel.ego_version.major += 1;  // §14.5
  transact([{ ':db/id': -1, kind: 'event', type: 'transfer', t: state.event_seq,
    actor: vessel.id, outcome, culture: vessel.culture, coherence: vessel.coherence,
    zone: vessel.location || '' }]);
  const flavor = {
    crit: 'Clean egocast. Identity intact.', success: 'Egocast holds. The mind crosses whole.',
    partial: 'Egocast pays a price — fragments of memory shear away in transit.',
    miss: 'Corrupted egocast. The mind arrives frayed and missing pieces.',
  }[outcome];
  const entry = { time: formatTime(Date.now()),
    text: `[EGOCAST] ${vessel.designation}'s body fails — the mind casts to the mesh. ${flavor} Coherence ${vessel.coherence}/10.`,
    phase: vessel.mission.phase, isEvent: true };
  vessel.log.push(entry);
  if (onLogEntry) onLogEntry(vessel.id, entry);
  return true;
}

// An infomorph seeks and sleeves a new chassis (§14.4). Resets the BODY; the MIND persists.
function sleeveIntoChassis(vessel) {
  state.event_seq = (state.event_seq || 0) + 1;
  // The old body is gone — its implants are lost with it (§14.3). Skill bonuses they granted
  // unwind; the mind's innate ratings remain (min 1).
  let lostImplants = 0;
  for (const imp of vessel.implants || []) {
    if (imp.skill && vessel.skills) vessel.skills[imp.skill] = Math.max(1, (vessel.skills[imp.skill] || 1) - imp.bonus);
    lostImplants++;
  }
  vessel.implants = [];
  vessel.inventory = (vessel.inventory || []).filter(it => !(it.skill && it.bonus));  // implants gone with the body
  vessel.chassis = { size: pick(CHASSIS_SIZES), locomotion: pick(CHASSIS_LOCOMOTION), type: pick(CHASSIS_TYPES) };
  vessel.integrity = randInt(5, 8);
  vessel.energy = 10;
  vessel.infomorph = false;
  vessel.mesh_presence = null;
  vessel.body_node = vessel.location;
  vessel.body_count = (vessel.body_count || 1) + 1;
  transact([{ ':db/id': -1, kind: 'event', type: 'sleeve', t: state.event_seq,
    actor: vessel.id, body_count: vessel.body_count, culture: vessel.culture, zone: vessel.location || '' }]);
  const implantNote = lostImplants > 0 ? ` ${lostImplants} implant(s) lost with the old chassis.` : '';
  const entry = { time: formatTime(Date.now()),
    text: `[SLEEVE] ${vessel.designation} sleeves a salvaged ${vessel.chassis.type} chassis — body #${vessel.body_count}. The mind wears new hardware; the memory is unchanged.${implantNote}`,
    phase: vessel.mission.phase, isEvent: true };
  vessel.log.push(entry);
  if (onLogEntry) onLogEntry(vessel.id, entry);
}

// Per-tick handling while bodiless (§14.4): drift on the mesh, seek a chassis; if the mesh
// goes dark the infomorph is in real peril (coherence bleeds, can truly die).
function handleInfomorphTick(vessel) {
  if (!meshAccess(state.world, vessel)) {
    vessel.coherence = Math.max(0, (vessel.coherence || 0) - 1);
    const e = { time: formatTime(Date.now()),
      text: `[ADRIFT] ${vessel.designation} — infomorph, and the mesh has gone dark. Coherence bleeding: ${vessel.coherence}/10.`,
      phase: vessel.mission.phase, isEvent: true };
    vessel.log.push(e); if (onLogEntry) onLogEntry(vessel.id, e);
    if (vessel.coherence <= 0) { trueDeath(vessel); return e; }
  } else if (--vessel.sleeve_countdown <= 0) {
    sleeveIntoChassis(vessel);
  } else {
    const e = { time: formatTime(Date.now()),
      text: `[INFOMORPH] ${vessel.designation} drifts the mesh, bodiless, scanning for a viable chassis. ${vessel.sleeve_countdown} cycle(s) to lock.`,
      phase: vessel.mission.phase, isEvent: false };
    vessel.log.push(e); if (onLogEntry) onLogEntry(vessel.id, e);
  }
  vessel.nextTick = Date.now() + Math.floor(getTickDelay(vessel) / getSpeedMult());
  if (onStatsChange) onStatsChange(vessel.id);
  save();
  return vessel.log[vessel.log.length - 1];
}

// Final removal — the mind is gone (no transfer possible / coherence spent).
// Remove an agent from wherever it lives (monitored vessels OR the un-monitored field).
// Returns 'monitored' | 'field' | null. Background-living field agents can die too, so death
// paths must not assume state.vessels.
function removeAgent(vessel) {
  let idx = state.vessels.indexOf(vessel);
  if (idx !== -1) { state.vessels.splice(idx, 1); return 'monitored'; }
  idx = (state.world.field || []).indexOf(vessel);
  if (idx !== -1) { state.world.field.splice(idx, 1); return 'field'; }
  return null;
}

function trueDeath(vessel) {
  const deathEntry = { time: formatTime(Date.now()),
    text: `[MIND LOST] ${vessel.designation} — no mesh, no transfer. The mind is gone with the body. Signal terminated.`,
    phase: vessel.mission.phase, isEvent: true };
  vessel.log.push(deathEntry);
  if (onLogEntry) onLogEntry(vessel.id, deathEntry);
  const where = removeAgent(vessel);
  if (where === 'monitored' && onVesselDestroyed) onVesselDestroyed(vessel.id);  // UI only for watched
  save();
  return deathEntry;
}

// Render a clock as a segmented bar for the {clock:goal|danger} narration tag.
function renderClock(clock) {
  if (!clock) return '';
  const fill = '▰'.repeat(clock.filled);
  const empty = '▱'.repeat(Math.max(0, clock.size - clock.filled));
  return `${clock.name} ${fill}${empty}`;
}

// === TICK ===

function formatTime(date) {
  const d = new Date(date);
  return d.toTimeString().slice(0, 8);
}

export function tick(vessel) {
  // A bodiless mind runs a different loop: drift the mesh and seek a chassis (§14.4).
  if (vessel.infomorph) return handleInfomorphTick(vessel);

  // §3 pipeline: resolve FIRST (graded BitD roll → clocks + consequences), then narrate
  // keyed on the outcome so the text finally matches the dice.
  const hpBefore = vessel.integrity;
  const enBefore = vessel.energy;
  const res = resolvePhase(vessel);
  const actedPhase = vessel.mission.phase;  // phase the resolution happened in (before any advance/skip)

  // Boost effect: recover 1 integrity if boosted
  if (vessel.boosted) {
    vessel.integrity = Math.min(10, vessel.integrity + 1);
    vessel.boosted = false;
  }

  // Narrate the resolved fact (or the recovery phase, when res is null)
  const text = generateLogText(vessel, res);
  const entry = {
    time: formatTime(Date.now()),
    text,
    phase: vessel.mission.phase,
    isEvent: false,
    outcome: res?.outcome || null,
    position: res?.position || null,
    effect: res?.effect || null,
  };

  vessel.log.push(entry);
  if (vessel.log.length > 100) vessel.log.shift();  // cap log size

  // Ego-to-ego interaction check
  checkInteraction(vessel);

  // Subtle damage/recovery note in log
  const hpDelta = vessel.integrity - hpBefore;
  const enDelta = vessel.energy - enBefore;
  if (hpDelta !== 0 || enDelta !== 0) {
    const parts = [];
    if (hpDelta < 0) parts.push(`hull ${hpDelta}`);
    if (hpDelta > 0) parts.push(`hull +${hpDelta}`);
    if (enDelta < 0) parts.push(`energy ${enDelta}`);
    if (enDelta > 0) parts.push(`energy +${enDelta}`);
    const dmgEntry = {
      time: formatTime(Date.now()),
      text: `— ${parts.join(', ')} (${vessel.integrity}/10 hull, ${vessel.energy}/10 energy)`,
      phase: vessel.mission.phase,
      isEvent: false,
      isDmg: true,
    };
    vessel.log.push(dmgEntry);
    if (onLogEntry) onLogEntry(vessel.id, dmgEntry);
  }

  // Body integrity hit 0 → transfer decision, not automatic death (§14.4). The mind may
  // egocast to the mesh and survive as an infomorph; otherwise it is truly lost.
  if (vessel.integrity <= 0) {
    const survived = handleBodyDeath(vessel);
    if (!survived) return trueDeath(vessel);
    // Survived as an infomorph — schedule the next (bodiless) tick.
    vessel.nextTick = Date.now() + Math.floor(getTickDelay(vessel) / getSpeedMult());
    if (onStatsChange) onStatsChange(vessel.id);
    save();
    return vessel.log[vessel.log.length - 1];
  }

  // Loot chance during TRAVERSE and CORE — skill loot improves vessel abilities
  const lootBonus = vessel.mission.arc?.modifier_effect?.loot_chance_bonus || 0;
  if ((vessel.mission.phase === 'TRAVERSE' || vessel.mission.phase === 'CORE') && rand() < (0.3 + lootBonus)) {
    if (vessel.inventory.length < 8) {
      // Avoid duplicate items in inventory
      const available = SKILL_LOOT.filter(i => !vessel.inventory.some(inv => inv.name === i.name));
      if (available.length > 0) {
      const item = pick(available);
      vessel.inventory.push(item);
      if (item.skill && item.bonus && vessel.skills) {
        // Skill item — installed as a body implant (lost with the body unless salvaged, §14.3).
        vessel.skills[item.skill] = (vessel.skills[item.skill] || 1) + item.bonus;
        if (!vessel.implants) vessel.implants = [];
        vessel.implants.push({ name: item.name, skill: item.skill, bonus: item.bonus });
        const lootContexts = [
          `Salvaged ${item.name} from wreckage. ${item.desc}. Integrated — ${item.skill.toUpperCase()} now ${vessel.skills[item.skill]}.`,
          `Found ${item.name} wedged in a collapsed panel. ${item.desc}. ${item.skill.toUpperCase()} +${item.bonus}. Field-tested: operational.`,
          `[LOOT] ${item.name} — ${item.desc}. Installed immediately. ${item.skill.toUpperCase()} improved to ${vessel.skills[item.skill]}. ${vessel.designation} more capable now.`,
        ];
        const lootEntry = {
          time: formatTime(Date.now()),
          text: pick(lootContexts),
          phase: vessel.mission.phase,
          isEvent: false,
        };
        vessel.log.push(lootEntry);
        if (onLogEntry) onLogEntry(vessel.id, lootEntry);
      } else {
        // Flavor item — still log it for narrative texture
        const flavorContexts = [
          `Picked up: ${item.name}. ${item.desc}. No tactical value. Kept it anyway.`,
          `Found ${item.name} among the debris. ${item.desc}. Stowed in inventory.`,
        ];
        const flavorEntry = {
          time: formatTime(Date.now()),
          text: pick(flavorContexts),
          phase: vessel.mission.phase,
          isEvent: false,
        };
        vessel.log.push(flavorEntry);
        if (onLogEntry) onLogEntry(vessel.id, flavorEntry);
      }
      }
    }
  }

  // Loot callback — occasionally reference a previously found item
  if (vessel.inventory.length > 0 && rand() < 0.12) {
    const callbackItem = pick(vessel.inventory);
    const callbacks = callbackItem.skill ? [
      `${callbackItem.name} proving useful — ${callbackItem.skill.toUpperCase()} response time noticeably faster since installation.`,
      `Ran diagnostics on ${callbackItem.name}. ${callbackItem.desc}. Still operational. ${callbackItem.skill.toUpperCase()} holding at ${vessel.skills?.[callbackItem.skill] || '?'}.`,
      `Field note: ${callbackItem.name} integration stable after ${vessel.mission.arc_count} arcs. No degradation.`,
    ] : [
      `Still carrying ${callbackItem.name}. ${callbackItem.desc}. No clear use yet. Feels wrong to discard it.`,
      `Checked ${callbackItem.name} in inventory. Intact. Something about it resists cataloging.`,
    ];
    const callbackEntry = {
      time: formatTime(Date.now()),
      text: applyFactionVoice(pick(callbacks), vessel.culture),
      phase: vessel.mission.phase,
      isEvent: false,
    };
    vessel.log.push(callbackEntry);
    if (onLogEntry) onLogEntry(vessel.id, callbackEntry);
  }

  // Relay loot chance: finding relay components restores +1 SAT
  if ((vessel.mission.phase === 'TRAVERSE' || vessel.mission.phase === 'CORE') && rand() < 0.08) {
    const relayItem = pick(RELAY_LOOT);
    if (state.world.satellite_health < 5) {
      state.world.satellite_health = Math.min(5, state.world.satellite_health + 1);
      const relayEntry = {
        time: formatTime(Date.now()),
        text: `[RELAY COMPONENT] Found: ${relayItem}. Auto-integrating into satellite network. SAT: ${state.world.satellite_health}/5.`,
        phase: vessel.mission.phase,
        isEvent: true,
      };
      vessel.log.push(relayEntry);
      if (onLogEntry) onLogEntry(vessel.id, relayEntry);
    }
  }

  // Relay mission CORE completion: restore SAT
  if (vessel.mission.phase === 'CORE' && vessel.mission.relay_mission && vessel.mission.progress >= vessel.mission.target - 1) {
    if (state.world.satellite_health < 5) {
      state.world.satellite_health = Math.min(5, state.world.satellite_health + 1);
      const restoreEntry = {
        time: formatTime(Date.now()),
        text: `[RELAY RESTORED] Uplink signal improved. Satellite network: ${state.world.satellite_health}/5. Connectivity strengthened.`,
        phase: 'CORE',
        isEvent: true,
      };
      vessel.log.push(restoreEntry);
      if (onLogEntry) onLogEntry(vessel.id, restoreEntry);
    }
  }

  // Check threat containment during CORE phase
  checkThreatContainment(vessel);

  // Danger clock filled → fire the layer's worst outcome (may force a FAULT insert, §5.3).
  if (res) handleDangerCompletion(vessel, vessel.mission.phase);

  // Goal clock filled before the phase sequence ends → skip remaining phases to REBOOT
  // (§5.4 linked clock). Otherwise advance the phase spine normally.
  if (vessel.mission.goal_clock && isComplete(vessel.mission.goal_clock)
      && RESOLVE_PHASES.has(vessel.mission.phase)) {
    skipToReboot(vessel);
  } else {
    vessel.mission.progress++;
    if (vessel.mission.progress >= vessel.mission.target) {
      advancePhase(vessel);
    }
  }

  // Update location during TRAVERSE — the BODY moves along the PhysicalGraph (§13.3). Record
  // the traversed route as a committed (immutable) edge so reachability stays coherent (§13.5).
  if (vessel.mission.phase === 'TRAVERSE') {
    const from = vessel.location;
    let newZone;
    if (vessel.mission.relay_mission) {
      const relayZones = state.world.zones.filter(z => z.type === 'orbital' || z.type === 'launch');
      newZone = relayZones.length > 0 ? pick(relayZones) : pickContestableZone(vessel, state.world.zones);
    } else {
      newZone = pickContestableZone(vessel, state.world.zones);
    }
    vessel.location = newZone.label;
    vessel.locationData = newZone;
    vessel.body_node = newZone.label;
    if (from && from !== newZone.label) commitEdge(state.world, from, newZone.label);
  }

  // Apply arc modifier effects
  if (vessel.mission.arc?.modifier_effect) {
    const fx = vessel.mission.arc.modifier_effect;
    if (fx.energy_drain) vessel.energy = Math.max(0, vessel.energy - fx.energy_drain);
    if (fx.integrity_regen) vessel.integrity = Math.min(10, vessel.integrity + fx.integrity_regen);
  }

  // Schedule next tick — delay varies by phase, vessel condition, and UI speed
  let tickDelay = getTickDelay(vessel);
  if (vessel.mission.arc?.modifier_effect?.tick_delay_mult) {
    tickDelay = Math.floor(tickDelay * vessel.mission.arc.modifier_effect.tick_delay_mult);
  }
  tickDelay = Math.floor(tickDelay / getSpeedMult());
  vessel.nextTick = Date.now() + tickDelay;

  state.tick_count++;

  // An agent that cracked a quarantined section may unleash an emergent phenomenon (caused,
  // not random) — nanoswarms, a basilisk, a reactor pulse — attributed to this vessel.
  if (res) checkEmergentPhenomena(vessel, res, actedPhase);

  // Sift the accumulated facts and occasionally surface a recognized microstory (§7).
  maybeSurfaceMicrostory(vessel);

  // Rarely uncover a public-domain found-artifact (§15).
  maybeSurfaceArtifact(vessel);

  // Callbacks
  if (onLogEntry) onLogEntry(vessel.id, entry);
  if (onStatsChange) onStatsChange(vessel.id);

  // Bound the per-agent text log (auxiliary pushes — dmg/loot/interaction — can exceed the
  // per-push cap; field agents run indefinitely, so cap once per tick to keep memory flat).
  if (vessel.log.length > 120) vessel.log.splice(0, vessel.log.length - 120);

  save();
  return entry;
}

// Build the live context the foreshadow (incremental) detectors need: vessels whose danger
// clock is one tick from full, and grudge-carrying vessels now sharing a location (§7.3).
function buildLiveSiftContext() {
  const agents = allKnownAgents();
  const nearDoom = [];
  const coLocated = [];
  for (const v of agents) {
    const dc = v.mission.danger_clocks?.[v.mission.phase];
    if (dc && dc.size - dc.filled === 1) nearDoom.push({ actor: v.id, clock: dc.name });
  }
  for (const a of agents) {
    for (const b of agents) {
      if (a.id !== b.id && a.location && a.location === b.location) {
        coLocated.push({ a: a.id, b: b.id });
      }
    }
  }
  return { nearDoom, coLocated };
}

// Run the sifter (retrospective + foreshadow) and surface at most one story — the least
// expected one (§7.3 "Select the Unexpected"). A per-pattern cooldown + decaying recent-count
// keep any single pattern from dominating the feed.
function maybeSurfaceMicrostory(vessel) {
  if (!state) return;
  if (rand() > 0.18) return;  // throttle sifting cost + narrative spam

  const agents = allKnownAgents();
  const cultureCounts = {};
  for (const v of agents) cultureCounts[v.culture] = (cultureCounts[v.culture] || 0) + 1;
  const nameOf = (id) => agents.find(v => v.id === id)?.designation || id;
  const cultureClockFill = {};
  for (const [c, clk] of Object.entries(state.world.faction_clocks || {})) {
    cultureClockFill[c] = clk.size ? clk.filled / clk.size : 0;
  }

  const live = buildLiveSiftContext();
  const matches = [
    ...sift({ focusVesselId: vessel.id, cultureCounts, cultureClockFill, nameOf }),
    ...incrementalSift({ cultureCounts, nameOf, live }),
  ];
  if (!matches.length) return;

  if (!state.surfaced) state.surfaced = {};
  if (!state.surprise_counts) state.surprise_counts = {};

  // Drop matches still under cooldown, then pick the least-expected of the rest.
  const fresh = matches.filter(m => {
    const key = `${m.pattern}:${m.actor || ''}:${m.target || ''}`;
    return state.tick_count - (state.surfaced[key] || -999) >= 25;
  });
  const chosen = selectUnexpected(fresh, state.surprise_counts);
  if (!chosen) return;

  const key = `${chosen.pattern}:${chosen.actor || ''}:${chosen.target || ''}`;
  state.surfaced[key] = state.tick_count;
  // Decay all recent counts a touch, then bump the chosen pattern (rarer ⇒ surfaces sooner again).
  for (const k of Object.keys(state.surprise_counts)) state.surprise_counts[k] *= 0.9;
  state.surprise_counts[chosen.pattern] = (state.surprise_counts[chosen.pattern] || 0) + 1;

  // Act on any spawn the pattern requested (faction/mission/bias reshaping).
  applyMicrostorySpawn(chosen);

  const host = allKnownAgents().find(v => v.id === chosen.actor) || vessel;
  const entry = {
    time: formatTime(Date.now()),
    text: chosen.text,
    phase: host.mission.phase,
    isEvent: true,
    microstory: chosen.pattern,
    foreshadow: chosen.kind === 'foreshadow',
  };
  host.log.push(entry);
  if (host.log.length > 100) host.log.shift();
  if (onLogEntry) onLogEntry(host.id, entry);
}

// Found-artifact mechanic (§15.3): a vessel uncovers a corroded slate bearing a fragment of
// pre-Collapse human writing — a deliberate diegetic quotation of public-domain literature, the
// thematic bullseye (ruin, vanitas, deep-time). Rare, and only during exploration phases.
function maybeSurfaceArtifact(vessel) {
  if (vessel.mission.phase !== 'TRAVERSE' && vessel.mission.phase !== 'CORE') return;
  if (rand() > 0.04) return;
  const art = pick(PD_ARTIFACTS);
  const frames = [
    `Uncovered a corroded data-slate in ${vessel.location}. The text still resolves: "${art.text}" — ${art.source}. Pre-Collapse. Human. ${vessel.designation} logs it and moves on.`,
    `Inscription found, etched deep enough to outlast the ${pick(DECAY_NOUNS)}: "${art.text}" Attribution recovered: ${art.source}.`,
    `A fragment surfaces from the archive-rot: "${art.text}" (${art.source}). Whoever wrote it is ${pick(ELEGIAC_CLOSES)}`,
  ];
  const entry = { time: formatTime(Date.now()), text: pick(frames), phase: vessel.mission.phase, isEvent: false, artifact: true };
  vessel.log.push(entry);
  if (vessel.log.length > 100) vessel.log.shift();
  if (onLogEntry) onLogEntry(vessel.id, entry);
}

// React to a sifted pattern's on_match spawn (§7.2): bias a vessel desperate, hint a mission.
function applyMicrostorySpawn(match) {
  const spawn = match.spawn;
  if (!spawn) return;
  if (spawn.kind === 'bias_desperate') {
    for (const v of allKnownAgents()) {
      if (v.culture === spawn.culture) v.exposure_carry = (v.exposure_carry || 0) + 2;
    }
  } else if (spawn.kind === 'mission_hint' && spawn.vessel) {
    const v = allKnownAgents().find(x => x.id === spawn.vessel);
    if (v) v.mission.repair_hint = spawn.reason;
  }
}

function advancePhase(vessel) {
  // Clear any active scene from previous phase
  vessel.mission.scene = null;

  let nextPhase;

  if (vessel.mission.arc) {
    // Procedural arc — advance through arc's custom phase sequence
    vessel.mission.arc.phase_index++;
    if (vessel.mission.arc.phase_index >= vessel.mission.arc.phases.length) {
      // Arc complete — loop back to IDLE
      nextPhase = 'IDLE';
      vessel.mission.arc = null;
    } else {
      nextPhase = vessel.mission.arc.phases[vessel.mission.arc.phase_index];
    }
  } else {
    // No arc yet (IDLE) or fallback — use standard phase progression
    const currentIdx = PHASES.indexOf(vessel.mission.phase);
    const nextIdx = (currentIdx + 1) % PHASES.length;
    nextPhase = PHASES[nextIdx];
  }

  if (nextPhase === 'IDLE') {
    vessel.mission.arc_count++;
    // Arc completion narrative
    const culture = CULTURES[vessel.culture];
    const arcSpeech = culture ? pick(culture.speech) : '';
    const arcSummaries = [
      `Arc #${vessel.mission.arc_count} complete. ${arcSpeech} Integrity: ${vessel.integrity}/10. Energy: ${vessel.energy}/10. Cycling to standby.`,
      `Mission ${vessel.mission.arc_count} concluded. Systems holding at ${vessel.integrity}/10. ${arcSpeech} Entering rest cycle.`,
      `[ARC COMPLETE] ${vessel.designation} — arc ${vessel.mission.arc_count} logged. Hull: ${vessel.integrity}/10. ${vessel.inventory.length > 0 ? `Carrying ${vessel.inventory.length} item${vessel.inventory.length > 1 ? 's' : ''}.` : 'Inventory empty.'} ${arcSpeech}`,
    ];
    const arcEntry = {
      time: formatTime(Date.now()),
      text: pick(arcSummaries),
      phase: 'REBOOT',
      isEvent: false,
    };
    vessel.log.push(arcEntry);
    if (onLogEntry) onLogEntry(vessel.id, arcEntry);
    // Reset mission type at end of arc
    vessel.mission.relay_mission = false;
    vessel.mission.faction_mission = null;
    vessel.mission.arc = null;
    // Fresh mission → fresh clocks (§5: one goal clock per arc)
    vessel.mission.goal_clock = null;
    vessel.mission.danger_clocks = {};
    // A completed mission advances this vessel's culture toward its faction desire (§5.3).
    tickFactionClock(vessel.culture, 1);
  }

  vessel.mission.phase = nextPhase;
  vessel.mission.progress = 0;
  vessel.mission.target = PHASE_ENTRY_COUNTS[nextPhase]();

  // Phase transition narrative — brief bridging text for dramatic phases
  const PHASE_TRANSITIONS = {
    TRAVERSE: [
      'Moving out. Route plotted through {zone}.',
      'Departing staging area. Long road ahead.',
      'In transit. Terrain shifting underfoot.',
      'Heading into {zone}. Mapping obstacles.',
      'Course set. ETA unknown — conditions variable.',
      'Traveling. Sensors on wide sweep.',
    ],
    BREACH: [
      'Facility perimeter reached. Scanning for entry points.',
      'Target structure identified. Preparing breach sequence.',
      'Outer wall ahead. Security status: unknown.',
      'Found an access point. Evaluating risk.',
      'Perimeter secured. Moving to breach position.',
      'Structure looming ahead. Lights inside — or reflections.',
    ],
    FAULT: [
      'Something wrong. Systems destabilizing.',
      'Warning cascade. Multiple alerts firing.',
      'Anomalous readings spiking. Entering fault zone.',
      'Error state. Diagnostics running.',
      'Hull stress rising. Not from external damage.',
      'Internal alert. Something in the system.',
    ],
    CORE: [
      'Deep inside now. Core systems detected ahead.',
      'Final approach. The objective is close.',
      'Innermost sector. Signals converging.',
      'Reached the deepest point. Air is different here.',
      'Core proximity confirmed. Proceeding carefully.',
      'Last corridor. Whatever we came for is through here.',
    ],
  };
  const transitions = PHASE_TRANSITIONS[nextPhase];
  if (transitions) {
    const transEntry = {
      time: formatTime(Date.now()),
      text: pick(transitions).replace(/\{zone\}/g, vessel.location),
      phase: nextPhase,
      isEvent: false,
    };
    vessel.log.push(transEntry);
    if (onLogEntry) onLogEntry(vessel.id, transEntry);
  }

  // Try to start a multi-entry scene for dramatic phases
  maybeStartScene(vessel);

  // Generate procedural arc when entering SIGNAL
  if (nextPhase === 'SIGNAL' && !vessel.mission.arc) {
    vessel.mission.arc = generateArc(vessel);
    // Log arc type if it's not standard
    if (vessel.mission.arc.structure_id !== 'linear') {
      const arcEntry = {
        time: formatTime(Date.now()),
        text: `[ARC] Mission profile: ${vessel.mission.arc.structure_name}. ${vessel.mission.arc.modifier_name ? `Modifier: ${vessel.mission.arc.modifier_name}.` : ''} Theater: ${vessel.mission.arc.theme_name}.`,
        phase: 'SIGNAL',
        isEvent: false,
      };
      vessel.log.push(arcEntry);
      if (onLogEntry) onLogEntry(vessel.id, arcEntry);
    }
  }

  // Mission assignment: when entering SIGNAL phase, roll for mission type
  // Priority order: player relay > threat containment > SAT relay > faction > exploration
  if (nextPhase === 'SIGNAL') {
    const sat = state.world.satellite_health;
    let assigned = false;

    // 1. Player-requested relay mission (from Inject command) — always honored
    if (vessel.mission.relay_pending) {
      vessel.mission.relay_mission = true;
      vessel.mission.relay_pending = false;
      assigned = true;
    }

    // 2. Active threat containment — 50% chance to volunteer if threats exist
    if (!assigned && state.world.active_threats) {
      const activeThreats = state.world.active_threats.filter(t => !t.contained);
      if (activeThreats.length > 0 && rand() < 0.5) {
        const threat = pick(activeThreats);
        vessel.mission.faction_mission = {
          label: `Contain ${threat.name}`,
          zone_type: threat.zoneData?.type || 'city',
          objective: `Containment mission: neutralize ${threat.name} at ${threat.zone}`,
        };
        vessel.location = threat.zone;
        vessel.locationData = threat.zoneData || pick(state.world.zones);
        assigned = true;
      }
    }

    // 3. SAT emergency — faction override for relay repair
    if (!assigned && sat <= 3) {
      let overrideChance = 0;
      if (sat === 0 || sat === 1) overrideChance = 1.0;
      else if (sat === 2) overrideChance = 0.75;
      else if (sat === 3) overrideChance = 0.4;

      if (rand() < overrideChance) {
        vessel.mission.relay_mission = true;
        const relayZones = state.world.zones.filter(z => z.type === 'orbital' || z.type === 'launch');
        if (relayZones.length > 0) {
          const target = pick(relayZones);
          vessel.location = target.label;
          vessel.locationData = target;
        }
        assigned = true;
      }
    }

    // 4. Faction priority mission — 40% chance, surging to 75% while this culture's faction
    //    clock has recently filled (§5.3 reshape: a surge of priority missions).
    if (!assigned) {
      const factionData = FACTION_DESIRES[vessel.culture];
      const surge = state.world.faction_surge;
      const chance = (surge && surge.culture === vessel.culture && state.tick_count < surge.until_tick) ? 0.75 : 0.4;
      if (factionData && rand() < chance) {
        const mission = pick(factionData.priority_missions);
        vessel.mission.faction_mission = mission;
        const matchingZones = state.world.zones.filter(z => z.type === mission.zone_type);
        if (matchingZones.length > 0) {
          const target = pick(matchingZones);
          vessel.location = target.label;
          vessel.locationData = target;
        }
        assigned = true;
      }
    }

    // 5. Free exploration — pick contestable zone (faction competition)
    if (!assigned) {
      const target = pickContestableZone(vessel, state.world.zones);
      vessel.location = target.label;
      vessel.locationData = target;
    }
  }

  if (onPhaseChange) onPhaseChange(vessel.id, nextPhase);
}

// === GLOBAL EVENTS ===

function phenomenonRule(id) {
  return PHENOMENON_RULES[id] || { source: 'random', cooldown: 300 };
}

// Whether a phenomenon is off cooldown (can fire now). Never-fired = always ready.
function phenomenonReady(id) {
  const last = state.global_events.cooldowns[id];
  if (last === undefined) return true;
  return Date.now() - last >= phenomenonRule(id).cooldown * 1000;
}

// Fire a phenomenon — the shared path for both random (timer) and emergent (agent-caused)
// events. Applies effects + culture reactions, writes a structured `phenomenon` fact so the
// sifter can reason about it (incl. who caused an emergent one), ticks a faction clock, and
// records the cooldown. opts: { trigger:'random'|'emergent', causeVessel?, zone? }.
function firePhenomenon(phenomenon, opts = {}) {
  const id = phenomenon.id;
  state.global_events.current_event = id;
  state.global_events.history.push(id);
  if (state.global_events.history.length > 5) state.global_events.history.shift();
  state.global_events.cooldowns[id] = Date.now();

  // Phenomena hit the whole world (monitored + field), not only watched vessels.
  const affected = allKnownAgents();

  // The world keeps moving: nudge the leading culture's faction agenda (§5.3).
  const counts = {};
  for (const v of affected) counts[v.culture] = (counts[v.culture] || 0) + 1;
  const lead = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
  if (lead) tickFactionClock(lead[0], 1);

  // How many agents were already cornered (danger clock ≥75%) — context the sifter uses for
  // "the cataclysm hit while they were already exposed".
  let exposedCount = 0;
  for (const v of affected) if (dangerFill(missionClocks(v)) >= 0.75) exposedCount++;

  // Structured fact (§6.1, §7) — phenomena are now siftable.
  state.event_seq = (state.event_seq || 0) + 1;
  transact([{
    ':db/id': -1, kind: 'event', type: 'phenomenon', t: state.event_seq,
    phenomenon: id, name: phenomenon.name,
    trigger: opts.trigger || 'random',
    actor: opts.causeVessel || '',     // the vessel that unleashed it (emergent), else ''
    zone: opts.zone || '',
    exposed_count: exposedCount,
  }]);

  for (const vessel of affected) {
    if (phenomenon.effect.integrity) vessel.integrity = Math.max(0, Math.min(10, vessel.integrity + phenomenon.effect.integrity));
    if (phenomenon.effect.energy) vessel.energy = Math.max(0, Math.min(10, vessel.energy + phenomenon.effect.energy));
    if (phenomenon.effect.satellite) state.world.satellite_health = Math.max(0, Math.min(5, state.world.satellite_health + phenomenon.effect.satellite));

    const reactionPool = phenomenon.reactions[vessel.culture];
    const reaction = Array.isArray(reactionPool) ? pick(reactionPool) : reactionPool;
    if (reaction) {
      const entry = {
        time: formatTime(Date.now()),
        text: `[${phenomenon.name}] ${applyFactionVoice(reaction, vessel.culture, vessel)}`,
        phase: vessel.mission.phase,
        isEvent: true,
      };
      vessel.log.push(entry);
      if (onLogEntry) onLogEntry(vessel.id, entry);
    }
    if (onStatsChange) onStatsChange(vessel.id);
  }

  // Destruction after applying damage — handles monitored and field agents alike.
  for (const v of [...affected]) {
    if (v.integrity <= 0 && !v.infomorph) {
      const deathEntry = {
        time: formatTime(Date.now()),
        text: `[VESSEL LOST] ${v.designation} — integrity critical. All systems offline. Signal terminated.`,
        phase: v.mission.phase, isEvent: true,
      };
      v.log.push(deathEntry);
      if (onLogEntry) onLogEntry(v.id, deathEntry);
      const where = removeAgent(v);
      if (where === 'monitored' && onVesselDestroyed) onVesselDestroyed(v.id);
    }
  }

  if (onGlobalEvent) onGlobalEvent(phenomenon);
  save();
  return phenomenon;
}

// Random/cosmic phenomena on the global timer — only `source:'random'`, off cooldown, and not
// in recent history. Solar flares & co. can no longer fire back-to-back.
export function checkGlobalEvent() {
  if (!state || Date.now() < state.global_events.next_event_at) return null;

  const available = PHENOMENA.filter(p =>
    phenomenonRule(p.id).source === 'random' &&
    phenomenonReady(p.id) &&
    !state.global_events.history.slice(-2).includes(p.id)
  );
  state.global_events.next_event_at = Date.now() + randInt(180, 420) * 1000;
  if (available.length === 0) return null;

  return firePhenomenon(pick(available), { trigger: 'random' });
}

// Emergent phenomena — a vessel that succeeds at breaching/cracking a quarantined section can
// unleash what was sealed there (nanoswarms in the waste, a basilisk in an Architect core…).
// Called from tick() after a resolution. Fires at most one, attributed to the causing vessel.
function checkEmergentPhenomena(vessel, res, phase) {
  if (!res || (res.outcome !== 'success' && res.outcome !== 'crit')) return;  // must "open" it
  const zoneType = vessel.locationData?.type;
  if (!zoneType) return;

  for (const p of PHENOMENA) {
    const rule = phenomenonRule(p.id);
    if (rule.source !== 'emergent' || !rule.cause) continue;
    if (!rule.cause.phases.includes(phase) || !rule.cause.zones.includes(zoneType)) continue;
    if (!phenomenonReady(p.id)) continue;
    if (rand() > (rule.chance ?? 0.5)) continue;
    // Mark the unleashing in the causer's own log, then fire world-wide.
    const e = { time: formatTime(Date.now()),
      text: `[CONTAINMENT BREACH] ${vessel.designation} cracked a sealed ${zoneType} section — something gets out.`,
      phase, isEvent: true };
    vessel.log.push(e);
    if (onLogEntry) onLogEntry(vessel.id, e);
    firePhenomenon(p, { trigger: 'emergent', causeVessel: vessel.id, zone: vessel.location });
    return;  // one unleashing per tick
  }
}

// === OPERATOR COMMANDS ===

// Returns { success: false, reason: 'sat' } if command failed due to SAT
export function boostVessel(vesselId) {
  const vessel = state.vessels.find(v => v.id === vesselId);
  if (!vessel) return { success: false, reason: 'no_vessel' };

  if (satCommandFails()) {
    const entry = {
      time: formatTime(Date.now()),
      text: `[SIGNAL LOST] Boost command failed — satellite relay too weak. SAT: ${state.world.satellite_health}/5.`,
      phase: vessel.mission.phase,
      isEvent: true,
    };
    vessel.log.push(entry);
    if (onLogEntry) onLogEntry(vessel.id, entry);
    save();
    return { success: false, reason: 'sat' };
  }

  vessel.boosted = true;

  // Relay mission boost during CORE: guarantee SAT restoration
  if (vessel.mission.relay_mission && vessel.mission.phase === 'CORE') {
    if (state.world.satellite_health < 5) {
      state.world.satellite_health = Math.min(5, state.world.satellite_health + 1);
    }
    const entry = {
      time: formatTime(Date.now()),
      text: `[OPERATOR BOOST] Signal amplified for ${vessel.designation}. Relay repair accelerated — SAT: ${state.world.satellite_health}/5.`,
      phase: vessel.mission.phase,
      isEvent: false,
    };
    vessel.log.push(entry);
    if (onLogEntry) onLogEntry(vessel.id, entry);
  } else {
    const entry = {
      time: formatTime(Date.now()),
      text: `[OPERATOR BOOST] Signal amplified for ${vessel.designation}. Next cycle will restore +1 integrity.`,
      phase: vessel.mission.phase,
      isEvent: false,
    };
    vessel.log.push(entry);
    if (onLogEntry) onLogEntry(vessel.id, entry);
  }

  if (onStatsChange) onStatsChange(vessel.id);
  save();
  return { success: true };
}

export function pingVessel(vesselId) {
  const vessel = state.vessels.find(v => v.id === vesselId);
  if (!vessel) return { success: false, reason: 'no_vessel' };

  if (satCommandFails()) {
    const entry = {
      time: formatTime(Date.now()),
      text: `[SIGNAL LOST] Ping command failed — satellite relay too weak. SAT: ${state.world.satellite_health}/5.`,
      phase: vessel.mission.phase,
      isEvent: true,
    };
    vessel.log.push(entry);
    if (onLogEntry) onLogEntry(vessel.id, entry);
    save();
    return { success: false, reason: 'sat' };
  }

  // Force an extra scan/loot event
  const lootItem = pick(LOOT);
  if (vessel.inventory.length < 6) {
    vessel.inventory.push(lootItem);
  }

  const entry = {
    time: formatTime(Date.now()),
    text: `[OPERATOR PING] Scanning surroundings... Found: ${lootItem}. Signal strength temporarily boosted.`,
    phase: vessel.mission.phase,
    isEvent: false,
  };
  vessel.log.push(entry);
  if (onLogEntry) onLogEntry(vessel.id, entry);
  if (onStatsChange) onStatsChange(vessel.id);
  save();
  return { success: true };
}

export function injectCommand(vesselId, message) {
  const vessel = state.vessels.find(v => v.id === vesselId);
  if (!vessel) return { success: false, reason: 'no_vessel' };

  if (satCommandFails()) {
    const entry = {
      time: formatTime(Date.now()),
      text: `[SIGNAL LOST] Inject command failed — satellite relay too weak. SAT: ${state.world.satellite_health}/5.`,
      phase: vessel.mission.phase,
      isEvent: true,
    };
    vessel.log.push(entry);
    if (onLogEntry) onLogEntry(vessel.id, entry);
    save();
    return { success: false, reason: 'sat' };
  }

  const culture = CULTURES[vessel.culture];
  const response = pick(culture.speech);
  const msg = message || 'Stay safe out there.';

  // Check for relay keywords — nudge vessel toward relay mission
  const relayKeywords = ['relay', 'repair', 'fix', 'uplink', 'satellite'];
  const hasRelayKeyword = relayKeywords.some(k => msg.toLowerCase().includes(k));

  // Message manifests as something the vessel encounters in the world
  let manifestation;
  if (hasRelayKeyword) {
    vessel.mission.relay_pending = true;
    manifestation = pick(INJECT_RELAY_MANIFESTATIONS);
  } else {
    manifestation = pick(INJECT_MANIFESTATIONS);
  }

  // Fill the manifestation template
  const text = manifestation
    .replace(/\{msg\}/g, msg)
    .replace(/\{zone\}/g, vessel.location)
  + ` ${response} "Acknowledged."`;

  const entry = {
    time: formatTime(Date.now()),
    text,
    phase: vessel.mission.phase,
    isEvent: false,
  };
  vessel.log.push(entry);
  if (onLogEntry) onLogEntry(vessel.id, entry);
  save();
  return { success: true };
}

export function removeVessel(vesselId) {
  const idx = state.vessels.findIndex(v => v.id === vesselId);
  if (idx === -1) return;
  state.vessels.splice(idx, 1);
  save();
}

// === WORLD THREATS ===

export function checkWorldThreats() {
  if (!state) return;
  // Migrate old saves
  if (!state.world.active_threats) state.world.active_threats = [];
  if (!state.world.next_threat_check) state.world.next_threat_check = Date.now() + randInt(300, 600) * 1000;

  if (Date.now() < state.world.next_threat_check) return;

  // Max 2 active threats at once
  const activeCount = state.world.active_threats.filter(t => !t.contained).length;
  if (activeCount < 2 && rand() < 0.4) {
    // Spawn a new threat
    const activeIds = state.world.active_threats.map(t => t.id);
    const available = WORLD_THREATS.filter(t => !activeIds.includes(t.id));
    if (available.length > 0) {
      const threatDef = pick(available);
      const matchingZones = state.world.zones.filter(z => z.type === threatDef.origin_zone);
      const zone = matchingZones.length > 0 ? pick(matchingZones) : pick(state.world.zones);

      const threat = {
        ...threatDef,
        zone: zone.label,
        zoneData: zone,
        spawned_at: Date.now(),
        contained: false,
      };
      state.world.active_threats.push(threat);

      // Apply escape effects to all vessels
      for (const vessel of state.vessels) {
        if (threatDef.effect_on_escape.integrity) {
          vessel.integrity = Math.max(0, vessel.integrity + threatDef.effect_on_escape.integrity);
        }
        if (threatDef.effect_on_escape.energy) {
          vessel.energy = Math.max(0, vessel.energy + threatDef.effect_on_escape.energy);
        }
        if (threatDef.effect_on_escape.satellite) {
          state.world.satellite_health = Math.max(0, Math.min(5, state.world.satellite_health + threatDef.effect_on_escape.satellite));
        }

        const logText = fillTemplate(threatDef.log_escape, vessel);
        const entry = {
          time: formatTime(Date.now()),
          text: `[THREAT] ${applyFactionVoice(logText, vessel.culture, vessel)}`,
          phase: vessel.mission.phase,
          isEvent: true,
        };
        vessel.log.push(entry);
        if (onLogEntry) onLogEntry(vessel.id, entry);
        if (onStatsChange) onStatsChange(vessel.id);
      }

      // Check vessel destruction from threat damage
      for (let i = state.vessels.length - 1; i >= 0; i--) {
        const v = state.vessels[i];
        if (v.integrity <= 0) {
          const deathEntry = {
            time: formatTime(Date.now()),
            text: `[VESSEL LOST] ${v.designation} — integrity critical. All systems offline. Signal terminated.`,
            phase: v.mission.phase,
            isEvent: true,
          };
          v.log.push(deathEntry);
          if (onLogEntry) onLogEntry(v.id, deathEntry);
          if (onVesselDestroyed) onVesselDestroyed(v.id);
          state.vessels.splice(i, 1);
        }
      }

      if (onGlobalEvent) onGlobalEvent({ id: threat.id, name: threat.name, banner: threat.desc });
    }
  }

  state.world.next_threat_check = Date.now() + randInt(300, 600) * 1000;
  save();
}

// Called when a vessel reaches CORE phase at a threat's location
function checkThreatContainment(vessel) {
  if (!state.world.active_threats) return;

  for (const threat of state.world.active_threats) {
    if (threat.contained) continue;
    if (vessel.location === threat.zone && vessel.mission.phase === 'CORE') {
      // Chance to contain based on danger level: danger 2=60%, 3=40%, 4=25%
      const containChance = threat.danger <= 2 ? 0.6 : threat.danger === 3 ? 0.4 : 0.25;
      if (rand() < containChance) {
        threat.contained = true;

        // Apply containment rewards
        const reward = threat.containment_reward || {};
        if (reward.integrity) vessel.integrity = Math.min(10, vessel.integrity + reward.integrity);
        if (reward.energy) vessel.energy = Math.min(10, vessel.energy + reward.energy);
        if (reward.sat) state.world.satellite_health = Math.min(5, state.world.satellite_health + reward.sat);

        const logText = fillTemplate(threat.log_contained, vessel);
        const entry = {
          time: formatTime(Date.now()),
          text: `[THREAT CONTAINED] ${applyFactionVoice(logText, vessel.culture, vessel)}`,
          phase: vessel.mission.phase,
          isEvent: true,
        };
        vessel.log.push(entry);
        if (onLogEntry) onLogEntry(vessel.id, entry);
        if (onStatsChange) onStatsChange(vessel.id);

        // Broadcast to all other vessels
        for (const other of state.vessels) {
          if (other.id === vessel.id) continue;
          const bcastEntry = {
            time: formatTime(Date.now()),
            text: `[MESH] ${threat.name} at ${threat.zone} contained by ${vessel.designation}. Threat level reduced.`,
            phase: other.mission.phase,
            isEvent: true,
          };
          other.log.push(bcastEntry);
          if (onLogEntry) onLogEntry(other.id, bcastEntry);
        }
      }
    }
  }
}

export function getActiveThreats() {
  if (!state || !state.world.active_threats) return [];
  return state.world.active_threats.filter(t => !t.contained);
}

// === SAT CONNECTIVITY SYSTEM ===

// Returns true if command fails due to low SAT
function satCommandFails() {
  if (!state) return false;
  const sat = state.world.satellite_health;
  if (sat >= 3) return false;
  if (sat === 0) return true;
  // SAT 1: 50% failure, SAT 2: 30% failure
  const failChance = sat === 1 ? 0.5 : 0.3;
  return rand() < failChance;
}

// Natural SAT decay — called from main.js on a timer
export function checkSatDecay() {
  if (!state || state.world.satellite_health <= 0) return;
  state.world.satellite_health = Math.max(0, state.world.satellite_health - 1);
  // Notify UI
  if (onStatsChange) {
    for (const v of state.vessels) onStatsChange(v.id);
  }
  save();
}

export function getSatHealth() {
  return state ? state.world.satellite_health : 5;
}

// === PERSISTENCE ===

export function save() {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(state));
  } catch (e) {
    // localStorage full or unavailable — silently fail
  }
}

export function load() {
  try {
    const data = localStorage.getItem(SAVE_KEY);
    if (data) {
      state = JSON.parse(data);
      return state;
    }
  } catch (e) {
    // Corrupted save — start fresh
  }
  return null;
}

export function clearSave() {
  localStorage.removeItem(SAVE_KEY);
  state = null;
}

// === GETTERS / SETTERS ===

export function getState() { return state; }
export function getVessel(id) { return state?.vessels.find(v => v.id === id); }
export function getPhases() { return PHASES; }
export function getObjective(vesselId) {
  const vessel = state?.vessels.find(v => v.id === vesselId);
  if (!vessel) return '';
  if (vessel.mission.relay_mission) {
    return pick(RELAY_OBJECTIVES[vessel.mission.phase] || RELAY_OBJECTIVES.IDLE);
  }
  if (vessel.mission.faction_mission) {
    return `FACTION: ${vessel.mission.faction_mission.objective}`;
  }
  return pick(PHASE_OBJECTIVES[vessel.mission.phase] || PHASE_OBJECTIVES.IDLE);
}

export function setCallbacks({ onLog, onPhase, onStats, onEvent, onDestroyed, speedMultiplier }) {
  onLogEntry = onLog || null;
  if (speedMultiplier) getSpeedMult = speedMultiplier;
  onPhaseChange = onPhase || null;
  onStatsChange = onStats || null;
  onGlobalEvent = onEvent || null;
  onVesselDestroyed = onDestroyed || null;
}
