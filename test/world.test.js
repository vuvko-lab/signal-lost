// M4 — two-graph world model (§13): physical adjacency + mesh reachability that partitions
// as the satellite degrades.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  physicalNeighbors, commitEdge, physicallyReachable, meshAccess, meshReachable, isMeshIsolated,
} from '../engine/world.js';

function world(sat = 5) {
  return {
    satellite_health: sat,
    zones: [
      { label: 'Alpha', type: 'city' }, { label: 'Bravo', type: 'city' },
      { label: 'Cygnus', type: 'orbital' }, { label: 'Delta', type: 'reactor' },
      { label: 'Echo', type: 'waste' },
    ],
    physical_edges: [],
  };
}
const at = (label, type) => ({ location: label, locationData: { type } });

test('physicalNeighbors: deterministic and excludes self', () => {
  const w = world();
  const a = physicalNeighbors(w, 'Alpha');
  const b = physicalNeighbors(w, 'Alpha');
  assert.deepEqual(a, b, 'stable across calls (seeded)');
  assert.ok(!a.includes('Alpha'));
  assert.ok(a.length >= 2);
});

test('physicallyReachable: same node, adjacency, and committed edges', () => {
  const w = world();
  assert.equal(physicallyReachable(w, 'Alpha', 'Alpha'), true);
  const nbr = physicalNeighbors(w, 'Alpha')[0];
  assert.equal(physicallyReachable(w, 'Alpha', nbr), true);
  // A non-neighbor becomes reachable once an edge is committed.
  const nonNbr = w.zones.map(z => z.label).find(l => l !== 'Alpha' && !physicalNeighbors(w, 'Alpha').includes(l) && !physicalNeighbors(w, l).includes('Alpha'));
  if (nonNbr) {
    assert.equal(physicallyReachable(w, 'Alpha', nonNbr), false);
    commitEdge(w, 'Alpha', nonNbr);
    assert.equal(physicallyReachable(w, 'Alpha', nonNbr), true);
  }
});

test('meshAccess: gated by the satellite backbone', () => {
  assert.equal(meshAccess(world(5), at('Alpha', 'city')), true);
  assert.equal(meshAccess(world(0), at('Alpha', 'city')), false);
  assert.equal(isMeshIsolated(world(0), at('Alpha', 'city')), true);
});

test('meshReachable: global when healthy, partitioned when degraded, dark at zero', () => {
  const cityA = at('Alpha', 'city'), cityB = at('Bravo', 'city'), orbital = at('Cygnus', 'orbital');

  // Healthy backbone: everyone reachable regardless of zone type.
  assert.equal(meshReachable(world(5), cityA, orbital), true);

  // Degraded: only same-type zones bridge (regional clusters).
  assert.equal(meshReachable(world(2), cityA, cityB), true);
  assert.equal(meshReachable(world(2), cityA, orbital), false);

  // Dark: no one is reachable.
  assert.equal(meshReachable(world(0), cityA, cityB), false);
});

test('killing the satellite partitions a previously-connected pair', () => {
  const a = at('Alpha', 'city'), b = at('Cygnus', 'orbital');
  const w = world(5);
  assert.equal(meshReachable(w, a, b), true);   // connected
  w.satellite_health = 2;                        // a satellite dies
  assert.equal(meshReachable(w, a, b), false);   // mesh partitions them
});
