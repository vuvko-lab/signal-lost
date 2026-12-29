# Storylets and Layers

How the journal is written. Content is in `js/storylets.js`, drawing in `js/director.js`, state in `js/world.js`.

## The idea

A journal is a series of draws. Each draw looks at what the vessel can see, picks one storylet, writes one short entry, and changes the layers. The changed layers change the next draw, for this vessel and for everyone who shares the place, faction or world. Nothing resets when a mission ends. A page reload starts a new world: nothing is stored.

## Layers

| Layer | Holds | Seen by |
|---|---|---|
| World | uplink health, world marks | everyone |
| Place | keeper, relic, claim, marks | every vessel there |
| Faction | reach (0 to 6), ideas, marks | its own vessels only |
| Vessel | hull, energy, skills, relic, marks | itself |
| Story | the current mission, its archetype and marks | that mission only |

A **mark** is a fact a layer remembers, with the entry that caused it. Each mark multiplies the odds of some themes (`MARKS[x].odds`), so an upper layer affects everything under it.

Upper layers accumulate only what `RISES` lists. Two flooded places raise `rising_water` in the world. Two lost vessels put their faction in `grief`. A keeper leaving, or a grave, stays where it happened.

## One draw

1. Take the storylets of the current section (`IDLE`, `SIGNAL`, `TRAVERSE`, `BREACH`, `FAULT`, `CORE`, `REBOOT`, and `FACTION` / `WORLD` for the upper layers).
2. Drop those whose archetype, place tag, culture, `needs` or `bans` do not fit, or whose slots cannot be filled.
3. Weigh the rest: `(weight + leads) × specificity × theme odds`, lowered if this vessel has logged it before.
4. Draw one, write the entry, apply `fx`, let marks rise.

If a needed mark came from an earlier entry, the new entry links back to it. The codex counts these pairs on its Signs page.

## Trials

A storylet with `check` stops at the hard moment. The entry shows how the same moment has gone before, and the operator can steady it (+3) or call the vessel back. On its next tick the vessel rolls 2d6 + skill: 10 or more is `full`, 7 to 9 is `cost`, less is `miss`. `FAULT` happens only after a BREACH that was not `full`.

The trial text should be recognisable each time. That is how a reader learns what to expect.

## What comes from Epitaph, and what does not

[Epitaph](https://github.com/mkremins/epitaph) gives each civilisation a set of keywords. Events and technologies require some of them, and each one that happens raises or lowers the chance of specific named events.

- Its keywords are our marks, used by `needs` and `bans`.
- Its per-event chances are our `leads`: one storylet makes another, named one likelier. A storylet with `weight: 0` cannot happen until something leads to it.
- Its inline "teach" links are our faction ideas.
- Theme tags, layers, story sections and trials are ours.

Epitaph's repository has no licence, so no code or text was copied.

## Writing a storylet

```js
{ id: 'idle_grave', label: 'Passing the grave', section: 'IDLE',
  needs: ['place:grave'], tags: ['memory'],
  text: 'Someone has been back to the grave at {place}. The stones are straighter.' }
```

- One small event, one or two sentences. Name something the codex can open.
- Prefer a storylet that needs a mark, or leaves one, over one that does neither.
- Give it a short label a player will remember.
- Every field and slot is listed at the top of `js/storylets.js`.

Then run `node tests/simulate.mjs`. It plays 40 worlds, lists storylets that were never drawn, and fails on broken text or links. `idle_heard` and `end_withdrew` need the operator, so they are always listed.
