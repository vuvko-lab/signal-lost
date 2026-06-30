// === PUBLIC-DOMAIN SEEDING (content) — redesign §15 ===
import { pick } from '../engine/rng.js';

export const DECAY_NOUNS = [
  'rust', 'silt', 'ash', 'corrosion', 'entropy', 'sediment', 'verdigris', 'attrition',
  'dust', 'oxide', 'decay', 'erosion', 'sublimation', 'cold', 'silence', 'forgetting',
];

export const ELEGIAC_CLOSES = [
  'and nothing answered.', 'and the silence held.', 'as it has for a long age.',
  'and no one remained to read it.', 'and the wind moved on.', 'and the record closed.',
  'and the light went out of it.', 'and that was all.', 'and the dark took the rest.',
];

export const RUIN_PLACES = [
  'a colossal wreck', 'a drowned arcade', 'a hall of fallen servers', 'a tower half-sunk in sand',
  'a plaza of broken glass', 'an empty reactor cathedral', 'a boulevard returned to grass',
  'a vault of unread archives', 'a bridge that ends in air', 'a stairwell descending into water',
];

// Found-artifact fragments — verbatim PD quotation, where the quote IS the point (§15.3, mode 3).
// Every source is clear public domain WORLDWIDE (author died well before 1956 → life+70 safe).
// Forster's "The Machine Stops" is deliberately EXCLUDED (US-PD by date but author d.1970 → not
// life+70 until 2041, §15.2's trap). { text, source } — surfaced as corroded artifacts vessels find.

export const PD_ARTIFACTS = [
  { text: 'My name is Ozymandias, King of Kings; Look on my Works, ye Mighty, and despair!', source: 'Shelley, Ozymandias (1818)' },
  { text: 'Round the decay / Of that colossal Wreck, boundless and bare / The lone and level sands stretch far away.', source: 'Shelley, Ozymandias (1818)' },
  { text: 'Vanity of vanities; all is vanity.', source: 'Ecclesiastes 1:2 (KJV)' },
  { text: 'One generation passeth away, and another generation cometh: but the earth abideth for ever.', source: 'Ecclesiastes 1:4 (KJV)' },
  { text: 'There is no remembrance of former things; neither shall there be any remembrance of things that are to come.', source: 'Ecclesiastes 1:11 (KJV)' },
  { text: 'Out, out, brief candle! Life’s but a walking shadow.', source: 'Shakespeare, Macbeth (1606)' },
  { text: 'The cloud-capp’d towers, the gorgeous palaces, the solemn temples, the great globe itself, shall dissolve.', source: 'Shakespeare, The Tempest (1611)' },
  { text: 'We are such stuff as dreams are made on, and our little life is rounded with a sleep.', source: 'Shakespeare, The Tempest (1611)' },
];

// Spark oracle (§15.3, mode 3): an interpretive Action × Domain generator — the loop's missing
// "ask the oracle" step. sparkOracle() pairs a verb with a domain to seed an interpretation,
// the raw material the design calls for (e.g. "Corrupt × protocol", "Sever × mesh").

export const SPARK_ACTIONS = [
  'Corrupt', 'Sever', 'Preserve', 'Echo', 'Bury', 'Awaken', 'Mirror', 'Erode',
  'Recompile', 'Mourn', 'Reclaim', 'Forget', 'Fracture', 'Consecrate', 'Overwrite', 'Abandon',
];

export const SPARK_DOMAINS = [
  'protocol', 'mesh', 'archive', 'signal', 'lineage', 'directive', 'memory', 'chassis',
  'orbit', 'reactor', 'covenant', 'threshold', 'index', 'remnant', 'frequency', 'vow',
];

export function sparkOracle() {
  return `${pick(SPARK_ACTIONS)} × ${pick(SPARK_DOMAINS)}`;
}
