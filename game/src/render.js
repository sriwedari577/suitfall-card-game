// SUITFALL renderer: every screen is painted on one 1280x720 canvas with
// vector art only (no images, no network). Poster first: the title screen is a
// dense cover — title-as-spec, the cause->effect caption, a fan of real cards,
// the four suit rows and the three Keepers — then the duel table, the draft,
// and the win/loss screens. Hit-rect helpers are exported for input.js.

import { CARDS, KEEPERS, SUITS, suitById } from './config.js';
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
  // felt table ellipse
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
function chip(ctx, x, y, label, color) {
  ctx.font = `800 15px ${SANS}`;
  const w = ctx.measureText(label).width + 26;
  rr(ctx, x, y, w, 28, 14);
  ctx.fillStyle = 'rgba(8,10,28,0.85)'; ctx.fill();
  ctx.lineWidth = 2; ctx.strokeStyle = color; ctx.stroke();
  text(ctx, label, x + w / 2, y + 15, { size: 15, color, weight: 800 });
  return w;
}

// ---------- cards ----------
const KIND_ICON = (card) => (card.damage ? '⚔' : card.block ? '⛨' : card.poison ? '☠' : card.heal ? '✚' : '✦');

export function drawCard(ctx, x, y, w, h, card, { glow = false, dim = false, angle = 0, keyLabel = '' } = {}) {
  const suit = suitById(card.suit);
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
  ctx.lineWidth = glow ? 5 : 3;
  ctx.strokeStyle = suit.dark; ctx.stroke();
  rr(ctx, 6, 6, w - 12, h - 12, 10);
  ctx.lineWidth = 1.5; ctx.strokeStyle = suit.color; ctx.stroke();
  // header band
  rr(ctx, 6, 6, w - 12, h * 0.17, 10);
  ctx.fillStyle = suit.dark; ctx.fill();
  let nameSize = Math.min(19, w * 0.115);
  ctx.font = `800 ${nameSize}px ${SANS}`;
  // Name sits between the cost orb (left) and the key badge (right).
  while (ctx.measureText(card.name.toUpperCase()).width > w - 86 && nameSize > 8.5) {
    nameSize -= 0.5;
    ctx.font = `800 ${nameSize}px ${SANS}`;
  }
  text(ctx, card.name.toUpperCase(), w / 2 + 4, 6 + h * 0.088, { size: nameSize, color: '#fff7e0', weight: 800 });
  // art window: big suit glyph over rays
  const ay = h * 0.21, ah = h * 0.40;
  rr(ctx, 12, ay, w - 24, ah, 10);
  const art = ctx.createRadialGradient(w / 2, ay + ah / 2, 8, w / 2, ay + ah / 2, w * 0.62);
  art.addColorStop(0, suit.color);
  art.addColorStop(1, suit.dark);
  ctx.fillStyle = art; ctx.fill();
  ctx.save();
  rr(ctx, 12, ay, w - 24, ah, 10); ctx.clip();
  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  ctx.lineWidth = 3;
  for (let i = 0; i < 12; i += 1) {
    const a = (i / 12) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(w / 2, ay + ah / 2);
    ctx.lineTo(w / 2 + Math.cos(a) * w, ay + ah / 2 + Math.sin(a) * w);
    ctx.stroke();
  }
  ctx.restore();
  text(ctx, suit.glyph, w / 2, ay + ah / 2 + 2, { size: h * 0.30, color: 'rgba(255,255,255,0.95)', font: SERIF, weight: 700 });
  text(ctx, KIND_ICON(card), w - 26, ay + ah - 16, { size: 22, color: '#fff7e0' });
  // rules text
  wrapText(ctx, card.text, w / 2, h * 0.65, w - 26, h * 0.072, { size: Math.min(16, w * 0.098), color: '#2c2410', weight: 700 });
  const badges = [];
  if (card.damage) badges.push(`⚔ ${card.damage}${card.perSuit ? `+${card.perSuit}/suit` : ''}`);
  if (card.block) badges.push(`⛨ ${card.block}`);
  if (card.draw) badges.push(`Draw +${card.draw}`);
  if (card.heal) badges.push(`✚ ${card.heal}`);
  if (card.poison) badges.push(`☠ ${card.poison}`);
  if (card.weaken) badges.push(`▼ ${card.weaken}`);
  if (card.energy) badges.push(`◆ +${card.energy}`);
  if (card.pierce) badges.push('PIERCE');
  text(ctx, badges.join('   '), w / 2, h * 0.80, { size: Math.min(17, w * 0.105), color: suit.dark, weight: 900 });
  text(ctx, '— wakes this row —', w / 2, h * 0.862, { size: Math.min(13, w * 0.082), color: suit.dark, weight: 700, font: SERIF });
  // footer: suit + rarity
  text(ctx, `${suit.glyph} ${suit.name}`, 12, h - 18, { size: 11.5, color: suit.dark, weight: 800, align: 'left' });
  text(ctx, card.rarity === 'rare' ? '◆ RARE' : 'COMMON', w - 12, h - 18, { size: 11, color: card.rarity === 'rare' ? '#9a6a00' : '#7a6c44', weight: 800, align: 'right' });
  // cost orb
  ctx.beginPath(); ctx.arc(24, 24, 19, 0, Math.PI * 2);
  ctx.fillStyle = '#1b3fae'; ctx.fill();
  ctx.lineWidth = 3; ctx.strokeStyle = GOLD; ctx.stroke();
  text(ctx, String(card.cost), 24, 25, { size: 22, color: '#ffffff', weight: 900 });
  if (keyLabel) {
    ctx.beginPath(); ctx.arc(w - 22, 24, 14, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(10,14,36,0.9)'; ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = GOLD; ctx.stroke();
    text(ctx, keyLabel, w - 22, 25, { size: 15, color: GOLD, weight: 900 });
  }
  if (dim) { rr(ctx, 0, 0, w, h, 14); ctx.fillStyle = 'rgba(10,12,30,0.55)'; ctx.fill(); }
  ctx.restore();
}
export function drawCardBack(ctx, x, y, w, h, label) {
  rr(ctx, x, y, w, h, 12);
  const g = ctx.createLinearGradient(x, y, x + w, y + h);
  g.addColorStop(0, '#27337e'); g.addColorStop(1, '#10163e');
  ctx.fillStyle = g; ctx.fill();
  ctx.lineWidth = 3; ctx.strokeStyle = GOLD; ctx.stroke();
  rr(ctx, x + 7, y + 7, w - 14, h - 14, 9);
  ctx.lineWidth = 1.5; ctx.strokeStyle = 'rgba(232,182,76,0.6)'; ctx.stroke();
  text(ctx, '✦', x + w / 2, y + h / 2 - 14, { size: 34, color: GOLD });
  text(ctx, label, x + w / 2, y + h / 2 + 24, { size: label.length > 7 ? 13 : 15, color: INK, weight: 800 });
}

// ---------- keeper portrait ----------
export function drawKeeper(ctx, cx, cy, scale, def, gate, { defeated = false } = {}) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);
  if (defeated) ctx.rotate(-0.07); // slumped: this Keeper is broken
  // arch halo
  const halo = ctx.createRadialGradient(0, -10, 10, 0, -10, 130);
  halo.addColorStop(0, def.hue + '55');
  halo.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = halo;
  ctx.beginPath(); ctx.arc(0, -10, 130, 0, Math.PI * 2); ctx.fill();
  // orbiting suit glyphs
  SUITS.forEach((suit, i) => {
    const a = (i / 4) * Math.PI * 2 + 0.6;
    text(ctx, suit.glyph, Math.cos(a) * 108, -18 + Math.sin(a) * 92, { size: 30, color: suit.color, font: SERIF });
  });
  // horns / antlers by gate
  ctx.strokeStyle = def.hue;
  ctx.lineWidth = 7; ctx.lineCap = 'round';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * 34, -72);
    ctx.quadraticCurveTo(side * 78, -112, side * (gate === 1 ? 58 : 92), gate === 2 ? -128 : -96);
    ctx.stroke();
    if (gate === 0) { // bramble branches
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(side * 62, -96); ctx.lineTo(side * 84, -122); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(side * 74, -100); ctx.lineTo(side * 102, -104); ctx.stroke();
      ctx.lineWidth = 7;
    }
  }
  // cloak
  const cloak = ctx.createLinearGradient(0, -80, 0, 120);
  cloak.addColorStop(0, def.dark);
  cloak.addColorStop(1, '#05071a');
  ctx.fillStyle = cloak;
  ctx.beginPath();
  ctx.moveTo(0, -92);
  ctx.quadraticCurveTo(72, -70, 84, 118);
  ctx.lineTo(-84, 118);
  ctx.quadraticCurveTo(-72, -70, 0, -92);
  ctx.fill();
  ctx.lineWidth = 3; ctx.strokeStyle = def.hue; ctx.stroke();
  // hood + mask
  ctx.beginPath(); ctx.arc(0, -44, 46, 0, Math.PI * 2);
  ctx.fillStyle = '#0b0f2c'; ctx.fill();
  ctx.strokeStyle = def.hue; ctx.lineWidth = 3; ctx.stroke();
  ctx.beginPath(); ctx.ellipse(0, -40, 30, 38, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#e9dcc0'; ctx.fill();
  // glowing eyes (crossed out when defeated) + stitched mouth
  if (defeated) {
    ctx.strokeStyle = '#3a2c18'; ctx.lineWidth = 3.5; ctx.lineCap = 'round';
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(side * 13 - 6, -56); ctx.lineTo(side * 13 + 6, -44);
      ctx.moveTo(side * 13 + 6, -56); ctx.lineTo(side * 13 - 6, -44);
      ctx.stroke();
    }
    // cracked mask
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(6, -76); ctx.lineTo(-2, -58); ctx.lineTo(8, -40); ctx.lineTo(0, -24); ctx.stroke();
  } else {
    ctx.fillStyle = def.hue;
    ctx.shadowColor = def.hue; ctx.shadowBlur = 14;
    for (const side of [-1, 1]) { ctx.beginPath(); ctx.arc(side * 13, -50, 5.5, 0, Math.PI * 2); ctx.fill(); }
    ctx.shadowBlur = 0;
  }
  ctx.strokeStyle = '#3a2c18'; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.moveTo(-14, -18); ctx.lineTo(14, -18); ctx.stroke();
  for (let i = -2; i <= 2; i += 1) { ctx.beginPath(); ctx.moveTo(i * 7, -23); ctx.lineTo(i * 7, -13); ctx.stroke(); }
  // chest sigil + clawed hands holding a card
  text(ctx, SUITS[gate].glyph, 0, 34, { size: 44, color: def.hue, font: SERIF });
  ctx.save();
  ctx.translate(58, 74); ctx.rotate(0.35);
  rr(ctx, -24, -36, 48, 72, 7);
  ctx.fillStyle = '#fdf6e0'; ctx.fill();
  ctx.lineWidth = 2.5; ctx.strokeStyle = def.dark; ctx.stroke();
  text(ctx, SUITS[(gate + 1) % 4].glyph, 0, 2, { size: 36, color: SUITS[(gate + 1) % 4].color, font: SERIF });
  ctx.restore();
  ctx.restore();
}

// ---------- poster / title screen (the cover) ----------
const POSTER_FAN = ['phoenixRite', 'tideCut', 'thornCrown', 'novaSigil', 'emberStorm', 'deepCurrent', 'crownFall'];
function drawPoster(ctx, state, best) {
  backdrop(ctx, '#1a1440');
  // top badges
  chip(ctx, 36, 30, 'DECK-BUILDING DUEL', GOLD);
  const bestLabel = best > 0 ? `BEST ${best.toLocaleString()}` : '3 GATES · 1 DECK';
  ctx.font = `800 15px ${SANS}`;
  chip(ctx, 1244 - (ctx.measureText(bestLabel).width + 26), 30, bestLabel, GOLD);
  // title-as-spec
  text(ctx, 'SUITFALL', 640, 92, { size: 96, font: SERIF, weight: 900, color: '#fff3cf' });
  text(ctx, 'PLAY A SUIT  →  WAKE ITS ROW  →  BREAK THE KEEPER', 640, 152, { size: 27, color: GOLD, weight: 900 });
  // cause -> effect caption
  panel(ctx, 190, 176, 900, 42, 'rgba(8,10,28,0.9)', GOLD);
  text(ctx, 'Play a card → its suit wakes → hits harder → chain suits → all 4 = SUITFALL nova!', 640, 198, { size: 18, weight: 800 });
  // left: the four rows
  panel(ctx, 36, 236, 330, 196);
  text(ctx, 'WAKE THE FOUR ROWS', 201, 262, { size: 19, color: GOLD, weight: 900 });
  SUITS.forEach((suit, i) => {
    const y = 296 + i * 34;
    text(ctx, suit.glyph, 66, y, { size: 28, color: suit.color, font: SERIF });
    text(ctx, suit.name, 92, y, { size: 18, weight: 900, align: 'left' });
    text(ctx, suit.motto, 178, y, { size: 14.5, color: MUTED, weight: 600, align: 'left' });
  });
  // centre: the final keeper looms
  drawKeeper(ctx, 640, 342, 0.76, KEEPERS[2], 2);
  // right: three gates + intent telegraph
  panel(ctx, 914, 236, 330, 196);
  text(ctx, 'BREAK THREE KEEPERS', 1079, 262, { size: 19, color: GOLD, weight: 900 });
  KEEPERS.forEach((keeper, i) => {
    const y = 296 + i * 34;
    text(ctx, `${i + 1}`, 946, y, { size: 18, color: keeper.hue, weight: 900 });
    text(ctx, keeper.name, 968, y, { size: 16.5, weight: 800, align: 'left' });
    text(ctx, `${keeper.hp} HP`, 1214, y, { size: 15.5, color: MUTED, weight: 700, align: 'right' });
  });
  text(ctx, '⚠ Intent is always telegraphed —', 1079, 404, { size: 15.5, color: '#ffb3ab', weight: 700 });
  text(ctx, 'guard before the big hit lands.', 1079, 424, { size: 15.5, color: '#ffb3ab', weight: 700 });
  // fan of real cards along the bottom
  POSTER_FAN.forEach((id, i) => {
    const card = { id, ...CARDS[id] };
    const angle = (i - 3) * 0.105;
    const x = 640 + (i - 3) * 158 - 74;
    const y = 438 + Math.abs(i - 3) * 13;
    drawCard(ctx, x, y, 148, 208, card, { angle, glow: i === 3 });
  });
  panel(ctx, 315, 674, 650, 36, 'rgba(8,10,28,0.95)', GOLD);
  text(ctx, '▶  ENTER / CLICK — BEGIN    ·    1–8 play card    ·    SPACE end turn    ·    M mute', 640, 693, { size: 16.5, color: '#fff3cf', weight: 900 });
}

// ---------- duel table ----------
export function handRects(state) {
  const n = state.hand.length;
  // Up to 6 cards at full size; 7-8 shrink to fit between the draw and
  // discard piles (x 150..1130) instead of covering them.
  const w = n > 6 ? Math.floor((980 - (n - 1) * 10) / n) : 156;
  const h = Math.round(w * 1.423);
  const gap = n > 6 ? 10 : 12;
  const total = n * w + (n - 1) * gap;
  const x0 = 640 - total / 2;
  return state.hand.map((card, i) => ({ x: x0 + i * (w + gap), y: 692 - h, w, h, card }));
}
export const END_TURN_RECT = { x: 1104, y: 414, w: 152, h: 66 };
export const DRAFT_RECTS = [0, 1, 2].map((i) => ({ x: 196 + i * 312, y: 238, w: 264, h: 372 }));
export const MEND_RECT = { x: 490, y: 632, w: 300, h: 52 };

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
    panel(ctx, x, 282, 296, 76, awake ? 'rgba(20,24,58,0.95)' : 'rgba(12,15,38,0.82)', awake ? suit.color : 'rgba(120,124,170,0.4)');
    text(ctx, suit.glyph, x + 38, 320, { size: 46, color: awake ? suit.color : '#565d8f', font: SERIF });
    text(ctx, `${suit.name} ROW`, x + 72, 304, { size: 19, weight: 900, align: 'left', color: awake ? INK : MUTED });
    text(ctx, awake ? `Lv ${level} · cards +${Math.max(0, level - 1)} dmg` : 'asleep — play to wake', x + 72, 332, { size: 15.5, weight: 700, align: 'left', color: awake ? suit.color : MUTED });
    for (let p = 0; p < 5; p += 1) {
      ctx.beginPath(); ctx.arc(x + 238 + (p % 3) * 20, 302 + Math.floor(p / 3) * 22, 7, 0, Math.PI * 2);
      ctx.fillStyle = p < level ? suit.color : 'rgba(255,255,255,0.14)';
      ctx.fill();
    }
    if (state.lastSuit === suit.id) {
      // Badge straddling the panel's bottom edge, clear of the level pips and
      // the "+N dmg" line it used to overlap.
      rr(ctx, x + 176, 344, 108, 22, 11);
      ctx.fillStyle = '#8a5a00'; ctx.fill();
      ctx.lineWidth = 2; ctx.strokeStyle = GOLD; ctx.stroke();
      text(ctx, '▶ LAST PLAYED', x + 230, 356, { size: 11.5, color: '#fff7e0', weight: 900 });
    }
  });
}

function drawBattle(ctx, run, hover, selected) {
  const state = run.state;
  const keeper = state.keeper;
  backdrop(ctx, keeper.def.dark);
  ctx.save();
  if (state.shake > 0) ctx.translate(Math.sin(performance.now() / 18) * state.shake * 0.5, 0);
  // header
  text(ctx, 'SUITFALL', 36, 34, { size: 26, font: SERIF, weight: 900, color: '#fff3cf', align: 'left' });
  text(ctx, `GATE ${state.gate + 1} / 3 · TURN ${state.turn}`, 640, 34, { size: 19, color: GOLD, weight: 900 });
  text(ctx, `SCORE ${state.score.toLocaleString()}`, 1244, 34, { size: 20, weight: 900, align: 'right' });
  // left panel: map + deck census
  panel(ctx, 36, 58, 308, 196);
  text(ctx, 'THE THREE GATES', 190, 84, { size: 17, color: GOLD, weight: 900 });
  drawGateMap(ctx, state, 104, 126);
  text(ctx, `Deck ${state.deck.length} cards · played ${state.stats.cardsPlayed}`, 190, 176, { size: 16, weight: 700 });
  text(ctx, `Best chain ×${state.stats.bestChain} · Novas ${state.stats.novas}`, 190, 204, { size: 16, weight: 700, color: MUTED });
  text(ctx, `Suits awake ${state.suitsAwakened.size}/4${state.novaFired ? ' · NOVA FIRED ✦' : ' — wake all 4!'}`, 190, 232, { size: 16, weight: 800, color: state.suitsAwakened.size === 4 ? GOLD : INK });
  // centre: keeper portrait + name + HP
  drawKeeper(ctx, 640, 140, 0.72, keeper.def, state.gate);
  text(ctx, keeper.def.name, 640, 240, { size: 24, font: SERIF, weight: 900, color: '#fff3cf' });
  bar(ctx, 440, 254, 400, 24, keeper.hp / keeper.maxHp, '#e23b3b', `♥ ${keeper.hp} / ${keeper.maxHp}`);
  let chipX = 852;
  if (keeper.shield > 0) chipX += chip(ctx, chipX, 252, `⛨ Shield ${keeper.shield}`, '#9fd8ff') + 8;
  if (keeper.poison > 0) chip(ctx, chipX, 252, `☠ Poison ${keeper.poison}`, '#5ee08a');
  if (keeper.weaken > 0) chip(ctx, 300, 252, `Weakened −${keeper.weaken}`, '#c792ff');
  // right panel: telegraphed intent
  const intent = run.currentIntent();
  const next = run.nextIntent();
  panel(ctx, 936, 58, 308, 196, 'rgba(48,16,20,0.92)', '#ff5a4e');
  text(ctx, '⚠ KEEPER INTENT', 1090, 84, { size: 17, color: '#ffb3ab', weight: 900 });
  const intentLine = intent.kind === 'attack' || intent.kind === 'drain'
    ? `${intent.label} — ${Math.max(0, intent.amount - keeper.weaken)} damage`
    : intent.kind === 'shield' ? `${intent.label} — +${intent.amount} Shield` : `${intent.label} — next hit is huge!`;
  wrapText(ctx, intentLine, 1090, 116, 282, 26, { size: 21, weight: 900, color: '#ffffff' });
  // Weaken is spent by the current hit, or carries to the next one when the
  // current intent does not attack — the "then" line shows the real number.
  const carryWeaken = (intent.kind === 'attack' || intent.kind === 'drain') ? 0 : keeper.weaken;
  const nextAmount = (next.kind === 'attack' || next.kind === 'drain')
    ? Math.max(0, next.amount - carryWeaken) : next.amount;
  text(ctx, `then: ${next.label}${next.amount ? ` ${nextAmount}` : ''}`, 1090, 168, { size: 16, color: MUTED, weight: 700 });
  wrapText(ctx, keeper.def.quote, 1090, 200, 282, 22, { size: 15.5, color: keeper.def.hue, weight: 600, font: SERIF });
  // suit rows
  drawSuitRows(ctx, state);
  // player strip: HP / block / energy / chain / log
  panel(ctx, 36, 368, 1208, 44);
  text(ctx, `♥ YOU ${state.playerHp}/${state.playerMaxHp}`, 56, 391, { size: 19, weight: 900, align: 'left', color: state.playerHp <= 10 ? '#ff5a4e' : '#5ee08a' });
  bar(ctx, 196, 380, 170, 22, state.playerHp / state.playerMaxHp, '#3fae62');
  chip(ctx, 380, 377, `⛨ Block ${state.block}`, '#9fd8ff');
  text(ctx, 'ENERGY', 560, 391, { size: 15, color: MUTED, weight: 900 });
  for (let i = 0; i < Math.max(3, state.energy); i += 1) {
    ctx.beginPath(); ctx.arc(626 + i * 34, 390, 14, 0, Math.PI * 2);
    ctx.fillStyle = i < state.energy ? '#2f6bff' : 'rgba(255,255,255,0.12)';
    ctx.fill();
    ctx.lineWidth = 2.5; ctx.strokeStyle = GOLD; ctx.stroke();
    if (i < state.energy) text(ctx, '◆', 626 + i * 34, 391, { size: 14, color: '#ffffff' });
  }
  text(ctx, state.chain >= 2 ? `CHAIN ×${state.chain}  (+${state.chain} dmg)` : `CHAIN ×${state.chain}`, 880, 391, { size: 18, weight: 900, color: state.chain >= 2 ? GOLD : MUTED });
  // draw / discard piles
  drawCardBack(ctx, 36, 500, 104, 146, `DRAW ${state.drawPile.length}`);
  drawCardBack(ctx, 1140, 500, 104, 146, `DISCARD ${state.discardPile.length}`);
  // end turn button
  const et = END_TURN_RECT;
  rr(ctx, et.x, et.y, et.w, et.h, 16);
  ctx.fillStyle = '#8a5a00'; ctx.fill();
  ctx.lineWidth = 3; ctx.strokeStyle = GOLD; ctx.stroke();
  text(ctx, 'END TURN', et.x + et.w / 2, et.y + 24, { size: 21, weight: 900, color: '#fff7e0' });
  text(ctx, 'SPACE', et.x + et.w / 2, et.y + 48, { size: 13, weight: 800, color: '#ffe1a0' });
  text(ctx, state.log[state.log.length - 1] ?? '', 640, 424, { size: 15, weight: 600, color: '#cfc9ee' });
  text(ctx, state.message, 640, 442, { size: 16.5, weight: 700, color: '#dfe6ff' });
  // hand
  handRects(state).forEach((rect, i) => {
    const lift = i === hover || i === selected ? -22 : 0;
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
    text(ctx, f.text, f.x, f.y, { size: 30, weight: 900, color: f.color, font: SERIF });
  }
  ctx.globalAlpha = 1;
  if (state.bannerTtl > 0 && state.banner) {
    ctx.globalAlpha = Math.min(1, state.bannerTtl);
    panel(ctx, 340, 300, 600, 74, 'rgba(8,10,28,0.92)', GOLD);
    text(ctx, state.banner, 640, 338, { size: 38, font: SERIF, weight: 900, color: '#fff3cf' });
    ctx.globalAlpha = 1;
  }
}

// ---------- draft between gates ----------
function drawDraft(ctx, state, hover) {
  backdrop(ctx, '#12283a');
  text(ctx, `GATE ${state.gate + 1} BROKEN!`, 640, 64, { size: 52, font: SERIF, weight: 900, color: '#fff3cf' });
  text(ctx, 'Draft one card into your deck — it stays for every gate ahead. Keys 1–3 or click.', 640, 112, { size: 20, color: GOLD, weight: 800 });
  drawGateMap(ctx, { ...state, gate: state.gate + 1 }, 554, 162);
  text(ctx, `♥ ${state.playerHp}/${state.playerMaxHp} HP · Deck ${state.deck.length} cards · Score ${state.score.toLocaleString()}`, 640, 206, { size: 18, weight: 800 });
  state.draftChoices.forEach((card, i) => {
    const r = DRAFT_RECTS[i];
    drawCard(ctx, r.x, r.y + (hover === i ? -14 : 0), r.w, r.h, card, { glow: hover === i, keyLabel: String(i + 1) });
  });
  const m = MEND_RECT;
  rr(ctx, m.x, m.y, m.w, m.h, 14);
  ctx.fillStyle = hover === 3 ? '#1d5c35' : 'rgba(16,40,28,0.92)'; ctx.fill();
  ctx.lineWidth = 3; ctx.strokeStyle = '#5ee08a'; ctx.stroke();
  text(ctx, '4 · MEND +10 HP INSTEAD', m.x + m.w / 2, m.y + m.h / 2 + 1, { size: 19, weight: 900, color: '#d8ffe4' });
  drawOverlays(ctx, state);
}

// ---------- win / loss ----------
function drawEndPanel(ctx, state, best, win) {
  backdrop(ctx, win ? '#14351f' : '#351418');
  if (win) drawKeeper(ctx, 640, 238, 0.95, KEEPERS[2], 2, { defeated: true });
  else drawKeeper(ctx, 640, 238, 0.95, KEEPERS[state.gate], state.gate);
  text(ctx, win ? '✦ VICTORY ✦' : 'DEFEAT', 640, 420, { size: 76, font: SERIF, weight: 900, color: win ? '#ffe9a8' : '#ffb3ab' });
  text(ctx, win
    ? 'All three Keepers broken. The four suits fall silent — you win Suitfall!'
    : `The ${KEEPERS[state.gate].name} keeps Gate ${state.gate + 1}. Your rows fade to sleep.`,
  640, 472, { size: 21, weight: 700 });
  const stats = [
    [`SCORE`, state.score.toLocaleString()],
    [`BEST`, Math.max(best, state.score).toLocaleString()],
    [`GATES BROKEN`, `${state.stats.gatesBroken} / 3`],
    [`DAMAGE DEALT`, String(state.stats.damageDealt)],
    [`BEST CHAIN`, `×${state.stats.bestChain}`],
    [`SUITFALL NOVAS`, String(state.stats.novas)],
  ];
  stats.forEach(([label, value], i) => {
    const x = 250 + (i % 3) * 270;
    const y = 512 + Math.floor(i / 3) * 62;
    panel(ctx, x - 118, y - 26, 236, 54);
    text(ctx, label, x, y - 9, { size: 13.5, color: MUTED, weight: 900 });
    text(ctx, value, x, y + 13, { size: 24, weight: 900, color: GOLD });
  });
  panel(ctx, 440, 652, 400, 42, 'rgba(8,10,28,0.92)', GOLD);
  text(ctx, 'ENTER / CLICK — PLAY AGAIN', 640, 674, { size: 19, weight: 900, color: '#fff3cf' });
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
  drawKeeper(ctx, 320, 212, 0.92, win ? KEEPERS[2] : KEEPERS[state.gate], win ? 2 : state.gate, { defeated: win });
  text(ctx, win ? '✦ VICTORY ✦' : 'DEFEAT', 320, 392, { size: 64, font: SERIF, weight: 900, color: win ? '#ffe9a8' : '#ffb3ab' });
  wrapText(ctx, win
    ? 'All three Keepers broken. The four suits fall silent — you win Suitfall!'
    : `The ${KEEPERS[state.gate].name} keeps Gate ${state.gate + 1}. Your rows fade to sleep.`,
  320, 446, 560, 27, { size: 19, weight: 700 });
  const stats = [
    ['SCORE', state.score.toLocaleString()], ['BEST', Math.max(best, state.score).toLocaleString()],
    ['GATES BROKEN', `${state.stats.gatesBroken} / 3`], ['DAMAGE DEALT', String(state.stats.damageDealt)],
    ['BEST CHAIN', `×${state.stats.bestChain}`], ['SUITFALL NOVAS', String(state.stats.novas)],
  ];
  stats.forEach(([label, value], i) => {
    const x = 118 + (i % 3) * 202;
    const y = 526 + Math.floor(i / 3) * 66;
    panel(ctx, x - 92, y - 28, 184, 56);
    text(ctx, label, x, y - 10, { size: 12.5, color: MUTED, weight: 900 });
    text(ctx, value, x, y + 14, { size: 25, weight: 900, color: GOLD });
  });
  panel(ctx, 140, 648, 360, 42, 'rgba(8,10,28,0.92)', GOLD);
  text(ctx, 'ENTER / CLICK — PLAY AGAIN', 320, 670, { size: 18, weight: 900, color: '#fff3cf' });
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
  panel(ctx, 390, 18, 500, 44, 'rgba(8,10,28,0.95)', GOLD);
  text(ctx, 'WIN SCREEN  ·  LOSS SCREEN', 640, 41, { size: 20, weight: 900, color: '#fff3cf' });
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
