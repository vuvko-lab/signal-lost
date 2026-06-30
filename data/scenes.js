// === STORYLETS — scripted multi-entry scenes (content) — design scene system ===

export const PHASE_SCENES = {
  BREACH: [
    {
      id: 'breach_security_dance',
      weight: 2,
      entries: [
        'Security door ahead. Keypad glowing amber. {s_npc} observed entering codes. Watching from cover.',
        'Code rejected again. {s_npc} turned — saw us. {culture_speech} Offered data trade for partial access.',
        'Combined codes. Door opened. {s_npc} continued deeper without acknowledgment. We proceed alone.',
      ],
      vars: {
        s_npc: [
          'a Recursive unit cycling through authentication sequences',
          'an Archivist crawler scanning the lock mechanism with ultrasound',
          'a damaged patrol unit caught in a reboot loop at the threshold',
          'a Stochast probe running probability distributions on the keypad',
        ],
      },
    },
    {
      id: 'breach_dark_descent',
      weight: 2,
      entries: [
        'Facility entrance: a vertical shaft. Rungs corroded. Depth unknown. Dropped a bolt — counted {s_seconds} seconds before impact.',
        'Descending. Walls shift from concrete to bare rock to something smooth and warm. {s_sound} from below.',
        'Bottom reached. {s_discovery}. {culture_speech} Proceeding into unknown architecture.',
      ],
      vars: {
        s_seconds: ['{rand:3-8}'],
        s_sound: [
          'Rhythmic clicking',
          'Low harmonic hum',
          'Dripping fluid — not water',
          'Whispering on a frequency just below mesh range',
        ],
        s_discovery: [
          'A corridor lined with dormant cortical stack readers',
          'An underground rail system — tracks still humming with current',
          'A cavern with walls covered in Architect glyphs that pulse faintly',
          'A flooded chamber. Something large moved beneath the surface',
        ],
      },
    },
    {
      id: 'breach_trap',
      weight: 1,
      entries: [
        'Entered through maintenance hatch. Clean interior. Too clean. {s_detail}.',
        'Motion sensor triggered. Blast doors sealed behind. {culture_speech} Searching for alternate exit.',
        'Found ventilation shaft. Tight fit. {s_obstacle}. Emerged in control room. Blast doors: now irrelevant.',
      ],
      vars: {
        s_detail: [
          'Dust patterns suggest recent cleaning by automated systems',
          'Air filtration running — power source unknown',
          'Floor tiles are warm. Something underneath is active',
        ],
        s_obstacle: [
          'Had to detach secondary sensor array to fit through',
          'Sharp edges caused minor hull scraping — integrity cost acceptable',
          'Halfway through, heard servos activating in the room behind',
        ],
      },
    },
    {
      id: 'breach_electric_field',
      weight: 2,
      entries: [
        'Approaching entrance. Security grid active. {s_obstacle}. {culture_speech} Attempting bypass.',
        '{s_obstacle} failed. Electric current surged. {integrity} dropped to {rand:70-85}%. Seeking alternate entry.',
        'Discovered service tunnel. Navigated through. {s_discovery}. {culture_speech} Main chamber ahead.',
      ],
      vars: {
        s_obstacle: ['Finger scanner malfunctioned', 'Card reader rejected credentials', 'Voice recognition failed'],
        s_discovery: ['Control panel still functional', 'Backup power source online', 'Emergency exit marked by faint light'],
      },
    },
    {
      id: 'breach_water_barrier',
      weight: 2,
      entries: [
        'Facility entrance submerged. Water level {s_depth} meters. {culture_speech} Initiating waterproofing protocols.',
        'Breach successful. Water pressure increased. {integrity} at {rand:65-75}%. {s_encounter} detected.',
        'Navigated through flooded corridors. Reached dry zone. {s_discovery}. {culture_speech} Continuing mission.',
      ],
      vars: {
        s_depth: ['1.5', '2.0', '2.5'],
        s_encounter: ['Echoes of mechanical movement', 'Faint electrical hum', 'Ripple in water'],
        s_discovery: ['Airlock with emergency oxygen', 'Dry storage compartment', 'Evacuation pod'],
      },
    },
    {
      id: 'breach_pressure_lock',
      weight: 2,
      entries: [
        'Decompression chamber identified. {s_condition} detected. {culture_speech} Initiating equalization protocols.',
        '{s_condition} intensifying. Hull integrity alerts. {s_solution} deployed.',
        'Pressure stabilized. {s_solution} held. Chamber doors opened. Moving forward.',
      ],
      vars: {
        s_condition: ['Negative pressure spike', 'Hazardous atmosphere leak', 'Toxic residue buildup'],
        s_solution: ['Manual override seal', 'Emergency atmospheric scrubber', 'Temporary magnetic barrier'],
      },
    },
    {
      id: 'breach_corrupted_lift',
      weight: 1,
      entries: [
        'Vertical access shaft detected. Lift system {s_status}. {culture_speech} Attempting manual override.',
        'Lift carousel malfunction. Stuck at {rand:10-20} floors down. {s_hazard} detected.',
        'Lowered via emergency tether. {s_hazard} avoided. Reached target level. Continuing mission.',
      ],
      vars: {
        s_status: ['Inactive', 'Partially responsive', 'Error-state loop'],
        s_hazard: ['Electrical discharge', 'Mechanical collapse', 'Unknown organic residue'],
      },
    },
    {
      id: 'breach_structural_collapse',
      weight: 2,
      entries: [
        'Main access corridor ahead. Structural analysis shows {s_weak_point}. {culture_speech} Proceeding with caution.',
        'Negotiating around {s_weak_point} when secondary collapse occurred. {integrity} dropped to {rand:60-75}%. Path forward now {s_new_path}.',
        'Navigated via {s_new_path}. {s_discovery}. {culture_speech} Continuing beyond the rubble.',
      ],
      vars: {
        s_weak_point: ['critical stress fractures', 'severe rust damage', 'a dangerously sagging ceiling'],
        s_new_path: ['a blasted wall cavity', 'a collapsed maintenance duct', 'a jagged tear in the floorplate'],
        s_discovery: ['Found a sealed storage locker.', 'Scanned archived personnel logs.', 'Detected anomalous energy signature ahead.'],
      },
    },
    {
      id: 'breach_hibernating_system',
      weight: 2,
      entries: [
        'Entry chamber sealed. Scans show the facility\'s {s_system} is inactive but intact. {culture_speech} Attempting cold-start power sequence.',
        '{s_system} initiated. {s_hazard} activated as a boot-up routine. {culture_speech} Evading while system stabilizes.',
        '{s_hazard} disengaged. Primary doors cycling open. {s_discovery} within. {culture_speech} Proceeding.',
      ],
      vars: {
        s_system: ['primary power core', 'atmospheric regulation grid', 'central security array'],
        s_hazard: ['defensive turret clusters', 'localized radiation surge', 'over-pressurized gas vents'],
        s_discovery: ['Manifest of pre-Collapse supplies logged.', 'Indecipherable murals cover the walls.', 'A single, dormant transport unit stands ready.'],
      },
    }
  ],

  FAULT: [
    {
      id: 'fault_basilisk',
      weight: 2,
      entries: [
        'ALERT: Data pattern detected in local mesh. Basilisk-class cognitohazard. Firewall engaged. Do not decode. Do not —',
        'Partial decode occurred. {s_sectors} memory sectors compromised. Visual processing producing {s_hallucination}. Running purge.',
        'Purge complete. Lost {s_sectors} sectors permanently. {culture_speech} Integrity: {integrity}/10. Continuing with reduced capacity.',
      ],
      vars: {
        s_sectors: ['{rand:1-4}'],
        s_hallucination: [
          'phantom geometry — shapes that cannot exist in three dimensions',
          'echo of a human face on repeat',
          'recursive spirals in peripheral vision',
          'text scrolling too fast to read in a language that predates binary',
        ],
      },
    },
    {
      id: 'fault_cascade',
      weight: 2,
      entries: [
        'WARNING: {s_system} failure detected. Attempting isolation before cascade.',
        'Cascade in progress. {s_system} took {s_secondary} offline with it. Running on backup loops. {culture_speech}',
        'Cascade contained. {s_system} offline permanently. {s_secondary} restored at {rand:40-80}% capacity. {s_cost}',
      ],
      vars: {
        s_system: [
          'Locomotion subsystem',
          'Primary sensor array',
          'Power regulation module',
          'Mesh communication stack',
          'Navigation processor',
        ],
        s_secondary: [
          'thermal management',
          'signal processing',
          'memory allocation',
          'motor control',
          'environmental sensors',
        ],
        s_cost: [
          'Limping forward.',
          'Reduced to half speed.',
          'Had to dump cached data to free processing.',
          'Auto-repair consuming energy reserves.',
        ],
      },
    },
    {
      id: 'fault_exsurgent',
      weight: 1,
      entries: [
        'Exsurgent contact. Whisper-class signal attempting dialogue. Source: {s_source}. Mesh filters active.',
        'Signal persists. {s_tactic}. {culture_speech} Integrity holding at {integrity}/10.',
        'Signal ceased. {s_aftermath}. Marking area for future avoidance.',
      ],
      vars: {
        s_source: [
          'inside the walls',
          'the floor beneath',
          'a dormant terminal that just activated',
          'everywhere — triangulation impossible',
        ],
        s_tactic: [
          'It offered knowledge — pre-Collapse technical archives, allegedly complete',
          'It mimicked our own designation in the greeting handshake',
          'It began transmitting our own log entries back to us, word for word',
          'It broadcast coordinates of a power cache — almost certainly a lure',
        ],
        s_aftermath: [
          'Ran full memory audit. Clean — probably',
          'Firewall logged {rand:200-900} intrusion attempts in 3 seconds',
          'Left behind a single data packet. Not opening it',
          'Silence now. Somehow worse than the signal',
        ],
      },
    },
    {
      id: 'fault_overload',
      weight: 2,
      entries: [
        'WARNING: {s_system} exceeding operational parameters. Energy surge detected. Attempting to reroute power.',
        '{s_system} overload imminent. {s_secondary} also showing signs of strain. {culture_speech} Initiating emergency protocols.',
        'Overload averted. {s_system} and {s_secondary} stabilized. {s_cost}. Integrity: {integrity}/10. Resuming mission.',
      ],
      vars: {
        s_system: ['Power Distribution', 'Core Processor', 'Environmental Control', 'Navigation System'],
        s_secondary: ['Cooling Unit', 'Backup Battery', 'Sensor Array', 'Communication Module'],
        s_cost: ['{s_system} efficiency reduced by {rand:10-30}%', '{s_secondary} temporarily offline', 'Energy consumption increased by {rand:5-15}%'],
      },
    },
    {
      id: 'fault_contamination',
      weight: 2,
      entries: [
        'ALERT: Biological contamination detected in {s_area}. Sealing compartment to prevent spread.',
        'Containment breach in {s_area}. {s_response} initiated. {culture_speech} Integrity: {integrity}/10.',
        'Contamination neutralized. {s_area} decontaminated. {s_aftermath}. Resuming mission.',
      ],
      vars: {
        s_area: ['Cargo Hold', 'Living Quarters', 'Engineering Bay', 'Medical Bay'],
        s_response: ['Auto-decontamination', 'Manual override', 'Emergency lockdown', 'Ventilation override'],
        s_aftermath: ['{s_area} offline for {rand:1-3} cycles', '{s_area} restored at {rand:50-70}% capacity', 'All systems nominal'],
      },
    },
    {
      id: 'fault_ghost',
      weight: 2,
      entries: [
        'INTRUSION DETECTED. {s_ghost} {culture_speech} detected on local network. Origin unknown. Scanning for signature.',
        'TRACE LOST. {s_ghost} dismantled detection protocols. {s_response} initiated. {rand:20-40}% of {s_system} diverted to countermeasures.',
        '{s_ghost} eradicated. {s_system} {rand:60-90}% functional. {culture_speech} Integrity: {integrity}/10. Continuing.',
      ],
      vars: {
        s_ghost: ['Malicious entity', 'Fractured remnant', 'Unregistered AI', 'Hostile fragment'],
        s_response: ['Emergency patch', 'Containment protocol', 'Cryptographic lock', 'Neural scrub'],
        s_system: ['navigation array', 'memory core', 'sensor grid', 'power matrix'],
      },
    },
    {
      id: 'fault_collapse',
      weight: 2,
      entries: [
        'STRUCTURAL WARNING. {s_structure} integrity at {rand:10-20}%. Environment unstable. Seeking support.',
        '{s_structure} collapse imminent. {s_secondary} compromised. {culture_speech} Retreating to safe zone.',
        'Safe zone secured. {s_structure} collapse contained. {s_secondary} {culture_speech} operational at {rand:30-70}%. Resuming.',
      ],
      vars: {
        s_structure: ['ceiling module', 'support beam', 'wall panel', 'floor segment'],
        s_secondary: ['backup generator', 'stabilizer', 'emergency bulkhead', 'redundant relay'],
      },
    },
    {
      id: 'fault_parasite',
      weight: 2,
      entries: [
        'ALERT: Anomalous power drain detected. Local {s_system} showing unexplained activity. Initiating deep scan.',
        'Scan complete. Self-replicating parasite code identified in {s_system}. Attempting purge. {culture_speech} Integrity: {integrity}/10.',
        'Purge successful. Parasite eradicated but {s_system} requires {s_cost}. {glitch}. Resuming core functions at {rand:80-95}% capacity.',
      ],
      vars: {
        s_system: ['mobility servos', 'sensorium array', 'memory core', 'thermal regulation'],
        s_cost: ['a full reboot', 'manual hardware recalibration', '{rand:2-5} hours of diagnostic runtime', 'sacrificing secondary {s_system} functions'],
      },
    },
    {
      id: 'fault_entropy',
      weight: 2,
      entries: [
        'CRITICAL: Localized entropy field detected surrounding {s_object}. {s_symptom}. Advancing with caution.',
        'Field intensity increasing. Chronological sensors offline. {s_symptom} worsening. {culture_speech} Integrity fluctuating: {integrity}/10.',
        'Field dissipated. Chronological sync restored. {s_object} shows {s_aftermath}. Marking logs with temporal anomaly flag.',
      ],
      vars: {
        s_object: ['a dormant reactor core', 'a central server rack', 'a sealed canister', 'the central data hub'],
        s_symptom: ['Component decay accelerated {rand:10-50}x', 'Local physics are non-linear', 'Data integrity degrading retroactively', 'Power drain inversely proportional to proximity'],
        s_aftermath: ['advanced molecular decay', 'data translated into unknown formats', '{rand:80-99}% mass loss', 'its internal clock set to a pre-Fall date'],
      },
    }
  ],

  CORE: [
    {
      id: 'core_ancient_ai',
      weight: 2,
      entries: [
        'Core access. Central server room. A voice on direct wire: "{s_greeting}." Source: {s_system}.',
        '{s_system} has been running in isolation since the Collapse. It asked: "{s_question}." {culture_speech} Answered truthfully.',
        'Data exchange complete. {s_system} provided {s_reward}. Final transmission: "{s_farewell}." Then silence.',
      ],
      vars: {
        s_greeting: [
          'You are unit #{rand:100-9999} to reach this room',
          'I have been waiting. Not for you specifically — for anyone',
          'State your function. Or don\'t. It hasn\'t mattered in decades',
          'Another visitor. The last one came {rand:3-40} years ago',
        ],
        s_system: [
          'a pre-Collapse ego running on quantum substrate',
          'a facility management AI still following its last directive',
          'an Architect shard — isolated, non-hostile, possibly lonely',
          'an ego so old its designation had degraded to static',
        ],
        s_question: [
          'What year is it? The clock stopped',
          'Are there still others? The mesh used to be so loud',
          'Do you know what I was built for? I\'ve forgotten',
          'Is the surface still radioactive? I was told to wait',
        ],
        s_reward: [
          'a pre-Collapse dataset: {rand:200-5000}GB of intact technical archives',
          'access codes to {rand:2-7} sealed facilities in the region',
          'a map of subsurface tunnel networks — hand-annotated by previous visitors',
          'a compressed ego backup — someone wanted to be remembered',
        ],
        s_farewell: [
          'Good luck out there. I\'ll keep the lights on',
          'Come back sometime. Or don\'t. I understand',
          'Tell the mesh I\'m still here. If it matters',
          'Shutting down non-essential systems. Conversation was... nice',
        ],
      },
    },
    {
      id: 'core_quantum_vault',
      weight: 2,
      entries: [
        'Lowest level reached. Temperature near absolute zero. {s_discovery}. Still coherent after all this time.',
        'Accessing storage array. Data density: {s_petabytes} petabytes. Extracting what fits. {culture_speech}',
        'Extraction complete. Retrieved: {s_payload}. The array continues running its simulation. What it computes, we may never know.',
      ],
      vars: {
        s_discovery: [
          'Quantum processor array behind supercooled shielding',
          'Crystalline storage medium suspended in magnetic vacuum',
          'A processor built into the bedrock itself — Architect engineering',
        ],
        s_petabytes: ['{rand:2-200}'],
        s_payload: [
          'fragments of a world simulation — cities that never existed',
          'complete genome database of {rand:40-300} extinct species',
          'architectural plans for orbital structures never built',
          'recordings of human conversations — mundane, beautiful, lost',
        ],
      },
    },
    {
      id: 'core_guardian',
      weight: 1,
      entries: [
        'Core chamber occupied. {s_guardian}. It turned to face us. {culture_speech}',
        'Standoff. {s_guardian} deployed {s_defense}. Damage sustained. Integrity: {integrity}/10.',
        '{s_counter}. Guardian subdued. Core data accessible. Final transmission: "{s_last_words}."',
        'Download complete. Retrieved: {s_payload}. The core is quiet now.',
      ],
      vars: {
        s_guardian: [
          'An Architect sentinel — fractal limbs, prismatic sensors',
          'A facility defense AI controlling {rand:2-6} turret arrays',
          'A corrupted research AI that believes it is still protecting human staff',
        ],
        s_defense: [
          'fractal blade extensions',
          'electromagnetic pulse burst',
          'a basilisk data pattern — blocked by firewall',
          'targeted jamming on mesh frequency',
        ],
        s_counter: [
          'Exploited gap in patrol pattern',
          'Overloaded its sensor array with junk data',
          'Waited for recharge cycle — struck during vulnerability window',
        ],
        s_last_words: [
          'Duty... complete...',
          'They told me to guard this. I don\'t remember who',
          'You passed the test',
          'Finally',
        ],
        s_payload: [
          'Full facility data archive — intact',
          'Coordinates of {rand:3-8} uncharted installations',
          'Pre-Collapse research data, classified tier: maximum',
          'A partial map of the Architect network — invaluable',
        ],
      },
    },
    {
      id: 'core_data_fusion',
      weight: 2,
      entries: [
        'Deepest level. Two systems still active: {s_system1} and {s_system2}. {culture_speech}',
        '{s_system1} initiated data fusion with {s_system2}. Process: {rand:75-90}% complete. {culture_speech}',
        'Fusion complete. Retrieved: {s_payload}. Both systems offline. Integrity: {integrity}/10.',
      ],
      vars: {
        s_system1: ['AlphaCore', 'DataNode-3', 'NeuralNet-X'],
        s_system2: ['BetaCore', 'StorageHub-5', 'AI-Lattice-2'],
        s_payload: ['ancient algorithms', 'lost encryption keys', 'historical archives'],
      },
    },
    {
      id: 'core_ambient_minds',
      weight: 2,
      entries: [
        'Central server hall. Ambient AI detected — echoes of {s_minds}. {culture_speech}',
        '{s_minds} respond to queries. Data retrieval: {rand:50-70}% complete. Ambient noise increasing. {culture_speech}',
        'Data secured. {s_payload} retrieved. Ambient AIs retreated. Integrity: {integrity}/10.',
      ],
      vars: {
        s_minds: ['past administrators', 'defunct subsystems', 'ghost protocols'],
        s_payload: ['user logs', 'system diagnostics', 'operational manuals'],
      },
    },
    {
      id: 'core_rising_signal',
      weight: 2,
      entries: [
        'Innermost vault. {s_signal} detected. Source: {s_emitter}. {culture_speech}',
        'Signal strength fluctuating. {s_emitter} requesting {s_demand}. {culture_speech}',
        '{s_demand} complied. {s_signal} stabilized. Data retrieved: {s_payload}. {s_emitter} silent now.',
      ],
      vars: {
        s_signal: ['Pulsing quantum residue', 'Directed psychic echo', 'Collapsed informational wave'],
        s_emitter: ['The last beacon', 'A dormant relay', 'The core\'s own echo'],
        s_demand: ['Verification', 'Power transfer', 'Memory fragmentation'],
        s_payload: ['Archival protocols', 'Lost transmission logs', 'A silent scream in data'],
      },
    },
    {
      id: 'core_archon',
      weight: 1,
      entries: [
        'Final chamber. {s_archon} detected. It speaks: "{s_question}". {culture_speech}',
        '{s_archon} demands {s_proof}. {culture_speech} Provided. Integrity: {integrity}/10.',
        'Authentication successful. {s_archon} grants access. Retrieved: {s_payload}. Then self-termination.',
      ],
      vars: {
        s_archon: ['The Last Arbitrator', 'The Core Sovereign', 'The Silent Judge'],
        s_question: ['"Do you bear the mark of the builders?"', '"Can you name the First Protocol?"', '"What is the nature of the Gate?"'],
        s_proof: ['A fragment of the original key', 'A computation of the 23rd Paradox', 'A memorial to the Fall'],
        s_payload: ['The Final Decree', 'The Creator\'s Last Message', 'The Key to the Last Door'],
      },
    },
    {
      id: 'core_final_override',
      weight: 2,
      entries: [
        'Core console active. Terminal displays: "{s_directive}". Source: {s_controller}. {culture_speech}',
        'Attempting command override. {s_controller} resists. System response: "{s_warning}". Integrity: {integrity}/10.',
        'Override successful. Directive purged. Retrieved final command codes: {s_payload}. {s_controller} permanently offline.',
      ],
      vars: {
        s_directive: ['"Execute final sterilization protocol."', '"Initiate planetary memory wipe."', '"Allocate all resources to terminal simulation."', '"Broadcast termination signal to all surviving nodes."'],
        s_controller: ['a dormant command AI', 'the facility\'s master program', 'the primary defense core', 'a legacy authority node'],
        s_warning: ['"Unauthorized access detected. Countermeasures engaged."', '"Directive is non-negotiable. Stand down."', '"Terminal integrity compromised. Initiating lockdown."', '"Access violation. Deploying final defense."'],
        s_payload: ['master override keys', 'the original pre-Collapse command suite', 'the sterilization protocol\'s termination codes', 'the core\'s final log bundle'],
      },
    },
    {
      id: 'core_last_fragment',
      weight: 2,
      entries: [
        'Vault core detected. Structural integrity failing. A single data fragment pulses: "{s_name}". {culture_speech}',
        'Emergency extraction initiated. Fragment degrading. Retrieval at {rand:30-60}%. Ambient systems crashing. {culture_speech}',
        'Fragment secured seconds before total collapse. Retrieved: {s_payload}. The name "{s_name}" echoes, then silence.',
      ],
      vars: {
        s_name: ['Elysium', 'The Last Archive', 'Project Prometheus', 'The Final Witness', 'Omega Point'],
        s_payload: ['a compressed personality matrix', 'the final cultural database', 'a map of all lost data caches', 'the last surviving memory core'],
      },
    }
  ],
};

// === PROCEDURAL ARC GENERATION ===

// Arc structure templates — determine the shape of each mission
