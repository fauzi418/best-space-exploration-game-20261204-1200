// Astra Surveyor — flight physics: thrust and drift you can see.
// The ship has real inertia, the star and the big planets pull, and the
// autopilot (mouse click) steers toward a chosen point and brakes to stop.
import { CONFIG } from './config.js';
import { planetPosition } from './world.js';

export function createShip(world) {
  return {
    x: world.station.x + 90,
    y: world.station.y + 60,
    vx: 0,
    vy: 0,
    angle: -Math.PI / 2,
    fuel: CONFIG.ship.fuelCapacity,
    shield: CONFIG.ship.shieldCapacity,
    navTarget: null, // {x, y} set by a mouse click, cleared on arrival
    thrusting: false,
    thrustDir: 0,
    trail: [], // recent positions: the exhaust ribbon the renderer draws
  };
}

function applyGravity(ship, world, dt) {
  const bodies = [{ x: world.star.x, y: world.star.y, pull: CONFIG.gravity.starPull, min: 170 }];
  for (const planet of world.planets) {
    if (planet.size < 60) continue; // only the giant tugs noticeably
    const pos = planetPosition(planet, world.time);
    bodies.push({ x: pos.x, y: pos.y, pull: CONFIG.gravity.planetPull, min: planet.size + 30 });
  }
  for (const body of bodies) {
    const dx = body.x - ship.x;
    const dy = body.y - ship.y;
    const distSq = Math.max(dx * dx + dy * dy, body.min * body.min);
    const dist = Math.sqrt(distSq);
    const force = body.pull / distSq;
    ship.vx += (dx / dist) * force * dt;
    ship.vy += (dy / dist) * force * dt;
  }
}

export function updateShip(ship, input, world, dt, onBump, effects = {}) {
  const cfg = CONFIG.ship;
  const thrustMul = effects.thrustMul || 1;
  const fuelMul = effects.fuelMul || 1;
  ship.thrusting = false;

  let ax = 0;
  let ay = 0;
  if (input.isDown('up')) ay -= 1;
  if (input.isDown('down')) ay += 1;
  if (input.isDown('left')) ax -= 1;
  if (input.isDown('right')) ax += 1;

  // Mouse autopilot: thrust toward the clicked point, brake inside 60 px.
  if (ship.navTarget && ax === 0 && ay === 0) {
    const dx = ship.navTarget.x - ship.x;
    const dy = ship.navTarget.y - ship.y;
    const dist = Math.hypot(dx, dy);
    const speed = Math.hypot(ship.vx, ship.vy);
    if (dist < 60 && speed < 40) {
      ship.navTarget = null;
      ship.vx *= 0.9;
      ship.vy *= 0.9;
    } else if (dist > 30) {
      const want = Math.min(1, dist / 300); // ease off as we arrive
      ax = (dx / dist) * want;
      ay = (dy / dist) * want;
    }
  }

  const mag = Math.hypot(ax, ay);
  if (mag > 0.01 && ship.fuel > 0) {
    const nx = ax / Math.max(mag, 1);
    const ny = ay / Math.max(mag, 1);
    const power = Math.min(mag, 1);
    ship.vx += nx * cfg.thrust * thrustMul * power * dt;
    ship.vy += ny * cfg.thrust * thrustMul * power * dt;
    ship.fuel = Math.max(0, ship.fuel - cfg.thrustFuelPerSecond * fuelMul * power * dt);
    ship.thrusting = true;
    ship.thrustDir = Math.atan2(ny, nx);
  }

  if (input.isDown('brake')) {
    const damp = Math.max(0, 1 - 3.2 * dt);
    ship.vx *= damp;
    ship.vy *= damp;
    if (Math.hypot(ship.vx, ship.vy) < 4) {
      ship.vx = 0;
      ship.vy = 0;
    }
    ship.navTarget = null;
  }

  applyGravity(ship, world, dt);

  // Gentle drag keeps top speed honest without killing the drift feel.
  const drag = Math.max(0, 1 - cfg.drag * dt);
  ship.vx *= drag;
  ship.vy *= drag;

  const speed = Math.hypot(ship.vx, ship.vy);
  const topSpeed = cfg.maxSpeed * (0.75 + thrustMul * 0.35);
  if (speed > topSpeed) {
    ship.vx = (ship.vx / speed) * topSpeed;
    ship.vy = (ship.vy / speed) * topSpeed;
  }

  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;

  // Exhaust ribbon: sample the path while moving, fade it when still.
  if (speed > 30) {
    ship.trail.push({ x: ship.x, y: ship.y });
    if (ship.trail.length > 26) ship.trail.shift();
  } else if (ship.trail.length > 0) {
    ship.trail.shift();
  }

  // Face the direction of travel; idle keeps the last heading.
  if (speed > 12) ship.angle = Math.atan2(ship.vy, ship.vx);

  // The edge of charted space pushes back instead of ending the run.
  const dist = Math.hypot(ship.x, ship.y);
  const limit = CONFIG.worldRadius;
  if (dist > limit) {
    const nx = ship.x / dist;
    const ny = ship.y / dist;
    ship.x = nx * limit;
    ship.y = ny * limit;
    const outward = ship.vx * nx + ship.vy * ny;
    if (outward > 0) {
      ship.vx -= outward * nx * 1.6;
      ship.vy -= outward * ny * 1.6;
    }
    ship.navTarget = null;
  }

  // Collisions: planets and the star bounce the ship and cost shield.
  const solids = [{ x: world.star.x, y: world.star.y, r: world.star.radius }];
  for (const planet of world.planets) {
    const pos = planetPosition(planet, world.time);
    solids.push({ x: pos.x, y: pos.y, r: planet.size });
  }
  for (const body of solids) {
    const dx = ship.x - body.x;
    const dy = ship.y - body.y;
    const d = Math.hypot(dx, dy);
    const min = body.r + CONFIG.ship.radius;
    if (d < min && d > 0.01) {
      const nx = dx / d;
      const ny = dy / d;
      ship.x = body.x + nx * min;
      ship.y = body.y + ny * min;
      const into = ship.vx * nx + ship.vy * ny;
      if (into < 0) {
        ship.vx -= into * nx * 1.8;
        ship.vy -= into * ny * 1.8;
        if (into < -60) {
          ship.shield = Math.max(0, ship.shield - CONFIG.ship.collisionDamage);
          onBump();
        }
      }
    }
  }

  // Asteroid bumps: small, soft, and only in the belt.
  for (const rock of world.asteroids) {
    const dx = ship.x - rock.x;
    const dy = ship.y - rock.y;
    const d = Math.hypot(dx, dy);
    const min = rock.r + CONFIG.ship.radius - 2;
    if (d < min && d > 0.01) {
      const nx = dx / d;
      const ny = dy / d;
      ship.x = rock.x + nx * min;
      ship.y = rock.y + ny * min;
      const into = ship.vx * nx + ship.vy * ny;
      if (into < -40) {
        ship.vx -= into * nx * 1.6;
        ship.vy -= into * ny * 1.6;
        ship.shield = Math.max(0, ship.shield - 6);
        onBump();
      }
    }
  }
}
