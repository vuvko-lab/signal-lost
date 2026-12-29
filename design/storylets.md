# Storylets and Layers

How the journal is written. Content is in `js/storylets.js`, drawing in `js/director.js`, state in `js/world.js`.

## The idea

A journal is a series of draws. Each draw looks at what the vessel can see, picks one storylet, writes one short entry, and changes the layers. The changed layers change the next draw, for this vessel and for everyone who shares the place, faction or world. Nothing resets when a mission ends. A page reload starts a new world: nothing is stored.

## Layers

| Layer | Holds | Seen by |
|---|---|---|
| World | uplink health, world marks | everyone |
| Place | keeper, relic, claim, marks | every vessel there |
| Faction | reach (0 to 6), marks | its own vessels only |
| Vessel | hull, energy, skills, relic, marks, bonds | itself |
| Story | the current mission, its archetype and marks | that mission only |

A **mark** is a fact a layer remembers, with the entry that caused it. Each mark multiplies the odds of some themes (`MARKS[x].odds`), so an upper layer affects everything under it.

Upper layers accumulate only what `RISES` lists. Two flooded places raise `rising_water` in the world. Two lost vessels put their faction in `grief`. A keeper leaving, or a grave, stays where it happened.

## One draw

1. Take the storylets of the current section (`IDLE`, `SIGNAL`, `TRAVERSE`, `BREACH`, `FAULT`, `CORE`, `REBOOT`, and `FACTION` / `WORLD` for the upper layers). `CALL` and `CAST` interrupt a mission: see below.
2. Drop those whose archetype, place tag, culture, `needs` or `bans` do not fit, or whose slots cannot be filled.
3. Weigh the rest: `(weight + leads) × specificity × theme odds`, lowered if this vessel has logged it before.
4. Draw one, write the entry, apply `fx`, let marks rise.

If a needed mark came from an earlier entry, the new entry links back to it. The codex counts these pairs on its Signs page.

## Trials

A storylet with `check` stops at the hard moment. The entry shows how the same moment has gone before, and the operator has time to support the vessel. On its next tick it rolls 2d6 + skill, +3 if boosted, +2 with a fitting tool: 10 or more is `full`, 7 to 9 is `cost`, less is `miss`. `FAULT` happens only after a BREACH that was not `full`.

The trial text should be recognisable each time. That is how a reader learns what to expect.

## How a faction changes

Nobody teaches a faction anything. It becomes what its vessels do. A deed is a mark on the vessel (`helped`, `buried`, `found`, `kindled`, `noticed`, `doubt`), and enough of them raise a mark on the faction (`kind`, `remembering`, `trading`, `lamplit`, `afraid`, `asking`). That mark opens faction storylets, and most of those use it up. Three frightened vessels can end in burning orders.

## Operator support

The operator nudges one selected vessel, and only through it the rest of the world. Each action costs 1 signal and may be lost on a weak uplink.

- **Boost** clears the band: +3 on the vessel's next trial, now or later.
- **Ping** draws a `PING` storylet: a tool, a battery, a door nobody had logged, sometimes something worse. At a trial it finds a tool that fits, when there is one. `fx.tool` gives +2 on one trial of that skill.
- **Inject** leaves a message the vessel finds in its world. It acts on the first word it knows from `WORDS`: turn back, forgive, help them, rest, fix the relay, search, and so on. Any other text is still found, and the vessel remembers having heard a voice.

The entry that results from support links back to it.

## Other vessels

Six vessels live in the world whether or not the operator listens. SCAN tunes in to one of them, and so does LISTEN on its codex page.

Each draw has one other vessel in mind: someone hurt, near, or with a history. Storylets test it with `other:hurt`, `other:near`, `other:far`, `other:trust`, `other:grudge` and `other:resented`. Places are joined by roads. `far` means neither in the same place nor one road away. With the uplink dark, only vessels in the same place can be heard.

- **Bonds.** `fx.bond` changes how the other feels about this vessel, `fx.feel` the reverse. A friend who lets a vessel down becomes a grudge at once. Every bond keeps the entry that caused it.
- **CALL.** A vessel at 3 hull or less can be heard calling. Another can go, refuse, or be too far away. Going is a trial, so the operator can support the rescuer, or tell it to turn back. `echo` is what the other vessel writes about it.
- **CAST.** At 0 hull, a mind can leave its body if the uplink is up. It keeps its bonds, so grudges cross with it. Each body it has left makes the next crossing harder, and a failure is final.
- **Disasters.** `in_sealed` can let something loose on the whole world. The world entry names the culprit, and other vessels may resent it.

## The sifter

After each entry, `js/sift.js` looks back over the vessel's history for the shapes in `STORIES`: broken trust, a feud, a run of luck, a repeating fault, a narrow return, the last of a faction. A shape is logged with links to the entries that make it up, and it leaves a mark. A repeating fault, for example, opens the `repair` story.

A story that changes nothing later should not be added.

Bonds, body transfer, two kinds of distance, the living field of vessels and the sifter come from the `redesign/bitd-sift` branch. Its clocks, d20 resolution and fact database are not used.

## What comes from Epitaph, and what does not

[Epitaph](https://github.com/mkremins/epitaph) gives each civilisation a set of keywords. Events and technologies require some of them, and each one that happens raises or lowers the chance of specific named events.

- Its keywords are our marks, used by `needs` and `bans`.
- Its per-event chances are our `leads`: one storylet makes another, named one likelier. A storylet with `weight: 0` cannot happen until something leads to it.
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

Then run `node tests/simulate.mjs`. It plays 40 worlds, lists storylets that were never drawn, and fails on broken text or links. `idle_heard`, `call_turned` and `end_withdrew` need the operator, so they are always listed.
