import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, STATUSES, careList, descendantCount, daysBetween, today } from './db.js';
import { Icon, PlantCard, Loading, money, plural } from './ui.jsx';
import { seedDemo } from './demo.js';

function lastBackup() {
  try { return localStorage.getItem('lastBackup'); } catch { return null; }
}

export default function Home() {
  const plants = useLiveQuery(() => db.plants.toArray(), []);
  const entries = useLiveQuery(() => db.entries.toArray(), []);
  const [q, setQ] = useState('');
  const [view, setView] = useState('roots');
  const [status, setStatus] = useState('all');
  const share = useLiveQuery(() => db.meta.get('share').then((m) => m?.value || null), []);
  if (!plants || !entries) return <Loading />;
  const shareStale = share?.publishedAt && plants.some((p) => p.updatedAt > share.publishedAt);

  const ids = new Set(plants.map((p) => p.id));
  const alive = plants.filter((p) => !['sold', 'lost'].includes(p.status));
  const forSale = plants.filter((p) => p.status === 'forsale');
  const forSaleSum = forSale.reduce((s, p) => s + (Number(p.price) || 0), 0);
  const sold = plants.filter((p) => p.status === 'sold');
  const income = sold.reduce((s, p) => s + (Number(p.sale?.price ?? p.price) || 0), 0);
  const due = careList(plants, entries).filter((c) => c.left <= 0).length;
  const backup = lastBackup();
  const needBackup = plants.length >= 3 && (!backup || daysBetween(backup, today()) >= 14);

  const needle = q.trim().toLowerCase();
  let list = plants;
  if (needle) {
    list = list.filter((p) =>
      [p.name, p.species, p.color, p.description, '#' + p.code, ...(p.chars || []).map((c) => c.v)]
        .join(' ').toLowerCase().includes(needle));
  } else if (view === 'roots') {
    list = list.filter((p) => !p.parentId || !ids.has(p.parentId));
  }
  if (status !== 'all') list = list.filter((p) => p.status === status);
  list = [...list].sort(view === 'roots' && !needle ? (a, b) => a.code - b.code : (a, b) => b.updatedAt - a.updatedAt);
  const usedStatuses = Object.keys(STATUSES).filter((k) => plants.some((p) => p.status === k));

  return (
    <>
      <header className="home-top">
        <div>
          <div className="eyebrow">{new Date().toLocaleDateString('ru-RU', { weekday: 'long', day: 'numeric', month: 'long' })}</div>
          <h1 className="brand">Древо цветов</h1>
        </div>
        <div className="row gap">
          <a className="iconbtn" href="#/share" aria-label="Витрина для покупателей"><Icon name="share" /></a>
          <a className="iconbtn" href="#/help" aria-label="Как пользоваться"><Icon name="help" /></a>
          <a className="iconbtn" href="#/settings" aria-label="Настройки"><Icon name="gear" /></a>
        </div>
      </header>

      {plants.length === 0 ? <Empty /> : (
        <>
          <div className="stats">
            <div className="stat"><b>{alive.length}</b><span>{plural(alive.length, 'растение', 'растения', 'растений')}</span></div>
            <div className="stat"><b>{forSale.length}</b><span>в продаже{forSaleSum ? ' · ' + money(forSaleSum) : ''}</span></div>
            <div className="stat"><b>{money(income)}</b><span>выручка · {sold.length} {plural(sold.length, 'продажа', 'продажи', 'продаж')}</span></div>
          </div>

          {due > 0 && (
            <a className="banner" href="#/care">
              <Icon name="drop" />
              <span>Пора полить: <b>{due}</b> {plural(due, 'растение', 'растения', 'растений')}</span>
              <Icon name="chev" size={18} />
            </a>
          )}
          {shareStale && (
            <a className="banner" href="#/share">
              <Icon name="share" />
              <span>Есть изменения — <b>обновите витрину</b>, чтобы их увидели люди</span>
              <Icon name="chev" size={18} />
            </a>
          )}
          {needBackup && (
            <a className="banner warn" href="#/settings">
              <Icon name="shield" />
              <span>{backup ? 'Давно не было резервной копии' : 'Сделайте резервную копию коллекции'}</span>
              <Icon name="chev" size={18} />
            </a>
          )}

          <div className="search">
            <Icon name="search" size={18} />
            <input type="search" placeholder="Поиск: название, сорт, номер #12" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>

          {!needle && (
            <div className="seg">
              <button className={view === 'roots' ? 'on' : ''} onClick={() => setView('roots')}>Первородки</button>
              <button className={view === 'all' ? 'on' : ''} onClick={() => setView('all')}>Все растения</button>
            </div>
          )}

          {usedStatuses.length > 1 && (
            <div className="chips">
              <button className={'chip' + (status === 'all' ? ' on' : '')} onClick={() => setStatus('all')}>Все</button>
              {usedStatuses.map((k) => (
                <button key={k} className={'chip' + (status === k ? ' on' : '')} onClick={() => setStatus(k)}>{STATUSES[k].label}</button>
              ))}
            </div>
          )}

          {list.length ? (
            <div className="grid">
              {list.map((p) => <PlantCard key={p.id} plant={p} kids={descendantCount(plants, p.id)} />)}
            </div>
          ) : <p className="muted center">Ничего не нашлось</p>}
        </>
      )}
    </>
  );
}

function Empty() {
  const [busy, setBusy] = useState(false);
  return (
    <div className="empty">
      <div className="empty-art"><Icon name="leaf" size={54} stroke={1.3} /></div>
      <h2>Здесь вырастет ваша коллекция</h2>
      <p>Добавьте первое растение — первородку: фото, описание, цена. Потом к нему добавляются детки и ветки, и видно всю родословную.</p>
      <a className="btn primary" href="#/new">Добавить первородку</a>
      <button className="btn ghost" disabled={busy} onClick={async () => { setBusy(true); await seedDemo(); setBusy(false); }}>
        {busy ? 'Заполняю…' : 'Посмотреть на примере'}
      </button>
    </div>
  );
}
