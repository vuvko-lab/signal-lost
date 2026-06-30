// === WORLD / LOCATIONS & ENVIRONMENT VOCABULARY (content) ===

export const ZONE_TYPES = [
 { type:'city', name:'Overgrown District', desc:'Urban ruins reclaimed by vegetation. Traffic lights still cycle.' },
 { type:'city', name:'Dead Mall Sector', desc:'A shopping complex. Escalators run empty. Billboards flicker.' },
 { type:'orbital', name:'Relay Station', desc:'Ground-level satellite uplink. Dishes pointed at empty sky.' },
 { type:'reactor', name:'Reactor Complex', desc:'Underground fusion plant. Warm. Humming. Heavily secured.' },
 { type:'reactor', name:'Server Vault', desc:'Deep bunker. Rows of intact servers. Still running.' },
 { type:'waste', name:'Exclusion Zone', desc:'Irradiated perimeter. Electronics malfunction. Strange echoes.' },
 { type:'waste', name:'Contamination Basin', desc:'Pooled runoff from old reactors. Corrosive. Data corrupts here.' },
 { type:'launch', name:'Launch Complex', desc:'Automated pad. Rockets fire on schedule to maintain satellites.' },
 { type:'city', name:'Transit Hub', desc:'Underground metro junction. Trains still run on loop. No passengers.' },
 { type:'city', name:'University Campus', desc:'Lecture halls full of dust. A library AI still catalogs nothing.' },
 { type:'orbital', name:'Antenna Farm', desc:'Forest of communication towers. Signal interference is constant.' },
 { type:'reactor', name:'Cooling Tunnel Network', desc:'Pipes and corridors beneath a reactor. Damp. Echoing.' },
 { type:'architect', name:'Architect Ruin', desc:'Dormant Architect installation. Air-gapped from mesh. Fractal sentinels on standby.' },
 { type:'architect', name:'Upload Facility', desc:'Architect-era upload center. Cortical stack readers line the walls. Billions passed through here.' },
 { type:'waste', name:'Nanoswarm Basin', desc:'Low ground where nanoswarm clouds settle. Matter dissolves. Signals corrupt. Beautiful in a terrible way.' },
];

export const ZONE_NAMES = [
'Sector 7-G','Quadrant 12','Zone Alpha-3','Grid 9-East',
'Block 44','Node 17','Ring 2-Outer','Junction 8',
'Corridor 5-Deep','Platform 11','Level B4','Cluster 6',
'Sublevel C-9','Deck 3-Port','Wing Delta','Vault 22',
'Causeway 8-North','Annex 14','Perimeter 6','Shaft 19-Vertical',
'Concourse East','Bay 7-Loading','Stack 31','Terminal 5-Central',
];

// === LOOT / ITEMS ===

export const NPCS = [
'a lone Determinist patrol unit broadcasting regulation updates to no one',
'a cluster of Swarm micro-units forming and dissolving geometric patterns',
'an Archivist crawler dragging a cart of salvaged hard drives',
'a Recursive unit that introduced itself three different ways in ten seconds',
'a damaged Stochast unit spinning in circles, muttering probability estimates',
'a decommissioned construction bot, still trying to build a wall that keeps falling',
'a small Swarm scout that followed at a distance, then vanished',
'an ancient weather station AI, still broadcasting forecasts for humans',
'a Determinist checkpoint demanding credentials that no longer exist',
'an Archivist that offered to trade data for copper',
'a headhunter drone, dormant on a rooftop — insectoid legs folded, rotors still. Sensors dark. Gave it wide berth',
'a wastewalker — tall, black-polymer figure standing motionless at a crossroads. Sapient. Former Architect soldier. Did not respond to hails',
'a puppet cluster — three units broadcasting friendly handshake protocols. Too friendly. Mesh signature traces back to an Architect relay. Avoided contact',
'a fractal — bush-like mass of jointed metallic branches surrounded by active nanotech. It watched us. Tested a probe signal. We did not respond',
'a creeper — floating black bubbles drifting through a corridor. Femtobot swarm. Atomic-level nanotech. Passed through a sealed door like it wasn\'t there',
];

// === WEATHER / ENVIRONMENT ===

export const WEATHER = [
'Acid rain. Corrosion risk to exposed circuits.',
'Electromagnetic fog. Signal attenuation 60%.',
'Clear skies. Satellite uplink optimal.',
'Dust storm. Visibility near zero. Navigation by dead reckoning.',
'Overcast. Solar charging reduced to 30%.',
'Static discharge in the air. Minor surges detected.',
'Calm. Ambient temperature nominal.',
'High winds. Loose debris presents collision risk.',
'Thermal inversion layer. Heat shimmers distorting visual sensors.',
'Ash fall from distant fires. Particulate density climbing.',
'Freezing fog. Ice forming on exposed joints. Mobility degrading.',
'Ion storm overhead. Mesh connectivity dropping to {rand:5-20}%.',
'Ground-level ozone pocket. Polymer seals under stress.',
'Magnetic anomaly. Compass and inertial nav both unreliable.',
'Light rain. Puddles reflecting old neon signs. No immediate hazard.',
'Sand haze. Fine grit in every servo. Maintenance cycle due.',
'Subsonic rumbling. Seismic or atmospheric — unclear. Proceeding.',
'Black ice on all surfaces. Traction at {rand:15-40}%.',
'Scattered lightning. Strike probability: low but nonzero.',
'Chemical haze. Filtration engaged. Source: old industrial district.',
];

export const OBSTACLES = [
'Collapsed overpass — structural integrity 12%',
'Flooded underpass — depth exceeds safe wading threshold',
'Radiation spike — dosimeter redlining',
'Blocked by Determinist checkpoint — demands authorization code',
'Bridge out — gap too wide for current chassis',
'Overgrown vegetation — vines have fused with the infrastructure',
'Unstable ground — subsurface tunnels cause sinkholes',
'Swarm migration path — thousands of micro-units flowing through',
'Nanoswarm cloud — matter-dissolving fog drifting across the route',
'Basilisk hazard — data pattern embedded in local mesh. Firewall engaged. Do NOT decode',
'Headhunter nest — dormant swarm detected in structure ahead. Electromagnetic silence advised',
'Exsurgent zone — anomalous signal activity. Whisper-class corruption risk. Mesh filters active',
];

// === CREATURES / VEHICLES / STRUCTURES / MESSAGES ===
// Additional variable pools for template variety

export const CREATURES = [
'rad-roach swarm','feral drone pack','mutant lichen colony',
'bioluminescent moth cloud','rust beetles','cable worms',
'nanoswarm cluster','synthetic spider nest','fungal crawler',
'scrap-rat colony','glass wasps','silicon slugs',
];

export const VEHICLES = [
'cargo hauler','armored transport','reconnaissance crawler',
'supply drone','maintenance rig','evacuation bus',
'patrol skimmer','mobile lab','ore carrier',
'communications van','fuel tanker','medical shuttle',
];

export const STRUCTURES = [
'cooling tower','warehouse','parking garage',
'control room','generator shed','comm relay',
'storage silo','water treatment plant','loading dock',
'observation tower','ventilation shaft','server hall',
];

export const DIRECTIONS = ['north','south','east','west','northeast','northwest','southeast','southwest'];

// === PUBLIC-DOMAIN SEEDING (redesign §15) ===
// Original vocabulary banks written in the elegiac / ruin / vanitas register absorbed from
// public-domain works (Shelley, Stapledon, Wells, Ecclesiastes). These are ORIGINAL words in
// that voice (usage mode 1/2, §15.3) — no copyrighted text is reproduced. Wired into
// fillTemplate as {decay_noun} / {elegiac_close} / {ruin_place}.
