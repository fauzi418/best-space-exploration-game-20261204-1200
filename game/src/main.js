// Astra Surveyor — the game itself: state machine, loop, scanning, scoring,
// HUD wiring and the screenshot presets (?shot=start|play|end&seed=N).
import { CONFIG } from './config.js';
import { createWorld, planetPosition, surveyedCount, surveyTargets, totalTargets, updateWorld } from './world.js';
import { createShip, updateShip } from './physics.js';
import { createRenderer } from './render.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { pickSeed } from './random.js';
import { createUpgrades, upgradeEffects, buyUpgrade, upgradePanelRows } from './upgrades.js';
import { createEventDirector, updateEvents } from './events.js';

const params = new URLSearchParams(window.location.search);
const seed = pickSeed(params.get('seed'));
const shot = params.get('shot'); // cover | play | map | end — screenshot presets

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
  upgrades: createUpgrades(),
  director: createEventDirector(),
  docked: false,
  elapsed: 0, // mission seconds flown, drives the event director
  oreTimer: 0, // meteor-shower sample spawner
};

// ---- DOM: HUD, log, overlays (all in index.html) ----
const $ = (id) => document.getElementById(id);
const hud = {
  fuel: $('hud-fuel'), fuelBar: $('hud-fuel-bar'),
  shield: $('hud-shield'), shieldBar: $('hud-shield-bar'),
  data: $('hud-data'), credits: $('hud-credits'), samples: $('hud-samples'),
  time: $('hud-time'), surveyed: $('hud-surveyed'),
  objective: $('hud-objective'), log: $('log-list'),
  manifest: $('manifest-list'),
  discovery: $('discovery'), discoveryName: $('discovery-name'),
  discoveryDetail: $('discovery-detail'), discoveryReward: $('discovery-reward'),
  upgradePanel: $('upgrade-panel'), upgradeRows: $('upgrade-rows'),
  banner: $('banner'), bannerText: $('banner-text'),
  title: $('screen-title'), end: $('screen-end'),
  endTitle: $('end-title'), endBody: $('end-body'), endStats: $('end-stats'),
  toast: $('toast'),
};
let bannerTimer = 0;
let toastTimer = 0;
let discoveryTimer = 0;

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
// A discovery lands: name, what it is, what it paid — centre screen.
function showDiscovery(name, detail, reward) {
  hud.discoveryName.textContent = name;
  hud.discoveryDetail.textContent = detail;
  hud.discoveryReward.textContent = reward;
  hud.discovery.classList.remove('hidden');
  discoveryTimer = 3.4;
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
  const effects = upgradeEffects(state.upgrades);
  hud.fuel.textContent = `${Math.round(ship.fuel)}%`;
  hud.fuelBar.style.width = `${ship.fuel}%`;
  hud.fuelBar.classList.toggle('low', ship.fuel < 25);
  hud.shield.textContent = `${Math.round(ship.shield)}`;
  hud.shieldBar.style.width = `${Math.min(100, (ship.shield / effects.shieldCapacity) * 100)}%`;
  hud.shieldBar.classList.toggle('low', ship.shield < 35);
  hud.data.textContent = String(state.data);
  hud.samples.textContent = String(state.samples);
  hud.credits.textContent = String(state.credits);
  hud.time.textContent = missionClock();
  hud.time.classList.toggle('low', state.timeLeft < 60);
  const done = surveyedCount(world);
  const total = totalTargets(world);
  hud.surveyed.textContent = `${done} / ${total}`;
  hud.objective.textContent = done >= total
    ? 'Survey complete — return to Gateway Station!'
    : `Survey ${total - done} more site${total - done === 1 ? '' : 's'} to complete the mission`;
  updateManifest();
}

// The manifest: every site in the Solar System, its colour, live distance,
// and a green tick once charted. The mission at a glance.
function updateManifest() {
  hud.manifest.innerHTML = surveyTargets(world).map((t) => {
    const pos = t.orbitRadius !== undefined
      ? planetPosition(t, world.time)
      : { x: t.x, y: t.y };
    const dist = Math.round(Math.hypot(ship.x - pos.x, ship.y - pos.y) / 10);
    const color = t.color || '#ffd66a';
    const mark = t.surveyed ? '✓' : (t.hazard ? '⚠' : '○');
    return `<li class="${t.surveyed ? 'done' : ''}"><span><span class="dot" style="background:${color}"></span>${mark} ${escapeHtml(t.name)}</span><span class="dist">${t.surveyed ? 'charted' : dist + ' km'}</span></li>`;
  }).join('');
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
  let bestDist = CONFIG.scan.range * upgradeEffects(state.upgrades).scanRangeMul;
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
  state.scan.duration = CONFIG.scan.holdSeconds * upgradeEffects(state.upgrades).scanSpeedMul;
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
  burst(state.scan.x, state.scan.y, '#7fd4ff', 46, 220);
  burst(state.scan.x, state.scan.y, '#ffd66a', 22, 130);
  audio.scanDone();
  logEntry(`Surveyed ${target.name} — ${target.blurb}`);
  showDiscovery(
    target.name,
    `${target.type}${target.hazard ? ' · ' + target.hazard + ' hazard braved' : ''} — ${target.blurb}`,
    `+${points + hazardBonus} data · +1 sample`,
  );
  const done = surveyedCount(world);
  const total = totalTargets(world);
  if (done >= total) {
    const timeBonus = Math.round(state.timeLeft) * CONFIG.scoring.timeBonusPerSecond;
    state.data += timeBonus;
    endMission(true, `Every site in the Solar System is charted. Time bonus +${timeBonus} data.`);
  } else if (done === Math.ceil(total / 2)) {
    showBanner(`Half the Solar System charted — ${done} of ${total} sites surveyed.`);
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

// ---- Station: refuel, sell samples, buy upgrades ----
function updateStation(dt) {
  const d = Math.hypot(ship.x - world.station.x, ship.y - world.station.y);
  const docked = d < CONFIG.station.dockRange;
  state.docked = docked;
  hud.upgradePanel.classList.toggle('hidden', !docked || state.screen !== 'playing');
  if (!docked) return false;
  hud.upgradeRows.innerHTML = upgradePanelRows(state.upgrades, state.credits)
    .map((row) => `<div class="row${row.afford ? ' afford' : ''}"><b>${row.key}</b>${escapeHtml(row.text)}</div>`)
    .join('');
  const effects = upgradeEffects(state.upgrades);
  let changed = false;
  if (ship.fuel < CONFIG.ship.fuelCapacity) {
    ship.fuel = Math.min(CONFIG.ship.fuelCapacity, ship.fuel + CONFIG.station.refuelPerSecond * dt);
    changed = true;
    if (Math.random() < dt * 2) audio.refuel();
  }
  if (ship.shield < effects.shieldCapacity) {
    ship.shield = Math.min(effects.shieldCapacity, ship.shield + CONFIG.ship.shieldRegenPerSecond * 4 * effects.shieldRegenMul * dt);
    changed = true;
  }
  if (state.samples > 0) {
    const earned = state.samples * CONFIG.scoring.sampleValue;
    state.credits += earned;
    logEntry(`Sold ${state.samples} sample${state.samples === 1 ? '' : 's'} at Gateway Station (+${earned} credits).`);
    showToast(`Sold samples  +${earned} credits — press 1 · 2 · 3 to upgrade`);
    state.samples = 0;
    changed = true;
  }
  return changed;
}

// Keys 1/2/3 while docked buy the next upgrade tier.
window.addEventListener('keydown', (event) => {
  if (state.screen !== 'playing' || !state.docked) return;
  const ids = { Digit1: 'engine', Digit2: 'shield', Digit3: 'scanner' };
  const id = ids[event.code];
  if (!id) return;
  const bought = buyUpgrade(state.upgrades, id, state.credits);
  if (bought) {
    state.credits -= bought.cost;
    logEntry(bought.text);
    showToast(`⚙ ${bought.text}`);
    audio.complete();
    burst(ship.x, ship.y, '#8fe3a8', 30, 150);
  } else {
    showToast('Not enough credits — sell more samples first.', 2);
    audio.warning();
  }
  updateHud();
});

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

// ---- Events: distress, flare, meteor shower ----
function handleEvents(dt) {
  const messages = updateEvents(state.director, ship, world, dt, state.elapsed);
  for (const msg of messages) {
    const event = msg.event;
    if (msg.type === 'start') {
      showBanner(event.banner, 4.5);
      logEntry(event.log);
      audio.warning();
    } else if (msg.type === 'rescued') {
      state.credits += event.rewardCredits;
      state.data += event.rewardData;
      burst(ship.x, ship.y, '#8fe3a8', 40, 180);
      showDiscovery('Freighter Rescued', 'Her crew waves from the airlock as you tow her clear.', `+${event.rewardCredits} credits · +${event.rewardData} data`);
      logEntry(`Rescued the freighter (+${event.rewardCredits} credits, +${event.rewardData} data).`);
      audio.complete();
    } else if (msg.type === 'flare-hit') {
      ship.shield = Math.max(0, ship.shield - 34);
      burst(ship.x, ship.y, '#ffb454', 36, 200);
      showToast('☀ Flare strike! Shield -34', 3.5);
      logEntry('Caught in the open by the flare. Shield scorched.');
      audio.bump();
      if (ship.shield <= 0) endMission(false, 'The flare took the surveyor. The Sun keeps its secrets.');
    } else if (msg.type === 'flare-sheltered') {
      showToast('☀ Flare passed — shelter held.', 3);
      logEntry('Rode out the flare in shadow. Not a scratch.');
      audio.scanDone();
    } else if (msg.type === 'expired' && event.kind === 'distress') {
      showToast('The distress beacon went silent…', 3.5);
      logEntry('The beacon faded before we reached it.');
    }
  }
  // Meteor shower: ore samples drift to a ship flying the belt.
  const active = state.director.active;
  if (active && active.kind === 'shower') {
    state.oreTimer -= dt;
    const inBelt = Math.hypot(ship.x, ship.y) > 1580 && Math.hypot(ship.x, ship.y) < 2020;
    if (inBelt && state.oreTimer <= 0) {
      state.oreTimer = 4;
      state.samples += 1;
      burst(ship.x, ship.y, '#ffd66a', 14, 110);
      showToast('✦ Scooped a rich ore sample (+1)', 2.2);
      audio.scanTick();
    }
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
  logEntry(won ? 'Mission complete. The Solar System is charted.' : 'Mission over. ' + reason);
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
  state.upgrades = createUpgrades();
  state.director = createEventDirector();
  state.elapsed = 0;
  state.docked = false;
  hud.discovery.classList.add('hidden');
  hud.upgradePanel.classList.add('hidden');
  state.log = [];
  hud.log.innerHTML = '';
  logEntry('Surveyor launched from Gateway Station. Chart the Solar System.');
  logEntry('Fly close to a world and hold still — the scanner does the rest.');
  showBanner('Survey all 11 sites before the clock runs out. Dock at Gateway Station to refuel.');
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
  } else if (shot === 'cover' || shot === 'play') {
    startGame();
    hud.banner.classList.add('hidden');
    bannerTimer = 0;
    // A mid-mission moment: sites charted, ship thrusting in to scan
    // Saturn's rings, log full of finds, manifest ticking over.
    const done = [world.planets[2], world.planets[0], world.planets[3], world.anomalies[0]];
    for (const t of done) {
      t.surveyed = true;
      state.data += 100;
    }
    state.samples = 3;
    state.credits = 125;
    state.timeLeft = 391;
    state.elapsed = 209;
    state.director.nextAt = 1e9; // presets stay clean: no event banner
    logEntry('Surveyed Earth — Blue oceans, green continents. Home never looked better.');
    logEntry('Surveyed Ceres — Largest rock in the asteroid belt, bright salt spots shining.');
    logEntry('Surveyed Mercury — Grey, cratered, baking beside the Sun. Heat shields held.');
    logEntry('Surveyed Mars — Rust deserts and white polar caps. Olympus Mons confirmed.');
    logEntry('Sold 2 samples at Gateway Station (+50 credits).');
    const target = shot === 'cover' ? world.planets[5] : world.planets[4];
    const pos = planetPosition(target, world.time);
    const off = shot === 'cover' ? { x: 175, y: -115 } : { x: 128, y: -84 };
    ship.x = pos.x + off.x;
    ship.y = pos.y + off.y;
    ship.vx = -150;
    ship.vy = 95;
    ship.angle = Math.atan2(ship.vy, ship.vx);
    ship.thrusting = true;
    ship.fuel = 63;
    ship.shield = 88;
    ship.trail = [];
    for (let i = 24; i >= 1; i--) {
      ship.trail.push({ x: ship.x - ship.vx * i * 0.045, y: ship.y - ship.vy * i * 0.045 });
    }
    camera.x = ship.x - 40;
    camera.y = ship.y + 20;
    camera.zoom = shot === 'cover' ? 0.72 : 0.95;
    state.scan.active = true;
    state.scan.target = target;
    state.scan.elapsed = CONFIG.scan.holdSeconds * 0.58;
    state.scan.duration = CONFIG.scan.holdSeconds;
    state.scan.x = pos.x;
    state.scan.y = pos.y;
    burst(pos.x, pos.y, '#7fd4ff', 30, 170);
    updateHud();
  } else if (shot === 'map') {
    startGame();
    // The whole Solar System on one chart, half of it surveyed.
    const done = [world.planets[0], world.planets[1], world.planets[2], world.planets[3], world.anomalies[0], world.anomalies[1]];
    for (const t of done) {
      t.surveyed = true;
      state.data += 100;
    }
    state.samples = 2;
    state.credits = 200;
    state.timeLeft = 298;
    state.elapsed = 302;
    state.director.nextAt = 1e9;
    logEntry('Surveyed Pluto — A tan dwarf world with a bright heart of nitrogen ice.');
    logEntry('Surveyed Mars — Rust deserts and white polar caps. Olympus Mons confirmed.');
    logEntry('Installed Ion Engine Mk 1 — +25% thrust, sips fuel (-60 credits).');
    state.upgrades.engine = 1;
    ship.x = 1500;
    ship.y = 900;
    ship.vx = 180;
    ship.vy = -60;
    ship.angle = Math.atan2(ship.vy, ship.vx);
    ship.thrusting = true;
    ship.fuel = 47;
    ship.shield = 76;
    camera.x = 0;
    camera.y = 0;
    camera.zoom = 0.105;
    showBanner('Half the Solar System charted — 6 of 11 sites surveyed.');
    updateHud();
  } else if (shot === 'end') {
    startGame();
    for (const t of surveyTargets(world)) t.surveyed = true;
    state.data = 1480;
    state.credits = 275;
    state.timeLeft = 214;
    logEntry('Surveyed Pluto — A tan dwarf world with a bright heart of nitrogen ice.');
    endMission(true, 'Every site in the Solar System is charted. Time bonus +428 data.');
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
    state.elapsed += dt;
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
    updateShip(ship, input, world, dt, () => audio.bump(), upgradeEffects(state.upgrades));
    // Shield slowly knits itself back together in open space.
    const effects = upgradeEffects(state.upgrades);
    if (ship.shield < effects.shieldCapacity) {
      ship.shield = Math.min(effects.shieldCapacity, ship.shield + CONFIG.ship.shieldRegenPerSecond * effects.shieldRegenMul * dt);
    }
    updateScan(dt);
    updateStation(dt);
    updateHazards(dt);
    handleEvents(dt);
    updateParticles(dt);

    // Warnings, once each.
    if (ship.fuel < 25 && !state.warnedLowFuel) {
      state.warnedLowFuel = true;
      showToast('⚠ Fuel low — dock at Gateway Station to refuel', 3.5);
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
    if (discoveryTimer > 0) {
      discoveryTimer -= dt;
      if (discoveryTimer <= 0) hud.discovery.classList.add('hidden');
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

  renderer.render({
    world, ship, camera, particles: state.particles, scan: state.scan,
    time: state.time, event: state.director.active, docked: state.docked,
  });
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
