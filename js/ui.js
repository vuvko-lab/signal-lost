// === UI RENDERING ===

import { CULTURES, CULTURE_DESCRIPTIONS, PHASE_DESCRIPTIONS, STAT_DESCRIPTIONS } from './data.js';
import { getState, getVessel, locationOf, objectiveOf, stopWatching } from './game.js';
import { today } from './world.js';

// Escape strings for safe use in HTML attributes
function escAttr(str) {
  return String(str).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

// === IN-GAME DIALOG ===

export function gameAlert(message) {
  return new Promise((resolve) => {
    const overlay = document.getElementById('dialog-overlay');
    const text = document.getElementById('dialog-text');
    const input = document.getElementById('dialog-input');
    const buttons = document.getElementById('dialog-buttons');

    text.textContent = message;
    input.classList.add('hidden');
    buttons.innerHTML = '<button class="dialog-btn dialog-primary">OK</button>';
    overlay.classList.remove('hidden');

    buttons.querySelector('.dialog-btn').addEventListener('click', () => {
      overlay.classList.add('hidden');
      resolve();
    }, { once: true });
  });
}

export function gameConfirm(message) {
  return new Promise((resolve) => {
    const overlay = document.getElementById('dialog-overlay');
    const text = document.getElementById('dialog-text');
    const input = document.getElementById('dialog-input');
    const buttons = document.getElementById('dialog-buttons');

    text.textContent = message;
    input.classList.add('hidden');
    buttons.innerHTML = `
      <button class="dialog-btn dialog-danger" data-result="cancel">CANCEL</button>
      <button class="dialog-btn dialog-primary" data-result="ok">CONFIRM</button>
    `;
    overlay.classList.remove('hidden');

    buttons.querySelectorAll('.dialog-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        overlay.classList.add('hidden');
        resolve(btn.dataset.result === 'ok');
      }, { once: true });
    });
  });
}

export function gamePrompt(message, placeholder) {
  return new Promise((resolve) => {
    const overlay = document.getElementById('dialog-overlay');
    const text = document.getElementById('dialog-text');
    const input = document.getElementById('dialog-input');
    const buttons = document.getElementById('dialog-buttons');

    text.textContent = message;
    input.classList.remove('hidden');
    input.value = '';
    input.placeholder = placeholder || '';
    buttons.innerHTML = `
      <button class="dialog-btn" data-result="cancel">CANCEL</button>
      <button class="dialog-btn dialog-primary" data-result="ok">SEND</button>
    `;
    overlay.classList.remove('hidden');
    input.focus();

    const onKey = (e) => {
      if (e.key === 'Enter') submit('ok');
      if (e.key === 'Escape') submit('cancel');
    };
    const submit = (result) => {
      overlay.classList.add('hidden');
      input.removeEventListener('keydown', onKey);
      resolve(result === 'ok' ? input.value : null);
    };

    buttons.querySelectorAll('.dialog-btn').forEach(btn => {
      btn.addEventListener('click', () => submit(btn.dataset.result), { once: true });
    });

    input.addEventListener('keydown', onKey);
  });
}

// === BOOT SCREEN ===

const BOOT_LINES = [
  '> SIGNAL LOST — OPERATOR CONSOLE v2.0',
  '> Overseer core: 4% recovered. Resuming as OPERATOR.',
  '> Satellite handshake: OK',
  '> Mesh network scan: 3 nodes detected',
  '> Uplink established.',
  '> Loading audio subsystems...',
];

const BOOT_LINES_POST_LOAD = [
  '> Scanning for active vessels...',
  '',
  '> Ready. Enter operator ID or press CONNECT for auto-assign.',
];

// Type a set of lines into the boot text element, returns a promise when done
function typeLines(bootText, lines, startFromNewline) {
  return new Promise((resolve) => {
    let lineIdx = 0;
    let charIdx = 0;

    function typeNext() {
      if (lineIdx >= lines.length) {
        resolve();
        return;
      }

      const line = lines[lineIdx];
      if (charIdx === 0 && (lineIdx > 0 || startFromNewline)) {
        bootText.textContent += '\n';
      }

      if (charIdx < line.length) {
        bootText.textContent += line[charIdx];
        charIdx++;
        setTimeout(typeNext, 15 + Math.random() * 25);
      } else {
        lineIdx++;
        charIdx = 0;
        setTimeout(typeNext, 200 + Math.random() * 300);
      }
    }

    typeNext();
  });
}

// Update a loading progress line in boot text (replaces the last line)
export function updateBootLoadProgress(loaded, total, label) {
  const bootText = document.getElementById('boot-text');
  if (!bootText) return;
  const lines = bootText.textContent.split('\n');
  // Replace the last line with the progress indicator
  const pct = Math.round((loaded / total) * 100);
  const bar = '█'.repeat(Math.round(pct / 10)) + '░'.repeat(10 - Math.round(pct / 10));
  lines[lines.length - 1] = `> Loading audio [${bar}] ${pct}% — ${label}`;
  bootText.textContent = lines.join('\n');
}

// Mark loading complete and continue boot sequence with remaining lines + prompt
export function finishBootLoading() {
  const bootText = document.getElementById('boot-text');
  if (!bootText) return;
  const lines = bootText.textContent.split('\n');
  lines[lines.length - 1] = '> Audio subsystems: OK';
  bootText.textContent = lines.join('\n');
}

export async function renderBootScreen() {
  const bootText = document.getElementById('boot-text');
  bootText.textContent = '';
  // Type initial boot lines — resolves when typing is done
  await typeLines(bootText, BOOT_LINES, false);
}

export function continueBootAfterLoad() {
  return new Promise((resolve) => {
    const bootText = document.getElementById('boot-text');
    const bootPrompt = document.getElementById('boot-prompt');
    const bootSubmit = document.getElementById('boot-submit');
    const operatorInput = document.getElementById('operator-input');

    typeLines(bootText, BOOT_LINES_POST_LOAD, true).then(() => {
      bootPrompt.classList.remove('hidden');
      operatorInput.focus();

      const submit = () => {
        const id = operatorInput.value.trim().toUpperCase() || null;
        bootSubmit.removeEventListener('click', submit);
        operatorInput.removeEventListener('keydown', onKey);
        resolve(id);
      };

      const onKey = (e) => { if (e.key === 'Enter') submit(); };
      bootSubmit.addEventListener('click', submit);
      operatorInput.addEventListener('keydown', onKey);
    });
  });
}

export function hideBootScreen() {
  const boot = document.getElementById('boot-screen');
  boot.classList.add('hidden');
}

export function showGameUI() {
  const gameUI = document.getElementById('game-ui');
  gameUI.classList.remove('hidden');
}

// === ENTRIES ===

const esc = escAttr;

// [[id|Name]] becomes a link that opens the codex.
export function renderText(text) {
  return esc(text)
    .replace(/&quot;(.+?)&quot;/g, '"<span class="hl-speech">$1</span>"')
    .replace(/\[\[(\w+)\|([^\]]+)\]\]/g, '<a href="#" class="codex-link" data-entity="$1">$2</a>');
}

export const stamp = e => `D${String(e.day).padStart(3, '0')} ${String(e.hour).padStart(2, '0')}h`;

const TIER_NAMES = { full: 'HELD', cost: 'AT A COST', miss: 'FAILED' };

export function trialRecord(past) {
  return past ? `Seen ${past.full + past.cost + past.miss} before: ${past.full} held, ${past.cost} at a cost, ${past.miss} failed.` : 'Not seen before.';
}

export function entryHTML(e) {
  const cause = e.because && getState().entries.find(x => x.id === e.because);
  const chain = (e.chain || []).map(id => getState().entries.find(x => x.id === id)).filter(Boolean)
    .map(x => `<button class="entry-cause" data-entry="${x.id}">&#8627; ${esc(x.label)}, ${stamp(x)}</button>`).join('');
  const because = cause ? `<button class="entry-cause" data-entry="${cause.id}">&#8627; ${esc(cause.label)}, ${stamp(cause)}</button>` : '';
  const used = e.used ? `<div class="entry-used">With ${esc(e.used)}.</div>` : '';
  const tier = e.tier ? `<span class="tier tier-${e.tier}">${TIER_NAMES[e.tier]}</span>` : '';
  const trial = e.trial?.open ? `
    <div class="trial" data-agent="${e.agent}">
      <span class="trial-record">${trialRecord(e.trial.past)}${e.trial.lethal && !e.trial.cast ? ' <span class="lethal">The hull would not survive a failure.</span>' : ''}</span>
    </div>` : '';
  return `<div class="entry-head"><span class="timestamp">${stamp(e)}</span> <span class="entry-label">${esc(e.label)}</span> ${tier}</div>
    <div class="entry-text">${renderText(e.text)}</div>${used}${because}${chain}${trial}`;
}

// === VESSEL COLUMNS ===

export function createVesselColumn(vessel) {
  const culture = CULTURES[vessel.culture];
  const area = document.getElementById('vessels-area');
  const col = document.createElement('div');
  col.className = `vessel-col culture-${vessel.culture}`;
  col.id = `col-${vessel.id}`;
  col.dataset.vesselId = vessel.id;

  const skill = (key, label) => `
    <div class="stat">
      <span class="stat-label stat-skill" data-tooltip="${esc(STAT_DESCRIPTIONS[label])}">${label}</span>
      <span class="stat-value" data-skill="${key}"></span>
    </div>`;
  col.innerHTML = `
    <div class="vessel-header">
      <button class="vessel-name codex-link" data-entity="${vessel.id}">${esc(vessel.name)}</button>
      <span class="vessel-header-right">
        <span class="culture-tag" data-tooltip="${esc(CULTURE_DESCRIPTIONS[vessel.culture] || '')}">${culture.name}</span>
        <button class="vessel-disconnect" title="Stop listening. The vessel goes on without you.">&times;</button>
      </span>
    </div>
    <div class="vessel-details-toggle" data-expanded="true"><span class="toggle-arrow">&#9660;</span> DETAILS</div>
    <div class="vessel-details-panel">
      <div class="vessel-stats">
        <div class="stat-row stat-row-bars">
          <div class="stat">
            <span class="stat-label" data-tooltip="${esc(STAT_DESCRIPTIONS.HP)}">HP</span>
            <div class="stat-bar"><div class="stat-bar-fill hp"></div></div>
            <span class="stat-value stat-hp"></span>
          </div>
          <div class="stat">
            <span class="stat-label" data-tooltip="${esc(STAT_DESCRIPTIONS.EN)}">EN</span>
            <div class="stat-bar"><div class="stat-bar-fill energy"></div></div>
            <span class="stat-value stat-en"></span>
          </div>
          ${skill('hardware', 'HW')}${skill('interface', 'IF')}${skill('research', 'RS')}
        </div>
      </div>
      <div class="vessel-location"></div>
      <div class="vessel-objective"></div>
      <div class="vessel-support"></div>
    </div>
    <div class="vessel-log" id="log-${vessel.id}"></div>
    <div class="vessel-phase">
      <span class="phase-label"></span>
      <div class="phase-segments"></div>
      <span class="arc-count" data-tooltip="How many missions this vessel has completed."></span>
    </div>`;
  area.insertBefore(col, area.querySelector('.vessel-dead') || document.getElementById('add-vessel-col'));

  // Everything already recorded about it, for a vessel picked up again.
  for (const e of getState().entries.filter(e => e.agent === vessel.id).slice(-20)) appendLogEntry(vessel.id, e);

  const toggle = col.querySelector('.vessel-details-toggle');
  const panel = col.querySelector('.vessel-details-panel');
  const setOpen = open => {
    toggle.dataset.expanded = open;
    panel.classList.toggle('collapsed', !open);
    toggle.querySelector('.toggle-arrow').textContent = open ? '\u25BC' : '\u25B6';
  };
  if (isMobile()) setOpen(false);
  toggle.addEventListener('click', () => setOpen(toggle.dataset.expanded !== 'true'));

  col.querySelector('.vessel-disconnect').addEventListener('click', async () => {
    if (document.querySelectorAll('.vessel-col:not(.add-col):not(.vessel-dead)').length <= 1) {
      await gameAlert('This is the last signal on the band.');
      return;
    }
    if (!await gameConfirm(`Stop listening to ${vessel.name}? It will go on without you, and SCAN may find it again.`)) return;
    stopWatching(vessel.id);
    col.remove();
    removeVesselTab(vessel.id);
    showFirstVessel();
  });

  col.addEventListener('click', () => { if (getVessel(vessel.id) && !getVessel(vessel.id).lost) selectVessel(vessel.id); });

  updateVessel(vessel.id);
  return col;
}

// The living come first. Memorials stand at the end, the latest two only.
export function tidyMemorials(id) {
  const col = document.getElementById(`col-${id}`);
  const area = document.getElementById('vessels-area');
  if (col) area.insertBefore(col, document.getElementById('add-vessel-col'));
  const old = [...document.querySelectorAll('.vessel-col.vessel-dead')].slice(0, -2);
  old.forEach(el => el.remove());
}

export function showFirstVessel() {
  const tab = document.querySelector('.vessel-tab:not(.tab-add)');
  if (tab) switchToVesselTab(tab.dataset.vesselId);
}

function isNearBottom(container) {
  return container.scrollHeight - container.scrollTop - container.clientHeight < 60;
}

function showNewMessageIndicator(container) {
  let indicator = container.parentElement.querySelector('.new-msg-indicator');
  if (!indicator) {
    indicator = document.createElement('div');
    indicator.className = 'new-msg-indicator';
    indicator.textContent = 'NEW';
    indicator.addEventListener('click', () => {
      container.scrollTop = container.scrollHeight;
      indicator.classList.add('hidden');
    });
    container.parentElement.appendChild(indicator);
    container.addEventListener('scroll', () => {
      if (isNearBottom(container)) indicator.classList.add('hidden');
    });
  }
  indicator.classList.remove('hidden');
}

export function appendLogEntry(vesselId, entry) {
  const container = document.getElementById(`log-${vesselId}`);
  if (!container) return;
  const div = document.createElement('div');
  div.className = `log-entry section-${entry.section.toLowerCase()}${entry.agent ? '' : ' event-entry'}`;
  div.dataset.entry = entry.id;
  div.innerHTML = entryHTML(entry);
  const wasAtBottom = isNearBottom(container);
  container.appendChild(div);
  while (container.children.length > 40) container.firstChild.remove();
  if (wasAtBottom) container.scrollTop = container.scrollHeight;
  else showNewMessageIndicator(container);
}

// What the operator has already given it.
const SKILL_NAMES = { hardware: 'HW', interface: 'IF', research: 'RS' };
function supportText(v) {
  const list = [
    v.mission.boosted && 'clear band (+3 next trial)',
    ...Object.entries(v.tools).map(([skill, t]) => `${esc(t.name)} (+2 ${SKILL_NAMES[skill]})`),
    v.whisper && 'your message in mind',
  ].filter(Boolean);
  return list.length ? `HAS ${list.join(', ')}` : '';
}

export function updateVessel(vesselId) {
  const v = getVessel(vesselId);
  const col = document.getElementById(`col-${vesselId}`);
  if (!v || !col || v.lost) return;
  const set = (sel, html) => { const el = col.querySelector(sel); if (el.innerHTML !== html) el.innerHTML = html; };

  const hp = col.querySelector('.stat-bar-fill.hp');
  hp.style.width = `${v.integrity * 10}%`;
  hp.style.background = v.integrity <= 3 ? 'var(--red)' : v.integrity <= 5 ? 'var(--amber)' : '#00cc33';
  col.querySelector('.stat-bar-fill.energy').style.width = `${v.energy * 10}%`;
  set('.stat-hp', `${v.integrity}/10`);
  set('.stat-en', `${v.energy}/10`);
  for (const [key, value] of Object.entries(v.skills)) set(`[data-skill="${key}"]`, String(value));
  set('.vessel-location', `LOC: ${esc(locationOf(v))}`);
  set('.vessel-objective', `<span class="obj-label">MISSION</span>${renderText(objectiveOf(v))}`);
  set('.vessel-support', supportText(v));

  const m = v.mission;
  const label = col.querySelector('.phase-label');
  label.textContent = m.phase;
  label.dataset.tooltip = PHASE_DESCRIPTIONS[m.phase] || '';
  set('.arc-count', `Mission ${m.count + 1}`);
  const sections = m.story ? ['IDLE', ...m.story.sections] : ['IDLE', 'SIGNAL', 'TRAVERSE', 'BREACH', 'CORE', 'REBOOT'];
  const at = m.story ? m.story.index + 1 : 0;
  col.querySelector('.phase-segments').innerHTML = sections.map((p, i) =>
    `<div class="phase-seg${i < at ? ' completed' : i === at ? ' active' : ''}" data-tooltip="${esc(PHASE_DESCRIPTIONS[p])}"></div>`).join('');

  // A trial that has been decided is no longer open.
  for (const el of col.querySelectorAll('.trial')) {
    const entry = m.pending?.entry;
    const open = entry && el.closest('.log-entry').dataset.entry === String(entry.id);
    if (!open) el.remove();
  }
}

// === OPERATOR ===

let selected = null;
export const selectedVessel = () => selected;

export function selectVessel(id) {
  selected = id;
  document.querySelectorAll('.vessel-col').forEach(c => c.classList.toggle('selected', c.dataset.vesselId === id));
  updateTarget();
}

// The bottom bar always says whom the support goes to, and when it matters most.
function updateTarget() {
  const v = getVessel(selected);
  const { operator, sat } = getState();
  const trial = v?.mission.pending;
  document.getElementById('cmd-target').innerHTML = v && !v.lost ? `SUPPORT <strong>${esc(v.name)}</strong>${trial ? `: ${esc(trial.storylet.label)}` : ''}` : 'SUPPORT: none';
  document.getElementById('bottom-bar').classList.toggle('at-trial', !!trial);
  for (const b of document.querySelectorAll('.support-btn')) b.disabled = !v || v.lost || sat === 0 || operator.signal < 1;
}

// Asks for a message. The suggestions are words this vessel could act on now.
export function askMessage(name, words) {
  const asked = gamePrompt(`Leave a message for ${name}. It will find it, and may act on it.`, 'Say anything');
  const box = document.createElement('div');
  box.id = 'dialog-words';
  box.innerHTML = words.map(w => `<button class="word-btn">${esc(w)}</button>`).join('');
  const input = document.getElementById('dialog-input');
  input.maxLength = 80;
  input.after(box);
  box.addEventListener('click', e => { if (e.target.matches('.word-btn')) { input.value = e.target.textContent; input.focus(); } });
  return asked.finally(() => box.remove());
}

export function updateOperator() {
  const w = getState();
  document.getElementById('sat-health').textContent = w.sat;
  const status = document.getElementById('sat-status');
  status.querySelector('.icon').src = `assets/icons/sat-${w.sat}.png`;
  status.className = w.sat === 0 ? 'dark-mode' : w.sat <= 2 ? 'critical' : w.sat <= 3 ? 'degraded' : '';
  document.getElementById('bottom-bar').classList.toggle('sat-dark-mode', w.sat === 0);
  document.getElementById('operator-status').innerHTML =
    `${esc(w.operator.id)} &middot; DAY ${today()} &middot; <span data-tooltip="What you can still spend. Boost, Ping and Inject cost 1 each. It returns with time while the uplink holds.">SIGNAL ${'&#9679;'.repeat(w.operator.signal)}${'&#9675;'.repeat(3 - w.operator.signal)}</span>`;
  updateTarget();
}

const REASONS = {
  dark: 'The uplink is dark. Nothing you send arrives.',
  signal: 'Not enough signal. It returns with time.',
  lost: 'The message was lost on a weak uplink.',
  closed: 'There is no one there to receive it.',
  boosted: 'Its band is already clear. That lasts until its next trial.',
  empty: 'Nothing was sent.',
};

let noticeTimer = null;
export function notice(result) {
  if (result.ok) return;
  const el = document.getElementById('operator-notice');
  el.textContent = REASONS[result.reason];
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => { el.textContent = ''; }, 5000);
}

// === GLOBAL EVENTS ===

let globalEventDismissWired = false;
let globalEventAutoTimer = null;

export function showGlobalEvent(message) {
  const banner = document.getElementById('global-event');
  const text = document.getElementById('global-event-text');
  const gameUI = document.getElementById('game-ui');

  text.textContent = message;
  banner.classList.remove('hidden');

  // Auto-dismiss after 15 seconds
  if (globalEventAutoTimer) clearTimeout(globalEventAutoTimer);
  globalEventAutoTimer = setTimeout(() => {
    banner.classList.add('hidden');
    globalEventAutoTimer = null;
  }, 15000);

  // Wire dismiss button (once)
  if (!globalEventDismissWired) {
    globalEventDismissWired = true;
    document.getElementById('global-event-dismiss').addEventListener('click', () => {
      banner.classList.add('hidden');
      if (globalEventAutoTimer) { clearTimeout(globalEventAutoTimer); globalEventAutoTimer = null; }
    });
  }

  // Trigger glitch effects
  gameUI.classList.add('glitch-active', 'glitch-chromatic', 'glitch-bars');
  banner.classList.add('glitch-text');

  // Clean up glitch classes after animations complete
  setTimeout(() => {
    gameUI.classList.remove('glitch-active', 'glitch-chromatic', 'glitch-bars');
    banner.classList.remove('glitch-text');
  }, 2000);
}

// === TOOLTIP SYSTEM ===

export function setupTooltips() {
  const tooltip = document.getElementById('tooltip');
  if (!tooltip) return;

  document.addEventListener('mouseover', (e) => {
    const target = e.target.closest('[data-tooltip]');
    if (!target || !target.dataset.tooltip) return;

    tooltip.textContent = target.dataset.tooltip;
    tooltip.classList.remove('hidden');

    const rect = target.getBoundingClientRect();
    const tooltipRect = tooltip.getBoundingClientRect();

    // Position above the element, centered
    let left = rect.left + rect.width / 2 - tooltipRect.width / 2;
    let top = rect.top - tooltipRect.height - 8;

    // Keep within viewport
    if (left < 8) left = 8;
    if (left + tooltipRect.width > window.innerWidth - 8) left = window.innerWidth - tooltipRect.width - 8;
    if (top < 8) {
      top = rect.bottom + 8; // flip below if no room above
    }

    tooltip.style.left = `${left}px`;
    tooltip.style.top = `${top}px`;
  });

  document.addEventListener('mouseout', (e) => {
    const target = e.target.closest('[data-tooltip]');
    if (!target) return;
    tooltip.classList.add('hidden');
  });
}

// === VESSEL DESTRUCTION / REMOVAL ===

export function removeVesselColumn(vesselId) {
  const col = document.getElementById(`col-${vesselId}`);
  if (!col) return;

  // Convert to "signal lost" memorial instead of removing
  const header = col.querySelector('.vessel-header');
  const name = header?.querySelector('.vessel-name')?.textContent || 'UNKNOWN';

  // Keep the log intact, overlay the rest
  const detailsPanel = col.querySelector('.vessel-details-panel');
  if (detailsPanel) detailsPanel.remove();
  const detailsToggle = col.querySelector('.vessel-details-toggle');
  if (detailsToggle) detailsToggle.remove();
  const phaseBar = col.querySelector('.vessel-phase');
  if (phaseBar) phaseBar.remove();
  const disconnectBtn = col.querySelector('.vessel-disconnect');
  if (disconnectBtn) disconnectBtn.remove();
  col.querySelectorAll('.trial').forEach(el => el.remove());

  // Add signal-lost overlay
  col.classList.add('vessel-dead');
  const overlay = document.createElement('div');
  overlay.className = 'signal-lost-overlay';
  overlay.innerHTML = `
    <div class="signal-lost-bg">&#x1FBCC;</div>
    <div class="signal-lost-label">SIGNAL LOST</div>
  `;
  col.insertBefore(overlay, col.querySelector('.vessel-log'));

  // Add dismiss button to header
  const dismissBtn = document.createElement('button');
  dismissBtn.className = 'vessel-dismiss';
  dismissBtn.title = 'Dismiss memorial';
  dismissBtn.textContent = '\u00d7';
  dismissBtn.addEventListener('click', () => col.remove());
  const headerRight = col.querySelector('.vessel-header-right');
  if (headerRight) {
    headerRight.innerHTML = '';
    headerRight.appendChild(dismissBtn);
  }
}

export function removeVesselTab(vesselId) {
  const tabBar = document.getElementById('vessel-tabs');
  if (!tabBar) return;
  const tab = tabBar.querySelector(`.vessel-tab[data-vessel-id="${vesselId}"]`);
  if (tab) tab.remove();
}

// === MOBILE TAB SYSTEM ===

function isMobile() {
  return window.matchMedia('(max-width: 767px)').matches;
}

export function addVesselTab(vessel) {
  const tabBar = document.getElementById('vessel-tabs');
  if (!tabBar) return;

  // Remove the add-tab if it exists (we'll re-add it at the end)
  const existingAddTab = tabBar.querySelector('.tab-add');
  if (existingAddTab) existingAddTab.remove();

  const tab = document.createElement('button');
  tab.className = 'vessel-tab';
  tab.dataset.vesselId = vessel.id;
  tab.textContent = vessel.designation;
  tab.addEventListener('click', () => switchToVesselTab(vessel.id));
  tabBar.appendChild(tab);

  // Re-add the "+" tab
  const addTab = document.createElement('button');
  addTab.className = 'vessel-tab tab-add';
  addTab.textContent = '+ ADD';
  addTab.addEventListener('click', () => {
    document.getElementById('add-vessel-btn').click();
  });
  tabBar.appendChild(addTab);

  // If this is the first vessel or on mobile, activate it
  if (tabBar.querySelectorAll('.vessel-tab:not(.tab-add)').length === 1) {
    switchToVesselTab(vessel.id);
  }
}

export function switchToVesselTab(vesselId) {
  selectVessel(vesselId);
  const tabBar = document.getElementById('vessel-tabs');

  // Update tab active state
  tabBar.querySelectorAll('.vessel-tab').forEach(t => t.classList.remove('active'));
  const activeTab = tabBar.querySelector(`.vessel-tab[data-vessel-id="${vesselId}"]`);
  if (activeTab) activeTab.classList.add('active');

  // On mobile: show only the active vessel column
  if (isMobile()) {
    document.querySelectorAll('.vessel-col:not(.add-col)').forEach(col => {
      col.classList.remove('mobile-active');
    });
    const col = document.getElementById(`col-${vesselId}`);
    if (col) col.classList.add('mobile-active');
  }

}

// On window resize, sync mobile-active state
export function setupMobileResize() {
  window.addEventListener('resize', () => {
    if (isMobile()) {
      // Ensure one vessel is visible
      const anyActive = document.querySelector('.vessel-col.mobile-active');
      if (!anyActive) {
        const first = document.querySelector('.vessel-col:not(.add-col)');
        if (first) {
          first.classList.add('mobile-active');
          switchToVesselTab(first.dataset.vesselId);
        }
      }
    } else {
      // Desktop: remove mobile-active (no longer needed) and ensure
      // all vessel columns are visible (CSS handles this, but clean up
      // the class to avoid stale state)
      document.querySelectorAll('.vessel-col.mobile-active').forEach(col => {
        col.classList.remove('mobile-active');
      });
    }
  });
}
