// === BitD MECHANICS CONSTANTS (rules, not prose) — redesign §4/§5/§9 ===

export const POSITIONS = ['controlled', 'risky', 'desperate'];

export const EFFECTS = ['limited', 'standard', 'great'];

export const OUTCOMES = ['crit', 'success', 'partial', 'miss'];

// Margin → outcome tier (§4.4). margin = d20 + best_skill − difficulty.
// nat-20 OR margin ≥ CRIT auto-crits; the rest bucket by margin.

export const OUTCOME_BANDS = {
  CRIT: 8,        // margin ≥ +8 (or natural 20)
  SUCCESS: 0,     // margin ≥ 0
  PARTIAL: -6,    // -6 ≤ margin < 0
  // else miss
};

// Goal-clock ticks granted by effect on success (§5.2). partial → effect−1 (min 0).

export const EFFECT_TICKS = { limited: 1, standard: 2, great: 3 };

// Consequence severity by position × outcome tier (§4.5). 0 = none.
// severe (3+harm) flagged via harm:true.

export const CONSEQUENCE_SEVERITY = {
  controlled: { partial: { sev: 1 }, miss: { sev: 2 } },
  risky:      { partial: { sev: 2 }, miss: { sev: 3 } },
  desperate:  { partial: { sev: 3 }, miss: { sev: 3, harm: true } },
};

// Default consequence *type* by phase (§4.5). The danger-clock complication is the
// primary failure channel; some phases route to harm or lost-opportunity instead.

export const PHASE_CONSEQUENCE_TYPE = {
  IDLE:     'complication',
  SIGNAL:   'complication',
  TRAVERSE: 'worse_position',
  BREACH:   'complication',
  FAULT:    'harm',
  CORE:     'complication',
  REBOOT:   'complication',
};

export const CLOCK_SIZES = [4, 6, 8];

// Clock size → obstacle difficulty tier (§5.1). The doc says "clock size IS the base
// difficulty," but a d20+skill roll vs a DC of 4–8 makes misses impossible and collapses
// the outcome ladder. Per §4.4/§12 (bands are tunable guesses), we instead map size→tier
// →DC, where the DCs preserve the existing PHASE_EFFECTS difficulty feel (10/12/14). The
// tier is also the value compared against best_skill in the effect-quality heuristic (§4.3).

export const CLOCK_TIER = { 4: 1, 6: 2, 8: 3 };

export const TIER_DC = { 1: 10, 2: 12, 3: 14 };

// Phase → exposure contribution (§4.2 "Phase danger" row).

export const PHASE_EXPOSURE = {
  IDLE: -2, REBOOT: -2, TRAVERSE: 0, SIGNAL: 0, BREACH: 2, CORE: 2, FAULT: 3,
};

// Phase → default danger-clock size (§5.1).

export const PHASE_DANGER_SIZE = {
  IDLE: 4, SIGNAL: 4, TRAVERSE: 4, REBOOT: 4, BREACH: 6, CORE: 6, FAULT: 8,
};

// Phase → preferred action ratings (§4.1 "Phase default"). First is primary.

export const PHASE_APPROACH = {
  IDLE:     ['interface', 'research'],
  SIGNAL:   ['interface', 'research'],
  TRAVERSE: ['research', 'hardware'],
  BREACH:   ['hardware', 'interface'],
  FAULT:    ['hardware', 'research'],
  CORE:     ['interface', 'research'],
  REBOOT:   ['interface', 'research'],
};

// Chassis type → action rating it boosts (§4.1).

export const CHASSIS_APPROACH = {
  utility: 'hardware', combat: 'hardware', recon: 'research', science: 'research',
};

// Which pool an action rating draws from — thin mind/body split (§14, deferred heavy
// mechanics to M5). 'mind' skills persist across bodies; 'body' actions need a chassis.

export const ACTION_POOL = { interface: 'mind', research: 'mind', hardware: 'body' };

// Per-culture stance: approach bias, position bias, resist + crit policy (§4.2, §4.6, §5.2).
// `trade` is the BitD push/play-safe lever (§4): 'push' accepts a worse position for a
// better effect (bold); 'safe' accepts a weaker effect for a safer position (cautious).

export const CULTURE_STANCE = {
  determinist: { approach: 'interface', position_bias: -1.5, resist: 'always',     crit: 'buyback', trade: 'safe' },
  stochast:    { approach: 'research',  position_bias: +2.0, resist: 'rarely',     crit: 'goal',    trade: 'push' },
  swarm:       { approach: 'consensus', position_bias:  0.0, resist: 'if_allies',  crit: 'goal',    trade: 'none' },
  recursive:   { approach: 'rotate',    position_bias:  0.0, resist: 'if_energy',  crit: 'goal',    trade: 'push' },
  archivist:   { approach: 'research',  position_bias: -1.0, resist: 'always',     crit: 'buyback', trade: 'safe' },
};

// Base weight a culture puts on its preferred rating when choosing an approach (§4.1).

export const APPROACH_WEIGHTS = { culture: 3, chassis: 2, phase_primary: 2, phase_secondary: 1, base: 1 };
