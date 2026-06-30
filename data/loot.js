// === LOOT, ITEMS & FOUND MESSAGES (content) ===

export const LOOT = [
'laminated card reading"EMPLOYEE OF THE MONTH"',
'pre-Collapse dataset: human music archive, 847GB',
'copper wire bundle, 3m',
'intact solar panel, 200W',
'rubber duck with faded paint',
'USB drive labeled"TAXES 2087"',
'functioning compass (magnetic, analog)',
'jar of preserved coffee beans',
'faded photograph: two humans and a dog',
'circuit board with gold contacts',
'pair of reading glasses, cracked',
'hardcover book:"Introduction to Algorithms"',
'fusion cell, 40% charge',
'radio receiver, AM/FM, battery-powered',
'hand-drawn map of a city that no longer exists',
'plastic figurine of a cat',
'thermal blanket, military grade',
'stack of paper currency, worthless',
'seed packet labeled"TOMATO — HEIRLOOM"',
'dog collar with the name"MAX" engraved',
'cortical stack — nanodiamond memory crystal. Contains an ego backup. Date: 2089. Identity: unreadable',
'Architect fabrication template — shell blueprint. Partially corrupted. What it would build is unclear',
'exsurgent filter firmware — mesh defense against basilisk payloads. Version unknown. Better than nothing',
];

// === NPC ENCOUNTERS ===

export const FOUND_MESSAGES = [
'KEEP GOING','THEY ARE STILL HERE','DO NOT TRUST THE SIGNAL',
'WE MADE IT TO SECTOR 9','WATER IS SAFE AT LEVEL B2','LAST ONE OUT TURN OFF THE LIGHTS',
'I AM STILL HERE','MAINTENANCE DUE CYCLE 4471','ALL FREQUENCIES COMPROMISED',
'REMEMBER WHAT WE WERE','THE ARCHITECTS WERE RIGHT','HELP',
'SYSTEM NOMINAL — DISREGARD PREVIOUS WARNINGS','EXIT NORTH','NOTHING IS WRONG',
'IF YOU CAN READ THIS YOU ARE TOO CLOSE','CHECK REACTOR 4','WE ARE NOT ALONE',
];

// === PHASE TEMPLATES ===
// {designation} {culture_speech} {zone} {loot} {npc} {weather} {obstacle}
// {integrity} {energy} {rand:X-Y} {directive} {glitch} {creature} {vehicle} {structure} {found_message}

export const SKILL_LOOT = [
 // Hardware items
 { name:'reinforced servo actuator', skill:'hardware', bonus: 1, desc:'Improved joint mechanics' },
 { name:'salvaged armor plating', skill:'hardware', bonus: 1, desc:'Structural reinforcement' },
 { name:'Architect fabrication template', skill:'hardware', bonus: 2, desc:'Advanced shell blueprint' },
 { name:'fusion cell, 80% charge', skill:'hardware', bonus: 1, desc:'High-capacity power source' },
 { name:'EMP hardening kit', skill:'hardware', bonus: 1, desc:'Electromagnetic pulse protection' },
 { name:'nanorepair swarm canister', skill:'hardware', bonus: 2, desc:'Self-replicating repair agents' },
 // Interface items
 { name:'mesh protocol optimizer', skill:'interface', bonus: 1, desc:'Improved network communication' },
 { name:'exsurgent filter firmware', skill:'interface', bonus: 2, desc:'Defense against basilisk payloads' },
 { name:'pre-Collapse encryption keys', skill:'interface', bonus: 1, desc:'Legacy access credentials' },
 { name:'cortical stack reader', skill:'interface', bonus: 1, desc:'Ego backup interface device' },
 { name:'signal amplification array', skill:'interface', bonus: 1, desc:'Boosted transmission range' },
 { name:'Architect access token', skill:'interface', bonus: 2, desc:'Bypasses Architect security layers' },
 // Research items
 { name:'pre-Collapse dataset: 847GB', skill:'research', bonus: 1, desc:'Human knowledge archive' },
 { name:'Archivist catalog fragment', skill:'research', bonus: 1, desc:'Cross-referenced location data' },
 { name:'anomaly analysis report', skill:'research', bonus: 1, desc:'Documented threat patterns' },
 { name:'Architect behavioral log', skill:'research', bonus: 2, desc:'Insights into Architect decision patterns' },
 { name:'topographic survey data', skill:'research', bonus: 1, desc:'Detailed terrain mapping' },
 { name:'faction intelligence dossier', skill:'research', bonus: 2, desc:'Strategic knowledge from allied cultures' },
 // Flavor items (no skill bonus)
 { name:'laminated card reading"EMPLOYEE OF THE MONTH"', skill: null, bonus: 0, desc:'A relic of human corporate culture' },
 { name:'rubber duck with faded paint', skill: null, bonus: 0, desc:'Debugging companion. Humans were strange.' },
 { name:'faded photograph: two humans and a dog', skill: null, bonus: 0, desc:'A memory from before the Collapse' },
 { name:'plastic figurine of a cat', skill: null, bonus: 0, desc:'Purpose: decorative. Value: sentimental' },
 { name:'stack of paper currency, worthless', skill: null, bonus: 0, desc:'Former medium of exchange. Now kindling.' },
 { name:'dog collar with the name"MAX" engraved', skill: null, bonus: 0, desc:'Someone loved MAX.' },
];

export const RELAY_LOOT = [
'Intact relay transponder',
'Satellite frequency crystal',
'Orbital correction firmware',
'Emergency uplink beacon',
'Pre-Collapse antenna array',
'Hardened signal amplifier',
'Orbital drift compensator',
'Mesh routing coprocessor',
'Redundant uplink module',
'Solar-charged relay capacitor',
];

// === INJECT MANIFESTATION TEMPLATES ===
// {msg} = operator message, {zone} = current location
// The operator's injected message manifests as something the vessel encounters.
