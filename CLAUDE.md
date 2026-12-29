# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What Is This

Signal Lost — a zero-player RPG (like Godville) set in a post-human world. AI-only characters, terminal/CRT aesthetic. The game plays itself. The player is the "operator", a crippled fragment of the overseeing AI: it reads vessel journals and can nudge vessels and factions. Built for the [AI Apocalyptic Dark Fantasy Jam](https://itch.io/jam/ai-apocalyptic-dark-fantasy-jam-) on itch.io.

## Development

**No build step.** Vanilla HTML/CSS/JS with ES modules loaded directly by the browser.

```bash
# Serve locally (any static server works, ES modules require HTTP)
python3 -m http.server 8000
# or
npx serve .

# Open in browser
open http://localhost:8000

# Play 40 worlds headless and check them (a few seconds)
node tests/simulate.mjs

# Ship to itch.io as HTML5 zip
zip -r signal-lost.zip index.html css/ js/ assets/ -x "assets/_unused/*"
```

**LLM-as-judge pipeline** (jam version only: it works on the old templates in data.js, which the game no longer uses; offline template quality assurance, requires DeepInfra API key):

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

### Module Responsibilities

| File | Role |
|------|------|
| `js/storylets.js` | Content only: storylets, marks, rises, archetypes, message words |
| `js/director.js` | Finds eligible storylets, weighs and draws one, applies its effects, resolves trials |
| `js/world.js` | Layered state (world, places, factions, vessels), marks, the journal |
| `js/game.js` | Missions, vessel and world ticks, operator actions |
| `js/sift.js` | Recognises story shapes in a vessel's history (`STORIES`), logs and marks them |
| `js/voice.js` | Faction speech habits, applied after slots are filled |
| `js/rng.js` | Seeded random numbers. Game logic must use these, never `Math.random()` |
| `js/data.js` | Cultures, names, places. Also the jam version's templates, now used only by `tools/` |
| `js/ui.js` | Vessel columns, entries, dialogs, boot screen |
| `js/codex.js` | World codex overlay |
| `js/audio.js` | Background music and ambient noise layers |
| `js/main.js` | Entry point, loop, input |

### Data Flow

```text
main.js → game.js → director.js → world.js
   ↓                     ↓
ui.js, codex.js     storylets.js, voice.js
```

game.js never touches the DOM. It reports through `setCallbacks({ onEntries, onChange, onArrival, onLost, speedMultiplier })`.

### Storylets and Layers

Read `design/storylets.md` before changing the generator or adding content. In short:

- A mission moves through sections: **IDLE → SIGNAL → TRAVERSE → BREACH → (FAULT) → CORE → REBOOT**
- Each entry is one storylet, drawn by section, archetype, place tag, and marks visible on the vessel, its place, its faction and the world
- Effects leave marks. Marks change the odds of later draws, and some rise to an upper layer (`RISES`)
- `CALL` (another vessel needs help) and `CAST` (a mind leaving its body) interrupt a mission
- The operator supports one selected vessel with Boost, Ping and Inject (sections `BOOST`, `PING`, `INJECT`; message words in `WORDS`)
- Factions change only through marks that rise from what their vessels do. Faction "learning" is shelved for later (`design/shelved.md`); do not add it unasked
- Nothing resets at the end of a mission. A reload starts a new world; never store world state
- `[[id|Name]]` in entry text becomes a codex link

### 5 AI Cultures

Culture keys are **lowercase**: `determinist`, `stochast`, `swarm`, `recursive`, `archivist`. CSS classes use `.culture-{key}`.

Each has: distinct speech patterns, reaction prefixes, faction desires with priority missions, and a unique log font.

## Code Conventions

- No transpilation, no TypeScript — plain JS with ES modules
- Game state is a single JS object in memory. Only the font size and audio preferences may be stored
- Content generation via local tables in `js/storylets.js` — no external API calls at runtime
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

The `design/` directory contains the game design docs covering setting, gameplay, phenomena, narrative phases, table system, technical spec, assets, and scope. Start with `design/README.md` for the index.
