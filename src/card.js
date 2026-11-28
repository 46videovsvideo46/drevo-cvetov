// "Card for a buyer": a 1080x1350 picture (Instagram/Telegram size) with photo, name, price, traits.
import { db, STATUSES } from './db.js';
import { decode } from './images.js';
import { money } from './ui.jsx';

const W = 1080;
const H = 1350;
const C = { bg: '#f5f0e6', ink: '#1e2a21', muted: '#6f7a6f', green: '#3d6b45', chip: '#e6eee2', line: '#e6ddcc' };
const SERIF = '"Playfair Display", Georgia, serif';
const SANS = 'Manrope, system-ui, sans-serif';

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function fit(ctx, text, max) {
  if (ctx.measureText(text).width <= max) return text;
  let t = text;
  while (t.length > 1 && ctx.measureText(t + '…').width > max) t = t.slice(0, -1);
  return t.trimEnd() + '…';
}

function wrap(ctx, text, max, lines) {
  const out = [];
  let line = '';
  for (const w of text.split(/\s+/)) {
    const t = line ? line + ' ' + w : w;
    if (ctx.measureText(t).width <= max || !line) line = t;
    else { out.push(line); line = w; }
  }
  if (line) out.push(line);
  if (out.length > lines) { out.length = lines; out[lines - 1] = fit(ctx, out[lines - 1] + ' …', max); }
  return out.map((l) => fit(ctx, l, max));
}

function leaf(ctx, x, y, s, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.6);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(0, 0, s * 0.45, s, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export async function makeCard(plant, parent) {
  await Promise.allSettled([
    document.fonts.load(`700 60px ${SERIF}`),
    document.fonts.load(`600 30px ${SANS}`),
    document.fonts.load(`800 30px ${SANS}`),
  ]);
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d');
  ctx.fillStyle = C.bg;
  ctx.fillRect(0, 0, W, H);

  // photo
  const px = 44, py = 44, pw = W - 88, ph = 800;
  ctx.save();
  rr(ctx, px, py, pw, ph, 40);
  ctx.clip();
  const rec = plant.photoId ? await db.photos.get(plant.photoId) : null;
  if (rec?.full) {
    const img = await decode(rec.full);
    const iw = img.naturalWidth || img.width;
    const ih = img.naturalHeight || img.height;
    const k = Math.max(pw / iw, ph / ih);
    ctx.drawImage(img, px + (pw - iw * k) / 2, py + (ph - ih * k) / 2, iw * k, ih * k);
  } else {
    const g = ctx.createLinearGradient(0, py, 0, py + ph);
    g.addColorStop(0, '#dfe9da');
    g.addColorStop(1, '#b9cfb3');
    ctx.fillStyle = g;
    ctx.fillRect(px, py, pw, ph);
    leaf(ctx, W / 2, py + ph / 2, 120, '#7fa77f');
  }
  ctx.restore();

  // status pill on the photo
  if (['forsale', 'reserved', 'sold'].includes(plant.status)) {
    const label = STATUSES[plant.status].label.toUpperCase();
    ctx.font = `800 36px ${SANS}`;
    const tw = ctx.measureText(label).width;
    ctx.fillStyle = 'rgba(255,253,248,0.94)';
    rr(ctx, px + 32, py + 32, tw + 72, 76, 38);
    ctx.fill();
    ctx.fillStyle = STATUSES[plant.status].color;
    ctx.textBaseline = 'middle';
    ctx.fillText(label, px + 68, py + 72);
  }
  ctx.textBaseline = 'alphabetic';

  // price pill on the photo, bottom-right
  const priceText = plant.price && plant.status !== 'sold' ? money(plant.price) : '';
  if (priceText) {
    ctx.font = `800 52px ${SANS}`;
    const tw = ctx.measureText(priceText).width;
    ctx.fillStyle = C.green;
    rr(ctx, px + pw - tw - 92, py + ph - 116, tw + 64, 88, 44);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.textBaseline = 'middle';
    ctx.fillText(priceText, px + pw - tw - 60, py + ph - 70);
    ctx.textBaseline = 'alphabetic';
  }

  // name, up to 2 lines
  let y = py + ph + 30;
  ctx.font = `700 58px ${SERIF}`;
  ctx.fillStyle = C.ink;
  for (const line of wrap(ctx, plant.name || 'Растение', pw, 2)) {
    y += 66;
    ctx.fillText(line, px, y);
  }

  // subtitle
  const sub = [plant.species, plant.color].filter(Boolean).join(' · ');
  if (sub) {
    y += 50;
    ctx.font = `600 30px ${SANS}`;
    ctx.fillStyle = C.muted;
    ctx.fillText(fit(ctx, sub, pw), px, y);
  }

  // trait chips, max 2 rows
  const chips = [
    ...(plant.chars || []).filter((ch) => ch.k && ch.v).map((ch) => `${ch.k}: ${ch.v}`),
    plant.method && plant.method !== 'Первородка' ? `Из: ${plant.method.toLowerCase()}` : '',
  ].filter(Boolean);
  y += 34;
  ctx.font = `600 27px ${SANS}`;
  let x = px;
  let row = 0;
  for (const t of chips) {
    const w = Math.min(ctx.measureText(t).width + 44, pw);
    if (x + w > px + pw) { row += 1; x = px; }
    if (row > 1) break;
    const cy = y + row * 64;
    ctx.fillStyle = C.chip;
    rr(ctx, x, cy, w, 52, 26);
    ctx.fill();
    ctx.fillStyle = C.ink;
    ctx.textBaseline = 'middle';
    ctx.fillText(fit(ctx, t, w - 44), x + 22, cy + 27);
    ctx.textBaseline = 'alphabetic';
    x += w + 12;
  }

  // footer
  ctx.strokeStyle = C.line;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(px, H - 104);
  ctx.lineTo(px + pw, H - 104);
  ctx.stroke();
  ctx.font = `600 27px ${SANS}`;
  ctx.fillStyle = C.muted;
  const lineage = parent ? `Детка от «${parent.name}»` : plant.method === 'Первородка' ? 'Первородка' : '';
  if (lineage) ctx.fillText(fit(ctx, lineage, pw - 340), px, H - 52);
  ctx.font = `700 32px ${SERIF}`;
  const brandW = ctx.measureText('ЗАМИОмания').width;
  leaf(ctx, px + pw - brandW - 26, H - 62, 15, C.green);
  ctx.fillStyle = C.green;
  ctx.textAlign = 'right';
  ctx.fillText('ЗАМИОмания', px + pw, H - 50);
  ctx.textAlign = 'left';

  return await new Promise((resolve) => c.toBlob(resolve, 'image/jpeg', 0.9));
}
