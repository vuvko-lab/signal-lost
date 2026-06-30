# Signal Lost — Redesign Implementation Plan

Implements `design/signal-lost-design.md`: replace the binary skill-check + phase-flavor
narration with **BitD position×effect resolution**, **clocks**, and a **Felt-style story-sifting
engine** over a structured event log, plus the **two-graph world model** (§13), **mind/body
ego/morph split** (§14), and **public-domain seeding** (§15).

## Decisions locked (from user, 2026-06-30)

1. **Fact store:** introduce a **build step**, then **vendor real DataScript** (npm) as the
   sifting store. The project leaves "no build step" behind. Bundler: **esbuild** (fast, single
   binary, closest to the project's minimal ethos). `npm run build` emits a single bundle that
   `index.html` loads.
2. **Scope:** attempt the **full redesign** (M1→M6), milestone by milestone.
3. **§13/§14 timing:** **thin mind/body data shape early** (M1 — cheap fields, separable
   cognitive/body attributes, `body_node` placeholder), **heavy mechanics late** (egocast,
   infomorphs, mesh reachability, lazy generation in M4/M5). Avoids a Vessel-wide refactor after
   sifting hardens around the old shape.
4. **Adopted doc recommendations (no further questions):** keep `coherence` as a distinct mind
   pool (§14.2); faction clocks **reshape-only**, never a global fail state (§12); surface clocks
   as named dials, keep exact margins hidden (§12).

## Working method

- **TDD, vertical slices.** Each sub-slice: write a failing test → implement → green → integrate
  into the running game → only then check the box. A slice isn't "done" until it is *tested* and
  *visible in the running game* (or, for headless mechanics, observable via `tests/simulate.mjs`).
- **Test runner:** Node built-in (`node --test`, zero extra deps). Committed unit tests live in
  `test/` (note: the legacy `tests/` dir — simulation scratch scripts — stays gitignored).
- **Determinism for tests:** route all randomness through a seedable RNG so tests assert outcomes.
  `data.js` currently exposes `randInt`/`pick` using `Math.random`; add an injectable seed.
- **Branch:** work on `redesign/bitd-sift`, keep `main` shippable. Commit per green slice only when
  the user asks (per repo policy) — otherwise leave changes staged in the working tree.
- **Go/no-go gates** below are the milestone exit criteria from design §11, extended for §13–15.

---

## M0 — Build step + tooling foundation (prerequisite)

Introduce the build pipeline and vendor DataScript without changing game behavior.

- [x] `package.json` with esbuild + datascript deps and scripts: `dev` (esbuild serve+watch),
      `build` (bundle to `dist/`), `test` (`node --test`).
- [x] `.gitignore`: add `node_modules/`, `dist/`; keep committed `test/`.
- [x] esbuild config: bundle `js/main.js` (+ its imports + datascript) → `dist/bundle.js`.
- [x] `index.html`: load `dist/bundle.js` (dev: esbuild servedir; ship: bundle in zip).
- [x] Seedable RNG in `js/data.js` (`setSeed`/injectable) behind existing `randInt`/`pick`.
- [x] First committed test: DataScript round-trip (create conn, transact an entity, query it back).
- [x] Update ship command + `CLAUDE.md`/`README.md` "no build step" → "esbuild bundle".
- **Go:** `npm run build` produces a working bundle; `npm test` runs and passes; the game boots and
  plays **identically** to pre-M0 (pure infrastructure change, zero gameplay diff).

---

## M1 — Resolution + clocks (alpha) — design §4, §5, §8 + thin §14 shape

- [x] **Thin mind/body shape.** Restructure the vessel object so cognitive skills (`interface`,
      `research`) and body attributes (`actuation`/old `hardware`, `frame`, `power`, `sensors`,
      `mobility`) are separable; add `body_node` (placeholder), `coherence` (unused yet),
      `exposure_carry`, `open_partial_matches: []`. Keep a back-compat accessor so existing code
      reads skills the same way. *Test:* createVessel yields the new shape; old getters still work.
- [x] **Constants in `data.js`** (§9): `POSITIONS`, `EFFECTS`, `OUTCOME_BANDS`,
      `CONSEQUENCE_SEVERITY[position][tier]`, `CLOCK_SIZES`, `EFFECT_TICKS`, `CULTURE_STANCE`
      (position bias + resist policy + crit policy), `APPROACH_WEIGHTS`.
- [x] **`resolveAction(vessel, rating, clock)`** (§4.4) returns `{tier, position, effect, margin,
      consequence}`. Replaces `skillCheck`. *Tests:* margin→tier banding (crit/success/partial/miss
      incl. nat-20 and ≥+8); deterministic under seed.
- [x] **Approach selection** (§4.1): weighted-random rating choice by culture × chassis × phase.
      *Test:* distribution skews per culture bias over N seeded draws.
- [x] **Position heuristic** (§4.2): exposure score → bucket with ±1 jitter. *Test:* exposure
      formula per the table; bucketing boundaries.
- [x] **Effect heuristic** (§4.3): quality/scale/mismatch bands, clamp. *Test:* band math.
- [x] **Consequence derivation** (§4.5): severity = f(position,tier); type by phase. *Test:* the
      severity matrix.
- [x] **Resistance** (§4.6): Energy as stress pool; `energy_cost = 6 − resist_roll`; culture decides
      whether to resist; items nullify a type. *Tests:* cost math; culture policy; depleted-energy
      lands full.
- [x] **`js/clocks.js`** (new, §5): Clock CRUD, sizing (§5.1), tick rules (§5.2 goal by effect /
      danger by severity / crit buy-back), completion dispatch, goal-fill → phase skip, danger-fill
      → phase insert (reuse `buildMissionStructure` splice path). *Tests:* goal fills→skip; danger
      fills→insert FAULT; crit removes a danger tick.
- [x] **Structured Event write** (§6.1): every resolution writes an `Event` entity into the
      DataScript store (uncapped) **and** mirrors a rendered line into `vessel.log` (keep 100-cap on
      text only). *Test:* store has the event with all fields; text log capped.
- [x] **`tick()` rewrite** to the §3 pipeline (choose→position→effect→roll→consequence→resist→
      clocks→write→narrate). No sifting yet.
- [x] **Narration re-key** (§8): `PHASE_TEMPLATES[phase]` → `PHASE_TEMPLATES[phase][outcome]`;
      extend `fillTemplate` with `{position}`, `{effect}`, `{outcome}`, `{consequence}`,
      `{clock:name}`. *Test:* a partial outcome pulls from the partial bucket; new tags resolve.
- [x] **UI** (`ui.js`): segmented goal/danger clock dials; position/effect label per entry.
- **Go (§11 M1):** watching one vessel, the goal clock visibly races the danger clock, a string of
  failures fills doom, and narrated text matches the rolled outcome. M1 is a complete game on its own.

---

## M2 — Persistence + sifting core — design §6.2, §7.1–7.2

- [x] **Persist interactions** (§6.2): `checkInteraction` writes `Relationship {from,to,charge,role}`
      and `Impression {source,target,value,cause_event_id}`; failed `distress` → negative impression.
      *Test:* a refused rescue creates a B→A negative impression citing the cause event.
- [x] **`js/sift.js`** (new, §7.1): DataScript store init/upserts, retrospective pattern runner.
- [x] **`js/patterns.js`** (new, §7.2): patterns as data. Starter set (port 3–4): **Betrayed
      signal**, **Pyrrhic breach**, **Cascade of failures**, **Last of a culture**. Each maps to a
      microstory + optional spawned clock/mission. *Tests:* hand-built fact sequences trigger the
      right pattern and nothing else (incl. the `not-join` guard on Betrayed signal).
- [x] **Surface one microstory** in the tick pipeline + UI.
- **Go (§11 M2):** a failed rescue creates a grudge that later visibly changes a vessel's
  text/behavior when the two meet.

---

## M3 — Full engine (beta) — design §7.3, §5.3, §8, §4 culture trading

- [ ] **Incremental sifting** (§7.3): open partial-match pool; foreshadow when one event from
      completion; **surprise ranking** ("Select the Unexpected"), surface one, don't dump.
- [ ] **Faction clocks** (§5.3): one long-term clock per culture from `FACTION_DESIRES`; ticked by
      mission completion + global phenomena; **reshape-only** (new priority missions / zone control).
- [ ] **Pattern-attached templates** (§8) authored/pruned via `tools/` pipeline
      (`template-tournament`, `llm-judge`, `narrative-judge`, `check-vars`, `dedup-templates`);
      extend `check-vars.mjs` for the new tags.
- [ ] **Culture-driven position/effect trading** (§4 stances fully wired).
- **Go (§11 M3):** two runs of the **same seed** diverge into recognizably different sifted stories.

---

## M4 — World topology (heavy §13)

- [ ] `PhysicalGraph` (sites + immutable-once-traversed edges) and `MeshGraph` (computed
      reachability from `satellite_health` + relay coverage + range). Retire eager `createWorld`
      zone list.
- [ ] `body_node` movement during `TRAVERSE`; `mesh_access` derived per tick.
- [ ] Refine `checkInteraction`: gate `location` on physical co-presence; `faction`/`relay` on mesh
      reachability; split `distress` (heard via mesh vs reachable to help).
- [ ] Sifting predicates `physically-reachable` / `mesh-reachable`; split Betrayed signal into mesh
      vs physical betrayal.
- [ ] Lazy generation (seeded frontiers), connectivity consistency rule (§13.5).
- [ ] UI: physical map of visited nodes/edges + mesh overlay that lights/partitions with infra.
- **Go:** a vessel hears a mesh distress call it physically cannot reach, and the sifter surfaces
  that gap; killing a satellite visibly partitions the mesh overlay.

---

## M5 — Mind/body heavy mechanics (heavy §14)

- [ ] Full Mind+Body split (`Mind` owns memory/skills/coherence; `Body` owns physical attrs/energy/
      implants/`body_node`). Route resolution to the correct pool.
- [ ] `coherence` pool degradation across transfers; optional coherence clock.
- [ ] Implants as body-installed quest items (boost mind or body; lost on body-death unless
      salvaged).
- [ ] **Egocast/sleeve/infomorph** lifecycle (§14.4): body-death → culture-expressive transfer
      decision; mesh-access gating; infomorph state; true death = body clock fills AND (no mesh OR
      egocast missed).
- [ ] Cross-body patterns: **Revenant**, **Ship of Theseus**, **Lineage**; sifter tracks the mind.
- [ ] UI: mind/body/implant/coherence panels; infomorphs on the mesh overlay.
- **Go:** a mind survives a body's death by egocasting, sleeves a new chassis, and later a Revenant
  microstory fires from a grudge it formed in a previous body.

---

## M6 — Public-domain seeding (§15)

- [ ] PD-sourced expansion banks (`{decay_noun}`, `{elegiac_close}`, `{ruin_place}`) via structured
      extraction (no raw Markov).
- [ ] Found-artifact + spark-oracle seeds: extend `FOUND_MESSAGES`; Action×Domain spark oracle.
- [ ] Feed PD passages as style exemplars to `tools/llm-judge.mjs` / `template-tournament.mjs`.
- [ ] Verify each work's PD status against **life+70** (stricter than US date rule); record sources.
- **Go:** found-artifact fragments and elegiac templates land in the game with sourced PD provenance.

---

## Cross-cutting threshold rules (design §11)

- Too many patterns firing → invest in surprise-ranking before adding patterns.
- Text repetitive → widen templates before adding mechanics.
- Milestone slips → ship the latest complete milestone (each is self-contained); add the rest later.
- Sifting can't produce a meaningful microstory → curate the pattern set, don't accumulate.

## Known issues (to fix in the milestone that owns the code)

- **Empty template bucket crash.** `generateLogText` → `pick(templates)` can return `undefined`
  for some phase/relay path (pre-existing on `main`; reproduces in `tests/simulate.mjs`). The M1
  `tick()`/narration rewrite must guarantee every `(phase × outcome)` bucket is non-empty (fallback
  chain) and harden `pick` against empty arrays.

## Progress log

- 2026-06-30: Plan created; decisions locked.
- 2026-06-30: **M0 complete.** package.json + esbuild bundle (`dist/bundle.js`) + datascript
  vendored; `node --test` runner with `test/` dir; seedable RNG (`setSeed`/`rand`) in data.js;
  `js/store.js` DataScript wrapper; index.html loads the bundle. 6 tests green; build clean; game
  behavior unchanged (verified: pre-existing simulate crash reproduces identically with/without M0).
- 2026-06-30: **M2 complete (persistence + sifting core).** `js/sift.js` (relationship/
  impression upserts, getCharge/hasGrudge, retrospective `sift()` runner) + `js/patterns.js`
  (Betrayed Signal w/ not-join guard, Cascade of Failures, Pyrrhic Breach, Last of a Culture).
  Wired into the tick: interactions persist as facts; distress → culture-driven aid/refuse →
  trust/grudge impressions; grudges re-color later meetings and override aid; `maybeSurfaceMicrostory`
  surfaces one surprise-ranked, cooldowned story per tick; clock_fill facts for Pyrrhic. Moved ALL
  game.js randomness to seedable `rand()` (determinism for §11 M3). Fixed pre-existing
  `highlightLogText` span-mangle bug. 58 tests green; verified in headless Chromium (all 4 patterns
  surface with designations; grudge loop unit-proven). Go MET. NOTE: distress/grudges are
  intentionally rare (a vessel must be near-death); the loop is proven by unit tests more than by
  any single sim run.
- 2026-06-30: **M1 complete (alpha — a full game on its own).** BitD resolution engine
  (`js/resolve.js`) + clocks (`js/clocks.js`), wired into `tick()` via `resolvePhase`; thin
  mind/body vessel fields; structured Events to the fact store; goal-fill phase skip + danger-fill
  FAULT-insert; outcome-keyed narration (`PHASE_OUTCOME_TEMPLATES` + new fill tags); UI goal/danger
  dials + outcome badges. Fixed a pre-existing sparse-array crash (18 stray commas) and hardened
  `pick`. 45 tests green; long simulations clean; visually verified in headless Chromium (goal clock
  races danger clock, MISS badge matches "Dead air…" narration). Reconciliation note: clock size →
  tier(1-3) → DC(10/12/14) instead of literal size-as-DC, to keep the outcome ladder intact.
  Deferred to later milestones: full Mind/Body object split + egocast (M5); world topology (M4);
  scenes emitting structured facts (M2). Dead `skillCheck`/`PHASE_EFFECTS` removed from game.js
  (tools/ keep their own copies).
