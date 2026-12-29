# Shelved Ideas

Ideas worth keeping that are not in the game. Nothing here is planned until it moves to `scope.md`.

## Factions that learn

**Shelved:** December 2026, during the version 2 redesign (pull request 2).

**The idea.** A faction can come to know something it did not know before, and act differently because of it. Epitaph does this with whole civilizations.

**What was tried.** The operator opened a faction in the codex and spent signal to teach it one of six ideas: mercy, fire, the names of the dead, trade, asking who gives the orders, leaving the lamps on. Each idea was a permanent mark that changed the odds of the faction's storylets, and could spread to another faction. The code is in commit `7b664c9` (`IDEAS` in `js/storylets.js`, `teach` in `js/game.js`).

**Why it was taken out.** It was the wrong way to do it. It let the operator act on a faction directly, while the main way to nudge is support for one selected vessel (Boost, Ping, Inject).

**What the game does now.** Factions have moods that rise from what their vessels do, and most are used up by the storylet they lead to. See "How a faction changes" in `storylets.md`. A mood passes; something learned would stay.

**Open questions for a next version**

- Where does knowledge come from? It could be something a vessel finds and carries home, which would keep the operator's influence on the vessel.
- Can it be lost, for example when the last vessel that knew it is gone?
- Does it spread between factions, and does it change on the way?
- How does the reader notice it: in the journals, in the codex, or both?
