// SUITFALL renderer: every screen is painted on one 1280x720 canvas with
// vector art only (no images, no network). Poster first: the title screen is a
// dense cover — title-as-spec, the cause->effect caption, a fan of real cards
// fully inside the frame, the four suit rows, the three Keepers and the
// Keeper's face-down hand — then the duel table (player hand AND opponent
// hand, telegraphed intent, relics, chain meter, nova pips), the draft
// (card / mend / relic), and the win/loss screens. Hit-rect helpers are
// exported for input.js. Nothing is drawn touching the canvas edge: every
// element keeps a margin inside the gold frame.

import { CARDS, KEEPERS, RELICS, SUITS, suitById } from './config.js';
import { SCREEN_BATTLE, SCREEN_DRAFT, SCREEN_LOSS, SCREEN_TITLE, SCREEN_WIN } from './world.js';

export const W = 1280;
export const H = 720;
const SERIF = 'Georgia, "DejaVu Serif", serif';
const SANS = '"Segoe UI", "DejaVu Sans", system-ui, sans-serif';
const GOLD = '#e8b64c';
const INK = '#f4ecd8';
const MUTED = '#b9b3d6';

// ---------- small drawing helpers ----------
function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function panel(ctx, x, y, w, h, fill = 'rgba(16,20,48,0.88)', stroke = 'rgba(232,182,76,0.55)') {
  rr(ctx, x, y, w, h, 14);
  ctx.fillStyle = fill; ctx.fill();
  ctx.lineWidth = 2; ctx.strokeStyle = stroke; ctx.stroke();
}
function text(ctx, str, x, y, { size = 18, color = INK, font = SANS, weight = 700, align = 'center' } = {}) {
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}
function textWidth(ctx, str, size, weight = 800) {
  ctx.font = `${weight} ${size}px ${SANS}`;
  return ctx.measureText(str).width;
}
function wrapText(ctx, str, x, y, maxWidth, lineHeight, opts = {}) {
  const words = str.split(' ');
  const lines = [];
  let line = '';
  ctx.font = `${opts.weight ?? 600} ${opts.size ?? 15}px ${opts.font ?? SANS}`;
  for (const word of words) {
    const trial = line ? `${line} ${word}` : word;
    if (ctx.measureText(trial).width > maxWidth && line) { lines.push(line); line = word; }
    else line = trial;
  }
  if (line) lines.push(line);
  lines.forEach((l, i) => text(ctx, l, x, y + i * lineHeight, opts));
  return lines.length;
}
// Deterministic starfield so screenshots are identical every run.
function backdrop(ctx, tint = '#141a42') {
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, '#0a0e24');
  grad.addColorStop(0.55, tint);
  grad.addColorStop(1, '#07091a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);
  let s = 1234567;
  const rand = () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; };
  for (let i = 0; i < 150; i += 1) {
    ctx.globalAlpha = 0.25 + rand() * 0.7;
    ctx.fillStyle = rand() > 0.85 ? GOLD : '#dfe6ff';
    const r = rand() * 1.8 + 0.5;
    ctx.beginPath(); ctx.arc(rand() * W, rand() * H, r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  // felt table ellipse: the duel happens on a table, not in a void
  const felt = ctx.createRadialGradient(640, 470, 80, 640, 470, 720);
  felt.addColorStop(0, 'rgba(38,64,110,0.55)');
  felt.addColorStop(1, 'rgba(10,14,36,0)');
  ctx.fillStyle = felt;
  ctx.beginPath(); ctx.ellipse(640, 480, 700, 330, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(232,182,76,0.35)';
  ctx.lineWidth = 3;
  rr(ctx, 14, 14, W - 28, H - 28, 22); ctx.stroke();
}
function bar(ctx, x, y, w, h, frac, color, label) {
  rr(ctx, x, y, w, h, h / 2);
  ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fill();
  if (frac > 0) {
    rr(ctx, x + 2, y + 2, Math.max(h - 4, (w - 4) * Math.min(1, frac)), h - 4, (h - 4) / 2);
    ctx.fillStyle = color; ctx.fill();
  }
  ctx.lineWidth = 1.5; ctx.strokeStyle = 'rgba(244,236,216,0.6)';
  rr(ctx, x, y, w, h, h / 2); ctx.stroke();
  if (label) text(ctx, label, x + w / 2, y + h / 2 + 1, { size: h - 5, weight: 800 });
}
const chipWidth = (ctx, label) => textWidth(ctx, label, 15) + 26;
function chip(ctx, x, y, label, color) {
  const w = chipWidth(ctx, label);
  rr(ctx, x, y, w, 28, 14);
  ctx.fillStyle = 'rgba(8,10,28,0.85)'; ctx.fill();
  ctx.lineWidth = 2; ctx.strokeStyle = color; ctx.stroke();
  text(ctx, label, x + w / 2, y + 15, { size: 15, color, weight: 800 });
  return w;
}
// A relic medallion: coloured disc, icon, name underneath.
function relicMedallion(ctx, cx, cy, relic, { r = 17, nameSize = 11 } = {}) {
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(8,10,28,0.92)'; ctx.fill();
  ctx.lineWidth = 2.5; ctx.strokeStyle = relic.color; ctx.stroke();
  ctx.beginPath(); ctx.arc(cx, cy, r - 4, 0, Math.PI * 2);
  ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(232,182,76,0.55)'; ctx.stroke();
  text(ctx, relic.icon, cx, cy + 1, { size: r + 2, color: relic.color, font: SERIF, weight: 900 });
  if (nameSize) text(ctx, relic.name, cx, cy + r + 11, { size: nameSize, color: INK, weight: 700 });
}

// ---------- procedural card art: one mini-scene per card ----------
// Design space 200x120, clipped to the art window. Every card gets its own
// silhouette scene (phoenix, whirlpool, thorn crown, eclipse...) over a
// layered sky/hills/ground, instead of a plain suit glyph on flat colour.
// Deterministic particle scatter seeded by card id: screenshots never drift.
function artHash(str) { let h = 2166136261; for (const c of str) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return () => { h = Math.imul(h ^ (h >>> 15), 2246822519); h ^= h >>> 13; return ((h >>> 0) % 10000) / 10000; }; }
function flameShape(ctx, cx, cy, s, lean = 0) {
  ctx.beginPath();
  ctx.moveTo(cx, cy - s);
  ctx.bezierCurveTo(cx + s * 0.62, cy - s * 0.35, cx + s * 0.5, cy + s * 0.55, cx + lean, cy + s * 0.8);
  ctx.bezierCurveTo(cx - s * 0.5, cy + s * 0.55, cx - s * 0.62, cy - s * 0.35, cx, cy - s);
  ctx.closePath();
}
function drawFlame(ctx, cx, cy, s, lean = 0) {
  flameShape(ctx, cx, cy, s, lean); ctx.fillStyle = '#ff5a2e'; ctx.fill();
  ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(90,16,4,0.85)'; ctx.stroke();
  flameShape(ctx, cx, cy + s * 0.22, s * 0.66, lean * 0.6); ctx.fillStyle = '#ffa02e'; ctx.fill();
  flameShape(ctx, cx, cy + s * 0.45, s * 0.38, lean * 0.3); ctx.fillStyle = '#ffe9a8'; ctx.fill();
}
function star4(ctx, cx, cy, r, color) {
  ctx.beginPath();
  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * Math.PI * 2 - Math.PI / 2;
    const rad = i % 2 === 0 ? r : r * 0.32;
    const px = cx + Math.cos(a) * rad, py = cy + Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath(); ctx.fillStyle = color; ctx.fill();
}
function leafShape(ctx, cx, cy, s, angle, color) {
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(angle);
  ctx.beginPath();
  ctx.moveTo(0, -s);
  ctx.quadraticCurveTo(s * 0.72, -s * 0.2, 0, s);
  ctx.quadraticCurveTo(-s * 0.72, -s * 0.2, 0, -s);
  ctx.fillStyle = color; ctx.fill();
  ctx.strokeStyle = 'rgba(8,40,20,0.8)'; ctx.lineWidth = 2.4; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(0, -s * 0.85); ctx.lineTo(0, s * 0.85);
  ctx.strokeStyle = 'rgba(8,40,20,0.55)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.restore();
}
function waveBand(ctx, y, amp, color, phase = 0) {
  ctx.beginPath(); ctx.moveTo(-6, 126);
  for (let px = -6; px <= 206; px += 8) ctx.lineTo(px, y + Math.sin((px + phase) / 26) * amp);
  ctx.lineTo(206, 126); ctx.closePath(); ctx.fillStyle = color; ctx.fill();
}
function shieldShape(ctx, cx, cy, w, h, fill, trim) {
  ctx.beginPath();
  ctx.moveTo(cx - w / 2, cy - h / 2);
  ctx.lineTo(cx + w / 2, cy - h / 2);
  ctx.bezierCurveTo(cx + w / 2, cy + h * 0.18, cx + w * 0.3, cy + h * 0.36, cx, cy + h / 2);
  ctx.bezierCurveTo(cx - w * 0.3, cy + h * 0.36, cx - w / 2, cy + h * 0.18, cx - w / 2, cy - h / 2);
  ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
  ctx.lineWidth = 4; ctx.strokeStyle = trim; ctx.stroke();
}
function crownShape(ctx, cx, cy, w, h, fill, trim) {
  ctx.beginPath();
  ctx.moveTo(cx - w / 2, cy + h / 2);
  ctx.lineTo(cx - w / 2, cy - h * 0.18);
  ctx.lineTo(cx - w * 0.24, cy + h * 0.12);
  ctx.lineTo(cx, cy - h / 2);
  ctx.lineTo(cx + w * 0.24, cy + h * 0.12);
  ctx.lineTo(cx + w / 2, cy - h * 0.18);
  ctx.lineTo(cx + w / 2, cy + h / 2);
  ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
  ctx.lineWidth = 4; ctx.strokeStyle = trim; ctx.stroke();
  for (const dx of [-w / 2, 0, w / 2]) { ctx.beginPath(); ctx.arc(cx + dx, cy - (dx === 0 ? h / 2 : h * 0.18) - 5, 6, 0, Math.PI * 2); ctx.fillStyle = trim; ctx.fill(); }
}
function vineCurve(ctx, pts, color, width = 6) {
  ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length - 1; i += 1) {
    const mx = (pts[i][0] + pts[i + 1][0]) / 2, my = (pts[i][1] + pts[i + 1][1]) / 2;
    ctx.quadraticCurveTo(pts[i][0], pts[i][1], mx, my);
  }
  ctx.stroke();
}
function thornSpike(ctx, cx, cy, s, angle, color = '#e9f5d8') {
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(angle);
  ctx.beginPath(); ctx.moveTo(-s * 0.32, 0); ctx.lineTo(0, -s); ctx.lineTo(s * 0.32, 0); ctx.closePath();
  ctx.fillStyle = color; ctx.fill();
  ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(8,40,20,0.8)'; ctx.stroke();
  ctx.restore();
}
function droplet(ctx, cx, cy, s, color) {
  ctx.beginPath();
  ctx.moveTo(cx, cy - s);
  ctx.bezierCurveTo(cx + s * 0.66, cy - s * 0.1, cx + s * 0.52, cy + s * 0.72, cx, cy + s * 0.78);
  ctx.bezierCurveTo(cx - s * 0.52, cy + s * 0.72, cx - s * 0.66, cy - s * 0.1, cx, cy - s);
  ctx.fillStyle = color; ctx.fill();
  ctx.lineWidth = 2.6; ctx.strokeStyle = 'rgba(6,40,70,0.85)'; ctx.stroke();
  ctx.beginPath(); ctx.arc(cx - s * 0.2, cy + s * 0.28, s * 0.16, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.fill();
}
function roseShape(ctx, cx, cy, r) {
  for (const [rr2, col] of [[r, '#c22e4a'], [r * 0.72, '#e0455f'], [r * 0.46, '#f0708a'], [r * 0.24, '#ffb3c2']]) {
    ctx.beginPath(); ctx.arc(cx, cy, rr2, 0, Math.PI * 2); ctx.fillStyle = col; ctx.fill();
    ctx.lineWidth = 2.2; ctx.strokeStyle = 'rgba(80,8,26,0.85)'; ctx.stroke();
  }
  ctx.beginPath(); ctx.arc(cx, cy, r * 0.13, 0, Math.PI * 2); ctx.fillStyle = '#7e1d16'; ctx.fill();
}
function drawCardArt(ctx, x, y, w, h, card, suit) {
  ctx.save();
  rr(ctx, x, y, w, h, 10); ctx.clip();
  ctx.translate(x, y); ctx.scale(w / 200, h / 120);
  const rnd = artHash(card.id ?? card.name);
  // layered sky: suit-dark horizon to suit-colour glow, sun/moon disc, hills
  const sky = ctx.createLinearGradient(0, 0, 0, 120);
  sky.addColorStop(0, suit.dark); sky.addColorStop(0.62, suit.color); sky.addColorStop(1, suit.dark);
  ctx.fillStyle = sky; ctx.fillRect(0, 0, 200, 120);
  const glow = ctx.createRadialGradient(100, 56, 6, 100, 56, 105);
  glow.addColorStop(0, 'rgba(255,246,214,0.75)'); glow.addColorStop(1, 'rgba(255,246,214,0)');
  ctx.fillStyle = glow; ctx.fillRect(0, 0, 200, 120);
  ctx.beginPath(); ctx.arc(100, 54, 34, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,243,207,0.9)'; ctx.fill();
  ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,255,255,0.65)'; ctx.stroke();
  // distant arch silhouettes + hills + ground
  ctx.fillStyle = 'rgba(5,8,26,0.34)';
  for (const ax of [26, 174]) {
    ctx.beginPath(); ctx.moveTo(ax - 15, 120); ctx.lineTo(ax - 15, 46); ctx.arc(ax, 46, 15, Math.PI, 0); ctx.lineTo(ax + 15, 120); ctx.closePath(); ctx.fill();
  }
  ctx.beginPath(); ctx.ellipse(34, 126, 92, 34, 0, Math.PI, 0); ctx.fill();
  ctx.beginPath(); ctx.ellipse(172, 128, 96, 38, 0, Math.PI, 0); ctx.fill();
  ctx.fillStyle = 'rgba(5,8,26,0.5)';
  ctx.beginPath(); ctx.ellipse(100, 134, 128, 34, 0, Math.PI, 0); ctx.fill();
  // drifting particles (embers / bubbles / pollen / stars by suit colour)
  for (let i = 0; i < 22; i += 1) {
    ctx.globalAlpha = 0.35 + rnd() * 0.6;
    ctx.fillStyle = rnd() > 0.72 ? '#ffe9a8' : '#ffffff';
    ctx.beginPath(); ctx.arc(8 + rnd() * 184, 6 + rnd() * 104, 1 + rnd() * 2.2, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  const id = card.id;
  if (id === 'phoenixRite') {
    // phoenix rising: layered feather wings swept wide, crest, tail streamers
    for (const side of [-1, 1]) {
      for (let f = 0; f < 4; f += 1) { // wing feathers, longest on top
        ctx.save();
        ctx.translate(100 + side * 8, 58);
        ctx.rotate(side * (0.28 + f * 0.3));
        flameShape(ctx, side * (34 - f * 4), -6, 40 - f * 6, side * 10);
        ctx.fillStyle = ['#ff5a2e', '#ff7a2e', '#ffa02e', '#ffc22e'][f]; ctx.fill();
        ctx.lineWidth = 2.8; ctx.strokeStyle = 'rgba(90,16,4,0.85)'; ctx.stroke();
        ctx.restore();
      }
      for (let f = 0; f < 3; f += 1) { // tail streamers
        ctx.strokeStyle = ['#ff5a2e', '#ffa02e', '#ffe9a8'][f]; ctx.lineWidth = 6.5 - f; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(100 + side * 5, 86);
        ctx.bezierCurveTo(100 + side * (28 + f * 13), 102, 100 + side * (10 + f * 17), 112, 100 + side * (36 + f * 15), 119);
        ctx.stroke();
      }
    }
    // body
    flameShape(ctx, 100, 60, 36); ctx.fillStyle = '#ff8a2e'; ctx.fill();
    ctx.lineWidth = 3.2; ctx.strokeStyle = 'rgba(90,16,4,0.9)'; ctx.stroke();
    flameShape(ctx, 100, 69, 21); ctx.fillStyle = '#ffe9a8'; ctx.fill();
    // head in profile with beak + crest flames
    ctx.beginPath(); ctx.arc(104, 28, 12.5, 0, Math.PI * 2); ctx.fillStyle = '#ffa02e'; ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(90,16,4,0.9)'; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(114, 24); ctx.lineTo(132, 30); ctx.lineTo(114, 35); ctx.closePath();
    ctx.fillStyle = '#ffe9a8'; ctx.fill(); ctx.stroke();
    for (let f = -1; f <= 1; f += 1) drawFlame(ctx, 100 + f * 9, 15 - Math.abs(f) * 2, 12, f * 5);
    ctx.beginPath(); ctx.arc(108, 27, 2.8, 0, Math.PI * 2); ctx.fillStyle = '#3a0d02'; ctx.fill();
    ctx.beginPath(); ctx.arc(109, 26, 1, 0, Math.PI * 2); ctx.fillStyle = '#ffffff'; ctx.fill();
  } else if (id === 'emberJab') {
    // flaming dagger jabbing diagonally, speed streaks
    ctx.strokeStyle = 'rgba(255,233,168,0.85)'; ctx.lineWidth = 5; ctx.lineCap = 'round';
    for (let i = 0; i < 4; i += 1) { ctx.beginPath(); ctx.moveTo(18 + i * 8, 24 + i * 20); ctx.lineTo(66 + i * 8, 24 + i * 20); ctx.stroke(); }
    ctx.save(); ctx.translate(112, 58); ctx.rotate(0.72);
    ctx.beginPath(); ctx.moveTo(0, -52); ctx.lineTo(13, 6); ctx.lineTo(-13, 6); ctx.closePath();
    const blade = ctx.createLinearGradient(0, -52, 0, 8); blade.addColorStop(0, '#fff7e0'); blade.addColorStop(1, '#ffb3ab');
    ctx.fillStyle = blade; ctx.fill(); ctx.lineWidth = 3.4; ctx.strokeStyle = '#5a1004'; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, -52); ctx.lineTo(0, 6); ctx.strokeStyle = 'rgba(90,16,4,0.6)'; ctx.lineWidth = 2.4; ctx.stroke();
    rr(ctx, -22, 6, 44, 9, 4); ctx.fillStyle = GOLD; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = '#5a1004'; ctx.stroke();
    rr(ctx, -6, 15, 12, 26, 5); ctx.fillStyle = '#7e1d16'; ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 47, 8, 0, Math.PI * 2); ctx.fillStyle = '#ff5a2e'; ctx.fill(); ctx.stroke();
    ctx.restore();
    drawFlame(ctx, 146, 22, 17, 8); drawFlame(ctx, 84, 96, 14, -6); drawFlame(ctx, 168, 84, 12, 5);
    star4(ctx, 150, 48, 13, '#ffe9a8');
  } else if (id === 'flameLash') {
    // whip of fire cracking across the frame
    for (const [lw, col] of [[13, '#ff5a2e'], [8, '#ffa02e'], [4, '#ffe9a8']]) {
      ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(16, 104);
      ctx.bezierCurveTo(70, 108, 52, 34, 112, 30);
      ctx.bezierCurveTo(156, 27, 158, 74, 184, 58);
      ctx.stroke();
    }
    rr(ctx, 6, 96, 30, 12, 6); ctx.fillStyle = '#7e1d16'; ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = '#3a0d02'; ctx.stroke();
    drawFlame(ctx, 186, 54, 18, 9); drawFlame(ctx, 118, 26, 13, 4); drawFlame(ctx, 60, 66, 11, -5);
    star4(ctx, 188, 40, 14, '#ffffff');
  } else if (id === 'cinderGuard') {
    shieldShape(ctx, 100, 60, 86, 100, '#8a2a1c', GOLD);
    shieldShape(ctx, 100, 60, 66, 80, '#c23a24', 'rgba(255,233,168,0.8)');
    drawFlame(ctx, 100, 56, 27);
    for (const dx of [-30, 30]) { ctx.beginPath(); ctx.arc(100 + dx, 24, 5, 0, Math.PI * 2); ctx.fillStyle = GOLD; ctx.fill(); }
    drawFlame(ctx, 38, 94, 13, -5); drawFlame(ctx, 162, 94, 13, 5);
  } else if (id === 'emberStorm') {
    // storm cloud raining fire
    ctx.fillStyle = '#3a1430';
    for (const [cx, cy, r] of [[62, 34, 27], [100, 26, 33], [140, 34, 27], [100, 42, 30]]) {
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.lineWidth = 3.4; ctx.strokeStyle = 'rgba(255,122,46,0.9)';
    ctx.beginPath(); ctx.arc(100, 26, 33, Math.PI * 1.05, Math.PI * 1.95); ctx.stroke();
    for (let i = 0; i < 6; i += 1) {
      const fx = 34 + i * 27, fy = 72 + (i % 2) * 22;
      ctx.strokeStyle = 'rgba(255,160,46,0.85)'; ctx.lineWidth = 4; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(fx + 12, fy - 26); ctx.lineTo(fx + 3, fy - 8); ctx.stroke();
      drawFlame(ctx, fx, fy, 15, -7);
    }
  } else if (id === 'tideCut') {
    // great curling wave with foam crest, slicing crescent
    waveBand(ctx, 92, 7, 'rgba(10,60,100,0.85)', 30);
    ctx.beginPath();
    ctx.moveTo(6, 120); ctx.lineTo(6, 66);
    ctx.bezierCurveTo(40, 18, 116, 8, 152, 38);
    ctx.bezierCurveTo(176, 58, 168, 92, 138, 96);
    ctx.bezierCurveTo(162, 78, 150, 48, 118, 44);
    ctx.bezierCurveTo(76, 39, 44, 66, 40, 120);
    ctx.closePath();
    const wg = ctx.createLinearGradient(0, 10, 0, 120); wg.addColorStop(0, '#7fe0ff'); wg.addColorStop(1, '#1466a0');
    ctx.fillStyle = wg; ctx.fill(); ctx.lineWidth = 3.6; ctx.strokeStyle = '#062a44'; ctx.stroke();
    ctx.fillStyle = '#ffffff';
    for (const [fx, fy, r] of [[152, 38, 11], [132, 26, 9], [108, 20, 8], [166, 56, 8], [86, 22, 7]]) {
      ctx.beginPath(); ctx.arc(fx, fy, r, 0, Math.PI * 2); ctx.fill();
    }
    for (const [dx, dy, s] of [[178, 84, 10], [60, 96, 8], [190, 40, 7]]) droplet(ctx, dx, dy, s, '#bfeaff');
    waveBand(ctx, 106, 6, 'rgba(6,42,68,0.9)', 0);
  } else if (id === 'mistVeil') {
    // crescent moon behind drifting mist bands, veil arch
    ctx.beginPath(); ctx.arc(138, 36, 24, 0, Math.PI * 2); ctx.fillStyle = '#fff3cf'; ctx.fill();
    ctx.beginPath(); ctx.arc(150, 30, 21, 0, Math.PI * 2); ctx.fillStyle = suit.color; ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(52, 118); ctx.lineTo(52, 52); ctx.arc(100, 52, 48, Math.PI, 0); ctx.lineTo(148, 118); ctx.stroke();
    for (let i = 0; i < 5; i += 1) {
      const my = 52 + i * 15;
      ctx.fillStyle = `rgba(230,246,255,${0.5 + (i % 2) * 0.22})`;
      ctx.beginPath(); ctx.ellipse(100 + (i % 2 ? 18 : -18), my, 78 - i * 4, 10, 0, 0, Math.PI * 2); ctx.fill();
    }
    star4(ctx, 44, 30, 10, '#ffffff'); star4(ctx, 74, 18, 7, '#ffe9a8');
    droplet(ctx, 100, 88, 13, '#dff4ff');
  } else if (id === 'riptide') {
    // whirlpool spiral with foam ring
    waveBand(ctx, 96, 6, 'rgba(10,60,100,0.8)', 12);
    for (let ring = 0; ring < 4; ring += 1) {
      ctx.strokeStyle = ['#dff4ff', '#7fe0ff', '#39c2ff', '#1466a0'][ring];
      ctx.lineWidth = 9 - ring;
      ctx.beginPath();
      ctx.arc(100, 58, 44 - ring * 10, ring * 0.9, ring * 0.9 + Math.PI * 1.55);
      ctx.stroke();
    }
    ctx.beginPath(); ctx.arc(100, 58, 9, 0, Math.PI * 2); ctx.fillStyle = '#062a44'; ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = '#dff4ff'; ctx.stroke();
    ctx.fillStyle = '#ffffff';
    for (let i = 0; i < 9; i += 1) {
      const a = (i / 9) * Math.PI * 2;
      ctx.beginPath(); ctx.arc(100 + Math.cos(a) * 52, 58 + Math.sin(a) * 40, 4.5, 0, Math.PI * 2); ctx.fill();
    }
    droplet(ctx, 34, 30, 9, '#bfeaff'); droplet(ctx, 168, 26, 8, '#bfeaff');
  } else if (id === 'deepCurrent') {
    // deep layers, bubbles rising, a fish riding the current
    waveBand(ctx, 44, 6, 'rgba(57,194,255,0.4)', 0);
    waveBand(ctx, 70, 7, 'rgba(20,102,160,0.55)', 40);
    waveBand(ctx, 96, 6, 'rgba(6,42,68,0.85)', 16);
    ctx.strokeStyle = 'rgba(223,244,255,0.9)'; ctx.lineWidth = 5; ctx.lineCap = 'round';
    for (const [y0, x0] of [[34, 18], [58, 30], [82, 14]]) {
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x0 + 52, y0);
      ctx.moveTo(x0 + 40, y0 - 9); ctx.lineTo(x0 + 54, y0); ctx.lineTo(x0 + 40, y0 + 9); ctx.stroke();
    }
    // fish silhouette
    ctx.save(); ctx.translate(128, 62);
    ctx.beginPath(); ctx.ellipse(0, 0, 34, 15, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#bfeaff'; ctx.fill(); ctx.lineWidth = 3.4; ctx.strokeStyle = '#062a44'; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-30, 0); ctx.lineTo(-52, -17); ctx.lineTo(-52, 17); ctx.closePath();
    ctx.fillStyle = '#7fe0ff'; ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(2, -13); ctx.lineTo(14, -26); ctx.lineTo(20, -11); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(20, -3, 3.6, 0, Math.PI * 2); ctx.fillStyle = '#062a44'; ctx.fill();
    ctx.beginPath(); ctx.arc(12, 0, 11, -1.1, 1.1); ctx.strokeStyle = 'rgba(6,42,68,0.7)'; ctx.lineWidth = 2.6; ctx.stroke();
    ctx.restore();
    for (const [bx, by, r] of [[160, 34, 6], [172, 20, 4.5], [150, 18, 3.6], [44, 104, 5], [58, 92, 3.6]]) {
      ctx.beginPath(); ctx.arc(bx, by, r, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 2.4; ctx.stroke();
    }
  } else if (id === 'tideAegis') {
    shieldShape(ctx, 100, 60, 88, 102, '#1466a0', '#bfeaff');
    shieldShape(ctx, 100, 60, 68, 82, '#39c2ff', 'rgba(255,255,255,0.8)');
    // scallop shell on the shield
    ctx.beginPath(); ctx.arc(100, 66, 27, Math.PI, 0); ctx.closePath();
    ctx.fillStyle = '#fff3cf'; ctx.fill(); ctx.lineWidth = 3.4; ctx.strokeStyle = '#062a44'; ctx.stroke();
    ctx.strokeStyle = 'rgba(6,42,68,0.65)'; ctx.lineWidth = 2.6;
    for (let i = -3; i <= 3; i += 1) {
      ctx.beginPath(); ctx.moveTo(100, 66); ctx.lineTo(100 + i * 8.4, 66 - Math.sqrt(Math.max(0, 27 * 27 - (i * 8.4) ** 2))); ctx.stroke();
    }
    ctx.beginPath(); ctx.arc(100, 66, 7, 0, Math.PI * 2); ctx.fillStyle = '#ffd166'; ctx.fill();
    ctx.lineWidth = 2.6; ctx.strokeStyle = '#062a44'; ctx.stroke();
    waveBand(ctx, 104, 6, 'rgba(6,42,68,0.85)', 20);
    droplet(ctx, 36, 36, 9, '#dff4ff'); droplet(ctx, 166, 36, 9, '#dff4ff');
  } else if (id === 'thornBite') {
    // carnivorous thorn plant snapping, fangs and vines
    vineCurve(ctx, [[100, 120], [88, 96], [104, 80], [100, 66]], '#1d5c35', 9);
    leafShape(ctx, 66, 104, 20, -0.9, '#3fae62'); leafShape(ctx, 136, 106, 20, 0.9, '#3fae62');
    for (const side of [-1, 1]) { // jaws
      ctx.save(); ctx.translate(100, 52); ctx.rotate(side * 0.5);
      ctx.beginPath(); ctx.ellipse(side * 26, 0, 34, 17, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#2e8f4e'; ctx.fill(); ctx.lineWidth = 3.6; ctx.strokeStyle = '#0c3319'; ctx.stroke();
      ctx.beginPath(); ctx.ellipse(side * 28, 2, 24, 10, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#c22e4a'; ctx.fill();
      ctx.restore();
    }
    for (let i = -2; i <= 2; i += 1) { // fangs top and bottom
      thornSpike(ctx, 100 + i * 15, 34 + Math.abs(i) * 3, 17, Math.PI, '#ffffff');
      thornSpike(ctx, 100 + i * 15, 72 - Math.abs(i) * 3, 15, 0, '#ffffff');
    }
    for (const side of [-1, 1]) thornSpike(ctx, 100 + side * 52, 30, 16, side * 0.7, '#e9f5d8');
    droplet(ctx, 152, 84, 9, '#9fe870'); droplet(ctx, 48, 84, 8, '#9fe870');
  } else if (id === 'briarWall') {
    // woven briar wall: crossed vines, thorns, leaves, one rose
    for (let i = 0; i < 4; i += 1) {
      vineCurve(ctx, [[16 + i * 8, 118], [60, 84 - i * 16], [140, 96 - i * 18], [186 - i * 6, 40 + i * 6]], i % 2 ? '#1d5c35' : '#2e8f4e', 8);
      vineCurve(ctx, [[186 - i * 8, 118], [140, 84 - i * 16], [60, 96 - i * 18], [14 + i * 6, 40 + i * 6]], i % 2 ? '#2e8f4e' : '#1d5c35', 8);
    }
    for (const [tx, ty, a] of [[52, 66, -0.6], [100, 44, 0.2], [148, 66, 0.6], [76, 96, -0.3], [128, 96, 0.3], [100, 76, 0]]) thornSpike(ctx, tx, ty, 17, a);
    leafShape(ctx, 40, 34, 16, -0.7, '#5ee08a'); leafShape(ctx, 162, 32, 16, 0.7, '#5ee08a');
    leafShape(ctx, 100, 108, 15, 0.2, '#3fae62');
    roseShape(ctx, 100, 58, 15);
  } else if (id === 'venomSeed') {
    // sprouting seed pod dripping venom into a puddle
    vineCurve(ctx, [[100, 92], [98, 70], [100, 54]], '#1d5c35', 7);
    leafShape(ctx, 76, 46, 22, -0.85, '#5ee08a'); leafShape(ctx, 124, 46, 22, 0.85, '#5ee08a');
    ctx.beginPath(); ctx.ellipse(100, 88, 27, 21, 0, 0, Math.PI * 2);
    const seedG = ctx.createLinearGradient(0, 67, 0, 109); seedG.addColorStop(0, '#9fe870'); seedG.addColorStop(1, '#2e8f4e');
    ctx.fillStyle = seedG; ctx.fill(); ctx.lineWidth = 3.8; ctx.strokeStyle = '#0c3319'; ctx.stroke();
    ctx.beginPath(); ctx.ellipse(100, 88, 13, 18, 0, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(12,51,25,0.65)'; ctx.lineWidth = 2.8; ctx.stroke();
    for (const side of [-1, 1]) thornSpike(ctx, 100 + side * 27, 80, 13, side * 1.2);
    droplet(ctx, 64, 76, 11, '#c6ff7a'); droplet(ctx, 138, 70, 9, '#c6ff7a'); droplet(ctx, 122, 98, 8, '#c6ff7a');
    ctx.beginPath(); ctx.ellipse(100, 114, 56, 8, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(159,232,112,0.75)'; ctx.fill();
    ctx.beginPath(); ctx.ellipse(78, 113, 16, 3.4, 0, 0, Math.PI * 2); ctx.fillStyle = 'rgba(255,255,255,0.65)'; ctx.fill();
    text(ctx, '☠', 100, 90, { size: 21, color: '#0c3319', weight: 900 });
  } else if (id === 'wildGrowth') {
    // great blooming tree under sun rays
    ctx.strokeStyle = 'rgba(255,233,168,0.55)'; ctx.lineWidth = 6; ctx.lineCap = 'round';
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * Math.PI * 2;
      ctx.beginPath(); ctx.moveTo(100 + Math.cos(a) * 44, 52 + Math.sin(a) * 40);
      ctx.lineTo(100 + Math.cos(a) * 58, 52 + Math.sin(a) * 52); ctx.stroke();
    }
    ctx.strokeStyle = '#5a3a1a'; ctx.lineWidth = 13;
    ctx.beginPath(); ctx.moveTo(100, 118); ctx.quadraticCurveTo(96, 88, 100, 64); ctx.stroke();
    ctx.lineWidth = 7;
    for (const side of [-1, 1]) {
      ctx.beginPath(); ctx.moveTo(100, 78); ctx.quadraticCurveTo(100 + side * 26, 66, 100 + side * 40, 50); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(100, 118); ctx.quadraticCurveTo(100 + side * 22, 112, 100 + side * 38, 118); ctx.stroke();
    }
    for (const [cx, cy, r, col] of [[66, 44, 27, '#2e8f4e'], [134, 44, 27, '#2e8f4e'], [100, 30, 31, '#3fae62'], [82, 56, 22, '#5ee08a'], [120, 56, 22, '#5ee08a']]) {
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fillStyle = col; ctx.fill();
      ctx.lineWidth = 3; ctx.strokeStyle = '#0c3319'; ctx.stroke();
    }
    roseShape(ctx, 72, 40, 10); roseShape(ctx, 128, 38, 10); roseShape(ctx, 100, 58, 9);
    leafShape(ctx, 48, 102, 15, -0.8, '#5ee08a'); leafShape(ctx, 154, 102, 15, 0.8, '#5ee08a');
  } else if (id === 'thornCrown') {
    crownShape(ctx, 100, 62, 118, 72, '#c9922e', '#5a3a00');
    crownShape(ctx, 100, 66, 100, 56, GOLD, '#8a5a00');
    vineCurve(ctx, [[44, 84], [76, 66], [124, 84], [158, 64]], '#1d5c35', 7);
    vineCurve(ctx, [[46, 62], [84, 82], [120, 60], [156, 80]], '#2e8f4e', 6);
    for (const [tx, ty, a] of [[62, 70, -0.5], [100, 78, 0.15], [138, 70, 0.5], [82, 58, -0.2], [120, 56, 0.25]]) thornSpike(ctx, tx, ty, 16, a);
    roseShape(ctx, 100, 84, 14);
    leafShape(ctx, 52, 44, 15, -0.8, '#5ee08a'); leafShape(ctx, 150, 44, 15, 0.8, '#5ee08a');
    droplet(ctx, 100, 112, 8, '#c22e4a');
  } else if (id === 'starBolt') {
    // lightning bolt hurled from a bright star, comet trail
    star4(ctx, 58, 34, 30, '#ffe9a8'); star4(ctx, 58, 34, 17, '#ffffff');
    ctx.strokeStyle = 'rgba(199,146,255,0.85)'; ctx.lineWidth = 6; ctx.lineCap = 'round';
    for (let i = 0; i < 3; i += 1) { ctx.beginPath(); ctx.moveTo(30, 58 + i * 16); ctx.lineTo(78, 44 + i * 14); ctx.stroke(); }
    ctx.beginPath();
    ctx.moveTo(128, 8); ctx.lineTo(92, 62); ctx.lineTo(116, 62); ctx.lineTo(96, 112);
    ctx.lineTo(152, 48); ctx.lineTo(124, 48); ctx.closePath();
    const bolt = ctx.createLinearGradient(0, 8, 0, 112); bolt.addColorStop(0, '#ffffff'); bolt.addColorStop(1, '#c792ff');
    ctx.fillStyle = bolt; ctx.fill(); ctx.lineWidth = 3.8; ctx.strokeStyle = '#2a1747'; ctx.stroke();
    star4(ctx, 168, 88, 14, '#ffe9a8'); star4(ctx, 44, 102, 10, '#c792ff');
  } else if (id === 'fateDraw') {
    // three fanned fate cards under an all-seeing eye
    for (let i = -1; i <= 1; i += 1) {
      ctx.save(); ctx.translate(100 + i * 42, 78); ctx.rotate(i * 0.24);
      rr(ctx, -27, -42, 54, 84, 8);
      const cg = ctx.createLinearGradient(0, -42, 0, 42); cg.addColorStop(0, '#fdf6e0'); cg.addColorStop(1, '#e9d9ae');
      ctx.fillStyle = cg; ctx.fill(); ctx.lineWidth = 3.6; ctx.strokeStyle = '#2a1747'; ctx.stroke();
      text(ctx, SUITS[i + 1].glyph, 0, -12, { size: 34, color: SUITS[i + 1].color, font: SERIF });
      star4(ctx, 0, 20, 11, GOLD);
      ctx.restore();
    }
    ctx.beginPath(); ctx.ellipse(100, 26, 34, 17, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff'; ctx.fill(); ctx.lineWidth = 3.6; ctx.strokeStyle = '#2a1747'; ctx.stroke();
    ctx.beginPath(); ctx.arc(100, 26, 11, 0, Math.PI * 2); ctx.fillStyle = '#7a3fd1'; ctx.fill();
    ctx.beginPath(); ctx.arc(100, 26, 5, 0, Math.PI * 2); ctx.fillStyle = '#120826'; ctx.fill();
    ctx.beginPath(); ctx.arc(104, 22, 2.4, 0, Math.PI * 2); ctx.fillStyle = '#ffffff'; ctx.fill();
    star4(ctx, 36, 22, 10, '#ffe9a8'); star4(ctx, 166, 24, 10, '#ffe9a8');
  } else if (id === 'eclipse') {
    // black eclipse disc, corona rays, crescent moons either side
    ctx.strokeStyle = 'rgba(255,209,102,0.9)'; ctx.lineCap = 'round';
    for (let i = 0; i < 16; i += 1) {
      const a = (i / 16) * Math.PI * 2;
      ctx.lineWidth = i % 2 ? 4 : 7;
      ctx.beginPath();
      ctx.moveTo(100 + Math.cos(a) * 40, 56 + Math.sin(a) * 40);
      ctx.lineTo(100 + Math.cos(a) * (i % 2 ? 52 : 62), 56 + Math.sin(a) * (i % 2 ? 52 : 62));
      ctx.stroke();
    }
    ctx.beginPath(); ctx.arc(100, 56, 38, 0, Math.PI * 2); ctx.fillStyle = '#05071a'; ctx.fill();
    ctx.lineWidth = 5; ctx.strokeStyle = GOLD; ctx.stroke();
    ctx.beginPath(); ctx.arc(88, 44, 30, Math.PI * 0.7, Math.PI * 1.45);
    ctx.strokeStyle = 'rgba(199,146,255,0.9)'; ctx.lineWidth = 4; ctx.stroke();
    star4(ctx, 100, 56, 13, '#c792ff');
    for (const side of [-1, 1]) {
      ctx.beginPath(); ctx.arc(100 + side * 76, 92, 15, 0, Math.PI * 2); ctx.fillStyle = '#ffe9a8'; ctx.fill();
      ctx.beginPath(); ctx.arc(100 + side * 83, 88, 13, 0, Math.PI * 2); ctx.fillStyle = suit.dark; ctx.fill();
    }
  } else if (id === 'novaSigil') {
    // eight-point nova inside double sigil rings with orbiting suit glyphs
    for (const [r, lw, col] of [[50, 4, GOLD], [42, 2.4, 'rgba(255,233,168,0.85)']]) {
      ctx.beginPath(); ctx.arc(100, 58, r, 0, Math.PI * 2);
      ctx.lineWidth = lw; ctx.strokeStyle = col; ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(255,209,102,0.75)'; ctx.lineWidth = 3;
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * Math.PI * 2 + 0.39;
      ctx.beginPath(); ctx.moveTo(100 + Math.cos(a) * 42, 58 + Math.sin(a) * 42);
      ctx.lineTo(100 + Math.cos(a) * 50, 58 + Math.sin(a) * 50); ctx.stroke();
    }
    star4(ctx, 100, 58, 40, '#ffd166');
    ctx.save(); ctx.translate(100, 58); ctx.rotate(Math.PI / 4); ctx.translate(-100, -58);
    star4(ctx, 100, 58, 32, '#ff9a3d'); ctx.restore();
    star4(ctx, 100, 58, 19, '#ffffff');
    SUITS.forEach((s2, i) => {
      const a = (i / 4) * Math.PI * 2 + 0.78;
      text(ctx, s2.glyph, 100 + Math.cos(a) * 66, 58 + Math.sin(a) * 50, { size: 25, color: s2.color, font: SERIF });
    });
  } else if (id === 'crownFall') {
    // crown tumbling from the stars, trail of sparks, tilted mid-fall
    ctx.strokeStyle = 'rgba(255,233,168,0.85)'; ctx.lineWidth = 5; ctx.lineCap = 'round';
    for (let i = 0; i < 4; i += 1) {
      ctx.beginPath(); ctx.moveTo(28 + i * 16, 10 + i * 6); ctx.lineTo(64 + i * 16, 42 + i * 6); ctx.stroke();
    }
    star4(ctx, 44, 30, 12, '#ffe9a8'); star4(ctx, 160, 22, 10, '#c792ff'); star4(ctx, 178, 58, 8, '#ffffff');
    ctx.save(); ctx.translate(104, 74); ctx.rotate(0.42);
    crownShape(ctx, 0, 0, 112, 68, GOLD, '#5a3a00');
    crownShape(ctx, 0, 4, 94, 52, '#ffd166', '#8a5a00');
    for (const [dx, col] of [[-32, '#ff5a4e'], [0, '#c792ff'], [32, '#39c2ff']]) {
      ctx.beginPath(); ctx.arc(dx, 14, 8, 0, Math.PI * 2); ctx.fillStyle = col; ctx.fill();
      ctx.lineWidth = 2.6; ctx.strokeStyle = '#5a3a00'; ctx.stroke();
    }
    ctx.restore();
    ctx.beginPath(); ctx.ellipse(104, 114, 62, 7, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(5,8,26,0.55)'; ctx.fill();
  } else {
    // fallback: big suit glyph (should not happen with the shipped catalogue)
    text(ctx, suit.glyph, 100, 62, { size: 72, color: 'rgba(255,255,255,0.95)', font: SERIF });
  }
  // small suit watermark so the row reads even before the footer
  ctx.beginPath(); ctx.arc(186, 106, 12, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(8,10,28,0.82)'; ctx.fill();
  ctx.lineWidth = 2.2; ctx.strokeStyle = GOLD; ctx.stroke();
  text(ctx, suit.glyph, 186, 107, { size: 17, color: suit.color, font: SERIF });
  ctx.restore();
  // art window frame
  rr(ctx, x, y, w, h, 10);
  ctx.lineWidth = 2.4; ctx.strokeStyle = suit.dark; ctx.stroke();
}

// ---------- cards ----------
// One big effect line, cost orb, suit + rarity footer. No duplicated small
// print: what the card does is readable at a glance, exactly once.
export function drawCard(ctx, x, y, w, h, card, { glow = false, dim = false, angle = 0, keyLabel = '' } = {}) {
  const suit = suitById(card.suit);
  const rare = card.rarity === 'rare';
  ctx.save();
  ctx.translate(x + w / 2, y + h / 2);
  ctx.rotate(angle);
  ctx.translate(-w / 2, -h / 2);
  if (glow) { ctx.shadowColor = suit.color; ctx.shadowBlur = 26; }
  const face = ctx.createLinearGradient(0, 0, 0, h);
  face.addColorStop(0, '#fdf6e0');
  face.addColorStop(1, '#e9d9ae');
  rr(ctx, 0, 0, w, h, 14);
  ctx.fillStyle = face; ctx.fill();
  ctx.shadowBlur = 0;
  ctx.lineWidth = glow ? 5 : 3.5;
  ctx.strokeStyle = rare ? '#9a6a00' : suit.dark; ctx.stroke();
  rr(ctx, 6, 6, w - 12, h - 12, 10);
  ctx.lineWidth = 1.5; ctx.strokeStyle = suit.color; ctx.stroke();
  // header band with the card name, between cost orb and key badge
  rr(ctx, 6, 6, w - 12, h * 0.16, 10);
  ctx.fillStyle = suit.dark; ctx.fill();
  const orbR = Math.min(17.5, w * 0.165);
  const nameLeft = w < 115 ? orbR * 2 + 12 : 44;
  const nameRight = keyLabel ? w - 36 : w - 8;
  let nameSize = Math.min(20, w * 0.125);
  while (textWidth(ctx, card.name.toUpperCase(), nameSize) > nameRight - nameLeft && nameSize > 7) nameSize -= 0.5;
  text(ctx, card.name.toUpperCase(), (nameLeft + nameRight) / 2, 6 + h * 0.083, { size: nameSize, color: '#fff7e0', weight: 800 });
  // art window: a procedural mini-scene per card (see drawCardArt)
  const ay = h * 0.195, ah = h * 0.355;
  drawCardArt(ctx, 12, ay, w - 24, ah, card, suit);
  // THE effect: one large line (wraps to two only when it must)
  let fxSize = Math.min(22, w * 0.145);
  while (textWidth(ctx, card.text, fxSize, 900) > w - 18 && fxSize > 8.5) fxSize -= 0.5;
  if (textWidth(ctx, card.text, fxSize, 900) <= w - 18) {
    text(ctx, card.text, w / 2, h * 0.645, { size: fxSize, color: '#2c2410', weight: 900 });
  } else {
    wrapText(ctx, card.text, w / 2, h * 0.615, w - 24, fxSize * 1.12, { size: fxSize, color: '#2c2410', weight: 900 });
  }
  // divider + footer: suit (this row wakes) and rarity
  ctx.strokeStyle = suit.color; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(16, h * 0.76); ctx.lineTo(w - 16, h * 0.76); ctx.stroke();
  text(ctx, `${suit.glyph} ${suit.name} ROW`, w / 2, h * 0.83, { size: Math.min(15, w * 0.1), color: suit.dark, weight: 900 });
  text(ctx, rare ? '◆ RARE' : 'COMMON', w / 2, h * 0.925, {
    size: Math.min(13.5, w * 0.09), color: rare ? '#9a6a00' : '#7a6c44', weight: 900,
  });
  // cost orb (scales down on the small played-zone card so it never
  // covers the card name)
  ctx.beginPath(); ctx.arc(orbR + 5, orbR + 5, orbR, 0, Math.PI * 2);
  ctx.fillStyle = '#1b3fae'; ctx.fill();
  ctx.lineWidth = 3; ctx.strokeStyle = GOLD; ctx.stroke();
  text(ctx, String(card.cost), orbR + 5, orbR + 6, { size: Math.min(21, orbR * 1.25), color: '#ffffff', weight: 900 });
  if (keyLabel) {
    ctx.beginPath(); ctx.arc(w - 20, 22, 13, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(10,14,36,0.9)'; ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = GOLD; ctx.stroke();
    text(ctx, keyLabel, w - 20, 23, { size: 14, color: GOLD, weight: 900 });
  }
  if (dim) { rr(ctx, 0, 0, w, h, 14); ctx.fillStyle = 'rgba(10,12,30,0.38)'; ctx.fill(); }
  ctx.restore();
}
export function drawCardBack(ctx, x, y, w, h, label = '', angle = 0) {
  ctx.save();
  ctx.translate(x + w / 2, y + h / 2);
  ctx.rotate(angle);
  ctx.translate(-w / 2, -h / 2);
  rr(ctx, 0, 0, w, h, 12);
  const g = ctx.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, '#27337e'); g.addColorStop(1, '#10163e');
  ctx.fillStyle = g; ctx.fill();
  ctx.lineWidth = 3; ctx.strokeStyle = GOLD; ctx.stroke();
  rr(ctx, 7, 7, w - 14, h - 14, 9);
  ctx.lineWidth = 1.5; ctx.strokeStyle = 'rgba(232,182,76,0.6)'; ctx.stroke();
  // four-suit corner marks + centre sigil: a real card back, not a blank slab
  const cs = Math.min(15, w * 0.22);
  const inset = Math.min(17, w * 0.24);
  text(ctx, '♥', inset, inset + 1, { size: cs, color: '#ff5a4e', font: SERIF });
  text(ctx, '♠', w - inset, inset + 1, { size: cs, color: '#c792ff', font: SERIF });
  text(ctx, '♣', inset, h - inset - 1, { size: cs, color: '#5ee08a', font: SERIF });
  text(ctx, '♦', w - inset, h - inset - 1, { size: cs, color: '#39c2ff', font: SERIF });
  text(ctx, '✦', w / 2, h / 2 - (label ? 15 : 0), { size: Math.min(36, w * 0.42), color: GOLD });
  if (label) text(ctx, label, w / 2, h / 2 + 25, { size: label.length > 7 ? 13 : 15, color: INK, weight: 800 });
  ctx.restore();
}
// A face-down hand: overlapping backs in a fan, centred on cx, top edge at y.
function drawOpponentFan(ctx, cx, y, count, cardW, cardH) {
  const n = Math.max(0, Math.min(7, count));
  if (n === 0) {
    text(ctx, '(hand empty — reshuffling)', cx, y + cardH / 2, { size: 14, color: MUTED, weight: 700 });
    return;
  }
  const step = cardW * 0.72;
  const total = cardW + (n - 1) * step;
  for (let i = 0; i < n; i += 1) {
    const angle = (i - (n - 1) / 2) * 0.07;
    drawCardBack(ctx, cx - total / 2 + i * step, y + Math.abs(i - (n - 1) / 2) * 3, cardW, cardH, '', angle);
  }
}

// ---------- keeper portrait ----------
// Three distinct, large Keepers: Bramble Warden (antlers, leaves, bark),
// Drowned Oracle (wave hair, third eye, fins), Eclipse Keeper (crescent
// crown, eclipse halo, star cloak). Each holds a fan of face-down cards —
// the hand it plays its intent from. Bounding box ~ x±128, y-140..+125.
export function drawKeeper(ctx, cx, cy, scale, def, gate, { defeated = false } = {}) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);
  if (defeated) ctx.rotate(-0.06); // slumped: this Keeper is broken
  // arena arch behind the Keeper
  ctx.strokeStyle = 'rgba(232,182,76,0.5)';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(-118, 122);
  ctx.lineTo(-118, -34);
  ctx.arc(0, -34, 118, Math.PI, 0);
  ctx.lineTo(118, 122);
  ctx.stroke();
  ctx.strokeStyle = def.hue + '66';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(-104, 122);
  ctx.lineTo(-104, -34);
  ctx.arc(0, -34, 104, Math.PI, 0);
  ctx.lineTo(104, 122);
  ctx.stroke();
  // halo glow
  const halo = ctx.createRadialGradient(0, -16, 10, 0, -16, 135);
  halo.addColorStop(0, def.hue + '55');
  halo.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = halo;
  ctx.beginPath(); ctx.arc(0, -16, 135, 0, Math.PI * 2); ctx.fill();
  if (gate === 2) { // eclipse disc + corona behind the head
    ctx.beginPath(); ctx.arc(0, -52, 62, 0, Math.PI * 2);
    ctx.fillStyle = '#05071a'; ctx.fill();
    ctx.lineWidth = 4; ctx.strokeStyle = GOLD; ctx.stroke();
    ctx.strokeStyle = 'rgba(232,182,76,0.65)'; ctx.lineWidth = 3; ctx.lineCap = 'round';
    for (let i = 0; i < 12; i += 1) {
      const a = (i / 12) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 68, -52 + Math.sin(a) * 68);
      ctx.lineTo(Math.cos(a) * 80, -52 + Math.sin(a) * 80);
      ctx.stroke();
    }
  }
  // orbiting gate ornaments: leaves / droplets / stars, never generic glyphs
  for (let i = 0; i < 6; i += 1) {
    const a = (i / 6) * Math.PI * 2 + 0.5;
    const ox = Math.cos(a) * 112, oy = -18 + Math.sin(a) * 98;
    if (gate === 0) leafShape(ctx, ox, oy, 13, a + 1.2, i % 2 ? '#5ee08a' : '#3fae62');
    else if (gate === 1) droplet(ctx, ox, oy, 10, i % 2 ? '#9fd8ff' : '#39c2ff');
    else star4(ctx, ox, oy, i % 2 ? 11 : 15, i % 2 ? '#c792ff' : GOLD);
  }
  // ---- headgear per gate ----
  ctx.lineCap = 'round';
  if (gate === 0) { // bramble antlers: thick, many tines, leaf + rose clusters
    for (const side of [-1, 1]) {
      ctx.strokeStyle = '#6b3f1c';
      ctx.lineWidth = 11;
      ctx.beginPath();
      ctx.moveTo(side * 28, -76);
      ctx.quadraticCurveTo(side * 74, -122, side * 100, -138);
      ctx.stroke();
      ctx.strokeStyle = '#8a5a2b';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(side * 30, -80);
      ctx.quadraticCurveTo(side * 72, -122, side * 98, -136);
      ctx.stroke();
      ctx.strokeStyle = '#6b3f1c';
      for (const [x1, y1, x2, y2, lw] of [[52, -104, 58, -138, 6], [74, -120, 96, -140, 5.5], [84, -126, 110, -128, 5], [40, -92, 30, -124, 5.5], [64, -112, 82, -134, 4.5]]) {
        ctx.lineWidth = lw;
        ctx.beginPath(); ctx.moveTo(side * x1, y1); ctx.quadraticCurveTo(side * ((x1 + x2) / 2 + 4), (y1 + y2) / 2, side * x2, y2); ctx.stroke();
      }
      leafShape(ctx, side * 60, -140, 15, side * 0.5, '#5ee08a');
      leafShape(ctx, side * 104, -132, 14, side * 1.1, '#3fae62');
      leafShape(ctx, side * 30, -126, 13, side * -0.4, '#5ee08a');
      leafShape(ctx, side * 86, -112, 12, side * 0.9, '#9fe870');
      roseShape(ctx, side * 44, -108, 9);
    }
    leafShape(ctx, 0, -104, 16, 0.15, '#5ee08a');
    roseShape(ctx, 0, -92, 10);
  } else if (gate === 1) { // drowned wave-hair: thick curling tentacles, foam, shell pins
    for (const side of [-1, 1]) {
      for (let t = 0; t < 4; t += 1) {
        ctx.strokeStyle = ['#1466a0', '#1d84c9', '#39c2ff', '#7fe0ff'][t];
        ctx.lineWidth = 11 - t * 2;
        ctx.beginPath();
        ctx.moveTo(side * (22 + t * 13), -86 + t * 5);
        ctx.bezierCurveTo(side * (80 + t * 9), -116 + t * 13, side * (60 + t * 15), -50 + t * 19, side * (90 + t * 7), -10 + t * 27);
        ctx.stroke();
        // curl tip
        ctx.lineWidth = 5 - t * 0.6;
        ctx.beginPath(); ctx.arc(side * (90 + t * 7), -4 + t * 27, 8 - t, 0, Math.PI * 1.6); ctx.stroke();
      }
      ctx.fillStyle = '#ffffff';
      for (const [fx, fy, r] of [[84, -96, 6], [98, -64, 5], [76, -118, 5], [104, -28, 4.5]]) {
        ctx.beginPath(); ctx.arc(side * fx, fy, r, 0, Math.PI * 2); ctx.fill();
      }
      droplet(ctx, side * 96, 30, 9, '#9fd8ff');
      droplet(ctx, side * 84, 58, 7, '#7fe0ff');
      // shell hairpin
      ctx.beginPath(); ctx.arc(side * 52, -92, 13, Math.PI, 0); ctx.closePath();
      ctx.fillStyle = '#fff3cf'; ctx.fill(); ctx.lineWidth = 2.6; ctx.strokeStyle = '#0d2f45'; ctx.stroke();
      ctx.strokeStyle = 'rgba(13,47,69,0.6)'; ctx.lineWidth = 1.8;
      for (let i = -2; i <= 2; i += 1) { ctx.beginPath(); ctx.moveTo(side * 52, -92); ctx.lineTo(side * 52 + i * 5.4, -92 - Math.sqrt(Math.max(0, 169 - (i * 5.4) ** 2))); ctx.stroke(); }
    }
    droplet(ctx, 0, -108, 12, '#bfeaff');
  } else { // eclipse crescent horns + star crown points
    for (const side of [-1, 1]) {
      ctx.strokeStyle = '#8a5a00'; ctx.lineWidth = 13;
      ctx.beginPath();
      ctx.arc(side * 56, -98, 38, side > 0 ? Math.PI * 0.5 : Math.PI * 1.0, side > 0 ? Math.PI * 1.8 : Math.PI * 2.3, side < 0);
      ctx.stroke();
      ctx.strokeStyle = GOLD; ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.arc(side * 56, -98, 38, side > 0 ? Math.PI * 0.5 : Math.PI * 1.0, side > 0 ? Math.PI * 1.8 : Math.PI * 2.3, side < 0);
      ctx.stroke();
      star4(ctx, side * 88, -126, 13, GOLD);
      star4(ctx, side * 30, -128, 9, '#c792ff');
    }
    star4(ctx, 0, -132, 19, GOLD);
    star4(ctx, 0, -132, 10, '#ffffff');
    // crown band across the brow
    ctx.beginPath(); ctx.arc(0, -52, 46, Math.PI * 1.18, Math.PI * 1.82);
    ctx.strokeStyle = GOLD; ctx.lineWidth = 7; ctx.stroke();
    for (let i = -2; i <= 2; i += 1) {
      const a = Math.PI * 1.5 + i * 0.3;
      ctx.beginPath(); ctx.arc(Math.cos(a) * 46, -52 + Math.sin(a) * 46, i === 0 ? 6 : 4.2, 0, Math.PI * 2);
      ctx.fillStyle = i === 0 ? '#c792ff' : GOLD; ctx.fill();
      ctx.lineWidth = 2; ctx.strokeStyle = '#2a1747'; ctx.stroke();
    }
  }
  // ---- cloak: wide shoulders, jagged hem ----
  const cloak = ctx.createLinearGradient(0, -84, 0, 124);
  cloak.addColorStop(0, def.dark);
  cloak.addColorStop(1, '#05071a');
  ctx.fillStyle = cloak;
  ctx.beginPath();
  ctx.moveTo(0, -96);
  ctx.quadraticCurveTo(66, -84, 88, -28);
  ctx.quadraticCurveTo(104, 40, 108, 118);
  for (let i = 0; i < 6; i += 1) ctx.lineTo(108 - (i + 0.5) * 36, 104 + (i % 2) * 14);
  ctx.lineTo(-108, 118);
  ctx.quadraticCurveTo(-104, 40, -88, -28);
  ctx.quadraticCurveTo(-66, -84, 0, -96);
  ctx.fill();
  ctx.lineWidth = 3.5; ctx.strokeStyle = def.hue; ctx.stroke();
  // cloak texture per gate
  ctx.save();
  ctx.clip();
  if (gate === 0) { // bark grooves + moss
    ctx.strokeStyle = 'rgba(94,224,138,0.35)'; ctx.lineWidth = 3;
    for (let i = -3; i <= 3; i += 1) {
      ctx.beginPath();
      ctx.moveTo(i * 26, -30);
      ctx.bezierCurveTo(i * 26 + 10, 20, i * 26 - 10, 60, i * 28, 120);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(94,224,138,0.5)';
    for (const [mx, my] of [[-62, 30], [58, 66], [-30, 88], [72, 6]]) {
      ctx.beginPath(); ctx.ellipse(mx, my, 13, 7, 0.4, 0, Math.PI * 2); ctx.fill();
    }
  } else if (gate === 1) { // tide waves
    ctx.strokeStyle = 'rgba(57,194,255,0.45)'; ctx.lineWidth = 3.5;
    for (let row = 0; row < 4; row += 1) {
      ctx.beginPath();
      for (let px = -110; px <= 110; px += 10) {
        const py = 6 + row * 30 + Math.sin((px + row * 40) / 22) * 6;
        if (px === -110) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
  } else { // starfield cloak
    let s2 = 424242;
    const rnd = () => { s2 = (s2 * 1103515245 + 12345) % 2147483648; return s2 / 2147483648; };
    for (let i = 0; i < 46; i += 1) {
      ctx.globalAlpha = 0.35 + rnd() * 0.65;
      ctx.fillStyle = rnd() > 0.8 ? GOLD : '#e6dcff';
      ctx.beginPath(); ctx.arc(rnd() * 200 - 100, rnd() * 190 - 70, rnd() * 2 + 0.7, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  ctx.restore();
  // layered shoulder pauldrons, distinct per gate, + chest sash
  for (const side of [-1, 1]) {
    for (let layer = 0; layer < 3; layer += 1) {
      ctx.save();
      ctx.translate(side * (58 + layer * 7), -40 + layer * 15);
      ctx.rotate(side * (0.55 + layer * 0.16));
      ctx.beginPath(); ctx.ellipse(0, 0, 36 - layer * 5, 13, 0, 0, Math.PI * 2);
      ctx.fillStyle = def.hue; ctx.globalAlpha = 0.92 - layer * 0.2; ctx.fill(); ctx.globalAlpha = 1;
      ctx.lineWidth = 2.6; ctx.strokeStyle = 'rgba(5,7,26,0.85)'; ctx.stroke();
      ctx.restore();
    }
    if (gate === 0) { // thorn spikes on the pauldron
      thornSpike(ctx, side * 76, -58, 20, side * 0.55);
      thornSpike(ctx, side * 92, -42, 16, side * 0.95);
      leafShape(ctx, side * 64, -62, 13, side * 0.7, '#5ee08a');
    } else if (gate === 1) { // pearl strings
      ctx.fillStyle = '#ffffff';
      for (let i = 0; i < 4; i += 1) { ctx.beginPath(); ctx.arc(side * (52 + i * 13), -34 + i * 11, 4, 0, Math.PI * 2); ctx.fill(); }
    } else { // star studs
      star4(ctx, side * 72, -52, 10, GOLD);
      star4(ctx, side * 88, -30, 8, '#e6dcff');
    }
  }
  // sash across the chest in the gate colour, gold trim
  ctx.save();
  ctx.beginPath(); ctx.moveTo(-96, 96); ctx.lineTo(58, -6); ctx.lineTo(88, 16); ctx.lineTo(-62, 118); ctx.closePath();
  ctx.clip();
  ctx.fillStyle = def.hue; ctx.globalAlpha = 0.34; ctx.fillRect(-110, -20, 220, 150); ctx.globalAlpha = 1;
  ctx.restore();
  ctx.strokeStyle = 'rgba(232,182,76,0.75)'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(-96, 96); ctx.lineTo(58, -6); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-62, 118); ctx.lineTo(88, 16); ctx.stroke();
  // ---- arms: left holds its face-down hand, right is a claw ----
  ctx.strokeStyle = def.dark; ctx.lineWidth = 21;
  ctx.beginPath(); ctx.moveTo(-72, 6); ctx.quadraticCurveTo(-106, 40, -94, 74); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(72, 6); ctx.quadraticCurveTo(106, 36, 98, 66); ctx.stroke();
  ctx.strokeStyle = def.hue; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(-72, 6); ctx.quadraticCurveTo(-106, 40, -94, 74); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(72, 6); ctx.quadraticCurveTo(106, 36, 98, 66); ctx.stroke();
  // gold cuff rings
  for (const [cuffX, cuffY] of [[-99, 58], [102, 52]]) {
    ctx.beginPath(); ctx.arc(cuffX, cuffY, 13, 0, Math.PI * 2);
    ctx.lineWidth = 5; ctx.strokeStyle = GOLD; ctx.stroke();
  }
  // the Keeper's hand: four big face-down cards fanned in its grip
  for (let i = 0; i < 4; i += 1) {
    ctx.save();
    ctx.translate(-112 + i * 21, 82 + Math.abs(i - 1.5) * 6);
    ctx.rotate((i - 1.5) * 0.26);
    rr(ctx, -23, -34, 46, 68, 7);
    const bg = ctx.createLinearGradient(0, -34, 0, 34);
    bg.addColorStop(0, '#2e3c96'); bg.addColorStop(1, '#10163e');
    ctx.fillStyle = bg; ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = GOLD; ctx.stroke();
    rr(ctx, -17, -28, 34, 56, 5);
    ctx.lineWidth = 1.6; ctx.strokeStyle = 'rgba(232,182,76,0.65)'; ctx.stroke();
    text(ctx, '✦', 0, 1, { size: 23, color: GOLD });
    text(ctx, SUITS[i].glyph, 0, -20, { size: 13, color: SUITS[i].color, font: SERIF });
    ctx.restore();
  }
  // claw fingers, long and pale
  ctx.strokeStyle = '#e9dcc0'; ctx.lineWidth = 6.5; ctx.lineCap = 'round';
  for (let i = -1; i <= 1; i += 1) {
    ctx.beginPath();
    ctx.moveTo(98 + i * 11, 68);
    ctx.quadraticCurveTo(108 + i * 15, 90, 96 + i * 19, 106);
    ctx.stroke();
  }
  ctx.beginPath(); ctx.arc(98, 64, 12, 0, Math.PI * 2);
  ctx.fillStyle = def.dark; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = def.hue; ctx.stroke();
  // ---- hood + mask: a real face, different at every gate ----
  ctx.beginPath(); ctx.arc(0, -48, 54, 0, Math.PI * 2);
  ctx.fillStyle = '#0b0f2c'; ctx.fill();
  ctx.strokeStyle = def.hue; ctx.lineWidth = 3.5; ctx.stroke();
  ctx.beginPath(); ctx.arc(0, -48, 47, 0, Math.PI * 2);
  ctx.lineWidth = 1.6; ctx.strokeStyle = 'rgba(232,182,76,0.6)'; ctx.stroke();
  ctx.beginPath(); ctx.ellipse(0, -43, 36, 45, 0, 0, Math.PI * 2);
  const mask = ctx.createLinearGradient(0, -88, 0, 2);
  mask.addColorStop(0, '#f7ecd2'); mask.addColorStop(0.7, '#ecd9ae'); mask.addColorStop(1, '#d9c49a');
  ctx.fillStyle = mask; ctx.fill();
  ctx.lineWidth = 2.2; ctx.strokeStyle = '#8a6f3e'; ctx.stroke();
  ctx.save();
  ctx.beginPath(); ctx.ellipse(0, -43, 36, 45, 0, 0, Math.PI * 2); ctx.clip();
  if (gate === 0) { // bark grain + moss patches on the mask
    ctx.strokeStyle = 'rgba(122,74,34,0.5)'; ctx.lineWidth = 2.2;
    for (const gx of [-26, -17, 19, 27]) {
      ctx.beginPath(); ctx.moveTo(gx, -86);
      ctx.bezierCurveTo(gx + 5, -60, gx - 5, -34, gx + 3, -2); ctx.stroke();
    }
    ctx.fillStyle = 'rgba(94,224,138,0.55)';
    for (const [mx, my] of [[-27, -70], [28, -30], [-24, -14]]) {
      ctx.beginPath(); ctx.ellipse(mx, my, 9, 5.5, 0.5, 0, Math.PI * 2); ctx.fill();
    }
  } else if (gate === 1) { // tear streaks + scale shimmer
    ctx.strokeStyle = 'rgba(57,194,255,0.75)'; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
    for (const side of [-1, 1]) {
      ctx.beginPath(); ctx.moveTo(side * 15, -44);
      ctx.bezierCurveTo(side * 19, -32, side * 16, -20, side * 19, -8); ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(20,102,160,0.4)'; ctx.lineWidth = 2;
    for (let row = 0; row < 3; row += 1) {
      for (let col = -2; col <= 2; col += 1) {
        ctx.beginPath(); ctx.arc(col * 15 + (row % 2) * 7, -80 + row * 9, 7.5, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
      }
    }
  } else { // half-shadowed eclipse mask with star freckles
    ctx.fillStyle = 'rgba(42,23,71,0.82)';
    ctx.beginPath(); ctx.ellipse(19, -43, 19, 46, 0, 0, Math.PI * 2); ctx.fill();
    star4(ctx, -22, -30, 6, '#c792ff'); star4(ctx, -14, -72, 5, GOLD); star4(ctx, 24, -66, 5.5, '#e6dcff');
  }
  // cheek colour
  ctx.fillStyle = gate === 1 ? 'rgba(57,194,255,0.35)' : gate === 0 ? 'rgba(94,224,138,0.3)' : 'rgba(199,146,255,0.32)';
  for (const side of [-1, 1]) { ctx.beginPath(); ctx.ellipse(side * 23, -32, 8, 5, 0, 0, Math.PI * 2); ctx.fill(); }
  ctx.restore();
  if (gate === 1 && !defeated) { // the Oracle's third eye, lashed and glowing
    ctx.fillStyle = '#39c2ff';
    ctx.shadowColor = '#39c2ff'; ctx.shadowBlur = 14;
    ctx.beginPath(); ctx.ellipse(0, -73, 7, 10.5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.shadowBlur = 0;
    ctx.beginPath(); ctx.ellipse(0, -73, 3, 6, 0, 0, Math.PI * 2); ctx.fillStyle = '#062a44'; ctx.fill();
    ctx.strokeStyle = '#0d2f45'; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
    for (const la of [-0.7, -0.35, 0, 0.35, 0.7]) {
      ctx.beginPath(); ctx.moveTo(Math.sin(la) * 7, -73 - Math.cos(la) * 10);
      ctx.lineTo(Math.sin(la) * 11, -73 - Math.cos(la) * 15); ctx.stroke();
    }
  }
  if (defeated) {
    ctx.strokeStyle = '#3a2c18'; ctx.lineWidth = 4.5; ctx.lineCap = 'round';
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(side * 15 - 8, -63); ctx.lineTo(side * 15 + 8, -47);
      ctx.moveTo(side * 15 + 8, -63); ctx.lineTo(side * 15 - 8, -47);
      ctx.stroke();
    }
    ctx.lineWidth = 2.4; // cracked mask
    ctx.beginPath(); ctx.moveTo(10, -86); ctx.lineTo(-2, -66); ctx.lineTo(11, -44); ctx.lineTo(0, -20); ctx.lineTo(7, -4); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-2, -66); ctx.lineTo(-16, -58); ctx.stroke();
  } else {
    // almond glowing eyes with pupils and highlights
    for (const side of [-1, 1]) {
      ctx.beginPath(); ctx.ellipse(side * 15, -55, 10, 7, side * -0.12, 0, Math.PI * 2);
      ctx.fillStyle = '#14102e'; ctx.fill();
      ctx.shadowColor = def.hue; ctx.shadowBlur = 13;
      ctx.beginPath(); ctx.arc(side * 15, -55, 5.6, 0, Math.PI * 2);
      ctx.fillStyle = def.hue; ctx.fill();
      ctx.shadowBlur = 0;
      ctx.beginPath(); ctx.ellipse(side * 15, -55, 2.1, 4.4, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#0b0f2c'; ctx.fill();
      ctx.beginPath(); ctx.arc(side * 15 - 2, -58, 1.7, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff'; ctx.fill();
      // heavy brow: bark ridge / arched / sharp angled
      ctx.strokeStyle = gate === 0 ? '#5a3a1a' : '#2c2410';
      ctx.lineWidth = gate === 0 ? 6 : 4.2; ctx.lineCap = 'round';
      ctx.beginPath();
      if (gate === 0) { ctx.moveTo(side * 4, -66); ctx.quadraticCurveTo(side * 15, -71, side * 27, -64); }
      else if (gate === 1) { ctx.moveTo(side * 5, -67); ctx.quadraticCurveTo(side * 15, -73, side * 26, -67); }
      else { ctx.moveTo(side * 4, -63); ctx.lineTo(side * 27, -70); }
      ctx.stroke();
      if (gate === 1) { // pearl earring
        ctx.beginPath(); ctx.arc(side * 37, -34, 4.6, 0, Math.PI * 2);
        ctx.fillStyle = '#ffffff'; ctx.fill(); ctx.lineWidth = 1.8; ctx.strokeStyle = '#0d2f45'; ctx.stroke();
      }
    }
  }
  // nose
  ctx.strokeStyle = 'rgba(122,90,50,0.85)'; ctx.lineWidth = 2.6; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(1, -50); ctx.quadraticCurveTo(5, -40, 0, -36); ctx.stroke();
  // mouth: stitched grin (bramble), blue wavy lips (oracle), fang smirk (eclipse)
  if (gate === 0) {
    ctx.strokeStyle = '#3a2c18'; ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.moveTo(-17, -22); ctx.quadraticCurveTo(0, -14, 17, -22); ctx.stroke();
    ctx.lineWidth = 2.6;
    for (let i = -2; i <= 2; i += 1) { ctx.beginPath(); ctx.moveTo(i * 8, -25 + Math.abs(i)); ctx.lineTo(i * 8, -14 - Math.abs(i) * 0.4); ctx.stroke(); }
    // moss beard strands under the chin
    ctx.strokeStyle = '#2e8f4e'; ctx.lineWidth = 4;
    for (let i = -3; i <= 3; i += 1) {
      ctx.beginPath(); ctx.moveTo(i * 8, 0);
      ctx.quadraticCurveTo(i * 9, 14, i * 7 + (i % 2) * 4, 26 - Math.abs(i) * 3); ctx.stroke();
    }
    leafShape(ctx, -20, 16, 10, -0.6, '#5ee08a'); leafShape(ctx, 21, 15, 10, 0.6, '#5ee08a');
  } else if (gate === 1) {
    ctx.strokeStyle = '#1466a0'; ctx.lineWidth = 4;
    ctx.beginPath();
    for (let px = -15; px <= 15; px += 3) {
      const py = -20 + Math.sin(px / 4.6) * 3.6;
      if (px === -15) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.stroke();
    // waterfall beard
    ctx.strokeStyle = 'rgba(57,194,255,0.8)'; ctx.lineWidth = 3.6;
    for (let i = -3; i <= 3; i += 1) {
      ctx.beginPath(); ctx.moveTo(i * 8, 0);
      ctx.bezierCurveTo(i * 10, 12, i * 6, 20, i * 9, 30 - Math.abs(i) * 3); ctx.stroke();
    }
    droplet(ctx, 0, 34, 7, '#9fd8ff');
  } else {
    ctx.strokeStyle = '#2c1a3e'; ctx.lineWidth = 3.6;
    ctx.beginPath(); ctx.moveTo(-16, -21); ctx.quadraticCurveTo(4, -15, 18, -24); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(10, -19); ctx.lineTo(13, -9); ctx.lineTo(16, -20); ctx.closePath();
    ctx.fillStyle = '#ffffff'; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = '#2c1a3e'; ctx.stroke();
    // high star collar points behind the jaw
    for (const side of [-1, 1]) {
      ctx.beginPath(); ctx.moveTo(side * 30, -6); ctx.lineTo(side * 52, -34); ctx.lineTo(side * 46, 8); ctx.closePath();
      ctx.fillStyle = def.dark; ctx.fill(); ctx.lineWidth = 2.6; ctx.strokeStyle = def.hue; ctx.stroke();
      star4(ctx, side * 44, -18, 7, GOLD);
    }
  }
  // chest medallion with the gate's suit
  ctx.beginPath(); ctx.arc(0, 46, 30, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(8,10,28,0.92)'; ctx.fill();
  ctx.lineWidth = 3.6; ctx.strokeStyle = GOLD; ctx.stroke();
  ctx.beginPath(); ctx.arc(0, 46, 24, 0, Math.PI * 2);
  ctx.lineWidth = 1.6; ctx.strokeStyle = def.hue; ctx.stroke();
  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * Math.PI * 2;
    ctx.beginPath(); ctx.arc(Math.cos(a) * 30, 46 + Math.sin(a) * 30, 2.6, 0, Math.PI * 2);
    ctx.fillStyle = GOLD; ctx.fill();
  }
  text(ctx, SUITS[[2, 1, 3][gate]].glyph, 0, 48, { size: 40, color: def.hue, font: SERIF }); // thorn, tide, star
  ctx.restore();
}

// ---------- poster / title screen (the cover) ----------
// Poster-dense, everything inside the frame: title-as-spec, cause->effect
// caption, four rows, three Keepers + the Keeper's hand, a big Eclipse
// Keeper in the middle, and a fan of real cards that ends above the footer.
const POSTER_FAN = ['phoenixRite', 'tideCut', 'thornCrown', 'novaSigil', 'emberStorm', 'deepCurrent', 'crownFall'];
function drawPoster(ctx, state, best) {
  backdrop(ctx, '#1a1440');
  // nova rays behind the centre Keeper
  ctx.save();
  ctx.translate(640, 338);
  ctx.fillStyle = 'rgba(199,146,255,0.10)';
  for (let i = 0; i < 12; i += 1) {
    ctx.save();
    ctx.rotate((i / 12) * Math.PI * 2);
    ctx.beginPath();
    ctx.moveTo(0, 0); ctx.lineTo(190, -26); ctx.lineTo(190, 26);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  ctx.restore();
  // top badges
  chip(ctx, 36, 28, 'DECK-BUILDING DUEL', GOLD);
  const bestLabel = best > 0 ? `BEST ${best.toLocaleString()}` : '3 GATES · 1 DECK';
  chip(ctx, 1244 - chipWidth(ctx, bestLabel), 28, bestLabel, GOLD);
  // title-as-spec
  text(ctx, 'SUITFALL', 640, 84, { size: 88, font: SERIF, weight: 900, color: '#fff3cf' });
  text(ctx, 'PLAY A SUIT  →  WAKE ITS ROW  →  BREAK THE KEEPER', 640, 140, { size: 26, color: GOLD, weight: 900 });
  // cause -> effect caption
  panel(ctx, 170, 158, 940, 38, 'rgba(8,10,28,0.92)', GOLD);
  text(ctx, 'Play a suit → wake its row → chain suits → all 4 awake = SUITFALL nova!', 640, 178, { size: 18.5, weight: 800 });
  // left: the four rows + relics
  panel(ctx, 36, 214, 318, 234);
  text(ctx, 'WAKE THE FOUR ROWS', 195, 240, { size: 19, color: GOLD, weight: 900 });
  SUITS.forEach((suit, i) => {
    const y = 272 + i * 33;
    text(ctx, suit.glyph, 68, y, { size: 28, color: suit.color, font: SERIF });
    text(ctx, suit.name, 94, y, { size: 18, weight: 900, align: 'left' });
    text(ctx, suit.motto, 180, y, { size: 14.5, color: MUTED, weight: 600, align: 'left' });
  });
  ctx.strokeStyle = 'rgba(232,182,76,0.4)'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(56, 386); ctx.lineTo(334, 386); ctx.stroke();
  text(ctx, '✦ RELICS BETWEEN GATES', 195, 402, { size: 15.5, color: GOLD, weight: 900 });
  ['emberHeart', 'starLens', 'gildedRow'].forEach((id, i) => {
    relicMedallion(ctx, 72 + i * 38, 426, RELICS[id], { r: 13, nameSize: 0 });
  });
  text(ctx, 'draft a card, a relic,', 172, 419, { size: 13, color: MUTED, weight: 600, align: 'left' });
  text(ctx, 'or mend +10 HP', 172, 436, { size: 13, color: MUTED, weight: 600, align: 'left' });
  // centre: the final Keeper looms, big
  drawKeeper(ctx, 640, 347, 0.97, KEEPERS[2], 2);
  // right: three gates, telegraphed intent, and the Keeper's hand
  panel(ctx, 926, 214, 318, 234);
  text(ctx, 'BREAK THREE KEEPERS', 1085, 240, { size: 19, color: GOLD, weight: 900 });
  KEEPERS.forEach((keeper, i) => {
    const y = 270 + i * 31;
    text(ctx, `${i + 1}`, 956, y, { size: 18, color: keeper.hue, weight: 900 });
    text(ctx, keeper.name, 978, y, { size: 16, weight: 800, align: 'left' });
    text(ctx, `${keeper.hp} HP`, 1224, y, { size: 15, color: MUTED, weight: 700, align: 'right' });
  });
  text(ctx, '⚠ Intent is always telegraphed —', 1085, 362, { size: 15, color: '#ffb3ab', weight: 700 });
  text(ctx, 'guard before the big hit lands.', 1085, 381, { size: 15, color: '#ffb3ab', weight: 700 });
  drawOpponentFan(ctx, 1002, 396, 5, 32, 42);
  text(ctx, 'Keeper holds a hand', 1224, 410, { size: 13.5, color: MUTED, weight: 700, align: 'right' });
  text(ctx, 'shrinks as it plays', 1224, 428, { size: 13.5, color: MUTED, weight: 700, align: 'right' });
  // fan of real cards along the bottom, wholly inside the frame
  POSTER_FAN.forEach((id, i) => {
    const card = { id, ...CARDS[id] };
    const angle = (i - 3) * 0.065;
    const x = 640 + (i - 3) * 148 - 65;
    const y = 452 + Math.abs(i - 3) * 7;
    drawCard(ctx, x, y, 130, 184, card, { angle, glow: i === 3 });
  });
  panel(ctx, 225, 674, 830, 36, 'rgba(8,10,28,0.95)', GOLD);
  text(ctx, '▶  ENTER / CLICK — BEGIN    ·    1–8 play card    ·    SPACE end turn    ·    M mute', 640, 693, { size: 15.5, color: '#fff3cf', weight: 900 });
}

// ---------- duel table ----------
export function handRects(state) {
  const n = state.hand.length;
  // Up to 6 cards at full size between the draw and discard piles;
  // 7-8 shrink to fit the same span instead of covering the piles.
  const w = n > 6 ? Math.floor((920 - (n - 1) * 10) / n) : 145;
  const h = Math.round(w * 1.42);
  const gap = 10;
  const total = n * w + (n - 1) * gap;
  const x0 = 640 - total / 2;
  return state.hand.map((card, i) => ({ x: x0 + i * (w + gap), y: 692 - h, w, h, card }));
}
export const END_TURN_RECT = { x: 1104, y: 432, w: 140, h: 58 };
export const DRAFT_RECTS = [0, 1, 2].map((i) => ({ x: 176 + i * 340, y: 204, w: 248, h: 352 }));
export const MEND_RECT = { x: 176, y: 572, w: 436, h: 66 };
export const RELIC_RECT = { x: 668, y: 572, w: 436, h: 66 };

function drawGateMap(ctx, state, x, y) {
  KEEPERS.forEach((keeper, i) => {
    const cx = x + i * 86;
    const done = i < state.gate || state.screen === SCREEN_WIN;
    const here = i === state.gate && state.screen !== SCREEN_WIN;
    ctx.beginPath(); ctx.arc(cx, y, 26, 0, Math.PI * 2);
    ctx.fillStyle = done ? '#1d5c35' : here ? keeper.dark : 'rgba(10,14,36,0.9)';
    ctx.fill();
    ctx.lineWidth = here ? 4 : 2;
    ctx.strokeStyle = done ? '#5ee08a' : keeper.hue;
    ctx.stroke();
    text(ctx, done ? '✓' : String(i + 1), cx, y + 1, { size: 24, weight: 900, color: done ? '#5ee08a' : INK });
    if (i < 2) {
      ctx.strokeStyle = 'rgba(232,182,76,0.6)'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(cx + 28, y); ctx.lineTo(cx + 58, y); ctx.stroke();
    }
  });
}

function drawSuitRows(ctx, state) {
  SUITS.forEach((suit, i) => {
    const x = 36 + i * 312;
    const level = state.rows[suit.id];
    const awake = level > 0;
    panel(ctx, x, 312, 296, 62, awake ? 'rgba(20,24,58,0.95)' : 'rgba(12,15,38,0.82)', awake ? suit.color : 'rgba(120,124,170,0.4)');
    text(ctx, suit.glyph, x + 36, 343, { size: 42, color: awake ? suit.color : '#565d8f', font: SERIF });
    text(ctx, `${suit.name} ROW`, x + 68, 331, { size: 18, weight: 900, align: 'left', color: awake ? INK : MUTED });
    text(ctx, awake ? `Lv ${level} · +${Math.max(0, level - 1)} dmg` : 'asleep — play to wake', x + 68, 355, { size: 15, weight: 700, align: 'left', color: awake ? suit.color : MUTED });
    for (let p = 0; p < 5; p += 1) {
      ctx.beginPath(); ctx.arc(x + 216 + p * 17, 330, 6.5, 0, Math.PI * 2);
      ctx.fillStyle = p < level ? suit.color : 'rgba(255,255,255,0.14)';
      ctx.fill();
    }
    if (state.lastSuit === suit.id) {
      rr(ctx, x + 206, 346, 82, 21, 10);
      ctx.fillStyle = '#8a5a00'; ctx.fill();
      ctx.lineWidth = 2; ctx.strokeStyle = GOLD; ctx.stroke();
      text(ctx, '▶ LAST', x + 247, 357, { size: 11.5, color: '#fff7e0', weight: 900 });
    }
  });
}

// The played-card zone on the table, left of the Keeper: the card you just
// played stays face-up there (with its chain badge) until your next turn.
function drawPlayedZone(ctx, state) {
  const zx = 354, zy = 58, zw = 132, zh = 196;
  ctx.save();
  rr(ctx, zx, zy, zw, zh, 16);
  ctx.fillStyle = 'rgba(10,32,38,0.72)'; ctx.fill();
  ctx.setLineDash([7, 6]);
  ctx.lineWidth = 2.4; ctx.strokeStyle = 'rgba(232,182,76,0.75)'; ctx.stroke();
  ctx.setLineDash([]);
  text(ctx, '▶ PLAYED', zx + zw / 2, zy + 17, { size: 14.5, color: GOLD, weight: 900 });
  if (state.lastPlayed) {
    const card = state.lastPlayed;
    drawCard(ctx, zx + 21, zy + 32, 90, 128, card, { angle: -0.05, glow: true });
    if (state.chain >= 2) {
      const bonus = state.chain + (state.relics.includes('emberHeart') ? 1 : 0);
      rr(ctx, zx + 16, zy + zh - 26, zw - 32, 20, 10);
      ctx.fillStyle = '#8a5a00'; ctx.fill();
      ctx.lineWidth = 2; ctx.strokeStyle = GOLD; ctx.stroke();
      text(ctx, `CHAIN ×${state.chain} (+${bonus})`, zx + zw / 2, zy + zh - 15, { size: 12.5, color: '#fff7e0', weight: 900 });
    }
  } else {
    // empty slot: ghost card outline waiting for the first play
    rr(ctx, zx + 26, zy + 40, 80, 112, 10);
    ctx.setLineDash([6, 6]);
    ctx.lineWidth = 2.2; ctx.strokeStyle = 'rgba(185,179,214,0.55)'; ctx.stroke();
    ctx.setLineDash([]);
    text(ctx, '✦', zx + zw / 2, zy + 88, { size: 30, color: 'rgba(185,179,214,0.6)' });
    text(ctx, 'your card', zx + zw / 2, zy + 118, { size: 12.5, color: MUTED, weight: 700 });
    text(ctx, 'lands here', zx + zw / 2, zy + 136, { size: 12.5, color: MUTED, weight: 700 });
  }
  ctx.restore();
}
// The Suitfall nova moment, right of the Keeper: a ray burst while novaTtl
// runs, then a permanent medallion recording the nova that fired this gate.
function drawNovaBurst(ctx, state) {
  if (!state.novaFired) return;
  const cx = 856, cy = 140;
  const burst = Math.min(1, Math.max(0, state.novaTtl) / 1.2);
  ctx.save();
  if (burst > 0) {
    ctx.translate(cx, cy);
    ctx.globalAlpha = 0.25 + burst * 0.75;
    for (let i = 0; i < 16; i += 1) {
      const a = (i / 16) * Math.PI * 2 + 0.2;
      const len = (i % 2 ? 58 : 80) * (0.55 + burst * 0.45);
      ctx.save(); ctx.rotate(a);
      ctx.beginPath(); ctx.moveTo(18, -7); ctx.lineTo(len, 0); ctx.lineTo(18, 7); ctx.closePath();
      ctx.fillStyle = i % 2 ? 'rgba(199,146,255,0.75)' : 'rgba(255,209,102,0.9)';
      ctx.fill(); ctx.restore();
    }
    ctx.globalAlpha = 1;
    ctx.translate(-cx, -cy);
  }
  const novaDamage = 12 + (state.relics.includes('starLens') ? 6 : 0);
  ctx.beginPath(); ctx.arc(cx, cy, 41, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(20,12,44,0.94)'; ctx.fill();
  ctx.lineWidth = 3.4; ctx.strokeStyle = GOLD; ctx.stroke();
  ctx.beginPath(); ctx.arc(cx, cy, 34, 0, Math.PI * 2);
  ctx.lineWidth = 1.6; ctx.strokeStyle = 'rgba(199,146,255,0.85)'; ctx.stroke();
  star4(ctx, cx, cy - 17, 15, '#ffd166');
  star4(ctx, cx, cy - 17, 8, '#ffffff');
  text(ctx, 'SUITFALL', cx, cy + 5, { size: 12, color: '#fff3cf', weight: 900 });
  text(ctx, `NOVA −${novaDamage}`, cx, cy + 20, { size: 12, color: GOLD, weight: 900 });
  // the four suits that fired it, orbiting the medallion
  SUITS.forEach((suit, i) => {
    const a = (i / 4) * Math.PI * 2 + 0.78;
    text(ctx, suit.glyph, cx + Math.cos(a) * 63, cy + Math.sin(a) * 63, { size: 20, color: suit.color, font: SERIF });
  });
  ctx.restore();
}

function drawBattle(ctx, run, hover, selected) {
  const state = run.state;
  const keeper = state.keeper;
  backdrop(ctx, keeper.def.dark);
  // the duel table: a big felt arena with a gold rim under the whole tableau
  ctx.save();
  const felt = ctx.createRadialGradient(640, 430, 90, 640, 430, 640);
  felt.addColorStop(0, 'rgba(16,62,70,0.85)');
  felt.addColorStop(0.72, 'rgba(12,40,58,0.75)');
  felt.addColorStop(1, 'rgba(8,14,36,0)');
  ctx.fillStyle = felt;
  ctx.beginPath(); ctx.ellipse(640, 452, 618, 268, 0, 0, Math.PI * 2); ctx.fill();
  ctx.lineWidth = 3.4; ctx.strokeStyle = 'rgba(232,182,76,0.5)';
  ctx.beginPath(); ctx.ellipse(640, 452, 618, 268, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.lineWidth = 1.6; ctx.strokeStyle = 'rgba(232,182,76,0.3)';
  ctx.beginPath(); ctx.ellipse(640, 452, 596, 250, 0, 0, Math.PI * 2); ctx.stroke();
  // centre emblem watermark on the felt
  ctx.globalAlpha = 0.16;
  star4(ctx, 640, 452, 74, GOLD);
  SUITS.forEach((suit, i) => {
    const a = (i / 4) * Math.PI * 2 + 0.78;
    text(ctx, suit.glyph, 640 + Math.cos(a) * 104, 452 + Math.sin(a) * 66, { size: 34, color: suit.color, font: SERIF });
  });
  ctx.globalAlpha = 1;
  ctx.restore();
  ctx.save();
  if (state.shake > 0) ctx.translate(Math.sin(performance.now() / 18) * state.shake * 0.5, 0);
  // header
  text(ctx, 'SUITFALL', 36, 30, { size: 25, font: SERIF, weight: 900, color: '#fff3cf', align: 'left' });
  text(ctx, `SCORE ${state.score.toLocaleString()}`, 1244, 30, { size: 20, weight: 900, align: 'right' });
  // left panel: gates, run stats, relics owned
  panel(ctx, 36, 48, 300, 222);
  text(ctx, `GATE ${state.gate + 1} / 3 · TURN ${state.turn}`, 186, 72, { size: 18, color: GOLD, weight: 900 });
  drawGateMap(ctx, state, 100, 112);
  text(ctx, `Deck ${state.deck.length} cards · played ${state.stats.cardsPlayed}`, 186, 152, { size: 15.5, weight: 700 });
  text(ctx, `Best chain ×${state.stats.bestChain} · Novas ${state.stats.novas}`, 186, 176, { size: 15.5, weight: 700, color: MUTED });
  ctx.strokeStyle = 'rgba(232,182,76,0.4)'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(56, 194); ctx.lineTo(316, 194); ctx.stroke();
  text(ctx, 'RELICS', 186, 208, { size: 14, color: GOLD, weight: 900 });
  if (state.relics.length === 0) {
    text(ctx, 'none yet — draft one between gates', 186, 240, { size: 14, color: MUTED, weight: 600 });
  } else {
    const shown = state.relics.slice(0, 3);
    shown.forEach((id, i) => {
      relicMedallion(ctx, 186 + (i - (shown.length - 1) / 2) * 92, 232, RELICS[id], { r: 16, nameSize: 10.5 });
    });
  }
  // centre: the Keeper, large, in its arena arch
  drawKeeper(ctx, 640, 160, 0.94, keeper.def, state.gate);
  panel(ctx, 468, 236, 344, 34, 'rgba(8,10,28,0.92)', keeper.def.hue);
  text(ctx, keeper.def.name, 640, 254, { size: 22, font: SERIF, weight: 900, color: '#fff3cf' });
  bar(ctx, 440, 276, 400, 24, keeper.hp / keeper.maxHp, '#e23b3b', `♥ ${keeper.hp} / ${keeper.maxHp}`);
  drawPlayedZone(ctx, state);
  drawNovaBurst(ctx, state);
  // status chips flanking the HP bar
  if (keeper.weaken > 0) {
    const label = `▼ Weakened −${keeper.weaken}`;
    chip(ctx, 428 - chipWidth(ctx, label), 274, label, '#c792ff');
  }
  let chipX = 852;
  if (keeper.shield > 0) chipX += chip(ctx, chipX, 274, `⛨ Shield ${keeper.shield}`, '#9fd8ff') + 8;
  if (keeper.poison > 0) chip(ctx, chipX, 274, `☠ Poison ${keeper.poison}`, '#5ee08a');
  // right panel: telegraphed intent + the Keeper's face-down hand
  const intent = run.currentIntent();
  const next = run.nextIntent();
  panel(ctx, 944, 48, 300, 222, 'rgba(48,16,20,0.92)', '#ff5a4e');
  text(ctx, '⚠ KEEPER INTENT', 1094, 72, { size: 17, color: '#ffb3ab', weight: 900 });
  const intentLine = intent.kind === 'attack' || intent.kind === 'drain'
    ? `${intent.label} — ${Math.max(0, intent.amount - keeper.weaken)} damage`
    : intent.kind === 'shield' ? `${intent.label} — +${intent.amount} Shield` : `${intent.label} — next hit is huge!`;
  const intentLines = wrapText(ctx, intentLine, 1094, 100, 276, 25, { size: 20, weight: 900, color: '#ffffff' });
  const carryWeaken = (intent.kind === 'attack' || intent.kind === 'drain') ? 0 : keeper.weaken;
  const nextAmount = (next.kind === 'attack' || next.kind === 'drain')
    ? Math.max(0, next.amount - carryWeaken) : next.amount;
  text(ctx, `then: ${next.label}${next.amount ? ` ${nextAmount}` : ''}`, 1094, 100 + intentLines * 25 + 2, { size: 15.5, color: MUTED, weight: 700 });
  ctx.strokeStyle = 'rgba(255,90,78,0.45)'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(964, 176); ctx.lineTo(1224, 176); ctx.stroke();
  text(ctx, `KEEPER HAND ×${keeper.hand}`, 1094, 188, { size: 15.5, color: GOLD, weight: 900 });
  drawOpponentFan(ctx, 1094, 197, keeper.hand, 54, 62);
  // suit rows
  drawSuitRows(ctx, state);
  // player strip: HP / block / energy / chain meter / nova pips
  panel(ctx, 36, 382, 1208, 42);
  text(ctx, `♥ YOU ${state.playerHp}/${state.playerMaxHp}`, 56, 404, { size: 18, weight: 900, align: 'left', color: state.playerHp <= 10 ? '#ff5a4e' : '#5ee08a' });
  bar(ctx, 196, 393, 150, 22, state.playerHp / state.playerMaxHp, '#3fae62');
  chip(ctx, 358, 390, `⛨ Block ${state.block}`, '#9fd8ff');
  text(ctx, 'ENERGY', 548, 404, { size: 14, color: MUTED, weight: 900 });
  const pipStep = state.energy > 3 ? 28 : 32;
  for (let i = 0; i < Math.max(3, state.energy); i += 1) {
    ctx.beginPath(); ctx.arc(600 + i * pipStep, 403, 13, 0, Math.PI * 2);
    ctx.fillStyle = i < state.energy ? '#2f6bff' : 'rgba(255,255,255,0.12)';
    ctx.fill();
    ctx.lineWidth = 2.5; ctx.strokeStyle = GOLD; ctx.stroke();
    if (i < state.energy) text(ctx, '◆', 600 + i * pipStep, 404, { size: 13, color: '#ffffff' });
  }
  text(ctx, state.chain >= 2 ? `CHAIN ×${state.chain} (+${state.chain + (state.relics.includes('emberHeart') ? 1 : 0)} dmg)` : `CHAIN ×${state.chain}`, 806, 404, { size: 17, weight: 900, color: state.chain >= 2 ? GOLD : MUTED });
  for (let p = 0; p < 5; p += 1) {
    ctx.beginPath(); ctx.arc(908 + p * 20, 403, 7, 0, Math.PI * 2);
    ctx.fillStyle = p < state.chain ? GOLD : 'rgba(255,255,255,0.14)';
    ctx.fill();
  }
  text(ctx, state.novaFired ? 'NOVA ✦' : 'NOVA', 1032, 404, { size: 14, color: state.novaFired ? GOLD : MUTED, weight: 900 });
  SUITS.forEach((suit, i) => {
    const lit = state.suitsAwakened.has(suit.id);
    text(ctx, suit.glyph, 1084 + i * 34, 404, { size: 24, color: lit ? suit.color : '#454b78', font: SERIF });
  });
  // log + message, clear of the end-turn button
  text(ctx, state.log[state.log.length - 1] ?? '', 560, 442, { size: 15, weight: 600, color: '#cfc9ee' });
  text(ctx, state.message, 560, 464, { size: 16.5, weight: 700, color: '#dfe6ff' });
  // draw / discard piles + end turn
  drawCardBack(ctx, 36, 544, 104, 148, `DRAW ${state.drawPile.length}`);
  drawCardBack(ctx, 1140, 544, 104, 148, `DISCARD ${state.discardPile.length}`);
  const et = END_TURN_RECT;
  rr(ctx, et.x, et.y, et.w, et.h, 16);
  ctx.fillStyle = '#8a5a00'; ctx.fill();
  ctx.lineWidth = 3; ctx.strokeStyle = GOLD; ctx.stroke();
  text(ctx, 'END TURN', et.x + et.w / 2, et.y + 22, { size: 20, weight: 900, color: '#fff7e0' });
  text(ctx, 'SPACE', et.x + et.w / 2, et.y + 44, { size: 12.5, weight: 800, color: '#ffe1a0' });
  // player's hand
  handRects(state).forEach((rect, i) => {
    const lift = i === hover || i === selected ? -14 : 0;
    drawCard(ctx, rect.x, rect.y + lift, rect.w, rect.h, rect.card, {
      glow: i === hover || i === selected,
      dim: rect.card.cost > state.energy,
      keyLabel: String(i + 1),
    });
  });
  ctx.restore();
  drawOverlays(ctx, state);
}

function drawOverlays(ctx, state) {
  for (const f of state.floaters) {
    ctx.globalAlpha = Math.min(1, f.ttl);
    ctx.font = `900 30px ${SERIF}`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = 6; ctx.strokeStyle = 'rgba(5,7,26,0.9)';
    ctx.strokeText(f.text, f.x, f.y);
    text(ctx, f.text, f.x, f.y, { size: 30, weight: 900, color: f.color, font: SERIF });
  }
  ctx.globalAlpha = 1;
  if (state.screen === SCREEN_BATTLE && state.bannerTtl > 0 && state.banner) { // draft/end headings say it already
    ctx.globalAlpha = Math.min(1, state.bannerTtl);
    panel(ctx, 250, 300, 780, 74, 'rgba(8,10,28,0.92)', GOLD);
    let bannerSize = 38;
    ctx.font = `900 ${bannerSize}px ${SERIF}`;
    while (ctx.measureText(state.banner).width > 740 && bannerSize > 20) { bannerSize -= 2; ctx.font = `900 ${bannerSize}px ${SERIF}`; }
    text(ctx, state.banner, 640, 338, { size: bannerSize, font: SERIF, weight: 900, color: '#fff3cf' });
    ctx.globalAlpha = 1;
  }
}

// ---------- draft between gates: card, mend, or relic ----------
function drawDraft(ctx, state, hover) {
  backdrop(ctx, '#12283a');
  // celebration rays + felt table under the draft, poster-dense to the edges
  ctx.save();
  ctx.translate(640, 330);
  ctx.fillStyle = 'rgba(232,182,76,0.07)';
  for (let i = 0; i < 16; i += 1) {
    ctx.save(); ctx.rotate((i / 16) * Math.PI * 2);
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(660, -34); ctx.lineTo(660, 34); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  ctx.restore();
  const draftFelt = ctx.createRadialGradient(640, 470, 80, 640, 470, 620);
  draftFelt.addColorStop(0, 'rgba(16,62,70,0.7)');
  draftFelt.addColorStop(1, 'rgba(8,14,36,0)');
  ctx.fillStyle = draftFelt;
  ctx.beginPath(); ctx.ellipse(640, 486, 610, 252, 0, 0, Math.PI * 2); ctx.fill();
  ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(232,182,76,0.4)';
  ctx.beginPath(); ctx.ellipse(640, 486, 610, 252, 0, 0, Math.PI * 2); ctx.stroke();
  text(ctx, `GATE ${state.gate + 1} BROKEN!`, 640, 56, { size: 50, font: SERIF, weight: 900, color: '#fff3cf' });
  text(ctx, 'Draft one reward — a card for your deck, a mend, or a relic that bends the rules.', 640, 100, { size: 19.5, color: GOLD, weight: 800 });
  drawGateMap(ctx, { ...state, gate: state.gate + 1 }, 554, 140);
  const relicNames = state.relics.length
    ? ` · Relics: ${state.relics.map((id) => RELICS[id].name).join(', ')}`
    : ' · No relics yet';
  text(ctx, `♥ ${state.playerHp}/${state.playerMaxHp} HP · Deck ${state.deck.length} cards · Score ${state.score.toLocaleString()}${relicNames}`, 640, 180, { size: 17.5, weight: 800 });
  state.draftChoices.forEach((card, i) => {
    const r = DRAFT_RECTS[i];
    drawCard(ctx, r.x, r.y + (hover === i ? -12 : 0), r.w, r.h, card, { glow: hover === i, keyLabel: String(i + 1) });
  });
  // left column: deck composition by suit + the next Keeper waiting
  panel(ctx, 28, 204, 132, 434);
  text(ctx, 'YOUR DECK', 94, 228, { size: 15, color: GOLD, weight: 900 });
  text(ctx, `${state.deck.length} cards`, 94, 248, { size: 12.5, color: MUTED, weight: 700 });
  SUITS.forEach((suit, i) => {
    const count = state.deck.filter((id) => CARDS[id]?.suit === suit.id).length;
    const y = 282 + i * 38;
    text(ctx, suit.glyph, 50, y, { size: 24, color: suit.color, font: SERIF });
    text(ctx, suit.name, 66, y - 6, { size: 11.5, weight: 900, align: 'left' });
    text(ctx, `×${count}`, 144, y - 6, { size: 13, color: suit.color, weight: 900, align: 'right' });
    bar(ctx, 66, y + 5, 78, 7, Math.min(1, count / 8), suit.color);
  });
  ctx.strokeStyle = 'rgba(232,182,76,0.4)'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(44, 428); ctx.lineTo(144, 428); ctx.stroke();
  const nextKeeper = KEEPERS[state.gate + 1];
  if (nextKeeper) {
    text(ctx, 'NEXT GATE', 94, 448, { size: 14, color: GOLD, weight: 900 });
    drawKeeper(ctx, 94, 520, 0.4, nextKeeper, state.gate + 1);
    const [first, ...rest] = nextKeeper.name.split(' ');
    text(ctx, first, 94, 582, { size: 13.5, weight: 900, color: '#fff3cf' });
    text(ctx, `${rest.join(' ')} · ${nextKeeper.hp} HP`, 94, 601, { size: 12, color: MUTED, weight: 800 });
    text(ctx, 'intent telegraphed', 94, 620, { size: 10.5, color: MUTED, weight: 600 });
  }
  // right column: the full relic collection + run progress
  panel(ctx, 1120, 204, 132, 434);
  text(ctx, 'RELIC', 1186, 224, { size: 15, color: GOLD, weight: 900 });
  text(ctx, 'COLLECTION', 1186, 243, { size: 12.5, color: GOLD, weight: 900 });
  Object.entries(RELICS).forEach(([id, relic], i) => {
    const y = 282 + i * 46;
    const owned = state.relics.includes(id);
    const offer = state.draftRelic === id;
    if (offer) {
      rr(ctx, 1128, y - 21, 116, 42, 10);
      ctx.fillStyle = 'rgba(138,90,0,0.35)'; ctx.fill();
      ctx.lineWidth = 2; ctx.strokeStyle = GOLD; ctx.stroke();
    }
    ctx.globalAlpha = owned || offer ? 1 : 0.38;
    relicMedallion(ctx, 1150, y, relic, { r: 14, nameSize: 0 });
    text(ctx, relic.name, 1170, y - 7, { size: 11, weight: 800, align: 'left', color: owned || offer ? INK : MUTED });
    text(ctx, owned ? 'owned ✓' : offer ? '★ on offer' : 'not yet', 1170, y + 9,
      { size: 10, weight: 800, align: 'left', color: owned ? '#5ee08a' : offer ? GOLD : MUTED });
    ctx.globalAlpha = 1;
  });
  ctx.strokeStyle = 'rgba(232,182,76,0.4)'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(1136, 548); ctx.lineTo(1236, 548); ctx.stroke();
  text(ctx, 'RUN SO FAR', 1186, 568, { size: 13.5, color: GOLD, weight: 900 });
  text(ctx, `Gates broken ${state.stats.gatesBroken}/3`, 1186, 590, { size: 12, weight: 700 });
  text(ctx, `Novas ${state.stats.novas} · Chain ×${state.stats.bestChain}`, 1186, 610, { size: 12, weight: 700, color: MUTED });
  const m = MEND_RECT;
  rr(ctx, m.x, m.y, m.w, m.h, 14);
  ctx.fillStyle = hover === 3 ? '#1d5c35' : 'rgba(16,40,28,0.92)'; ctx.fill();
  ctx.lineWidth = 3; ctx.strokeStyle = '#5ee08a'; ctx.stroke();
  text(ctx, '4 · MEND +10 HP', m.x + m.w / 2, m.y + 24, { size: 21, weight: 900, color: '#d8ffe4' });
  text(ctx, 'skip the draft and recover', m.x + m.w / 2, m.y + 48, { size: 14.5, weight: 600, color: '#a8dcb8' });
  const r = RELIC_RECT;
  const relic = state.draftRelic ? RELICS[state.draftRelic] : null;
  rr(ctx, r.x, r.y, r.w, r.h, 14);
  ctx.fillStyle = hover === 4 ? 'rgba(74,52,8,0.95)' : 'rgba(40,30,10,0.92)'; ctx.fill();
  ctx.lineWidth = 3; ctx.strokeStyle = relic ? relic.color : GOLD; ctx.stroke();
  if (relic) {
    relicMedallion(ctx, r.x + 42, r.y + r.h / 2, relic, { r: 21, nameSize: 0 });
    text(ctx, `5 · RELIC — ${relic.name.toUpperCase()}`, r.x + 78, r.y + 24, { size: 20, weight: 900, color: '#fff3cf', align: 'left' });
    text(ctx, relic.text, r.x + 78, r.y + 48, { size: 15.5, weight: 700, color: relic.color, align: 'left' });
  } else {
    text(ctx, '5 · RELIC — none left', r.x + r.w / 2, r.y + r.h / 2, { size: 19, weight: 900, color: MUTED });
  }
  text(ctx, 'Choose ONE:  card 1–3  ·  mend 4  ·  relic 5     (click works too)', 640, 668, { size: 16, weight: 800, color: MUTED });
  drawOverlays(ctx, state);
}

// ---------- win / loss ----------
function endStats(state, best) {
  return [
    ['SCORE', state.score.toLocaleString()],
    ['BEST', Math.max(best, state.score).toLocaleString()],
    ['GATES BROKEN', `${state.stats.gatesBroken} / 3`],
    ['DAMAGE DEALT', String(state.stats.damageDealt)],
    ['BEST CHAIN', `×${state.stats.bestChain}`],
    ['SUITFALL NOVAS', String(state.stats.novas)],
  ];
}
function relicLine(state) {
  return state.relics.length
    ? `Relics carried: ${state.relics.map((id) => `${RELICS[id].icon} ${RELICS[id].name}`).join('   ')}`
    : 'No relics carried this run';
}
function drawEndPanel(ctx, state, best, win) {
  backdrop(ctx, win ? '#14351f' : '#351418');
  drawKeeper(ctx, 640, 226, 1.05, win ? KEEPERS[2] : KEEPERS[state.gate], win ? 2 : state.gate, { defeated: win });
  text(ctx, win ? '✦ VICTORY ✦' : 'DEFEAT', 640, 404, { size: 72, font: SERIF, weight: 900, color: win ? '#ffe9a8' : '#ffb3ab' });
  text(ctx, win
    ? 'All three Keepers broken. The four suits fall silent — you win Suitfall!'
    : `The ${KEEPERS[state.gate].name} keeps Gate ${state.gate + 1}. Your rows fade to sleep.`,
  640, 452, { size: 20.5, weight: 700 });
  text(ctx, relicLine(state), 640, 482, { size: 16.5, weight: 800, color: GOLD });
  endStats(state, best).forEach(([label, value], i) => {
    const x = 250 + (i % 3) * 270;
    const y = 524 + Math.floor(i / 3) * 62;
    panel(ctx, x - 118, y - 26, 236, 54);
    text(ctx, label, x, y - 9, { size: 13.5, color: MUTED, weight: 900 });
    text(ctx, value, x, y + 13, { size: 24, weight: 900, color: GOLD });
  });
  panel(ctx, 440, 650, 400, 42, 'rgba(8,10,28,0.92)', GOLD);
  text(ctx, 'ENTER / CLICK — PLAY AGAIN', 640, 672, { size: 19, weight: 900, color: '#fff3cf' });
}

// Shot 4 shows both endings side by side, each a real end screen at half width.
function drawEndHalf(ctx, state, best, win, offsetX) {
  ctx.save();
  ctx.beginPath(); ctx.rect(offsetX, 0, W / 2, H); ctx.clip();
  ctx.translate(offsetX, 0);
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, win ? '#0d2b18' : '#2b0f14');
  grad.addColorStop(1, '#07091a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W / 2, H);
  let s = win ? 987654 : 456789;
  const rand = () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; };
  for (let i = 0; i < 70; i += 1) {
    ctx.globalAlpha = 0.3 + rand() * 0.6;
    ctx.fillStyle = '#dfe6ff';
    ctx.beginPath(); ctx.arc(rand() * W / 2, rand() * H, rand() * 1.6 + 0.5, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.save();
  ctx.translate(320, 210);
  ctx.fillStyle = win ? 'rgba(232,182,76,0.10)' : 'rgba(199,146,255,0.07)';
  for (let i = 0; i < 12; i += 1) {
    ctx.save(); ctx.rotate((i / 12) * Math.PI * 2);
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(300, -30); ctx.lineTo(300, 30); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  ctx.restore();
  // falling suit confetti on victory, cold rain on defeat (deterministic)
  let cs = win ? 13579 : 24680;
  const crand = () => { cs = (cs * 1103515245 + 12345) % 2147483648; return cs / 2147483648; };
  for (let i = 0; i < 26; i += 1) {
    const px = 24 + crand() * 592, py = 70 + crand() * 300;
    if (win) {
      const suit = SUITS[i % 4];
      ctx.globalAlpha = 0.5 + crand() * 0.5;
      text(ctx, suit.glyph, px, py, { size: 15 + crand() * 12, color: suit.color, font: SERIF });
    } else {
      ctx.globalAlpha = 0.35 + crand() * 0.4;
      ctx.strokeStyle = '#9fd8ff'; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px - 5, py + 17); ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
  drawKeeper(ctx, 320, 204, 0.94, win ? KEEPERS[2] : KEEPERS[state.gate], win ? 2 : state.gate, { defeated: win });
  text(ctx, win ? '✦ VICTORY ✦' : 'DEFEAT', 320, 380, { size: 62, font: SERIF, weight: 900, color: win ? '#ffe9a8' : '#ffb3ab' });
  wrapText(ctx, win
    ? 'All three Keepers broken. The four suits fall silent — you win Suitfall!'
    : `The ${KEEPERS[state.gate].name} keeps Gate ${state.gate + 1}. Your rows fade to sleep.`,
  320, 428, 560, 26, { size: 18.5, weight: 700 });
  text(ctx, relicLine(state), 320, 486, { size: 15.5, weight: 800, color: GOLD });
  endStats(state, best).forEach(([label, value], i) => {
    const x = 118 + (i % 3) * 202;
    const y = 528 + Math.floor(i / 3) * 64;
    panel(ctx, x - 92, y - 27, 184, 54);
    text(ctx, label, x, y - 10, { size: 12.5, color: MUTED, weight: 900 });
    text(ctx, value, x, y + 14, { size: 25, weight: 900, color: GOLD });
  });
  panel(ctx, 140, 646, 360, 42, 'rgba(8,10,28,0.92)', GOLD);
  text(ctx, 'ENTER / CLICK — PLAY AGAIN', 320, 668, { size: 18, weight: 900, color: '#fff3cf' });
  ctx.restore();
}
function drawEndDiptych(ctx, winState, lossState, best) {
  drawEndHalf(ctx, winState, best, true, 0);
  drawEndHalf(ctx, lossState, best, false, W / 2);
  ctx.fillStyle = GOLD;
  ctx.fillRect(W / 2 - 2, 0, 4, H);
  ctx.strokeStyle = 'rgba(232,182,76,0.35)';
  ctx.lineWidth = 3;
  rr(ctx, 14, 14, W - 28, H - 28, 22); ctx.stroke();
  panel(ctx, 390, 24, 500, 38, 'rgba(8,10,28,0.95)', GOLD);
  text(ctx, 'WIN SCREEN  ·  LOSS SCREEN', 640, 44, { size: 20, weight: 900, color: '#fff3cf' });
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  function resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(window.innerWidth * dpr);
    canvas.height = Math.round(window.innerHeight * dpr);
  }
  window.addEventListener('resize', resize);
  resize();
  // Letterbox the 1280x720 stage into whatever window we are given.
  function stage() {
    const scale = Math.min(canvas.width / W, canvas.height / H);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#05071a';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(scale, 0, 0, scale, (canvas.width - W * scale) / 2, (canvas.height - H * scale) / 2);
    return scale;
  }
  return {
    draw(run, { best = 0, hover = -1, selected = -1 } = {}) {
      stage();
      const state = run.state;
      if (state.screen === SCREEN_TITLE) drawPoster(ctx, state, best);
      else if (state.screen === SCREEN_BATTLE) drawBattle(ctx, run, hover, selected);
      else if (state.screen === SCREEN_DRAFT) drawDraft(ctx, state, hover);
      else if (state.screen === SCREEN_WIN) drawEndPanel(ctx, state, best, true);
      else if (state.screen === SCREEN_LOSS) drawEndPanel(ctx, state, best, false);
    },
    drawDiptych(winRun, lossRun, best = 0) {
      stage();
      drawEndDiptych(ctx, winRun.state, lossRun.state, best);
    },
    // Pointer position in stage coordinates (for input hit-testing).
    toStage(clientX, clientY) {
      const rect = canvas.getBoundingClientRect();
      const scale = Math.min(rect.width / W, rect.height / H);
      return {
        x: (clientX - rect.left - (rect.width - W * scale) / 2) / scale,
        y: (clientY - rect.top - (rect.height - H * scale) / 2) / scale,
      };
    },
  };
}
