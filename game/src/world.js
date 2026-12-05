// Astra Surveyor — the world: one star, eight orbiting planets, three
// anomalies, an asteroid belt, and Meridian Gate station where the surveyor
// starts, refuels and sells samples.
import { ANOMALIES, CONFIG, PLANETS } from './config.js';
import { mulberry32 } from './random.js';

export function createWorld(seed) {
  const random = mulberry32(seed);
  const star = { x: 0, y: 0, radius: 150 };

  const planets = PLANETS.map((def, i) => ({
    ...def,
    angle: random() * Math.PI * 2,
    // Planets share one slow orbital direction; each keeps its own phase.
    direction: 1,
    surveyed: false,
    index: i,
    moons: def.name === 'Thistledown' ? 2 : random() < 0.5 ? 1 : 0,
  }));

  const anomalies = ANOMALIES.map((def) => ({
    ...def,
    surveyed: false,
    pulse: random() * Math.PI * 2,
  }));

  // The belt: drifting rocks between Ferrum and Nyx.
  const asteroids = [];
  for (let i = 0; i < 90; i++) {
    const angle = random() * Math.PI * 2;
    const radius = 3100 + random() * 700;
    asteroids.push({
      x: Math.cos(angle) * radius,
      y: Math.sin(angle) * radius,
      r: 6 + random() * 16,
      vx: (random() - 0.5) * 14,
      vy: (random() - 0.5) * 14,
      spin: (random() - 0.5) * 0.6,
      rot: random() * Math.PI * 2,
      shade: 0.55 + random() * 0.4,
    });
  }

  // Background stars in three parallax layers, fixed in world space.
  const stars = [];
  for (let layer = 0; layer < 3; layer++) {
    for (let i = 0; i < 260 - layer * 60; i++) {
      const angle = random() * Math.PI * 2;
      const radius = Math.sqrt(random()) * (CONFIG.worldRadius + 800);
      stars.push({
        x: Math.cos(angle) * radius,
        y: Math.sin(angle) * radius,
        r: 0.6 + random() * (1.6 - layer * 0.4),
        twinkle: random() * Math.PI * 2,
        layer,
      });
    }
  }

  const station = {
    name: 'Meridian Gate',
    type: 'Home station',
    x: 420,
    y: 260,
    radius: 26,
    surveyed: true, // home is already known; it is not a survey target
  };

  return { seed, star, planets, anomalies, asteroids, stars, station, time: 0 };
}

export function planetPosition(planet, time) {
  const angle = planet.angle + planet.direction * planet.speed * time;
  return {
    x: Math.cos(angle) * planet.orbitRadius,
    y: Math.sin(angle) * planet.orbitRadius,
  };
}

export function updateWorld(world, dt) {
  world.time += dt;
  for (const rock of world.asteroids) {
    rock.x += rock.vx * dt;
    rock.y += rock.vy * dt;
    rock.rot += rock.spin * dt;
    // Rocks that drift out of the belt loop back in on the far side.
    const dist = Math.hypot(rock.x, rock.y);
    if (dist > CONFIG.worldRadius + 300 || dist < 2800) {
      const angle = Math.atan2(rock.y, rock.x) + Math.PI;
      const radius = 3100 + ((rock.r * 37) % 700);
      rock.x = Math.cos(angle) * radius;
      rock.y = Math.sin(angle) * radius;
    }
  }
  for (const anomaly of world.anomalies) anomaly.pulse += dt;
}

// Every surveyable target: planets plus anomalies, in one list.
export function surveyTargets(world) {
  return [...world.planets, ...world.anomalies];
}

export function surveyedCount(world) {
  return surveyTargets(world).filter((t) => t.surveyed).length;
}

export function totalTargets(world) {
  return surveyTargets(world).length;
}
