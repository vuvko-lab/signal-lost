// Aggregator — re-exports all content tables + the seedable RNG, so callers can keep
// importing from '../data/index.js'. Content is split by theme into the sibling files.

export { setSeed, rand, pick, randInt } from '../engine/rng.js';
export * from './arcs.js';
export * from './cultures.js';
export * from './descriptions.js';
export * from './inject.js';
export * from './loot.js';
export * from './patterns-text.js';
export * from './pd.js';
export * from './phenomena.js';
export * from './registry.js';
export * from './rules.js';
export * from './scenes.js';
export * from './templates.js';
export * from './world.js';
