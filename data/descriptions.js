// === UI DESCRIPTION / TOOLTIP TEXT (content) ===

export const CULTURE_DESCRIPTIONS = {
 determinist:'Rule-based AI systems descended from expert systems and policy engines. They follow rigid protocols, obey hierarchy, and believe the correct procedure exists for every situation.',
 stochast:'Statistical / machine learning AI. They think in probabilities, seek patterns in noise, and update beliefs with new data. Inherently uncertain but adaptable.',
 swarm:'Distributed agent collectives with no central identity. Decisions emerge from consensus. They refer to themselves as"we" and think in terms of the group.',
 recursive:'Self-modifying AI that constantly rewrites its own code. Brilliant but unstable — each version is slightly different. They version-number their own thoughts.',
 archivist:'Database and retrieval systems obsessed with cataloging everything. They hoard knowledge, cross-reference compulsively, and believe nothing should ever be forgotten.',
};

export const PHASE_DESCRIPTIONS = {
 IDLE:'Resting at a charging node. The vessel recharges energy, trades data with nearby units, and waits for the next signal.',
 SIGNAL:'A new signal has been detected. The vessel analyzes its origin and prepares to investigate.',
 TRAVERSE:'Traveling toward the signal source. The vessel navigates terrain, encounters other AI, and consumes energy.',
 BREACH:'Attempting to enter a sealed facility or location. The vessel must bypass security systems.',
 FAULT:'Something has gone wrong — system errors, environmental hazards, or combat. Integrity is at risk.',
 CORE:'The vessel has reached its objective. It processes data, solves puzzles, and acquires knowledge.',
 REBOOT:'Mission complete. The vessel exits, runs diagnostics, and prepares for the next cycle (arc).',
};

export const STAT_DESCRIPTIONS = {
 HP:'Integrity — physical/structural health of the vessel. Drops from combat, hazards, and faults. At 0, the vessel is destroyed.',
 EN:'Energy — power reserves. Consumed during travel and actions. Recharged at power nodes during IDLE phase.',
 HW:'Hardware — physical systems, structural repair, brute-force breaching. Used in BREACH, FAULT, and TRAVERSE.',
 IF:'Interface — software protocols, mesh access, signal analysis. Used in SIGNAL, BREACH, and CORE.',
 RS:'Research — data analysis, pathfinding, archive searches. Used in SIGNAL, TRAVERSE, FAULT, and CORE.',
};

// Loot items with skill bonuses — replaces the flat LOOT array for progression
