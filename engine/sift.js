// === STORY SIFTING (redesign §6.2, §7) ===
// The fact store (js/store.js, DataScript) is the single source of truth for history.
// This module owns the durable social entities — relationships and impressions, following
// the WAWLT model — and the retrospective pattern runner that searches the accumulated
// facts for dramatically-charged patterns (Felt-style story sifting).
//
// Entity shapes (all string/number scalars; kind discriminates):
//   event        { kind:'event', t, type, actor, target, phase, action_rating,
//                  position, effect, outcome, margin, culture, zone, ... }   (written by game.js)
//   relationship { kind:'relationship', from, to, charge, role }    charge>0 trust, <0 grudge
//   impression   { kind:'impression', source, target, value, cause_event_id }

import { db, transact, query, ds } from './store.js';
import { pick, PATTERN_TEMPLATES } from '../data/index.js';
import { PATTERNS, FORESHADOWS } from './patterns.js';

// Fill a pattern microstory template (data/patterns-text.js) with a match's fields, using the
// same {tag} convention as the rest of the content. actor/target resolve to designations;
// rating is uppercased. Unknown tags collapse to '' so a template never leaks a raw {tag}.
function fillPatternTemplate(template, m, ctx) {
  const vars = {
    actor: ctx.nameOf(m.actor), target: ctx.nameOf(m.target),
    rating: m.rating ? String(m.rating).toUpperCase() : '',
    phase: m.phase || '', culture: m.culture || '',
    count: m.count ?? '', bodies: m.bodies ?? '', clock: m.clock || '',
    name: m.name || '', zone: m.zone || '',   // phenomenon name + zone (unleashed/cataclysm)
  };
  return template.replace(/\{(\w+)\}/g, (_, k) => (vars[k] !== undefined ? vars[k] : ''));
}

// Render a pattern's microstory: pick one of its templates (variety) and fill it. Falls back
// to the pattern id if no prose is registered, so a missing template is visible, not silent.
function renderMicrostory(patternId, m, ctx) {
  const templates = PATTERN_TEMPLATES[patternId];
  if (!templates || !templates.length) return `[${patternId}]`;
  return fillPatternTemplate(pick(templates), m, ctx);
}

// --- relationships & impressions (§6.2) -------------------------------------

// The entity id of the relationship from→to, or null. (DataScript assigns numeric eids.)
function relationshipEid(from, to) {
  const res = ds.q(
    '[:find ?e :in $ ?from ?to :where [?e "kind" "relationship"] [?e "from" ?from] [?e "to" ?to]]',
    db(), from, to,
  );
  return res.length ? res[0][0] : null;
}

// from's standing toward to (0 if they have no relationship yet).
export function getCharge(from, to) {
  const res = ds.q(
    '[:find ?c :in $ ?from ?to :where [?e "kind" "relationship"] [?e "from" ?from] [?e "to" ?to] [?e "charge" ?c]]',
    db(), from, to,
  );
  return res.length ? res[0][0] : 0;
}

// Adjust from→to standing by delta, creating the relationship if absent.
export function bumpRelationship(from, to, delta, role = 'peer') {
  const eid = relationshipEid(from, to);
  if (eid != null) {
    const cur = getCharge(from, to);
    transact([{ ':db/id': eid, charge: cur + delta }]);
  } else {
    transact([{ ':db/id': -1, kind: 'relationship', from, to, charge: delta, role }]);
  }
}

// Record an impression (source forms a view about target, caused by an event) and fold
// its value into the source→target relationship charge (WAWLT: impressions sum into charge).
export function addImpression(source, target, value, causeEventId, role = 'peer') {
  transact([{
    ':db/id': -1, kind: 'impression',
    source, target, value, cause_event_id: causeEventId ?? -1,
  }]);
  bumpRelationship(source, target, value, role);
}

// All impressions source holds about target, newest cause first is not guaranteed —
// returns [{value, cause_event_id}].
export function impressionsOf(source, target) {
  return ds.q(
    '[:find ?v ?cause :in $ ?s ?t :where [?e "kind" "impression"] [?e "source" ?s] [?e "target" ?t] [?e "value" ?v] [?e "cause_event_id" ?cause]]',
    db(), source, target,
  ).map(([value, cause_event_id]) => ({ value, cause_event_id }));
}

// Does source hold a grudge (net-negative standing) toward target?
export function hasGrudge(source, target) {
  return getCharge(source, target) < 0;
}

// Memory loss (§14.4): a degraded egocast drops the mind's *least-charged* impression — the
// strongest grudges/bonds are the last to go. Returns the forgotten value, or null.
export function forgetWeakestImpression(source) {
  const rows = ds.q(
    '[:find ?e ?v ?t :in $ ?s :where [?e "kind" "impression"] [?e "source" ?s] [?e "value" ?v] [?e "target" ?t]]',
    db(), source,
  );
  if (!rows.length) return null;
  rows.sort((a, b) => Math.abs(a[1]) - Math.abs(b[1]));
  const [eid, value, target] = rows[0];
  transact([[':db/retractEntity', eid]]);
  bumpRelationship(source, target, -value);  // remove its contribution to the cached charge
  return value;
}

// --- retrospective sifting (§7.2) -------------------------------------------

// Run all patterns over the current store. Returns matched microstories:
//   [{ pattern, actor, target, text, spawn, surprise }]
// opts: { focusVesselId, cultureCounts } — live game context a pattern may need
// (e.g. "Last of a culture" needs current per-culture vessel counts).
export function sift(opts = {}) {
  const ctx = {
    db: db(), q: (qs, ...p) => ds.q(qs, db(), ...p), query, getCharge, hasGrudge,
    focusVesselId: opts.focusVesselId || null,
    cultureCounts: opts.cultureCounts || {},
    cultureClockFill: opts.cultureClockFill || {},  // faction-clock fill ratio per culture
    nameOf: opts.nameOf || ((x) => x),   // resolve a vessel id → designation for narration
  };
  return runPatternSet(PATTERNS, ctx, 'retrospective');
}

// Incremental sifting (§7.3): run the foreshadow detectors over the store + live context
// (clocks, co-location). opts adds `live: { nearDoom, coLocated }`.
export function incrementalSift(opts = {}) {
  const ctx = {
    db: db(), q: (qs, ...p) => ds.q(qs, db(), ...p), query, getCharge, hasGrudge,
    cultureCounts: opts.cultureCounts || {},
    nameOf: opts.nameOf || ((x) => x),
    live: opts.live || {},
  };
  return runPatternSet(FORESHADOWS, ctx, 'foreshadow');
}

function runPatternSet(set, ctx, kind) {
  const matches = [];
  for (const pattern of set) {
    try {
      const found = pattern.detect(ctx) || [];
      for (const m of found) {
        matches.push({
          pattern: pattern.id,
          kind,
          actor: m.actor || null,
          target: m.target || null,
          text: renderMicrostory(pattern.id, m, ctx),  // prose from data/patterns-text.js (§8/#1)
          spawn: pattern.on_match ? pattern.on_match(m, ctx) : null,
          surprise: m.surprise ?? pattern.surprise ?? 1,
        });
      }
    } catch (_) { /* a pattern failing must not break the tick */ }
  }
  return matches;
}

// Surprise ranking (§7.3 "Select the Unexpected"): pick the least-expected match, where
// "expected" grows with how often that pattern has fired recently. `recentCounts` maps
// pattern id → times surfaced lately. Returns the chosen match (or null).
export function selectUnexpected(matches, recentCounts = {}) {
  if (!matches.length) return null;
  let best = null, bestScore = -Infinity;
  for (const m of matches) {
    const seen = recentCounts[m.pattern] || 0;
    const score = (m.surprise || 1) / (1 + seen);   // rarer + less-seen ⇒ higher
    if (score > bestScore) { bestScore = score; best = m; }
  }
  return best;
}

// Helper for game.js: count current vessels of a culture (used by "Last of a culture").
export { db as siftDb };
