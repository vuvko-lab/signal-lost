// === DEBUG / WORLD INSPECTOR (read-only) ===
// A tabbed overlay for inspecting live world state: every agent (monitored AND the dormant
// field), the physical locations + traversed routes, and the computed mesh/physical
// connectivity. Purely observational — never mutates state. Toggled by the DBG header button.

import { getState } from '../engine/game.js';
import { physicallyReachable, meshReachable, meshAccess } from '../engine/world.js';

function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

// Monitored vessels + the un-monitored field, tagged so the view can distinguish them.
function allAgents(state) {
  return [
    ...state.vessels.map(v => ({ v, monitored: true })),
    ...(state.world.field || []).map(v => ({ v, monitored: false })),
  ];
}

function clockStr(c) {
  return c ? `${c.filled}/${c.size}` : '—';
}

function renderAgents(state) {
  const rows = allAgents(state).map(({ v, monitored }) => {
    const danger = v.mission?.danger_clocks?.[v.mission.phase];
    const st = v.infomorph ? 'INFOMORPH' : (monitored ? 'live' : 'field');
    return `<tr class="${monitored ? 'dbg-monitored' : 'dbg-field'}${v.infomorph ? ' dbg-info' : ''}">
      <td>${monitored ? '●' : '○'}</td>
      <td>${esc(v.designation)}</td>
      <td>${esc(v.culture)}</td>
      <td>${esc(v.chassis?.type || '—')}</td>
      <td>${esc(v.mission?.phase || '—')}</td>
      <td>${esc(v.infomorph ? '(mesh)' : v.location)}</td>
      <td>${v.integrity}/10</td>
      <td>${v.energy}/10</td>
      <td>${v.coherence ?? 10}/10</td>
      <td>#${v.body_count || 1}</td>
      <td>${clockStr(v.mission?.goal_clock)}</td>
      <td>${clockStr(danger)}</td>
      <td>${esc(st)}</td>
    </tr>`;
  }).join('');
  return `<table class="dbg-table">
    <thead><tr><th></th><th>NAME</th><th>CULTURE</th><th>CHASSIS</th><th>PHASE</th><th>LOC</th>
      <th>HP</th><th>EN</th><th>COH</th><th>BODY</th><th>GOAL</th><th>DANGER</th><th>STATE</th></tr></thead>
    <tbody>${rows}</tbody></table>
    <p class="dbg-note">● monitored (a feed you're watching) · ○ in the field (autonomous, un-monitored).
      ${allAgents(state).length} agents total.</p>`;
}

function renderLocations(state) {
  const agents = allAgents(state).map(a => a.v).filter(v => !v.infomorph);
  const zones = state.world.zones || [];
  const rows = zones.map(z => {
    const here = agents.filter(v => v.location === z.label);
    const names = here.map(v => v.designation).join(', ') || '—';
    return `<tr>
      <td>${esc(z.label)}</td>
      <td>${esc(z.type)}</td>
      <td>${esc(z.controlled_by || '—')}</td>
      <td>${here.length}</td>
      <td class="dbg-names">${esc(names)}</td>
    </tr>`;
  }).join('');
  const edges = (state.world.physical_edges || []).map(([a, b]) => `${esc(a)} ↔ ${esc(b)}`);
  return `<table class="dbg-table">
    <thead><tr><th>LOCATION</th><th>TYPE</th><th>CONTROL</th><th>#</th><th>AGENTS PRESENT</th></tr></thead>
    <tbody>${rows}</tbody></table>
    <p class="dbg-subhead">TRAVERSED PHYSICAL ROUTES (${edges.length})</p>
    <p class="dbg-edges">${edges.length ? edges.join(' · ') : 'none committed yet — bodies have not moved'}</p>`;
}

// Culture → node colour for the connectivity graph.
const CULTURE_COLOR = {
  determinist: '#00ff41', stochast: '#00e5ff', swarm: '#ffb000',
  recursive: '#b060ff', archivist: '#9aa0a6',
};

function renderMesh(state) {
  const sat = state.world.satellite_health ?? 0;
  const mode = sat <= 0 ? 'DARK (no mesh)' : sat >= 4 ? 'GLOBAL (full backbone)' : 'REGIONAL (partitioned by zone type)';
  const agents = allAgents(state).map(a => a.v);
  const n = agents.length;

  // Lay the agents out on a circle (deterministic, no physics needed for ≤~12 nodes).
  const W = 760, H = 460, cx = W / 2, cy = H / 2 + 6, R = Math.min(W, H) / 2 - 70;
  const pos = agents.map((v, i) => {
    const a = (2 * Math.PI * i) / Math.max(1, n) - Math.PI / 2;
    return { v, x: cx + R * Math.cos(a), y: cy + R * Math.sin(a) };
  });
  const byId = new Map(pos.map(p => [p.v.id, p]));

  // Edges: physical (green, solid) and mesh (cyan, thin) for each unordered reachable pair.
  const edges = [];
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const a = agents[i], b = agents[j];
      const pa = byId.get(a.id), pb = byId.get(b.id);
      if (meshReachable(state.world, a, b)) {
        edges.push(`<line x1="${pa.x.toFixed(1)}" y1="${pa.y.toFixed(1)}" x2="${pb.x.toFixed(1)}" y2="${pb.y.toFixed(1)}" stroke="#00e5ff" stroke-width="1" stroke-opacity="0.35"/>`);
      }
      if (!a.infomorph && !b.infomorph && physicallyReachable(state.world, a.location, b.location)) {
        edges.push(`<line x1="${pa.x.toFixed(1)}" y1="${pa.y.toFixed(1)}" x2="${pb.x.toFixed(1)}" y2="${pb.y.toFixed(1)}" stroke="#00ff41" stroke-width="2" stroke-opacity="0.6"/>`);
      }
    }
  }

  // Nodes: ring colour = culture; isolated (no mesh) gets a red halo; infomorphs are diamonds.
  const nodes = pos.map(({ v, x, y }) => {
    const col = CULTURE_COLOR[v.culture] || '#00ff41';
    const access = meshAccess(state.world, v);
    const halo = access ? '' : `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="11" fill="none" stroke="#ff3333" stroke-width="1.5"/>`;
    const shape = v.infomorph
      ? `<rect x="${(x - 6).toFixed(1)}" y="${(y - 6).toFixed(1)}" width="12" height="12" transform="rotate(45 ${x.toFixed(1)} ${y.toFixed(1)})" fill="#b060ff" stroke="#0a0a0f"/>`
      : `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="6" fill="${col}" stroke="#0a0a0f"/>`;
    const label = `<text x="${x.toFixed(1)}" y="${(y - 12).toFixed(1)}" fill="${col}" font-size="11" text-anchor="middle" font-family="monospace">${esc(v.designation)}</text>`;
    const loc = `<text x="${x.toFixed(1)}" y="${(y + 20).toFixed(1)}" fill="#337a33" font-size="9" text-anchor="middle" font-family="monospace">${esc(v.infomorph ? '(mesh)' : v.location)}</text>`;
    return halo + shape + label + loc;
  }).join('');

  const svg = `<svg class="dbg-graph" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet">
    <g>${edges.join('')}</g><g>${nodes}</g></svg>`;

  return `<p class="dbg-subhead">SATELLITE BACKBONE: ${sat}/5 — ${mode}</p>
    ${svg}
    <p class="dbg-note">
      <span style="color:#00ff41">━</span> physical (co-located / adjacent route) ·
      <span style="color:#00e5ff">─</span> mesh (computed from the satellite backbone) ·
      node colour = culture · <span style="color:#ff3333">◯</span> red halo = mesh-isolated ·
      <span style="color:#b060ff">◆</span> infomorph (bodiless, on the mesh).
      Watch the mesh links thin out as the satellite degrades.</p>`;
}

const TABS = {
  agents: { label: 'AGENTS', render: renderAgents },
  locations: { label: 'LOCATIONS', render: renderLocations },
  mesh: { label: 'CONNECTIVITY', render: renderMesh },
};
let activeTab = 'agents';

export function renderDebug() {
  const state = getState();
  const body = document.getElementById('debug-body');
  const tabBar = document.getElementById('debug-tabs');
  if (!body || !tabBar) return;
  tabBar.innerHTML = Object.entries(TABS).map(([k, t]) =>
    `<button class="dbg-tab${k === activeTab ? ' active' : ''}" data-tab="${k}">${t.label}</button>`).join('');
  body.innerHTML = state ? TABS[activeTab].render(state) : '<p class="dbg-note">No world yet.</p>';
}

let refreshTimer = null;

export function setupDebugView() {
  const overlay = document.getElementById('debug-overlay');
  const openBtn = document.getElementById('debug-btn');
  const closeBtn = document.getElementById('debug-close');
  const tabBar = document.getElementById('debug-tabs');
  if (!overlay || !openBtn) return;

  const open = () => {
    overlay.classList.remove('hidden');
    renderDebug();
    if (!refreshTimer) refreshTimer = setInterval(renderDebug, 1000);  // live while open
  };
  const close = () => {
    overlay.classList.add('hidden');
    if (refreshTimer) { clearInterval(refreshTimer); refreshTimer = null; }
  };

  openBtn.addEventListener('click', open);
  closeBtn.addEventListener('click', close);
  overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });
  tabBar.addEventListener('click', (e) => {
    const tab = e.target.dataset?.tab;
    if (tab && TABS[tab]) { activeTab = tab; renderDebug(); }
  });
}
