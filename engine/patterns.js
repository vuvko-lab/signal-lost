// === SIFTING PATTERNS — detection LOGIC (redesign §7.2) ===
// Each pattern is a detector that queries the fact store for a narratively-charged sequence,
// plus an optional on_match spawn (clock/mission). The PROSE lives in data/patterns-text.js
// (PATTERN_TEMPLATES, keyed by id) so writers edit text, not code — the sifter fills the
// template with the match's fields. This is the Signal Lost equivalent of Felt's "violation
// of hospitality" pattern.
//
// A detector returns an array of match objects carrying the fields its template needs:
//   {actor} {target} (vessel ids → designations), {rating} {phase} {culture} {count} {bodies}.
// ctx provides: q (parameterised Datalog), getCharge, hasGrudge, cultureCounts, cultureClockFill.
//
// cause_event_id stores the causing event's monotonic `t`, so it already encodes temporal
// order — "X then Y" is just a comparison of cause ids.

export const PATTERNS = [
  // Betrayed signal (hospitality → harm, the canonical Felt shape): B once formed a positive
  // impression of A, then later a negative one, with no reconciliation in between.
  {
    id: 'betrayed_signal',
    name: 'Betrayed Signal',
    surprise: 2,
    detect(ctx) {
      const imps = ctx.q(
        '[:find ?s ?tgt ?v ?cause :where [?e "kind" "impression"] [?e "source" ?s] [?e "target" ?tgt] [?e "value" ?v] [?e "cause_event_id" ?cause]]',
      ).map(([source, target, value, cause]) => ({ source, target, value, when: cause }));

      const byPair = new Map();
      for (const i of imps) {
        const key = `${i.source} ${i.target}`;
        if (!byPair.has(key)) byPair.set(key, []);
        byPair.get(key).push(i);
      }

      const matches = [];
      for (const [key, list] of byPair) {
        const pos = list.filter(i => i.value > 0).sort((a, b) => a.when - b.when);
        const neg = list.filter(i => i.value < 0).sort((a, b) => a.when - b.when);
        if (!pos.length || !neg.length) continue;
        if (neg[neg.length - 1].when <= pos[0].when) continue;     // betrayal must follow trust
        if (pos.some(p => p.when > neg[neg.length - 1].when)) continue; // not-join: no reconciliation
        const [source, target] = key.split(' ');
        matches.push({ actor: source, target });
      }
      return matches;
    },
  },

  // Cascade of failures: ≥3 misses on the same action rating.
  {
    id: 'cascade_of_failures',
    name: 'Cascade of Failures',
    surprise: 1,
    detect(ctx) {
      return ctx.q(
        '[:find ?actor ?rating (count ?e) :where [?e "kind" "event"] [?e "outcome" "miss"] [?e "actor" ?actor] [?e "action_rating" ?rating]]',
      ).filter(([, , count]) => count >= 3).map(([actor, rating]) => ({ actor, rating }));
    },
    on_match(m) {
      return { kind: 'mission_hint', vessel: m.actor, reason: `self-repair: ${m.rating}` };
    },
  },

  // Pyrrhic breach: a goal clock filled while its danger clock was ≥75% (from clock_fill facts).
  {
    id: 'pyrrhic_breach',
    name: 'Pyrrhic Breach',
    surprise: 2,
    detect(ctx) {
      return ctx.q(
        '[:find ?actor ?ratio ?phase :where [?e "kind" "clock_fill"] [?e "clock_kind" "goal"] [?e "actor" ?actor] [?e "danger_ratio" ?ratio] [?e "phase" ?phase]]',
      ).filter(([, ratio]) => ratio >= 0.75).map(([actor, ratio, phase]) => ({ actor, ratio, phase }));
    },
  },

  // Unanswered call (§13.3): heard a mesh distress with no physical route to reach the body.
  {
    id: 'unanswered_call',
    name: 'Unanswered Call',
    surprise: 2,
    detect(ctx) {
      return ctx.q(
        '[:find ?actor ?target :where [?e "kind" "event"] [?e "type" "unanswered_call"] [?e "actor" ?actor] [?e "target" ?target]]',
      ).map(([actor, target]) => ({ actor, target }));
    },
  },

  // Rival ascends: a vessel racks up ≥6 successes — ascendant, and tension for its rivals.
  {
    id: 'rival_ascends',
    name: 'Rival Ascends',
    surprise: 2,
    detect(ctx) {
      return ctx.q(
        '[:find ?actor (count ?e) :where [?e "kind" "event"] [?e "type" "attempt"] [?e "outcome" "success"] [?e "actor" ?actor]]',
      ).filter(([, count]) => count >= 6).map(([actor]) => ({ actor }));
    },
  },

  // Last of a culture: a culture down to one vessel with a faltering agenda (<50% faction clock).
  {
    id: 'last_of_a_culture',
    name: 'Last of a Culture',
    surprise: 3,
    detect(ctx) {
      const matches = [];
      for (const [culture, count] of Object.entries(ctx.cultureCounts || {})) {
        const fill = ctx.cultureClockFill?.[culture];
        if (count === 1 && (fill === undefined || fill < 0.5)) matches.push({ culture });
      }
      return matches;
    },
    on_match(m) {
      return { kind: 'bias_desperate', culture: m.culture };
    },
  },

  // Revenant (§14.6): a transferred mind carries a grudge formed in a previous body.
  {
    id: 'revenant',
    name: 'Revenant',
    surprise: 3,
    detect(ctx) {
      const transferred = new Set(
        ctx.q('[:find ?a :where [?e "kind" "event"] [?e "type" "transfer"] [?e "actor" ?a]]').map(r => r[0]),
      );
      if (!transferred.size) return [];
      return ctx.q(
        '[:find ?s ?t ?v :where [?e "kind" "impression"] [?e "source" ?s] [?e "target" ?t] [?e "value" ?v]]',
      ).filter(([s, , v]) => v < 0 && transferred.has(s)).map(([s, t]) => ({ actor: s, target: t }));
    },
  },

  // Ship of Theseus (§14.6): a mind on its Nth body, identity drifting across transfers.
  {
    id: 'ship_of_theseus',
    name: 'Ship of Theseus',
    surprise: 3,
    detect(ctx) {
      return ctx.q(
        '[:find ?a (count ?e) :where [?e "kind" "event"] [?e "type" "transfer"] [?e "actor" ?a]]',
      ).filter(([, c]) => c >= 2).map(([a, c]) => ({ actor: a, count: c }));
    },
  },

  // Lineage (§14.6): the chain of bodies a single mind has worn.
  {
    id: 'lineage',
    name: 'Lineage',
    surprise: 2,
    detect(ctx) {
      return ctx.q(
        '[:find ?a (max ?bc) :where [?e "kind" "event"] [?e "type" "sleeve"] [?e "actor" ?a] [?e "body_count" ?bc]]',
      ).map(([a, bc]) => ({ actor: a, bodies: bc }));
    },
  },

  // Unleashed: a vessel cracked a quarantined section and loosed an emergent phenomenon on the
  // whole world — the cause is attributed to it. (Agents make the apocalypse worse.)
  {
    id: 'unleashed',
    name: 'Unleashed',
    surprise: 3,
    detect(ctx) {
      return ctx.q(
        '[:find ?actor ?name ?zone :where [?e "kind" "event"] [?e "type" "phenomenon"] [?e "trigger" "emergent"] [?e "actor" ?actor] [?e "name" ?name] [?e "zone" ?zone]]',
      ).filter(([actor]) => actor && actor !== '').map(([actor, name, zone]) => ({ actor, name, zone }));
    },
  },

  // Cataclysm compounded: a phenomenon struck while ≥2 vessels were already at the brink
  // (danger clocks ≥75%) — the world kicks them while they are down.
  {
    id: 'cataclysm_compounded',
    name: 'Cataclysm Compounded',
    surprise: 2,
    detect(ctx) {
      return ctx.q(
        '[:find ?name ?n :where [?e "kind" "event"] [?e "type" "phenomenon"] [?e "name" ?name] [?e "exposed_count" ?n]]',
      ).filter(([, n]) => n >= 2).map(([name, n]) => ({ name, count: n }));
    },
  },
];

// === FORESHADOWS — incremental sifting detection LOGIC (redesign §7.3) ===
// Fire when a pattern is one event from completing. Read live game context (clocks, locations)
// the caller supplies in `live`, plus the store. Prose in data/patterns-text.js.
export const FORESHADOWS = [
  // A danger clock one tick from full — doom imminent.
  {
    id: 'doom_imminent',
    surprise: 3,
    detect(ctx) {
      return (ctx.live?.nearDoom || []).map(d => ({ actor: d.actor, clock: d.clock }));
    },
  },

  // A grudge-holder now physically beside the vessel it resents — revenge in reach.
  {
    id: 'revenge_proximity',
    surprise: 3,
    detect(ctx) {
      const out = [];
      for (const pair of (ctx.live?.coLocated || [])) {
        if (ctx.getCharge(pair.a, pair.b) < 0) out.push({ actor: pair.a, target: pair.b });
      }
      return out;
    },
  },

  // Two misses on the same rating — one short of a cascade.
  {
    id: 'cascade_warning',
    surprise: 1,
    detect(ctx) {
      return ctx.q(
        '[:find ?actor ?rating (count ?e) :where [?e "kind" "event"] [?e "outcome" "miss"] [?e "actor" ?actor] [?e "action_rating" ?rating]]',
      ).filter(([, , count]) => count === 2).map(([actor, rating]) => ({ actor, rating }));
    },
  },
];
