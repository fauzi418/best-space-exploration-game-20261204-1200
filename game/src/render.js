// Astra Surveyor — rendering: everything the player sees of space.
// Canvas only; the HUD (resources, log, objectives) lives in the DOM.
// The Solar System should read as a place in one frame: layered nebulae, a dense
// starfield, detailed worlds with terminators and weather, a ship with a
// silhouette you know, scan beams that answer, and a living minimap.
import { CONFIG } from './config.js';
import { planetPosition } from './world.js';

// Nebula clouds fixed in world space: overlapping coloured washes that
// give every heading its own sky.
const NEBULAE = [
  { x: -1800, y: -1200, r: 2800, color: 'rgba(96, 64, 190, 0.30)' },
  { x: -2600, y: -600, r: 1900, color: 'rgba(190, 64, 150, 0.20)' },
  { x: 2200, y: 1600, r: 3200, color: 'rgba(18, 130, 160, 0.28)' },
  { x: 3000, y: 700, r: 2000, color: 'rgba(30, 190, 170, 0.16)' },
  { x: 600, y: -2400, r: 2300, color: 'rgba(200, 60, 90, 0.20)' },
  { x: -600, y: 2600, r: 2600, color: 'rgba(50, 90, 220, 0.24)' },
  { x: 3400, y: -2200, r: 2100, color: 'rgba(230, 130, 40, 0.15)' },
  { x: -3400, y: 1800, r: 2000, color: 'rgba(80, 200, 120, 0.14)' },
  { x: 0, y: 0, r: 1500, color: 'rgba(255, 170, 70, 0.10)' },
];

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
    const sky = ctx.createLinearGradient(0, 0, 0, height);
    sky.addColorStop(0, '#070a1c');
    sky.addColorStop(0.55, '#05070f');
    sky.addColorStop(1, '#0a0618');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, width, height);

    for (const neb of NEBULAE) {
      const p = worldToScreen(neb.x, neb.y, camera);
      const r = neb.r * camera.zoom;
      if (p.x < -r || p.x > width + r || p.y < -r || p.y > height + r) continue;
      const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
      g.addColorStop(0, neb.color);
      g.addColorStop(0.6, neb.color.replace(/[\d.]+\)$/, '0.07)'));
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(Math.max(0, p.x - r), Math.max(0, p.y - r), Math.min(width, r * 2), Math.min(height, r * 2));
    }

    // The Milky Way's galactic band: a soft diagonal river of light.
    ctx.save();
    ctx.translate(width / 2, height / 2);
    ctx.rotate(-0.5);
    const band = ctx.createLinearGradient(0, -height * 0.34, 0, height * 0.34);
    band.addColorStop(0, 'rgba(160,180,255,0)');
    band.addColorStop(0.5, 'rgba(170,190,255,0.07)');
    band.addColorStop(1, 'rgba(160,180,255,0)');
    ctx.fillStyle = band;
    ctx.fillRect(-width, -height * 0.34, width * 2, height * 0.68);
    ctx.restore();

    for (const star of world.stars) {
      const parallax = 1 - star.layer * 0.2;
      const px = (star.x - camera.x * parallax) * camera.zoom + width / 2;
      const py = (star.y - camera.y * parallax) * camera.zoom + height / 2;
      if (px < -6 || px > width + 6 || py < -6 || py > height + 6) continue;
      const tw = 0.5 + 0.5 * Math.sin(time * 1.6 + star.twinkle);
      ctx.globalAlpha = 0.35 + tw * 0.65;
      ctx.fillStyle = star.tint;
      ctx.beginPath();
      ctx.arc(px, py, star.r * (0.7 + camera.zoom * 0.6) + 0.4, 0, Math.PI * 2);
      ctx.fill();
      // Diffraction spikes on the brightest near stars.
      if (star.layer === 0 && star.r > 1.7) {
        const len = 7 + tw * 6;
        ctx.globalAlpha = 0.35 + tw * 0.3;
        ctx.strokeStyle = star.tint;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(px - len, py); ctx.lineTo(px + len, py);
        ctx.moveTo(px, py - len); ctx.lineTo(px, py + len);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  }

  function drawStar(world, camera, time) {
    const p = worldToScreen(world.star.x, world.star.y, camera);
    const r = world.star.radius * camera.zoom;
    if (p.x < -r * 4 || p.x > width + r * 4 || p.y < -r * 4 || p.y > height + r * 4) return;
    // Corona rays, slowly turning.
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(time * 0.02);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const len = r * (2.1 + 0.35 * Math.sin(time * 0.9 + i * 1.7));
      const ray = ctx.createLinearGradient(0, 0, Math.cos(a) * len, Math.sin(a) * len);
      ray.addColorStop(0, 'rgba(255,190,90,0.20)');
      ray.addColorStop(1, 'rgba(255,150,60,0)');
      ctx.strokeStyle = ray;
      ctx.lineWidth = r * 0.16;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r * 0.8, Math.sin(a) * r * 0.8);
      ctx.lineTo(Math.cos(a) * len, Math.sin(a) * len);
      ctx.stroke();
    }
    ctx.restore();
    const glow = ctx.createRadialGradient(p.x, p.y, r * 0.2, p.x, p.y, r * 3.4);
    glow.addColorStop(0, 'rgba(255, 220, 140, 0.65)');
    glow.addColorStop(0.35, 'rgba(255, 160, 70, 0.22)');
    glow.addColorStop(1, 'rgba(255, 150, 60, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r * 3.4, 0, Math.PI * 2);
    ctx.fill();
    const body = ctx.createRadialGradient(p.x - r * 0.25, p.y - r * 0.25, r * 0.1, p.x, p.y, r);
    body.addColorStop(0, '#fffbe8');
    body.addColorStop(0.5, '#ffd76a');
    body.addColorStop(0.85, '#ff9a3c');
    body.addColorStop(1, '#f2701d');
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.fill();
    // Granulation: boiling surface cells.
    ctx.save();
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.clip();
    ctx.globalAlpha = 0.16;
    ctx.fillStyle = '#fff3c4';
    for (let i = 0; i < 26; i++) {
      const a = i * 2.399 + time * 0.05;
      const d = r * (0.15 + 0.75 * ((i * 37) % 10) / 10);
      ctx.beginPath();
      ctx.arc(p.x + Math.cos(a) * d, p.y + Math.sin(a) * d, r * (0.06 + (i % 4) * 0.02), 0, Math.PI * 2);
      ctx.fill();
    }
    // Sunspots: dark magnetic blemishes, SDO-style.
    ctx.globalAlpha = 0.55;
    ctx.fillStyle = '#8a4a12';
    for (const [sx, sy, sr] of [[-0.35, 0.2, 0.09], [0.42, -0.3, 0.07], [0.1, 0.55, 0.055], [-0.55, -0.42, 0.05]]) {
      ctx.beginPath();
      ctx.arc(p.x + sx * r, p.y + sy * r, sr * r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    ctx.globalAlpha = 1;
    // A prominence looping off the limb.
    ctx.strokeStyle = 'rgba(255,150,70,0.8)';
    ctx.lineWidth = Math.max(2, r * 0.035);
    ctx.beginPath();
    ctx.arc(p.x + r * 0.72, p.y - r * 0.72, r * 0.34, Math.PI * 0.9, Math.PI * 1.95);
    ctx.stroke();
    drawLabel('SOL · THE SUN', p.x, p.y - r - 14, '#ffd76a', 13);
  }

  function drawLabel(text, x, y, color, size = 12) {
    if (x < 80 || x > width - 80 || y < 8 || y > height - 4) return;
    ctx.font = `700 ${size}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.shadowColor = 'rgba(0,0,0,0.9)';
    ctx.shadowBlur = 5;
    ctx.fillStyle = color || '#dfe6ff';
    ctx.fillText(text, x, y);
    ctx.shadowBlur = 0;
  }

  // Surface detail per world type, clipped to the disc. Seeded by planet
  // index so every world keeps its own face between visits.
  function drawSurface(planet, p, r, time) {
    const seed = planet.index * 17.31;
    const rand = (n) => {
      const v = Math.sin(seed + n * 12.9898) * 43758.5453;
      return v - Math.floor(v);
    };
    const bands = (colors, alpha, wobble = 0) => {
      colors.forEach((c, i) => {
        ctx.globalAlpha = alpha;
        ctx.fillStyle = c;
        const y = p.y - r + (i / colors.length) * r * 2;
        ctx.beginPath();
        ctx.ellipse(p.x, y + (r / colors.length), r * 1.05, (r / colors.length) + wobble, 0, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.globalAlpha = 1;
    };
    const craters = (count, dark, rim) => {
      for (let i = 0; i < count; i++) {
        const a = rand(i) * Math.PI * 2;
        const d = Math.sqrt(rand(i + 40)) * r * 0.88;
        const cr = r * (0.04 + rand(i + 80) * 0.11);
        ctx.globalAlpha = 0.5;
        ctx.fillStyle = dark;
        ctx.beginPath();
        ctx.arc(p.x + Math.cos(a) * d, p.y + Math.sin(a) * d, cr, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 0.55;
        ctx.strokeStyle = rim;
        ctx.lineWidth = Math.max(1, cr * 0.22);
        ctx.beginPath();
        ctx.arc(p.x + Math.cos(a) * d, p.y + Math.sin(a) * d, cr, Math.PI * 0.9, Math.PI * 1.7);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    };
    ctx.save();
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.clip();
    if (planet.name === 'Mercury') {
      // Grey, ancient, hammered by craters — NASA's MESSENGER view.
      ctx.globalAlpha = 0.35;
      ctx.fillStyle = '#7d6f63';
      for (let i = 0; i < 7; i++) {
        ctx.beginPath();
        ctx.ellipse(p.x + (rand(i) - 0.5) * r * 1.5, p.y + (rand(i + 40) - 0.5) * r * 1.5,
          r * (0.2 + rand(i + 80) * 0.25), r * 0.16, rand(i + 120) * 3, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      craters(30, '#574c42', '#e6d9c8');
      // Bright ray crater, Kuiper-style.
      ctx.globalAlpha = 0.5;
      ctx.strokeStyle = '#fff4e0';
      ctx.lineWidth = Math.max(1, r * 0.02);
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2 + 0.4;
        ctx.beginPath();
        ctx.moveTo(p.x - r * 0.3, p.y + r * 0.42);
        ctx.lineTo(p.x - r * 0.3 + Math.cos(a) * r * 0.42, p.y + r * 0.42 + Math.sin(a) * r * 0.42);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    } else if (planet.name === 'Venus') {
      // No surface at all: thick cream sulphuric cloud deck, chevron
      // streaks dragged by super-rotation, the way Akatsuki sees it.
      bands(['#f2d894', '#e6c078', '#f7e3ae', '#dfae5e', '#f2d894', '#e9cb8c', '#f7e3ae'], 0.75);
      ctx.globalAlpha = 0.4;
      ctx.strokeStyle = '#fff6da';
      ctx.lineWidth = Math.max(1.5, r * 0.05);
      for (let i = 0; i < 6; i++) {
        const y = p.y - r * 0.75 + i * r * 0.3;
        ctx.beginPath();
        for (let x = -r; x <= r; x += r / 8) {
          const yy = y + Math.sin(x / r * 2.4 + i * 1.3 + time * 0.05) * r * 0.07 - Math.abs(x) * 0.08;
          if (x === -r) ctx.moveTo(p.x + x, yy); else ctx.lineTo(p.x + x, yy);
        }
        ctx.stroke();
      }
      ctx.globalAlpha = 0.28;
      ctx.fillStyle = '#c98f3e';
      for (let i = 0; i < 5; i++) {
        ctx.beginPath();
        ctx.ellipse(p.x + (rand(i) - 0.5) * r * 1.4, p.y + (rand(i + 40) - 0.5) * r * 1.4,
          r * 0.42, r * 0.1, -0.25, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    } else if (planet.name === 'Earth') {
      // The Blue Marble: deep oceans, green-tan continents, white
      // weather systems, polar caps.
      ctx.globalAlpha = 0.9;
      for (let i = 0; i < 9; i++) {
        const a = rand(i) * Math.PI * 2;
        const d = Math.sqrt(rand(i + 40)) * r * 0.78;
        const cx = p.x + Math.cos(a) * d;
        const cy = p.y + Math.sin(a) * d;
        ctx.fillStyle = '#c9b678';
        ctx.beginPath();
        ctx.ellipse(cx, cy, r * (0.2 + rand(i + 80) * 0.24), r * (0.12 + rand(i + 120) * 0.14), a, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#3f9e57';
        ctx.beginPath();
        ctx.ellipse(cx, cy, r * (0.15 + rand(i + 80) * 0.18), r * (0.09 + rand(i + 120) * 0.1), a, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      drawClouds(p, r, rand, time, 0.75);
      // A hurricane spiral, because Earth weather has signatures.
      ctx.globalAlpha = 0.8;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = Math.max(1.5, r * 0.04);
      ctx.beginPath();
      for (let t = 0; t < Math.PI * 4.5; t += 0.25) {
        const rr = r * 0.03 + t * r * 0.028;
        const x = p.x + r * 0.42 + Math.cos(t + time * 0.5) * rr;
        const y = p.y - r * 0.3 + Math.sin(t + time * 0.5) * rr * 0.7;
        if (t === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.globalAlpha = 0.95;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(p.x, p.y - r * 0.94, r * 0.44, r * 0.15, 0, 0, Math.PI * 2);
      ctx.ellipse(p.x, p.y + r * 0.96, r * 0.5, r * 0.13, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    } else if (planet.name === 'Mars') {
      // Rust dust, dark basalt plains, white polar caps, canyon scar.
      ctx.globalAlpha = 0.5;
      ctx.fillStyle = '#8f3d1e';
      for (let i = 0; i < 8; i++) {
        ctx.beginPath();
        ctx.ellipse(p.x + (rand(i) - 0.5) * r * 1.5, p.y + (rand(i + 40) - 0.5) * r * 1.5,
          r * (0.22 + rand(i + 80) * 0.3), r * 0.14, rand(i + 120) * 3, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 0.4;
      ctx.fillStyle = '#e8a06a';
      for (let i = 0; i < 6; i++) {
        ctx.beginPath();
        ctx.ellipse(p.x + (rand(i + 200) - 0.5) * r * 1.6, p.y + (rand(i + 240) - 0.5) * r * 1.6,
          r * 0.4, r * 0.09, -0.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      craters(10, '#7a3418', '#f2c094');
      // Valles Marineris: the great canyon gash across the equator.
      ctx.globalAlpha = 0.75;
      ctx.strokeStyle = '#6e2c12';
      ctx.lineWidth = Math.max(1.5, r * 0.05);
      ctx.beginPath();
      ctx.moveTo(p.x - r * 0.75, p.y + r * 0.12);
      ctx.quadraticCurveTo(p.x - r * 0.2, p.y - r * 0.02, p.x + r * 0.45, p.y + r * 0.16);
      ctx.stroke();
      ctx.globalAlpha = 0.95;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(p.x, p.y - r * 0.93, r * 0.34, r * 0.13, 0, 0, Math.PI * 2);
      ctx.ellipse(p.x, p.y + r * 0.95, r * 0.26, r * 0.1, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    } else if (planet.name === 'Jupiter') {
      // Juno's Jupiter: cream zones, rust belts, turbulent edges,
      // white ovals, and the Great Red Spot.
      bands(['#e8d9b8', '#b98a5a', '#f2e6c8', '#c49a68', '#e8d9b8', '#a87a4e', '#f2e6c8', '#c8a06a', '#e0cda6'], 0.85);
      ctx.globalAlpha = 0.35;
      ctx.strokeStyle = '#fff6e0';
      ctx.lineWidth = Math.max(1, r * 0.025);
      for (let i = 0; i < 7; i++) {
        const y = p.y - r + (i + 0.5) * (r * 2 / 7);
        ctx.beginPath();
        for (let x = -r; x <= r; x += r / 10) {
          const yy = y + Math.sin(x / r * 5 + i * 2.2) * r * 0.03;
          if (x === -r) ctx.moveTo(p.x + x, yy); else ctx.lineTo(p.x + x, yy);
        }
        ctx.stroke();
      }
      ctx.globalAlpha = 0.9;
      ctx.fillStyle = '#ffffff';
      for (let i = 0; i < 4; i++) {
        ctx.beginPath();
        ctx.ellipse(p.x + (rand(i) - 0.5) * r * 1.3, p.y + r * (0.42 + i * 0.13),
          r * 0.11, r * 0.055, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      // The Great Red Spot, with its pale collar.
      ctx.globalAlpha = 0.65;
      ctx.strokeStyle = '#f7ecd2';
      ctx.lineWidth = Math.max(2, r * 0.05);
      ctx.beginPath();
      ctx.ellipse(p.x + r * 0.3, p.y + r * 0.3, r * 0.4, r * 0.24, -0.06, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 0.95;
      const grs = ctx.createRadialGradient(p.x + r * 0.3, p.y + r * 0.3, 0, p.x + r * 0.3, p.y + r * 0.3, r * 0.34);
      grs.addColorStop(0, '#e0684a');
      grs.addColorStop(0.7, '#c1442e');
      grs.addColorStop(1, '#9c3220');
      ctx.fillStyle = grs;
      ctx.beginPath();
      ctx.ellipse(p.x + r * 0.3, p.y + r * 0.3, r * 0.33, r * 0.19, -0.06, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    } else if (planet.name === 'Saturn') {
      // Cassini's Saturn: soft pale-gold bands, gentle hexagonal pole.
      bands(['#e6cf9a', '#c39a52', '#efdcb0', '#b98c44', '#e6cf9a', '#cda65e', '#efdcb0'], 0.9);
      ctx.globalAlpha = 0.3;
      ctx.strokeStyle = '#b89a5e';
      ctx.lineWidth = Math.max(1.5, r * 0.035);
      ctx.beginPath();
      for (let i = 0; i <= 6; i++) {
        const a = (i / 6) * Math.PI * 2 + 0.3;
        const x = p.x + Math.cos(a) * r * 0.34;
        const y = p.y - r * 0.78 + Math.sin(a) * r * 0.13;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.globalAlpha = 0.35;
      ctx.fillStyle = '#ffffff';
      for (let i = 0; i < 4; i++) {
        ctx.beginPath();
        ctx.ellipse(p.x + (rand(i) - 0.5) * r * 1.2, p.y + (rand(i + 40) - 0.5) * r * 1.1,
          r * 0.3, r * 0.05, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    } else if (planet.name === 'Uranus') {
      // Hubble's Uranus: nearly featureless pale cyan, faint bands,
      // a bright polar hood.
      bands(['#bfe9ea', '#9fd8dd', '#cdeef0', '#93ccd4', '#bfe9ea'], 0.7);
      ctx.globalAlpha = 0.4;
      ctx.fillStyle = '#eaffff';
      ctx.beginPath();
      ctx.ellipse(p.x, p.y - r * 0.8, r * 0.62, r * 0.24, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 0.5;
      ctx.fillStyle = '#ffffff';
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.ellipse(p.x + (rand(i) - 0.5) * r * 1.1, p.y + (rand(i + 40) - 0.5) * r * 1.2,
          r * 0.16, r * 0.04, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    } else if (planet.name === 'Neptune') {
      // Voyager's Neptune: deep blue, dark storm ovals, white cirrus.
      bands(['#3a6fd8', '#2f5fd0', '#4778e0', '#2a54b8', '#3a6fd8'], 0.8);
      ctx.globalAlpha = 0.85;
      ctx.fillStyle = '#16295e';
      ctx.beginPath();
      ctx.ellipse(p.x - r * 0.28, p.y - r * 0.18, r * 0.3, r * 0.17, -0.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(p.x + r * 0.42, p.y + r * 0.44, r * 0.2, r * 0.11, 0.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 0.9;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = Math.max(1.5, r * 0.035);
      for (let i = 0; i < 5; i++) {
        const y = p.y - r * 0.6 + i * r * 0.3;
        ctx.beginPath();
        ctx.moveTo(p.x - r * 0.7, y);
        ctx.quadraticCurveTo(p.x, y - r * 0.09, p.x + r * (0.35 + rand(i) * 0.4), y);
        ctx.stroke();
      }
      // The bright companion cloud beside the dark spot.
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(p.x - r * 0.05, p.y - r * 0.34, r * 0.16, r * 0.05, -0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  function drawClouds(p, r, rand, time, alpha) {
    ctx.globalAlpha = alpha;
    ctx.fillStyle = '#ffffff';
    for (let i = 0; i < 8; i++) {
      const drift = ((time * 0.008 + rand(i + 300)) % 1.6) - 0.8;
      ctx.beginPath();
      ctx.ellipse(
        p.x + drift * r * 1.3,
        p.y + (rand(i + 340) - 0.5) * r * 1.5,
        r * (0.22 + rand(i + 380) * 0.3),
        r * (0.05 + rand(i + 420) * 0.06),
        0, 0, Math.PI * 2,
      );
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawPlanet(planet, world, ship, camera, time) {
    const pos = planetPosition(planet, world.time);
    const p = worldToScreen(pos.x, pos.y, camera);
    const r = planet.size * 1.55 * camera.zoom;
    if (p.x < -r - 120 || p.x > width + r + 120 || p.y < -r - 120 || p.y > height + r + 120) return;

    // Orbit path, brighter where the planet has already travelled.
    const cx = width / 2 - camera.x * camera.zoom;
    const cy = height / 2 - camera.y * camera.zoom;
    ctx.strokeStyle = 'rgba(160, 180, 255, 0.16)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(cx, cy, planet.orbitRadius * camera.zoom, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(160, 200, 255, 0.4)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    const ang = Math.atan2(pos.y, pos.x);
    ctx.arc(cx, cy, planet.orbitRadius * camera.zoom, ang - 0.5, ang);
    ctx.stroke();

    // Atmosphere halo.
    const halo = ctx.createRadialGradient(p.x, p.y, r * 0.85, p.x, p.y, r * 1.85);
    halo.addColorStop(0, planet.atmosphere + '66');
    halo.addColorStop(0.55, planet.atmosphere + '22');
    halo.addColorStop(1, planet.atmosphere + '00');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r * 1.85, 0, Math.PI * 2);
    ctx.fill();

    // Body: shaded sphere lit from the star's direction.
    const toStar = Math.atan2(-pos.y, -pos.x);
    const lx = p.x + Math.cos(toStar) * r * 0.45;
    const ly = p.y + Math.sin(toStar) * r * 0.45;
    const body = ctx.createRadialGradient(lx, ly, r * 0.08, p.x, p.y, r * 1.05);
    body.addColorStop(0, lighten(planet.color, 0.65));
    body.addColorStop(0.55, planet.color);
    body.addColorStop(1, darken(planet.color, 0.55));
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.fill();

    drawSurface(planet, p, r, time);

    // Terminator: night falls on the far side from the Sun.
    ctx.save();
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.clip();
    const night = ctx.createLinearGradient(
      p.x + Math.cos(toStar) * r, p.y + Math.sin(toStar) * r,
      p.x - Math.cos(toStar) * r, p.y - Math.sin(toStar) * r,
    );
    night.addColorStop(0, 'rgba(2,4,14,0)');
    night.addColorStop(0.62, 'rgba(2,4,14,0.18)');
    night.addColorStop(1, 'rgba(2,4,14,0.72)');
    ctx.fillStyle = night;
    ctx.fillRect(p.x - r, p.y - r, r * 2, r * 2);
    ctx.restore();

    // Atmosphere rim light on the lit limb.
    ctx.strokeStyle = planet.atmosphere + 'cc';
    ctx.lineWidth = Math.max(1.5, r * 0.045);
    ctx.beginPath();
    ctx.arc(p.x, p.y, r * 0.99, toStar - 1.25, toStar + 1.25);
    ctx.stroke();

    // Rings, back half behind the disc, front half over it.
    if (planet.name === 'Saturn') drawRings(p, r, false);
    if (planet.name === 'Uranus') drawUranusRing(p, r, false);

    // Moons on their own little orbits.
    for (let m = 0; m < planet.moons; m++) {
      const ma = time * (0.45 - m * 0.13) + m * 2.4 + planet.index;
      const mr = r + 22 + m * 18;
      const mx = p.x + Math.cos(ma) * mr;
      const my = p.y + Math.sin(ma) * mr * 0.82;
      ctx.strokeStyle = 'rgba(200,215,255,0.18)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, mr, mr * 0.82, 0, 0, Math.PI * 2);
      ctx.stroke();
      const mg = ctx.createRadialGradient(mx - 2, my - 2, 0, mx, my, Math.max(2.5, r * 0.085));
      mg.addColorStop(0, '#e8ecf2');
      mg.addColorStop(1, '#767f8f');
      ctx.fillStyle = mg;
      ctx.beginPath();
      ctx.arc(mx, my, Math.max(2.5, r * 0.085), 0, Math.PI * 2);
      ctx.fill();
    }

    if (planet.name === 'Saturn') drawRings(p, r, true);
    if (planet.name === 'Uranus') drawUranusRing(p, r, true);

    // Name, type and live distance: the chart annotates itself.
    const dist = Math.round(Math.hypot(ship.x - pos.x, ship.y - pos.y) / 10);
    const chartView = camera.zoom < 0.2;
    drawLabel(planet.name.toUpperCase(), p.x, p.y - r - (chartView ? 10 : 22),
      planet.surveyed ? '#8fe3a8' : '#ffffff', chartView ? 12 : 14);
    if (!chartView) {
      drawLabel(
        planet.surveyed ? `✓ SURVEYED · ${planet.type}` : `${planet.type} · ${dist} km`,
        p.x, p.y - r - 6, planet.surveyed ? '#8fe3a8' : '#a9bde0', 11,
      );
    }
    if (!chartView && !planet.surveyed && planet.hazard) {
      drawLabel('⚠ ' + planet.hazard.toUpperCase(), p.x, p.y + r + 20, '#ffb454', 12);
    }
  }

  function drawRings(p, r, front) {
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(-0.3);
    // Saturn's rings the Cassini way: broad bright B ring, the dark
    // Cassini Division, then the fainter A ring reaching far out.
    const rings = [
      { rx: 1.38, w: 0.1, a: 0.4, c: 'rgba(226, 205, 165,' },
      { rx: 1.62, w: 0.2, a: 0.85, c: 'rgba(248, 232, 190,' },
      { rx: 1.86, w: 0.05, a: 0.3, c: 'rgba(120, 100, 70,' },
      { rx: 2.05, w: 0.15, a: 0.65, c: 'rgba(240, 220, 175,' },
      { rx: 2.26, w: 0.04, a: 0.45, c: 'rgba(255, 246, 220,' },
    ];
    for (const ring of rings) {
      ctx.strokeStyle = `${ring.c} ${ring.a})`;
      ctx.lineWidth = Math.max(1.5, r * ring.w);
      ctx.beginPath();
      ctx.ellipse(0, 0, r * ring.rx, r * ring.rx * 0.3, 0, front ? 0.15 : Math.PI + 0.15, front ? Math.PI - 0.15 : Math.PI * 2 - 0.15);
      ctx.stroke();
    }
    // Ring sparkle: ice catching the light.
    ctx.fillStyle = 'rgba(255,246,220,0.9)';
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2;
      if (front !== (Math.sin(a) > 0)) continue;
      const rr = r * (1.42 + ((i * 37) % 10) / 10 * 0.88);
      ctx.globalAlpha = 0.35 + ((i * 53) % 10) / 14;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * rr, Math.sin(a) * rr * 0.3, Math.max(0.8, r * 0.016), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  // Uranus rolls on its side, so its thin dark rings stand nearly
  // vertical — the giveaway in every Hubble portrait.
  function drawUranusRing(p, r, front) {
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(1.25);
    for (const [rx, a] of [[1.75, 0.5], [1.95, 0.85]]) {
      ctx.strokeStyle = `rgba(210, 245, 245, ${a})`;
      ctx.lineWidth = Math.max(1.2, r * 0.03);
      ctx.beginPath();
      ctx.ellipse(0, 0, r * rx, r * rx * 0.3, 0, front ? 0.15 : Math.PI + 0.15, front ? Math.PI - 0.15 : Math.PI * 2 - 0.15);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawStation(world, camera, time, docked) {
    const p = worldToScreen(world.station.x, world.station.y, camera);
    const r = world.station.radius * 1.7 * camera.zoom;
    if (p.x < -160 || p.x > width + 160 || p.y < -160 || p.y > height + 160) return;
    // Docking guide ring.
    ctx.strokeStyle = docked ? 'rgba(143,227,168,0.55)' : 'rgba(127,212,255,0.3)';
    ctx.setLineDash([5, 7]);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(p.x, p.y, CONFIG.station.dockRange * camera.zoom, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    // Rotating habitat ring with lit windows.
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(time * 0.12);
    ctx.strokeStyle = '#a8dcff';
    ctx.lineWidth = Math.max(2.5, r * 0.16);
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(127,212,255,0.65)';
    ctx.lineWidth = Math.max(1.5, r * 0.08);
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.62, 0, Math.PI * 2);
    ctx.stroke();
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r * 0.2, Math.sin(a) * r * 0.2);
      ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      ctx.stroke();
    }
    ctx.fillStyle = '#ffe9a8';
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2;
      ctx.globalAlpha = 0.55 + 0.45 * Math.sin(time * 2 + i);
      ctx.beginPath();
      ctx.arc(Math.cos(a) * r, Math.sin(a) * r, Math.max(1.4, r * 0.045), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.restore();
    const core = ctx.createRadialGradient(p.x - r * 0.08, p.y - r * 0.08, 0, p.x, p.y, r * 0.3);
    core.addColorStop(0, '#ffffff');
    core.addColorStop(1, '#3f8cff');
    ctx.fillStyle = core;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r * 0.28, 0, Math.PI * 2);
    ctx.fill();
    drawLabel(camera.zoom < 0.2 ? 'GATEWAY STATION' : 'GATEWAY STATION · EARTH ORBIT', p.x, p.y - r - 24, '#9fe0ff', 14);
    if (camera.zoom >= 0.2) {
      drawLabel(docked ? 'DOCKED · REFUELING' : 'REFUEL · SELL SAMPLES · UPGRADES', p.x, p.y + r + 24, docked ? '#8fe3a8' : '#7fb8d4', 11);
    }
  }

  function drawAnomaly(anomaly, camera, time) {
    const p = worldToScreen(anomaly.x, anomaly.y, camera);
    if (p.x < -160 || p.x > width + 160 || p.y < -160 || p.y > height + 160) return;
    const pulse = 0.5 + 0.5 * Math.sin(anomaly.pulse * 2.2);
    const s = camera.zoom;
    const color = anomaly.surveyed ? '#8fe3a8' : '#ffd66a';

    if (anomaly.name === "Halley's Comet") {
      // Twin tails streaming away from the star.
      const away = Math.atan2(anomaly.y, anomaly.x);
      for (const [spread, col] of [[0, 'rgba(140,220,255,'], [0.16, 'rgba(255,230,180,']]) {
        const len = 260 * s;
        const tail = ctx.createLinearGradient(p.x, p.y, p.x + Math.cos(away + spread) * len, p.y + Math.sin(away + spread) * len);
        tail.addColorStop(0, col + '0.75)');
        tail.addColorStop(1, col + '0)');
        ctx.strokeStyle = tail;
        ctx.lineWidth = 13 * s;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x + Math.cos(away + spread) * len, p.y + Math.sin(away + spread) * len);
        ctx.stroke();
      }
      const head = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, 26 * s);
      head.addColorStop(0, '#ffffff');
      head.addColorStop(0.4, '#bfefff');
      head.addColorStop(1, 'rgba(140,220,255,0)');
      ctx.fillStyle = head;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 26 * s, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Ceres and Pluto: real little worlds, drawn as discs.
      const r = (anomaly.name === 'Pluto' ? 34 : 30) * s;
      const toStar = Math.atan2(-anomaly.y, -anomaly.x);
      const base = anomaly.name === 'Pluto' ? '#d9b48f' : '#b0a294';
      const body = ctx.createRadialGradient(
        p.x + Math.cos(toStar) * r * 0.45, p.y + Math.sin(toStar) * r * 0.45, r * 0.08,
        p.x, p.y, r * 1.05);
      body.addColorStop(0, lighten(base, 0.55));
      body.addColorStop(0.55, base);
      body.addColorStop(1, darken(base, 0.55));
      ctx.fillStyle = body;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.save();
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.clip();
      if (anomaly.name === 'Pluto') {
        // New Horizons' famous heart: Sputnik Planitia.
        ctx.globalAlpha = 0.92;
        ctx.fillStyle = '#f7ead2';
        ctx.beginPath();
        ctx.moveTo(p.x, p.y + r * 0.62);
        ctx.bezierCurveTo(p.x - r * 0.85, p.y + r * 0.05, p.x - r * 0.55, p.y - r * 0.62, p.x - r * 0.18, p.y - r * 0.5);
        ctx.bezierCurveTo(p.x - r * 0.05, p.y - r * 0.42, p.x + r * 0.05, p.y - r * 0.42, p.x + r * 0.18, p.y - r * 0.5);
        ctx.bezierCurveTo(p.x + r * 0.55, p.y - r * 0.62, p.x + r * 0.85, p.y + r * 0.05, p.x, p.y + r * 0.62);
        ctx.fill();
        ctx.globalAlpha = 0.45;
        ctx.fillStyle = '#8a5a3a';
        ctx.beginPath();
        ctx.ellipse(p.x - r * 0.62, p.y + r * 0.45, r * 0.42, r * 0.2, 0.4, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Ceres: craters plus the bright salt spots Dawn photographed.
        ctx.globalAlpha = 0.5;
        ctx.fillStyle = '#6e6257';
        for (let i = 0; i < 14; i++) {
          const aa = i * 2.4;
          const dd = Math.sqrt(((i * 37) % 10) / 10) * r * 0.85;
          ctx.beginPath();
          ctx.arc(p.x + Math.cos(aa) * dd, p.y + Math.sin(aa) * dd, r * (0.05 + (i % 4) * 0.025), 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 0.95;
        ctx.fillStyle = '#ffffff';
        for (const [sx, sy] of [[0.18, -0.1], [0.32, 0.02], [-0.4, 0.35]]) {
          ctx.beginPath();
          ctx.arc(p.x + sx * r, p.y + sy * r, Math.max(1.6, r * 0.07), 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
      ctx.restore();
    }

    // Survey marker: pulsing diamond + label.
    const r = (16 + pulse * 7) * s;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(Math.PI / 4 + time * 0.25);
    ctx.strokeStyle = color;
    ctx.globalAlpha = 0.55 + pulse * 0.45;
    ctx.lineWidth = 2;
    const half = Math.max(13, r);
    ctx.strokeRect(-half, -half, half * 2, half * 2);
    ctx.restore();
    ctx.globalAlpha = 1;
    drawLabel((anomaly.surveyed ? '✓ ' : '? ') + anomaly.name.toUpperCase(), p.x, p.y - Math.max(30, r) - 12, color, 13);
    if (camera.zoom >= 0.2) drawLabel(anomaly.type, p.x, p.y + Math.max(30, r) + 20, '#a9bde0', 11);
  }

  function drawAsteroids(world, camera) {
    for (const rock of world.asteroids) {
      const p = worldToScreen(rock.x, rock.y, camera);
      const r = rock.r * 1.25 * camera.zoom;
      if (p.x < -r - 12 || p.x > width + r + 12 || p.y < -r - 12 || p.y > height + r + 12) continue;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(rock.rot);
      ctx.globalAlpha = rock.shade;
      const g = ctx.createLinearGradient(-r, -r, r, r);
      g.addColorStop(0, '#b8a88f');
      g.addColorStop(0.55, '#8a7a68');
      g.addColorStop(1, '#4c4238');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(-r, -r * 0.4);
      ctx.lineTo(-r * 0.3, -r);
      ctx.lineTo(r * 0.8, -r * 0.5);
      ctx.lineTo(r, r * 0.4);
      ctx.lineTo(r * 0.2, r * 0.9);
      ctx.lineTo(-r * 0.7, r * 0.6);
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = rock.shade * 0.7;
      ctx.fillStyle = '#3a332b';
      ctx.beginPath();
      ctx.arc(r * 0.15, r * 0.1, r * 0.24, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  function drawShip(ship, camera, time) {
    const p = worldToScreen(ship.x, ship.y, camera);
    const s = camera.zoom * 1.65;
    // Exhaust trail: the ship's recent path, fading behind it.
    if (ship.trail && ship.trail.length > 1) {
      for (let i = 1; i < ship.trail.length; i++) {
        const a = worldToScreen(ship.trail[i - 1].x, ship.trail[i - 1].y, camera);
        const b = worldToScreen(ship.trail[i].x, ship.trail[i].y, camera);
        ctx.strokeStyle = `rgba(255,170,80,${(i / ship.trail.length) * 0.4})`;
        ctx.lineWidth = (i / ship.trail.length) * 5 * camera.zoom + 0.6;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
    }
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(ship.angle);
    ctx.scale(s, s);
    if (ship.thrusting) {
      const flick = 26 + Math.random() * 20;
      const glow = ctx.createRadialGradient(-16, 0, 0, -16, 0, 34);
      glow.addColorStop(0, 'rgba(255,190,90,0.55)');
      glow.addColorStop(1, 'rgba(255,120,40,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(-16, 0, 34, 0, Math.PI * 2);
      ctx.fill();
      const flame = ctx.createLinearGradient(-14, 0, -14 - flick, 0);
      flame.addColorStop(0, '#fff3c4');
      flame.addColorStop(0.35, 'rgba(255,180,70,0.95)');
      flame.addColorStop(0.7, 'rgba(255,110,40,0.65)');
      flame.addColorStop(1, 'rgba(255,70,20,0)');
      ctx.fillStyle = flame;
      ctx.beginPath();
      ctx.moveTo(-13, -6);
      ctx.quadraticCurveTo(-14 - flick * 0.6, -3, -14 - flick, 0);
      ctx.quadraticCurveTo(-14 - flick * 0.6, 3, -13, 6);
      ctx.closePath();
      ctx.fill();
    }
    // Solar wings.
    ctx.fillStyle = '#2456a8';
    ctx.strokeStyle = '#7fb8ff';
    ctx.lineWidth = 0.8;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(-2, side * 7);
      ctx.lineTo(-13, side * 22);
      ctx.lineTo(-4, side * 23);
      ctx.lineTo(4, side * 8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-6, side * 12);
      ctx.lineTo(0, side * 13);
      ctx.moveTo(-9, side * 17);
      ctx.lineTo(-2, side * 18);
      ctx.stroke();
    }
    // Hull: a swept surveyor silhouette, nose to the right.
    const hull = ctx.createLinearGradient(0, -11, 0, 11);
    hull.addColorStop(0, '#ffffff');
    hull.addColorStop(0.5, '#dbe6f5');
    hull.addColorStop(1, '#8fa3c0');
    ctx.fillStyle = hull;
    ctx.strokeStyle = '#22314d';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(24, 0);
    ctx.quadraticCurveTo(10, -8, -6, -10);
    ctx.lineTo(-13, -13);
    ctx.lineTo(-10, -5);
    ctx.lineTo(-17, -5);
    ctx.lineTo(-17, 5);
    ctx.lineTo(-10, 5);
    ctx.lineTo(-13, 13);
    ctx.lineTo(-6, 10);
    ctx.quadraticCurveTo(10, 8, 24, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Survey stripe + canopy.
    ctx.fillStyle = '#ff8c2e';
    ctx.beginPath();
    ctx.moveTo(20, 0);
    ctx.quadraticCurveTo(8, -5.5, -4, -6.5);
    ctx.lineTo(-4, -3.4);
    ctx.quadraticCurveTo(8, -2.6, 17, 0);
    ctx.quadraticCurveTo(8, 2.6, -4, 3.4);
    ctx.lineTo(-4, 6.5);
    ctx.quadraticCurveTo(8, 5.5, 20, 0);
    ctx.fill();
    const canopy = ctx.createRadialGradient(9, -2, 0, 7, 0, 7);
    canopy.addColorStop(0, '#cfefff');
    canopy.addColorStop(1, '#14507e');
    ctx.fillStyle = canopy;
    ctx.beginPath();
    ctx.ellipse(7, 0, 7.5, 4.2, 0, 0, Math.PI * 2);
    ctx.fill();
    // Blinking nav lights: red port, green starboard, white strobe.
    const blink = Math.sin(time * 5) > 0.2;
    ctx.fillStyle = blink ? '#ff5d5d' : '#7a2a2a';
    ctx.beginPath(); ctx.arc(-12, -12, 2.1, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = blink ? '#5dff8a' : '#2a7a3f';
    ctx.beginPath(); ctx.arc(-12, 12, 2.1, 0, Math.PI * 2); ctx.fill();
    if (Math.sin(time * 7) > 0.86) {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(-16, 0, 2.6, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
    // Shield bubble: calm blue, angry red when low.
    const low = ship.shield < 35;
    ctx.globalAlpha = low ? 0.3 + 0.18 * Math.sin(time * 6) : 0.13;
    ctx.strokeStyle = low ? '#ff5d5d' : '#7fd4ff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 40 * camera.zoom, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  function drawParticles(particles, camera) {
    for (const pt of particles) {
      const p = worldToScreen(pt.x, pt.y, camera);
      ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, Math.max(0.8, pt.size * camera.zoom), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  // The scan answers: a beam from ship to world, rings sweeping the
  // surface, and data motes streaming home along the beam.
  function drawScanBeam(scan, ship, camera, time) {
    if (!scan.active) return;
    const target = worldToScreen(scan.x, scan.y, camera);
    const from = worldToScreen(ship.x, ship.y, camera);
    const progress = scan.elapsed / scan.duration;
    const beam = ctx.createLinearGradient(from.x, from.y, target.x, target.y);
    beam.addColorStop(0, 'rgba(160,230,255,0.95)');
    beam.addColorStop(1, 'rgba(127,212,255,0.25)');
    ctx.strokeStyle = beam;
    ctx.lineWidth = 2.6;
    ctx.setLineDash([9, 6]);
    ctx.lineDashOffset = -time * 90;
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(target.x, target.y);
    ctx.stroke();
    ctx.setLineDash([]);
    // Cone of light around the beam.
    ctx.fillStyle = 'rgba(127,212,255,0.07)';
    const ang = Math.atan2(target.y - from.y, target.x - from.x);
    const dist = Math.hypot(target.x - from.x, target.y - from.y);
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(from.x + Math.cos(ang - 0.16) * dist, from.y + Math.sin(ang - 0.16) * dist);
    ctx.lineTo(from.x + Math.cos(ang + 0.16) * dist, from.y + Math.sin(ang + 0.16) * dist);
    ctx.closePath();
    ctx.fill();
    // Data motes flowing back to the ship.
    ctx.fillStyle = '#cfefff';
    for (let i = 0; i < 9; i++) {
      const t = ((time * 0.9 + i / 9) % 1);
      const x = target.x + (from.x - target.x) * t;
      const y = target.y + (from.y - target.y) * t + Math.sin(time * 6 + i * 2.1) * 5;
      ctx.globalAlpha = 0.35 + t * 0.65;
      ctx.beginPath();
      ctx.arc(x, y, 2.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    // Sweeping rings + progress arc on the target.
    for (let i = 0; i < 2; i++) {
      const rr = (26 + ((progress + i * 0.5) % 1) * 120) * camera.zoom;
      ctx.strokeStyle = `rgba(127,212,255,${0.75 - ((progress + i * 0.5) % 1) * 0.55})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(target.x, target.y, rr, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(127,212,255,0.35)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(target.x, target.y, 34 * camera.zoom + 12, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#aee6ff';
    ctx.beginPath();
    ctx.arc(target.x, target.y, 34 * camera.zoom + 12, -Math.PI / 2, -Math.PI / 2 + progress * Math.PI * 2);
    ctx.stroke();
    drawLabel(`SCANNING ${scan.target ? scan.target.name.toUpperCase() : ''} ${Math.round(progress * 100)}%`,
      target.x, target.y + 64 * camera.zoom + 34, '#cfefff', 14);
  }

  function drawNavTarget(ship, camera, time) {
    if (!ship.navTarget) return;
    const p = worldToScreen(ship.navTarget.x, ship.navTarget.y, camera);
    const shipP = worldToScreen(ship.x, ship.y, camera);
    ctx.setLineDash([7, 7]);
    ctx.lineDashOffset = -time * 40;
    ctx.strokeStyle = 'rgba(127, 212, 255, 0.55)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(shipP.x, shipP.y);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
    ctx.setLineDash([]);
    const pulse = 11 + Math.sin(time * 4) * 2.5;
    ctx.strokeStyle = '#7fd4ff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(p.x, p.y, pulse, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(p.x - 17, p.y); ctx.lineTo(p.x - 6, p.y);
    ctx.moveTo(p.x + 6, p.y); ctx.lineTo(p.x + 17, p.y);
    ctx.moveTo(p.x, p.y - 17); ctx.lineTo(p.x, p.y - 6);
    ctx.moveTo(p.x, p.y + 6); ctx.lineTo(p.x, p.y + 17);
    ctx.stroke();
    const dist = Math.round(Math.hypot(ship.navTarget.x - ship.x, ship.navTarget.y - ship.y) / 10);
    drawLabel(`${dist} km`, p.x, p.y + 30, '#a9d8f5', 11);
  }

  function drawDistress(event, camera, time) {
    if (!event || event.kind !== 'distress' || !event.active) return;
    const p = worldToScreen(event.x, event.y, camera);
    const pulse = 0.5 + 0.5 * Math.sin(time * 5);
    ctx.strokeStyle = `rgba(255,120,90,${0.5 + pulse * 0.5})`;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 20 + pulse * 14, 0, Math.PI * 2);
    ctx.stroke();
    drawLabel('⚠ DISTRESS BEACON', p.x, p.y - 44, '#ffb09a', 13);
  }

  function drawOffscreenMarkers(world, ship, camera) {
    const targets = [];
    for (const planet of world.planets) {
      if (planet.surveyed) continue;
      const pos = planetPosition(planet, world.time);
      targets.push({ x: pos.x, y: pos.y, color: planet.color, name: planet.name });
    }
    for (const anomaly of world.anomalies) {
      if (anomaly.surveyed) continue;
      targets.push({ x: anomaly.x, y: anomaly.y, color: '#ffd66a', name: anomaly.name });
    }
    const st = worldToScreen(world.station.x, world.station.y, camera);
    if ((ship.fuel < 35 || ship.shield < 45) && (st.x < 0 || st.x > width || st.y < 0 || st.y > height)) {
      targets.push({ x: world.station.x, y: world.station.y, color: '#7fd4ff', name: 'Gateway' });
    }
    for (const t of targets) {
      const p = worldToScreen(t.x, t.y, camera);
      if (p.x > 40 && p.x < width - 40 && p.y > 70 && p.y < height - 60) continue;
      const cx = Math.max(34, Math.min(width - 34, p.x));
      const cy = Math.max(76, Math.min(height - 64, p.y));
      const angle = Math.atan2(p.y - cy, p.x - cx);
      const dist = Math.round(Math.hypot(t.x - ship.x, t.y - ship.y) / 10);
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(angle);
      ctx.fillStyle = t.color;
      ctx.strokeStyle = 'rgba(0,0,0,0.6)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(13, 0);
      ctx.lineTo(-8, -8);
      ctx.lineTo(-8, 8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      drawLabel(`${t.name} ${dist}`, cx, cy + 24, '#c9d6f2', 10);
    }
  }

  // The chart in miniature: every world, the gate, the anomalies and
  // you — bottom-left, always live.
  function drawMinimap(world, ship, camera, event) {
    const size = 168;
    const x0 = 14;
    const y0 = height - size - 14;
    const scale = (size / 2 - 8) / CONFIG.worldRadius;
    const mx = (wx) => x0 + size / 2 + wx * scale;
    const my = (wy) => y0 + size / 2 + wy * scale;
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.55)';
    ctx.shadowBlur = 18;
    ctx.shadowOffsetY = 6;
    const glass = ctx.createLinearGradient(x0, y0, x0, y0 + size);
    glass.addColorStop(0, 'rgba(18,32,58,0.88)');
    glass.addColorStop(1, 'rgba(7,12,26,0.84)');
    ctx.fillStyle = glass;
    ctx.strokeStyle = 'rgba(127,212,255,0.45)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(x0, y0, size, size, 16);
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    ctx.clip();
    // Header strip: the chart names itself.
    ctx.fillStyle = 'rgba(127,212,255,0.1)';
    ctx.fillRect(x0, y0, size, 21);
    ctx.strokeStyle = 'rgba(127,212,255,0.25)';
    ctx.beginPath();
    ctx.moveTo(x0, y0 + 21);
    ctx.lineTo(x0 + size, y0 + 21);
    ctx.stroke();
    // Orbit rings.
    ctx.strokeStyle = 'rgba(160,180,255,0.16)';
    ctx.lineWidth = 0.8;
    for (const planet of world.planets) {
      ctx.beginPath();
      ctx.arc(mx(0), my(0), planet.orbitRadius * scale, 0, Math.PI * 2);
      ctx.stroke();
    }
    // Asteroid belt band.
    ctx.strokeStyle = 'rgba(190,165,130,0.20)';
    ctx.lineWidth = 320 * scale;
    ctx.beginPath();
    ctx.arc(mx(0), my(0), 1800 * scale, 0, Math.PI * 2);
    ctx.stroke();
    // Star.
    ctx.fillStyle = '#ffd76a';
    ctx.beginPath();
    ctx.arc(mx(0), my(0), 4.5, 0, Math.PI * 2);
    ctx.fill();
    // Planets.
    for (const planet of world.planets) {
      const pos = planetPosition(planet, world.time);
      ctx.fillStyle = planet.surveyed ? '#8fe3a8' : planet.color;
      ctx.beginPath();
      ctx.arc(mx(pos.x), my(pos.y), Math.max(2.6, planet.size * scale * 1.5), 0, Math.PI * 2);
      ctx.fill();
      if (planet.surveyed) {
        ctx.strokeStyle = 'rgba(143,227,168,0.8)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(mx(pos.x), my(pos.y), Math.max(4.5, planet.size * scale * 1.5 + 2), 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    // Anomalies as gold diamonds.
    for (const anomaly of world.anomalies) {
      ctx.save();
      ctx.translate(mx(anomaly.x), my(anomaly.y));
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = anomaly.surveyed ? '#8fe3a8' : '#ffd66a';
      ctx.fillRect(-3, -3, 6, 6);
      ctx.restore();
    }
    // Station.
    ctx.strokeStyle = '#7fd4ff';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(mx(world.station.x), my(world.station.y), 4.5, 0, Math.PI * 2);
    ctx.stroke();
    // Distress beacon.
    if (event && event.kind === 'distress' && event.active) {
      ctx.fillStyle = '#ff7a5c';
      ctx.beginPath();
      ctx.arc(mx(event.x), my(event.y), 4, 0, Math.PI * 2);
      ctx.fill();
    }
    // Camera view box.
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 1;
    const vw = (width / camera.zoom) * scale;
    const vh = (height / camera.zoom) * scale;
    ctx.strokeRect(mx(camera.x) - vw / 2, my(camera.y) - vh / 2, vw, vh);
    // You, with a heading tick.
    ctx.save();
    ctx.translate(mx(ship.x), my(ship.y));
    ctx.rotate(ship.angle);
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#22314d';
    ctx.beginPath();
    ctx.moveTo(7, 0);
    ctx.lineTo(-5, -4.5);
    ctx.lineTo(-5, 4.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    ctx.restore();
    drawLabel('✦ SOLAR SYSTEM', x0 + size / 2, y0 + 14.5, '#a5e2ff', 10.5);
  }

  function render(state) {
    const { world, ship, camera, particles, scan, time, event, docked } = state;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawStarfield(world, camera, time);
    const center = worldToScreen(0, 0, camera);
    ctx.strokeStyle = 'rgba(160, 180, 255, 0.14)';
    ctx.setLineDash([4, 10]);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(center.x, center.y, CONFIG.worldRadius * camera.zoom, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    drawStar(world, camera, time);
    drawAsteroids(world, camera);
    for (const planet of world.planets) drawPlanet(planet, world, ship, camera, time);
    drawStation(world, camera, time, docked);
    for (const anomaly of world.anomalies) drawAnomaly(anomaly, camera, time);
    drawDistress(event, camera, time);
    drawNavTarget(ship, camera, time);
    drawParticles(particles, camera);
    drawScanBeam(scan, ship, camera, time);
    drawShip(ship, camera, time);
    drawOffscreenMarkers(world, ship, camera);
    drawMinimap(world, ship, camera, event);
    // Vignette: space closes in at the edges.
    const vig = ctx.createRadialGradient(width / 2, height / 2, Math.min(width, height) * 0.42, width / 2, height / 2, Math.max(width, height) * 0.78);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(0,0,0,0.42)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, width, height);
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
