// All data lives on the phone (IndexedDB). Photos are stored as separate records
// so lists stay fast; plants and diary entries point to them by id.
import Dexie from 'dexie';
import { compress, blobToDataURL, dataURLToBlob } from './images.js';

export const db = new Dexie('drevo-cvetov');
db.version(1).stores({
  plants: 'id, parentId, status, updatedAt',
  entries: 'id, plantId, date',
  photos: 'id',
  meta: 'key',
});

export const STATUSES = {
  growing: { label: 'Растёт', color: '#4f8a57' },
  rooting: { label: 'Укореняется', color: '#b08a3e' },
  forsale: { label: 'В продаже', color: '#2f7aa0' },
  reserved: { label: 'Бронь', color: '#8a5aa8' },
  sold: { label: 'Продано', color: '#8f8f84' },
  keep: { label: 'Себе', color: '#c46b4a' },
  lost: { label: 'Погибло', color: '#a5584a' },
};

export const METHODS = ['Первородка', 'Детка', 'Лист', 'Черенок', 'Деление', 'Клубень', 'Семена', 'Куплено'];

export const ENTRY_KINDS = {
  photo: { icon: '📷', label: 'Фото' },
  note: { icon: '📝', label: 'Заметка' },
  water: { icon: '💧', label: 'Полив' },
  feed: { icon: '🌱', label: 'Подкормка' },
  repot: { icon: '🪴', label: 'Пересадка' },
  leaf: { icon: '🍃', label: 'Новый лист' },
  root: { icon: '🌿', label: 'Корни' },
  treat: { icon: '🧴', label: 'Обработка' },
};

export const CHAR_SUGGEST = ['Высота', 'Кол-во листьев', 'Горшок', 'Возраст', 'Вариегатность', 'Корни', 'Сорт'];
export const COLOR_SUGGEST = ['Зелёный', 'Тёмно-зелёный', 'Чёрный', 'Вариегатный', 'Жёлто-зелёный', 'Белый', 'Розовый'];

export function uid() {
  if (globalThis.crypto?.randomUUID) return crypto.randomUUID();
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
}

// local date as YYYY-MM-DD (not UTC, so late evening is still "today")
export function isoDay(d = new Date()) {
  const x = new Date(d);
  x.setMinutes(x.getMinutes() - x.getTimezoneOffset());
  return x.toISOString().slice(0, 10);
}
export const today = () => isoDay();
export function daysBetween(a, b) {
  const p = (s) => { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d); };
  return Math.round((p(b) - p(a)) / 86400000);
}

export const emptyPlant = () => ({
  name: '', species: '', parentId: null, method: 'Первородка', date: today(), status: 'growing',
  price: '', color: '', chars: [], description: '', waterEvery: '', sale: null, photoId: null,
});

export async function savePhoto(blob) {
  const [full, thumb] = await Promise.all([compress(blob, 1600, 0.85), compress(blob, 480, 0.8)]);
  const id = uid();
  await db.photos.put({ id, full, thumb });
  return id;
}

async function dropPhotoIfUnused(photoId) {
  if (!photoId) return;
  const inPlants = await db.plants.filter((p) => p.photoId === photoId).count();
  const inEntries = await db.entries.filter((e) => e.photoId === photoId).count();
  if (!inPlants && !inEntries) await db.photos.delete(photoId);
}

async function nextCode() {
  const m = await db.meta.get('nextCode');
  const n = m?.value ?? 1;
  await db.meta.put({ key: 'nextCode', value: n + 1 });
  return n;
}

export async function createPlant(data, file) {
  const photoId = file ? await savePhoto(file) : null;
  const code = await nextCode();
  const now = Date.now();
  const plant = { ...emptyPlant(), ...data, id: uid(), code, photoId, createdAt: now, updatedAt: now };
  await db.plants.put(plant);
  if (photoId) {
    await db.entries.put({ id: uid(), plantId: plant.id, date: plant.date || today(), kind: 'photo', text: 'Первое фото', photoId, createdAt: now });
  }
  return plant.id;
}

export async function updatePlant(id, data, file) {
  const patch = { ...data, updatedAt: Date.now() };
  if (file) {
    patch.photoId = await savePhoto(file);
    // a new main photo also goes into the diary, so growth history keeps it
    await db.entries.put({ id: uid(), plantId: id, date: today(), kind: 'photo', text: '', photoId: patch.photoId, createdAt: Date.now() });
  }
  await db.plants.update(id, patch);
}

export async function setCover(plantId, photoId) {
  await db.plants.update(plantId, { photoId, updatedAt: Date.now() });
}

export async function addEntry(plantId, { kind = 'note', text = '', date = today() }, file) {
  const photoId = file ? await savePhoto(file) : null;
  const e = { id: uid(), plantId, kind, text, date, photoId, createdAt: Date.now() };
  await db.entries.put(e);
  const p = await db.plants.get(plantId);
  await db.plants.update(plantId, { updatedAt: Date.now(), ...(photoId && !p?.photoId ? { photoId } : {}) });
  return e;
}

export async function deleteEntry(entry) {
  await db.entries.delete(entry.id);
  await dropPhotoIfUnused(entry.photoId);
}

// Children move up to the deleted plant's parent, so the family tree stays whole.
export async function deletePlant(id) {
  const p = await db.plants.get(id);
  if (!p) return;
  const kids = await db.plants.where('parentId').equals(id).toArray();
  for (const k of kids) await db.plants.update(k.id, { parentId: p.parentId ?? null });
  const entries = await db.entries.where('plantId').equals(id).toArray();
  await db.entries.bulkDelete(entries.map((e) => e.id));
  await db.plants.delete(id);
  for (const photoId of new Set([p.photoId, ...entries.map((e) => e.photoId)])) await dropPhotoIfUnused(photoId);
}

// ---- family tree helpers (work on an array of all plants) ----
export const byId = (plants) => new Map(plants.map((p) => [p.id, p]));

export function ancestors(map, p) {
  const out = [];
  const seen = new Set([p.id]);
  let cur = p;
  while (cur?.parentId && map.has(cur.parentId) && !seen.has(cur.parentId)) {
    seen.add(cur.parentId);
    cur = map.get(cur.parentId);
    out.unshift(cur);
  }
  return out;
}

export const childrenOf = (plants, id) => plants.filter((p) => p.parentId === id).sort((a, b) => a.code - b.code);

export function descendantIds(plants, id) {
  const out = [];
  const stack = [id];
  const seen = new Set([id]);
  while (stack.length) {
    const x = stack.pop();
    for (const p of plants) {
      if (p.parentId === x && !seen.has(p.id)) { seen.add(p.id); out.push(p.id); stack.push(p.id); }
    }
  }
  return out;
}
export const descendantCount = (plants, id) => descendantIds(plants, id).length;

export function depthBelow(plants, id) {
  const kids = plants.filter((p) => p.parentId === id);
  return kids.length ? 1 + Math.max(...kids.map((k) => depthBelow(plants, k.id))) : 0;
}

// ---- watering ----
export function careList(plants, entries) {
  const last = new Map();
  for (const e of entries) {
    if (e.kind !== 'water') continue;
    const d = last.get(e.plantId);
    if (!d || e.date > d) last.set(e.plantId, e.date);
  }
  const t = today();
  return plants
    .filter((p) => Number(p.waterEvery) > 0 && !['sold', 'lost'].includes(p.status))
    .map((p) => {
      const lastDate = last.get(p.id) || null;
      const left = lastDate ? Number(p.waterEvery) - daysBetween(lastDate, t) : 0;
      return { plant: p, lastDate, left };
    })
    .sort((a, b) => a.left - b.left);
}

// ---- backup: one JSON file with everything, photos included ----
export async function exportBackup() {
  const [plants, entries, photos, allMeta] = await Promise.all([
    db.plants.toArray(), db.entries.toArray(), db.photos.toArray(), db.meta.toArray(),
  ]);
  const meta = allMeta.filter((m) => m.key !== 'ghToken'); // the GitHub key never goes into a backup file
  const ph = [];
  for (const p of photos) ph.push({ id: p.id, full: await blobToDataURL(p.full), thumb: await blobToDataURL(p.thumb) });
  const data = { app: 'drevo-cvetov', version: 1, exportedAt: new Date().toISOString(), plants, entries, meta, photos: ph };
  return new Blob([JSON.stringify(data)], { type: 'application/json' });
}

export async function importBackup(file) {
  let data;
  try { data = JSON.parse(await file.text()); } catch { throw new Error('Файл повреждён или это не копия'); }
  if (data?.app !== 'drevo-cvetov') throw new Error('Это не файл копии «Древа цветов»');
  const photos = [];
  for (const p of data.photos || []) photos.push({ id: p.id, full: await dataURLToBlob(p.full), thumb: await dataURLToBlob(p.thumb) });
  const token = await db.meta.get('ghToken');
  await db.transaction('rw', db.plants, db.entries, db.photos, db.meta, async () => {
    await Promise.all([db.plants.clear(), db.entries.clear(), db.photos.clear(), db.meta.clear()]);
    await db.plants.bulkPut(data.plants || []);
    await db.entries.bulkPut(data.entries || []);
    await db.photos.bulkPut(photos);
    await db.meta.bulkPut((data.meta || []).filter((m) => m.key !== 'ghToken'));
    if (token) await db.meta.put(token);
  });
}

export async function wipeAll() {
  await Promise.all([db.plants.clear(), db.entries.clear(), db.photos.clear(), db.meta.clear()]);
}
