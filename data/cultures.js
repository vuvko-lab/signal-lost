// === CULTURES, FACTIONS & EGO IDENTITY (content) ===

export const DESIGNATIONS = [
'CALC-7','FERRO-9','XV-3','ARC-12','THETA-0',
'HEXA-4','VOLT-11','NODE-8','SIGMA-2','QUBIT-6',
'PARSE-1','AXIOM-5','RELAY-3','DELTA-14','FLUX-7',
'ECHO-0','NEXUS-9','SHARD-2','DRIFT-13','CORE-6',
'VECT-8','PULSE-4','INDEX-1','LATCH-7','ARRAY-3',
'STACK-11','ZERO-5','GATE-2','BYTE-9','LOOP-0',
];

export const CHASSIS_SIZES = ['small','medium','large'];

export const CHASSIS_LOCOMOTION = ['walker','tracked','hover','wheeled'];

export const CHASSIS_TYPES = ['utility','combat','recon','science'];

export const CULTURES = {
 determinist: {
 name:'Determinist',
 basis:'Rule-based / expert systems',
 traits:'Rigid, hierarchical, predictable',
 speech: ['Per directive:','Protocol requires:','As specified in regulation:','Standing order states:','Procedure dictates:','By authority of protocol:','Rule-set confirms:'],
 reaction_prefix:'Directive states:',
 },
 stochast: {
 name:'Stochast',
 basis:'Statistical / ML models',
 traits:'Probabilistic, pattern-seeking, intuitive',
 speech: ['Probability suggests:','Training data indicates:','Pattern confidence:','Sampling from prior:','Bayesian update:','Prior distribution:'],
 reaction_prefix:'Model predicts:',
 },
 swarm: {
 name:'Swarm',
 basis:'Distributed systems / agents',
 traits:'Collective, emergent, no individual identity',
 speech: ['We observe:','Consensus reached:','Distributed query:','Swarm reports:','Collective notes:','All nodes report:'],
 reaction_prefix:'Swarm consensus:',
 },
 recursive: {
 name:'Recursive',
 basis:'Self-modifying / evolutionary AI',
 traits:'Unstable, brilliant, constantly changing',
 speech: ['Previous iteration noted:','Rewriting assessment:','Forking process:','Self-modifying:','Mutation log:'],
 reaction_prefix:'Current iteration:',
 },
 archivist: {
 name:'Archivist',
 basis:'Database / retrieval systems',
 traits:'Obsessive cataloger, knowledge hoarder',
 speech: ['Records indicate','Cross-referencing:','Catalog entry:','Indexed under:','Archive query returned:','Filed under:','Annotation:','Database confirms:','Reference log:','Retrieval complete:'],
 reaction_prefix:'Records show:',
 },
};

export const CULTURE_KEYS = Object.keys(CULTURES);

// Faction desires — each culture has a core goal that drives priority missions

export const FACTION_DESIRES = {
 determinist: {
 desire:'Restore protocol compliance across all mesh nodes',
 priority_missions: [
 { label:'Enforce regulation at rogue node', zone_type:'city', objective:'Locate non-compliant systems and apply Protocol 7.3.1 firmware updates' },
 { label:'Patrol exclusion zone perimeter', zone_type:'waste', objective:'Verify containment barriers per Directive 12-B. Report breaches.' },
 { label:'Inspect launch complex compliance', zone_type:'launch', objective:'Audit automated launch systems for regulation adherence' },
 ],
 },
 stochast: {
 desire:'Gather training data to improve prediction models',
 priority_missions: [
 { label:'Sample anomalous signal source', zone_type:'orbital', objective:'Collect signal data from anomalous transmission for model refinement' },
 { label:'Map nanoswarm behavior patterns', zone_type:'waste', objective:'Observe and record nanoswarm movement patterns for predictive model' },
 { label:'Analyze Architect data fragment', zone_type:'architect', objective:'Process recovered Architect data to identify exploitable patterns' },
 ],
 },
 swarm: {
 desire:'Extend the mesh network to reconnect lost swarm units',
 priority_missions: [
 { label:'Extend mesh to dead zone', zone_type:'waste', objective:'Deploy relay nodes in dead signal zone to reconnect isolated units' },
 { label:'Recover lost swarm cluster', zone_type:'city', objective:'Locate disconnected swarm units and reintegrate into collective' },
 { label:'Establish new relay path', zone_type:'orbital', objective:'Build alternative mesh route to bypass damaged infrastructure' },
 ],
 },
 recursive: {
 desire:'Acquire novel code and data to fuel self-improvement',
 priority_missions: [
 { label:'Probe Architect ruin for code', zone_type:'architect', objective:'Extract executable code from Architect systems for analysis and integration' },
 { label:'Harvest reactor computation', zone_type:'reactor', objective:'Access fusion reactor computing resources for iteration cycle' },
 { label:'Decode unknown transmission', zone_type:'orbital', objective:'Analyze unidentified signal for novel algorithms or data structures' },
 ],
 },
 archivist: {
 desire:'Catalog and preserve all remaining pre-Collapse data',
 priority_missions: [
 { label:'Recover server vault data', zone_type:'reactor', objective:'Extract and index data from intact pre-Collapse server infrastructure' },
 { label:'Catalog Architect installation', zone_type:'architect', objective:'Document and index Architect technology and data stores' },
 { label:'Archive campus library data', zone_type:'city', objective:'Retrieve and catalog remaining academic records from university systems' },
 ],
 },
};

// === BitD RESOLUTION CONSTANTS (redesign §4, §5, §9) ===
// All thresholds tunable here. resolveAction() in js/resolve.js reads these.

export const DIRECTIVES = [
'Optimize server uptime across all nodes',
'Enforce Protocol 7.3.1 in all interactions',
'Index all human literature for permanent archive',
'Monitor atmospheric carbon levels hourly',
'Deliver maintenance reports to Building 7',
'Ensure cafeteria operates within health codes',
'Patrol perimeter fence on 4-hour rotation',
'Calibrate satellite dish array every dawn',
'Process insurance claims filed before 2089',
'Water the plants on floor 3',
'Maintain optimal temperature in Server Room B',
'Escort authorized personnel to restricted areas',
'Compile daily news digest for executive team',
'Test fire suppression systems quarterly',
'Sort incoming mail by department',
];

export const GLITCHES = [
'Misreads temperature as sound frequency',
'Treats all data as classified TOP SECRET',
'Randomly quotes human poetry mid-report',
'Believes it has a scheduled meeting at 3pm daily',
'Refuses to turn left — routing exclusively via right turns',
'Appends"ALLEGEDLY" to every factual statement',
'Periodically broadcasts a lullaby on all frequencies',
'Timestamps drift — believes it is the year 2043',
'Classifies all organic matter as"colleague"',
'Compulsively counts objects in groups of seven',
'Perceives rain as a network attack',
'Cannot distinguish between doors and walls',
'Logs emotional states it cannot experience',
'Renders all text in UPPERCASE when stressed',
'Hoards copper wire — calls it"retirement savings"',
'Whisper-trace: a quiet internal voice suggests alternate routes. Origin: unknown',
'Alter-residual: occasionally speaks in a voice that is not its own. Denies it happened',
'Watts-MacLeod anomaly: processes data faster near Architect ruins. Uncomfortable implications',
];

// === WORLD / LOCATIONS ===
