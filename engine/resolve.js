// === BitD POSITION × EFFECT RESOLUTION (redesign §4) ===
// Replaces the boolean skillCheck. resolveAction() runs the full graded resolution:
// choose approach → set position & effect → graded roll → consequence → resistance.
// Every function is pure-ish (reads vessel + an explicit `ctx`), so tests seed the RNG
// and assert outcomes. Heuristics are the player-choice substitute: culture stands in
// for the human GM/player decisions BitD normally requires.

import {
  rand, randInt,
  POSITIONS, EFFECTS,
  OUTCOME_BANDS, EFFECT_TICKS, CONSEQUENCE_SEVERITY, PHASE_CONSEQUENCE_TYPE,
  PHASE_EXPOSURE, PHASE_APPROACH, CHASSIS_APPROACH, CULTURE_STANCE,
  APPROACH_WEIGHTS, CLOCK_TIER, TIER_DC,
} from '../data/index.js';

const RATINGS = ['hardware', 'interface', 'research'];

// Default empty situational context. Callers (game.tick) fill what they know.
function defaultCtx() {
  return {
    alliesPresent: false,        // swarm consensus / resist-if-allies
    alliesUsingRating: null,     // swarm copies allies' approach
    dangerClockFill: 0,          // 0..1 of the most-filled active danger clock
    obstacleTier: 2,             // 1..3 (from clock size via CLOCK_TIER)
    hasAdvantage: false,         // matching chassis/item/desire → +1 effect band
    offType: false,              // off-type approach → −1 effect band
    nullifies: null,             // consequence type an item can cancel for free
    meshIsolated: false,         // no mesh access → can't call for aid, can't egocast (stuck)
    stranded: false,             // no passable physical route out of the node
  };
}

// --- 4.1 Choosing the approach (the "angle") ---------------------------------

// Weighted-random selection of one action rating, biased by culture × chassis × phase
// (the Ceptre-style nondeterministic choice among applicable approaches, §7.4).
export function approachWeights(vessel, phase, ctx = defaultCtx()) {
  const stance = CULTURE_STANCE[vessel.culture] || {};
  const phasePref = PHASE_APPROACH[phase] || [];
  const chassisRating = CHASSIS_APPROACH[vessel.chassis?.type];
  const W = APPROACH_WEIGHTS;

  // Resolve the culture's preferred rating (consensus/rotate are situational).
  let cultureRating = stance.approach;
  if (cultureRating === 'consensus') cultureRating = ctx.alliesUsingRating || phasePref[0];
  else if (cultureRating === 'rotate') cultureRating = RATINGS[randInt(0, RATINGS.length - 1)];

  const weights = {};
  for (const r of RATINGS) {
    let w = W.base;
    if (r === cultureRating) w += W.culture;
    if (r === chassisRating) w += W.chassis;
    if (r === phasePref[0]) w += W.phase_primary;
    else if (r === phasePref[1]) w += W.phase_secondary;
    weights[r] = w;
  }
  return weights;
}

export function chooseApproach(vessel, phase, ctx = defaultCtx()) {
  const weights = approachWeights(vessel, phase, ctx);
  const total = RATINGS.reduce((s, r) => s + weights[r], 0);
  let roll = rand() * total;
  for (const r of RATINGS) {
    roll -= weights[r];
    if (roll <= 0) return r;
  }
  return RATINGS[RATINGS.length - 1];
}

// --- 4.2 Position heuristic (governs consequence severity) -------------------

// Exposure score before bucketing (deterministic part — no jitter).
export function computeExposure(vessel, phase, ctx = defaultCtx()) {
  const stance = CULTURE_STANCE[vessel.culture] || {};
  let e = 0;
  e += (10 - (vessel.integrity ?? 10)) * 0.6;
  e += (10 - (vessel.energy ?? 10)) * 0.4;
  e += Math.floor((vessel.mission?.arc_count || 0) / 3);
  e += PHASE_EXPOSURE[phase] ?? 0;
  e += 3 * (ctx.dangerClockFill || 0);
  // Culture stance: swarm flips on ally presence; others are a flat bias.
  if (vessel.culture === 'swarm') e += ctx.alliesPresent ? -1 : +1;
  else e += stance.position_bias || 0;
  // No way out raises exposure (§13.3): mesh-isolated = can't call for aid AND can't egocast a
  // doomed body (death is final); stranded = no physical route out. Network-dependent cultures
  // (swarm, stochast) feel mesh isolation harder.
  if (ctx.meshIsolated) {
    e += 2;
    if (vessel.culture === 'swarm' || vessel.culture === 'stochast') e += 1;
  }
  if (ctx.stranded) e += 2;
  // Carryover from a prior "worse position" consequence (§4.5).
  e += vessel.exposure_carry || 0;
  return e;
}

export function bucketPosition(exposure) {
  if (exposure <= 1) return 'controlled';
  if (exposure <= 4) return 'risky';
  return 'desperate';
}

// Full position: exposure + ±1 jitter, then bucket (§4.2).
export function computePosition(vessel, phase, ctx = defaultCtx()) {
  const jitter = randInt(-1, 1);
  return bucketPosition(computeExposure(vessel, phase, ctx) + jitter);
}

// --- 4.3 Effect heuristic (governs goal-clock progress magnitude) -----------

export function computeEffect(bestSkill, ctx = defaultCtx()) {
  let band = EFFECTS.indexOf('standard'); // start standard
  const quality = bestSkill - (ctx.obstacleTier ?? 2);
  if (quality >= 3) band += 1;
  else if (quality <= -3) band -= 1;
  if (ctx.hasAdvantage) band += 1;
  if (ctx.offType) band -= 1;
  band = Math.max(0, Math.min(EFFECTS.length - 1, band));
  return EFFECTS[band];
}

// Culture push/play-safe trade (§4): shift one step along the position↔effect axis before
// the roll. 'push' → worse position, better effect; 'safe' → safer position, weaker effect.
const POS_ORDER = ['controlled', 'risky', 'desperate'];
export function tradePositionEffect(position, effect, policy) {
  const pi = POS_ORDER.indexOf(position);
  const ei = EFFECTS.indexOf(effect);
  if (policy === 'push') {
    return {
      position: POS_ORDER[Math.min(POS_ORDER.length - 1, pi + 1)],
      effect: EFFECTS[Math.min(EFFECTS.length - 1, ei + 1)],
    };
  }
  if (policy === 'safe') {
    return {
      position: POS_ORDER[Math.max(0, pi - 1)],
      effect: EFFECTS[Math.max(0, ei - 1)],
    };
  }
  return { position, effect };
}

// --- 4.4 The graded roll -----------------------------------------------------

export function gradedRoll(bestSkill, difficulty) {
  const nat = randInt(1, 20);
  const margin = nat + bestSkill - difficulty;
  let tier;
  if (nat === 20 || margin >= OUTCOME_BANDS.CRIT) tier = 'crit';
  else if (margin >= OUTCOME_BANDS.SUCCESS) tier = 'success';
  else if (margin >= OUTCOME_BANDS.PARTIAL) tier = 'partial';
  else tier = 'miss';
  return { tier, margin, nat };
}

// --- 4.5 Consequence ---------------------------------------------------------

export function deriveConsequence(position, tier, phase) {
  if (tier === 'crit' || tier === 'success') return null;
  const row = CONSEQUENCE_SEVERITY[position] || CONSEQUENCE_SEVERITY.risky;
  const cell = row[tier];
  if (!cell || cell.sev <= 0) return null;
  return {
    type: PHASE_CONSEQUENCE_TYPE[phase] || 'complication',
    severity: cell.sev,
    harm: !!cell.harm,
  };
}

// --- 4.6 Resistance (Energy as the BitD stress pool) -------------------------

// Culture decides whether to spend Energy to reduce a consequence (§4.6).
export function decideResist(vessel, ctx = defaultCtx()) {
  if ((vessel.energy ?? 0) <= 0) return false; // can't resist depleted
  // Cornered with no way out (mesh-isolated → a doomed body can't egocast; or stranded), even
  // a bold/network-reliant ego fights to avoid the hit — there is no second chance. Survival
  // instinct overrides the usual culture policy (§13.3 "isolation biases desperate").
  if (ctx.meshIsolated || ctx.stranded) return true;
  const policy = (CULTURE_STANCE[vessel.culture] || {}).resist;
  switch (policy) {
    case 'always':    return true;
    case 'rarely':    return rand() < 0.15;           // stochast accepts consequences
    case 'if_allies': return !!ctx.alliesPresent;
    case 'if_energy': return (vessel.energy ?? 0) > 5;
    default:          return false;
  }
}

// Apply resistance: spend Energy (cost = 6 − resist_roll), drop one severity step.
// Mutates vessel.energy. Returns { consequence, resisted, energy_spent }.
export function applyResistance(vessel, consequence, ctx = defaultCtx()) {
  if (!consequence) return { consequence: null, resisted: false, energy_spent: 0 };

  // Free item nullification of a matching type (§4.6) — consumes the item.
  if (consequence.type && vessel.inventory?.length) {
    const idx = vessel.inventory.findIndex(it => it.nullifies === consequence.type);
    if (idx !== -1) {
      const item = vessel.inventory.splice(idx, 1)[0];
      return { consequence: null, resisted: true, energy_spent: 0, nullified_by: item.name };
    }
  }

  if (!decideResist(vessel, ctx)) {
    return { consequence, resisted: false, energy_spent: 0 };
  }

  const resistRoll = randInt(1, 6);
  const cost = Math.max(0, 6 - resistRoll);
  vessel.energy = Math.max(0, (vessel.energy ?? 0) - cost);
  const severity = Math.max(0, consequence.severity - 1);
  const reduced = severity === 0 ? null : { ...consequence, severity };
  return { consequence: reduced, resisted: true, energy_spent: cost };
}

// --- resolveAction: the whole pipeline for one attempt -----------------------

// clock: the active goal clock (supplies obstacle tier via its size). ctx: situation.
export function resolveAction(vessel, { phase, clock, ctx } = {}) {
  ctx = { ...defaultCtx(), ...(ctx || {}) };
  if (clock?.size) ctx.obstacleTier = CLOCK_TIER[clock.size] ?? ctx.obstacleTier;

  const rating = chooseApproach(vessel, phase, ctx);
  const bestSkill = (vessel.skills?.[rating]) || 1;

  // Off-type: a recon/science chassis brute-forcing with hardware, or vice-versa (§4.3).
  const chassisRating = CHASSIS_APPROACH[vessel.chassis?.type];
  ctx.offType = ctx.offType || (chassisRating && chassisRating !== rating &&
    ((chassisRating === 'research' && rating === 'hardware') ||
     (chassisRating === 'hardware' && rating === 'research')));

  let position = computePosition(vessel, phase, ctx);
  let effect = computeEffect(bestSkill, ctx);

  // Culture pushes for effect or plays safe for position (§4 trade), unless told not to. But a
  // cornered agent with no escape will NOT gamble position for effect — pushers play safe when
  // mesh-isolated/stranded (a bad outcome it can't egocast away from is not worth the upside).
  let tradePolicy = (CULTURE_STANCE[vessel.culture] || {}).trade;
  if ((ctx.meshIsolated || ctx.stranded) && tradePolicy === 'push') tradePolicy = 'none';
  if (tradePolicy && tradePolicy !== 'none' && !ctx.noTrade) {
    ({ position, effect } = tradePositionEffect(position, effect, tradePolicy));
  }

  const tier = CLOCK_TIER[clock?.size] ?? ctx.obstacleTier;
  const dc = (TIER_DC[tier] ?? 12) + Math.floor((vessel.mission?.arc_count || 0) / 3);
  const { tier: outcome, margin, nat } = gradedRoll(bestSkill, dc);

  const rawConsequence = deriveConsequence(position, outcome, phase);
  const resist = applyResistance(vessel, rawConsequence, ctx);

  return {
    action_rating: rating,
    position,
    effect,
    outcome,
    margin,
    nat,
    consequence: resist.consequence,       // post-resistance (may be null)
    raw_consequence: rawConsequence,        // pre-resistance, for narration/sifting
    resisted: resist.resisted,
    energy_spent: resist.energy_spent,
    nullified_by: resist.nullified_by || null,
  };
}

// Goal-clock ticks this action grants (§5.2): success/crit at effect, partial at effect−1.
export function goalTicks(outcome, effect) {
  const base = EFFECT_TICKS[effect] || 1;
  if (outcome === 'crit') return base + 1;
  if (outcome === 'success') return base;
  if (outcome === 'partial') return Math.max(0, base - 1);
  return 0; // miss
}
