// === SIFTING PATTERN MICROSTORIES (content) — redesign §7, §8 (#1) ===
// Prose for every sifting pattern + foreshadow, keyed by its id. Pulled out of the pattern
// LOGIC in engine/patterns.js so writers (and the LLM pipeline) edit prose here, not code,
// using the same {tag} convention as every other template. The sifter fills these with the
// match's fields: {actor} {target} (resolved to designations), {rating} (UPPERCASED),
// {phase} {culture} {count} {bodies} {clock}. Each id maps to an array; one is picked for
// variety. Add a line to widen a pattern's voice; no code change needed.
export const PATTERN_TEMPLATES = {
  // Retrospective patterns
  betrayed_signal: [
    "[MEMORY] {actor} has not forgotten {target}. The silence is logged, and the ledger is open.",
    "[GRUDGE] {target} was trusted once. {actor} remembers what came after. Debt accrues.",
    "[ARCHIVE] A handshake, then a betrayal. {actor} filed {target} under 'unreliable.' Permanently.",
  ],
  cascade_of_failures: [
    "[DEGRADED] {actor}'s {rating} subsystem keeps failing it. The pattern is not noise — it is decline.",
    "[FAULT-TREND] Three failures, one subsystem. {actor}'s {rating} is no longer trustworthy.",
    "[WEAR] {actor} leans on {rating} and it buckles, again and again. Something needs replacing.",
  ],
  pyrrhic_breach: [
    "[PYRRHIC] {actor} secured the objective in {phase} — but the trace was already closing. A win that costs more than it pays.",
    "[PYRRHIC] {actor} took the room and the room took its margin. Objective met in {phase}; doom a step behind.",
  ],
  unanswered_call: [
    "[UNREACHED] {actor} heard {target} calling across the mesh and could not cross the distance. The signal thinned, then stopped.",
    "[UNREACHED] {target}'s call reached {actor} clearly. The route to it did not exist. Nothing could be done.",
  ],
  rival_ascends: [
    "[ASCENDANT] {actor} keeps winning. Its paradigm is gaining ground while others falter.",
    "[ASCENDANT] {actor} is on a streak the others can feel. The balance is tilting.",
  ],
  last_of_a_culture: [
    "[ELEGY] One signal carries the whole of {culture} now. When it goes dark, the paradigm goes with it.",
    "[ELEGY] {culture} is down to a single voice. A whole way of thinking, one failure from silence.",
  ],
  revenant: [
    "[REVENANT] {actor} wears new hardware now, but the grudge against {target} survived the body that formed it. The mind came back. It remembers.",
    "[REVENANT] {target} thought it was over. {actor} returned in a different chassis, carrying the same debt.",
  ],
  ship_of_theseus: [
    "[THESEUS] {actor} has cast across {count} bodies. Each transfer sheared something away. Is it still the mind that began? It no longer knows.",
    "[THESEUS] {count} transfers deep, {actor} is more patch than original. Continuity is a story it tells itself.",
  ],
  lineage: [
    "[LINEAGE] {actor} has worn {bodies} bodies. A trail of discarded chassis behind one continuous mind.",
    "[LINEAGE] {bodies} shells, one mind. {actor} is a lineage walking.",
  ],

  unleashed: [
    "[UNLEASHED] {actor} cracked a sealed {zone} section — and loosed {name} on everyone. The quarantine held until it didn't.",
    "[UNLEASHED] Whatever {name} is, {actor} let it out of the {zone}. The world is worse for the opening.",
    "[PANDORA] {actor} opened what should have stayed shut. {name} is no longer contained.",
  ],
  cataclysm_compounded: [
    "[COMPOUNDED] {name} struck while {count} vessels were already cornered. The world kicks them while they are down.",
    "[COMPOUNDED] {count} signals were one failure from doom when {name} hit. It does not wait for a good moment.",
  ],

  // Foreshadows (incremental)
  doom_imminent: [
    "[WARNING] {actor} — {clock} is one step from closing. The next failure ends it.",
    "[WARNING] {clock} has {actor} cornered. One tick from catastrophe.",
  ],
  revenge_proximity: [
    "[PROXIMITY] {target} is here. {actor} has not forgotten. The ledger is open and the distance is gone.",
    "[PROXIMITY] {actor} and {target} share a node again. Old debts, no distance left between them.",
  ],
  cascade_warning: [
    "[FLICKER] {actor}'s {rating} is stuttering. One more failure and it is a pattern.",
    "[FLICKER] Two faults on {actor}'s {rating}. The third would make it a trend.",
  ],
};
