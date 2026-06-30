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

function renderMesh(state) {
  const sat = state.world.satellite_health ?? 0;
  const mode = sat <= 0 ? 'DARK (no mesh)' : sat >= 4 ? 'GLOBAL (full backbone)' : 'REGIONAL (partitioned by zone type)';
  const agents = allAgents(state).map(a => a.v);
  const rows = agents.map(v => {
    const access = meshAccess(state.world, v);
    const meshPeers = agents.filter(o => o !== v && meshReachable(state.world, v, o)).map(o => o.designation);
    const physPeers = agents.filter(o => o !== v && !o.infomorph && !v.infomorph && physicallyReachable(state.world, v.location, o.location)).map(o => o.designation);
    return `<tr class="${access ? '' : 'dbg-isolated'}">
      <td>${esc(v.designation)}</td>
      <td>${v.infomorph ? 'infomorph' : esc(v.location)}</td>
      <td>${access ? '✓' : '✗ dark'}</td>
      <td class="dbg-names">${esc(meshPeers.join(', ') || '—')}</td>
      <td class="dbg-names">${esc(physPeers.join(', ') || '—')}</td>
    </tr>`;
  }).join('');
  const infomorphs = agents.filter(v => v.infomorph).map(v => v.designation);
  return `<p class="dbg-subhead">SATELLITE BACKBONE: ${sat}/5 — ${mode}</p>
    <table class="dbg-table">
      <thead><tr><th>AGENT</th><th>NODE</th><th>MESH</th><th>MESH-REACHABLE</th><th>PHYSICALLY-REACHABLE</th></tr></thead>
      <tbody>${rows}</tbody></table>
    <p class="dbg-note">Infomorphs (bodiless, on the mesh): ${infomorphs.length ? esc(infomorphs.join(', ')) : 'none'}.
      Mesh reachability is computed from the satellite backbone; physical from traversed/adjacent routes.</p>`;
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
