# Signal Lost — Design Doc: Story Sifting + BitD Position/Effect/Clocks

**Audience:** Claude Code (implementer). **Status:** spec to build from. **Scope:** replace the binary skill-check + phase-flavor narration with (a) Blades-in-the-Dark *position × effect* resolution, (b) BitD *clocks* for goal/danger pacing, and (c) a *full Felt-style story-sifting engine* over a structured event log. The zero-player frame is preserved: vessels act autonomously; every BitD decision a human GM/player would make is replaced by a **heuristic** specified here.

> **How to use this doc.** Sections 1–3 are orientation. Sections 4–8 are the five components, each with the data shapes, heuristics, and tick rules to implement. Section 9 is the consolidated data model. Section 10 is the file-by-file change plan. Section 11 is build order with go/no-go thresholds. Read Section 2 against the live code before changing anything — line/function references are from the current `vuvko-lab/signal-lost` `main`.

---

## 1. Design goals & the core reframe

The game already *rolls* and *narrates*, but it never *records what it rolled*, and narration is keyed only to phase, so the dice and the text are uncorrelated. The reframe splits two concerns that are currently tangled:

- **Resolve** — a vessel attempts an approach against an obstacle; a graded roll under a *position* and *effect* produces an outcome and (on partial/miss) a *consequence*.
- **Recognize** — the outcome is written to the log **as a structured fact**; clocks advance; a Felt-style **sifter** queries the accumulated facts for dramatically-charged patterns and surfaces microstories.

Narration becomes the *last* step and draws on the resolved fact and any sifted pattern — never the reverse.

**Invariants to preserve:**
- Zero-player. No human input drives resolution. Culture (the vessel's AI paradigm) is the personality that stands in for player choice.
- The **7-phase spine stays**: `IDLE → SIGNAL → TRAVERSE → BREACH → FAULT → CORE → REBOOT`. Phases still sequence a mission arc. **Phases may be skipped** — already supported by the mission-structure builder, and now *also* skippable at runtime when a goal clock fills early (Section 5.4).
- Energy (0–10) becomes the **stress/resistance pool** (the BitD-stress analog). Integrity (0–10) stays as durability/HP.
- Reuse the existing `tools/` template pipeline (`template-tournament.mjs`, `llm-judge.mjs`, `dedup-templates.mjs`, `check-vars.mjs`) for the expanded template set.

---

## 2. Current architecture (read before editing)

All references are to the current code.

**Resolution — `js/game.js`, `skillCheck()`:**
```
function skillCheck(vessel, skillNames, baseDifficulty) {
  const best = Math.max(...skillNames.map(s => skills[s] || 1));
  const difficulty = baseDifficulty + Math.floor((vessel.mission.arc_count||0)/3);
  return (randInt(1,20) + best) >= difficulty;   // BOOLEAN — margin is discarded
}
```
This is already a d20 + modifier vs DC roll with a depth scaler (`arc_count`). It returns a boolean; the margin (the raw material for degrees of success) is thrown away. Three action ratings exist: `hardware`, `interface`, `research`, each initialized at `1` (`skills: { hardware: 1, interface: 1, research: 1 }`).

**Effects — `PHASE_EFFECTS` (per-phase stat mutations):** `SIGNAL` `[interface,research]` DC10; `TRAVERSE` `[research,hardware]` DC10; `BREACH` `[hardware,interface]` DC12 (fires 30% of ticks); `FAULT` `[hardware,research]` DC14; `CORE` `[interface,research]` DC12; `IDLE`/`REBOOT` recover. The `skillCheck` boolean gates a stat delta and is then **discarded** — it never reaches the log.

**Event log — per vessel `vessel.log: []`, entry shape `{ time, text, phase, isEvent }`** (plus specialized variants: `dmgEntry`, `deathEntry`, `lootEntry`, `arcEntry`, `transEntry`). The log is **capped at 100** (`vessel.log.shift()`), so retrospective history is shallow.

**Two-actor events — `checkInteraction()`** builds a weighted candidate list of other vessels that share something (`distress` if other integrity ≤ 3, `relay`, `faction` = same culture, `location`, `directive`), picks one, and writes **mirrored entries to both vessels' logs**. Nothing is persisted: the interaction renders to text and is forgotten.

**Narration — `fillTemplate()`** is pure variable substitution (`{integrity}`, `{energy}`, `{rand:40-95}`, `{culture_speech}`, `{glitch_event}`, `{zone}`, `{npc}`…). Templates live in `PHASE_TEMPLATES[phase]` (arrays, selected by `pick()`), plus `RELAY_TEMPLATES` and scripted multi-entry `PHASE_SCENES`. **Templates are keyed only on phase, never on outcome.** `applyFactionVoice()` post-processes text per culture.

**Cultures — `CULTURES` (`js/data.js`)**: `determinist` (basis: rule-based/expert systems), `stochast` (statistical/ML), `swarm`, `recursive`, `archivist`. Each has `name`, `basis`, `traits`, `speech`. **`FACTION_DESIRES[culture].desire`** is a long-term goal string per culture — the natural seed for faction clocks (Section 5.3).

---

## 3. Target architecture — the per-tick loop

Replace the current `tick()` body with this pipeline. Each vessel tick:

1. **Choose approach.** From the current phase's obstacle, pick which action rating to use (`hardware`/`interface`/`research`) — biased by culture and chassis (Section 4.1). This is the "angle."
2. **Set position & effect** via heuristics (Section 4.2–4.3).
3. **Roll** the graded resolution (Section 4.4) → outcome tier `{crit, success, partial, miss}` + margin.
4. **Derive consequence** on partial/miss (severity = f(position, tier), Section 4.5).
5. **Resist?** Culture decides whether to spend Energy to reduce the consequence (Section 4.6); items may nullify specific types.
6. **Apply to clocks** (Section 5): effect → ticks on the goal clock; surviving consequence severity → ticks on a danger clock. Handle clock completion (mission success / doom / phase skip).
7. **Write the fact** — a structured event into the DataScript store *and* a rendered entry into `vessel.log` for the UI (Section 6).
8. **Persist relationships** from any two-actor interaction (Section 6).
9. **Sift** — run incremental + retrospective patterns over the store (Section 7); if a microstory is recognized, surface it and optionally spawn a clock/mission.
10. **Narrate** — select a template keyed on `(phase × outcome)` or on the sifted pattern, fill, apply faction voice (Section 8).

---

## 4. Component 1 — BitD Position + Effect resolution

This is the part requiring real heuristics, because BitD's position and effect are normally set by a human GM. Below, each is a deterministic-plus-noise function of vessel + situation + culture. **All thresholds are tunable constants; expose them in `js/data.js`.** Attributes are split mind/body (§14): cognitive actions resolve off mind skills (`interface`, `research`), physical actions off the body's `actuation` + chassis + implants.

### 4.1 Choosing the approach (the "angle")

A mission goal clock is *about the obstacle, not the method* (BitD: clocks named "Interior Patrols," not "Sneak Past Guards"). Each tick the vessel selects one action rating to apply. Selection is **weighted-random** (this is the Ceptre-style nondeterministic forward-chaining among applicable actions — see Section 7.4), weighted by:

- **Culture bias** (from `CULTURES[c].basis`): `determinist` → favors `interface` (protocol/handshakes); `stochast` → `research` (pattern/inference); `swarm` → whichever rating allies are *also* using (consensus); `recursive` → recompute, rotate ratings; `archivist` → `research`/`interface` (catalog/parse).
- **Chassis type** (`CHASSIS_TYPES`: utility/combat/recon/science) → +weight to the matching rating.
- **Phase default** (preserve current mapping): `BREACH` leans `hardware`/`interface`, `SIGNAL`/`CORE` lean `interface`/`research`, `TRAVERSE` leans `research`/`hardware`, `FAULT` leans `hardware`/`research`.

Record the chosen rating on the fact (`action_rating`) — the sifter and narration both read it.

### 4.2 Position heuristic (governs *consequence severity*, not success odds)

Position ∈ `{controlled, risky, desperate}`. Compute an **exposure score** and bucket it. Higher exposure → more desperate → worse consequences.

| Signal | Contribution to exposure |
|---|---|
| Integrity | `+ (10 − integrity) * 0.6` — low durability = less margin |
| Energy (resistance reserve) | `+ (10 − energy) * 0.4` — can't afford to resist = exposed |
| Arc depth | `+ floor(arc_count / 3)` — reuse the existing `arcBonus` scaler |
| Phase danger | `IDLE/REBOOT: −2`, `TRAVERSE/SIGNAL: 0`, `BREACH/CORE: +2`, `FAULT: +3` |
| Nearest danger clock fill | `+ 3 * (filled/size)` of the most-filled active danger clock |
| Culture stance | `determinist −1.5`, `archivist −1`, `recursive 0`, `swarm −1 if allies present else +1`, `stochast +2` |

Bucket: `exposure ≤ 1 → controlled`; `≤ 4 → risky`; `else → desperate`. Add ±1 random jitter before bucketing so identical states don't always read identically (the existing code already jitters tick delays for the same reason).

### 4.3 Effect heuristic (governs *how much a success accomplishes* → goal-clock ticks)

Effect ∈ `{limited, standard, great}`. BitD sets effect from **potency, scale, quality/tier**. Map:

- **Quality** = `best_skill − obstacle_difficulty_tier`. `≥ +3 → +1 effect band`; `≤ −3 → −1 band`. (`best_skill` from 4.1's chosen rating; obstacle tier from the clock size, Section 5.1.)
- **Scale/potency** = does the vessel have a matching advantage? `+1 band` if any of: chassis type matches the obstacle's preferred rating; a relevant `LOOT`/item is held; the action aligns with this culture's `FACTION_DESIRES` (e.g., a Stochast gathering data on a `SIGNAL` obstacle).
- **Mismatch** = `−1 band` if approach is off-type (e.g., a `recon` chassis brute-forcing with `hardware`).

Start at `standard`, apply bands, clamp to `{limited, standard, great}`.

### 4.4 The graded roll (upgrade `skillCheck`)

Keep the d20. Replace the boolean return with an outcome tier from the **margin**:

```
margin = (randInt(1,20) + best_skill) − difficulty        // difficulty = base + floor(arc_count/3)
crit    : nat-20  OR margin ≥ +8     → full success, +1 effect band (or clear 1 danger tick)
success : margin ≥ 0                 → goal progress at effect; no consequence
partial : −6 ≤ margin < 0            → goal progress at (effect − 1, min limited); ONE consequence
miss    : margin < −6                → no goal progress (or worse position); ONE consequence, +1 severity
```
(Bands tunable; these mirror BitD's 6 / 4–5 / 1–3 ladder with a d20.) **Position does not change these bands** — it changes the *severity* of the consequence on partial/miss (4.5). Effect sets the *magnitude* of progress (Section 5.2).

### 4.5 Consequences (taxonomy, mapped to Signal Lost)

BitD's five consequence types, mapped:

| BitD type | Signal Lost realization |
|---|---|
| **Reduced effect** | goal clock ticks one fewer this action |
| **Complication** | tick a **danger clock** (1/2/3 segments by severity) — the primary failure channel |
| **Lost opportunity** | this approach is closed for N ticks; vessel must rotate rating |
| **Worse position** | next action's exposure +2 (carryover flag on the vessel) |
| **Harm** | integrity loss (lesser 1 / standard 2 / severe 3); severe can route to the death path |

**Severity from position × tier:**

| | partial | miss |
|---|---|---|
| controlled | minor (1) | standard (2) |
| risky | standard (2) | serious (3) |
| desperate | serious (3) | severe (3 + harm) |

Choose the consequence *type* by phase/situation (e.g., `BREACH` → complication on a "Detected" clock; `FAULT` → harm; `TRAVERSE` → lost opportunity/worse position). Record type + severity on the fact.

### 4.6 Resistance — Energy as the stress pool

When a consequence would land, the vessel may **resist** to reduce it by one severity step (or nullify harm). Cost mirrors BitD `stress = 6 − highest die`:

```
resist_roll = randInt(1,6) [+ resolve-like modifier: use the vessel's *unused* best skill, capped]
energy_cost = max(0, 6 − resist_roll)         // a good roll is cheap; crit (6) clears 1 energy
energy = max(0, energy − energy_cost)
consequence.severity −= 1 (min 0)             // nullified if it drops to 0
```
**Culture decides whether to resist** (the player-choice substitute): `determinist`/`archivist` resist to preserve integrity/protocol; `swarm` resists if allies present; `recursive` resists when `energy > 5`; `stochast` rarely resists — it accepts consequences (bold play, and a rich source of grudges to sift). Resisting when `energy == 0` is impossible → consequence lands in full and may set a "depleted" impression.

**Items** (`LOOT`) can *nullify a specific consequence type* without Energy (e.g., a repair cell nullifies one Harm; a firmware patch nullifies one Complication). Consume the item; record it on the fact.

---

## 5. Component 2 — Clocks

A `Clock = { id, name, kind, size, filled, owner, links }` where `kind ∈ {goal, danger, faction, race}`, `size ∈ {4,6,8}`, `filled ∈ [0,size]`. **Name clocks after the obstacle, not the method.**

### 5.1 Clock sizing (obstacle complexity → tier)

`4` = complex, `6` = more complicated, `8` = daunting. Size the **mission goal clock** from arc depth and phase set; size **danger clocks** from the phase (`BREACH`/`CORE`/`FAULT` → 6–8; `TRAVERSE`/`SIGNAL` → 4). The clock size *is* the obstacle difficulty tier used in the effect heuristic (4.3) and as the `base` difficulty in the roll (4.4).

### 5.2 Tick rules

- **Goal clock** advances on `success`/`crit` by **effect**: `limited → +1`, `standard → +2`, `great → +3`; `crit → +1` extra. `partial` advances by `effect − 1` (min 0).
- **Danger clock** advances on a surviving **complication** by severity: minor `+1`, standard `+2`, serious `+3`.
- A **crit** may *remove* a tick from the most-filled danger clock instead of adding goal progress (vessel "buys back" exposure) — culture-dependent (`determinist` prefers this; `stochast` always pushes goal).

### 5.3 Clock layout per mission (layered + racing + faction)

- **One goal clock per mission arc**, e.g. `"Reach the Core"` / `"Recover the Dataset"`. Filling it = objective achieved → advance to `REBOOT`/end (Section 5.4).
- **Per-phase danger clocks** (BitD "layers"): each phase that can fail owns a danger clock, e.g. `BREACH → "Security Alert"`, `FAULT → "Cascade Failure"`, `CORE → "Architect Trace"`. Filling a danger clock fires the **worst outcome** for that layer (alarm → forced `FAULT`; cascade → severe harm; trace → the Architect faction acts against the vessel).
- **The mission is a racing pair**: goal clock vs the active danger clock(s). Objective-before-doom is the core tension of every arc; surface both in the UI.
- **Faction clocks** (macro layer): one long-term clock per culture seeded from `FACTION_DESIRES[c].desire` (e.g. Determinist `"Restore protocol compliance"`, Stochast `"Gather training data"`, Swarm `"Reconnect lost units"`). Ticked forward when that culture's vessels complete missions, and by global phenomena (reuse `state.global_events`). These never "fail" the player — they reshape the world (new priority missions, shifted zone control), exactly as BitD faction clocks do.

### 5.4 Phase skipping via clocks (linked clocks)

The user's requirement "some phases can be skipped" is now mechanical, not just generation-time:
- If the **goal clock fills before the phase sequence completes**, skip remaining non-terminal phases and jump to `REBOOT` (a *linked-clock* completion: finishing the goal "unlocks" the exit).
- If a **danger clock fills**, it may *insert* a phase (e.g., a filled `BREACH` "Security Alert" forces an unplanned `FAULT`) — the engine already splices `FAULT` in `buildMissionStructure`; reuse that path, now triggered by a clock instead of a flat `Math.random()`.
- Keep `buildMissionStructure`'s existing ability to omit phases at generation time; clocks add *runtime* skip/insert on top.

---

## 6. Component 3 — The event log as siftable facts (keystone)

This is the single change everything else depends on: **write the resolved outcome as structured data**, not just rendered text. (The world model that holds these facts — its physical/mesh topology and lazy generation — is specified in §13.)

### 6.1 The fact (structured event)

On every resolution, write an event entity (and mirror the human-readable line into `vessel.log` for the UI, keeping the 100-cap *only* on the text log — the structured store is uncapped):

```
event = {
  id, t,                       // monotonic tick index (do NOT rely on the capped text log for history)
  type,                        // 'attempt' | 'interaction' | 'clock_fill' | 'phase_change' | 'death' | ...
  actor,                       // vessel id
  target,                      // vessel/npc id or null
  phase, action_rating,        // 'BREACH', 'hardware'
  position, effect,            // 'desperate', 'great'
  outcome, margin,             // 'partial', -3
  consequence,                 // { type, severity } | null   (post-resistance)
  resisted, energy_spent,      // bool, int
  clock_deltas,                // [{clock_id, delta}]
  culture, zone, loot,         // context for sifting + narration
}
```

### 6.2 Persisting relationships (make `checkInteraction` durable)

Today interactions render and vanish. Persist them as **relationship** and **impression** entities, following the WAWLT model (WAWLT §4.1: storyworld entities include *characters, events, relationships, and impressions*; a **relationship** stores one character's view of another plus a numeric **charge**; an **impression** is an evaluation formed from a specific cause event and points back to that event):

```
relationship = { from, to, charge, role }                 // charge>0 trust, <0 grudge
impression   = { source, target, value, cause_event_id }  // formed by an event; sums into charge
```
A failed `distress` interaction (vessel A does not aid dying vessel B, or A's action harms B) writes a **negative impression** on B→A; later sifting reads it (Section 7.2 "grudge" pattern). This is the "humiliating failed roll → grudge → later revenge" loop you named — now it has a place to live.

---

## 7. Component 4 — Full Felt-style story sifting

Per your choice, build the real engine, not ad-hoc recognizers.

### 7.1 Store: DataScript

Felt is "a simple story sifting and simulation engine" whose state is held in a **DataScript** database (the WAWLT architecture stores the storyworld in DataScript, managed by Felt). Vendor DataScript (JS build) into the project and load it from `index.html`. Mirror every entity from Section 9 into the store as triples. The store is the **single source of truth for history**; `vessel.log` becomes a render cache. Patterns that reason about who-can-reach-whom use the `physically-reachable` / `mesh-reachable` predicates defined in §13.

### 7.2 Sifting patterns

A sifting pattern is a query that matches a *narratively-charged sequence* of events. Follow the canonical Felt shape (from the Felt README — the "violation of hospitality" pattern: a guest enters a town, a resident shows hospitality, then that same resident harms the guest, with a `not-join` guard that the guest never left in between):

```
; Felt's reference pattern (the shape to imitate)
(eventSequence ?e1 ?e2 ?e3)
[?e1 eventType enterTown]      [?e1 actor ?guest]
[?e2 eventType showHospitality][?e2 actor ?host] [?e2 target ?guest]
[?e3 tag harm]                 [?e3 actor ?host] [?e3 target ?guest]
(not-join [?eMid] (eventSequence ?e1 ?eMid ?e3)
  [?eMid eventType leaveTown] [?eMid actor ?guest])
```

Author the Signal Lost equivalents as data (new `js/patterns.js`). Minimum starter set, each mapping to a microstory and, optionally, a spawned clock or priority mission:

- **Betrayed signal** (hospitality→harm, direct port): vessel A relays/aids vessel B (`interaction` with positive effect), then later A harms B or ignores B's `distress` → write grudge impression; surface "B remembers A's silence."
- **Pyrrhic breach**: a `BREACH`/`CORE` goal clock fills *while* the layer's danger clock is ≥ 75% → "won the room, but the trace is closing." Foreshadows doom.
- **Cascade of failures**: same vessel logs ≥ 3 `miss` outcomes on the same `action_rating` within a window → "the {rating} subsystem is failing it" → degrade that rating's flavor; candidate for a self-repair mission.
- **Rival ascends**: vessel A's repeated successes against the same faction clock that B opposes → tension between A and B's cultures (mirror the Nemesis "rival gains when you fail" idea, but built from sifted facts, not a copied mechanism).
- **Last of a culture**: a culture's vessel count drops to 1 while its faction clock is < 50% → elegiac microstory; bias that vessel desperate.

### 7.3 Incremental sifting (prospective / foreshadowing)

Retrospective sifting recognizes a story after it completes; incremental sifting (the Winnow approach) keeps a pool of **partial** matches that evolve as each new fact arrives, so the system can *foreshadow*. Implement a lightweight incremental layer: maintain open partial-matches; when a pattern is one event from completing (e.g., a danger clock at `size−1`, or a grudge impression present and the two vessels now share a `location`), emit a *foreshadow* microstory ("proximity alert: B is here") before the payoff fires. When many patterns match at once, rank by surprise (the "Select the Unexpected" heuristic) and surface the least-expected one; do not dump all matches.

### 7.4 Ceptre note (action selection)

Felt's state-transition function is inspired in part by **Ceptre**, a linear-logic language whose forward-chaining fires applicable rules **nondeterministically** — i.e., when several actions' preconditions hold, which fires is a (weighted) choice. The approach selection in 4.1 *is* this: keep the existing weighted `pick()` as the nondeterministic chooser among applicable approaches. No new machinery needed — just be aware this is the conceptual model, and keep approach preconditions explicit so the choice set is well-defined.

---

## 8. Component 5 — Narration re-keying

`PHASE_TEMPLATES[phase]` becomes `PHASE_TEMPLATES[phase][outcome]` (`outcome ∈ {crit, success, partial, miss}`) at minimum, so the text finally matches the dice. The richer path: **pattern-attached templates** — when the sifter surfaces a microstory, narration draws from templates keyed to that *pattern*, with the phase pool as fallback.

- Extend `fillTemplate` with new tags the fact supplies: `{position}`, `{effect}`, `{outcome}`, `{consequence}`, `{clock:name}` (renders fill state, e.g. "Security Alert ▰▰▱▱"), `{rival}`, `{grudge}`.
- Keep `applyFactionVoice` unchanged — it post-processes regardless of outcome keying.
- **Reuse the `tools/` pipeline** to author and prune the expanded set: `template-tournament.mjs` to rank variants, `llm-judge.mjs` / `narrative-judge.mjs` for quality, `check-vars.mjs` to validate the new tags resolve, `dedup-templates.mjs` to keep the outcome buckets distinct. This is exactly the "scale template authoring with an LLM-as-judge pipeline" you already built; point it at the new `(phase × outcome)` and pattern buckets.

> Keep `PHASE_SCENES` as scripted punctuation, but have their beats **also emit structured facts** so set-pieces participate in sifting; otherwise they're invisible to the engine.

---

## 9. Consolidated data model (new/changed)

```
Vessel  →  splits into Mind + Body (see §14: ego/morph, coherence, implants, egocast); both also carry { exposure_carry, open_partial_matches }
Clock      = { id, name, kind:'goal'|'danger'|'faction'|'race', size:4|6|8, filled, owner, links[] }
Event      = { id, t, type, actor, target, phase, action_rating,
               position, effect, outcome, margin,
               consequence:{type,severity}|null, resisted, energy_spent,
               clock_deltas[], culture, zone, loot }
Relationship = { from, to, charge, role }
Impression   = { source, target, value, cause_event_id }
Pattern      = { id, name, query, microstory_templates[], on_match(spawn_clock?|spawn_mission?) }
```
Constants to expose in `js/data.js`: `POSITIONS`, `EFFECTS`, `OUTCOME_BANDS`, `CONSEQUENCE_SEVERITY[position][tier]`, `CLOCK_SIZES`, `EFFECT_TICKS`, `CULTURE_STANCE` (position bias + resist policy + crit policy), `APPROACH_WEIGHTS`.

---

## 10. File-by-file change plan

- **`js/data.js`** — add the constants above; re-key `PHASE_TEMPLATES` to `[phase][outcome]`; keep `CULTURES`/`FACTION_DESIRES` but they now drive position/effect/clock bias; new tags documented for `fillTemplate`.
- **`js/game.js`** — replace `skillCheck` with `resolveAction(vessel, rating, clock) → {tier, position, effect, margin, consequence}`; rewrite `PHASE_EFFECTS` to call it, write a structured `Event`, tick clocks, then apply resistance; make `checkInteraction` persist `Relationship`/`Impression`; add clock advance/complete handlers (mission success, doom, phase skip/insert); call the sifter each tick; rewrite `tick()` to the Section 3 pipeline.
- **`js/clocks.js`** *(new)* — clock CRUD, tick, completion dispatch, racing/linked/faction logic.
- **`js/sift.js`** *(new)* — DataScript store init, entity upserts, pattern runner (retrospective), incremental partial-match pool, surprise ranking.
- **`js/patterns.js`** *(new)* — the sifting patterns as data (Section 7.2).
- **`js/ui.js`** — render goal/danger clocks (segmented dials), position/effect labels per entry, and surfaced microstories; the "monitoring console" gets clock dials.
- **`index.html`** — vendor + load DataScript and the new modules.
- **`tools/`** — extend `check-vars.mjs` for the new tags; rerun `template-tournament`/`llm-judge` on the new buckets.

---

## 11. Build order & go/no-go thresholds

**M1 — Resolution + clocks (alpha, ~1 week).** Graded `resolveAction`; Energy resistance; one goal clock + one danger clock per mission; outcomes tick clocks; goal-fill skips remaining phases; clocks rendered in UI. Write structured `Event`s to a store but **no sifting yet**. *Go when:* watching one vessel, you can see the goal clock race the danger clock and a string of failures visibly fill doom; the narrated text matches the rolled outcome.

**M2 — Persistence + sifting core.** Persist `Relationship`/`Impression` from interactions; stand up DataScript; port 3–4 patterns (Section 7.2); surface one microstory. *Go when:* a failed rescue creates a grudge that later visibly changes a vessel's text/behavior when the two meet.

**M3 — Full engine (beta, ~1 month).** Incremental sifting + foreshadowing + surprise ranking; faction clocks from `FACTION_DESIRES`; pattern-attached templates via the `tools/` pipeline; culture-driven position/effect trading. *Go when:* two runs of the same seed diverge into recognizably different sifted stories.

**Thresholds that change the plan (carry over from prior design discussion):**
- Too many patterns firing → invest in surprise-ranking before adding patterns.
- Text feels repetitive → widen grammar/template breadth before adding mechanics (this was the explicit Coherence failure mode).
- A milestone slips → ship the structured-but-unsifted version (M1 is a complete game on its own); add sifting in an update.
- If sifting can't produce a *meaningful* (non-random) microstory in M2, shrink the pattern set rather than grind — curate, don't accumulate.

---

## 12. Open decisions for implementation

- Exact margin bands and exposure thresholds (4.2–4.4) are guesses; tune against playtest logs using `tests/simulate.mjs` and `tools/narrative-judge.mjs`.
- Whether faction clocks should ever *end the world* (global fail state) or only reshape it — recommend reshape-only for now.
- Whether to surface clocks numerically or only as filling dials (recommend dials + name; keep the exact margins hidden to preserve mystery).

---

## 13. World model: topology, connectivity & lazy generation

**Gap this closes.** Sections 1–12 inherited the code's flat world: `createWorld()` builds an unordered list of `{type, label}` zones, `vessel.location` is a label string, and the only "adjacency" is `pickContestableZone` matching zone *type* — so every zone is implicitly reachable from every other and **connectivity is unmodeled.** Worse, Signal Lost has two fundamentally different kinds of travel that the flat model conflates: a **physical body** that moves through space, and an **AI/signal** that moves through the **mesh**. These are different graphs, with different edges and different gating. Model them separately.

### 13.1 Two graphs

- **`PhysicalGraph`** — nodes are sites (the existing zones); edges are physical routes with a cost and a passability flag (an edge can be blocked by an `OBSTACLE`, a collapse, flooding, a `FAULT` hazard). A vessel's **body** occupies one node and may only move along edges. This is what `TRAVERSE` traverses.
- **`MeshGraph`** — nodes are mesh-capable points (relay towers, satellite uplinks, broadcasting caches, vessels with a working uplink); edges are **logical links computed from infrastructure** — the global `satellite_health` backbone + local relay coverage + range — **not** physical adjacency. The AI's signal / coordination / data moves here, and only **from a node where it has mesh access** ("AIs can only travel via the mesh from a certain point"). Two vessels far apart in space can be mesh-adjacent; two vessels in the same room can be mesh-isolated if the backbone is down.

The two graphs overlap (a vessel is a node in both) but are never the same edge set.

### 13.2 Agent presence

- `body_node` — node in `PhysicalGraph`; always exists; the chassis. Moves only along physical edges.
- `mesh_access` — derived each tick: `(local relay coverage > 0) AND (a satellite path exists given satellite_health)`. This generalizes the current binary `satellite_health > 0` gate into graph reachability. Determines whether the vessel can take mesh actions/interactions at all.
- **Worldbuilding fork — now resolved ON (see §14).** `mesh_presence` — *a mind itself relocates across the mesh*: it can egocast out of a doomed body to a relay/cache (as an infomorph) or a reachable spare chassis, preserving the ego at the cost of the body. This is the ego/morph model specified in §14. (It was a large mechanic to take on deliberately — and we have.)

### 13.3 What the two graphs govern

- **Movement.** Body on `PhysicalGraph` during `TRAVERSE`; (only if `mesh_presence` is on) mind on `MeshGraph`, from access points only.
- **Interaction availability** (refine `checkInteraction`): a **physical** encounter (`location` type) requires `PhysicalGraph` co-presence (same node, optionally an adjacent one); a **mesh** interaction (`faction`/`relay` types) requires `MeshGraph` reachability between the two vessels under current infrastructure. The `distress` type splits along this seam, and the split is dramatically rich: a **mesh distress call** reaches everyone mesh-reachable, but **only a physically-reachable vessel can actually help** — a would-be rescuer may *hear* the call and be unable to reach the body. That gap is exactly the kind of charged situation the sifter should surface.
- **Sifting predicates** (used by §7.2): add `physically-reachable(A, B, t)` and `mesh-reachable(A, B, t)`. The "Betrayed signal" pattern then *splits* into a **mesh betrayal** (heard the call, refused to relay, or fed false coordinates) and a **physical betrayal** (was right there at the same node and did not help) — two different recognizable stories from the same substrate.
- **Isolation & doom.** No `mesh_access` = isolated (can't coordinate or call for aid — bias position toward desperate, and hit Swarm/Stochast hardest since they lean on the network); no passable physical edge out of a node = **stranded** (feeds danger/doom clocks and the "Last of a culture" pattern).

### 13.4 Lazy generation — two frontiers

Never instantiate the world up front (replace `createWorld`'s eager zone list). Split the world into a **committed layer** (in the DataScript store: entities, statuses-over-time, relationships/impressions, contacted nodes, traversed edges, faction state — everything a pattern can reference) and a **lazy layer** (unexplored physical neighbors, undiscovered mesh nodes).

- **Physical frontier.** When a body reaches a node, generate its physical neighbors on demand (seeded: `hash(node-id) → PRNG`, so regeneration is stable) and **commit the edge actually traversed**. The explored map is exactly as large as where bodies have been.
- **Mesh frontier.** A vessel can **discover a mesh node it cannot physically reach** — it picks up a distant signal. Commit the node on contact; but **mesh edges are computed, not stored** — recompute reachability whenever infrastructure changes (a satellite dies → the mesh partitions; a relay is repaired → a region reconnects).

This is the Ironsworn solo move applied to space: *don't pre-author the world; Ask the Oracle when a vessel arrives, then commit the answer as canon.* "Very little explored area" is the normal, cheap state.

### 13.5 Connectivity consistency rule (keystone for this section)

Sifting requires referential consistency over time, so the two graphs obey different mutability rules:

- **Nodes and events are immutable history.** Once committed, never regenerate or contradict.
- **Physical edges, once traversed, are immutable.** A route a body has used stays existing; a body's movement history must remain coherent for sifting.
- **Mesh reachability is a computed, dynamic relation** over committed mesh nodes + current infrastructure. It *changes over time* — and that's a feature (a vessel that was mesh-connected goes dark when its relay falls). The sifter never recomputes the past: it queries committed facts like "A mesh-contacted B at t" and "A traveled X→Y at t." The `impression.cause_event_id` pointer (§6.2) pins any *referenced* fact as frozen — once a grudge cites "the silence at Sector 9," that event can never be regenerated away.

### 13.6 New shapes & file impact

```
PhysicalNode = { id, type, label, generated_at }
PhysicalEdge = { a, b, cost, passable, blocked_by? }    // immutable once traversed
MeshNode     = { id, kind:'relay'|'satellite'|'cache'|'vessel', coverage }
meshReachable(a, b) : computed from satellite_health + relay coverage + range
Vessel += { body_node, mesh_access }
```
- `data.js`: graph scaffolding + seeded neighbor generator; retire the eager zone list.
- `game.js`: move bodies on `PhysicalGraph` in `TRAVERSE`; compute `mesh_access` per tick; refine `checkInteraction` to gate `location` on physical co-presence and `faction`/`relay` on mesh reachability.
- `sift.js`: implement the `physically-reachable` / `mesh-reachable` predicates used by §7.2 patterns.
- `ui.js`: render two layers — a physical map of visited nodes/edges, and a mesh overlay showing current reachability (which lights up and partitions as infrastructure changes).

---

## 14. Mind/body separation & attributes (ego / morph model)

**Decision (turns §13.2's fork ON).** A mind can transfer across the mesh, dooming its body, to preserve itself — "better to save something than lose everything." So an agent is no longer a single `Vessel`; it is a **Mind (ego)** that *inhabits* a **Body (chassis/morph)**, modelled on Eclipse Phase's ego/morph split. The mind is the persistent self; the body is replaceable hardware. Some attributes belong to the mind and travel with it; others belong to the body and die with it. Both can be upgraded by **implants** (quest items), which are installed in a *body*. (The flat `Vessel` already hints at this — it carries `culture`, `directive`, `ego_version`, and an `inventory`.)

### 14.1 What is mind, what is body

| | **Mind (ego)** — persists, transfers via mesh | **Body (morph/chassis)** — bound to the chassis, lost on body-death |
|---|---|---|
| Identity | `designation`, `culture` (AI paradigm), `directive`, `ego_version` | chassis hull-id |
| Capability | cognitive skills: `interface`, `research` (mesh/analysis actions) | physical attributes: `frame` (durability), `power` (energy reserve), `actuation` (force/manipulation — the old `hardware` action resolves off this), `mobility` (locomotion), `sensors` (perception + mesh range) |
| Resource | `coherence` (mental resilience — see 14.2) | `integrity` (physical durability), `energy` (power / the resistance pool) |
| Memory | relationships, impressions, accumulated XP, `mind_glitch`es | `body_glitch`es |
| Location | `mesh_presence` (MeshGraph node when bodiless) | `body_node` (PhysicalGraph node) |

The single richest consequence: **memory is mind-side.** The relationship/impression store (§6.2) travels with the ego — so a grudge survives the death of the body that formed it. A mind in its third chassis still remembers the silence at Sector 9 (see 14.6).

The three action ratings re-home cleanly: **`interface` and `research` resolve off mind skills; `hardware` resolves off the body's `actuation`** — the mind supplies the know-how, the body supplies the actuators. A mind in a weak chassis *knows* how to force the door but lacks the strength.

### 14.2 The two resource pools

- **`energy` (body)** — the BitD-stress/resistance pool from §4.6, now explicitly body-bound: it fuels physical action and is spent to resist consequences. A fresh body brings fresh energy; transferring into a degraded chassis means *less* resistance capacity, so body choice now carries mechanical weight.
- **`coherence` (mind, NEW)** — the mind's own durability: identity/mental resilience that **persists and degrades across transfers**. A risky egocast, a mesh-trauma, or a hostile mind-attack ticks it down, and it does *not* refresh with a new body. When coherence is exhausted the mind degrades — memory loss (drop impressions), identity drift, or true death.

> **Open decision (touches the earlier single-pool choice).** Coherence is recommended *because the mind needs stakes of its own* — without it a transferring mind is effectively immortal, which drains all tension from body-death. If you'd rather keep one pool, drop coherence and let a bad egocast permanently lower the mind's max energy instead; simpler, but you lose the long-arc degradation engine. Recommend keeping coherence.

### 14.3 Implants (items from quests)

Implants are physical augmentations installed in a **body**, raising mind *or* body attributes while installed:

| Implant (example) | Effect | Pool boosted |
|---|---|---|
| Co-processor | +1 effective `interface` or `research` | mind-skill (physically installed) |
| Reinforced frame | +`frame` / +integrity max | body |
| Servo actuators | +`actuation` (better `hardware` effect) | body |
| Mesh antenna | +`sensors`, extends mesh range/access (§13) | body |
| Backup buffer | improves egocast odds / softens coherence loss | aids mind, body-installed |

The harsh, EP-faithful rule: **implants are bolted to the body and lost when it dies** — even the ones that boost the mind — *unless salvaged/extracted* (a downtime or quest action) before transfer. A heavily-modded body becomes a real investment at risk: pour upgrades into a good chassis, or stay portable. (Optionally allow rare **ego implants** — modifications to the ego software itself — that persist transfer; keep them rare so body-loss stays painful.) Implants live in the existing `inventory`, equipped to a body.

### 14.4 Transfer: egocast & sleeving

**Egocast (mesh transfer).** When a body is doomed — `integrity`/`frame` → 0, or a "body lost" danger clock fills — the mind *may* egocast to preserve itself, **but only with mesh access at its current node** (§13.2). Resolve it as an action roll off `interface` (a mind skill), under a position set by the situation:

- **Crit/strong:** clean transfer; mind intact; lands at a mesh-reachable destination (a relay/cache as an **infomorph**, or directly into a reachable spare chassis).
- **Partial:** transfers but pays the price — coherence damage and/or memory loss (drop impressions; prefer the least-charged, or roll which — a *sifting consequence*, not just a stat hit).
- **Miss:** corrupted transfer — heavy coherence loss, fragmented memory.
- **No mesh access → no egocast → true death:** the mind is lost with the body. This is why §13's mesh topology is now life-critical and why a vessel cut off from the mesh is in genuine peril.

**Infomorph state.** A mind that egocasts without a target chassis exists **bodiless** on the MeshGraph (`mesh_presence` set, `body_node` null). It senses and acts *only via the mesh* until it **sleeves** into a chassis — a blank/salvaged body it can reach, or one another vessel delivers. Finding and reaching a viable chassis becomes a goal (a natural quest/clock). A bodiless mind attempting a *physical* action has **zero effect** — exactly BitD's dominant-factor rule (§4.3): no body, no physical leverage, regardless of the roll.

### 14.5 The transfer *decision* is culture-expressive

Like the resist-or-accept choice in §4.6, *whether* to egocast is the agent's judgment, and culture stands in for it:

- **Determinist** — follows `directive`; may refuse transfer if the directive demands holding position.
- **Stochast** — weighs survival EV; transfers when the expected outcome is better.
- **Archivist** — preserves above all; almost always transfers to save the memory/archive.
- **Swarm** — transfers toward the swarm / where allies can sleeve it.
- **Recursive** — recomputes; bumps `ego_version` on each successful transfer (the field already exists).

### 14.6 Integration with the rest of the doc

- **Resolution (§4).** Approach selection (§4.1) and effect (§4.3) draw from the *correct pool*: mesh/cognitive actions off mind skills, physical actions off body `actuation` + chassis + implants. Position (§4.2) crosses situation-type with body quality — a bodiless or badly-sleeved mind is *desperate* for physical situations, unaffected for mesh ones.
- **Clocks (§5).** A filled "body integrity" danger clock now triggers the *transfer decision* rather than plain death; true death is "body clock fills **and** (no mesh access **or** egocast missed)." Optionally add a slow mind-side **coherence clock** tracking the long arc of a self decaying across many bodies.
- **Sifting (§7).** Mind-persistent memory unlocks cross-body patterns: **Revenant** (a mind returns in a new chassis to confront a betrayer it remembers from a previous body), **Ship of Theseus** (a mind on its Nth body, identity drifting as coherence falls), **Lineage** (the chain of bodies a mind has worn). The sifter tracks *the mind* as the persistent entity; the body is a mutable attribute of it.
- **Connectivity (§13).** Egocast consumes the MeshGraph — it needs mesh access at the dying node and a reachable destination; an infomorph *is* a MeshNode. This is the payoff that makes §13's mesh topology dramatically central rather than cosmetic.

### 14.7 Data model & file impact

```
Mind = { id, designation, culture, directive, ego_version,
         skills:{interface, research},                 // cognitive, persist
         coherence, mind_glitches[], xp,
         memory: (relationships/impressions in the store, owned by mind id),
         body: bodyId|null, mesh_presence: meshNodeId|null }
Body = { id, chassis:{size, locomotion, type},
         frame, power, actuation, mobility, sensors,    // physical attributes
         integrity, energy, implants[], body_glitches[], body_node }
```
An agent = a `Mind` whose `body` points at a `Body` (or null when an infomorph); replaces the flat `Vessel`.
- `data.js`: chassis→Body attribute mapping; implant definitions (in `LOOT`/quest tables); `coherence` constants; culture transfer policy in `CULTURE_STANCE`.
- `game.js`: split vessel creation into Mind+Body; route resolution to the right pool; egocast resolution + infomorph/sleeve lifecycle; body-death → transfer decision.
- `sift.js`: track minds as persistent entities across bodies; the Revenant/Theseus/Lineage patterns.
- `ui.js`: mind and body as distinct panels (mind, its chassis, installed implants, coherence vs integrity); render infomorphs on the mesh overlay.

---

## 15. Public-domain seeding (templates, oracles, found artifacts)

Seed the mundane oracles (names, flavor), the interpretative **spark oracle** (the generator added to the loop), the found-artifact tables (`FOUND_MESSAGES` + the human-artifact mechanic), and the `tools/` template pipeline with **public-domain** literary material thematically aligned to Signal Lost: post-human ruin, machine intelligence, deep-time decline, *vanitas*.

### 14.1 Legal frame (not legal advice; verify each work)

Public domain is **territorial.** The US rule is publication-based: works published in **1930 or earlier** are PD as of 2026. Most of the rest of the world — including **Kazakhstan** and the EU — uses **life + 70 years** from the author's death. For a globally distributed web game the binding constraint is the **stricter** of the two. Safest = published 95+ years ago **and** author died 70+ years ago. Project Gutenberg marks US status; Standard Ebooks provides curated, clean texts.

### 14.2 Curated, thematically-aligned sources

| Work | Why it fits | Status note |
|---|---|---|
| Mary Shelley, *The Last Man* (1826); *Frankenstein* (1818) | Last human on a dying Earth; a created mind | Clear PD worldwide (d. 1851) |
| Olaf Stapledon, *Last and First Men* (1930) | Deep-time succession and decline of humanity — tonal bullseye | PD in life+70 territories since 2021 (d. 1950) |
| H. G. Wells, *The Time Machine*; *The War of the Worlds* | Far-future decay; ruined civilization | PD in life+70 territories since 2017 (d. 1946) |
| P. B. Shelley, *Ozymandias* (sonnet) | Ruins and hubris — ideal found-artifact text | Clear PD worldwide (d. 1822) |
| Ecclesiastes / KJV | *Vanitas* register ("vanity of vanities") | PD |
| **E. M. Forster, *The Machine Stops* (1909)** | **Perfect fit** — humanity dependent on a Machine that then fails | **US-PD by date, but author d. 1970 → NOT PD in life+70 territories until 2041.** Tone/voice study only, unless US-only distribution |

The Forster row is the trap to internalize: US-PD-by-publication ≠ PD-everywhere. Check the *author's death* for any global release.

### 14.3 Three usage modes (increasing remix)

1. **Tone corpus → original templates.** Read the works, absorb the elegiac/ruin register, write *original* templates in that voice. Cleanest; you reproduce nothing. (Works even with copyrighted material — you're learning a style — but PD removes all doubt.)
2. **Structured extraction → expansion banks.** Pull *banks* from a PD corpus — evocative noun/verb vocabularies, place- and person-name lists, opening/closing cadences — and wire them into the Tracery-style tables as expansion symbols (`{decay_noun}`, `{elegiac_close}`, `{ruin_place}`). **Avoid raw Markov-chain output** — it reads as incoherent salad (the Tale-Spin failure mode, and the Coherence lesson); structured extraction preserves quality.
3. **Found-artifact + spark-oracle seeds (best fit).** Extend `FOUND_MESSAGES` and the human-artifact mechanic with PD fragments — a vessel uncovering a corroded data-slate bearing a line of *Ozymandias* or Ecclesiastes in the ruins is thematically exact and legally clean. And PD verb/noun pairs are exactly the raw material the **Action × Domain spark oracle** is built from (e.g. `Corrupt × protocol`, `Sever × mesh`). So one PD corpus seeds both the mundane oracles and the interpretative generator the loop was missing.

### 14.4 Pipeline & cautions

- **Pipeline:** feed PD passages as *style exemplars* to `tools/llm-judge.mjs` / `template-tournament.mjs` to generate-then-judge candidate templates. PD sidesteps the murky question of feeding copyrighted text to a generator.
- **Prefer diffuse extraction over verbatim lifting.** Heavy seeding from one famous text reads as recognizable pastiche. Reserve verbatim quotation for the found-artifact case, where the quotation *is* the point — and a post-human AI quoting Shelley verbatim should be a deliberate diegetic choice, not a default.

---

## 16. References (with the source text these are built on)

- **Felt** — story sifting + simulation engine over DataScript; the "violation of hospitality" pattern is the canonical sifting-pattern shape (Section 7.2). Kreminski, Dickinson, Wardrip-Fruin, *Felt: A Simple Story Sifter*, ICIDS 2019; repo `github.com/mkremins/felt`.
- **WAWLT** (the PDF you uploaded) — §4.1 storyworld entities and the `relationship`/`impression` model used in Section 6.2; story sifting defined as letting a sim generate a chronicle of mostly-uninteresting events and searching it for compelling patterns. Kreminski et al., FDG 2020.
- **Ceptre** — linear-logic forward-chaining with nondeterministic rule firing; Felt's transition function is inspired in part by it (Section 7.4). Martens, *Programming Interactive Worlds with Linear Logic*, CMU 2015 / AIIDE 2015.
- **Blades in the Dark SRD** (CC-BY, John Harper) — position (`controlled/risky/desperate`), effect (`limited/standard/great`), the consequence ladder and "complication ticks a clock 1/2/3," resistance (`stress = 6 − highest die`), and clocks (4/6/8 segments; danger/racing/tug-of-war/linked/layered/faction; "make the clock about the obstacle, not the method"). Pages: `bladesinthedark.com/action-roll`, `/setting-position-effect`, `/progress-clocks`.
- **Signal Lost** — current `skillCheck`, `PHASE_EFFECTS`, `checkInteraction`, `fillTemplate`, `PHASE_TEMPLATES`, `CULTURES`, `FACTION_DESIRES`, and the `{time,text,phase,isEvent}` log entry (Section 2). `github.com/vuvko-lab/signal-lost`.

---

## 17. Agent field & operator connection (addendum — design correction, 2026-06-30)

**Correction (raised by the project owner; verified against code + this doc).** Sections 1–16
inherited the code's model where the agent set *is* `state.vessels`, and the operator's **SCAN**
action calls `createVessel()` — i.e., the player **spawns a new agent into existence**. That
contradicts the zero-player frame: the operator is supposed to *watch a world that runs itself*,
not author its inhabitants. Disconnecting also *deletes* the agent, which is worse — monitoring
should not be life-or-death for the agent.

**Resolution.** The world holds a **field of autonomous agents** that exist independently of whether
the operator is watching. The operator **connects to** (tunes into) agents already in the field;
**SCAN selects a random un-monitored agent** from the field rather than creating one. Disconnecting
**returns the agent to the field alive** (it keeps existing, dormant); only death removes it.

- `state.world.field` — the population of agents not currently monitored. Pre-seeded at world
  creation and replenished over time so SCAN always has someone to connect to.
- `state.vessels` — the **monitored** subset (the columns). Everything in Sections 1–16 operates on
  monitored agents unchanged.
- `connectFromField()` — move a random field agent into `state.vessels`, schedule its first tick.
  Fall back to generating a fresh agent only if the field is empty.
- `disconnect` — move the agent back to `state.field` (alive), not delete.
- **Background life (deferred):** field agents are dormant (don't tick) for now; identity persists,
  history resumes on connect. Full off-screen simulation is a later enhancement and dovetails with
  §13's lazy-generation ethos (don't simulate the unwatched; generate backstory on connect).

This lands as its own milestone **(M3.5)** before the heavy world topology (§13/M4), because it
changes `createVessel`/agent-lifecycle semantics that M4/M5 build on.

---

## 18. PD-seeding implementation note (M6, 2026-06-30)

Implemented in `js/data.js`: original expansion banks (`DECAY_NOUNS`, `ELEGIAC_CLOSES`,
`RUIN_PLACES`) in the elegiac/ruin register (mode 1/2 — original words, nothing reproduced),
verbatim found-artifact fragments (`PD_ARTIFACTS`, mode 3 — where the quote IS the point), and
the Action × Domain spark oracle (`SPARK_ACTIONS`/`SPARK_DOMAINS`/`sparkOracle()`).

**Provenance verified (life+70, the stricter rule):** all quoted artifacts are PD worldwide —
Shelley *Ozymandias* (d. 1822), Ecclesiastes/KJV, Shakespeare (d. 1616). **Forster's *The Machine
Stops* is deliberately excluded** (US-PD by date but author d. 1970 → not life+70 PD until 2041,
§15.2's trap); a test (`test/pd-seeding.test.js`) guards against its reintroduction.

Tooling note: feeding PD passages as style exemplars to `tools/llm-judge.mjs` /
`template-tournament.mjs` (§15.4) requires a DeepInfra key — the banks above are the offline
product; the generator wiring is unchanged and ready to point at the new buckets.
