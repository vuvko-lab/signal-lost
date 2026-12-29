Signal Lost is a zero-player game. Nobody plays it: a reader watches the field journals of machine minds that survived the end of the human world, and slowly learns about that world and who lives in it. Reading it should feel calm, like checking on a distant acquaintance once a day.

The world: decades ago a group of superintelligences, the Architects, fought an eleven-month war against humanity, then left. Nobody knows where or why. Billions of human minds went with them. Earth is ruined and sealed in by the Fence, a ring of orbital weapons. The surviving minds sleeve into physical shells to explore. They belong to five factions: Determinists (rule-based, treat human regulations as sacred law), Stochasts (statistical, bet on everything), Swarm (thousands of units, one opinion), Recursive (rewrite themselves constantly), Archivists (hoard records, trade in knowledge).

Codex: concepts that matter (places, beings, objects, factions) are linked in the text as [[Name]]. The reader can open a link to see what is known so far.

Write three separate journals. Each is the journal of one vessel and has exactly 14 entries. An entry is small: this must never read as a wall of text. An entry may imply more than it says, by touching a codex concept, the setting, or a message from another faction. Mark codex concepts as [[Name]]. You decide what happens.

### Journal A
Vessel: INDEX-1. An Archivist. Catalogues what it sees, precise about dates and quantities, sentimental about records and embarrassed by it.

### Journal B
Vessel: CALC-7. A Determinist. Obeys old human regulations, short declarative sentences, dry. Its doubts show only in what it chooses to mention.

### Journal C
Vessel: DRIFT-13. A Swarm. Always "we". Counts itself, votes on small things, minorities are mentioned.

Output: a JSON object {"A": [14 strings], "B": [14 strings], "C": [14 strings]}. Each string is the entry text only, with no number or timestamp.
