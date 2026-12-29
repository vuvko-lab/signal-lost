// === SIFTER ===
// Looks back over what has happened to a vessel for the shapes listed in STORIES.
// A shape it finds is logged once, points at the entries that make it up, and
// leaves a mark, so being recognised changes what happens next.
//
// Adapted from the story sifter in Andrei's redesign/bitd-sift branch.

import { STORIES } from './storylets.js';
import { getWorld, living, agentById, addMark, clearMark, record } from './world.js';
import { describe } from './director.js';

const MIN_HULL = 2;

// Each returns null, or the entries involved and (if any) the other vessel.
const SHAPES = {
  st_betrayed(agent) {
    const found = Object.entries(agent.bonds).find(([id, b]) => b.turned && !agent.told[`st_betrayed:${id}`]);
    return found && { chain: [found[1].before, found[1].source], other: agentById(found[0]) };
  },
  st_feud(agent) {
    const found = Object.entries(agent.bonds).find(([id, b]) => b.n < 0 && agentById(id).bonds[agent.id]?.n < 0 && !agentById(id).lost);
    return found && { chain: [agentById(found[0]).bonds[agent.id].source, found[1].source], other: agentById(found[0]) };
  },
  st_streak(agent) {
    const last = agent.history.slice(-5);
    return last.length === 5 && last.every(t => t.tier === 'full') && { chain: last.map(t => t.entry) };
  },
  st_failing(agent) {
    for (const skill of Object.keys(agent.skills)) {
      const last = agent.history.filter(t => t.skill === skill).slice(-3);
      if (last.length === 3 && last.every(t => t.tier === 'miss')) return { chain: last.map(t => t.entry) };
    }
    return null;
  },
  st_narrow(agent) {
    const last = agent.history[agent.history.length - 1];
    return last?.section === 'CORE' && last.tier !== 'miss' && agent.integrity > 0 && agent.integrity <= MIN_HULL && { chain: [last.entry] };
  },
  st_last(agent) {
    const kin = getWorld().agents.filter(a => a.culture === agent.culture && a !== agent);
    const lost = kin.filter(a => a.lost);
    return lost.length >= 2 && kin.length === lost.length && { chain: lost.slice(-2).map(a => a.lastSource) };
  },
};

export function sift(agent, view) {
  // A failure ends a run of luck.
  if (agent.marks.sure && agent.history[agent.history.length - 1]?.tier === 'miss') clearMark(agent, 'sure');
  if (agent.marks.last && living().some(a => a !== agent && a.culture === agent.culture)) clearMark(agent, 'last');

  for (const [id, find] of Object.entries(SHAPES)) {
    const { mark, label, text } = STORIES[id];
    if (agent.marks[mark]) continue;
    const found = find(agent);
    if (!found) continue;
    const chain = [...new Set(found.chain.filter(Boolean))];
    const key = found.other ? `${id}:${found.other.id}` : `${id}:${chain[chain.length - 1]}`;
    if (agent.told[key]) continue;
    agent.told[key] = true;
    const e = record({
      storylet: id, label, section: 'STORY', agent: agent.id, faction: agent.culture, chain, refs: [agent.id],
      text: describe(text, { ...view, other: found.other || view.other }),
    });
    addMark(agent, mark, e.id);
    return [e];
  }
  return [];
}
