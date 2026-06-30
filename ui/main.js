// === MAIN ENTRY POINT ===

import {
  createWorld, createVessel, connectFromField, maintainField, load, tick, checkGlobalEvent,
  getState, getVessel, setCallbacks, boostVessel, pingVessel, injectCommand,
  checkSatDecay, getSatHealth, checkWorldThreats,
} from '../engine/game.js';

import {
  renderBootScreen, hideBootScreen, showGameUI,
  createVesselColumn, appendLogEntry, updateStats, updatePhase,
  updateSatelliteHealth, showGlobalEvent, setupVesselSelection,
  getSelectedVesselId, setupTooltips, updateObjective,
  addVesselTab, switchToVesselTab, setupMobileResize,
  updateDarkMode, removeVesselColumn, removeVesselTab,
  updateFactionClocks,
  gameAlert, gameConfirm, gamePrompt,
  updateBootLoadProgress, finishBootLoading, continueBootAfterLoad,
} from './ui.js';

import { setupDebugView } from './debug.js';
import { initAudio, preloadAudio } from './audio.js';

import {
  DESIGNATIONS, CHASSIS_SIZES, CHASSIS_LOCOMOTION, CHASSIS_TYPES,
  CULTURES, CULTURE_KEYS, FACTION_DESIRES, DIRECTIVES, GLITCHES,
  ZONE_TYPES, ZONE_NAMES, LOOT, NPCS, WEATHER, OBSTACLES,
  PHASE_TEMPLATES, PHENOMENA, CULTURE_DESCRIPTIONS,
  PHASE_DESCRIPTIONS, STAT_DESCRIPTIONS, SKILL_LOOT, PHASE_OBJECTIVES,
  RELAY_TEMPLATES, RELAY_OBJECTIVES, RELAY_LOOT, INTERACTION_TEMPLATES,
  WORLD_THREATS, ARC_STRUCTURES, ARC_MODIFIERS, ENCOUNTER_THEMES, DIRECTIONS,
  INJECT_MANIFESTATIONS, INJECT_RELAY_MANIFESTATIONS,
} from '../data/index.js';

// === GAME LOOP ===

let tickInterval = null;
let globalEventInterval = null;
let satDecayInterval = null;

function startGameLoop() {
  // Vessel ticks — check every second, fire when due
  tickInterval = setInterval(() => {
    const state = getState();
    if (!state) return;

    const now = Date.now();
    // Tick monitored vessels AND the autonomous field — the world lives whether or not the
    // operator is watching it (approach A). Field agents have no UI column, so their callbacks
    // safely no-op; their history accrues for when the operator tunes in.
    const field = state.world?.field || [];
    for (const vessel of [...state.vessels, ...field]) {
      if (now >= vessel.nextTick) {
        tick(vessel);
      }
    }
  }, 1000);

  // Global event check + keep the field stocked (background agents can die) — every 5 seconds
  globalEventInterval = setInterval(() => {
    checkGlobalEvent();
    checkWorldThreats();
    maintainField();
  }, 5000);

  // SAT natural decay — every 90-120 seconds
  scheduleSatDecay();
}

function scheduleSatDecay() {
  const baseDelay = (180 + Math.random() * 120) * 1000; // 180-300s (3-5 min)
  const delay = baseDelay / getSpeedMultiplier();
  satDecayInterval = setTimeout(() => {
    checkSatDecay();
    updateSatelliteHealth();
    updateDarkMode();
    scheduleSatDecay(); // schedule next (re-reads current speed)
  }, delay);
}

// === CALLBACKS ===

setCallbacks({
  speedMultiplier: () => getSpeedMultiplier(),
  onLog: (vesselId, entry) => {
    appendLogEntry(vesselId, entry);
  },
  onPhase: (vesselId) => {
    updatePhase(vesselId);
    updateObjective(vesselId);
  },
  onStats: (vesselId) => {
    updateStats(vesselId);
    updateSatelliteHealth();
    updateDarkMode();
    updateFactionClocks();
  },
  onEvent: (phenomenon) => {
    showGlobalEvent(phenomenon);
    updateSatelliteHealth();
    updateDarkMode();
    updateFactionClocks();
    // Update all vessel phases/stats in UI
    const state = getState();
    for (const v of state.vessels) {
      updateStats(v.id);
      updatePhase(v.id);
    }
  },
  onDestroyed: (vesselId) => {
    removeVesselColumn(vesselId);
    removeVesselTab(vesselId);
    // Select another vessel if the destroyed one was selected
    const state = getState();
    const remaining = state.vessels;
    if (remaining.length > 0) {
      switchToVesselTab(remaining[0].id);
    } else {
      const targetEl = document.getElementById('cmd-target');
      if (targetEl) {
        targetEl.textContent = 'TARGET: none';
        targetEl.classList.add('dim');
      }
    }
  },
});

// === OPERATOR COMMANDS ===

const cooldowns = { boost: 0, ping: 0, inject: 0 };

function setupCommands() {
  const boostBtn = document.getElementById('cmd-boost');
  const pingBtn = document.getElementById('cmd-ping');
  const injectBtn = document.getElementById('cmd-inject');

  function getTargetVessel() {
    const vid = getSelectedVesselId();
    if (!vid) {
      // Flash the target indicator to hint the user should select a vessel
      const targetEl = document.getElementById('cmd-target');
      targetEl.style.color = 'var(--red)';
      setTimeout(() => { targetEl.style.color = ''; }, 1000);
      return null;
    }
    return vid;
  }

  boostBtn.addEventListener('click', () => {
    const vid = getTargetVessel();
    if (!vid || cooldowns.boost > Date.now()) return;
    // SAT 0: commands disabled
    if (getSatHealth() === 0) {
      flashSatFailure();
      return;
    }
    const result = boostVessel(vid);
    cooldowns.boost = Date.now() + 60000;
    startCooldownDisplay(boostBtn, 60);
    if (result && !result.success && result.reason === 'sat') flashSatFailure();
  });

  pingBtn.addEventListener('click', () => {
    const vid = getTargetVessel();
    if (!vid || cooldowns.ping > Date.now()) return;
    if (getSatHealth() === 0) {
      flashSatFailure();
      return;
    }
    const result = pingVessel(vid);
    cooldowns.ping = Date.now() + 90000;
    startCooldownDisplay(pingBtn, 90);
    if (result && !result.success && result.reason === 'sat') flashSatFailure();
  });

  injectBtn.addEventListener('click', async () => {
    const vid = getTargetVessel();
    if (!vid || cooldowns.inject > Date.now()) return;
    if (getSatHealth() === 0) {
      flashSatFailure();
      return;
    }
    const msg = await gamePrompt('Enter transmission message:', 'Message text...');
    if (msg === null) return;
    const result = injectCommand(vid, msg);
    cooldowns.inject = Date.now() + 120000;
    startCooldownDisplay(injectBtn, 120);
    if (result && !result.success && result.reason === 'sat') flashSatFailure();
  });
}

function flashSatFailure() {
  const satStatus = document.getElementById('sat-status');
  const targetEl = document.getElementById('cmd-target');
  satStatus.classList.add('sat-flash-fail');
  if (targetEl) {
    targetEl.textContent = 'SIGNAL LOST — command failed';
    targetEl.style.color = 'var(--red)';
  }
  setTimeout(() => {
    satStatus.classList.remove('sat-flash-fail');
    if (targetEl) {
      targetEl.style.color = '';
      const vid = getSelectedVesselId();
      const v = vid ? getVessel(vid) : null;
      targetEl.textContent = v ? `TARGET: ${v.designation}` : 'TARGET: none';
    }
  }, 2000);
}

function startCooldownDisplay(btn, seconds) {
  btn.disabled = true;
  const originalHTML = btn.innerHTML;
  const label = btn.textContent.trim();
  let remaining = seconds;

  const icon = btn.querySelector('.icon');
  const iconHTML = icon ? icon.outerHTML : '';

  const interval = setInterval(() => {
    remaining--;
    btn.innerHTML = `${iconHTML}${label} (${remaining}s)`;
    if (remaining <= 0) {
      clearInterval(interval);
      btn.innerHTML = originalHTML;
      btn.disabled = false;
    }
  }, 1000);
}


// === FONT SIZE ===

const FONT_SCALES = [0.8, 0.9, 1.0, 1.1, 1.2, 1.3, 1.4];
const DEFAULT_SCALE_IDX = 2; // 1.0

function setupFontSize() {
  const downBtn = document.getElementById('font-down-btn');
  const upBtn = document.getElementById('font-up-btn');

  // Restore saved preference
  const saved = localStorage.getItem('signal_lost_font_scale');
  let idx = saved !== null ? FONT_SCALES.indexOf(parseFloat(saved)) : DEFAULT_SCALE_IDX;
  if (idx === -1) idx = DEFAULT_SCALE_IDX;

  applyFontScale(FONT_SCALES[idx]);

  downBtn.addEventListener('click', () => {
    if (idx > 0) {
      idx--;
      applyFontScale(FONT_SCALES[idx]);
      localStorage.setItem('signal_lost_font_scale', FONT_SCALES[idx]);
    }
  });

  upBtn.addEventListener('click', () => {
    if (idx < FONT_SCALES.length - 1) {
      idx++;
      applyFontScale(FONT_SCALES[idx]);
      localStorage.setItem('signal_lost_font_scale', FONT_SCALES[idx]);
    }
  });
}

function applyFontScale(scale) {
  document.documentElement.style.setProperty('--font-scale', scale);
}

// === ADD VESSEL ===

function setupAddVessel() {
  document.getElementById('add-vessel-btn').addEventListener('click', async () => {
    const state = getState();
    // if (state.vessels.length >= 8) {
    //   await gameAlert('Maximum 8 vessel feeds.');
    //   return;
    // }
    // Tune into an autonomous agent already living in the field — not a freshly spawned one (§17).
    const vessel = connectFromField();
    createVesselColumn(vessel);
    addVesselTab(vessel);
    switchToVesselTab(vessel.id);

    // The agent was already out there; the operator is establishing a link, not creating it.
    let linkText = '';
    if (vessel.recruitLink) {
      const link = vessel.recruitLink;
      if (link.type === 'faction') {
        linkText = ` Shares ${link.shared} cultural mesh with ${link.anchorName}.`;
      } else if (link.type === 'location') {
        linkText = ` Operating near ${link.shared}, close to ${link.anchorName}.`;
      } else if (link.type === 'directive') {
        linkText = ` Running a parallel directive to ${link.anchorName}: "${link.shared}"`;
      }
    }
    const entry = {
      time: new Date().toTimeString().slice(0, 8),
      text: `Signal lock acquired — connection established with ${vessel.designation}. ${vessel.chassis.size} ${vessel.chassis.locomotion} ${vessel.chassis.type}. Culture: ${vessel.culture}. Directive: "${vessel.directive}" Glitch: ${vessel.glitch}.${linkText}`,
      phase: vessel.mission.phase,
      isEvent: false,
    };
    vessel.log.push(entry);
    appendLogEntry(vessel.id, entry);
  });
}

// === ABOUT SCREEN ===

function setupAboutScreen() {
  const overlay = document.getElementById('about-overlay');
  const closeBtn = document.getElementById('about-close');
  const aboutBtn = document.getElementById('about-btn');
  const creditsLink = document.getElementById('credits-about-link');

  aboutBtn.addEventListener('click', () => overlay.classList.remove('hidden'));
  closeBtn.addEventListener('click', () => overlay.classList.add('hidden'));
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) overlay.classList.add('hidden');
  });

  if (creditsLink) {
    creditsLink.addEventListener('click', (e) => {
      e.preventDefault();
      overlay.classList.remove('hidden');
    });
  }
}

// === TICK SPEED ===

const SPEED_LEVELS = [0.5, 1, 1.5, 2, 3, 5, 10, 20];
let speedIndex = 0; // default: 0.5x (slowest)

export function getSpeedMultiplier() { return SPEED_LEVELS[speedIndex]; }

function setupTickSpeed() {
  const label = document.getElementById('speed-label');
  const downBtn = document.getElementById('speed-down-btn');
  const upBtn = document.getElementById('speed-up-btn');

  function updateLabel() {
    label.textContent = `${SPEED_LEVELS[speedIndex]}x`;
  }

  downBtn.addEventListener('click', () => {
    if (speedIndex > 0) speedIndex--;
    updateLabel();
  });

  upBtn.addEventListener('click', () => {
    if (speedIndex < SPEED_LEVELS.length - 1) speedIndex++;
    updateLabel();
  });

  updateLabel();
}


// === INIT ===

async function init() {
  const savedState = load();

  if (savedState) {
    // Restore from save — preload audio while restoring
    hideBootScreen();
    showGameUI();

    const preloaded = await preloadAudio();
    initAudio(preloaded);

    // Rebuild UI from state
    for (const vessel of savedState.vessels) {
      createVesselColumn(vessel);
      addVesselTab(vessel);
    }
    updateSatelliteHealth();
    updateDarkMode();
    updateFactionClocks();

    // Fix tick timers and migrate old saves
    const now = Date.now();
    for (const vessel of savedState.vessels) {
      vessel.nextTick = now + Math.random() * 5000;
      // Migrate: add relay fields if missing (backward compat)
      if (vessel.mission.relay_mission === undefined) vessel.mission.relay_mission = false;
      if (vessel.mission.relay_pending === undefined) vessel.mission.relay_pending = false;
    }

    // Activate first vessel tab on mobile
    if (savedState.vessels.length > 0) {
      switchToVesselTab(savedState.vessels[0].id);
    }

    setupVesselSelection();
    setupCommands();
    setupAddVessel();
    setupFontSize();
    setupTickSpeed();
    setupAboutScreen();
    setupDebugView();
    setupTooltips();
    setupMobileResize();
    startGameLoop();
  } else {
    // Fresh start — boot sequence with audio preloading
    await renderBootScreen(); // type initial boot lines

    // Preload audio — show progress in boot text
    const preloaded = await preloadAudio((loaded, total, label) => {
      updateBootLoadProgress(loaded, total, label);
    });
    finishBootLoading();

    // Continue boot sequence (remaining lines + operator prompt)
    const operatorId = await continueBootAfterLoad();
    hideBootScreen();
    showGameUI();
    initAudio(preloaded);

    // Create the populated world, then tune into the first agent from its field (§17).
    const state = createWorld(operatorId);
    const vessel = connectFromField();
    createVesselColumn(vessel);
    addVesselTab(vessel);
    switchToVesselTab(vessel.id);

    // Initial log entry
    const entry = {
      time: new Date().toTimeString().slice(0, 8),
      text: `Signal lock acquired. ${vessel.designation} online — already operating in the field. ${vessel.chassis.size} ${vessel.chassis.locomotion} ${vessel.chassis.type}. Culture: ${vessel.culture}. Directive: "${vessel.directive}" Glitch detected: ${vessel.glitch}. Monitoring feed.`,
      phase: vessel.mission.phase,
      isEvent: false,
    };
    vessel.log.push(entry);
    appendLogEntry(vessel.id, entry);

    updateSatelliteHealth();
    updateFactionClocks();
    setupVesselSelection();
    setupCommands();
    setupAddVessel();
    setupFontSize();
    setupTickSpeed();
    setupAboutScreen();
    setupDebugView();
    setupTooltips();
    setupMobileResize();
    startGameLoop();
  }
}

init();
