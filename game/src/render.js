// Astra Surveyor — rendering: everything the player sees of space.
// Canvas only; the HUD (resources, log, objectives) lives in the DOM.
import { CONFIG } from './config.js';
import { planetPosition } from './world.js';

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  let width = 0;
  let height = 0;
  let dpr = 1;

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
  }
  window.addEventListener('resize', resize);
  resize();

  function worldToScreen(x, y, camera) {
    return { x: (x - camera.x) * camera.zoom + width / 2, y: (y - camera.y) * camera.zoom + height / 2 };
  }

  function drawStarfield(world, camera, time) {
    ctx.fillStyle = '#05070f';
    ctx.fillRect(0, 0, width, height);
    // Nebula wash: two soft radial gradients, fixed in world space.
    const nebulae = [
      { x: -1800, y: -1200, r: 2600, color: 'rgba(64, 48, 120, 0.20)' },
      { x: 2200, y: 1600, r: 3000, color: 'rgba(16, 90, 110, 0.16)' },
      { x: 600, y: -2400, r: 2000, color: 'rgba(120, 40, 70, 0.12)' },
    ];
    for (const neb of nebulae) {
      const p = worldToScreen(neb.x, neb.y, camera);
      const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, neb.r * camera.zoom);
      g.addColorStop(0, neb.color);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, width, height);
    }
    for (const star of world.stars) {
      const parallax = 1 - star.layer * 0.22;
      const px = (star.x - camera.x * parallax) * camera.zoom + width / 2;
      const py = (star.y - camera.y * parallax) * camera.zoom + height / 2;
      if (px < -4 || px > width + 4 || py < -4 || py > height + 4) continue;
      const tw = 0.55 + 0.45 * Math.sin(time * 1.4 + star.twinkle);
      ctx.globalAlpha = tw;
      ctx.fillStyle = star.layer === 0 ? '#ffffff' : '#cdd8ff';
      ctx.beginPath();
      ctx.arc(px, py, star.r * camera.zoom + 0.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawStar(world, camera) {
    const p = worldToScreen(world.star.x, world.star.y, camera);
    const r = world.star.radius * camera.zoom;
    const glow = ctx.createRadialGradient(p.x, p.y, r * 0.2, p.x, p.y, r * 3.2);
    glow.addColorStop(0, 'rgba(255, 214, 120, 0.55)');
    glow.addColorStop(0.35, 'rgba(255, 150, 60, 0.18)');
    glow.addColorStop(1, 'rgba(255, 150, 60, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r * 3.2, 0, Math.PI * 2);
    ctx.fill();
    const body = ctx.createRadialGradient(p.x - r * 0.25, p.y - r * 0.25, r * 0.1, p.x, p.y, r);
    body.addColorStop(0, '#fff7d6');
    body.addColorStop(0.55, '#ffd76a');
    body.addColorStop(1, '#ff8c2e');
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.fill();
    drawLabel('VEYRA', p.x, p.y - r - 12, '#ffd76a');
  }

  function drawLabel(text, x, y, color) {
    // Centred text needs room on both sides; skip it rather than clip it.
    if (x < 70 || x > width - 70 || y < 0 || y > height + 4) return;
    ctx.font = `600 ${Math.max(11, 12)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillStyle = color || '#dfe6ff';
    ctx.fillText(text, x, y);
  }

  function drawPlanet(planet, world, camera, time) {
    const pos = planetPosition(planet, world.time);
    const p = worldToScreen(pos.x, pos.y, camera);
    const r = planet.size * camera.zoom;
    if (p.x < -r - 80 || p.x > width + r + 80 || p.y < -r - 80 || p.y > height + r + 80) return;

    // Faint orbit path.
    ctx.strokeStyle = 'rgba(160, 180, 255, 0.14)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(width / 2 - camera.x * camera.zoom, height / 2 - camera.y * camera.zoom, planet.orbitRadius * camera.zoom, 0, Math.PI * 2);
    ctx.stroke();

    // Atmosphere halo.
    const halo = ctx.createRadialGradient(p.x, p.y, r * 0.9, p.x, p.y, r * 1.7);
    halo.addColorStop(0, planet.atmosphere + '55');
    halo.addColorStop(1, planet.atmosphere + '00');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r * 1.7, 0, Math.PI * 2);
    ctx.fill();

    // Body: shaded sphere with a terminator on the far side from the star.
    const toStar = Math.atan2(-pos.y, -pos.x);
    const lx = p.x + Math.cos(toStar) * r * 0.35;
    const ly = p.y + Math.sin(toStar) * r * 0.35;
    const body = ctx.createRadialGradient(lx, ly, r * 0.1, p.x, p.y, r);
    body.addColorStop(0, lighten(planet.color, 0.55));
    body.addColorStop(0.6, planet.color);
    body.addColorStop(1, darken(planet.color, 0.45));
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.fill();

    // Surface character: bands for the giant, speckles for the rest.
    ctx.save();
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.clip();
    if (planet.name === 'Thistledown') {
      ctx.globalAlpha = 0.35;
      ctx.fillStyle = '#f2e2c4';
      for (let i = -2; i <= 2; i++) ctx.fillRect(p.x - r, p.y + i * r * 0.36, r * 2, r * 0.12);
      ctx.globalAlpha = 1;
    } else if (planet.name === 'Cinder') {
      ctx.globalAlpha = 0.5;
      ctx.fillStyle = '#ffd23e';
      ctx.beginPath();
      ctx.arc(p.x - r * 0.3, p.y + r * 0.2, r * 0.18, 0, Math.PI * 2);
      ctx.arc(p.x + r * 0.4, p.y - r * 0.3, r * 0.12, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    } else if (planet.name === 'Verdant' || planet.name === 'Glaciem') {
      ctx.globalAlpha = 0.35;
      ctx.fillStyle = planet.name === 'Verdant' ? '#cfe8a8' : '#ffffff';
      ctx.beginPath();
      ctx.ellipse(p.x - r * 0.2, p.y - r * 0.25, r * 0.5, r * 0.22, -0.4, 0, Math.PI * 2);
      ctx.ellipse(p.x + r * 0.3, p.y + r * 0.35, r * 0.35, r * 0.16, 0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    ctx.restore();

    // Rings for the giant.
    if (planet.name === 'Thistledown') {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(-0.42);
      ctx.strokeStyle = 'rgba(232, 195, 154, 0.75)';
      ctx.lineWidth = Math.max(2, r * 0.1);
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 1.9, r * 0.5, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(232, 195, 154, 0.35)';
      ctx.lineWidth = Math.max(1, r * 0.05);
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 2.25, r * 0.62, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Moons.
    for (let m = 0; m < planet.moons; m++) {
      const ma = time * 0.5 + m * 2.4;
      const mr = r + 14 + m * 10;
      ctx.fillStyle = '#cfd6e4';
      ctx.beginPath();
      ctx.arc(p.x + Math.cos(ma) * mr, p.y + Math.sin(ma) * mr, Math.max(2, r * 0.09), 0, Math.PI * 2);
      ctx.fill();
    }

    drawLabel(planet.name.toUpperCase(), p.x, p.y - r - 10, planet.surveyed ? '#8fe3a8' : '#dfe6ff');
    if (planet.surveyed) {
      drawLabel('✓ SURVEYED', p.x, p.y + r + 18, '#8fe3a8');
    } else if (planet.hazard) {
      drawLabel('⚠ ' + planet.hazard.toUpperCase(), p.x, p.y + r + 18, '#ffb454');
    }
  }

  function drawStation(world, camera) {
    const p = worldToScreen(world.station.x, world.station.y, camera);
    const r = world.station.radius * camera.zoom;
    ctx.strokeStyle = '#7fd4ff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(p.x, p.y, r * 0.55, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#9fe0ff';
    ctx.beginPath();
    ctx.arc(p.x, p.y, Math.max(2.5, r * 0.14), 0, Math.PI * 2);
    ctx.fill();
    // Docking arms.
    ctx.strokeStyle = 'rgba(127, 212, 255, 0.6)';
    ctx.beginPath();
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2 + 0.4;
      ctx.moveTo(p.x + Math.cos(a) * r * 0.55, p.y + Math.sin(a) * r * 0.55);
      ctx.lineTo(p.x + Math.cos(a) * r * 1.25, p.y + Math.sin(a) * r * 1.25);
    }
    ctx.stroke();
    drawLabel('MERIDIAN GATE', p.x, p.y - r - 12, '#9fe0ff');
    drawLabel('REFUEL · SELL SAMPLES', p.x, p.y + r + 18, '#7fb8d4');
  }

  function drawAnomaly(anomaly, camera, time) {
    const p = worldToScreen(anomaly.x, anomaly.y, camera);
    const pulse = 0.5 + 0.5 * Math.sin(anomaly.pulse * 2.2);
    const r = (10 + pulse * 6) * camera.zoom;
    ctx.strokeStyle = anomaly.surveyed ? 'rgba(143, 227, 168, 0.8)' : `rgba(255, 214, 106, ${0.5 + pulse * 0.4})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r + 8, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = anomaly.surveyed ? '#8fe3a8' : '#ffd66a';
    ctx.beginPath();
    ctx.arc(p.x, p.y, Math.max(3, r * 0.4), 0, Math.PI * 2);
    ctx.fill();
    // Diamond marker.
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(Math.PI / 4);
    ctx.strokeStyle = ctx.fillStyle;
    ctx.strokeRect(-7, -7, 14, 14);
    ctx.restore();
    drawLabel('? ' + anomaly.name.toUpperCase(), p.x, p.y - r - 16, anomaly.surveyed ? '#8fe3a8' : '#ffd66a');
    if (anomaly.surveyed) drawLabel('✓ SURVEYED', p.x, p.y + r + 18, '#8fe3a8');
  }

  function drawAsteroids(world, camera) {
    ctx.fillStyle = '#8a7a68';
    for (const rock of world.asteroids) {
      const p = worldToScreen(rock.x, rock.y, camera);
      const r = rock.r * camera.zoom;
      if (p.x < -r - 10 || p.x > width + r + 10 || p.y < -r - 10 || p.y > height + r + 10) continue;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(rock.rot);
      ctx.globalAlpha = rock.shade;
      ctx.fillStyle = '#8a7a68';
      ctx.beginPath();
      ctx.moveTo(-r, -r * 0.4);
      ctx.lineTo(-r * 0.3, -r);
      ctx.lineTo(r * 0.8, -r * 0.5);
      ctx.lineTo(r, r * 0.4);
      ctx.lineTo(r * 0.2, r * 0.9);
      ctx.lineTo(-r * 0.7, r * 0.6);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  function drawShip(ship, camera, time) {
    const p = worldToScreen(ship.x, ship.y, camera);
    const s = camera.zoom;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(ship.angle);
    // Engine flame while thrusting.
    if (ship.thrusting) {
      const flick = 14 + Math.random() * 12;
      const flame = ctx.createLinearGradient(-14 * s, 0, (-14 - flick) * s, 0);
      flame.addColorStop(0, 'rgba(255, 200, 90, 0.95)');
      flame.addColorStop(0.5, 'rgba(255, 120, 40, 0.7)');
      flame.addColorStop(1, 'rgba(255, 80, 20, 0)');
      ctx.fillStyle = flame;
      ctx.beginPath();
      ctx.moveTo(-12 * s, -5 * s);
      ctx.lineTo((-14 - flick) * s, 0);
      ctx.lineTo(-12 * s, 5 * s);
      ctx.closePath();
      ctx.fill();
    }
    // Hull: a swept surveyor silhouette, nose to the right.
    ctx.fillStyle = '#e8eef7';
    ctx.beginPath();
    ctx.moveTo(18 * s, 0);
    ctx.lineTo(-10 * s, -10 * s);
    ctx.lineTo(-6 * s, -4 * s);
    ctx.lineTo(-14 * s, -4 * s);
    ctx.lineTo(-14 * s, 4 * s);
    ctx.lineTo(-6 * s, 4 * s);
    ctx.lineTo(-10 * s, 10 * s);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#3f8cff';
    ctx.beginPath();
    ctx.moveTo(14 * s, 0);
    ctx.lineTo(2 * s, -5 * s);
    ctx.lineTo(2 * s, 5 * s);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#0b1020';
    ctx.beginPath();
    ctx.arc(6 * s, 0, 3.2 * s, 0, Math.PI * 2);
    ctx.fill();
    // Shield shimmer when low.
    if (ship.shield < 35) {
      ctx.globalAlpha = 0.25 + 0.15 * Math.sin(time * 6);
      ctx.strokeStyle = '#ff5d5d';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 24 * s, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }

  function drawParticles(particles, camera) {
    for (const pt of particles) {
      const p = worldToScreen(pt.x, pt.y, camera);
      ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, pt.size * camera.zoom, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawScanRing(scan, camera) {
    if (!scan.active) return;
    const p = worldToScreen(scan.x, scan.y, camera);
    const progress = scan.elapsed / scan.duration;
    const r = (20 + progress * 130) * camera.zoom;
    ctx.strokeStyle = `rgba(127, 212, 255, ${0.9 - progress * 0.6})`;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(127, 212, 255, 0.9)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 26 * camera.zoom, -Math.PI / 2, -Math.PI / 2 + progress * Math.PI * 2);
    ctx.stroke();
    ctx.font = '600 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#bfe6ff';
    ctx.fillText(`SCANNING ${Math.round(progress * 100)}%`, p.x, p.y - 34 * camera.zoom);
  }

  function drawNavTarget(ship, camera) {
    if (!ship.navTarget) return;
    const p = worldToScreen(ship.navTarget.x, ship.navTarget.y, camera);
    ctx.setLineDash([6, 6]);
    ctx.strokeStyle = 'rgba(127, 212, 255, 0.5)';
    ctx.lineWidth = 1.5;
    const shipP = worldToScreen(ship.x, ship.y, camera);
    ctx.beginPath();
    ctx.moveTo(shipP.x, shipP.y);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeStyle = '#7fd4ff';
    ctx.beginPath();
    ctx.arc(p.x, p.y, 10, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(p.x - 14, p.y);
    ctx.lineTo(p.x + 14, p.y);
    ctx.moveTo(p.x, p.y - 14);
    ctx.lineTo(p.x, p.y + 14);
    ctx.stroke();
  }

  function drawOffscreenMarkers(world, ship, camera) {
    const targets = [];
    for (const planet of world.planets) {
      if (planet.surveyed) continue;
      const pos = planetPosition(planet, world.time);
      targets.push({ x: pos.x, y: pos.y, color: '#ffd66a' });
    }
    for (const anomaly of world.anomalies) {
      if (anomaly.surveyed) continue;
      targets.push({ x: anomaly.x, y: anomaly.y, color: '#ffd66a' });
    }
    const st = worldToScreen(world.station.x, world.station.y, camera);
    const stationOff = st.x < 0 || st.x > width || st.y < 0 || st.y > height;
    if ((ship.fuel < 30 || ship.shield < 40) && stationOff) {
      targets.push({ x: world.station.x, y: world.station.y, color: '#7fd4ff' });
    }
    for (const t of targets) {
      const p = worldToScreen(t.x, t.y, camera);
      if (p.x > 24 && p.x < width - 24 && p.y > 24 && p.y < height - 24) continue;
      const cx = Math.max(24, Math.min(width - 24, p.x));
      const cy = Math.max(24, Math.min(height - 24, p.y));
      const angle = Math.atan2(p.y - cy, p.x - cx);
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(angle);
      ctx.fillStyle = t.color;
      ctx.beginPath();
      ctx.moveTo(10, 0);
      ctx.lineTo(-7, -7);
      ctx.lineTo(-7, 7);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  function render(state) {
    const { world, ship, camera, particles, scan, time } = state;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawStarfield(world, camera, time);
    // Charted-space boundary, faint.
    const center = worldToScreen(0, 0, camera);
    ctx.strokeStyle = 'rgba(160, 180, 255, 0.10)';
    ctx.setLineDash([4, 10]);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(center.x, center.y, CONFIG.worldRadius * camera.zoom, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    drawStar(world, camera);
    drawAsteroids(world, camera);
    for (const planet of world.planets) drawPlanet(planet, world, camera, time);
    drawStation(world, camera);
    for (const anomaly of world.anomalies) drawAnomaly(anomaly, camera, time);
    drawNavTarget(ship, camera);
    drawParticles(particles, camera);
    drawScanRing(scan, camera);
    drawShip(ship, camera, time);
    drawOffscreenMarkers(world, ship, camera);
  }

  return { render, resize, get width() { return width; }, get height() { return height; } };
}

function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

function lighten(hex, amount) {
  const { r, g, b } = hexToRgb(hex);
  const f = (v) => Math.round(v + (255 - v) * amount);
  return `rgb(${f(r)}, ${f(g)}, ${f(b)})`;
}

function darken(hex, amount) {
  const { r, g, b } = hexToRgb(hex);
  const f = (v) => Math.round(v * (1 - amount));
  return `rgb(${f(r)}, ${f(g)}, ${f(b)})`;
}
