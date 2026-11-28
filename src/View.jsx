// View-only showcase (#/v...): what other people see by the shared link.
// Reads the published snapshot from the drevo-share site; nothing here can change anything.
import { useEffect, useState } from 'react';
import { STATUSES, ENTRY_KINDS, byId, ancestors, childrenOf, descendantCount, depthBelow, daysBetween } from './db.js';
import { Icon, StatusBadge, Loading, money, plural, fmtDate } from './ui.jsx';
import { SHARE_BASE } from './config.js';

let cache = null;
function loadShare() {
  if (!cache) {
    cache = fetch(`${SHARE_BASE}data.json?t=${Date.now()}`, { cache: 'no-store' })
      .then((r) => { if (!r.ok) throw new Error('not found'); return r.json(); })
      .catch((e) => { cache = null; throw e; });
  }
  return cache;
}

function useShare() {
  const [st, setSt] = useState({ data: null, err: null });
  useEffect(() => {
    let alive = true;
    loadShare().then((d) => alive && setSt({ data: d, err: null })).catch((e) => alive && setSt({ data: null, err: e }));
    return () => { alive = false; };
  }, []);
  return st;
}

const purl = (id, size) => (id ? `${SHARE_BASE}${size}/${id}.jpg` : null);
const vBack = () => (history.length > 1 ? history.back() : (location.hash = '#/v'));

function RPhoto({ id, size = 't', onClick }) {
  const [bad, setBad] = useState(false);
  const src = purl(id, size);
  if (!src || bad) return <div className="ph-empty" onClick={onClick}><Icon name="leaf" size={34} stroke={1.4} /></div>;
  return <img className="photo" src={src} alt="" loading="lazy" draggable={false} onError={() => setBad(true)} onClick={onClick} />;
}

export function contactHref(c) {
  const s = (c || '').trim();
  if (!s) return null;
  if (/^https?:\/\//i.test(s)) return s;
  if (s.startsWith('@')) return 'https://t.me/' + s.slice(1);
  if (/^t\.me\//i.test(s)) return 'https://' + s;
  const digits = s.replace(/[^\d+]/g, '');
  if (digits.replace('+', '').length >= 7) return 'tel:' + digits;
  return null;
}

export default function ViewApp({ parts }) {
  const { data, err } = useShare();
  const block = (e) => e.preventDefault();
  let body;
  if (err) body = <ViewEmpty />;
  else if (!data) body = <Loading />;
  else if (data.closed || !data.plants?.length) body = <ViewEmpty />;
  else if (parts[0] === 'p') body = <VPlant key={parts[1]} data={data} id={parts[1]} />;
  else if (parts[0] === 'tree') body = <VTree data={data} id={parts[1]} />;
  else body = <VHome data={data} />;
  return (
    <div className="vmode" onContextMenu={block} onCopy={block} onCut={block} onDragStart={block}>
      {body}
      <p className="vfoot"><Icon name="leaf" size={14} /> Только просмотр · Древо цветов</p>
    </div>
  );
}

function ViewEmpty() {
  return (
    <div className="empty">
      <div className="empty-art"><Icon name="leaf" size={54} stroke={1.3} /></div>
      <h2>Витрина закрыта</h2>
      <p>Владелец коллекции пока не открыл её для просмотра. Загляните позже.</p>
    </div>
  );
}

function VCard({ p, kids, cur }) {
  return (
    <a className="pcard" href={'#/v/p/' + p.id}>
      <div className="ph"><RPhoto id={p.photo} /><StatusBadge status={p.status} /></div>
      <div className="body">
        <h3>{p.name || 'Без названия'}</h3>
        <div className="meta">#{p.code}{kids ? ` · ${kids} ${plural(kids, 'потомок', 'потомка', 'потомков')}` : ''}</div>
        {p.price && p.status !== 'sold' ? <div className="price">{money(p.price, cur)}</div> : null}
      </div>
    </a>
  );
}

function VHome({ data }) {
  const [q, setQ] = useState('');
  const [view, setView] = useState('roots');
  const [status, setStatus] = useState('all');
  const plants = data.plants;
  const ids = new Set(plants.map((p) => p.id));
  const forSale = plants.filter((p) => p.status === 'forsale');
  const needle = q.trim().toLowerCase();
  let list = plants;
  if (needle) {
    list = list.filter((p) => [p.name, p.species, p.color, p.description, '#' + p.code, ...(p.chars || []).map((c) => c.v)].join(' ').toLowerCase().includes(needle));
  } else if (view === 'roots') {
    list = list.filter((p) => !p.parentId || !ids.has(p.parentId));
  }
  if (status !== 'all') list = list.filter((p) => p.status === status);
  const used = Object.keys(STATUSES).filter((k) => plants.some((p) => p.status === k));
  const published = data.publishedAt ? new Date(data.publishedAt).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' }) : '';

  return (
    <>
      <header className="home-top">
        <div>
          <div className="eyebrow">Коллекция растений{published ? ` · обновлено ${published}` : ''}</div>
          <h1 className="brand">{data.title || 'Моя коллекция'}</h1>
        </div>
      </header>
      <div className="stats two-stats">
        <div className="stat"><b>{plants.length}</b><span>{plural(plants.length, 'растение', 'растения', 'растений')}</span></div>
        <div className="stat"><b>{forSale.length}</b><span>в продаже</span></div>
      </div>
      {contactHref(data.contact) && (
        <a className="banner" href={contactHref(data.contact)} target="_blank" rel="noreferrer">
          <Icon name="share" />
          <span>Понравилось растение? <b>Напишите продавцу</b></span>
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
      {used.length > 1 && (
        <div className="chips">
          <button className={'chip' + (status === 'all' ? ' on' : '')} onClick={() => setStatus('all')}>Все</button>
          {used.map((k) => <button key={k} className={'chip' + (status === k ? ' on' : '')} onClick={() => setStatus(k)}>{STATUSES[k].label}</button>)}
        </div>
      )}
      {list.length
        ? <div className="grid">{list.map((p) => <VCard key={p.id} p={p} kids={descendantCount(plants, p.id)} cur={data.currency} />)}</div>
        : <p className="muted center">Ничего не нашлось</p>}
    </>
  );
}

function VPlant({ data, id }) {
  const [zoom, setZoom] = useState(null);
  const plants = data.plants;
  const plant = plants.find((p) => p.id === id);
  if (!plant) return <><header className="top"><button className="iconbtn" onClick={vBack}><Icon name="back" /></button><h2 className="top-title">Не найдено</h2></header><p className="muted">Этого растения больше нет в витрине.</p></>;
  const chain = ancestors(byId(plants), plant);
  const kids = childrenOf(plants, plant.id);
  const total = descendantCount(plants, plant.id);
  const entries = data.entries.filter((e) => e.plantId === id).sort((a, b) => b.date.localeCompare(a.date) || (b.createdAt || 0) - (a.createdAt || 0));
  const photos = entries.filter((e) => e.photo);
  const first = photos[photos.length - 1];
  const last = photos[0];
  const facts = [
    ['Вид / сорт', plant.species], ['Цвет', plant.color], ['Как получен', plant.method], ['Дата появления', fmtDate(plant.date)],
    ...(plant.chars || []).map((c) => [c.k, c.v]),
  ].filter(([k, v]) => k && v);

  return (
    <div className="plant">
      <div className="hero">
        <RPhoto id={plant.photo} size="p" onClick={() => plant.photo && setZoom(plant.photo)} />
        <div className="hero-bar">
          <button className="iconbtn glass" onClick={vBack} aria-label="Назад"><Icon name="back" /></button>
        </div>
      </div>
      <section className="sheet">
        {chain.length > 0 && (
          <nav className="crumbs">{chain.map((a) => <a key={a.id} href={'#/v/p/' + a.id}>{a.name}</a>)}<span>#{plant.code}</span></nav>
        )}
        <div className="title-row">
          <div>
            <h1 className="pname">{plant.name}</h1>
            <div className="meta">#{plant.code}{plant.species ? ' · ' + plant.species : ''}</div>
          </div>
          {plant.price && plant.status !== 'sold' ? <div className="big-price">{money(plant.price, data.currency)}</div> : null}
        </div>
        <div className="row gap">
          <StatusBadge status={plant.status} />
          {total > 0 && <span className="pill">{total} {plural(total, 'потомок', 'потомка', 'потомков')}</span>}
        </div>
        <div className="actions two-act">
          <a className="act" href={'#/v/tree/' + plant.id}><Icon name="tree" /><span>Древо</span></a>
          {contactHref(data.contact)
            ? <a className="act" href={contactHref(data.contact)} target="_blank" rel="noreferrer"><Icon name="share" /><span>Спросить</span></a>
            : <span />}
        </div>
        {facts.length > 0 && <div className="facts">{facts.map(([k, v], i) => <div key={i} className="fact"><span>{k}</span><b>{v}</b></div>)}</div>}
        {plant.description && <p className="desc">{plant.description}</p>}
      </section>

      {kids.length > 0 && (
        <section className="block">
          <div className="block-head"><h2>Детки и ветки</h2></div>
          <div className="grid">{kids.map((k) => <VCard key={k.id} p={k} kids={descendantCount(plants, k.id)} cur={data.currency} />)}</div>
        </section>
      )}

      {entries.length > 0 && (
        <section className="block">
          <div className="block-head"><h2>Дневник роста</h2></div>
          {first && last && first.photo !== last.photo && (
            <div className="compare">
              <figure><RPhoto id={first.photo} /><figcaption>Было · {fmtDate(first.date, true)}</figcaption></figure>
              <figure><RPhoto id={last.photo} /><figcaption>Стало · {fmtDate(last.date, true)}</figcaption></figure>
              {daysBetween(first.date, last.date) > 0 && (
                <div className="compare-note">{daysBetween(first.date, last.date)} {plural(daysBetween(first.date, last.date), 'день', 'дня', 'дней')} роста</div>
              )}
            </div>
          )}
          <ol className="timeline">
            {entries.map((e) => {
              const k = ENTRY_KINDS[e.kind] || ENTRY_KINDS.note;
              return (
                <li className="tl" key={e.id}>
                  <div className="tl-dot">{k.icon}</div>
                  <div className="tl-body">
                    <div className="tl-head"><b>{k.label}</b><span>{fmtDate(e.date, true)}</span></div>
                    {e.text && <p>{e.text}</p>}
                    {e.photo && <div className="tl-photo" onClick={() => setZoom(e.photo)}><RPhoto id={e.photo} /></div>}
                  </div>
                </li>
              );
            })}
          </ol>
        </section>
      )}

      {zoom && (
        <div className="viewer" onClick={() => setZoom(null)}>
          <img src={purl(zoom, 'p')} alt="" draggable={false} />
          <div className="viewer-bar"><button className="btn glass sm"><Icon name="x" size={18} /> Закрыть</button></div>
        </div>
      )}
    </div>
  );
}

function VTree({ data, id }) {
  const plants = data.plants;
  const map = byId(plants);
  const cur = map.get(id);
  if (!cur) return <p className="muted">Растение не найдено.</p>;
  const root = ancestors(map, cur)[0] || cur;
  const count = descendantCount(plants, root.id) + 1;
  const gens = depthBelow(plants, root.id) + 1;
  const Node = ({ p }) => {
    const kids = childrenOf(plants, p.id);
    const s = STATUSES[p.status] || STATUSES.growing;
    return (
      <li>
        <a className={'tnode' + (p.id === id ? ' cur' : '')} href={'#/v/p/' + p.id}>
          <div className="tthumb"><RPhoto id={p.photo} /></div>
          <div className="tinfo">
            <b>{p.name}</b>
            <span className="meta"><i className="dot" style={{ background: s.color }} />{s.label} · #{p.code}{p.method ? ' · ' + p.method : ''}</span>
          </div>
          {p.price && p.status !== 'sold' ? <span className="tprice">{money(p.price, data.currency)}</span> : null}
        </a>
        {kids.length > 0 && <ul>{kids.map((k) => <Node key={k.id} p={k} />)}</ul>}
      </li>
    );
  };
  return (
    <>
      <header className="top"><button className="iconbtn" onClick={vBack} aria-label="Назад"><Icon name="back" /></button><h2 className="top-title">Древо</h2></header>
      <div className="tree-head">
        <div className="eyebrow">Родословная</div>
        <h1 className="pname">{root.name}</h1>
        <div className="meta">{count} {plural(count, 'растение', 'растения', 'растений')} · {gens} {plural(gens, 'поколение', 'поколения', 'поколений')}</div>
      </div>
      <ul className="tree"><Node p={root} /></ul>
    </>
  );
}
