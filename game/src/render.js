// BECAK TURBO — pseudo-3D night-market renderer.
// Reads simulation state, never mutates it. Everything is drawn with canvas
// primitives: road segments, warung stalls, lantern poles, banana trees, a
// ferris wheel, and rear-view becak (pedicab) sprites with pedalling drivers.

import { TRACK, SEG_LEN, SEG_COUNT, TRACK_LEN, TOTAL_LAPS, ITEMS, buildMinimap, formatTime } from './sim.js';
import { clamp, lerp } from './random.js';

export const W = 1280;
export const H = 800;
const DRAW_SEGS = 72;
const FOCAL_X = 2650;
const HORIZON = 296;
const MINIMAP = buildMinimap();

const LANTERN_COLORS = ['#ffd23f', '#ff7ab6', '#37e0c8', '#ff8c42', '#c77dff'];

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, str, x, y, size, color, align = 'left', weight = 800) {
  ctx.font = `${weight} ${size}px "Trebuchet MS", Verdana, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(10,6,24,0.85)';
  ctx.fillText(str, x + 2, y + 2);
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}

function pill(ctx, str, x, y, size, bg, fg, align = 'center') {
  ctx.font = `800 ${size}px "Trebuchet MS", Verdana, sans-serif`;
  const w = ctx.measureText(str).width + 26;
  const px = align === 'center' ? x - w / 2 : x;
  ctx.fillStyle = bg;
  rr(ctx, px, y - size * 0.78, w, size * 1.56, size * 0.78);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 2;
  ctx.stroke();
  text(ctx, str, px + w / 2, y + 1, size, fg, 'center');
  return w;
}

// ---------- background ----------

function drawSky(ctx, state) {
  const g = ctx.createLinearGradient(0, 0, 0, HORIZON + 90);
  g.addColorStop(0, '#12082e');
  g.addColorStop(0.55, '#33135c');
  g.addColorStop(0.85, '#7b2a63');
  g.addColorStop(1, '#c94f4f');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  // Stars (deterministic scatter).
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  for (let i = 0; i < 130; i++) {
    const sx = (i * 173.3) % W;
    const sy = (i * 97.7) % 240;
    const tw = 0.5 + 0.5 * Math.sin(state.tick * 0.05 + i * 1.7);
    ctx.globalAlpha = 0.25 + tw * 0.65;
    ctx.fillRect(sx, sy, i % 7 === 0 ? 3 : 2, i % 7 === 0 ? 3 : 2);
  }
  ctx.globalAlpha = 1;

  // Moon with halo.
  const moon = ctx.createRadialGradient(1120, 84, 8, 1120, 84, 90);
  moon.addColorStop(0, 'rgba(255,240,200,0.9)');
  moon.addColorStop(0.35, 'rgba(255,240,200,0.28)');
  moon.addColorStop(1, 'rgba(255,240,200,0)');
  ctx.fillStyle = moon;
  ctx.fillRect(1010, 0, 220, 200);
  ctx.fillStyle = '#fff3cf';
  ctx.beginPath(); ctx.arc(1120, 84, 34, 0, 6.29); ctx.fill();
  ctx.fillStyle = 'rgba(220,190,140,0.55)';
  ctx.beginPath(); ctx.arc(1106, 72, 7, 0, 6.29); ctx.fill();
  ctx.beginPath(); ctx.arc(1132, 96, 5, 0, 6.29); ctx.fill();

  drawFerrisWheel(ctx, state);
  drawRooftops(ctx);
  drawStringLights(ctx, state);
}

function drawFerrisWheel(ctx, state) {
  const cx = 348;
  const cy = 192;
  const radius = 102;
  const rot = state.tick * 0.0016;
  ctx.strokeStyle = 'rgba(20,10,40,0.9)';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(cx - 58, HORIZON + 26); ctx.lineTo(cx, cy);
  ctx.lineTo(cx + 58, HORIZON + 26);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,210,63,0.75)';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(cx, cy, radius, 0, 6.29); ctx.stroke();
  ctx.beginPath(); ctx.arc(cx, cy, radius * 0.72, 0, 6.29); ctx.stroke();
  for (let i = 0; i < 10; i++) {
    const a = rot + (i / 10) * Math.PI * 2;
    const gx = cx + Math.cos(a) * radius;
    const gy = cy + Math.sin(a) * radius;
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(gx, gy); ctx.stroke();
    ctx.fillStyle = LANTERN_COLORS[i % LANTERN_COLORS.length];
    rr(ctx, gx - 13, gy - 2, 26, 20, 6); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,220,0.95)';
    ctx.fillRect(gx - 8, gy + 3, 16, 8);
  }
  ctx.fillStyle = '#ffd23f';
  ctx.beginPath(); ctx.arc(cx, cy, 10, 0, 6.29); ctx.fill();
}

function drawRooftops(ctx) {
  ctx.fillStyle = '#1d0f38';
  const roofs = [0, 90, 210, 330, 470, 610, 760, 900, 1040, 1170];
  const heights = [52, 78, 44, 66, 38, 72, 48, 84, 56, 64];
  for (let i = 0; i < roofs.length; i++) {
    const x = roofs[i];
    const h = heights[i];
    ctx.fillRect(x, HORIZON + 24 - h, 150, h);
    ctx.beginPath();
    ctx.moveTo(x - 8, HORIZON + 24 - h);
    ctx.lineTo(x + 75, HORIZON - h - 26);
    ctx.lineTo(x + 158, HORIZON + 24 - h);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,205,110,0.9)';
    for (let wy = 0; wy < 2; wy++) {
      for (let wx = 0; wx < 3; wx++) {
        if ((i + wx + wy) % 3 !== 0) ctx.fillRect(x + 22 + wx * 42, HORIZON + 2 - h + wy * 26, 13, 16);
      }
    }
    ctx.fillStyle = '#1d0f38';
  }
}

function drawStringLights(ctx, state) {
  for (const [x0, x1, sag] of [[-20, 430, 54], [850, 1300, 54]]) {
    ctx.strokeStyle = 'rgba(0,0,0,0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x0, 26);
    ctx.quadraticCurveTo((x0 + x1) / 2, 26 + sag * 2, x1, 26);
    ctx.stroke();
    for (let i = 1; i < 12; i++) {
      const t = i / 12;
      const bx = lerp(x0, x1, t);
      const by = 26 + sag * 2 * 2 * t * (1 - t) + 8;
      const flicker = 0.75 + 0.25 * Math.sin(state.tick * 0.09 + i * 2.3);
      ctx.globalAlpha = flicker;
      ctx.fillStyle = LANTERN_COLORS[i % LANTERN_COLORS.length];
      ctx.beginPath(); ctx.ellipse(bx, by, 7, 10, 0, 0, 6.29); ctx.fill();
      ctx.globalAlpha = 1;
    }
  }
}

// ---------- road projection ----------

function projectRoad(state) {
  const player = state.player;
  const camBack = state.phase === 'grid' || state.phase === 'countdown' ? 13.5 : 10.5;
  const camTotal = player.total - camBack;
  const camX = player.x * 0.9;
  const baseIdx = Math.floor(camTotal / SEG_LEN);
  const basePct = (camTotal - baseIdx * SEG_LEN) / SEG_LEN;
  const pts = [];
  let offset = 0;
  let dx = -(TRACK[((baseIdx % SEG_COUNT) + SEG_COUNT) % SEG_COUNT].curve * basePct * 0.012);
  for (let n = 0; n <= DRAW_SEGS; n++) {
    const segIdx = baseIdx + n;
    const seg = TRACK[((segIdx % SEG_COUNT) + SEG_COUNT) % SEG_COUNT];
    const dist = Math.max(2.2, n * SEG_LEN - basePct * SEG_LEN + SEG_LEN * 0.5);
    offset += dx;
    dx += seg.curve * 0.011;
    const cx = W / 2 + (offset - camX) * (FOCAL_X / dist);
    const y = HORIZON + (4300 - seg.y * 120) / dist;
    const halfW = FOCAL_X / dist;
    pts.push({ n, segIdx, seg, dist, cx, y, halfW });
  }
  return { pts, camTotal, camBack };
}

function quad(ctx, x1, y1, x2, y2, x3, y3, x4, y4, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.lineTo(x3, y3); ctx.lineTo(x4, y4);
  ctx.closePath(); ctx.fill();
}

function drawRoad(ctx, proj) {
  const { pts } = proj;
  let maxY = H + 40;
  for (let n = DRAW_SEGS - 1; n >= 0; n--) {
    const p1 = pts[n];
    const p2 = pts[n + 1];
    if (p1.y >= maxY && n > 4) continue;
    maxY = Math.min(maxY, p1.y);
    const band = Math.floor(p1.segIdx / 2) % 2 === 0;
    // Ground: night-market earth, alternating deep teal / plum bands.
    ctx.fillStyle = band ? '#173f3a' : '#1d4a42';
    ctx.fillRect(0, p2.y, W, p1.y - p2.y + 1);
    // Scattered market glow: stall lights and crowd specks on the earth,
    // deterministic per segment so the ground does not swim.
    if (p1.y - p2.y > 3) {
      for (let k = 0; k < 7; k++) {
        const seedN = Math.abs(Math.sin(p1.segIdx * 127.1 + k * 311.7)) * 43758.5;
        const frac = seedN - Math.floor(seedN);
        const gx = frac * W;
        if (Math.abs(gx - p1.cx) < p1.halfW * 1.25) continue;
        const gy = p2.y + (p1.y - p2.y) * (0.25 + 0.6 * ((k * 37) % 10) / 10);
        const gr = clamp(p1.halfW * 0.02, 1, 7);
        ctx.fillStyle = LANTERN_COLORS[(k + Math.abs(p1.segIdx)) % LANTERN_COLORS.length];
        ctx.globalAlpha = 0.5;
        ctx.beginPath(); ctx.ellipse(gx, gy, gr * 1.8, gr * 0.7, 0, 0, 6.29); ctx.fill();
        ctx.globalAlpha = 1;
      }
    }
    // Rumble strips in lantern red / cream.
    const r1 = p1.halfW * 1.14;
    const r2 = p2.halfW * 1.14;
    quad(ctx, p1.cx - r1, p1.y, p1.cx + r1, p1.y, p2.cx + r2, p2.y, p2.cx - r2, p2.y,
      band ? '#c93b3b' : '#f3e5c8');
    // Asphalt with a warm night tint.
    quad(ctx, p1.cx - p1.halfW, p1.y, p1.cx + p1.halfW, p1.y,
      p2.cx + p2.halfW, p2.y, p2.cx - p2.halfW, p2.y,
      band ? '#3d3a52' : '#45415e');
    // Lane dashes.
    if (Math.floor(p1.segIdx) % 2 === 0) {
      for (const lane of [-0.34, 0.34]) {
        const w1 = p1.halfW * 0.035;
        const w2 = p2.halfW * 0.035;
        quad(ctx,
          p1.cx + lane * p1.halfW - w1, p1.y, p1.cx + lane * p1.halfW + w1, p1.y,
          p2.cx + lane * p2.halfW + w2, p2.y, p2.cx + lane * p2.halfW - w2, p2.y,
          'rgba(255,225,150,0.85)');
      }
    }
    // Start / finish checker line.
    if (((p1.segIdx % SEG_COUNT) + SEG_COUNT) % SEG_COUNT === 0) {
      for (let c = 0; c < 8; c++) {
        const fx1 = -1 + c * 0.25;
        const fx2 = fx1 + 0.25;
        quad(ctx,
          p1.cx + fx1 * p1.halfW, p1.y, p1.cx + fx2 * p1.halfW, p1.y,
          p2.cx + fx2 * p2.halfW, p2.y, p2.cx + fx1 * p2.halfW, p2.y,
          c % 2 === 0 ? '#111111' : '#ffffff');
      }
    }
  }
}

// ---------- roadside sprites ----------

function drawLanternPole(ctx, x, y, s, colorIdx) {
  const h = 150 * s;
  ctx.strokeStyle = '#2a1a12';
  ctx.lineWidth = Math.max(1, 7 * s);
  ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - h); ctx.stroke();
  const glow = ctx.createRadialGradient(x, y - h, 2, x, y - h, 52 * s);
  const col = LANTERN_COLORS[colorIdx % LANTERN_COLORS.length];
  glow.addColorStop(0, col);
  glow.addColorStop(1, 'rgba(255,210,63,0)');
  ctx.globalAlpha = 0.5;
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(x, y - h, 52 * s, 0, 6.29); ctx.fill();
  ctx.globalAlpha = 1;
  ctx.fillStyle = col;
  ctx.beginPath(); ctx.ellipse(x, y - h, 17 * s, 24 * s, 0, 0, 6.29); ctx.fill();
  ctx.strokeStyle = 'rgba(90,40,10,0.8)';
  ctx.lineWidth = Math.max(1, 2 * s);
  ctx.beginPath(); ctx.ellipse(x, y - h, 9 * s, 24 * s, 0, 0, 6.29); ctx.stroke();
  ctx.fillStyle = '#8a5a1d';
  ctx.fillRect(x - 8 * s, y - h - 29 * s, 16 * s, 6 * s);
  ctx.fillRect(x - 2 * s, y - h + 24 * s, 4 * s, 16 * s);
}

function drawWarung(ctx, x, y, s, flip, idx) {
  const w = 230 * s;
  const h = 130 * s;
  const awning = ['#e63b2e', '#1b9aaa', '#f5a623', '#7b2ff7'][idx % 4];
  // Counter + body.
  ctx.fillStyle = '#5a3a22';
  ctx.fillRect(x - w / 2, y - h * 0.55, w, h * 0.55);
  ctx.fillStyle = '#7a4e2c';
  ctx.fillRect(x - w / 2, y - h * 0.62, w, h * 0.1);
  // Glowing interior.
  ctx.fillStyle = '#ffca7a';
  ctx.fillRect(x - w * 0.4, y - h * 0.98, w * 0.8, h * 0.4);
  ctx.fillStyle = 'rgba(120,60,20,0.85)';
  for (let i = 0; i < 4; i++) ctx.fillRect(x - w * 0.34 + i * w * 0.19, y - h * 0.86, w * 0.1, h * 0.16);
  // Striped awning.
  for (let i = 0; i < 6; i++) {
    ctx.fillStyle = i % 2 === 0 ? awning : '#fff6e5';
    const ax = x - w * 0.56 + i * w * 0.187;
    ctx.beginPath();
    ctx.moveTo(ax, y - h * 0.98);
    ctx.lineTo(ax + w * 0.187, y - h * 0.98);
    ctx.lineTo(ax + w * 0.22, y - h * 1.22);
    ctx.lineTo(ax - w * 0.03, y - h * 1.22);
    ctx.closePath(); ctx.fill();
  }
  // Sign board.
  if (s > 0.16) {
    ctx.fillStyle = '#20142e';
    rr(ctx, x - w * 0.34, y - h * 1.48, w * 0.68, h * 0.26, 6 * s); ctx.fill();
    const signs = ['WARUNG', 'SATE', 'KOPI', 'MIE GORENG', 'ES TEH', 'BAKSO'];
    text(ctx, signs[idx % signs.length], x, y - h * 1.35, Math.max(9, 30 * s), '#ffd23f', 'center');
  }
  // Stools.
  ctx.fillStyle = flip ? '#1b9aaa' : '#e63b2e';
  for (const sx of [-0.32, 0.05, 0.36]) {
    ctx.fillRect(x + sx * w - 11 * s, y - 26 * s, 22 * s, 8 * s);
    ctx.fillRect(x + sx * w - 8 * s, y - 18 * s, 5 * s, 18 * s);
    ctx.fillRect(x + sx * w + 4 * s, y - 18 * s, 5 * s, 18 * s);
  }
}

function drawBananaTree(ctx, x, y, s) {
  const h = 190 * s;
  ctx.strokeStyle = '#3f6b35';
  ctx.lineWidth = Math.max(1, 12 * s);
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.quadraticCurveTo(x + 14 * s, y - h * 0.6, x + 6 * s, y - h);
  ctx.stroke();
  ctx.strokeStyle = '#4caf50';
  ctx.lineWidth = Math.max(1, 9 * s);
  for (let i = 0; i < 6; i++) {
    const a = -2.7 + i * 0.52;
    ctx.beginPath();
    ctx.moveTo(x + 6 * s, y - h);
    ctx.quadraticCurveTo(
      x + 6 * s + Math.cos(a) * 80 * s, y - h + Math.sin(a) * 55 * s - 26 * s,
      x + 6 * s + Math.cos(a) * 130 * s, y - h + Math.sin(a) * 80 * s + 34 * s);
    ctx.stroke();
  }
  ctx.fillStyle = '#ffd23f';
  for (let i = 0; i < 5; i++) {
    ctx.beginPath();
    ctx.ellipse(x + (i - 2) * 9 * s, y - h + 26 * s + Math.abs(i - 2) * 5 * s, 6 * s, 13 * s, 0.3, 0, 6.29);
    ctx.fill();
  }
}

function drawTent(ctx, x, y, s, idx) {
  const w = 200 * s;
  const h = 120 * s;
  const col = ['#ff7ab6', '#37e0c8', '#ffd23f'][idx % 3];
  ctx.fillStyle = col;
  ctx.beginPath();
  ctx.moveTo(x - w / 2, y);
  ctx.lineTo(x, y - h);
  ctx.lineTo(x + w / 2, y);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.beginPath();
  ctx.moveTo(x - w * 0.18, y);
  ctx.lineTo(x, y - h);
  ctx.lineTo(x + w * 0.18, y);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#20142e';
  ctx.beginPath();
  ctx.moveTo(x - w * 0.16, y);
  ctx.lineTo(x, y - h * 0.55);
  ctx.lineTo(x + w * 0.16, y);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#fff6e5';
  ctx.lineWidth = Math.max(1, 3 * s);
  ctx.beginPath(); ctx.moveTo(x, y - h); ctx.lineTo(x, y - h - 30 * s); ctx.stroke();
  ctx.fillStyle = '#e63b2e';
  ctx.beginPath();
  ctx.moveTo(x, y - h - 30 * s);
  ctx.lineTo(x + 34 * s, y - h - 21 * s);
  ctx.lineTo(x, y - h - 12 * s);
  ctx.closePath(); ctx.fill();
}

function drawArch(ctx, p, label) {
  const w = p.halfW * 1.28;
  const h = p.halfW * 1.05;
  if (h < 26) return;
  for (const side of [-1, 1]) {
    ctx.fillStyle = '#8a2be2';
    ctx.fillRect(p.cx + side * w - 7, p.y - h, 14, h);
    ctx.fillStyle = '#ffd23f';
    for (let i = 0; i < 5; i++) ctx.fillRect(p.cx + side * w - 7, p.y - h + i * h / 5, 14, 5);
  }
  ctx.fillStyle = '#20142e';
  rr(ctx, p.cx - w - 16, p.y - h - 44, w * 2 + 32, 52, 12); ctx.fill();
  ctx.strokeStyle = '#ffd23f';
  ctx.lineWidth = 3; ctx.stroke();
  text(ctx, label, p.cx, p.y - h - 17, clamp(w * 0.16, 15, 40), '#ffd23f', 'center');
  for (let i = 0; i < 9; i++) {
    const bx = p.cx - w + (i / 8) * w * 2;
    ctx.fillStyle = LANTERN_COLORS[i % LANTERN_COLORS.length];
    ctx.beginPath(); ctx.ellipse(bx, p.y - h + 16, 8, 12, 0, 0, 6.29); ctx.fill();
  }
}

// ---------- item icons ----------

export function drawItemIcon(ctx, kind, x, y, s) {
  if (kind === 'cabai') {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-0.5);
    ctx.fillStyle = '#e63b2e';
    ctx.beginPath();
    ctx.moveTo(0, -26 * s);
    ctx.quadraticCurveTo(30 * s, -6 * s, 12 * s, 30 * s);
    ctx.quadraticCurveTo(4 * s, 42 * s, -4 * s, 34 * s);
    ctx.quadraticCurveTo(-16 * s, 2 * s, -12 * s, -24 * s);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.beginPath(); ctx.ellipse(-4 * s, 2 * s, 4 * s, 16 * s, 0.25, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#37c978';
    ctx.beginPath();
    ctx.moveTo(-14 * s, -22 * s);
    ctx.quadraticCurveTo(0, -38 * s, 14 * s, -24 * s);
    ctx.quadraticCurveTo(0, -16 * s, -14 * s, -22 * s);
    ctx.fill();
    ctx.strokeStyle = '#2e8b57';
    ctx.lineWidth = 5 * s;
    ctx.beginPath(); ctx.moveTo(0, -30 * s); ctx.quadraticCurveTo(8 * s, -44 * s, 18 * s, -46 * s); ctx.stroke();
    ctx.restore();
  } else if (kind === 'esteh') {
    ctx.fillStyle = 'rgba(200,240,255,0.5)';
    ctx.beginPath();
    ctx.moveTo(x - 20 * s, y - 28 * s);
    ctx.lineTo(x + 20 * s, y - 28 * s);
    ctx.lineTo(x + 15 * s, y + 32 * s);
    ctx.lineTo(x - 15 * s, y + 32 * s);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#d98a2b';
    ctx.beginPath();
    ctx.moveTo(x - 18 * s, y - 18 * s);
    ctx.lineTo(x + 18 * s, y - 18 * s);
    ctx.lineTo(x + 14 * s, y + 30 * s);
    ctx.lineTo(x - 14 * s, y + 30 * s);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    for (const [ix, iy] of [[-8, -6], [7, 2], [-3, 14]]) {
      ctx.save(); ctx.translate(x + ix * s, y + iy * s); ctx.rotate(0.5);
      ctx.fillRect(-7 * s, -7 * s, 14 * s, 14 * s); ctx.restore();
    }
    ctx.strokeStyle = '#ff7ab6';
    ctx.lineWidth = 6 * s;
    ctx.beginPath(); ctx.moveTo(x + 6 * s, y - 16 * s); ctx.lineTo(x + 22 * s, y - 44 * s); ctx.stroke();
  } else if (kind === 'kerupuk') {
    ctx.fillStyle = '#f7e3b0';
    ctx.beginPath();
    for (let i = 0; i <= 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      const rad = (30 + (i % 2 === 0 ? 5 : -3)) * s;
      const px = x + Math.cos(a) * rad;
      const py = y + Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#d9a84e';
    ctx.lineWidth = 3 * s; ctx.stroke();
    ctx.fillStyle = 'rgba(190,140,70,0.55)';
    for (const [hx, hy, hr] of [[-12, -8, 6], [10, -14, 5], [2, 4, 7], [-14, 12, 5], [16, 12, 6]]) {
      ctx.beginPath(); ctx.arc(x + hx * s, y + hy * s, hr * s, 0, 6.29); ctx.fill();
    }
  }
}

// ---------- becak sprite (rear view) ----------

export function drawBecak(ctx, x, y, w, racer, state, isPlayerSprite = false) {
  const s = w / 200;
  const bob = Math.sin(racer.pedal * 2) * 2.2 * s * clamp(racer.speed / 30, 0, 1);
  const lean = racer.steerVis * 0.06;
  ctx.save();
  ctx.translate(x, y + bob);
  ctx.rotate(lean);

  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.beginPath(); ctx.ellipse(0, 4 * s, 92 * s, 15 * s, 0, 0, 6.29); ctx.fill();

  // Boost flames.
  if (racer.boostTimer > 0 || racer.burning) {
    const fl = (46 + Math.sin(state.tick * 0.9) * 16) * s;
    for (const fx of [-34, 34]) {
      const fg = ctx.createLinearGradient(0, -18 * s, 0, fl);
      fg.addColorStop(0, racer.boostTimer > 0 ? '#ffdf6b' : '#8be9ff');
      fg.addColorStop(0.5, racer.boostTimer > 0 ? '#ff7b2e' : '#2e9be6');
      fg.addColorStop(1, 'rgba(255,60,30,0)');
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.moveTo(fx * s - 13 * s, -16 * s);
      ctx.lineTo(fx * s + 13 * s, -16 * s);
      ctx.lineTo(fx * s, fl);
      ctx.closePath(); ctx.fill();
    }
  }

  // Wheels (two front, driver wheel behind centre).
  for (const wx of [-72, 72]) {
    ctx.fillStyle = '#16121f';
    ctx.beginPath(); ctx.ellipse(wx * s, -34 * s, 17 * s, 36 * s, 0, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#c9ced6';
    ctx.beginPath(); ctx.arc(wx * s, -34 * s, 8 * s, 0, 6.29); ctx.fill();
    ctx.strokeStyle = 'rgba(200,205,215,0.7)';
    ctx.lineWidth = 2.4 * s;
    for (let i = 0; i < 3; i++) {
      const a = racer.pedal * 2 + i * 2.09;
      ctx.beginPath();
      ctx.moveTo(wx * s, -34 * s);
      ctx.lineTo(wx * s + Math.cos(a) * 14 * s, -34 * s + Math.sin(a) * 30 * s);
      ctx.stroke();
    }
    // Mudguard in body colour.
    ctx.strokeStyle = racer.color;
    ctx.lineWidth = 9 * s;
    ctx.beginPath(); ctx.ellipse(wx * s, -40 * s, 21 * s, 38 * s, 0, Math.PI * 1.05, Math.PI * 1.95); ctx.stroke();
  }

  // Passenger bench (the wide seat the driver pushes from behind).
  ctx.fillStyle = racer.color;
  rr(ctx, -78 * s, -96 * s, 156 * s, 58 * s, 16 * s); ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  rr(ctx, -78 * s, -58 * s, 156 * s, 20 * s, 10 * s); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.28)';
  rr(ctx, -70 * s, -92 * s, 140 * s, 12 * s, 6 * s); ctx.fill();
  // Batik stripe on the bench back.
  ctx.fillStyle = racer.canopy;
  for (let i = 0; i < 7; i++) {
    ctx.save();
    ctx.translate((-60 + i * 20) * s, -68 * s);
    ctx.rotate(Math.PI / 4);
    ctx.fillRect(-6 * s, -6 * s, 12 * s, 12 * s);
    ctx.restore();
  }
  // Licence plate.
  ctx.fillStyle = '#14141c';
  rr(ctx, -27 * s, -44 * s, 54 * s, 20 * s, 4 * s); ctx.fill();
  if (s > 0.35) text(ctx, isPlayerSprite ? 'YOU' : racer.name.toUpperCase(), 0, -33 * s, 13 * s, '#ffffff', 'center');

  // Canopy with scalloped edge.
  ctx.fillStyle = racer.canopy;
  ctx.beginPath();
  ctx.moveTo(-88 * s, -118 * s);
  ctx.quadraticCurveTo(0, -196 * s, 88 * s, -118 * s);
  for (let i = 0; i < 8; i++) {
    const sx = 88 - (i + 0.5) * 22;
    ctx.quadraticCurveTo(sx * s, -100 * s, (sx - 11) * s, -118 * s);
  }
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.3)';
  ctx.lineWidth = 3 * s; ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.beginPath();
  ctx.moveTo(-70 * s, -126 * s);
  ctx.quadraticCurveTo(0, -188 * s, 70 * s, -126 * s);
  ctx.quadraticCurveTo(0, -160 * s, -70 * s, -126 * s);
  ctx.fill();
  // Canopy support poles.
  ctx.strokeStyle = '#3a2a1a';
  ctx.lineWidth = 5 * s;
  for (const px of [-80, 80]) {
    ctx.beginPath(); ctx.moveTo(px * s, -118 * s); ctx.lineTo(px * s, -70 * s); ctx.stroke();
  }

  // Driver: head with cap, shirt, arms to handlebar, pedalling legs.
  const pedalX = Math.cos(racer.pedal) * 20 * s;
  const pedalY = Math.sin(racer.pedal) * 13 * s;
  ctx.strokeStyle = '#2b3a67';
  ctx.lineWidth = 13 * s;
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-14 * s, -58 * s); ctx.lineTo(-22 * s + pedalX, -22 * s + pedalY); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(14 * s, -58 * s); ctx.lineTo(22 * s - pedalX, -22 * s - pedalY); ctx.stroke();
  ctx.fillStyle = racer.canopy;
  rr(ctx, -30 * s, -112 * s, 60 * s, 58 * s, 18 * s); ctx.fill();
  ctx.strokeStyle = '#c98a5a';
  ctx.lineWidth = 11 * s;
  ctx.beginPath(); ctx.moveTo(-26 * s, -96 * s); ctx.lineTo(-58 * s, -66 * s); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(26 * s, -96 * s); ctx.lineTo(58 * s, -66 * s); ctx.stroke();
  ctx.fillStyle = '#d99a63';
  ctx.beginPath(); ctx.arc(0, -128 * s, 21 * s, 0, 6.29); ctx.fill();
  ctx.fillStyle = racer.canopy;
  ctx.beginPath(); ctx.arc(0, -134 * s, 22 * s, Math.PI, 0); ctx.fill();
  ctx.fillRect(-30 * s, -138 * s, 60 * s, 7 * s);

  // Side lanterns.
  for (const lx of [-96, 96]) {
    ctx.fillStyle = '#ffd23f';
    ctx.beginPath(); ctx.ellipse(lx * s, -84 * s, 10 * s, 14 * s, 0, 0, 6.29); ctx.fill();
    ctx.fillStyle = 'rgba(255,210,63,0.35)';
    ctx.beginPath(); ctx.arc(lx * s, -84 * s, 22 * s, 0, 6.29); ctx.fill();
  }

  // Kerupuk shield bubble.
  if (racer.shield) {
    ctx.strokeStyle = 'rgba(247,227,176,0.95)';
    ctx.lineWidth = 5 * s;
    ctx.setLineDash([16 * s, 9 * s]);
    ctx.beginPath(); ctx.ellipse(0, -92 * s, 112 * s, 104 * s, 0, 0, 6.29); ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.restore();
}

// ---------- world objects ----------

function interpProj(pts, dist) {
  if (dist <= pts[0].dist) return pts[0];
  for (let i = 1; i < pts.length; i++) {
    if (dist <= pts[i].dist) {
      const a = pts[i - 1];
      const b = pts[i];
      const t = (dist - a.dist) / Math.max(0.001, b.dist - a.dist);
      return {
        dist, cx: lerp(a.cx, b.cx, t), y: lerp(a.y, b.y, t),
        halfW: lerp(a.halfW, b.halfW, t), segIdx: a.segIdx,
      };
    }
  }
  return null;
}

function drawWorld(ctx, state, proj) {
  const { pts, camTotal } = proj;
  const drawables = [];

  for (let n = 2; n < DRAW_SEGS; n++) {
    const p = pts[n];
    const idx = ((p.segIdx % SEG_COUNT) + SEG_COUNT) % SEG_COUNT;
    const s = p.halfW / 265;
    if (idx === 0) drawables.push({ dist: p.dist, fn: () => drawArch(ctx, p, state.phase === 'finished' ? 'FINISH' : 'PASAR MALAM GRAND PRIX') });
    if (idx % 3 === 0) {
      for (const side of [-1, 1]) {
        const x = p.cx + side * 1.32 * p.halfW;
        drawables.push({ dist: p.dist + 0.1, fn: () => drawLanternPole(ctx, x, p.y, s, idx / 3 + (side > 0 ? 2 : 0)) });
      }
    }
    if (idx % 6 === 0 && n > 3) {
      // Lantern string sagging across the road between the poles.
      const x1 = p.cx - 1.32 * p.halfW;
      const x2 = p.cx + 1.32 * p.halfW;
      const topY = p.y - 150 * s;
      drawables.push({
        dist: p.dist + 0.05,
        fn: () => {
          ctx.strokeStyle = 'rgba(0,0,0,0.6)';
          ctx.lineWidth = Math.max(1, 2.4 * s);
          ctx.beginPath();
          ctx.moveTo(x1, topY);
          ctx.quadraticCurveTo(p.cx, topY + 64 * s, x2, topY);
          ctx.stroke();
          for (let i = 1; i < 10; i++) {
            const t = i / 10;
            const bx = lerp(x1, x2, t);
            const by = topY + 128 * s * t * (1 - t) + 12 * s;
            ctx.fillStyle = LANTERN_COLORS[(i + idx) % LANTERN_COLORS.length];
            ctx.beginPath();
            ctx.ellipse(bx, by, Math.max(2, 11 * s), Math.max(3, 15 * s), 0, 0, 6.29);
            ctx.fill();
          }
        },
      });
    }
    if (idx % 11 === 5) {
      const side = Math.floor(idx / 11) % 2 === 0 ? -1 : 1;
      const x = p.cx + side * 2.05 * p.halfW;
      drawables.push({ dist: p.dist, fn: () => drawWarung(ctx, x, p.y, s, side > 0, Math.floor(idx / 11)) });
    }
    if (idx % 7 === 3) {
      const side = Math.floor(idx / 7) % 2 === 0 ? 1 : -1;
      const x = p.cx + side * 1.7 * p.halfW;
      drawables.push({ dist: p.dist, fn: () => drawBananaTree(ctx, x, p.y, s) });
    }
    if (idx % 17 === 9) {
      const side = Math.floor(idx / 17) % 2 === 0 ? -1 : 1;
      const x = p.cx + side * 2.3 * p.halfW;
      drawables.push({ dist: p.dist, fn: () => drawTent(ctx, x, p.y, s, Math.floor(idx / 17)) });
    }
  }

  // Pickups: floating market items with a glow ring.
  const playerLapBase = Math.floor(Math.max(0, state.player.total) / TRACK_LEN) * TRACK_LEN;
  for (const pickup of state.pickups) {
    if (!pickup.active) continue;
    for (const lapOff of [0, TRACK_LEN]) {
      const total = playerLapBase + pickup.s + lapOff;
      const dist = total - camTotal;
      if (dist < 4 || dist > DRAW_SEGS * SEG_LEN) continue;
      const p = interpProj(pts, dist);
      if (!p) continue;
      const x = p.cx + pickup.lane * p.halfW;
      const bobY = Math.sin(state.tick * 0.08 + pickup.id * 1.3) * 6;
      const size = clamp(p.halfW / 130, 0.12, 1.15);
      drawables.push({
        dist,
        fn: () => {
          ctx.strokeStyle = 'rgba(255,210,63,0.9)';
          ctx.lineWidth = Math.max(1.5, 4 * size);
          ctx.beginPath();
          ctx.ellipse(x, p.y - 6 * size, 52 * size, 15 * size, 0, 0, 6.29);
          ctx.stroke();
          ctx.fillStyle = 'rgba(255,210,63,0.22)';
          ctx.beginPath(); ctx.arc(x, p.y - 58 * size + bobY, 52 * size, 0, 6.29); ctx.fill();
          drawItemIcon(ctx, pickup.kind, x, p.y - 58 * size + bobY, size);
          if (dist < 130) {
            pill(ctx, ITEMS[pickup.kind].name, x, p.y - 128 * size + bobY,
              clamp(19 * size, 10, 19), 'rgba(32,20,46,0.88)', '#ffe9a8');
          }
        },
      });
      break;
    }
  }

  // Rival becaks.
  const rivalScreen = new Map();
  for (const racer of state.racers) {
    if (racer.isPlayer) continue;
    const dist = racer.total - camTotal;
    if (dist < 3 || dist > DRAW_SEGS * SEG_LEN) continue;
    const p = interpProj(pts, dist);
    if (!p) continue;
    const x = p.cx + racer.x * p.halfW;
    const w = clamp(p.halfW * 1.08, 16, 340);
    rivalScreen.set(racer.id, { x, y: p.y, w, dist });
    drawables.push({
      dist,
      fn: () => {
        drawBecak(ctx, x, p.y, w, racer, state);
        if (dist < 95) {
          pill(ctx, `${racer.position}. ${racer.name}`, x, p.y - w * 1.12,
            clamp(w * 0.085, 11, 21), 'rgba(32,20,46,0.82)', '#ffffff');
        }
      },
    });
  }

  drawables.sort((a, b) => b.dist - a.dist);
  for (const d of drawables) d.fn();
  return rivalScreen;
}

function drawSlipstreamCone(ctx, state, rivalScreen, playerX, playerY) {
  const player = state.player;
  if (player.slipTarget < 0 || state.phase !== 'race') return;
  const rival = rivalScreen.get(player.slipTarget);
  if (!rival) return;
  const topY = rival.y - rival.w * 0.42;
  const topHalf = rival.w * 0.34;
  const botHalf = 150;
  const grad = ctx.createLinearGradient(0, topY, 0, playerY);
  grad.addColorStop(0, 'rgba(55,224,200,0.10)');
  grad.addColorStop(1, 'rgba(55,224,200,0.42)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(rival.x - topHalf, topY);
  ctx.lineTo(rival.x + topHalf, topY);
  ctx.lineTo(playerX + botHalf, playerY - 60);
  ctx.lineTo(playerX - botHalf, playerY - 60);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(139,233,255,0.85)';
  ctx.lineWidth = 3;
  ctx.setLineDash([14, 10]);
  ctx.lineDashOffset = -state.tick * 1.6;
  ctx.stroke();
  ctx.setLineDash([]);
  // Wind streaks rushing toward the player.
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.lineWidth = 3;
  for (let i = 0; i < 6; i++) {
    const t = ((state.tick * 0.03 + i / 6) % 1);
    const sx = lerp(rival.x + (i - 2.5) * topHalf * 0.32, playerX + (i - 2.5) * 46, t);
    const sy = lerp(topY + 16, playerY - 84, t);
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx + (playerX - rival.x) * 0.04, sy + 26 + t * 30);
    ctx.stroke();
  }
  const labelX = clamp((rival.x + playerX) / 2, 290, W - 290);
  const labelY = clamp(topY - 86, 196, 428);
  ctx.strokeStyle = 'rgba(139,233,255,0.9)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(labelX, labelY + 26);
  ctx.lineTo(rival.x, topY - 6);
  ctx.stroke();
  pill(ctx, `SLIPSTREAM +${Math.round(player.turbo)}% TURBO`, labelX, labelY, 29, '#0b5e57', '#d8fff6');
  text(ctx, 'stay in the cone to charge — pull out + SHIFT to overtake',
    labelX, labelY + 42, 19, '#ffffff', 'center', 700);
}

// ---------- HUD ----------

function drawMinimap(ctx, state, x, y, w, h) {
  ctx.fillStyle = 'rgba(18,10,36,0.78)';
  rr(ctx, x, y, w, h, 14); ctx.fill();
  ctx.strokeStyle = 'rgba(255,210,63,0.5)';
  ctx.lineWidth = 2; ctx.stroke();
  const pad = 16;
  const px = (p) => x + pad + p.x * (w - pad * 2);
  const py = (p) => y + pad + p.y * (h - pad * 2);
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 5;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  MINIMAP.forEach((p, i) => { if (i === 0) ctx.moveTo(px(p), py(p)); else ctx.lineTo(px(p), py(p)); });
  ctx.closePath(); ctx.stroke();
  // Finish tick.
  ctx.fillStyle = '#ffd23f';
  ctx.fillRect(px(MINIMAP[0]) - 3, py(MINIMAP[0]) - 9, 6, 18);
  for (const racer of state.racers) {
    const frac = (((racer.total % TRACK_LEN) + TRACK_LEN) % TRACK_LEN) / TRACK_LEN;
    const p = MINIMAP[Math.floor(frac * SEG_COUNT) % SEG_COUNT];
    ctx.fillStyle = racer.isPlayer ? '#ffd23f' : racer.color;
    ctx.strokeStyle = '#14101f';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(px(p), py(p), racer.isPlayer ? 7 : 5, 0, 6.29); ctx.fill(); ctx.stroke();
  }
  text(ctx, 'PASAR MALAM CIRCUIT', x + w / 2, y + h - 13, 12, 'rgba(255,233,168,0.9)', 'center', 700);
}

function drawHud(ctx, state) {
  const player = state.player;
  // Position + lap, top-left.
  ctx.fillStyle = 'rgba(18,10,36,0.78)';
  rr(ctx, 22, 20, 252, 104, 16); ctx.fill();
  ctx.strokeStyle = 'rgba(255,210,63,0.55)';
  ctx.lineWidth = 2; ctx.stroke();
  text(ctx, `POS ${player.position}/8`, 42, 56, 44, '#ffd23f', 'left');
  text(ctx, `LAP ${player.lap}/${TOTAL_LAPS}`, 42, 100, 25, '#ffffff', 'left');
  text(ctx, formatTime(state.time), 258, 100, 22, '#9be7ff', 'right', 700);

  drawMinimap(ctx, state, W - 238, 20, 216, 158);

  // Standings strip under the minimap.
  const order = [...state.racers].sort((a, b) => a.position - b.position);
  ctx.fillStyle = 'rgba(18,10,36,0.66)';
  rr(ctx, W - 238, 188, 216, 8 * 21 + 14, 12); ctx.fill();
  order.forEach((racer, i) => {
    const y = 188 + 18 + i * 21;
    ctx.fillStyle = racer.color;
    ctx.beginPath(); ctx.arc(W - 218, y, 6, 0, 6.29); ctx.fill();
    text(ctx, `${racer.position}. ${racer.name}`, W - 204, y, 16,
      racer.isPlayer ? '#ffd23f' : 'rgba(255,255,255,0.88)', 'left', racer.isPlayer ? 800 : 600);
    const gap = racer.total - player.total;
    if (!racer.isPlayer) {
      text(ctx, `${gap >= 0 ? '+' : ''}${Math.round(gap)}m`, W - 34, y, 14,
        'rgba(255,255,255,0.65)', 'right', 600);
    }
  });

  // Turbo meter + heat, bottom-left.
  const mx = 26;
  const my = H - 92;
  ctx.fillStyle = 'rgba(18,10,36,0.8)';
  rr(ctx, mx - 6, my - 40, 372, 116, 16); ctx.fill();
  ctx.strokeStyle = player.overheated ? '#ff4d4d' : 'rgba(55,224,200,0.6)';
  ctx.lineWidth = 2; ctx.stroke();
  text(ctx, player.overheated ? 'TURBO — OVERHEATED!' : 'TURBO', mx + 8, my - 18, 22,
    player.overheated ? '#ff8080' : '#8be9ff', 'left');
  text(ctx, `${Math.round(player.turbo)}%`, mx + 352, my - 18, 22, '#ffffff', 'right');
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  rr(ctx, mx + 8, my, 344, 26, 8); ctx.fill();
  const turboGrad = ctx.createLinearGradient(mx, 0, mx + 352, 0);
  turboGrad.addColorStop(0, '#1b9aaa');
  turboGrad.addColorStop(0.7, '#37e0c8');
  turboGrad.addColorStop(1, '#ffd23f');
  ctx.fillStyle = turboGrad;
  if (player.turbo > 0.5) { rr(ctx, mx + 8, my, 344 * player.turbo / 100, 26, 8); ctx.fill(); }
  for (let i = 1; i < 10; i++) {
    ctx.fillStyle = 'rgba(18,10,36,0.55)';
    ctx.fillRect(mx + 8 + i * 34.4, my, 3, 26);
  }
  // Heat bar.
  text(ctx, 'HEAT', mx + 8, my + 48, 15, 'rgba(255,200,160,0.9)', 'left', 700);
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  rr(ctx, mx + 66, my + 40, 286, 15, 6); ctx.fill();
  ctx.fillStyle = player.coolTimer > 0 ? '#37c978' : player.heat > 72 ? '#ff4d4d' : '#ff8c42';
  if (player.heat > 0.5) { rr(ctx, mx + 66, my + 40, 286 * player.heat / 100, 15, 6); ctx.fill(); }
  if (player.coolTimer > 0) text(ctx, 'ES TEH COOLING', mx + 352, my + 48, 14, '#8dffb0', 'right', 700);

  // Speed + item slot, bottom-right: item on the left, speed on the right,
  // divided so the two never overlap.
  ctx.fillStyle = 'rgba(18,10,36,0.8)';
  rr(ctx, W - 348, H - 132, 322, 106, 16); ctx.fill();
  ctx.strokeStyle = 'rgba(255,210,63,0.55)';
  ctx.lineWidth = 2; ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.beginPath(); ctx.moveTo(W - 168, H - 120); ctx.lineTo(W - 168, H - 38); ctx.stroke();
  text(ctx, `${Math.round(player.speed * 3.6)}`, W - 82, H - 92, 44, '#ffffff', 'right');
  text(ctx, 'km/h', W - 74, H - 52, 16, 'rgba(255,255,255,0.75)', 'left', 700);
  if (player.item) {
    drawItemIcon(ctx, player.item, W - 312, H - 84, 0.82);
    text(ctx, ITEMS[player.item].name, W - 276, H - 98, 19, '#ffe9a8', 'left');
    text(ctx, 'SPACE to use', W - 276, H - 72, 15, 'rgba(255,255,255,0.8)', 'left', 600);
  } else if (player.shield) {
    drawItemIcon(ctx, 'kerupuk', W - 312, H - 84, 0.82);
    text(ctx, 'Shield up', W - 276, H - 84, 19, '#ffe9a8', 'left');
  } else {
    text(ctx, 'no item', W - 322, H - 84, 17, 'rgba(255,255,255,0.55)', 'left', 600);
  }

  if (state.messageTimer > 0 && state.message) {
    pill(ctx, state.message, W / 2, 150, 24, 'rgba(32,20,46,0.9)', '#ffe9a8');
  }
  pill(ctx, '←→ / A D steer · ↑ accelerate · SHIFT burn turbo · SPACE item · P pause · M mute',
    W / 2, H - 24, 15, 'rgba(18,10,36,0.72)', 'rgba(255,255,255,0.88)');
}

// ---------- overlays ----------

function drawStartOverlay(ctx, state) {
  ctx.fillStyle = 'rgba(12,6,28,0.42)';
  ctx.fillRect(0, 0, W, 252);
  text(ctx, 'BECAK TURBO', W / 2, 66, 74, '#ffd23f', 'center');
  text(ctx, 'PASAR MALAM GRAND PRIX', W / 2, 122, 30, '#ff7ab6', 'center');
  text(ctx, "Ride a rival's slipstream to charge TURBO — pull out and burn it to overtake",
    W / 2, 162, 23, '#ffffff', 'center', 700);
  const chips = ['8 racers', '3 laps', '3 market items', '1 slipstream cone'];
  let chipX = W / 2 - 330;
  for (const chip of chips) {
    const w = pill(ctx, chip, chipX, 206, 20, 'rgba(11,94,87,0.92)', '#d8fff6', 'left');
    chipX += w + 14;
  }
  // Item legend, left.
  ctx.fillStyle = 'rgba(18,10,36,0.82)';
  rr(ctx, 24, 268, 300, 186, 16); ctx.fill();
  ctx.strokeStyle = 'rgba(255,210,63,0.5)';
  ctx.lineWidth = 2; ctx.stroke();
  text(ctx, 'MARKET ITEMS', 44, 294, 19, '#ffd23f', 'left');
  ['cabai', 'esteh', 'kerupuk'].forEach((kind, i) => {
    const y = 334 + i * 42;
    drawItemIcon(ctx, kind, 62, y, 0.62);
    text(ctx, ITEMS[kind].name, 96, y - 8, 19, '#ffffff', 'left');
    text(ctx, ITEMS[kind].sub, 96, y + 13, 15, 'rgba(255,255,255,0.7)', 'left', 600);
  });
  const pulse = 0.72 + 0.28 * Math.sin(state.tick * 0.09);
  ctx.globalAlpha = pulse;
  pill(ctx, 'PRESS ENTER OR TAP TO RACE', W / 2, H - 54, 27, '#c93b3b', '#ffffff');
  ctx.globalAlpha = 1;
  text(ctx, '←→ / A D steer · ↑ / W accelerate · ↓ brake · SHIFT burn turbo · SPACE use item',
    W / 2, H - 16, 16, 'rgba(255,255,255,0.85)', 'center', 600);
}

function drawCountdown(ctx, state) {
  const n = Math.ceil(state.countdown);
  for (let i = 0; i < 3; i++) {
    const lit = n <= 3 - i;
    ctx.fillStyle = lit ? (n === 0 ? '#37c978' : '#ff4d4d') : 'rgba(255,255,255,0.22)';
    ctx.beginPath(); ctx.arc(W / 2 - 70 + i * 70, 210, 27, 0, 6.29); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.5)';
    ctx.lineWidth = 3; ctx.stroke();
  }
  if (n > 0) text(ctx, String(n), W / 2, 330, 120, '#ffffff', 'center');
  text(ctx, 'You start 8th — hunt the slipstream!', W / 2, 420, 26, '#ffe9a8', 'center', 700);
}

function drawEndOverlay(ctx, state) {
  const order = [...state.racers].sort((a, b) => a.position - b.position);
  const player = state.player;
  ctx.fillStyle = 'rgba(12,6,28,0.55)';
  ctx.fillRect(0, 0, W, H);
  const px = W / 2 - 330;
  const py = 72;
  ctx.fillStyle = 'rgba(24,14,46,0.96)';
  rr(ctx, px, py, 660, 648, 22); ctx.fill();
  ctx.strokeStyle = '#ffd23f';
  ctx.lineWidth = 3; ctx.stroke();
  const headline = player.position === 1 ? 'YOU WIN THE PASAR MALAM GP!' : `FINISHED ${player.position} OF 8`;
  text(ctx, headline, W / 2, py + 46, 36, '#ffd23f', 'center');
  text(ctx, `Your time ${formatTime(player.finishTime)} · best lap ${formatTime(player.bestLap)}`,
    W / 2, py + 84, 21, '#ffffff', 'center', 700);

  // Podium steps with the top three becaks.
  const podium = [order[1], order[0], order[2]];
  const heights = [64, 96, 44];
  podium.forEach((racer, i) => {
    if (!racer) return;
    const cx = W / 2 + (i - 1) * 190;
    const baseY = py + 316;
    ctx.fillStyle = ['#c0c6d4', '#ffd23f', '#e09a5a'][i];
    rr(ctx, cx - 82, baseY - heights[i], 164, heights[i], 8); ctx.fill();
    text(ctx, String(racer.position), cx, baseY - heights[i] / 2, 40, '#20142e', 'center');
    drawBecak(ctx, cx, baseY - heights[i] + 6, 150, racer, state, racer.isPlayer);
    text(ctx, racer.name, cx, baseY + 24, 20, racer.isPlayer ? '#ffd23f' : '#ffffff', 'center');
  });

  // Full results.
  order.forEach((racer, i) => {
    const y = py + 380 + i * 25;
    if (racer.isPlayer) {
      ctx.fillStyle = 'rgba(255,210,63,0.18)';
      rr(ctx, px + 36, y - 13, 588, 26, 8); ctx.fill();
    }
    ctx.fillStyle = racer.color;
    ctx.beginPath(); ctx.arc(px + 66, y, 8, 0, 6.29); ctx.fill();
    text(ctx, `${racer.position}. ${racer.name}`, px + 88, y, 20,
      racer.isPlayer ? '#ffd23f' : '#ffffff', 'left', racer.isPlayer ? 800 : 600);
    const label = racer.finished
      ? formatTime(racer.finishTime)
      : `+${Math.max(0, Math.round(player.total - racer.total))}m behind`;
    text(ctx, label, px + 624, y, 19, 'rgba(255,255,255,0.85)', 'right', 600);
  });
  pill(ctx, 'ENTER — RACE AGAIN', W / 2, py + 380 + 8 * 25 + 16, 21, '#0b5e57', '#d8fff6');
}

// ---------- main render ----------

export function render(ctx, state, view = {}) {
  drawSky(ctx, state);
  const proj = projectRoad(state);
  drawRoad(ctx, proj);
  const rivalScreen = drawWorld(ctx, state, proj);

  const player = state.player;
  const playerX = W / 2 + player.x * 34;
  const playerY = H - 58;
  drawSlipstreamCone(ctx, state, rivalScreen, playerX, playerY);
  drawBecak(ctx, playerX, playerY, state.phase === 'grid' ? 262 : 292, player, state, true);

  // Speed streaks while burning / boosting.
  if (player.burning || player.boostTimer > 0) {
    ctx.strokeStyle = player.boostTimer > 0 ? 'rgba(255,160,60,0.65)' : 'rgba(139,233,255,0.65)';
    ctx.lineWidth = 4;
    for (let i = 0; i < 14; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const sx = W / 2 + side * (330 + (i * 53) % 280);
      const sy = 240 + ((i * 97 + state.tick * 22) % 460);
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + side * 26, sy + 64);
      ctx.stroke();
    }
  }

  if (state.phase === 'grid') drawStartOverlay(ctx, state);
  else if (state.phase === 'countdown') { drawHud(ctx, state); drawCountdown(ctx, state); }
  else if (state.phase === 'finished') drawEndOverlay(ctx, state);
  else drawHud(ctx, state);

  if (view.paused) {
    ctx.fillStyle = 'rgba(12,6,28,0.6)';
    ctx.fillRect(0, 0, W, H);
    text(ctx, 'PAUSED', W / 2, H / 2 - 20, 64, '#ffffff', 'center');
    text(ctx, 'P to resume · R to restart', W / 2, H / 2 + 36, 24, '#ffe9a8', 'center', 700);
  }
}
