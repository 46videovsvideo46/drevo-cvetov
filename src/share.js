// Publishing the showcase: a snapshot of the collection (no buyer data, no watering) +
// watermarked photos, written as ONE commit to the drevo-share repo via the GitHub API.
import { db } from './db.js';
import { decode, blobToDataURL } from './images.js';
import { getCurrency } from './ui.jsx';
import { GH_OWNER, GH_REPO, SHARE_BASE } from './config.js';

const API = `https://api.github.com/repos/${GH_OWNER}/${GH_REPO}`;

export async function getToken() {
  return (await db.meta.get('ghToken'))?.value || '';
}
export async function setToken(t) {
  if (t) await db.meta.put({ key: 'ghToken', value: t.trim() });
  else await db.meta.delete('ghToken');
}
export const defaultShare = () => ({ title: '', contact: '', showSold: true, publishedAt: null });
export async function getShareSettings() {
  return { ...defaultShare(), ...((await db.meta.get('share'))?.value || {}) };
}
export async function saveShareSettings(v) {
  await db.meta.put({ key: 'share', value: v });
}

async function gh(token, path, opts = {}) {
  const r = await fetch(API + path, {
    ...opts,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      ...(opts.body ? { 'Content-Type': 'application/json' } : {}),
    },
  });
  if (!r.ok) {
    let msg = '';
    try { msg = (await r.json()).message; } catch { /* no body */ }
    if (r.status === 401) throw new Error('Ключ GitHub не подходит или истёк. Вставьте новый ключ.');
    if (r.status === 403 || r.status === 404) {
      throw new Error(`У ключа нет доступа к хранилищу «${GH_REPO}». Нужен доступ к нему с правом Contents: Read and write.`);
    }
    throw new Error(`GitHub ответил ошибкой ${r.status}${msg ? ': ' + msg : ''}`);
  }
  return r.status === 204 ? null : r.json();
}

// photo with a watermark across the middle and in the corner (screenshots can't be blocked,
// so the mark is what keeps photos from being reposted as someone else's)
async function prepare(blob, max, mark) {
  const img = await decode(blob);
  const w0 = img.naturalWidth || img.width;
  const h0 = img.naturalHeight || img.height;
  const k = Math.min(1, max / Math.max(w0, h0));
  const c = document.createElement('canvas');
  c.width = Math.round(w0 * k);
  c.height = Math.round(h0 * k);
  const x = c.getContext('2d');
  x.drawImage(img, 0, 0, c.width, c.height);
  if (mark) {
    const s = Math.max(c.width, c.height);
    x.save();
    x.translate(c.width / 2, c.height / 2);
    x.rotate(-Math.PI / 7);
    x.font = `700 ${Math.round(s / 16)}px "Playfair Display", Georgia, serif`;
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.fillStyle = 'rgba(255,255,255,0.22)';
    x.strokeStyle = 'rgba(0,0,0,0.10)';
    x.lineWidth = Math.max(1, s / 600);
    x.strokeText(mark, 0, 0);
    x.fillText(mark, 0, 0);
    x.restore();
    x.font = `700 ${Math.round(s / 40)}px Manrope, sans-serif`;
    x.textAlign = 'right';
    x.textBaseline = 'bottom';
    x.shadowColor = 'rgba(0,0,0,0.5)';
    x.shadowBlur = s / 200;
    x.fillStyle = 'rgba(255,255,255,0.85)';
    x.fillText(mark, c.width - s / 50, c.height - s / 60);
  }
  return await new Promise((resolve) => c.toBlob(resolve, 'image/jpeg', 0.84));
}

const b64 = async (blob) => { const u = await blobToDataURL(blob); return u.slice(u.indexOf(',') + 1); };

async function pool(items, n, fn) {
  const queue = [...items];
  await Promise.all(Array.from({ length: Math.min(n, queue.length) }, async () => {
    while (queue.length) await fn(queue.shift());
  }));
}

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function indexHtml(title, desc, coverV) {
  return `<!doctype html>
<html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<meta property="og:type" content="website">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
${coverV ? `<meta property="og:image" content="${SHARE_BASE}cover.jpg?v=${coverV}">` : ''}
<meta http-equiv="refresh" content="0; url=../drevo-cvetov/#/v">
<script>location.replace('../drevo-cvetov/#/v')</script>
</head><body style="font-family:sans-serif;background:#f5f0e6;text-align:center;padding:40px"><a href="../drevo-cvetov/#/v">Открыть коллекцию</a></body></html>
`;
}

async function snapshot(settings) {
  const allPhotos = new Set(await db.photos.toCollection().primaryKeys());
  const has = (id) => (id && allPhotos.has(id) ? id : null);
  const plants = (await db.plants.toArray())
    .filter((p) => p.status !== 'lost' && (settings.showSold || p.status !== 'sold'))
    .sort((a, b) => a.code - b.code);
  const ids = new Set(plants.map((p) => p.id));
  const entries = (await db.entries.toArray()).filter((e) => ids.has(e.plantId) && e.kind !== 'water');
  const data = {
    v: 1,
    title: settings.title.trim(),
    contact: settings.contact.trim(),
    currency: getCurrency(),
    publishedAt: new Date().toISOString(),
    plants: plants.map((p) => ({
      id: p.id, code: p.code, name: p.name, species: p.species, parentId: ids.has(p.parentId) ? p.parentId : null,
      method: p.method, date: p.date, status: p.status, price: p.status === 'sold' ? '' : p.price, color: p.color,
      chars: p.chars || [], description: p.description, photo: has(p.photoId),
    })),
    entries: entries.map((e) => ({ id: e.id, plantId: e.plantId, date: e.date, kind: e.kind, text: e.text, photo: has(e.photoId), createdAt: e.createdAt })),
  };
  const photoIds = new Set([...data.plants.map((p) => p.photo), ...data.entries.map((e) => e.photo)].filter(Boolean));
  return { data, photoIds };
}

// onProgress(text) is called with human-readable steps
export async function publish(onProgress = () => {}, { close = false } = {}) {
  const token = await getToken();
  if (!token) throw new Error('Сначала вставьте ключ GitHub (шаг 1).');
  const settings = await getShareSettings();
  const { data, photoIds } = close
    ? { data: { v: 1, closed: true }, photoIds: new Set() }
    : await snapshot(settings);

  onProgress('Подключаюсь к GitHub…');
  const ref = await gh(token, '/git/ref/heads/main');
  const head = ref.object.sha;
  const commit = await gh(token, `/git/commits/${head}`);
  const tree = await gh(token, `/git/trees/${commit.tree.sha}?recursive=1`);
  const existing = new Set(tree.tree.filter((t) => t.type === 'blob').map((t) => t.path));

  const blob = async (content, encoding = 'base64') => (await gh(token, '/git/blobs', { method: 'POST', body: JSON.stringify({ content, encoding }) })).sha;
  const out = [];
  const file = (path, sha) => out.push({ path, mode: '100644', type: 'blob', sha });

  const mark = `Древо цветов${settings.title.trim() ? ' · ' + settings.title.trim() : ''}`;
  const want = new Set();
  for (const id of photoIds) { want.add(`p/${id}.jpg`); want.add(`t/${id}.jpg`); }
  const todo = [...photoIds].filter((id) => !existing.has(`p/${id}.jpg`) || !existing.has(`t/${id}.jpg`));
  let done = 0;
  onProgress(todo.length ? `Загружаю фото 0 из ${todo.length}…` : 'Фото уже загружены');
  await pool(todo, 3, async (id) => {
    const rec = await db.photos.get(id);
    const [full, thumb] = await Promise.all([prepare(rec.full, 1200, mark), prepare(rec.thumb, 480, '')]);
    file(`p/${id}.jpg`, await blob(await b64(full)));
    file(`t/${id}.jpg`, await blob(await b64(thumb)));
    done += 1;
    onProgress(`Загружаю фото ${done} из ${todo.length}…`);
  });
  for (const path of existing) {
    if ((path.startsWith('p/') || path.startsWith('t/')) && !want.has(path)) file(path, null);
  }

  onProgress('Сохраняю витрину…');
  let coverV = null;
  if (!close) {
    const coverPlant = data.plants.find((p) => p.photo && !p.parentId) || data.plants.find((p) => p.photo);
    if (coverPlant) {
      const rec = await db.photos.get(coverPlant.photo);
      file('cover.jpg', await blob(await b64(await prepare(rec.full, 1200, mark))));
      coverV = Date.now();
    }
  }
  const count = close ? 0 : data.plants.length;
  const forSale = close ? 0 : data.plants.filter((p) => p.status === 'forsale').length;
  const title = (!close && settings.title.trim()) || 'Коллекция растений';
  const desc = close ? 'Витрина закрыта' : `${count} растений · ${forSale} в продаже · фото, родословная, дневник роста`;
  file('data.json', await blob(JSON.stringify(data), 'utf-8'));
  file('index.html', await blob(indexHtml(title, desc, coverV), 'utf-8'));

  const newTree = await gh(token, '/git/trees', { method: 'POST', body: JSON.stringify({ base_tree: commit.tree.sha, tree: out }) });
  const newCommit = await gh(token, '/git/commits', {
    method: 'POST',
    body: JSON.stringify({ message: close ? 'Витрина закрыта' : `Витрина: ${count} растений`, tree: newTree.sha, parents: [head] }),
  });
  await gh(token, '/git/refs/heads/main', { method: 'PATCH', body: JSON.stringify({ sha: newCommit.sha }) });

  await saveShareSettings({ ...settings, publishedAt: close ? null : Date.now() });
  return { count };
}
