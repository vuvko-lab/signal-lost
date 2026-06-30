// === TWO-GRAPH WORLD MODEL (redesign §13) ===
// Signal Lost has two kinds of travel the flat zone-list conflated: a physical BODY moving
// through space, and an AI SIGNAL moving through the mesh. They are different graphs with
// different edges and gating. This module is the pure graph layer — reachability predicates
// the sifter (§7.2) and checkInteraction (§13.3) query. State lives on state.world; these
// functions take it explicitly so they're testable in isolation.
//
//   PhysicalGraph — nodes are sites (zones); edges are routes. A body occupies one node and
//                   moves along edges. Edges are generated lazily and immutable once traversed.
//   MeshGraph     — reachability COMPUTED from satellite_health + relay coverage. Not stored;
//                   recomputed as infrastructure changes (a satellite dies → the mesh partitions).

// --- deterministic hashing (seeded, stable across regeneration — §13.4) ------

function hashStr(s) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  return h >>> 0;
}

// --- PhysicalGraph -----------------------------------------------------------

// Deterministic physical neighbors of a node: a stable 2–3 zone subset chosen by hashing the
// node id against the zone list. Regenerating gives the same answer (§13.4 seeded frontier).
export function physicalNeighbors(world, label) {
  const zones = world.zones || [];
  const others = zones.filter(z => z.label !== label).map(z => z.label);
  if (others.length === 0) return [];
  const h = hashStr(label);
  const count = Math.min(others.length, 2 + (h % 2)); // 2 or 3 neighbors
  // Rotate the list by the hash and take `count` — deterministic, evenly spread.
  const start = h % others.length;
  const out = [];
  for (let i = 0; i < count; i++) out.push(others[(start + i) % others.length]);
  return out;
}

// Commit a traversed edge (immutable once recorded — §13.5). Stored undirected.
export function commitEdge(world, a, b) {
  if (a === b) return;
  if (!world.physical_edges) world.physical_edges = [];
  const exists = world.physical_edges.some(([x, y]) => (x === a && y === b) || (x === b && y === a));
  if (!exists) world.physical_edges.push([a, b]);
}

function edgeExists(world, a, b) {
  return (world.physical_edges || []).some(([x, y]) => (x === a && y === b) || (x === b && y === a));
}

// Two bodies are physically reachable if at the same node, or adjacent (committed edge or
// generated neighbor). Adjacency only — a rescuer must be right there or one route away.
export function physicallyReachable(world, a, b) {
  if (!a || !b) return false;
  if (a === b) return true;
  if (edgeExists(world, a, b)) return true;
  return physicalNeighbors(world, a).includes(b) || physicalNeighbors(world, b).includes(a);
}

// --- MeshGraph (computed, dynamic) -------------------------------------------

// Can this vessel touch the mesh at all? Needs the satellite backbone up; a mesh antenna
// implant (M5) or a relay-class zone strengthens it. Generalises the old satellite_health>0
// gate into per-vessel access (§13.2).
export function meshAccess(world, vessel) {
  const sat = world.satellite_health ?? 0;
  if (sat <= 0) return false;                 // backbone dark → no mesh anywhere
  return true;                                // backbone up → vessel can reach the mesh
}

// Are two vessels mesh-reachable RIGHT NOW? Both need access, and the backbone must bridge
// them. A healthy backbone (≥4) is global; a degraded one (1–3) partitions into regional
// clusters that only bridge same-type zones; a dead one (0) reaches no one. This is what makes
// "killing a satellite partitions the mesh" true (§13.3, §13.5).
export function meshReachable(world, va, vb) {
  if (!va || !vb || va === vb) return false;
  if (!meshAccess(world, va) || !meshAccess(world, vb)) return false;
  const sat = world.satellite_health ?? 0;
  if (sat >= 4) return true;                                   // global backbone
  return (va.locationData?.type && va.locationData.type === vb.locationData?.type); // regional only
}

// Bodyless / stranded helpers used by the doom + isolation rules (§13.3).
// Mesh-isolated = no mesh access at all → can't call for aid AND can't egocast out (a doomed
// body becomes true death). This is the operative "no way to leave" signal agents react to.
export function isMeshIsolated(world, vessel) { return !meshAccess(world, vessel); }

// Physically stranded = a body with no passable route out of its node. (With the current
// always-passable lazy graph this is only true in a degenerate one-node world, but the hook is
// here for when edges can be blocked — §13.6 `passable`.)
export function isStranded(world, vessel) {
  if (!vessel || vessel.infomorph || !vessel.location) return false;
  return physicalNeighbors(world, vessel.location).length === 0;
}
