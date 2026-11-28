// Family tree, watering list, settings.
import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  db, STATUSES, byId, ancestors, childrenOf, descendantCount, depthBelow, careList, addEntry,
  exportBackup, importBackup, wipeAll, today,
} from './db.js';
import { Icon, Photo, TopBar, Loading, money, plural, fmtDate, go, getCurrency, shareOrDownload } from './ui.jsx';
import { seedDemo } from './demo.js';

// ---------- Древо ----------
export function TreeView({ id }) {
  const plants = useLiveQuery(() => db.plants.toArray(), []);
  if (!plants) return <Loading />;
  const map = byId(plants);
  const cur = map.get(id);
  if (!cur) return <><TopBar title="Древо" /><p className="muted">Растение не найдено.</p></>;
  const root = ancestors(map, cur)[0] || cur;
  const count = descendantCount(plants, root.id) + 1;
  const gens = depthBelow(plants, root.id) + 1;
  return (
    <>
      <TopBar title="Древо" />
      <div className="tree-head">
        <div className="eyebrow">Родословная</div>
        <h1 className="pname">{root.name}</h1>
        <div className="meta">{count} {plural(count, 'растение', 'растения', 'растений')} · {gens} {plural(gens, 'поколение', 'поколения', 'поколений')}</div>
      </div>
      <ul className="tree"><Node p={root} plants={plants} cur={id} /></ul>
    </>
  );
}

function Node({ p, plants, cur }) {
  const kids = childrenOf(plants, p.id);
  const s = STATUSES[p.status] || STATUSES.growing;
  return (
    <li>
      <a className={'tnode' + (p.id === cur ? ' cur' : '')} href={'#/p/' + p.id}>
        <div className="tthumb"><Photo id={p.photoId} /></div>
        <div className="tinfo">
          <b>{p.name}</b>
          <span className="meta"><i className="dot" style={{ background: s.color }} />{s.label} · #{p.code}{p.method ? ' · ' + p.method : ''}</span>
        </div>
        {p.price && p.status !== 'sold' ? <span className="tprice">{money(p.price)}</span> : null}
      </a>
      {kids.length > 0 && <ul>{kids.map((k) => <Node key={k.id} p={k} plants={plants} cur={cur} />)}</ul>}
    </li>
  );
}

// ---------- Уход ----------
export function Care() {
  const plants = useLiveQuery(() => db.plants.toArray(), []);
  const entries = useLiveQuery(() => db.entries.toArray(), []);
  const [busy, setBusy] = useState(false);
  if (!plants || !entries) return <Loading />;
  const list = careList(plants, entries);
  const due = list.filter((c) => c.left <= 0);
  const soon = list.filter((c) => c.left > 0);
  async function waterAll() {
    setBusy(true);
    for (const c of due) await addEntry(c.plant.id, { kind: 'water', date: today() });
    setBusy(false);
  }
  return (
    <>
      <TopBar title="Уход" back={false} />
      {list.length === 0 ? (
        <div className="empty small">
          <div className="empty-art"><Icon name="drop" size={44} stroke={1.4} /></div>
          <h2>График полива</h2>
          <p>Откройте растение → «Изменить» → впишите «Полив, раз в … дней». Здесь появится список, кого пора полить сегодня.</p>
        </div>
      ) : (
        <>
          <div className="block-head">
            <h2>Пора полить{due.length ? ` · ${due.length}` : ''}</h2>
            {due.length > 1 && <button className="link" disabled={busy} onClick={waterAll}>Полил всех</button>}
          </div>
          {due.length ? due.map((c) => <CareRow key={c.plant.id} c={c} />) : <p className="muted">Все политы 🌿</p>}
          {soon.length > 0 && (
            <>
              <div className="block-head"><h2>Скоро</h2></div>
              {soon.map((c) => <CareRow key={c.plant.id} c={c} />)}
            </>
          )}
        </>
      )}
    </>
  );
}

function CareRow({ c }) {
  const [done, setDone] = useState(false);
  const p = c.plant;
  const d = (n) => `${n} ${plural(n, 'день', 'дня', 'дней')}`;
  const text = c.lastDate == null ? 'ещё не поливали'
    : c.left === 0 ? 'сегодня'
      : c.left < 0 ? `просрочено на ${d(-c.left)}` : `через ${d(c.left)}`;
  return (
    <div className="care-row">
      <a href={'#/p/' + p.id} className="tthumb"><Photo id={p.photoId} /></a>
      <a href={'#/p/' + p.id} className="tinfo">
        <b>{p.name}</b>
        <span className={'meta' + (c.left < 0 ? ' warn' : '')}>{text} · раз в {p.waterEvery} дн.</span>
      </a>
      {c.left <= 0 && (
        <button className="btn primary sm" disabled={done}
          onClick={async () => { setDone(true); await addEntry(p.id, { kind: 'water', date: today() }); }}>
          <Icon name="drop" size={16} /> Полил
        </button>
      )}
    </div>
  );
}

// ---------- Настройки ----------
const CURRENCIES = ['₽', '₴', '₸', 'Br', '$', '€'];

export function Settings() {
  const counts = useLiveQuery(async () => ({ plants: await db.plants.count(), photos: await db.photos.count() }), []);
  const [est, setEst] = useState(null);
  const [persisted, setPersisted] = useState(null);
  const [cur, setCur] = useState(getCurrency());
  const [busy, setBusy] = useState('');
  const [last, setLast] = useState(() => { try { return localStorage.getItem('lastBackup'); } catch { return null; } });

  useEffect(() => {
    navigator.storage?.estimate?.().then(setEst).catch(() => {});
    navigator.storage?.persisted?.().then(setPersisted).catch(() => {});
  }, [counts]);

  function pickCurrency(c) {
    setCur(c);
    try { localStorage.setItem('currency', c); } catch { /* private mode */ }
  }
  async function doExport() {
    setBusy('exp');
    try {
      const blob = await exportBackup();
      await shareOrDownload(blob, `drevo-cvetov-${today()}.json`, 'Копия «Древа цветов»');
      try { localStorage.setItem('lastBackup', today()); } catch { /* ignore */ }
      setLast(today());
    } catch (e) { alert('Не получилось: ' + e.message); }
    setBusy('');
  }
  async function doImport(e) {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    if (!confirm('Заменить все текущие растения данными из копии?')) return;
    setBusy('imp');
    try { await importBackup(f); alert('Готово! Коллекция восстановлена.'); go('/'); } catch (err) { alert('Не получилось: ' + err.message); }
    setBusy('');
  }
  async function doWipe() {
    if (!confirm('Удалить ВСЕ растения, фото и записи с этого телефона?')) return;
    if (!confirm('Точно? Без резервной копии вернуть будет нельзя.')) return;
    await wipeAll();
    go('/');
  }
  async function askPersist() {
    const ok = await navigator.storage?.persist?.();
    setPersisted(!!ok);
    if (!ok) alert('Браузер пока не разрешил. Установите приложение на главный экран — тогда данные защищены надёжнее.');
  }

  const mb = est?.usage ? (est.usage / 1048576).toFixed(1) : null;
  return (
    <>
      <TopBar title="Настройки" />

      <a className="banner" href="#/help">
        <Icon name="help" />
        <span>Как пользоваться приложением</span>
        <Icon name="chev" size={18} />
      </a>
      <a className="banner" href="#/share">
        <Icon name="share" />
        <span>Витрина — ссылка на коллекцию для других людей</span>
        <Icon name="chev" size={18} />
      </a>

      <section className="panel">
        <h3>Резервная копия</h3>
        <p className="muted">Все растения и фото хранятся только на этом телефоне. Раз в неделю сохраняйте копию — например, отправьте её себе в Telegram («Избранное»). С копией можно перенести коллекцию на новый телефон.</p>
        <p className="small">{last ? `Последняя копия: ${fmtDate(last)}` : 'Копий ещё не было'}</p>
        <div className="row gap wrap">
          <button className="btn primary" onClick={doExport} disabled={!!busy}><Icon name="download" size={18} /> {busy === 'exp' ? 'Собираю…' : 'Сохранить копию'}</button>
          <label className="btn ghost">
            {busy === 'imp' ? 'Восстанавливаю…' : 'Восстановить из копии'}
            <input className="sr" type="file" accept="application/json,.json" onChange={doImport} />
          </label>
        </div>
      </section>

      <section className="panel">
        <h3>Валюта</h3>
        <div className="chips wrap">
          {CURRENCIES.map((c) => <button key={c} className={'chip' + (cur === c ? ' on' : '')} onClick={() => pickCurrency(c)}>{c}</button>)}
        </div>
      </section>

      <section className="panel">
        <h3>Установить на телефон</h3>
        <p><b>iPhone:</b> откройте ссылку в <b>Safari</b> → кнопка «Поделиться» (квадрат со стрелкой) → «На экран «Домой»» → «Добавить».</p>
        <p><b>Android:</b> откройте в <b>Chrome</b> → меню ⋮ → «Добавить на главный экран» или «Установить приложение».</p>
        <p className="muted small">После этого «Древо» открывается с иконки, на весь экран и работает без интернета.</p>
      </section>

      <section className="panel">
        <h3>Память</h3>
        <p className="small">{counts ? `${counts.plants} ${plural(counts.plants, 'растение', 'растения', 'растений')}, ${counts.photos} фото` : '…'}{mb ? ` · занято ${mb} МБ` : ''}</p>
        {persisted === false && <button className="btn ghost sm" onClick={askPersist}><Icon name="shield" size={16} /> Защитить данные от очистки</button>}
        {persisted && <p className="small ok">✓ Данные защищены от автоочистки браузером</p>}
      </section>

      <section className="panel">
        <h3>Пример</h3>
        <p className="muted small">Добавит несколько растений с детками, чтобы посмотреть, как всё работает. Потом их можно удалить.</p>
        <button className="btn ghost sm" disabled={busy === 'demo'} onClick={async () => { setBusy('demo'); await seedDemo(); setBusy(''); go('/'); }}>
          {busy === 'demo' ? 'Заполняю…' : 'Добавить пример'}
        </button>
      </section>

      <button className="danger-link" onClick={doWipe}><Icon name="trash" size={18} /> Удалить всё</button>
      <p className="muted small center">Древо цветов · версия 0.3</p>
    </>
  );
}
