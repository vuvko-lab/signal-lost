// === SEEDED RANDOMNESS ===
// Everything the simulation rolls goes through here, so a seed replays a world.

let a = 1;

export function seedRandom(seed) { a = seed >>> 0; }

export function random() { // mulberry32
  a = (a + 0x6d2b79f5) | 0;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export const chance = p => random() < p;
export const randInt = (min, max) => Math.floor(random() * (max - min + 1)) + min;
export const pick = arr => arr[Math.floor(random() * arr.length)];

export function pickWeighted(items, weightOf) {
  const weights = items.map(weightOf);
  let roll = random() * weights.reduce((sum, w) => sum + w, 0);
  for (let i = 0; i < items.length; i++) {
    roll -= weights[i];
    if (roll < 0) return items[i];
  }
  return items[items.length - 1];
}
