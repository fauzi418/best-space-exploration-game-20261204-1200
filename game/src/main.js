// Astra Surveyor — the game itself: state machine, loop, scanning, scoring,
// HUD wiring and the screenshot presets (?shot=start|play|end&seed=N).
import { CONFIG } from './config.js';
import { createWorld, planetPosition, surveyedCount, surveyTargets, totalTargets, updateWorld } from './world.js';
import { createShip, updateShip } from './physics.js';
import { createRenderer } from './render.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { pickSeed } from './random.js';

const params = new URLSearchParams(window.location.search);
const seed = pickSeed(params.get('seed'));
const shot = params.get('shot'); // start | play | end — screenshot presets

const canvas = document.getElementById('game');
const renderer = createRenderer(canvas);
const input = createInput(canvas);
const audio = createAudio();

const world = createWorld(seed);
const ship = createShip(world);
const camera = { x: ship.x, y: ship.y, zoom: 0.32 };

// Zoom: the whole system at 0.32; flying feels closer. Wheel zooms 0.2–0.9.
window.addEventListener('wheel', (event) => {
  if (state.screen !== 'playing') return;
  event.preventDefault();
  camera.zoom = Math.max(0.2, Math.min(0.9, camera.zoom * (event.deltaY < 0 ? 1.12 : 0.89)));
}, { passive: false });

const state = {
  screen: 'title', // title | playing | complete | over
  timeLeft: CONFIG.missionSeconds,
  data: 0, // survey data points: the score
  credits: 0,
  samples: 0,
  log: [], // {time, text} — the captain's log, newest first in the DOM
  scan: { active: false, target: null, elapsed: 0, duration: CONFIG.scan.holdSeconds, x: 0, y: 0 },
  particles: [],
  time: 0,
  endReason: '',
  endStats: null,
  warnedLowFuel: false,
  warnedLowTime: false,
};

// ---- DOM: HUD, log, overlays (all in index.html) ----
const $ = (id) => document.getElementById(id);
const hud = {
  fuel: $('hud-fuel'), fuelBar: $('hud-fuel-bar'),
  shield: $('hud-shield'), shieldBar: $('hud-shield-bar'),
  data: $('hud-data'), credits: $('hud-credits'),
  time: $('hud-time'), surveyed: $('hud-surveyed'),
  objective: $('hud-objective'), log: $('log-list'),
  banner: $('banner'), bannerText: $('banner-text'),
  title: $('screen-title'), end: $('screen-end'),
  endTitle: $('end-title'), endBody: $('end-body'), endStats: $('end-stats'),
  toast: $('toast'),
};
let bannerTimer = 0;
let toastTimer = 0;

function showBanner(text, seconds = 3.2) {
  hud.bannerText.textContent = text;
  hud.banner.classList.remove('hidden');
  bannerTimer = seconds;
}
function showToast(text, seconds = 2.6) {
  hud.toast.textContent = text;
  hud.toast.classList.remove('hidden');
  toastTimer = seconds;
}
function missionClock() {
  const t = Math.max(0, Math.ceil(state.timeLeft));
  const m = Math.floor(t / 60);
  const s = t % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}
function logEntry(text) {
  const stamp = missionClock();
  state.log.unshift({ time: stamp, text });
  if (state.log.length > 14) state.log.length = 14;
  hud.log.innerHTML = state.log
    .map((e) => `<li><span class="log-time">${e.time}</span> ${escapeHtml(e.text)}</li>`)
    .join('');
}
function escapeHtml(s) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function updateHud() {
  hud.fuel.textContent = `${Math.round(ship.fuel)}%`;
  hud.fuelBar.style.width = `${ship.fuel}%`;
  hud.fuelBar.classList.toggle('low', ship.fuel < 25);
  hud.shield.textContent = `${Math.round(ship.shield)}%`;
  hud.shieldBar.style.width = `${ship.shield}%`;
  hud.shieldBar.classList.toggle('low', ship.shield < 35);
  hud.data.textContent = String(state.data);
  hud.credits.textContent = String(state.credits);
  hud.time.textContent = missionClock();
  hud.time.classList.toggle('low', state.timeLeft < 60);
  const done = surveyedCount(world);
  const total = totalTargets(world);
  hud.surveyed.textContent = `${done} / ${total}`;
  hud.objective.textContent = done >= total
    ? 'Survey complete — return to Meridian Gate!'
    : `Survey ${total - done} more site${total - done === 1 ? '' : 's'} to complete the mission`;
}

// ---- Particles: thrust sparks and discovery bursts ----
function burst(x, y, color, count, speed) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = (0.3 + Math.random() * 0.7) * speed;
    state.particles.push({
      x, y,
      vx: Math.cos(a) * v, vy: Math.sin(a) * v,
      life: 0.7 + Math.random() * 0.6, maxLife: 1.3,
      size: 1.5 + Math.random() * 2.5, color,
    });
  }
}
function updateParticles(dt) {
  for (const pt of state.particles) {
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.life -= dt;
  }
  state.particles = state.particles.filter((pt) => pt.life > 0);
  // A few exhaust motes while thrusting.
  if (ship.thrusting && Math.random() < 0.6) {
    const back = ship.angle + Math.PI;
    state.particles.push({
      x: ship.x + Math.cos(back) * 16, y: ship.y + Math.sin(back) * 16,
      vx: Math.cos(back) * 60 + (Math.random() - 0.5) * 30,
      vy: Math.sin(back) * 60 + (Math.random() - 0.5) * 30,
      life: 0.5, maxLife: 0.5, size: 2, color: '#ffb454',
    });
  }
}

// ---- Scanning: hold E (or hold near a body) to survey it ----
function nearestUnsurveyedInRange() {
  let best = null;
  let bestDist = CONFIG.scan.range;
  for (const target of surveyTargets(world)) {
    if (target.surveyed) continue;
    const pos = target.orbitRadius !== undefined
      ? planetPosition(target, world.time)
      : { x: target.x, y: target.y };
    const d = Math.hypot(ship.x - pos.x, ship.y - pos.y) - (target.size || 12);
    if (d < bestDist) {
      bestDist = d;
      best = { target, pos };
    }
  }
  return best;
}

function startScan(found) {
  state.scan.active = true;
  state.scan.target = found.target;
  state.scan.elapsed = 0;
  state.scan.x = found.pos.x;
  state.scan.y = found.pos.y;
}

function finishScan() {
  const target = state.scan.target;
  target.surveyed = true;
  const isPlanet = target.orbitRadius !== undefined;
  const points = isPlanet ? CONFIG.scoring.planetSurvey : CONFIG.scoring.anomalySurvey;
  const hazardBonus = target.hazard ? CONFIG.scoring.hazardBonus : 0;
  state.data += points + hazardBonus;
  state.samples += 1;
  ship.fuel = Math.max(0, ship.fuel - CONFIG.ship.scanFuelCost);
  burst(state.scan.x, state.scan.y, '#7fd4ff', 26, 160);
  audio.scanDone();
  logEntry(`Surveyed ${target.name} — ${target.blurb}`);
  showToast(`✦ ${target.name} surveyed  +${points + hazardBonus} data`);
  const done = surveyedCount(world);
  const total = totalTargets(world);
  if (done >= total) {
    const timeBonus = Math.round(state.timeLeft) * CONFIG.scoring.timeBonusPerSecond;
    state.data += timeBonus;
    endMission(true, `Every site in the Veyra Reach is charted. Time bonus +${timeBonus} data.`);
  } else if (done === Math.ceil(total / 2)) {
    showBanner(`Half the Reach charted — ${done} of ${total} sites surveyed.`);
  }
  state.scan.active = false;
  state.scan.target = null;
}

function updateScan(dt) {
  const found = nearestUnsurveyedInRange();
  if (state.screen !== 'playing') {
    state.scan.active = false;
    return;
  }
  if (found) {
    // Scanning runs automatically in range — the hold itself is the
    // commitment. Keep it simple and readable.
    if (!state.scan.active || state.scan.target !== found.target) {
      if (!state.scan.active) audio.scanTick();
      startScan(found);
    }
    state.scan.elapsed += dt;
    state.scan.x = found.pos.x;
    state.scan.y = found.pos.y;
    if (Math.random() < dt * 3) audio.scanTick();
    if (state.scan.elapsed >= state.scan.duration) finishScan();
  } else {
    state.scan.active = false;
    state.scan.target = null;
  }
}

// ---- Station: refuel and sell samples ----
function updateStation(dt) {
  const d = Math.hypot(ship.x - world.station.x, ship.y - world.station.y);
  const docked = d < CONFIG.station.dockRange;
  if (!docked) return false;
  let changed = false;
  if (ship.fuel < CONFIG.ship.fuelCapacity) {
    ship.fuel = Math.min(CONFIG.ship.fuelCapacity, ship.fuel + CONFIG.station.refuelPerSecond * dt);
    changed = true;
    if (Math.random() < dt * 2) audio.refuel();
  }
  if (ship.shield < CONFIG.ship.shieldCapacity) {
    ship.shield = Math.min(CONFIG.ship.shieldCapacity, ship.shield + CONFIG.ship.shieldRegenPerSecond * 4 * dt);
    changed = true;
  }
  if (state.samples > 0) {
    const earned = state.samples * CONFIG.scoring.sampleValue;
    state.credits += earned;
    logEntry(`Sold ${state.samples} sample${state.samples === 1 ? '' : 's'} at Meridian Gate (+${earned} credits).`);
    showToast(`Sold samples  +${earned} credits`);
    state.samples = 0;
    changed = true;
  }
  return changed;
}

// ---- Hazards: lingering close to a hostile world drains the shield ----
function updateHazards(dt) {
  for (const planet of world.planets) {
    if (!planet.hazard || planet.surveyed) continue;
    const pos = planetPosition(planet, world.time);
    const d = Math.hypot(ship.x - pos.x, ship.y - pos.y) - planet.size;
    if (d < 120) {
      ship.shield = Math.max(0, ship.shield - planet.hazardDrain * dt);
      if (Math.random() < dt * 1.5) showToast(`⚠ ${planet.hazard} — shield draining`, 1.4);
    }
  }
  if (ship.shield <= 0) {
    endMission(false, 'Hull breached. The surveyor went dark among the rocks — rescue is on its way.');
  }
}

// ---- Mission end ----
function endMission(won, reason) {
  if (state.screen !== 'playing') return;
  state.screen = won ? 'complete' : 'over';
  state.endReason = reason;
  hud.banner.classList.add('hidden');
  hud.toast.classList.add('hidden');
  const done = surveyedCount(world);
  const total = totalTargets(world);
  state.endStats = { data: state.data, credits: state.credits, surveyed: done, total };
  hud.endTitle.textContent = won ? 'MISSION COMPLETE' : 'MISSION OVER';
  hud.endBody.textContent = reason;
  hud.endStats.innerHTML =
    `<div><b>${state.data}</b><span>survey data</span></div>` +
    `<div><b>${done} / ${total}</b><span>sites surveyed</span></div>` +
    `<div><b>${state.credits}</b><span>credits earned</span></div>` +
    `<div><b>${missionClock()}</b><span>time left</span></div>`;
  hud.end.classList.remove('hidden');
  if (won) audio.complete();
  else audio.warning();
  logEntry(won ? 'Mission complete. The Reach is charted.' : 'Mission over. ' + reason);
}

// ---- Flow ----
function startGame() {
  audio.unlock();
  hud.title.classList.add('hidden');
  hud.end.classList.add('hidden');
  state.screen = 'playing';
  state.timeLeft = CONFIG.missionSeconds;
  state.data = 0;
  state.credits = 0;
  state.samples = 0;
  state.log = [];
  hud.log.innerHTML = '';
  logEntry('Surveyor launched from Meridian Gate. Chart the Veyra Reach.');
  logEntry('Fly close to a world and hold still — the scanner does the rest.');
  showBanner('Survey all 11 sites before the clock runs out. Dock at Meridian Gate to refuel.');
}

function resetToTitle() {
  state.screen = 'title';
  hud.end.classList.add('hidden');
  hud.title.classList.remove('hidden');
}

// ---- Screenshot presets: real states of the real game ----
function applyShotPreset() {
  if (!shot) return;
  if (shot === 'start') {
    // Title screen over the live star map; the ship drifts near the gate.
    state.screen = 'title';
    camera.x = 500;
    camera.y = 300;
    camera.zoom = 0.24;
  } else if (shot === 'play') {
    startGame();
    // A mid-mission moment: three sites already charted, ship scanning a
    // fourth, fuel half spent, log full of finds.
    const order = [world.planets[1], world.planets[0], world.anomalies[0]];
    for (const t of order) {
      t.surveyed = true;
      state.data += 100;
    }
    state.samples = 2;
    state.credits = 50;
    state.timeLeft = 372;
    logEntry('Surveyed Verdant — Endless teal seas. Biosigns flicker in the shallows.');
    logEntry('Surveyed Cinder — Rivers of molten rock under a sulphur sky. Heat shields held.');
    logEntry('Surveyed Derelict Kestrel — A lost survey ship, adrift for decades. Her logs are intact.');
    const target = world.planets[2];
    const pos = planetPosition(target, world.time);
    ship.x = pos.x + 110;
    ship.y = pos.y - 70;
    ship.vx = -30;
    ship.vy = 20;
    ship.fuel = 54;
    ship.shield = 82;
    camera.zoom = 0.6;
    state.scan.active = true;
    state.scan.target = target;
    state.scan.elapsed = 0;
    state.scan.duration = CONFIG.scan.holdSeconds;
    state.scan.x = pos.x;
    state.scan.y = pos.y;
    showBanner('Scanning Dustfall…');
    updateHud();
  } else if (shot === 'end') {
    startGame();
    for (const t of surveyTargets(world)) t.surveyed = true;
    state.data = 1480;
    state.credits = 275;
    state.timeLeft = 214;
    logEntry('Surveyed Nyx — A world that never sees its sun. Quiet. Too quiet.');
    endMission(true, 'Every site in the Veyra Reach is charted. Time bonus +428 data.');
    updateHud();
  }
}

// ---- Main loop ----
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  state.time += dt;

  if (state.screen === 'title') {
    // The title screen lives over a slowly drifting view of the system.
    camera.x = 500 + Math.cos(state.time * 0.02) * 300;
    camera.y = 300 + Math.sin(state.time * 0.013) * 200;
    updateWorld(world, dt);
    if (input.takeConfirm() || input.takeClick()) {
      audio.click();
      startGame();
    }
  } else if (state.screen === 'playing') {
    state.timeLeft -= dt;
    updateWorld(world, dt);
    if (input.takeClick()) {
      // Click sets an autopilot destination (world coordinates).
      const rect = canvas.getBoundingClientRect();
      const sx = input.mouse.x;
      const sy = input.mouse.y;
      ship.navTarget = {
        x: camera.x + (sx - rect.width / 2) / camera.zoom,
        y: camera.y + (sy - rect.height / 2) / camera.zoom,
      };
      audio.click();
    }
    updateShip(ship, input, world, dt, () => audio.bump());
    updateScan(dt);
    updateStation(dt);
    updateHazards(dt);
    updateParticles(dt);

    // Warnings, once each.
    if (ship.fuel < 25 && !state.warnedLowFuel) {
      state.warnedLowFuel = true;
      showToast('⚠ Fuel low — dock at Meridian Gate to refuel', 3.5);
      audio.warning();
    }
    if (state.timeLeft < 60 && !state.warnedLowTime) {
      state.warnedLowTime = true;
      showToast('⚠ One minute left on the mission clock', 3.5);
      audio.warning();
    }
    if (state.timeLeft <= 0) {
      state.timeLeft = 0;
      const done = surveyedCount(world);
      endMission(false, done >= totalTargets(world)
        ? 'Every site charted — but the clock ran out on the way home.'
        : `The mission window closed with ${done} of ${totalTargets(world)} sites surveyed.`);
    }

    // Camera follows the ship, gently.
    camera.x += (ship.x - camera.x) * Math.min(1, dt * 3.2);
    camera.y += (ship.y - camera.y) * Math.min(1, dt * 3.2);
    if (bannerTimer > 0) {
      bannerTimer -= dt;
      if (bannerTimer <= 0) hud.banner.classList.add('hidden');
    }
    if (toastTimer > 0) {
      toastTimer -= dt;
      if (toastTimer <= 0) hud.toast.classList.add('hidden');
    }
    updateHud();
  } else {
    // complete / over: keep the world turning behind the panel.
    updateWorld(world, dt);
    updateParticles(dt);
    if (input.takeConfirm() || input.takeClick()) {
      // Restart from the end screen — but a click that just ended the
      // mission should not instantly restart; require the overlay button.
    }
  }

  renderer.render({ world, ship, camera, particles: state.particles, scan: state.scan, time: state.time });
  requestAnimationFrame(frame);
}

// Buttons on the overlays.
document.getElementById('start-button').addEventListener('click', () => {
  audio.unlock();
  audio.click();
  startGame();
});
document.getElementById('restart-button').addEventListener('click', () => {
  audio.click();
  // Fresh world, fresh ship, same seed family: a new sky each run.
  const fresh = createWorld((seed + 1) >>> 0);
  Object.assign(world, fresh);
  Object.assign(ship, createShip(world));
  camera.x = ship.x;
  camera.y = ship.y;
  camera.zoom = 0.32;
  state.warnedLowFuel = false;
  state.warnedLowTime = false;
  state.particles = [];
  startGame();
});
document.getElementById('title-button').addEventListener('click', () => {
  audio.click();
  resetToTitle();
});
document.getElementById('mute-button').addEventListener('click', (event) => {
  const muted = audio.toggleMute();
  event.target.textContent = muted ? '🔇 Sound off' : '🔊 Sound on';
});
window.addEventListener('keydown', (event) => {
  if (event.code === 'KeyM') {
    const muted = audio.toggleMute();
    document.getElementById('mute-button').textContent = muted ? '🔇 Sound off' : '🔊 Sound on';
  }
});

// Debug handle for automated play-testing (harmless in normal play).
window.__astra = { world, ship, state, camera, startGame };
updateHud();
applyShotPreset();
requestAnimationFrame(frame);
