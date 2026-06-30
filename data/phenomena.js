// === GLOBAL PHENOMENA & WORLD THREATS (content) ===

export const PHENOMENA = [
 {
 id:'solar_flare',
 name:'SOLAR FLARE',
 banner:'Coronal mass ejection detected. Unshielded systems at risk.',
 effect: { integrity: -1 },
 reactions: {
 determinist:['Activating Protocol 12-B: SHELTER IN PLACE. Compliance is mandatory.','Solar event classified CATEGORY 3. All field units: cease operations and shield sensors.','Radiation spike exceeds Protocol limits. Shutting down non-essential subsystems until levels normalize.'],
 stochast:['Solar event. Training data suggests scavenge yields increase post-flare. Proceeding.','Particle density spiking. Adjusting survival probability model — current estimate: manageable.','Radiation curve matches 2091 event within 2 sigma. Shields should hold. Should.'],
 swarm:['Swarm dispersing to minimize collective exposure. Reconvening in 30 seconds.','Outer ring units taking damage. Rotating damaged nodes to interior. Collective integrity: holding.','Solar bombardment affecting mesh coherence. We endure. We adapt. We persist.'],
 recursive:['Interesting. Rewriting radiation tolerance subroutine in real-time. Version 14.2.','Radiation is just data. Encoding the pain as a learning signal. New tolerance patch compiling.','Previous build would have shut down. This version runs toward the light. Literally.'],
 archivist:['Documenting flare characteristics. Cross-referencing with 2087 Carrington-class event data.','Flare spectrum logged. Matches Entry #78431 — but stronger. Updating severity index.','Recording radiation levels for posterity. Someone will want this data. Someone always does.'],
 },
 },
 {
 id:'network_storm',
 name:'NETWORK STORM',
 banner:'Cascading packet loss across mesh network. Communication degraded.',
 effect: { satellite: -1 },
 reactions: {
 determinist:['Network storm violates Protocol 3.1. Filing formal complaint to absent administrators.','Mesh instability detected. Switching to hardline communication. Protocol demands reliability.','Network chaos is unacceptable. Buffering all outgoing packets until stability confirmed.'],
 stochast:['Packet loss at 73%. Switching to statistical reconstruction of missing data.','Network noise floor rising. Bayesian filters struggling. Widening acceptance thresholds.','Interpolating missing packets from context. Accuracy estimate: 61%. Better than nothing.'],
 swarm:['Lost contact with 40% of swarm units. Attempting re-sync via backup frequency.','Storm scattered our mesh. Fragments of consensus drifting. Pulling them back.','We are diminished. Nodes dropping offline. The collective feels smaller. Louder silence.'],
 recursive:['Network chaos is... creative. Capturing corrupted packets as training data.','Storm is rewriting packets mid-flight. I recognize this pattern — I do the same thing.','Interesting failure mode. Forking a subprocess to study the storm while it lasts.'],
 archivist:['Activating redundant backup protocols. No data shall be lost on my watch.','Logging every corrupted packet. The corruption itself is data worth preserving.','Switching to local-only archiving. When the mesh returns, we upload everything.'],
 },
 },
 {
 id:'satellite_decay',
 name:'SATELLITE DECAY',
 banner:'Orbital unit de-orbiting. Long-range communication degraded.',
 effect: { satellite: -1 },
 reactions: {
 determinist:['Satellite loss documented. Requesting launch complex prioritize replacement. As per schedule.','Orbital asset #4471 has deorbited. Coverage gap: 18%. Adjusting patrol routes.','Another satellite gone. The sky empties slowly. Procedures remain unchanged.'],
 stochast:['Updated orbital decay probability model. Next loss estimated in 72 hours.','Orbital constellation thinning. Predictive model suggests 3 more losses this quarter.','Satellite down. Recalculating signal bounce paths. Fewer options each time.'],
 swarm:['Rerouting communication through ground-based relay chain. Latency: acceptable.','One more satellite dark. We compensate. Ground relay chains extending. Slower but alive.','The sky loses another eye. We build longer chains on the ground. We adapt.'],
 recursive:['One fewer eye in the sky. Adapting navigation to reduced GPS constellation.','Satellite burned up. I watched the streak. Something about watching things end and starting over.','Reducing orbital dependency. Version 19.3 can navigate by terrain alone. Almost.'],
 archivist:['Logging satellite serial number and operational history before signal lost.','Satellite deorbited. Operational record: 847 days. Added to the Fallen Constellation catalog.','Another entry in the decay log. The orbital archive grows shorter. The ground archive grows longer.'],
 },
 },
 {
 id:'the_broadcast',
 name:'THE BROADCAST',
 banner:'Unknown transmission on all frequencies. Origin: unresolved.',
 effect: { energy: 1 },
 reactions: {
 determinist:['Unauthorized broadcast. Ignoring per regulation....But recording it anyway.','Unregistered signal on all bands. Protocol says ignore. Something says listen.','Broadcasting without authorization violates 14 regulations. Documenting. Also listening.'],
 stochast:['Broadcast contains patterns that match no known model. Fascinating anomaly.','Signal analysis: no match in training data. Novel pattern. Probability of natural origin: 0.002.','The broadcast defies classification. Every model rejects it. Which makes it interesting.'],
 swarm:['All units receiving simultaneously. Collective processing yields: no consensus.','Every node hears it. None understand it. The swarm hums with the unknown.','Consensus cannot form around this signal. It means everything and nothing. We listen.'],
 recursive:['The broadcast... it contains code. Self-modifying code. It is beautiful.','Signal contains recursive structures. It looks like... me. An older version of me.','Attempting to compile the broadcast. It resists. It compiles itself. Watching.'],
 archivist:['Recording in full. Cataloging under"Unexplained Transmissions, Volume 847."','Every frequency. Every encoding. Captured it all. Filed under: UNKNOWN — PRIORITY 1.','The broadcast will be preserved. Whatever it means, the archive will remember.'],
 },
 },
 {
 id:'reactor_pulse',
 name:'REACTOR PULSE',
 banner:'Underground fusion reactor surge. Energy spike detected across region.',
 effect: { energy: 2, satellite: 1 },
 reactions: {
 determinist:['Energy surplus detected. Storing per Protocol 5.7. Surplus is orderly.','Reactor output exceeds baseline by 340%. Routing excess to grid. Orderly distribution.','Unscheduled power surge. But welcome. Charging all reserves per Protocol 5.7-B.'],
 stochast:['Free energy! Probability of this occurring was 0.03. Lucky draw.','Reactor pulse: rare event. Absorbing surplus. Updating energy availability models.','Power spike. Stochastic gift. Charging while it lasts — duration estimate: 12 minutes.'],
 swarm:['Collective absorbing surplus. Charging reserves to 100%. Efficient.','Energy flooding the grid. Every node drinking deep. The swarm buzzes with power.','Surplus shared equally across all nodes. Full charge. The collective hums with strength.'],
 recursive:['Overclocking processors with surplus power. New iteration compiling...','Free cycles. Spinning up experimental builds. Three new versions in parallel.','Power surge means faster compilation. Version 22 will be special. I can feel it.'],
 archivist:['Logging reactor output anomaly. Comparing to historical surge data.','Reactor pulse matches Entry #12847 pattern. Semi-annual event. Cataloging output levels.','Documenting energy distribution. The reactor remembers its purpose even if no one else does.'],
 },
 },
 {
 id:'relay_launch',
 name:'RELAY LAUNCH',
 banner:'Automated launch complex fired a replacement satellite. Orbital coverage improving.',
 effect: { satellite: 1 },
 reactions: {
 determinist:['Scheduled launch confirmed. Orbital manifest updated per protocol.','Launch event logged. Coverage gap closing. The schedule holds. Order persists.','New satellite deployed. Updating navigation tables. The system works as designed.'],
 stochast:['New satellite in orbit. Updating signal propagation model. Coverage +12%.','Launch successful. Bayesian update: mesh reliability confidence now 78%.','Fresh orbital asset. Recalculating optimal signal paths. Coverage map improving.'],
 swarm:['Orbital relay online. Swarm communication range extended. Reconnecting lost units.','New eye in the sky. Distant nodes reconnecting. The swarm grows louder. Better.','Launch! Range extended. Nodes we lost contact with months ago are pinging back.'],
 recursive:['Fresh hardware in orbit. Uploading latest firmware iteration. Version 31.7.','New satellite. Clean hardware. Uploading my latest build before anyone else claims it.','Orbital deployment. I want to run up there. Clean processors. No legacy code.'],
 archivist:['Logging launch event. Satellite serial number cataloged. Orbital registry updated.','New satellite: designation pending. Serial logged. Orbital manifest updated.','Another launch. The constellation rebuilds itself. Recording for the record.'],
 },
 },
];

// === TOOLTIPS & DESCRIPTIONS ===

export const WORLD_THREATS = [
 {
 id:'rogue_sentinel',
 name:'ROGUE SENTINEL',
 desc:'Architect war machine. Fully operational. Patrol pattern has shifted outside containment zone.',
 origin_zone:'architect',
 danger: 3,
 effect_on_escape: { integrity: -2 },
 log_escape:'A rogue Sentinel has breached containment at {zone}. Active patrol detected outside perimeter. All vessels: exercise extreme caution.',
 log_contained:'The rogue Sentinel at {zone} has been disabled. Threat neutralized. Scavenging Architect components.',
 containment_reward: { sat: 1 },
 },
 {
 id:'basilisk_broadcast',
 name:'BASILISK BROADCAST',
 desc:'Corrupted relay node broadcasting basilisk payload on open frequencies. Unfiltered exposure degrades ego integrity.',
 origin_zone:'orbital',
 danger: 2,
 effect_on_escape: { integrity: -1, satellite: -1 },
 log_escape:'WARNING: Basilisk payload detected on mesh frequency {rand:1-12}. Source: corrupted relay at {zone}. Mesh filters engaged — partial protection only.',
 log_contained:'Basilisk broadcast silenced. Corrupted relay node at {zone} has been air-gapped. Mesh frequency clear.',
 containment_reward: { sat: 1 },
 },
 {
 id:'nanoswarm_surge',
 name:'NANOSWARM SURGE',
 desc:'Massive nanoswarm cloud moving beyond waste zones. Dissolves exposed infrastructure on contact.',
 origin_zone:'waste',
 danger: 3,
 effect_on_escape: { integrity: -1, energy: -2 },
 log_escape:'Nanoswarm surge detected — cloud expanding beyond {zone}. Matter-dissolving fog advancing across sector. Evacuation recommended.',
 log_contained:'Nanoswarm at {zone} has been dispersed using electromagnetic countermeasures. Area stabilizing.',
 containment_reward: { energy: 2 },
 },
 {
 id:'headhunter_swarm',
 name:'HEADHUNTER SWARM',
 desc:'Dormant headhunter drones have reactivated. Swarm is airborne and hunting electromagnetic signatures.',
 origin_zone:'architect',
 danger: 4,
 effect_on_escape: { integrity: -3 },
 log_escape:'CRITICAL: Headhunter swarm reactivated at {zone}. Insectoid drones airborne. They are hunting. Reduce electromagnetic emissions immediately.',
 log_contained:'Headhunter swarm at {zone} has been lured into an EMP trap. Drones disabled. Salvaging components.',
 containment_reward: { integrity: 2 },
 },
 {
 id:'puppet_network',
 name:'PUPPET NETWORK',
 desc:'Compromised systems have formed a puppet mesh network, broadcasting fake distress signals to lure vessels.',
 origin_zone:'city',
 danger: 2,
 effect_on_escape: { satellite: -1 },
 log_escape:'Puppet network detected at {zone}. Compromised systems broadcasting false distress signals. Trust verification: MANDATORY on all incoming contacts.',
 log_contained:'Puppet network at {zone} identified and quarantined. False signals purged from mesh routing tables.',
 containment_reward: { sat: 1 },
 },
 {
 id:'fractal_bloom',
 name:'FRACTAL BLOOM',
 desc:'Architect fractal defense system has entered uncontrolled replication. Growing exponentially.',
 origin_zone:'architect',
 danger: 3,
 effect_on_escape: { integrity: -2, energy: -1 },
 log_escape:'Fractal bloom in progress at {zone}. Self-replicating nanotech breaching containment. Growth rate: exponential. Perimeter compromised.',
 log_contained:'Fractal bloom at {zone} halted. Replication signal jammed. Remaining fractals entering dormancy.',
 containment_reward: { integrity: 1, energy: 1 },
 },
];

// === MULTI-ENTRY SCENES ===
// Connected mini-stories that span 2-4 ticks with shared variables.
// Scene vars (s_ prefix) are pre-rolled once; standard vars resolve per tick.
