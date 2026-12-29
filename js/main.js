// === MAIN ENTRY POINT ===

import {
  createWorld, getVessels, tick, worldTick, scan, decaySat, setCallbacks,
  boost, ping, inject, wordsFor, listen, getVessel,
} from './game.js';
import {
  renderBootScreen, hideBootScreen, showGameUI, continueBootAfterLoad, updateBootLoadProgress, finishBootLoading,
  createVesselColumn, removeVesselColumn, tidyMemorials, addVesselTab, removeVesselTab, switchToVesselTab, showFirstVessel,
  appendLogEntry, updateVessel, updateOperator, showGlobalEvent, setupTooltips, setupMobileResize, gameAlert, notice, selectedVessel, askMessage,
} from './ui.js';
import { setupCodex, refreshCodex, closeCodex } from './codex.js';
import { initAudio, preloadAudio } from './audio.js';

// === GAME LOOP ===

function startGameLoop() {
  setInterval(() => {
    const now = Date.now();
    for (const vessel of getVessels()) if (now >= vessel.nextTick) tick(vessel);
    worldTick();
  }, 1000);
  scheduleSatDecay();
}

function scheduleSatDecay() {
  const delay = (360 + Math.random() * 180) * 1000 / getSpeedMultiplier();
  setTimeout(() => { decaySat(); scheduleSatDecay(); }, delay);
}

// === EVENTS FROM THE GAME ===

// A vessel hears its own entries, its faction's, and the world's.
function deliver(entries) {
  for (const e of entries) {
    if (e.agent) appendLogEntry(e.agent, e);
    else for (const v of getVessels()) if (v.watched && (e.section === 'WORLD' || e.faction === v.culture)) appendLogEntry(v.id, e);
    if (e.section === 'WORLD') showGlobalEvent(e.text.replace(/\[\[\w+\|([^\]]+)\]\]/g, '$1'));
  }
}

function refresh() {
  for (const v of getVessels()) updateVessel(v.id);
  updateOperator();
  refreshCodex();
}

function watch({ agent, entries }) {
  createVesselColumn(agent); // draws everything already recorded, `entries` included
  addVesselTab(agent);
  return entries;
}

setCallbacks({
  speedMultiplier: () => getSpeedMultiplier(),
  onEntries: deliver,
  onChange: refresh,
  onArrival: watch,
  onLost: id => {
    removeVesselColumn(id);
    tidyMemorials(id);
    removeVesselTab(id);
    if (selectedVessel() === id) showFirstVessel();
  },
});

// === OPERATOR ===

function pickUp(found) {
  if (!found) return false;
  watch(found);
  switchToVesselTab(found.agent.id);
  refresh();
  return true;
}

function setupOperator() {
  document.addEventListener('click', e => {
    const listenTo = e.target.closest('[data-listen]')?.dataset.listen;
    if (listenTo) { closeCodex(); return pickUp(listen(listenTo)); }
  });
  document.getElementById('cmd-boost').addEventListener('click', () => notice(boost(selectedVessel())));
  document.getElementById('cmd-ping').addEventListener('click', () => notice(ping(selectedVessel())));
  document.getElementById('cmd-inject').addEventListener('click', async () => {
    const id = selectedVessel(); // the one it was meant for, whatever is selected by the time it is sent
    const message = await askMessage(getVessel(id).name, wordsFor(id));
    if (message) notice(inject(id, message));
  });
  document.getElementById('add-vessel-btn').addEventListener('click', async () => {
    if (!pickUp(scan())) await gameAlert('Nothing else is transmitting.');
  });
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
let speedIndex = 1; // default: 1x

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

// ?seed=123 replays a world, up to the moment the operator interferes.
const seedParam = new URLSearchParams(location.search).get('seed');

async function init() {
  // Worlds are never stored. This clears what the jam version left behind.
  localStorage.removeItem('signal_lost_save');

  await renderBootScreen();
  const preloaded = await preloadAudio(updateBootLoadProgress);
  finishBootLoading();
  const operatorId = await continueBootAfterLoad();
  hideBootScreen();
  showGameUI();
  initAudio(preloaded);

  createWorld(operatorId, seedParam ? Number(seedParam) || 1 : undefined);
  // Others are already out there. Tune in to two of them.
  watch(scan());
  watch(scan());
  showFirstVessel();

  setupCodex();
  setupOperator();
  setupFontSize();
  setupTickSpeed();
  setupAboutScreen();
  setupTooltips();
  setupMobileResize();
  refresh();
  startGameLoop();
}

init();
