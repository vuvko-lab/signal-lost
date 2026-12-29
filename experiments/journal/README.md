# Journal generation experiment

Which way of making journal entries gives small lines that build a story and point beyond themselves? Ten methods, three vessels each, 14 entries per journal, judged blind. Nothing here is loaded by the game.

| File | What it is |
|------|------------|
| `storylets.mjs` | Content: codex, four threads, consequence entries, quiet entries |
| `engine.mjs` | Seeded generator. No DOM, no network, no model |
| `build.mjs` | Writes the simulated events, the two no-model journals and the model prompts |
| `packets.mjs` | Builds the blind judge packets, including the sabotaged ones |
| `score.mjs` | Aggregates verdicts and computes the text measures |
| `out/` | Events, prompts, all 30 journals, the packet key, results |
| `judging/` | The packets as the judges saw them, and their verdicts |

```bash
cd experiments/journal
node build.mjs out                                      # deterministic
node packets.mjs out judging/packets                    # deterministic
node score.mjs out judging/verdicts                     # all judges, with the sabotage test
node score.mjs out judging/verdicts sonnet,opus         # judges that passed it
```

Model journals and verdicts came from Claude Haiku, Sonnet and Opus run as subagents, one call per condition and one per packet. To test another model, run a prompt from `out/prompts/`, save the JSON as `out/journals/<model>_<prompt>.json`, and add the name to `packets.mjs`.

## How the judging works

- A packet holds six journals under neutral labels and never tells the same simulated story twice.
- Judges score seven criteria from 1 to 5, name the entries that hooked them or gave them nothing, quote evidence and rank.
- Two extra packets repeat earlier ones with some journals damaged: entries shuffled, or codex names swapped. A judge whose scores do not drop is not reading, and is left out. Haiku failed this.

## Limits

All writers and judges are Claude models, the storylets were written by Claude Opus, and each method has three journals. Gaps under about 0.3 points should be read as ties. No human has rated these yet.
