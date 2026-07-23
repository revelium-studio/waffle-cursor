import GUI from 'https://cdn.jsdelivr.net/npm/lil-gui@0.19/+esm';

/* ------------------------------------------------------------------ *
 *  Waffle Cursor
 *  A speed-reactive pointer trail. The pointer paints energy into a
 *  low-res grid buffer, the buffer decays every frame (the fall-off
 *  "snake"), and each cell is rendered through the active preset:
 *  unicode glyphs, waffle halftone, portholes or scanlines.
 * ------------------------------------------------------------------ */

const PRESETS = {
  'ASCII Unicode': 'unicode',
  'ASCII Waffle': 'waffle',
  'ASCII Porthole': 'porthole',
  'ASCII Lines': 'lines',
};

const params = {
  preset: 'ASCII Waffle',

  // cursor
  radius: 60,          // px — footprint of the brush
  softness: 0.65,      // 0 hard edge .. 1 gaussian falloff
  friction: 0.12,      // follower lerp — lower = lazier snake
  speedBoost: 0.8,     // how much velocity inflates radius + energy

  // trail
  persistence: 0.93,   // per-frame decay — higher = longer tail

  // pattern
  cellSize: 11,
  gamma: 1.6,
  phase: 0.5,
  animatePhase: false,
  idleLevel: 0.05,     // faint resting texture, like the reference

  // colors
  ink: '#f2f2f2',
  paper: '#101010',

  reset() {
    trail.fill(0);
  },
};

const canvas = document.getElementById('scene');
const ctx = canvas.getContext('2d');

let W = 0, H = 0, DPR = 1;
let cols = 0, rows = 0;
let trail = new Float32Array(0);
let idleLayer = null; // cached offscreen canvas with the resting texture

const mouse = { x: innerWidth / 2, y: innerHeight / 2, active: false };
const follower = { x: innerWidth / 2, y: innerHeight / 2, px: innerWidth / 2, py: innerHeight / 2 };
let animPhase = 0;

const GLYPH_RAMP = ' ·:∙+=≠*◊#%@';

/* ---------------------------------- setup ---------------------------------- */

function resize() {
  DPR = Math.min(devicePixelRatio || 1, 2);
  W = innerWidth;
  H = innerHeight;
  canvas.width = W * DPR;
  canvas.height = H * DPR;
  rebuildGrid();
}

function rebuildGrid() {
  cols = Math.ceil(W / params.cellSize);
  rows = Math.ceil(H / params.cellSize);
  trail = new Float32Array(cols * rows);
  buildIdleLayer();
}

/* The dim always-on texture behind the trail (pre-rendered for speed). */
function buildIdleLayer() {
  idleLayer = document.createElement('canvas');
  idleLayer.width = W * DPR;
  idleLayer.height = H * DPR;
  const ic = idleLayer.getContext('2d');
  ic.scale(DPR, DPR);
  ic.fillStyle = params.paper;
  ic.fillRect(0, 0, W, H);
  if (params.idleLevel <= 0.001) return;

  const c = params.cellSize;
  ic.fillStyle = params.ink;
  ic.globalAlpha = params.idleLevel;
  for (let gy = 0; gy < rows; gy++) {
    for (let gx = 0; gx < cols; gx++) {
      // pseudo-random but stable per cell, gives the woven look of the reference
      const n = Math.sin(gx * 12.9898 + gy * 78.233) * 43758.5453;
      const r = n - Math.floor(n);
      const s = 0.8 + r * 1.2;
      ic.fillRect(gx * c + c / 2 - s / 2, gy * c + c / 2 - s / 2, s, s);
    }
  }
  ic.globalAlpha = 1;
}

/* ---------------------------------- input ---------------------------------- */

addEventListener('pointermove', (e) => {
  mouse.x = e.clientX;
  mouse.y = e.clientY;
  mouse.active = true;
});
addEventListener('pointerleave', () => (mouse.active = false));
addEventListener('touchmove', (e) => {
  const t = e.touches[0];
  mouse.x = t.clientX;
  mouse.y = t.clientY;
  mouse.active = true;
}, { passive: true });
addEventListener('resize', resize);

/* -------------------------------- simulation ------------------------------- */

function stamp(x, y, radiusPx, energy) {
  const c = params.cellSize;
  const rCells = radiusPx / c;
  const cx = x / c;
  const cy = y / c;
  const x0 = Math.max(0, Math.floor(cx - rCells));
  const x1 = Math.min(cols - 1, Math.ceil(cx + rCells));
  const y0 = Math.max(0, Math.floor(cy - rCells));
  const y1 = Math.min(rows - 1, Math.ceil(cy + rCells));
  const soft = 0.15 + params.softness * 3.5;

  for (let gy = y0; gy <= y1; gy++) {
    for (let gx = x0; gx <= x1; gx++) {
      const dx = gx + 0.5 - cx;
      const dy = gy + 0.5 - cy;
      const d = Math.sqrt(dx * dx + dy * dy) / rCells;
      if (d > 1) continue;
      // smooth falloff, sharpened or relaxed by softness
      const fall = Math.pow(1 - d, soft);
      const i = gy * cols + gx;
      trail[i] = Math.min(1.5, trail[i] + fall * energy);
    }
  }
}

function simulate() {
  // decay — this is what leaves the fall-off tail behind
  const decay = params.persistence;
  for (let i = 0; i < trail.length; i++) {
    trail[i] *= decay;
    if (trail[i] < 0.002) trail[i] = 0;
  }

  if (!mouse.active) return;

  // lazy follower (friction) — the head of the snake
  follower.px = follower.x;
  follower.py = follower.y;
  follower.x += (mouse.x - follower.x) * params.friction;
  follower.y += (mouse.y - follower.y) * params.friction;

  const vx = follower.x - follower.px;
  const vy = follower.y - follower.py;
  const speed = Math.sqrt(vx * vx + vy * vy);
  const speedN = Math.min(speed / 40, 1); // 0..1

  // speed drives both the footprint and the deposited energy:
  // at speedBoost 0 the brush is constant, at 1 it swells from 0.5x to 1.5x
  const swell = 1 + params.speedBoost * (speedN - 0.5);
  const radius = params.radius * swell;
  const energy = 0.15 + speedN * (0.55 * params.speedBoost + 0.1);

  // stamp along the segment so fast moves stay continuous
  const steps = Math.max(1, Math.ceil(speed / (params.cellSize * 0.75)));
  for (let s = 0; s < steps; s++) {
    const t = steps === 1 ? 1 : s / (steps - 1);
    stamp(
      follower.px + (follower.x - follower.px) * t,
      follower.py + (follower.y - follower.py) * t,
      radius,
      energy / steps * 1.6
    );
  }
}

/* --------------------------------- rendering -------------------------------- */

function render() {
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.drawImage(idleLayer, 0, 0, W, H);

  const c = params.cellSize;
  const mode = PRESETS[params.preset];
  const g = params.gamma;
  const ph = params.animatePhase ? (animPhase % 1) : params.phase;

  ctx.fillStyle = params.ink;
  ctx.strokeStyle = params.ink;

  if (mode === 'unicode') {
    ctx.font = `${Math.round(c * 1.05)}px "SF Mono", Menlo, monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
  }

  for (let gy = 0; gy < rows; gy++) {
    const rowOffset = (gy % 2 === 1 ? ph : 0) * c; // waffle weave shift
    for (let gx = 0; gx < cols; gx++) {
      const raw = trail[gy * cols + gx];
      if (raw < 0.01) continue;

      const v = Math.pow(Math.min(raw, 1), g);
      if (v < 0.01) continue;

      const x = gx * c;
      const y = gy * c;

      switch (mode) {
        case 'waffle': {
          // halftone square whose size follows intensity
          const s = Math.max(0.5, v * (c - 1));
          ctx.globalAlpha = Math.min(1, 0.25 + v);
          let px = x + c / 2 - s / 2 + rowOffset;
          if (px > W) px -= cols * c;
          ctx.fillRect(px, y + c / 2 - s / 2, s, s);
          break;
        }
        case 'unicode': {
          const idx = Math.min(GLYPH_RAMP.length - 1, Math.floor(v * GLYPH_RAMP.length));
          const ch = GLYPH_RAMP[idx];
          if (ch === ' ') break;
          ctx.globalAlpha = Math.min(1, 0.35 + v * 0.8);
          ctx.fillText(ch, x + c / 2, y + c / 2);
          break;
        }
        case 'porthole': {
          const r = Math.max(0.4, v * (c * 0.48));
          ctx.globalAlpha = Math.min(1, 0.3 + v * 0.9);
          ctx.lineWidth = Math.max(0.6, c * 0.09);
          ctx.beginPath();
          ctx.arc(x + c / 2, y + c / 2, r, 0, Math.PI * 2);
          ctx.stroke();
          if (v > 0.55) {
            ctx.beginPath();
            ctx.arc(x + c / 2, y + c / 2, r * (0.35 + ph * 0.3), 0, Math.PI * 2);
            ctx.fill();
          }
          break;
        }
        case 'lines': {
          const h = Math.max(0.5, v * (c * 0.85));
          ctx.globalAlpha = Math.min(1, 0.3 + v * 0.85);
          ctx.fillRect(x, y + c / 2 - h / 2, c, h);
          break;
        }
      }
    }
  }
  ctx.globalAlpha = 1;
}

/* ----------------------------------- loop ----------------------------------- */

function tick() {
  animPhase += 0.004;
  simulate();
  render();
  requestAnimationFrame(tick);
}

/* ----------------------------------- gui ------------------------------------ */

function buildGui() {
  const gui = new GUI({ title: 'waffle cursor' });

  gui.add(params, 'preset', Object.keys(PRESETS)).name('preset');

  const cursor = gui.addFolder('cursor');
  cursor.add(params, 'radius', 10, 200, 1).name('radius (px)');
  cursor.add(params, 'softness', 0, 1, 0.01).name('softness');
  cursor.add(params, 'friction', 0.02, 0.5, 0.005).name('friction');
  cursor.add(params, 'speedBoost', 0, 1, 0.01).name('speed influence');

  const trailF = gui.addFolder('trail');
  trailF.add(params, 'persistence', 0.7, 0.99, 0.005).name('length (decay)');

  const pattern = gui.addFolder('pattern');
  pattern.add(params, 'cellSize', 6, 28, 1).name('cell size').onFinishChange(rebuildGrid);
  pattern.add(params, 'gamma', 0.4, 3.5, 0.05).name('gamma');
  pattern.add(params, 'phase', 0, 1, 0.01).name('phase');
  pattern.add(params, 'animatePhase').name('animate phase');
  pattern.add(params, 'idleLevel', 0, 0.25, 0.005).name('idle texture').onFinishChange(buildIdleLayer);

  const colors = gui.addFolder('colors');
  colors.addColor(params, 'ink').name('ink').onFinishChange(buildIdleLayer);
  colors.addColor(params, 'paper').name('paper').onFinishChange(() => {
    document.body.style.background = params.paper;
    buildIdleLayer();
  });

  gui.add(params, 'reset').name('clear trail');
}

/* ---------------------------------- start ----------------------------------- */

resize();
buildGui();
tick();
