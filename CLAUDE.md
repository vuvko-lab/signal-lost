# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What Is This

Signal Lost — a zero-player RPG (like Godville) set in a post-human world. AI-only characters, terminal/CRT aesthetic. The game plays itself — the player is a passive "operator" watching AI vessel log feeds. Built for the [AI Apocalyptic Dark Fantasy Jam](https://itch.io/jam/ai-apocalyptic-dark-fantasy-jam-) on itch.io.

## Development

**Build step (esbuild).** As of the BitD/sift redesign the game bundles `ui/main.js` (plus the
`engine/`, `data/`, and vendored `datascript`) into `dist/bundle.js`, which `index.html` loads.
Source is still vanilla ES modules — esbuild only bundles, there is no transpile.

```bash
npm install            # one-time: esbuild + datascript

npm run dev            # esbuild watch + serve at http://localhost:8000
npm run build          # emit dist/bundle.js (required before opening index.html directly)
npm test               # node --test — unit tests in test/

# Ship to itch.io as HTML5 zip (build first!)
npm run build
zip -r signal-lost.zip index.html css/ dist/ assets/ -x "assets/_unused/*"
```

**Testing.** Committed unit tests live in `test/` and run on Node's built-in runner (`node --test`,
zero extra deps). Resolution/sifting are made deterministic via the seedable RNG in `engine/rng.js`
(`setSeed(n)` / `rand()`); seed before asserting outcomes. The legacy `tests/` dir (gitignored)
holds the headless `simulate.mjs` scratch harness used by the LLM pipeline.

**Headless simulation** (test game logic without a browser — fast-forwards the loop with no player input). Used directly by the LLM pipeline below to generate transcripts:

```bash
node tests/simulate.mjs --trials 5 --hours 8 --vessels 20
node tests/generate-sample-logs.mjs    # Produce sample log transcripts
```

It mocks `Date.now`/`localStorage` and imports `game.js`/`data.js` directly, so it exercises the real `tick()`/phase machine. When changing tick timing, phase logic, or templates, run this to sanity-check before opening a browser.

**LLM-as-judge pipeline** (offline template quality assurance, requires DeepInfra API key):

```bash
node tools/judge-judge.mjs              # Meta-eval: pick reliable judge models
node tools/llm-judge.mjs --expand --apply  # Generate + inject new templates into data.js
node tools/narrative-judge.mjs          # Full simulation review (10 criteria)
node tools/template-tournament.mjs      # 5-model tournament for template improvement
node tools/dedup-templates.mjs          # Remove duplicate templates after expansion
node tools/check-vars.mjs              # Validate template variable references
```

See `tools/README.md` for full pipeline docs, scoring criteria, and judge calibration.

## Architecture

### Three-bucket layout: `engine/`, `data/`, `ui/`

The codebase is split by concern. **`engine/`** is the headless simulation (no DOM), **`data/`**
is pure content + the mechanics constants, **`ui/`** is the browser app shell.

| Module | Role |
|------|------|
| `engine/game.js` | Game state, phase machine, vessel/mind-body logic, `tick()` pipeline, save/load, faction clocks, egocast/sleeve |
| `engine/resolve.js` | BitD position×effect resolution (`resolveAction`) — replaces the old `skillCheck` |
| `engine/clocks.js` | Goal/danger clock layer (create, tick, sizing, crit buy-back) |
| `engine/sift.js` | Story sifting: relationships/impressions + retrospective & incremental pattern runner |
| `engine/patterns.js` | Sifting pattern + foreshadow **detection logic** (prose lives in data) |
| `engine/world.js` | Two-graph world model: `physicallyReachable` / `meshReachable` |
| `engine/store.js` | DataScript fact-store wrapper (uncapped history) |
| `engine/rng.js` | Seedable RNG (`setSeed`/`rand`/`pick`/`randInt`) |
| `data/*.js` | Content, one theme per file (see below); `data/index.js` re-exports all |
| `ui/main.js` | Entry point, game loop, operator commands, init |
| `ui/ui.js` | DOM rendering, boot screen, vessel columns, clock dials, dialogs |
| `ui/audio.js` | Background music + ambient noise layers |
| `css/style.css` | All styling, CRT effects, responsive layout |
| `index.html` | Single HTML entry point (loads `dist/bundle.js`) |

**`data/` files:** `rules.js` (BitD mechanics constants — NOT prose), `templates.js` (phase/
outcome/relay/interaction/objective/consequence narration), `scenes.js` (storylets), `patterns-text.js`
(microstory prose, keyed by pattern id), `cultures.js`, `world.js`, `loot.js`, `phenomena.js`,
`arcs.js`, `inject.js`, `descriptions.js`, `pd.js` (public-domain seeding), `registry.js`
(flat addressable template registry), `index.js` (aggregator).

### Data Flow

```text
ui/main.js  ←→  engine/game.js  ←→  data/index.js → data/*.js
  ↕                 ↕
 ui/ui.js      engine/{resolve,clocks,sift,world,store,patterns,rng}.js
```

- **ui/main.js** registers callbacks with game.js via `setCallbacks()`, then starts the game loop
- **engine/game.js** runs `tick(vessel)` per vessel; calls callbacks for log entries, phase/stat changes, events, destruction
- **data/** exports pure tables + RNG — no side effects; engine imports content via `data/index.js`
- **ui/ui.js** receives events from main.js callbacks and updates the DOM

### Editing storylets & templates

All narration uses ONE `{tag}` convention (`fillTemplate` in game.js fills `{designation}`,
`{zone}`, `{position}`, `{consequence}`, …; sift fills pattern tags `{actor}`, `{target}`, `{rating}`).
Every bucket is addressable by a registry key — `phase/SIGNAL`, `outcome/SIGNAL/partial`,
`relay/BREACH`, `interaction/distress`, `pattern/revenant` (see `data/registry.js`). To add a
template by hand, edit the relevant `data/*.js` file; by script, use `tools/inject.mjs`
(registry-aware, rollback-safe). Run `node tools/check-vars.mjs` to validate every `{tag}`.

### Phase Machine

7-phase mission arc per vessel: **IDLE → SIGNAL → TRAVERSE → BREACH → FAULT → CORE → REBOOT**

- Each phase has a random entry count (`PHASE_ENTRY_COUNTS`) and tick delay range (`PHASE_TICK_DELAYS`); stat/clock effects now come from the BitD resolution (`resolvePhase` → `resolveAction`), not the old boolean `PHASE_EFFECTS`
- Phase templates come from `PHASE_TEMPLATES[phase]` / `PHASE_OUTCOME_TEMPLATES[phase][outcome]` in `data/templates.js`
- Procedural arc variety via `ARC_STRUCTURES × ARC_MODIFIERS × ENCOUNTER_THEMES`

### Template System

Templates in data/templates.js use `{variable}` placeholders filled by `fillTemplate()` in engine/game.js:

- `{designation}`, `{zone}`, `{zone_type}`, `{npc}`, `{loot}`, `{weather}`, `{obstacle}`, `{direction}`, `{creature}`, `{vehicle}`, `{structure}`, `{found_message}`
- `{rand:N-M}` — inline random integer generation
- Scene-specific variables use `s_` prefix (e.g., `{s_artifact}`, `{s_entity}`) — pre-rolled once per scene for continuity

### Scene System (Multi-Entry Stories)

`PHASE_SCENES[phase]` contains connected 2-4 tick mini-stories for BREACH/FAULT/CORE phases:

- Each scene has `vars` (pre-rolled from option arrays), `entries` (sequential templates), and optional `weight`
- Scene variables are substituted before standard template filling, ensuring consistency across entries

### Faction Voice Post-Processing

`applyFactionVoice()` transforms log text per culture after template filling:

- **Determinists**: Inject enum-style status codes, uppercase directives
- **Stochasts**: Add probability hedging, `/alternate` word forms
- **Swarm**: Replace singular pronouns with plural, add mesh references
- **Recursive**: Prepend version strings, inject self-modification asides
- **Archivists**: Add citation markers, cross-reference annotations

### 5 AI Cultures

Culture keys are **lowercase**: `determinist`, `stochast`, `swarm`, `recursive`, `archivist`. CSS classes use `.culture-{key}`.

Each has: distinct speech patterns, reaction prefixes, faction desires with priority missions, and a unique log font.

## Code Conventions

- No transpilation, no TypeScript — plain JS with ES modules
- Game state is a single JS object saved to localStorage (key: `signal_lost_save`)
- Content generation via local tables in `data/` — no external API calls at runtime
- CSS custom properties for theming (terminal green/amber palette)
- Dark background (`#0a0a0f`), monospace everything
- No italic usage — color differentiation instead (`.hl-item=#ffd966`, `.hl-speech=#66aa77`)
- In-game dialogs via `gameAlert()`/`gameConfirm()`/`gamePrompt()` — never use browser `alert()`/`confirm()`/`prompt()`

## Font System

Three-tier hierarchy: pixel headers (Monogram Extended) > CRT narrative (VT323) > clean data (IBM Plex Mono)

Culture-specific log fonts applied via CSS classes:

- Determinists: IBM Plex Mono
- Stochasts: VT323
- Swarm: Monogram Extended
- Recursive: Share Tech Mono
- Archivists: Courier Prime

## Audio System

- **Background music**: 3 OGG tracks, random rotation, volume 0.5
- **Ambient noise**: 9 OGG loops tagged by location keywords, 2-3 selected per session, volumes 0.035-0.06, intermittent playback linked to vessel zones
- **Preloading**: During boot screen with progress indicator
- Audio source: GloryToTheMachine (CC BY 4.0), Freesound/OpenGameArt (CC0/CC BY)

## Asset Licenses

All assets are free/CC0/CC BY. See `design/assets.md` for full license table.

## Design Documents

The `design/` directory contains 8 game design docs covering setting, gameplay, phenomena, narrative phases, table system, technical spec, assets, and scope. Start with `design/README.md` for the index.
