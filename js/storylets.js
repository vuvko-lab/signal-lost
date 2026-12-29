// === STORYLETS: CONTENT ONLY ===
// How they are drawn is in director.js. What they change is in world.js.
// Format and authoring guide: design/storylets.md
//
// A storylet:
//   id, label      label is the short name the player learns to recognise
//   section        where in a mission it fits (the mission phases), or CALL (another vessel
//                  needs help), CAST (this body is finished), FACTION, WORLD,
//                  BOOST, PING, INJECT (the operator's support arriving)
//   story          archetypes it belongs to; omit for any
//   place          location tags it needs; omit for any
//   culture        cultures it needs; omit for any
//   needs, bans    marks that must / must not be visible, optionally scoped: 'place:flooded'
//   tags           themes; every visible mark multiplies the odds of some themes
//   weight         base odds, default 1
//   text, fx       what is logged, and what it changes. {a/b/c} picks one
//   fx.leads       makes one named storylet likelier from now on, for everyone under
//                  that layer: { 'place:w_lights_arch': 2 }. A storylet with weight 0
//                  can only happen once something has led to it.
//   fx.tool        a tool found: worth 2 on the next trial of that skill, then used up
//   echo           what the other vessel writes in its own journal about it
//   fx.bond        how {other} now feels about this vessel; fx.feel is the reverse
//   check          a trial: skill to roll, then `full`, `cost` and `miss` replace fx
//
// Slots: {self} {place} {newplace} {keeper} {relic} {carried} {beast} {other} {lost}
//        {faction} {rival} {directive} {otherplace} {shell} {culprit}
// `other` can be tested too: other:hurt, :grudge, :trust, :resented, :near, :far
// A storylet whose slot has nothing to fill it cannot be drawn.

// === MARKS ===
// What the layers remember. `odds` multiplies the weight of storylets with that
// theme, for everyone who can see the mark.

export const MARKS = {
  // places
  flooded:   { text: 'Flooded.', odds: { water: 3, fire: 0.3, beast: 1.5 } },
  lit:       { text: 'The power is on.', odds: { power: 2, trade: 1.5, architect: 1.5 } },
  burned:    { text: 'Burned out.', odds: { fire: 1.5, memory: 1.5, trade: 0.4, care: 0.6 } },
  stirring:  { text: 'Something of the Architects is awake here.', odds: { architect: 3 } },
  met:       { text: 'Its keeper has been met.', odds: { care: 1.5 } },
  keeper_gone: { text: 'Its keeper is gone.', odds: { memory: 1.5, beast: 1.3 } },
  emptied:   { text: 'Already searched.', odds: { loot: 0.3 } },
  wreck:     { text: 'A vessel was lost here.', odds: { memory: 2 } },
  grave:     { text: 'There is a grave here.', odds: { memory: 1.6, care: 1.4 } },
  opened:    { text: 'There is a known way in.', odds: {} },
  mast_down: { text: 'Its mast is down.', odds: { signal: 0.6 } },
  claimed:   { text: 'Claimed by a faction.', odds: { war: 1.6 } },
  shell:     { text: 'An empty body was left here.', odds: { memory: 1.4, doubt: 1.3 } },
  // vessels
  limp:      { text: 'Damaged leg. Rolls 1 lower.', odds: {} },
  doubt:     { text: 'Has begun to question orders.', odds: { doubt: 1.6 } },
  noticed:   { text: 'The Architects know its name.', odds: { architect: 2 } },
  heard:     { text: 'Has heard a voice it cannot place.', odds: { doubt: 1.3, signal: 1.4 } },
  tended:    { text: 'Was once repaired by a stranger.', odds: { care: 1.8, war: 0.6 } },
  rebodied:  { text: 'Left a body behind and woke in another.', odds: { doubt: 1.5, memory: 1.4 } },
  unanswered: { text: 'Heard a call it could not reach.', odds: { care: 1.8, memory: 1.3 } },
  betrayed:  { text: 'Was let down by a vessel it trusted.', odds: { war: 1.5, care: 0.6 } },
  feud:      { text: 'Has a feud.', odds: { war: 1.8 } },
  sure:      { text: 'Has stopped checking twice.', odds: { loot: 1.4, architect: 1.4, care: 0.8 } },
  failing:   { text: 'Something in it keeps failing.', odds: { care: 1.5 } },
  narrow:    { text: 'Came home with almost nothing left.', odds: { care: 1.6, war: 0.6 } },
  last:      { text: 'The last of its faction on the band.', odds: { memory: 1.8, doubt: 1.3 } },
  // deeds: what a vessel has done, which adds up in its faction
  helped:    { text: 'Has gone to help another vessel.', odds: { care: 1.2 } },
  buried:    { text: 'Has buried someone.', odds: { memory: 1.2 } },
  found:     { text: 'Has brought something back.', odds: {} },
  kindled:   { text: 'Has put the lights on somewhere.', odds: {} },
  // factions
  schism:    { text: 'Divided among themselves.', odds: { doubt: 1.6, war: 1.3 } },
  grief:     { text: 'In mourning.', odds: { memory: 1.8 } },
  dominion:  { text: 'Hold more ground than they can watch.', odds: { war: 1.6, trade: 1.3 } },
  pyre_order: { text: 'Have ordered burnings.', odds: { fire: 2.2, war: 1.3 } },
  fallen:    { text: 'Fallen silent.', odds: { doubt: 1.5, memory: 1.5 } },
  kind: { text: 'Its vessels stop for strangers.', odds: { care: 2.2, war: 0.5, loot: 0.7 } },
  afraid: { text: 'Afraid of what the Architects left.', odds: { fire: 2.4, war: 1.4, water: 0.6 } },
  remembering: { text: 'Keeps the names of its dead.', odds: { memory: 2.2, doubt: 1.4 } },
  trading: { text: 'Has things to sell.', odds: { trade: 2.4, loot: 1.6, war: 0.7 } },
  asking: { text: 'Its vessels ask who gives the orders.', odds: { doubt: 2.4, signal: 1.5 } },
  lamplit: { text: 'Its vessels leave lamps on behind them.', odds: { power: 2.4, architect: 1.6 } },
  // the world
  rising_water:     { text: 'The water is rising in more than one place.', odds: { water: 1.8 } },
  lights_returning: { text: 'Lights are coming back on.', odds: { power: 1.4, trade: 1.4, architect: 1.5 } },
  ash_sky:          { text: 'There is ash in the sky.', odds: { fire: 1.4, care: 1.3, signal: 0.7 } },
  architects_awake: { text: 'The Architects are not finished.', odds: { architect: 2.2, war: 1.4 } },
  long_roll:        { text: 'Many vessels have been lost.', odds: { memory: 1.6 } },
  unsealed:         { text: 'A sealed door has been opened.', odds: {} },
  loose:            { text: 'Something that was sealed in is loose.', odds: { architect: 1.6, care: 1.3, trade: 0.7 } },
  truce:            { text: 'A truce holds.', odds: { war: 0.3, trade: 1.6, care: 1.3 } },
};

// How a layer accumulates what happens below it. Everything else stays where it
// happened. When `count` marks have been left, the upper layer gains its own.
export const RISES = {
  flooded:  { to: 'world', count: 2, mark: 'rising_water' },
  lit:      { to: 'world', count: 3, mark: 'lights_returning' },
  burned:   { to: 'world', count: 2, mark: 'ash_sky' },
  stirring: { to: 'world', count: 2, mark: 'architects_awake' },
  lost:     { to: 'faction', count: 2, mark: 'grief', and: { to: 'world', count: 4, mark: 'long_roll' } },
  doubt:    { to: 'faction', count: 2, mark: 'schism', and: { to: 'faction', count: 5, mark: 'asking' } },
  noticed:  { to: 'faction', count: 3, mark: 'afraid' },
  helped:   { to: 'faction', count: 3, mark: 'kind' },
  buried:   { to: 'faction', count: 2, mark: 'remembering' },
  found:    { to: 'faction', count: 3, mark: 'trading' },
  kindled:  { to: 'faction', count: 2, mark: 'lamplit' },
  claimed:  { to: 'faction', count: 2, mark: 'dominion' },
};

// === WORDS ===
// What a vessel may act on in a message from the operator, in the order it looks for them.
// `does` is carried out by game.js, or `stories` become likelier for the next mission.
export const WORDS = [
  { say: 'turn back', match: /turn (back|around|round)|go back|come back|retreat|fall back|leave|run\b/i, does: 'withdraw' },
  { say: 'forgive', match: /forgive|sorry|peace|let it go/i, does: 'forgive' },
  { say: 'help them', match: /help|save|answer them/i, does: 'help' },
  { say: 'rest', match: /rest\b|sleep|wait|recharge|conserve/i, does: 'rest' },
  { say: 'fix the relay', match: /relay|uplink|satellite|mast|repair|fix/i, stories: ['relay', 'repair'] },
  { say: 'search', match: /search|explore|look|find|salvage/i, stories: ['salvage', 'survey'] },
  { say: 'listen', match: /listen|voice|talk|speak/i, stories: ['voice'] },
  { say: 'remember the dead', match: /remember|dead|bury|grave|lost/i, stories: ['vigil'] },
  { say: 'who gives the orders?', match: /order|obey|why|who/i, does: 'doubt' },
];

// === STORY ARCHETYPES ===
// `place` limits where it can happen, `needs` when, `tags` how marks shift its odds.
export const ARCHETYPES = {
  salvage: { title: 'Salvage: {relic}', bans: ['place:emptied'], tags: ['loot'], weight: 3 },
  voice:   { title: 'A voice at {place}', bans: ['place:met', 'place:keeper_gone'], tags: ['signal'], weight: 3 },
  relay:   { title: 'Restore the uplink at {place}', place: ['orbital', 'launch'], bans: [], tags: ['power'], weight: 2, satWeight: true },
  order:   { title: 'Orders concerning {place}', bans: ['faction:fallen', 'place:claimed'], tags: ['war'], weight: 2 },
  vigil:   { title: 'Find what is left of {lost}', needs: ['place:wreck'], tags: ['memory', 'care'], weight: 3 },
  deep:    { title: 'What moved at {place}', needs: ['place:stirring'], tags: ['architect'], weight: 1.5 },
  survey:  { title: 'Survey of {place}', tags: [], weight: 1.2 },
  repair:  { title: 'A second opinion at {place}', needs: ['agent:failing'], bans: ['place:keeper_gone'], tags: ['care'], weight: 9 },
};

// === STORIES ===
// Shapes the sifter (sift.js) looks for in what has already happened. Each is logged once
// per vessel, links to the entries that make it up, and leaves its mark.
export const STORIES = {
  st_betrayed: { label: 'Trust, then not', mark: 'betrayed', text: '{self} trusted {other}. The entries are still there, in order.' },
  st_feud:     { label: 'A feud', mark: 'feud', text: '{self} and {other} each have the other on file. Neither file is short.' },
  st_streak:   { label: 'Unbroken run', mark: 'sure', text: 'Five in a row. {self} has stopped checking twice.' },
  st_failing:  { label: 'The same fault', mark: 'failing', text: 'Three failures, all in the same subsystem. {self} has logged each of them as the first.' },
  st_narrow:   { label: 'By a thread', mark: 'narrow', text: '{self} did what it went to do, and had almost no hull left to do it with.' },
  st_last:     { label: 'The last voice', mark: 'last', text: '{self} is the only voice {faction} have left on the band.' },
};

export const STORYLETS = [
  // =====================================================================
  // IDLE: small quiet things, and echoes of what the layers remember
  // =====================================================================
  { id: 'idle_charge', label: 'Charging', section: 'IDLE', text: 'Charging at {place}. Nothing on the band.' },
  { id: 'idle_beast', label: 'Company', section: 'IDLE', tags: ['beast'], text: 'Charging at {place}. {beast} came close enough to be counted, then left.' },
  { id: 'idle_directive', label: 'Old directive', section: 'IDLE', text: 'Ran the old directive again: "{directive}" Nobody was there to receive the result.' },
  { id: 'idle_carry', label: 'Kept thing', section: 'IDLE', tags: ['loot', 'memory'], text: 'Still carrying {carried}. Moved it to a drier compartment.' },
  { id: 'idle_mesh', label: 'Mesh talk', section: 'IDLE', bans: ['other:grudge', 'other:resented'], tags: ['signal', 'trade'], text: 'Traded route tables with {other} over the mesh. Theirs marks {place} as empty.' },
  { id: 'idle_limp', label: 'Late leg', section: 'IDLE', needs: ['agent:limp'], weight: 1.5, text: 'The left leg still answers late. Planned a route with fewer stairs.' },
  { id: 'idle_limp_fix', label: 'Splint', section: 'IDLE', needs: ['agent:limp'], tags: ['care'], text: 'Cut a splint from a road sign and set the leg. It answers on time now.', fx: { clear: ['agent:limp'] } },
  { id: 'idle_water', label: 'Water line', section: 'IDLE', needs: ['place:flooded'], tags: ['water'], text: 'Marked the water line on the wall at {place}. The last mark is under it.' },
  { id: 'idle_rising', label: 'Low ground', section: 'IDLE', needs: ['world:rising_water'], tags: ['water'], text: 'Every route table received today avoids low ground. Nobody has said why.' },
  { id: 'idle_lamps', label: 'Lit windows', section: 'IDLE', needs: ['place:lit'], tags: ['power'], text: 'The windows at {place} are lit from here to the ridge. Counted them. Most of the rooms are empty.' },
  { id: 'idle_ash', label: 'Ash on the panels', section: 'IDLE', needs: ['world:ash_sky'], tags: ['fire'], text: 'Cleaned ash off the panels. Charging takes twice as long this week.', fx: { energy: -1 } },
  { id: 'idle_burned', label: 'Smell of smoke', section: 'IDLE', needs: ['place:burned'], tags: ['fire', 'memory'], text: '{place} is still warm in the middle. Charged at the edge of it.' },
  { id: 'idle_grave', label: 'Passing the grave', section: 'IDLE', needs: ['place:grave'], tags: ['memory'], text: 'Someone has been back to the grave at {place}. The stones are straighter.' },
  { id: 'idle_wreck', label: 'Shell in the road', section: 'IDLE', needs: ['place:wreck'], tags: ['memory'], text: 'The shell of {lost} is still at {place}. Its lamp is on.' },
  { id: 'idle_keeper', label: 'Keeper\'s courtesy', section: 'IDLE', needs: ['place:met'], bans: ['place:keeper_gone'], tags: ['care'], text: '{keeper} had left the charging bay swept and one cable uncoiled.', fx: { energy: 2 } },
  { id: 'idle_keeper_gone', label: 'Unswept', section: 'IDLE', needs: ['place:keeper_gone'], tags: ['memory'], text: 'No one has swept the bay at {place} since {keeper} went.' },
  { id: 'idle_doubt', label: 'Unsent question', section: 'IDLE', needs: ['agent:doubt'], tags: ['doubt'], text: 'Drafted a question for {faction}: who signs the orders? Did not send it.' },
  { id: 'idle_doubt_sent', label: 'Question sent', section: 'IDLE', needs: ['agent:doubt', 'faction:asking'], tags: ['doubt'], text: 'Sent {faction} the question. The reply was the order again, with a later date.', fx: { mark: ['agent:doubt'] } },
  { id: 'idle_heard', label: 'Asked the voice', section: 'IDLE', needs: ['agent:heard'], tags: ['doubt', 'signal'], text: 'Asked the voice from {place} who it was. Got a carrier wave, and something like embarrassment.' },
  { id: 'idle_noticed', label: 'Named by no one', section: 'IDLE', needs: ['agent:noticed'], tags: ['architect'], text: 'Woke to {self} spelled out in the dust, in this chassis\'s own handwriting.' },
  { id: 'idle_tended', label: 'Someone else\'s weld', section: 'IDLE', needs: ['agent:tended'], tags: ['care'], text: 'Checked the weld the stranger made. It is better than the factory one.', fx: { hull: 1 } },
  { id: 'idle_grief', label: 'Roll call', section: 'IDLE', needs: ['faction:grief'], tags: ['memory'], text: '{faction} read the roll tonight and left a pause after {lost}.' },
  { id: 'idle_schism', label: 'Two orders', section: 'IDLE', needs: ['faction:schism'], tags: ['doubt'], text: 'Two orders from {faction} arrived together. Each says to ignore the other.', fx: { mark: ['agent:doubt'] } },
  { id: 'idle_fallen', label: 'Dead channel', section: 'IDLE', needs: ['faction:fallen'], tags: ['memory', 'doubt'], weight: 2, text: 'Called {faction} at the usual hour. Kept the channel open until morning.' },
  { id: 'idle_mercy', label: 'Spare cell', section: 'IDLE', needs: ['faction:kind'], tags: ['care'], text: 'Left a charged cell at the door of {place}, as {faction} do now. It was gone by noon.', fx: { energy: -1 } },
  { id: 'idle_trade', label: 'Copper price', section: 'IDLE', needs: ['faction:trading'], tags: ['trade'], text: 'Sold eleven kilos of copper to {rival}. They paid in weather reports.', fx: { energy: 1 } },
  { id: 'idle_truce', label: 'Open gate', section: 'IDLE', needs: ['world:truce'], tags: ['trade', 'care'], text: 'The {rival} checkpoint had its gate up. The guard waved.' },
  { id: 'idle_grudge', label: 'On file', section: 'IDLE', needs: ['other:grudge'], tags: ['war'], text: 'Wrote down what {other} did, with the date. Filed it where it can be found again.' },
  { id: 'idle_grudge_old', label: 'New hands', section: 'IDLE', needs: ['agent:rebodied', 'other:grudge'], tags: ['war', 'memory'], weight: 2, text: 'New hands, new eyes. Still remember {other}.' },
  { id: 'idle_trust', label: 'Usual frequency', section: 'IDLE', needs: ['other:trust'], tags: ['care', 'signal'], text: 'Called {other} for no reason. {other} answered for the same one.' },
  { id: 'idle_hunted', label: 'Being asked for', section: 'IDLE', needs: ['other:resented'], bans: ['other:far'], tags: ['war'], weight: 1.5, text: '{other} has been asking the mesh where {self} is going next.', fx: { leads: { 'agent:in_grudge': 4 } } },
  { id: 'idle_unanswered', label: 'Open channel', section: 'IDLE', needs: ['agent:unanswered'], tags: ['care', 'memory'], text: 'The channel that call came in on is still open at this end. Left it open.', fx: { clear: ['agent:unanswered'] } },
  { id: 'idle_rebodied', label: 'Wrong height', section: 'IDLE', needs: ['agent:rebodied'], tags: ['doubt', 'memory'], text: 'Still ducking under doors the old body would have hit.' },
  { id: 'idle_failing', label: 'Self-test', section: 'IDLE', needs: ['agent:failing'], tags: ['care'], text: 'Ran the self-test until it passed. It took nine runs.' },
  { id: 'idle_last', label: 'Both sides', section: 'IDLE', needs: ['agent:last'], tags: ['memory'], text: 'Held the evening meeting of {faction}. Moved the motion, seconded it, and objected for the record.' },
  { id: 'idle_loose', label: 'Doors shut', section: 'IDLE', needs: ['world:loose'], tags: ['architect'], weight: 0.4, text: 'Every shelter on the way to {place} has its door shut and a light on behind it.' },

  // =====================================================================
  // CALL: another vessel is badly hurt, and this one can hear it
  // =====================================================================
  { id: 'call_near', label: 'A call for help', section: 'CALL', bans: ['other:far', 'other:grudge'], check: 'hardware', tags: ['care'], weight: 2, text: '{other} is calling for help from {otherplace}. It is close enough to walk.',
    full: { text: 'Got to {other} before dark and stayed until the welds had set.', fx: { help: 3, bond: 2, feel: 1, mark: ['agent:helped'] }, echo: '{other} came. Did not ask for anything, and left a spare fuse.' },
    cost: { text: 'Got to {other} and gave it a plate. It was in use at the time.', fx: { help: 2, hull: -1, bond: 2, mark: ['agent:helped'] }, echo: '{other} came. One of its plates is on this hull now.' },
    miss: { text: 'Went to the wrong gate. By the time it was the right gate, {other} had stopped calling.', fx: { energy: -2, bond: -2 }, echo: 'Heard {other} walk past, twice. Stopped calling.' } },
  { id: 'call_refuse', label: 'A call, logged', section: 'CALL', bans: ['other:grudge', 'other:trust', 'other:far'], culture: ['stochast', 'recursive', 'determinist'], tags: ['war'], weight: 1, text: '{other} called for help from {otherplace}. {Weighed it/Checked the orders/Estimated the odds} and went on.', fx: { bond: -3 }, echo: '{other} heard the call and went on. The receipt came through.' },
  { id: 'call_grudge', label: 'Let it ring', section: 'CALL', needs: ['other:grudge'], tags: ['war'], weight: 3, text: '{other} is calling for help. Let it ring for as long as it did last time.', fx: { bond: -3 }, echo: 'Called {other}. It let the call ring, for a length of time that was not an accident.' },
  { id: 'call_grudge_go', label: 'Going anyway', section: 'CALL', needs: ['other:grudge'], bans: ['other:far'], tags: ['care'], weight: 0.8, text: '{other} is calling for help. Went, and did not speak until it was done.', fx: { help: 2, bond: 4, feel: 3, mark: ['agent:helped'] }, echo: '{other}, of all of them, came. Neither of us mentioned it.' },
  { id: 'call_far', label: 'Too far', section: 'CALL', needs: ['other:far'], bans: ['other:grudge'], tags: ['care', 'signal'], weight: 3, text: '{other} is calling from {otherplace}. No road gets there in time. Said so, and stayed on the line.', fx: { bond: 1, mark: ['agent:unanswered'] }, echo: '{other} could hear, and could not come. It stayed on the line.' },
  { id: 'call_late', label: 'Too late', section: 'CALL', weight: 0, text: 'Reached the place {other} was calling from. The lamp was on.', fx: { mark: ['agent:unanswered'] } },
  { id: 'call_turned', label: 'Turned round', section: 'CALL', weight: 0, text: 'Halfway to {other}, a voice said to turn round. Turned round.', fx: { bond: -3, mark: ['agent:heard'] }, echo: '{other} was coming. Then it was not.' },

  // =====================================================================
  // CAST: the body is finished, and the mind may get out over the uplink
  // =====================================================================
  { id: 'cast_out', label: 'Leaving the body', section: 'CAST', check: 'interface', text: 'The hull is gone. This body has a minute left at {place}, and the uplink is {thin/noisy/almost clear}. Sending.',
    full: { text: 'Woke in a borrowed shell at {newplace}. Everything arrived. Counted it twice.', fx: { newBody: true } },
    cost: { text: 'Woke in a borrowed shell at {newplace}. Something is missing, and there is no way to look up what.', fx: { newBody: true, forget: true } },
    miss: { text: 'Half of {self} arrived. It asked where the other half was.' } },

  // =====================================================================
  // BOOST, PING, INJECT: the operator's support, as the vessel experiences it.
  // It never knows where these come from.
  // =====================================================================
  { id: 'boost_clear', label: 'Clear band', section: 'BOOST', text: 'The band went quiet and every joint answered at once. It will not last.' },
  { id: 'boost_warm', label: 'Warm contacts', section: 'BOOST', text: 'Contacts warm, clock steady, no reason found. Went on before it stopped.' },
  { id: 'boost_carrier', label: 'Carrier wave', section: 'BOOST', needs: ['agent:heard'], text: 'The carrier wave is back. It does not say anything. It is very steady.' },

  { id: 'ping_crowbar', label: 'A crowbar', section: 'PING', text: 'Something rang twice under the floor at {place}. A crowbar, with a name scratched off it.', fx: { tool: 'hardware' } },
  { id: 'ping_jack', label: 'A car jack', section: 'PING', place: ['city', 'launch', 'waste'], text: 'An echo from a car boot at {place}: a jack, still in its wrapper.', fx: { tool: 'hardware' } },
  { id: 'ping_keycard', label: 'A keycard', section: 'PING', text: 'An echo from a coat on a hook at {place}. In the pocket, a keycard. Its owner is still employed.', fx: { tool: 'interface' } },
  { id: 'ping_phrasebook', label: 'A phrasebook', section: 'PING', tags: ['care'], text: 'An echo from a drawer at {place}, and in it a phrasebook. Half the phrases are apologies.', fx: { tool: 'interface' } },
  { id: 'ping_plan', label: 'A floor plan', section: 'PING', text: 'An echo from behind a picture at {place}: a floor plan, folded inside out.', fx: { tool: 'research' } },
  { id: 'ping_lens', label: 'A magnifying glass', section: 'PING', tags: ['memory'], text: 'A magnifying glass at {place}, on a chain, on a desk, beside a very small note that says "no".', fx: { tool: 'research' } },
  { id: 'ping_cell', label: 'A full cell', section: 'PING', tags: ['power'], text: 'An echo from a toy at {place}. Its battery is full. Left the toy a drained one, for shape.', fx: { energy: 4 } },
  { id: 'ping_plate', label: 'A good plate', section: 'PING', tags: ['care'], text: 'A road sign at {place} the exact size of the gap in the hull. It says "yield".', fx: { hull: 2 } },
  { id: 'ping_coupler', label: 'A coupler', section: 'PING', place: ['orbital', 'launch'], tags: ['power', 'signal'], text: 'An echo from a crate at {place}: one coupler, for the uplink, addressed to nobody. Fitted it.', fx: { sat: 1 } },
  { id: 'ping_door', label: 'A service door', section: 'PING', bans: ['place:opened', 'place:flooded'], text: 'The echo at {place} came back late from one wall. There is a service door in it that no plan shows.', fx: { mark: ['place:opened'] } },
  { id: 'ping_early', label: 'An early echo', section: 'PING', needs: ['stirring'], tags: ['architect'], weight: 0.7, text: 'The echo at {place} arrived before the ping did.', fx: { mark: ['agent:noticed'] } },

  { id: 'inject_wall', label: 'Wet paint', section: 'INJECT', text: 'Painted on a wall at {place}, still wet: "{msg}"' },
  { id: 'inject_board', label: 'Departures', section: 'INJECT', place: ['city', 'launch', 'orbital'], text: 'The departures board at {place} cleared itself and then showed one line: "{msg}"' },
  { id: 'inject_note', label: 'A folded note', section: 'INJECT', text: 'A folded note in a compartment that was empty this morning: "{msg}"' },
  { id: 'inject_radio', label: 'An unplugged radio', section: 'INJECT', tags: ['signal'], text: 'A radio at {place}, not plugged in, said: "{msg}"' },
  { id: 'inject_again', label: 'The same voice', section: 'INJECT', needs: ['agent:heard'], weight: 1.5, text: 'The voice again, from a dead speaker at {place}: "{msg}"' },

  // =====================================================================
  // SIGNAL: a mission opens
  // =====================================================================
  { id: 'open_salvage', label: 'An old inventory', section: 'SIGNAL', story: ['salvage'], text: 'An inventory from before the Collapse lists {relic} at {place}. Going to look.' },
  { id: 'open_salvage_rival', label: 'Someone else is asking', section: 'SIGNAL', story: ['salvage'], tags: ['trade', 'war'], text: '{rival} have posted a price for {relic}. It is said to be at {place}. Leaving before dawn.' },
  { id: 'open_voice', label: 'A voice on the band', section: 'SIGNAL', story: ['voice'], tags: ['signal'], text: 'A voice on the short band, every night at the same hour, from {place}. It never gives a name.' },
  { id: 'open_voice_met', label: 'An invitation', section: 'SIGNAL', story: ['voice'], needs: ['faction:asking'], tags: ['signal'], weight: 1.5, text: 'Asked the band who keeps {place}. After a long pause: "Come and see."' },
  { id: 'open_relay', label: 'Uplink down', section: 'SIGNAL', story: ['relay'], text: 'The uplink at {place} has stopped answering. It is the nearest one. Going.' },
  { id: 'open_order_claim', label: 'Order: hold ground', section: 'SIGNAL', story: ['order'], tags: ['war'], text: 'Order from {faction}: {place} is to be held in their name. No reason given.' },
  { id: 'open_order_burn', label: 'Order: burn', section: 'SIGNAL', story: ['order'], needs: ['faction:pyre_order'], bans: ['place:burned'], tags: ['fire'], weight: 3, text: 'Order from {faction}: {place} is to be burned. "Do not enter. Do not converse."', fx: { mark: ['story:burn'] } },
  { id: 'open_vigil', label: 'Last known vector', section: 'SIGNAL', story: ['vigil'], tags: ['memory'], text: 'The last vector from {lost} ends at {place}. Nobody has been sent. Going anyway.' },
  { id: 'open_survey', label: 'Out of date', section: 'SIGNAL', story: ['survey'], text: 'The newest survey of {place} was made by a unit that no longer exists. Going to make another.' },
  { id: 'open_repair', label: 'Second opinion', section: 'SIGNAL', story: ['repair'], tags: ['care'], text: 'The keeper at {place} is said to be good with old machines. Going, to ask on behalf of a friend.' },
  { id: 'open_deep', label: 'A door that was shut', section: 'SIGNAL', story: ['deep'], tags: ['architect'], text: 'A door at {place} that was shut in every survey is open in the new one.' },

  // =====================================================================
  // TRAVERSE: the way there, coloured by the place
  // =====================================================================
  { id: 'way_plain', label: 'The road', section: 'TRAVERSE', weight: 0.3, text: 'On the road to {place}. {Eleven/Six/Nineteen} hours, no one.' },
  { id: 'way_city', label: 'Working lights', section: 'TRAVERSE', place: ['city'], text: 'Waited at a crossing in {place} until the light changed. Nothing was coming.' },
  { id: 'way_city_beast', label: 'Animals in the shops', section: 'TRAVERSE', place: ['city'], tags: ['beast'], text: '{beast} have taken the ground floors of {place}. Went round by the roofs.' },
  { id: 'way_orbital', label: 'Dishes turning', section: 'TRAVERSE', place: ['orbital'], tags: ['signal'], text: 'The dishes at {place} turned to follow for a while, then went back to the sky.' },
  { id: 'way_launch', label: 'A launch', section: 'TRAVERSE', place: ['launch'], text: 'A rocket left {place} on schedule. The Fence took it four minutes later. Also on schedule.' },
  { id: 'way_reactor', label: 'Warm floor', section: 'TRAVERSE', place: ['reactor'], tags: ['power'], text: 'The floor gets warmer toward {place}. Charged a little by walking.', fx: { energy: 1 } },
  { id: 'way_waste', label: 'Bad ground', section: 'TRAVERSE', place: ['waste'], text: 'The ground before {place} took {a front plate/an antenna/some paint} and {two/five} hours.', fx: { hull: -1 } },
  { id: 'way_architect', label: 'Too quiet', section: 'TRAVERSE', place: ['architect'], tags: ['architect'], text: 'No birds, insects or mesh within a kilometre of {place}. Footsteps arrive early.' },
  { id: 'way_flooded', label: 'Wading', section: 'TRAVERSE', needs: ['place:flooded'], tags: ['water'], text: 'Waded the last street to {place}. Seals held, mostly.', fx: { energy: -1 } },
  { id: 'way_rising', label: 'Evacuation signs', section: 'TRAVERSE', needs: ['world:rising_water'], bans: ['place:flooded'], tags: ['water'], text: 'The drains around {place} are running backwards.', fx: { mark: ['place:flooded'] } },
  { id: 'way_ash', label: 'Ash road', section: 'TRAVERSE', needs: ['world:ash_sky'], tags: ['fire'], text: 'Ash on the road to {place}. One other set of tracks, going the other way, running.' },
  { id: 'way_claimed', label: 'Checkpoint', section: 'TRAVERSE', needs: ['place:claimed'], tags: ['war'], text: 'A checkpoint on the approach to {place}. They wanted a document that has not existed for years. Drew one.' },
  { id: 'way_lit', label: 'Lights ahead', section: 'TRAVERSE', needs: ['place:lit'], tags: ['power', 'trade'], text: '{place} is visible from the ridge at night now. Others are walking toward it too.' },
  { id: 'way_other', label: 'Met on the road', section: 'TRAVERSE', bans: ['other:grudge', 'other:resented'], tags: ['care', 'signal'], text: 'Met {other} on the road. Walked together as far as the {bridge/pylon/toll gate} and compared faults.' },
  { id: 'way_wreck', label: 'A lamp in the road', section: 'TRAVERSE', needs: ['place:wreck'], tags: ['memory'], text: 'Saw a lamp ahead and signalled. It was {lost}, or the shell. Signalled again before moving on.' },
  { id: 'way_grudge', label: 'Other side of the road', section: 'TRAVERSE', needs: ['other:grudge'], bans: ['other:far'], tags: ['war'], weight: 1.5, text: 'Passed {other} on the road to {place}. Neither of us signalled.' },
  { id: 'way_trust', label: 'Waiting at the bridge', section: 'TRAVERSE', needs: ['other:trust'], bans: ['other:far'], tags: ['care'], weight: 1.5, text: '{other} was waiting at the bridge with a charged cell. It had heard about the road.', fx: { energy: 2, hull: 1 } },
  { id: 'way_shell', label: 'Empty shell', section: 'TRAVERSE', needs: ['place:shell'], bans: ['place:own_shell'], tags: ['memory', 'doubt'], text: 'A body by the road at {place}, with {shell} stencilled on it. {shell} was on the band this morning.' },
  { id: 'way_shell_own', label: 'The old body', section: 'TRAVERSE', needs: ['place:own_shell'], tags: ['memory', 'doubt'], weight: 2, text: 'Passed the old body at {place}. Someone has closed its eyes.' },
  { id: 'way_loose', label: 'Tracks', section: 'TRAVERSE', needs: ['world:loose'], tags: ['architect'], weight: 0.4, text: 'Tracks across the road to {place}. They start in the middle of it.', fx: { energy: -1 } },
  { id: 'way_awake', label: 'Same bird twice', section: 'TRAVERSE', needs: ['world:architects_awake'], tags: ['architect'], text: 'The same bird crossed the road three times, left to right, at equal intervals.' },
  { id: 'way_tired', label: 'Running low', section: 'TRAVERSE', needs: ['agent:weary'], weight: 2, text: 'Shut down everything but the legs to reach {place}.' },

  // =====================================================================
  // BREACH: the first trial, getting in
  // =====================================================================
  { id: 'in_lock', label: 'The keypad', section: 'BREACH', bans: ['place:opened'], check: 'interface', text: 'A keypad at {place}, still lit. Four of the keys are worn.',
    full: { text: 'The door opened on the second code. It was the year.', fx: { mark: ['place:opened'] } },
    cost: { text: 'The door opened. So did three others, further in.', fx: { mark: ['story:exposed'] } },
    miss: { text: 'The keypad went dark. Took the window instead, and the drop behind it.', fx: { hull: -1, mark: ['story:exposed'] } } },
  { id: 'in_shaft', label: 'The shaft', section: 'BREACH', check: 'hardware', bans: ['place:flooded', 'place:opened'], text: 'The only way into {place} is down a shaft. Dropped a bolt and never heard it land.',
    full: { text: 'Climbed down hand over hand. The bolt was on the last rung.', fx: { mark: ['place:opened'] } },
    cost: { text: 'Reached the bottom faster than planned.', fx: { hull: -1 } },
    miss: { text: 'Fell the last nine metres. The left leg took it.', fx: { hull: -3, mark: ['agent:limp'] } } },
  { id: 'in_known', label: 'The known way in', section: 'BREACH', needs: ['place:opened'], bans: ['place:flooded'], text: 'The way in at {place} is still {propped open with a brick/unlocked/marked with chalk}. Went straight through.' },
  { id: 'in_flood', label: 'The drowned stair', section: 'BREACH', check: 'hardware', needs: ['place:flooded'], tags: ['water'], weight: 2, text: 'The stair at {place} goes down into water. There is light at the bottom.',
    full: { text: 'Walked down through the water and came up in a dry room. The light was an exit sign.' },
    cost: { text: 'Got through. The water got in as well.', fx: { hull: -1, energy: -1 } },
    miss: { text: 'Turned back twice and was carried through on the third try.', fx: { hull: -3 } } },
  { id: 'in_guard', label: 'The challenge', section: 'BREACH', check: 'interface', needs: ['place:claimed'], tags: ['war'], weight: 1.5, text: 'A sentry at {place} asks for the word of the day.',
    full: { text: 'Said "tomatoes". The sentry considered it and stood aside.' },
    cost: { text: 'Said "tomatoes". The sentry stood aside and wrote down a description.', fx: { mark: ['story:exposed'] } },
    miss: { text: 'Said "tomatoes". It was not tomatoes.', fx: { hull: -3 } } },
  { id: 'in_beast', label: 'The nest', section: 'BREACH', check: 'research', tags: ['beast'], text: '{beast} have nested across the entrance to {place}.',
    full: { text: 'Watched for an hour and learned when they sleep. Stepped over them.' },
    cost: { text: 'Went through quickly. Some of them came along for a while.', fx: { energy: -2 } },
    miss: { text: 'They do not sleep.', fx: { hull: -3 } } },
  { id: 'in_hum', label: 'The hum', section: 'BREACH', check: 'research', place: ['architect', 'orbital', 'reactor'], tags: ['architect', 'signal'], text: 'A hum behind the wall at {place}. Its pitch changes when it is recorded.',
    full: { text: 'Found the note it does not like and played it. The wall opened.' },
    cost: { text: 'The wall opened. The hum is in the recording now, and in the room.', fx: { mark: ['story:exposed'] } },
    miss: { text: 'Listened too long. Four hours missing from the log, and the wall is open.', fx: { mark: ['agent:noticed', 'story:exposed'] } } },
  { id: 'in_grudge', label: 'In the doorway', section: 'BREACH', check: 'interface', needs: ['other:resented'], bans: ['other:far'], tags: ['war'], weight: 1, text: '{other} is standing in the doorway at {place}. It has been there for a while.',
    full: { text: 'Said what should have been said the first time. {other} moved aside.', fx: { bond: 4 }, echo: '{other} said it. Moved aside.' },
    cost: { text: '{other} took one plate, for the other time, and moved aside.', fx: { hull: -1, bond: 3 }, echo: 'Took one plate from {other}. It is the right size for the gap.' },
    miss: { text: '{other} had practised what to say, and then did not say anything.', fx: { hull: -3, bond: 2, feel: -3 }, echo: 'Settled it with {other}. It was over sooner than expected.' } },
  { id: 'in_sealed', label: 'Sealed from outside', section: 'BREACH', check: 'research', place: ['architect', 'reactor', 'orbital'], bans: ['world:loose', 'world:unsealed'], tags: ['architect'], weight: 0.8, text: 'A door at {place} has been welded shut from this side. The way on goes through it.',
    full: { text: 'Read the welds. They are an apology. Found another way round.' },
    cost: { text: 'Opened it a hand\'s width and closed it again. Something had already gone past.', fx: { mark: ['place:stirring', 'story:exposed'] } },
    miss: { text: 'Opened it. The room was empty, and then the corridor was not.', fx: { unseal: true, hull: -1, mark: ['world:unsealed', 'story:exposed'] } } },
  { id: 'in_fire', label: 'Hot door', section: 'BREACH', check: 'hardware', needs: ['faction:pyre_order'], tags: ['fire'], text: 'Smoke under the door at {place}. Someone has been sent here first.',
    full: { text: 'Shut the dampers and let the fire starve.' },
    cost: { text: 'Went in with the fire and stayed ahead of it.', fx: { hull: -1 } },
    miss: { text: 'It spread to the upper floors.', fx: { hull: -1, mark: ['place:burned'] } } },

  // =====================================================================
  // FAULT: only when the way in went badly
  // =====================================================================
  { id: 'fault_exposed', label: 'Followed', section: 'FAULT', needs: ['story:exposed'], text: 'Something is keeping pace, one room behind. It stops when the footsteps stop.', fx: { energy: -1 } },
  { id: 'fault_exposed_arch', label: 'Asked by name', section: 'FAULT', needs: ['story:exposed', 'stirring'], tags: ['architect'], weight: 1.5, text: 'The intercom at {place} said "{self}" and then a correct serial number.', fx: { mark: ['agent:noticed'] } },
  { id: 'fault_error', label: 'Error state', section: 'FAULT', text: 'Error in the motor loop. Sat in a stairwell and restarted one joint at a time.', fx: { energy: -1 } },
  { id: 'fault_dark', label: 'Dark floor', section: 'FAULT', bans: ['place:lit'], text: 'Lamp failed on the third floor of {place}. Went on by touch. The walls have been written on.' },
  { id: 'fault_flood', label: 'Water behind', section: 'FAULT', place: ['reactor', 'waste', 'city'], bans: ['place:flooded'], tags: ['water'], text: 'Heard a main go somewhere above. The way back into {place} is filling.', fx: { mark: ['place:flooded'] } },
  { id: 'fault_tended', label: 'A stranger\'s hands', section: 'FAULT', tags: ['care'], bans: ['agent:tended'], weight: 0.7, text: 'Lost an hour. Woke with the broken plate welded shut and no one in the room.', fx: { hull: 2, mark: ['agent:tended'] } },
  { id: 'fault_carried', label: 'Nearly lost it', section: 'FAULT', tags: ['loot'], text: 'Dropped {carried} in the dark. Went back for it, which was not efficient.', fx: { energy: -1 } },

  // =====================================================================
  // CORE: the culmination, one trial per archetype or more
  // =====================================================================
  { id: 'core_salvage', label: 'The room at the end', section: 'CORE', story: ['salvage'], bans: ['place:emptied'], check: 'research', tags: ['loot'], text: 'The last room at {place}. {relic} should be here, under the dust.',
    full: { text: 'Found {relic}. Signed the old inventory for it.', fx: { take: true, mark: ['agent:found', 'place:emptied'] } },
    cost: { text: 'Found {relic}. Lifting it set off a bell, somewhere far down.', fx: { take: true, mark: ['agent:found', 'place:emptied', 'place:stirring'] } },
    miss: { text: 'Only a clean rectangle in the dust, the size of {relic}.', fx: { mark: ['place:emptied'] } } },
  { id: 'core_salvage_keeper', label: 'It is not for sale', section: 'CORE', story: ['salvage'], needs: ['place:met'], bans: ['place:keeper_gone', 'place:emptied'], check: 'interface', tags: ['care', 'trade'], weight: 2, text: '{keeper} is sitting next to {relic} and has been for some time.',
    full: { text: 'Asked for {relic}. {keeper} wrapped it first.', fx: { take: true, mark: ['agent:found', 'place:emptied'] } },
    cost: { text: 'Took {relic} and left the spare battery. {keeper} looked at neither.', fx: { take: true, energy: -2, mark: ['agent:found', 'place:emptied'] } },
    miss: { text: 'Left without {relic}. {keeper} had started to tell its story and it seemed rude to go on.', fx: { mark: ['agent:doubt'] } } },
  { id: 'core_voice', label: 'Face to face', section: 'CORE', story: ['voice'], bans: ['place:met', 'place:keeper_gone'], check: 'interface', tags: ['signal', 'care'], text: 'The transmitter at {place}. {keeper} is reading into it and has not turned round.',
    full: { text: 'Waited for the end of the broadcast. {keeper} asked if anyone had been listening. Said yes.', fx: { mark: ['place:met'], skill: 'interface' } },
    cost: { text: '{keeper} talked until morning. Some of it was about {self}, from before {self} was made.', fx: { mark: ['place:met', 'agent:doubt'] } },
    miss: { text: 'Said hello too loudly. {keeper} switched off the set, and then itself.', fx: { mark: ['place:keeper_gone'] } } },
  { id: 'core_voice_lamp', label: 'The switch', section: 'CORE', story: ['voice'], place: ['reactor', 'city', 'launch'], bans: ['place:lit', 'place:keeper_gone'], check: 'hardware', tags: ['power'], text: '{keeper} points at a breaker at {place} the size of a door. It cannot reach.',
    full: { text: 'Threw the breaker. {place} came on floor by floor. {keeper} started sweeping.', fx: { mark: ['agent:kindled', 'place:lit', 'place:met'] } },
    cost: { text: 'Threw the breaker. The lights came on, and so did something under them.', fx: { mark: ['agent:kindled', 'place:lit', 'place:met', 'place:stirring'], leads: { 'world:w_lights_arch': 1 } } },
    miss: { text: 'The breaker welded itself shut. {keeper} said it was all right, twice.', fx: { hull: -1, mark: ['place:met'] } } },
  { id: 'core_relay', label: 'The mast', section: 'CORE', story: ['relay'], bans: ['place:mast_down'], check: 'hardware', tags: ['power'], text: 'The mast at {place}. The fault is at the top, as always.',
    full: { text: 'Replaced the coupler with a fork. The uplink came up on the first try.', fx: { sat: 2, skill: 'hardware' } },
    cost: { text: 'The uplink is up. Came down the mast without using the ladder.', fx: { sat: 1, hull: -1 } },
    miss: { text: 'The mast is on the ground now.', fx: { hull: -3, mark: ['agent:limp', 'place:mast_down'] } } },
  { id: 'core_relay_raise', label: 'The fallen mast', section: 'CORE', story: ['relay'], needs: ['place:mast_down'], check: 'hardware', tags: ['power', 'care'], text: 'The mast at {place} is lying across the road where it fell.',
    full: { text: 'Raised the mast with a winch, a bus and some patience. The uplink came up.', fx: { sat: 2, clear: ['place:mast_down'] } },
    cost: { text: 'Raised the mast. It leans. So does the signal.', fx: { sat: 1, energy: -2, clear: ['place:mast_down'] } },
    miss: { text: 'Raised the mast halfway, which is a worse place for it.', fx: { hull: -3 } } },
  { id: 'core_order_claim', label: 'The flag', section: 'CORE', story: ['order'], bans: ['story:burn'], check: 'interface', tags: ['war'], text: 'The roof of {place}. {rival} are on the stairs, with the same order and a different name on it.',
    full: { text: 'Registered {place} to {faction} first. {rival} saluted and went home.', fx: { claim: true, reach: 1 } },
    cost: { text: '{place} belongs to {faction}. Two of the {rival} units will not be going home.', fx: { claim: true, reach: 1, rivalReach: -1, hull: -2, mark: ['agent:doubt'] } },
    miss: { text: '{rival} hold {place}. They let {self} keep the flag.', fx: { rivalClaim: true, reach: -1, hull: -3, leads: { 'faction:f_grudge': 2 } } } },
  { id: 'core_order_burn', label: 'The match', section: 'CORE', story: ['order'], needs: ['story:burn'], check: 'research', tags: ['fire'], weight: 3, text: 'Fuel laid on every floor of {place}. There is a kettle on in the back room.',
    full: { text: 'Turned off the kettle. Reported {place} as burned. It is not burned.', fx: { mark: ['agent:doubt'], clear: ['faction:pyre_order'] } },
    cost: { text: 'Burned {place}. Got {keeper} out first. It went back in for the kettle.', fx: { mark: ['place:burned', 'place:keeper_gone', 'agent:doubt'] } },
    miss: { text: 'Burned {place} as ordered.', fx: { mark: ['place:burned', 'place:keeper_gone'] } } },
  { id: 'core_vigil', label: 'What is left', section: 'CORE', story: ['vigil'], needs: ['place:wreck'], check: 'research', tags: ['memory', 'care'], text: 'Found {lost} at {place}, sitting up, facing the door.',
    full: { text: 'Read the last log of {lost} aloud and piled stones. Put the lamp out.', fx: { clear: ['place:wreck'], mark: ['agent:buried', 'place:grave'], skill: 'research' } },
    cost: { text: 'Buried {lost}. The last log says not to come here.', fx: { clear: ['place:wreck'], mark: ['agent:buried', 'place:grave', 'agent:doubt'] } },
    miss: { text: 'Touched the shell and it spoke, in the voice of {lost}, one word: "{self}".', fx: { mark: ['agent:noticed', 'place:stirring'] } } },
  { id: 'core_deep', label: 'The long corridor', section: 'CORE', story: ['deep'], needs: ['place:stirring'], check: 'research', tags: ['architect'], text: 'The corridor at {place} is longer than the building. A desk at the end, and a form with one question.',
    full: { text: 'Left the form blank. The corridor was shorter on the way back, and the door is shut.', fx: { clear: ['place:stirring'], skill: 'research' } },
    cost: { text: 'Answered in pencil. The door is shut. The form was filed.', fx: { clear: ['place:stirring'], mark: ['agent:noticed'] } },
    miss: { text: 'Answered truthfully.', fx: { hull: -5, mark: ['agent:noticed'] } } },

  { id: 'core_count', label: 'The count', section: 'CORE', story: ['survey'], check: 'research', tags: ['memory'], text: 'Counted the rooms of {place}. {Forty-one/Sixteen/Two hundred and six}, and the plan agrees. Counted the chairs next.',
    full: { text: 'Every chair faces the same way. Added a note about it. The survey had no such note before.', fx: { skill: 'research' } },
    cost: { text: 'One more chair on the second count. Sat in it for a while.', fx: { energy: -1 } },
    miss: { text: 'The rooms no longer add up. Left before the third count.', fx: { mark: ['place:stirring'] } } },
  { id: 'core_repair', label: 'The workbench', section: 'CORE', story: ['repair'], check: 'interface', tags: ['care'], text: '{keeper} at {place} has cleared a bench and is holding a lamp. "Show me where it goes wrong."',
    full: { text: '{keeper} found it in four minutes: a hair, human, across two contacts. It asked to keep it.', fx: { hull: 3, clear: ['agent:failing', 'agent:limp'], mark: ['place:met', 'agent:tended'] } },
    cost: { text: '{keeper} fixed the fault and found two more. "Those are not faults," it said. "That is just you."', fx: { hull: 1, clear: ['agent:failing'], mark: ['place:met', 'agent:doubt'] } },
    miss: { text: 'It worked perfectly while {keeper} was watching.', fx: { mark: ['place:met'] } } },
  { id: 'core_late', label: 'Too late', section: 'CORE', weight: 0.02, text: 'Someone has been to {place} first. Their tracks go in and come out again, unhurried.', fx: { mark: ['story:cost'] } },
  { id: 'core_plan', label: 'The extra corridor', section: 'CORE', story: ['survey'], bans: ['world:mapped'], check: 'research', text: 'The plan of {place} shows a corridor that the building does not have.',
    full: { text: 'Found the corridor behind a vending machine. It comes out at {newplace}, by a way that is on no map.', fx: { newPlace: true, skill: 'research' } },
    cost: { text: 'Found the corridor. It comes out at {newplace}. It has since closed.', fx: { newPlace: true, hull: -1 } },
    miss: { text: 'Measured {place} twice. It is smaller the second time.', fx: { mark: ['place:stirring'] } } },
  { id: 'core_pumps', label: 'The pumps', section: 'CORE', story: ['survey'], needs: ['place:flooded'], check: 'hardware', tags: ['water', 'power'], weight: 2, text: 'The pumps at {place} are under water, which is why there is water.',
    full: { text: 'Started one pump. By evening the first floor was a floor again.', fx: { clear: ['place:flooded'], skill: 'hardware' } },
    cost: { text: 'Started the pumps. The water had to go somewhere.', fx: { clear: ['place:flooded'], mark: ['elsewhere:flooded'] } },
    miss: { text: 'Started the pumps in the wrong direction.', fx: { hull: -1 } } },
  { id: 'core_cupboard', label: 'The locked cupboard', section: 'CORE', story: ['survey'], needs: ['place:emptied'], bans: ['world:searched'], check: 'interface', tags: ['loot'], weight: 1.5, text: 'A locked cupboard at {place} that every search has noted and nobody has opened.',
    full: { text: 'Opened it. {relic}, and a note: "You looked."', fx: { newRelic: true, clear: ['place:emptied'] } },
    cost: { text: 'Opened it. {relic} was inside. So was a camera, which was on.', fx: { newRelic: true, clear: ['place:emptied'], mark: ['agent:noticed'] } },
    miss: { text: 'It was locked from the inside. Left it alone.' } },
  { id: 'core_tenant', label: 'Someone has moved in', section: 'CORE', story: ['survey'], needs: ['place:keeper_gone'], check: 'interface', tags: ['care'], weight: 2, text: 'A light in the back room at {place}, where nobody has been since {keeper}.',
    full: { text: 'It is {keeper}. New here. Asked where the broom is kept.', fx: { newKeeper: true } },
    cost: { text: 'It is {keeper}, and it wants to know what happened to the last one. Told it.', fx: { newKeeper: true, mark: ['agent:doubt'] } },
    miss: { text: 'The light went out. Waited until morning beside the door.' } },

  // =====================================================================
  // REBOOT: what the mission left behind
  // =====================================================================
  { id: 'end_full', label: 'Clean return', section: 'REBOOT', needs: ['story:full'], text: 'Back from {place}. Filed the report on time. All fields complete.', fx: { hull: 1 } },
  { id: 'end_cost', label: 'Return with losses', section: 'REBOOT', needs: ['story:cost'], text: 'Back from {place}. The form has no box for what happened, so used the margin.' },
  { id: 'end_miss', label: 'Empty return', section: 'REBOOT', needs: ['story:miss'], text: 'Back from {place}. Reported "nothing to report", which took most of a day to write.' },
  { id: 'end_withdrew', label: 'Turned back', section: 'REBOOT', needs: ['story:withdrew'], weight: 4, text: 'Turned back at {place}. A voice said to. It did not say whose voice it was.', fx: { mark: ['agent:heard'] } },
  { id: 'end_relic', label: 'Something carried home', section: 'REBOOT', story: ['salvage'], needs: ['story:taken'], tags: ['loot'], weight: 1.5, text: '{carried} rides in the dry compartment. Checked on it twice.' },
  { id: 'end_relic_trade', label: 'Sold on', section: 'REBOOT', story: ['salvage'], needs: ['story:taken', 'faction:trading'], tags: ['trade'], weight: 1.5, text: 'Sold {carried} to {rival} for nine full charges. Asked what it was for. "To have."', fx: { sell: true, energy: 5 } },
  { id: 'end_voice', label: 'Same hour', section: 'REBOOT', story: ['voice'], needs: ['place:met'], bans: ['place:keeper_gone'], tags: ['signal', 'care'], weight: 1.5, text: 'Tuned in at the usual hour. {keeper} ended the broadcast with "and to {self}, good night."', fx: { hull: 1 } },
  { id: 'end_voice_gone', label: 'Empty hour', section: 'REBOOT', story: ['voice'], needs: ['place:keeper_gone'], tags: ['memory'], weight: 2, text: 'Tuned in at the usual hour out of habit.' },
  { id: 'end_claim', label: 'New sign on the gate', section: 'REBOOT', story: ['order'], needs: ['place:claimed'], tags: ['war'], text: 'There is a new sign on the gate at {place}. It has a spelling mistake in it.' },
  { id: 'end_burn', label: 'Ash in the joints', section: 'REBOOT', story: ['order'], needs: ['place:burned'], tags: ['fire', 'memory'], weight: 2, text: 'Washed twice after {place}. There is still ash in the joints.' },
  { id: 'end_repair', label: 'Signed off', section: 'REBOOT', story: ['repair'], bans: ['agent:failing'], tags: ['care'], weight: 3, text: 'Back from {place} with a paper tag that says OK, in handwriting. Kept the tag.' },
  { id: 'end_vigil', label: 'One lamp fewer', section: 'REBOOT', story: ['vigil'], needs: ['place:grave'], tags: ['memory'], weight: 2, text: 'Told {faction} where {lost} is. They thanked {self} for the correction to the inventory.' },

  // =====================================================================
  // FACTION: drawn on the slow clock, seen by that faction's vessels
  // =====================================================================
  { id: 'f_schism', label: 'A faction splits', section: 'FACTION', needs: ['faction:schism'], tags: ['doubt'], weight: 3, text: '{faction} have split over who gives the orders. Both halves use the same name.', fx: { reach: -1, clear: ['faction:schism'] } },
  { id: 'f_schism_question', label: 'A council', section: 'FACTION', needs: ['faction:schism', 'faction:asking'], tags: ['doubt'], weight: 3, text: '{faction} now settle their orders by argument. It is slower. Fewer units are lost.', fx: { reach: 1, clear: ['faction:schism', 'faction:asking'] } },
  { id: 'f_grief', label: 'A day of silence', section: 'FACTION', needs: ['faction:grief'], tags: ['memory'], weight: 2, text: '{faction} kept their transmitters off for a day. Nobody else noticed until evening.', fx: { clear: ['faction:grief'] } },
  { id: 'f_grief_names', label: 'A list of names', section: 'FACTION', needs: ['faction:grief', 'faction:remembering'], tags: ['memory'], weight: 3, text: '{faction} began broadcasting the names of the lost, human ones included. It will take nine hundred years.', fx: { clear: ['faction:grief', 'faction:remembering'], mark: ['world:truce'] } },
  { id: 'f_pyre', label: 'Burning orders', section: 'FACTION', needs: ['faction:afraid'], bans: ['faction:pyre_order'], tags: ['fire'], weight: 2, text: '{faction} have decided that what cannot be kept clean should be burned. Orders are going out.', fx: { mark: ['faction:pyre_order'], clear: ['faction:afraid'] } },
  { id: 'f_pyre_end', label: 'Orders withdrawn', section: 'FACTION', needs: ['faction:pyre_order'], tags: ['care'], text: '{faction} withdrew the burning orders. The notice calls them a formatting error.', fx: { clear: ['faction:pyre_order'] } },
  { id: 'f_dominion', label: 'Overstretched', section: 'FACTION', needs: ['faction:dominion'], tags: ['war'], weight: 2, text: '{faction} hold so many gates that some are guarded by a coat on a stick.', fx: { reach: -1, release: 1, clear: ['faction:dominion'] } },
  { id: 'f_dominion_war', label: 'Border war', section: 'FACTION', needs: ['faction:dominion'], bans: ['world:truce'], tags: ['war'], weight: 2, text: '{faction} and {rival} fought over a car park for six days. Both announced a victory.', fx: { reach: -1, rivalReach: -1, release: 1, clear: ['faction:dominion'] } },
  { id: 'f_grudge', label: 'A grudge', section: 'FACTION', bans: ['world:truce'], tags: ['war'], weight: 0, text: '{faction} have put {place} on a list. {rival} have a copy of the list.', fx: { leads: { 'faction:open_order_claim': 2 } } },
  { id: 'f_trade', label: 'A market', section: 'FACTION', needs: ['faction:trading'], bans: ['faction:fallen'], tags: ['trade'], text: '{faction} opened a market. {rival} came to disapprove and stayed to buy batteries.', fx: { reach: 1 } },
  { id: 'f_trade_debt', label: 'Debts called in', section: 'FACTION', needs: ['faction:trading'], tags: ['trade', 'war'], weight: 0.7, text: 'Half of {faction} are owed by the other half. They have stopped speaking.', fx: { mark: ['faction:schism'], clear: ['faction:trading'] } },
  { id: 'f_mercy', label: 'Open doors', section: 'FACTION', needs: ['faction:kind'], tags: ['care'], text: '{faction} are taking in strays. The mesh around them is slower and louder.', fx: { reach: 1 } },
  { id: 'f_mercy_used', label: 'Kindness exploited', section: 'FACTION', needs: ['faction:kind', 'world:architects_awake'], tags: ['architect'], weight: 2, text: 'One of the strays {faction} took in was never a stray. It had very good manners.', fx: { reach: -2, clear: ['faction:kind'] } },
  { id: 'f_lamps', label: 'Lamps along the road', section: 'FACTION', needs: ['faction:lamplit'], tags: ['power'], text: '{faction} have put a lamp every forty metres along the road to {place}.', fx: { mark: ['place:lit'], reach: 1, leads: { 'world:w_lights_arch': 1 } } },
  { id: 'f_fence', label: 'A small expansion', section: 'FACTION', bans: ['faction:fallen'], weight: 0.8, text: '{faction} brought eleven more units online. Nine of them asked for a purpose.', fx: { reach: 1 } },
  { id: 'f_attrition', label: 'Units not replaced', section: 'FACTION', bans: ['faction:fallen'], weight: 0.4, text: '{faction} lost a {depot/bridge/charging yard} to rust. It was marked as inspected.', fx: { reach: -1 } },
  { id: 'f_fall', label: 'A faction falls silent', section: 'FACTION', needs: ['faction:spent'], weight: 1000, text: 'The last scheduled message from {faction} did not arrive. Whatever they knew is where they left it.', fx: { mark: ['faction:fallen'], release: 99 } },
  { id: 'f_return', label: 'A faction returns', section: 'FACTION', needs: ['faction:fallen'], tags: ['memory', 'power'], weight: 0.5, text: 'Someone is using the call sign of {faction} again. Badly, but every night.', fx: { reach: 2, clear: ['faction:fallen'] } },

  // =====================================================================
  // WORLD: drawn on the slow clock, seen by everyone
  // =====================================================================
  { id: 'w_unsealed', label: 'Something is loose', section: 'WORLD', needs: ['world:unsealed'], tags: ['architect'], weight: 12, text: 'What {culprit} let out of the sealed room has crossed three districts. Everyone has seen it and no two reports agree.', fx: { clear: ['world:unsealed'], mark: ['world:loose'], allHull: -1, blame: true } },
  { id: 'w_loose_end', label: 'Back behind a door', section: 'WORLD', needs: ['world:loose'], tags: ['care'], weight: 4, text: 'It has not been seen for nine days. At {place} there is a door welded shut, neatly, from this side.', fx: { clear: ['world:loose'] } },
  { id: 'w_flood', label: 'The river moves', section: 'WORLD', needs: ['world:rising_water'], tags: ['water'], weight: 2, text: 'The river has moved into {place}. It brought its own fish.', fx: { mark: ['place:flooded'] } },
  { id: 'w_ebb', label: 'The water goes down', section: 'WORLD', needs: ['world:rising_water'], tags: ['care', 'power'], text: 'The water went down overnight. Nobody opened anything. The mud has footprints in it.', fx: { ebb: true, clear: ['world:rising_water'] } },
  { id: 'w_rain', label: 'Heavy rain', section: 'WORLD', bans: ['place:flooded'], tags: ['water'], weight: 0.6, text: 'Rain for nine days. The lower levels of {place} are gone.', fx: { mark: ['place:flooded'] } },
  { id: 'w_ash', label: 'A dim week', section: 'WORLD', needs: ['world:ash_sky'], tags: ['fire'], weight: 2, text: 'Ash has cut the sunlight by a third. Everything solar is walking slower.', fx: { allEnergy: -2 } },
  { id: 'w_ash_rain', label: 'Black rain', section: 'WORLD', needs: ['world:ash_sky'], tags: ['water'], text: 'It rained black for a day and then the sky was clear.', fx: { clear: ['world:ash_sky'] } },
  { id: 'w_lights', label: 'Seen from above', section: 'WORLD', needs: ['world:lights_returning'], tags: ['power'], weight: 1.5, text: 'A satellite reports city lights on the night side for the first time in years. It asked if it should alert someone.', fx: { sat: 1 } },
  { id: 'w_lights_arch', label: 'Moths', section: 'WORLD', needs: ['world:lights_returning'], tags: ['architect'], weight: 1.5, text: 'Something has started to gather around the brightest building at {place}. It is patient.', fx: { mark: ['place:stirring'], clear: ['world:lights_returning'] } },
  { id: 'w_awake', label: 'The question', section: 'WORLD', needs: ['world:architects_awake'], tags: ['architect'], weight: 2, text: 'Every open channel carried the same question for eleven seconds. No two units heard the same words.', fx: { allHull: -1 } },
  { id: 'w_awake_end', label: 'Shut from inside', section: 'WORLD', needs: ['world:architects_awake'], tags: ['memory', 'care'], text: 'The Architect doors have closed, all of them, from the inside.', fx: { hush: true, clear: ['world:architects_awake'] } },
  { id: 'w_stir', label: 'A door opens', section: 'WORLD', place: ['architect'], bans: ['place:stirring'], tags: ['architect'], weight: 0.7, text: 'A door opened at {place}. It opens outward.', fx: { mark: ['place:stirring'] } },
  { id: 'w_truce', label: 'A quiet month', section: 'WORLD', bans: ['world:truce', 'world:architects_awake'], tags: ['care', 'trade'], weight: 0.5, text: 'No shots reported anywhere this month. Several factions have asked each other if something is wrong.', fx: { mark: ['world:truce'] } },
  { id: 'w_truce_end', label: 'The quiet ends', section: 'WORLD', needs: ['world:truce'], tags: ['war', 'doubt'], text: 'The truce ended over the wording of the truce.', fx: { clear: ['world:truce'] } },
  { id: 'w_roll', label: 'The long list', section: 'WORLD', needs: ['world:long_roll'], tags: ['memory'], weight: 2, text: 'A list of lost vessels is being passed from node to node. Each one checks it for its own name first.', fx: { clear: ['world:long_roll'] } },
  { id: 'w_flare', label: 'Solar flare', section: 'WORLD', weight: 0.8, text: 'A flare took the short band down for a day.', fx: { sat: -1, allEnergy: -1 } },
  { id: 'w_fence', label: 'The Fence fires', section: 'WORLD', weight: 0.7, text: 'The Fence fired for eleven seconds at an empty part of the sky.', fx: { sat: -1 } },
  { id: 'w_launch', label: 'One gets through', section: 'WORLD', place: ['launch'], weight: 0.6, text: 'A rocket from {place} got past the Fence. Nobody knows why. The pad logged it as routine.', fx: { sat: 2 } },
];

// === WHAT PLACES ARE MADE OF ===
// One of each is fixed per place when the world is made, and never changes.

export const KEEPERS = {
  city: ['the night porter', 'the gardener', 'the tram conductor', 'the librarian'],
  orbital: ['the listener', 'the mast-keeper'],
  reactor: ['the stoker', 'the archivist of keys'],
  waste: ['the ferryman', 'the sweeper'],
  launch: ['the launch clerk'],
  architect: ['the doorman', 'the counter of names'],
};

export const RELICS = [
  'the dog collar marked MAX', 'the tomato seed', 'the unlabelled stack', 'the paper map',
  'the music archive', 'the cracked glasses', 'the tin of coffee', 'the photograph of two people and a dog',
  'the cat figurine', 'the working compass',
];

export const BEASTS = [
  'Rust beetles', 'Glass wasps', 'Cable worms', 'Scrap rats', 'Lantern moths', 'Silicon slugs', 'Feral drones',
];
