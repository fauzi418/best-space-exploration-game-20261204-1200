// Astra Surveyor — the world: our Solar System. The Sun, eight orbiting
// planets, Ceres in the asteroid belt between Mars and Jupiter, Pluto,
// Halley's Comet, and Gateway Station in Earth orbit, where the surveyor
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
    moons: def.moons || 0,
  }));

  const anomalies = ANOMALIES.map((def) => ({
    ...def,
    surveyed: false,
    pulse: random() * Math.PI * 2,
  }));

  // The asteroid belt: drifting rocks between Mars and Jupiter.
  const asteroids = [];
  for (let i = 0; i < 240; i++) {
    const angle = random() * Math.PI * 2;
    const radius = 1640 + random() * 320;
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
  // Tints run blue-white to amber, the way a real sky does.
  const tints = ['#ffffff', '#cdd8ff', '#ffe9c4', '#bfe0ff', '#ffd9d9'];
  const stars = [];
  for (let layer = 0; layer < 3; layer++) {
    for (let i = 0; i < 520 - layer * 110; i++) {
      const angle = random() * Math.PI * 2;
      const radius = Math.sqrt(random()) * (CONFIG.worldRadius + 900);
      stars.push({
        x: Math.cos(angle) * radius,
        y: Math.sin(angle) * radius,
        r: 0.5 + random() * (2.1 - layer * 0.5),
        twinkle: random() * Math.PI * 2,
        tint: tints[Math.floor(random() * tints.length)],
        layer,
      });
    }
  }

  const station = {
    name: 'Gateway Station',
    type: 'Earth-orbit station',
    x: 792,
    y: 792,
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
    if (dist > 2050 || dist < 1560) {
      const angle = Math.atan2(rock.y, rock.x) + Math.PI;
      const radius = 1640 + ((rock.r * 37) % 320);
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
