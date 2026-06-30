// === SEEDABLE RNG (engine) ===

// === SEEDABLE RNG ===
// Default is Math.random (live game). Tests/simulations call setSeed() to make
// resolution deterministic — the redesign's resolveAction/sifting need this so
// outcomes can be asserted and "same seed → same story" (design §11 M3) holds.
let _rng = Math.random;

// Mulberry32 — small, fast, good-enough deterministic PRNG.
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// setSeed(n) → deterministic stream; setSeed() / setSeed(null) → back to Math.random.
export function setSeed(seed) {
  _rng = (seed === undefined || seed === null) ? Math.random : mulberry32(seed);
}

// Raw float in [0,1). Use this instead of Math.random everywhere randomness must
// be seed-controllable for tests.

export function rand() {
  return _rng();
}

export function pick(arr) {
 const v = arr[Math.floor(rand() * arr.length)];
 // Defensive: the LLM template pipeline has historically injected stray commas, leaving
 // sparse-array holes that read as undefined. Fall back to the first defined element so a
 // data defect degrades gracefully instead of crashing the tick.
 if (v === undefined) return arr.find(x => x !== undefined);
 return v;
}

export function randInt(min, max) {
 return Math.floor(rand() * (max - min + 1)) + min;
}

// === VESSEL GENERATION ===
