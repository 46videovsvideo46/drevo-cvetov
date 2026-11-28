import { useEffect, useState } from 'react';
import { db, STATUSES } from './db.js';

const PATHS = {
  back: 'M15 18l-6-6 6-6',
  chev: 'M9 18l6-6-6-6',
  plus: 'M12 5v14M5 12h14',
  edit: 'M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z',
  drop: 'M12 2.7l5.7 5.7a8 8 0 1 1-11.4 0Z',
  leaf: 'M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.5 19 2c1 2 2 4.2 2 8 0 5.5-4.8 10-10 10ZM2 21c0-3 1.9-5.4 5.1-6',
  gear: 'M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6',
  tree: 'M6 3v12M18 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM6 21a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM18 9a9 9 0 0 1-9 9',
  share: 'M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8M16 6l-4-4-4 4M12 2v13',
  download: 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3',
  camera: 'M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3zM12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
  trash: 'M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2',
  search: 'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM21 21l-4.3-4.3',
  card: 'M3 5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM9 10a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM21 15l-5-5L5 21',
  x: 'M18 6L6 18M6 6l12 12',
  star: 'M12 2l3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1z',
  help: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3M12 17h.01',
  shield:'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z',
};

export function Icon({ name, size = 22, stroke = 2 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  );
}

export function usePhotoUrl(photoId, size = 'thumb') {
  const [url, setUrl] = useState(null);
  useEffect(() => {
    let u = null;
    let alive = true;
    setUrl(null);
    if (photoId) {
      db.photos.get(photoId).then((p) => {
        if (alive && p?.[size]) { u = URL.createObjectURL(p[size]); setUrl(u); }
      });
    }
    return () => { alive = false; if (u) URL.revokeObjectURL(u); };
  }, [photoId, size]);
  return url;
}

export function Photo({ id, size = 'thumb', alt = '', onClick }) {
  const url = usePhotoUrl(id, size);
  if (!id) return <div className="ph-empty" onClick={onClick}><Icon name="leaf" size={34} stroke={1.4} /></div>;
  return url ? <img className="photo" src={url} alt={alt} onClick={onClick} /> : <div className="ph-empty ph-loading" />;
}

export function StatusBadge({ status }) {
  const s = STATUSES[status] || STATUSES.growing;
  return <span className="badge" style={{ '--c': s.color }}><i />{s.label}</span>;
}

export function getCurrency() {
  try { return localStorage.getItem('currency') || '₽'; } catch { return '₽'; }
}
export function money(v, cur = getCurrency()) {
  if (v === '' || v == null || isNaN(Number(v))) return '';
  return Number(v).toLocaleString('ru-RU') + ' ' + cur;
}
export function plural(n, one, few, many) {
  const a = Math.abs(n) % 100;
  const b = a % 10;
  if (b === 1 && a !== 11) return one;
  if (b >= 2 && b <= 4 && (a < 12 || a > 14)) return few;
  return many;
}
export function fmtDate(d, short = false) {
  if (!d) return '';
  const [y, m, dd] = d.split('-').map(Number);
  const date = new Date(y, m - 1, dd);
  const sameYear = y === new Date().getFullYear();
  return date.toLocaleDateString('ru-RU', short
    ? { day: 'numeric', month: 'short', ...(sameYear ? {} : { year: 'numeric' }) }
    : { day: 'numeric', month: 'long', year: 'numeric' });
}

export const go = (path) => { location.hash = path; };
export const goBack = () => (history.length > 1 ? history.back() : go('/'));

export function TopBar({ title, back = true, right }) {
  return (
    <header className="top">
      {back && <button className="iconbtn" onClick={goBack} aria-label="Назад"><Icon name="back" /></button>}
      <h2 className="top-title">{title}</h2>
      <div className="top-right">{right}</div>
    </header>
  );
}

export function PlantCard({ plant, kids = 0 }) {
  return (
    <a className="pcard" href={'#/p/' + plant.id}>
      <div className="ph">
        <Photo id={plant.photoId} alt={plant.name} />
        <StatusBadge status={plant.status} />
      </div>
      <div className="body">
        <h3>{plant.name || 'Без названия'}</h3>
        <div className="meta">#{plant.code}{kids ? ` · ${kids} ${plural(kids, 'потомок', 'потомка', 'потомков')}` : ''}</div>
        {plant.price && plant.status !== 'sold' ? <div className="price">{money(plant.price)}</div> : null}
      </div>
    </a>
  );
}

export function PhotoPick({ file, onFile, existingId, small }) {
  const [url, setUrl] = useState(null);
  useEffect(() => {
    if (!file) { setUrl(null); return undefined; }
    const u = URL.createObjectURL(file);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [file]);
  const existing = usePhotoUrl(file ? null : existingId, 'full');
  const shown = url || existing;
  return (
    <label className={'pick' + (small ? ' small' : '') + (shown ? ' has' : '')}>
      {shown
        ? <img src={shown} alt="" />
        : <div className="pick-empty"><Icon name="camera" size={small ? 22 : 34} stroke={1.6} /><span>{small ? 'Фото' : 'Добавить фото'}</span></div>}
      {shown && <span className="pick-change">Заменить</span>}
      <input className="sr" type="file" accept="image/*"
        onChange={(e) => { const f = e.target.files?.[0]; if (f) onFile(f); e.target.value = ''; }} />
    </label>
  );
}

export function Chips({ options, value, onChange }) {
  return (
    <div className="chips wrap">
      {options.map(([k, label]) => (
        <button type="button" key={k} className={'chip' + (value === k ? ' on' : '')} onClick={() => onChange(k)}>{label}</button>
      ))}
    </div>
  );
}

// Phones: system share sheet (Telegram, WhatsApp, "Save to Files"). Computers: plain download.
export async function shareOrDownload(blob, filename, title) {
  const file = new File([blob], filename, { type: blob.type });
  const touch = matchMedia('(pointer: coarse)').matches;
  if (touch && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title });
      return;
    } catch (e) {
      if (e.name === 'AbortError') return;
      // NotAllowedError etc. -> fall through to download
    }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

export const Loading = () => <div className="loading"><span /></div>;
