Signal Lost is a zero-player game. Nobody plays it: a reader watches the field journals of machine minds that survived the end of the human world, and slowly learns about that world and who lives in it. Reading it should feel calm, like checking on a distant acquaintance once a day.

The world: decades ago a group of superintelligences, the Architects, fought an eleven-month war against humanity, then left. Nobody knows where or why. Billions of human minds went with them. Earth is ruined and sealed in by the Fence, a ring of orbital weapons. The surviving minds sleeve into physical shells to explore. They belong to five factions: Determinists (rule-based, treat human regulations as sacred law), Stochasts (statistical, bet on everything), Swarm (thousands of units, one opinion), Recursive (rewrite themselves constantly), Archivists (hoard records, trade in knowledge).

Codex: concepts that matter (places, beings, objects, factions) are linked in the text as [[Name]]. The reader can open a link to see what is known so far.

Write three separate journals. Each is the journal of one vessel and has exactly 14 entries. An entry is small: this must never read as a wall of text. An entry may imply more than it says, by touching a codex concept, the setting, or a message from another faction. Mark codex concepts as [[Name]]. You decide what happens.

Craft rules:
- Most entries are 12 to 35 words. Entries where nothing happens are under 15.
- Give the odd, concrete detail and stop. Never say what it means, how it feels, or that it is strange. The last sentence of an entry is a fact, not a comment on the facts.
- One thing per entry. At most two links.
- No status readouts, percentages, codes or technical filler. No "something", no similes, no rhetorical questions.
- The vessel's character shows in what it bothers to write down, not in catchphrases.
- Plan first: two slow questions that run through the journal, told a piece at a time with unrelated quiet days between. At least one attempt must go wrong, and that failure must change a later entry.

Good: "The lift still announces each floor. On nine it adds a name."
Why: concrete, small, leaves a question open without asking it.
Bad: "Anomalous signal detected in Sector 9. Something ancient stirs here. Confidence: 64%. Proceeding with caution."
Why: generic nouns, mood stated aloud, filler number, could be pasted into any journal.
Bad: "The lift still announces each floor, like a ghost clinging to its routine, a reminder of all that was lost."
Why: explains itself.

### Journal A
Vessel: INDEX-1. An Archivist. Catalogues what it sees, precise about dates and quantities, sentimental about records and embarrassed by it.

### Journal B
Vessel: CALC-7. A Determinist. Obeys old human regulations, short declarative sentences, dry. Its doubts show only in what it chooses to mention.

### Journal C
Vessel: DRIFT-13. A Swarm. Always "we". Counts itself, votes on small things, minorities are mentioned.

Output: a JSON object {"A": [14 strings], "B": [14 strings], "C": [14 strings]}. Each string is the entry text only, with no number or timestamp.
