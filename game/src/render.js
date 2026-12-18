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
  const nameLeft = 44;
  const nameRight = keyLabel ? w - 36 : w - 10;
  let nameSize = Math.min(20, w * 0.125);
  while (textWidth(ctx, card.name.toUpperCase(), nameSize) > nameRight - nameLeft && nameSize > 9) nameSize -= 0.5;
  text(ctx, card.name.toUpperCase(), (nameLeft + nameRight) / 2, 6 + h * 0.083, { size: nameSize, color: '#fff7e0', weight: 800 });
  // art window: big suit glyph over rays
  const ay = h * 0.195, ah = h * 0.355;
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
  text(ctx, suit.glyph, w / 2, ay + ah / 2 + 2, { size: h * 0.27, color: 'rgba(255,255,255,0.95)', font: SERIF, weight: 700 });
  // THE effect: one large line (wraps to two only when it must)
  let fxSize = Math.min(22, w * 0.145);
  while (textWidth(ctx, card.text, fxSize, 900) > w - 22 && fxSize > 11.5) fxSize -= 0.5;
  if (textWidth(ctx, card.text, fxSize, 900) <= w - 22) {
    text(ctx, card.text, w / 2, h * 0.645, { size: fxSize, color: '#2c2410', weight: 900 });
  } else {
    wrapText(ctx, card.text, w / 2, h * 0.615, w - 24, fxSize * 1.12, { size: fxSize, color: '#2c2410', weight: 900 });
  }
  // divider + footer: suit (this row wakes) and rarity
  ctx.strokeStyle = suit.color; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(16, h * 0.76); ctx.lineTo(w - 16, h * 0.76); ctx.stroke();
  text(ctx, `${suit.glyph} ${suit.name} ROW`, w / 2, h * 0.825, { size: Math.min(15, w * 0.1), color: suit.dark, weight: 900 });
  text(ctx, rare ? '◆ RARE' : 'COMMON', w / 2, h - 19, {
    size: Math.min(13.5, w * 0.09), color: rare ? '#9a6a00' : '#7a6c44', weight: 900,
  });
  // cost orb
  ctx.beginPath(); ctx.arc(22, 22, 17.5, 0, Math.PI * 2);
  ctx.fillStyle = '#1b3fae'; ctx.fill();
  ctx.lineWidth = 3; ctx.strokeStyle = GOLD; ctx.stroke();
  text(ctx, String(card.cost), 22, 23, { size: 21, color: '#ffffff', weight: 900 });
  if (keyLabel) {
    ctx.beginPath(); ctx.arc(w - 20, 22, 13, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(10,14,36,0.9)'; ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = GOLD; ctx.stroke();
    text(ctx, keyLabel, w - 20, 23, { size: 14, color: GOLD, weight: 900 });
  }
  if (dim) { rr(ctx, 0, 0, w, h, 14); ctx.fillStyle = 'rgba(10,12,30,0.55)'; ctx.fill(); }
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
  const cs = Math.min(15, w * 0.2);
  text(ctx, '♥', 17, 18, { size: cs, color: '#ff5a4e', font: SERIF });
  text(ctx, '♠', w - 17, 18, { size: cs, color: '#c792ff', font: SERIF });
  text(ctx, '♣', 17, h - 18, { size: cs, color: '#5ee08a', font: SERIF });
  text(ctx, '♦', w - 17, h - 18, { size: cs, color: '#39c2ff', font: SERIF });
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
  // orbiting suit glyphs
  SUITS.forEach((suit, i) => {
    const a = (i / 4) * Math.PI * 2 + 0.6;
    text(ctx, suit.glyph, Math.cos(a) * 112, -20 + Math.sin(a) * 96, { size: 27, color: suit.color, font: SERIF });
  });
  // ---- headgear per gate ----
  ctx.lineCap = 'round';
  if (gate === 0) { // bramble antlers with leaves
    ctx.strokeStyle = '#7a4a22';
    for (const side of [-1, 1]) {
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(side * 30, -78);
      ctx.quadraticCurveTo(side * 72, -118, side * 96, -132);
      ctx.stroke();
      ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(side * 56, -102); ctx.lineTo(side * 66, -132); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(side * 76, -116); ctx.lineTo(side * 104, -122); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(side * 44, -92); ctx.lineTo(side * 38, -120); ctx.stroke();
      ctx.fillStyle = '#5ee08a';
      for (const [lx, ly, la] of [[66, -134, 0.5], [104, -124, 1.1], [96, -134, 0.2], [38, -122, -0.4]]) {
        ctx.save();
        ctx.translate(side * lx, ly); ctx.rotate(side * la);
        ctx.beginPath(); ctx.ellipse(0, 0, 11, 5.5, 0, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
    }
  } else if (gate === 1) { // drowned wave-hair tentacles + droplets
    ctx.strokeStyle = '#39c2ff';
    for (const side of [-1, 1]) {
      for (let t = 0; t < 3; t += 1) {
        ctx.lineWidth = 7 - t;
        ctx.beginPath();
        ctx.moveTo(side * (26 + t * 12), -84 + t * 6);
        ctx.bezierCurveTo(side * (74 + t * 10), -108 + t * 14, side * (58 + t * 14), -52 + t * 20, side * (84 + t * 8), -18 + t * 26);
        ctx.stroke();
      }
      ctx.fillStyle = '#9fd8ff';
      for (const [dx, dy] of [[88, -6], [96, 22], [76, -88]]) {
        ctx.beginPath(); ctx.ellipse(side * dx, dy, 4.5, 7, 0, 0, Math.PI * 2); ctx.fill();
      }
    }
  } else { // eclipse crescent crown
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 7;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(side * 52, -96, 34, side > 0 ? Math.PI * 0.55 : Math.PI * 1.05, side > 0 ? Math.PI * 1.75 : Math.PI * 2.25, side < 0);
      ctx.stroke();
    }
    text(ctx, '✦', 0, -118, { size: 30, color: GOLD });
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
  // fin / leaf collar
  ctx.fillStyle = def.hue;
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.translate(side * 52, -34); ctx.rotate(side * 0.7);
    ctx.beginPath(); ctx.ellipse(0, 0, 30, 11, 0, 0, Math.PI * 2);
    ctx.globalAlpha = 0.75; ctx.fill(); ctx.globalAlpha = 1;
    ctx.restore();
  }
  // ---- arms: left holds its face-down hand, right is a claw ----
  ctx.strokeStyle = def.dark; ctx.lineWidth = 17;
  ctx.beginPath(); ctx.moveTo(-72, 6); ctx.quadraticCurveTo(-104, 38, -92, 70); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(72, 6); ctx.quadraticCurveTo(104, 34, 96, 62); ctx.stroke();
  ctx.strokeStyle = def.hue; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.moveTo(-72, 6); ctx.quadraticCurveTo(-104, 38, -92, 70); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(72, 6); ctx.quadraticCurveTo(104, 34, 96, 62); ctx.stroke();
  // the Keeper's hand: three face-down cards fanned in its grip
  for (let i = -1; i <= 1; i += 1) {
    ctx.save();
    ctx.translate(-92 + i * 17, 78 + Math.abs(i) * 5);
    ctx.rotate(i * 0.3);
    rr(ctx, -19, -28, 38, 56, 6);
    const bg = ctx.createLinearGradient(0, -28, 0, 28);
    bg.addColorStop(0, '#27337e'); bg.addColorStop(1, '#10163e');
    ctx.fillStyle = bg; ctx.fill();
    ctx.lineWidth = 2.5; ctx.strokeStyle = GOLD; ctx.stroke();
    text(ctx, '✦', 0, 1, { size: 19, color: GOLD });
    ctx.restore();
  }
  // claw fingers
  ctx.strokeStyle = '#e9dcc0'; ctx.lineWidth = 5;
  for (let i = -1; i <= 1; i += 1) {
    ctx.beginPath();
    ctx.moveTo(96 + i * 9, 64);
    ctx.quadraticCurveTo(102 + i * 13, 82, 94 + i * 16, 94);
    ctx.stroke();
  }
  // ---- hood + mask ----
  ctx.beginPath(); ctx.arc(0, -48, 52, 0, Math.PI * 2);
  ctx.fillStyle = '#0b0f2c'; ctx.fill();
  ctx.strokeStyle = def.hue; ctx.lineWidth = 3.5; ctx.stroke();
  ctx.beginPath(); ctx.ellipse(0, -44, 34, 43, 0, 0, Math.PI * 2);
  const mask = ctx.createLinearGradient(0, -87, 0, 0);
  mask.addColorStop(0, '#f4e8cc'); mask.addColorStop(1, '#d9c49a');
  ctx.fillStyle = mask; ctx.fill();
  ctx.lineWidth = 2; ctx.strokeStyle = '#8a6f3e'; ctx.stroke();
  if (gate === 1 && !defeated) { // the Oracle's third eye
    ctx.fillStyle = '#39c2ff';
    ctx.shadowColor = '#39c2ff'; ctx.shadowBlur = 12;
    ctx.beginPath(); ctx.ellipse(0, -72, 6, 9, 0, 0, Math.PI * 2); ctx.fill();
    ctx.shadowBlur = 0;
  }
  if (defeated) {
    ctx.strokeStyle = '#3a2c18'; ctx.lineWidth = 4; ctx.lineCap = 'round';
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(side * 15 - 7, -62); ctx.lineTo(side * 15 + 7, -48);
      ctx.moveTo(side * 15 + 7, -62); ctx.lineTo(side * 15 - 7, -48);
      ctx.stroke();
    }
    ctx.lineWidth = 2.2; // cracked mask
    ctx.beginPath(); ctx.moveTo(8, -84); ctx.lineTo(-2, -64); ctx.lineTo(9, -44); ctx.lineTo(0, -22); ctx.stroke();
  } else {
    ctx.fillStyle = def.hue;
    ctx.shadowColor = def.hue; ctx.shadowBlur = 16;
    for (const side of [-1, 1]) { ctx.beginPath(); ctx.arc(side * 15, -55, 7.5, 0, Math.PI * 2); ctx.fill(); }
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#0b0f2c';
    for (const side of [-1, 1]) { ctx.beginPath(); ctx.arc(side * 15, -55, 2.6, 0, Math.PI * 2); ctx.fill(); }
  }
  // mouth: stitched (bramble), wavy (oracle), grim line (eclipse)
  ctx.strokeStyle = '#3a2c18'; ctx.lineWidth = 3;
  if (gate === 1) {
    ctx.beginPath();
    for (let px = -16; px <= 16; px += 4) {
      const py = -20 + Math.sin(px / 5) * 3.5;
      if (px === -16) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.stroke();
  } else {
    ctx.beginPath(); ctx.moveTo(-16, -20); ctx.lineTo(16, -20); ctx.stroke();
    if (gate === 0) {
      ctx.lineWidth = 2.5;
      for (let i = -2; i <= 2; i += 1) { ctx.beginPath(); ctx.moveTo(i * 8, -26); ctx.lineTo(i * 8, -14); ctx.stroke(); }
    }
  }
  // chest medallion with the gate's suit
  ctx.beginPath(); ctx.arc(0, 42, 27, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(8,10,28,0.9)'; ctx.fill();
  ctx.lineWidth = 3; ctx.strokeStyle = GOLD; ctx.stroke();
  text(ctx, SUITS[[2, 1, 3][gate]].glyph, 0, 44, { size: 36, color: def.hue, font: SERIF }); // thorn, tide, star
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
  panel(ctx, 170, 160, 940, 40, 'rgba(8,10,28,0.92)', GOLD);
  text(ctx, 'Play a suit → wake its row → chain suits → all 4 awake = SUITFALL nova!', 640, 181, { size: 18.5, weight: 800 });
  // left: the four rows + relics
  panel(ctx, 36, 214, 318, 224);
  text(ctx, 'WAKE THE FOUR ROWS', 195, 240, { size: 19, color: GOLD, weight: 900 });
  SUITS.forEach((suit, i) => {
    const y = 272 + i * 33;
    text(ctx, suit.glyph, 68, y, { size: 28, color: suit.color, font: SERIF });
    text(ctx, suit.name, 94, y, { size: 18, weight: 900, align: 'left' });
    text(ctx, suit.motto, 180, y, { size: 14.5, color: MUTED, weight: 600, align: 'left' });
  });
  ctx.strokeStyle = 'rgba(232,182,76,0.4)'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(56, 392); ctx.lineTo(334, 392); ctx.stroke();
  text(ctx, '✦ RELICS BETWEEN GATES', 195, 408, { size: 15.5, color: GOLD, weight: 900 });
  text(ctx, 'draft a card, a relic, or mend', 195, 426, { size: 13.5, color: MUTED, weight: 600 });
  // centre: the final Keeper looms, big
  drawKeeper(ctx, 640, 344, 0.92, KEEPERS[2], 2);
  // right: three gates, telegraphed intent, and the Keeper's hand
  panel(ctx, 926, 214, 318, 224);
  text(ctx, 'BREAK THREE KEEPERS', 1085, 240, { size: 19, color: GOLD, weight: 900 });
  KEEPERS.forEach((keeper, i) => {
    const y = 270 + i * 31;
    text(ctx, `${i + 1}`, 956, y, { size: 18, color: keeper.hue, weight: 900 });
    text(ctx, keeper.name, 978, y, { size: 16, weight: 800, align: 'left' });
    text(ctx, `${keeper.hp} HP`, 1224, y, { size: 15, color: MUTED, weight: 700, align: 'right' });
  });
  text(ctx, '⚠ Intent is always telegraphed —', 1085, 362, { size: 15, color: '#ffb3ab', weight: 700 });
  text(ctx, 'guard before the big hit lands.', 1085, 381, { size: 15, color: '#ffb3ab', weight: 700 });
  drawOpponentFan(ctx, 996, 390, 5, 30, 38);
  text(ctx, 'Keeper holds a hand', 1224, 404, { size: 13.5, color: MUTED, weight: 700, align: 'right' });
  text(ctx, 'shrinks as it plays', 1224, 422, { size: 13.5, color: MUTED, weight: 700, align: 'right' });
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

function drawBattle(ctx, run, hover, selected) {
  const state = run.state;
  const keeper = state.keeper;
  backdrop(ctx, keeper.def.dark);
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
  drawKeeper(ctx, 640, 162, 0.9, keeper.def, state.gate);
  panel(ctx, 468, 236, 344, 34, 'rgba(8,10,28,0.92)', keeper.def.hue);
  text(ctx, keeper.def.name, 640, 254, { size: 22, font: SERIF, weight: 900, color: '#fff3cf' });
  bar(ctx, 440, 276, 400, 24, keeper.hp / keeper.maxHp, '#e23b3b', `♥ ${keeper.hp} / ${keeper.maxHp}`);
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
  ctx.beginPath(); ctx.moveTo(964, 182); ctx.lineTo(1224, 182); ctx.stroke();
  text(ctx, `KEEPER HAND ×${keeper.hand}`, 1094, 194, { size: 15.5, color: GOLD, weight: 900 });
  drawOpponentFan(ctx, 1094, 206, keeper.hand, 42, 50);
  // suit rows
  drawSuitRows(ctx, state);
  // player strip: HP / block / energy / chain meter / nova pips
  panel(ctx, 36, 382, 1208, 42);
  text(ctx, `♥ YOU ${state.playerHp}/${state.playerMaxHp}`, 56, 404, { size: 18, weight: 900, align: 'left', color: state.playerHp <= 10 ? '#ff5a4e' : '#5ee08a' });
  bar(ctx, 196, 393, 150, 22, state.playerHp / state.playerMaxHp, '#3fae62');
  chip(ctx, 358, 390, `⛨ Block ${state.block}`, '#9fd8ff');
  text(ctx, 'ENERGY', 548, 404, { size: 14, color: MUTED, weight: 900 });
  for (let i = 0; i < Math.max(3, state.energy); i += 1) {
    ctx.beginPath(); ctx.arc(606 + i * 32, 403, 13, 0, Math.PI * 2);
    ctx.fillStyle = i < state.energy ? '#2f6bff' : 'rgba(255,255,255,0.12)';
    ctx.fill();
    ctx.lineWidth = 2.5; ctx.strokeStyle = GOLD; ctx.stroke();
    if (i < state.energy) text(ctx, '◆', 606 + i * 32, 404, { size: 13, color: '#ffffff' });
  }
  text(ctx, state.chain >= 2 ? `CHAIN ×${state.chain} (+${state.chain + (state.relics.includes('emberHeart') ? 1 : 0)} dmg)` : `CHAIN ×${state.chain}`, 792, 404, { size: 17, weight: 900, color: state.chain >= 2 ? GOLD : MUTED });
  for (let p = 0; p < 5; p += 1) {
    ctx.beginPath(); ctx.arc(896 + p * 20, 403, 7, 0, Math.PI * 2);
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
  drawKeeper(ctx, 640, 228, 1.0, win ? KEEPERS[2] : KEEPERS[state.gate], win ? 2 : state.gate, { defeated: win });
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
  drawKeeper(ctx, 320, 202, 0.9, win ? KEEPERS[2] : KEEPERS[state.gate], win ? 2 : state.gate, { defeated: win });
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
