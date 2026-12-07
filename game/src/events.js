// Astra Surveyor — deep-space events: the Solar System does not sit still while
// you chart it. A distress beacon begs a detour, a solar flare punishes
// the open sky, a meteor shower rewards the bold. One event at a time.
import { CONFIG } from './config.js';

const FIRST_EVENT_AT = 55; // seconds into the mission
const EVENT_GAP = 85; // seconds between events

export function createEventDirector() {
  return { nextAt: FIRST_EVENT_AT, active: null, elapsed: 0, fired: 0 };
}

// Advance the director. Returns an event descriptor when something
// starts or resolves this frame, so main.js can log and banner it:
// { type: 'start'|'rescued'|'expired'|'flare-hit', event }
export function updateEvents(director, ship, world, dt, missionElapsed) {
  const messages = [];
  if (!director.active && missionElapsed >= director.nextAt) {
    director.active = rollEvent(director.fired, ship, world);
    director.elapsed = 0;
    director.fired += 1;
    messages.push({ type: 'start', event: director.active });
  }
  const event = director.active;
  if (!event) return messages;
  director.elapsed += dt;

  if (event.kind === 'distress') {
    const d = Math.hypot(ship.x - event.x, ship.y - event.y);
    if (d < 170) {
      messages.push({ type: 'rescued', event });
      director.active = null;
      director.nextAt = missionElapsed + EVENT_GAP;
    } else if (director.elapsed > event.duration) {
      messages.push({ type: 'expired', event });
      director.active = null;
      director.nextAt = missionElapsed + EVENT_GAP;
    }
  } else if (event.kind === 'flare') {
    // The flare burns anyone caught in open space; a planet's shadow or
    // the station's dock shelters you. Checked once, at the strike.
    if (!event.struck && director.elapsed >= event.warnSeconds) {
      event.struck = true;
      const sheltered = isSheltered(ship, world);
      messages.push({ type: sheltered ? 'flare-sheltered' : 'flare-hit', event });
    }
    if (director.elapsed > event.duration) {
      director.active = null;
      director.nextAt = missionElapsed + EVENT_GAP;
    }
  } else if (event.kind === 'shower') {
    // Rich ore drifts through the belt: samples spawn near the ship.
    if (director.elapsed > event.duration) {
      messages.push({ type: 'expired', event });
      director.active = null;
      director.nextAt = missionElapsed + EVENT_GAP;
    }
  }
  return messages;
}

function rollEvent(index, ship, world) {
  const kinds = ['distress', 'flare', 'shower'];
  const kind = kinds[index % kinds.length];
  if (kind === 'distress') {
    // Somewhere worth the detour: 1400–2600 px from the ship, in bounds.
    const angle = Math.random() * Math.PI * 2;
    const dist = 1400 + Math.random() * 1200;
    let x = ship.x + Math.cos(angle) * dist;
    let y = ship.y + Math.sin(angle) * dist;
    const r = Math.hypot(x, y);
    if (r > CONFIG.worldRadius - 400) {
      x *= (CONFIG.worldRadius - 400) / r;
      y *= (CONFIG.worldRadius - 400) / r;
    }
    return {
      kind, x, y, active: true, duration: 75,
      rewardCredits: 120, rewardData: 80,
      banner: '⚠ Distress beacon in the asteroid belt — a freighter is venting air. Reach it in time!',
      log: 'Distress beacon picked up. Someone out there needs us.',
    };
  }
  if (kind === 'flare') {
    return {
      kind, active: true, duration: 26, warnSeconds: 12, struck: false,
      banner: '☀ Solar flare inbound — shelter behind a planet or dock at Gateway!',
      log: 'The Sun is flaring. Open sky will burn in twelve seconds.',
    };
  }
  return {
    kind, active: true, duration: 60,
    banner: '✦ Meteor shower in the asteroid belt — rich ore samples drifting free!',
    log: 'Meteor shower crossing the belt. Samples for the taking.',
  };
}

function isSheltered(ship, world) {
  const dockDist = Math.hypot(ship.x - world.station.x, ship.y - world.station.y);
  if (dockDist < CONFIG.station.dockRange) return true;
  // In a planet's shadow: close to the body, on the far side from the Sun.
  for (const planet of world.planets) {
    const angle = planet.angle + planet.direction * planet.speed * world.time;
    const px = Math.cos(angle) * planet.orbitRadius;
    const py = Math.sin(angle) * planet.orbitRadius;
    const d = Math.hypot(ship.x - px, ship.y - py);
    if (d > planet.size * 4.2) continue;
    const toShip = Math.atan2(ship.y - py, ship.x - px);
    const awayFromStar = Math.atan2(py, px);
    let diff = Math.abs(toShip - awayFromStar);
    if (diff > Math.PI) diff = Math.PI * 2 - diff;
    if (diff < 0.55) return true;
  }
  return false;
}
