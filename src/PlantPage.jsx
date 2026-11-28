import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  db, ENTRY_KINDS, byId, ancestors, childrenOf, descendantCount, addEntry, deleteEntry, deletePlant,
  setCover, today, daysBetween,
} from './db.js';
import { Icon, Photo, PhotoPick, PlantCard, StatusBadge, TopBar, Loading, money, fmtDate, plural, goBack, usePhotoUrl, shareOrDownload } from './ui.jsx';
import { makeCard } from './card.js';

export default function PlantPage({ id }) {
  const plant = useLiveQuery(() => db.plants.get(id).then((p) => p ?? null), [id]);
  const plants = useLiveQuery(() => db.plants.toArray(), []);
  const entries = useLiveQuery(() => db.entries.where('plantId').equals(id).toArray(), [id]);
  const [viewer, setViewer] = useState(null);
  const [adding, setAdding] = useState(false);
  const [card, setCard] = useState(null);
  const [busy, setBusy] = useState(false);

  if (plant === undefined || !plants || !entries) return <Loading />;
  if (plant === null) return <><TopBar title="Не найдено" /><p className="muted">Это растение удалено.</p></>;

  const map = byId(plants);
  const chain = ancestors(map, plant);
  const parent = chain[chain.length - 1];
  const kids = childrenOf(plants, plant.id);
  const total = descendantCount(plants, plant.id);
  const sorted = [...entries].sort((a, b) => b.date.localeCompare(a.date) || (b.createdAt || 0) - (a.createdAt || 0));
  const photos = sorted.filter((e) => e.photoId);
  const first = photos[photos.length - 1];
  const last = photos[0];

  async function openCard() {
    setBusy(true);
    try { setCard(await makeCard(plant, parent)); } catch (e) { alert('Не получилось сделать карточку: ' + e.message); }
    setBusy(false);
  }
  async function onDelete() {
    const msg = kids.length
      ? `Удалить «${plant.name}»? Его детки (${kids.length}) останутся и перейдут к ${parent ? '«' + parent.name + '»' : 'первородкам'}.`
      : `Удалить «${plant.name}» вместе с дневником? Это нельзя отменить.`;
    if (!confirm(msg)) return;
    await deletePlant(plant.id);
    location.replace(parent ? '#/p/' + parent.id : '#/');
  }

  const facts = [
    ['Вид / сорт', plant.species],
    ['Цвет', plant.color],
    ['Как получен', plant.method],
    ['Дата появления', fmtDate(plant.date)],
    ['Полив', plant.waterEvery ? `раз в ${plant.waterEvery} ${plural(+plant.waterEvery, 'день', 'дня', 'дней')}` : ''],
    ...(plant.chars || []).map((c) => [c.k, c.v]),
  ].filter(([k, v]) => k && v);

  return (
    <div className="plant">
      <div className="hero">
        <Photo id={plant.photoId} size="full" alt={plant.name} onClick={() => plant.photoId && setViewer({ photoId: plant.photoId })} />
        <div className="hero-bar">
          <button className="iconbtn glass" onClick={goBack} aria-label="Назад"><Icon name="back" /></button>
          <a className="iconbtn glass" href={`#/p/${plant.id}/edit`} aria-label="Изменить"><Icon name="edit" /></a>
        </div>
      </div>

      <section className="sheet">
        {chain.length > 0 && (
          <nav className="crumbs">
            {chain.map((a) => <a key={a.id} href={'#/p/' + a.id}>{a.name}</a>)}
            <span>#{plant.code}</span>
          </nav>
        )}
        <div className="title-row">
          <div>
            <h1 className="pname">{plant.name}</h1>
            <div className="meta">#{plant.code}{plant.species ? ' · ' + plant.species : ''}</div>
          </div>
          {plant.price && plant.status !== 'sold' ? <div className="big-price">{money(plant.price)}</div> : null}
        </div>
        <div className="row gap">
          <StatusBadge status={plant.status} />
          {total > 0 && <span className="pill">{total} {plural(total, 'потомок', 'потомка', 'потомков')}</span>}
        </div>

        <div className="actions">
          <button className="act" onClick={openCard} disabled={busy}><Icon name="card" /><span>{busy ? 'Готовлю…' : 'Карточка'}</span></button>
          <a className="act" href={'#/tree/' + plant.id}><Icon name="tree" /><span>Древо</span></a>
          <a className="act" href={'#/new?parent=' + plant.id}><Icon name="plus" /><span>Детка</span></a>
          <button className="act" onClick={() => setAdding(true)}><Icon name="camera" /><span>Запись</span></button>
        </div>

        {facts.length > 0 && (
          <div className="facts">
            {facts.map(([k, v], i) => <div key={i} className="fact"><span>{k}</span><b>{v}</b></div>)}
          </div>
        )}
        {plant.description && <p className="desc">{plant.description}</p>}
        {plant.status === 'sold' && plant.sale && (
          <div className="sold-box">
            <b>Продано{plant.sale.date ? ' ' + fmtDate(plant.sale.date) : ''}</b>
            <span>{[plant.sale.buyer, money(plant.sale.price)].filter(Boolean).join(' · ')}</span>
          </div>
        )}
      </section>

      <section className="block">
        <div className="block-head">
          <h2>Детки и ветки</h2>
          <a className="link" href={'#/new?parent=' + plant.id}>+ Добавить</a>
        </div>
        {kids.length ? (
          <div className="grid">{kids.map((k) => <PlantCard key={k.id} plant={k} kids={descendantCount(plants, k.id)} />)}</div>
        ) : (
          <a className="add-tile" href={'#/new?parent=' + plant.id}>
            <Icon name="plus" />
            <span>Пока нет деток. Отделили лист, черенок или клубень? Добавьте его — он появится в древе.</span>
          </a>
        )}
      </section>

      <section className="block">
        <div className="block-head">
          <h2>Дневник роста</h2>
          {!adding && <button className="link" onClick={() => setAdding(true)}>+ Запись</button>}
        </div>
        {first && last && first.id !== last.id && <Compare a={first} b={last} />}
        {adding && <EntryForm plantId={plant.id} onDone={() => setAdding(false)} />}
        {sorted.length ? (
          <ol className="timeline">
            {sorted.map((e) => <TimelineItem key={e.id} e={e} onOpen={() => setViewer(e)} />)}
          </ol>
        ) : !adding && <p className="muted">Записывайте полив, пересадку, новые листья и добавляйте фото — так видно, как растение росло.</p>}
      </section>

      <button className="danger-link" onClick={onDelete}><Icon name="trash" size={18} /> Удалить растение</button>

      {viewer && <Viewer item={viewer} plant={plant} onClose={() => setViewer(null)} />}
      {card && <CardSheet blob={card} plant={plant} onClose={() => setCard(null)} />}
    </div>
  );
}

function Compare({ a, b }) {
  const days = daysBetween(a.date, b.date);
  return (
    <div className="compare">
      <figure><Photo id={a.photoId} /><figcaption>Было · {fmtDate(a.date, true)}</figcaption></figure>
      <figure><Photo id={b.photoId} /><figcaption>Стало · {fmtDate(b.date, true)}</figcaption></figure>
      {days > 0 && <div className="compare-note">{days} {plural(days, 'день', 'дня', 'дней')} роста</div>}
    </div>
  );
}

function TimelineItem({ e, onOpen }) {
  const k = ENTRY_KINDS[e.kind] || ENTRY_KINDS.note;
  return (
    <li className="tl">
      <div className="tl-dot">{k.icon}</div>
      <div className="tl-body">
        <div className="tl-head">
          <b>{k.label}</b>
          <span>{fmtDate(e.date, true)}</span>
          {!e.photoId && (
            <button className="tl-del" aria-label="Удалить запись"
              onClick={async () => { if (confirm('Удалить эту запись?')) await deleteEntry(e); }}>
              <Icon name="x" size={14} />
            </button>
          )}
        </div>
        {e.text && <p>{e.text}</p>}
        {e.photoId && <div className="tl-photo" onClick={onOpen}><Photo id={e.photoId} /></div>}
      </div>
    </li>
  );
}

function EntryForm({ plantId, onDone }) {
  const [kind, setKind] = useState('photo');
  const [text, setText] = useState('');
  const [date, setDate] = useState(today());
  const [file, setFile] = useState(null);
  const [saving, setSaving] = useState(false);
  async function save() {
    if (!text.trim() && !file && (kind === 'note' || kind === 'photo')) { alert('Добавьте фото или текст'); return; }
    setSaving(true);
    try { await addEntry(plantId, { kind, text: text.trim(), date }, file); onDone(); } catch (e) { alert('Не сохранилось: ' + e.message); setSaving(false); }
  }
  return (
    <div className="entry-form">
      <div className="chips wrap">
        {Object.entries(ENTRY_KINDS).map(([k, v]) => (
          <button key={k} type="button" className={'chip' + (kind === k ? ' on' : '')} onClick={() => setKind(k)}>{v.icon} {v.label}</button>
        ))}
      </div>
      <div className="entry-main">
        <PhotoPick file={file} onFile={setFile} small />
        <textarea placeholder="Что произошло? Например: появился новый лист" value={text} onChange={(e) => setText(e.target.value)} rows={3} />
      </div>
      <div className="row gap">
        <input type="date" value={date} max={today()} onChange={(e) => setDate(e.target.value || today())} />
        <div className="spacer" />
        <button className="btn ghost sm" onClick={onDone}>Отмена</button>
        <button className="btn primary sm" onClick={save} disabled={saving}>{saving ? 'Сохраняю…' : 'Сохранить'}</button>
      </div>
    </div>
  );
}

function Viewer({ item, plant, onClose }) {
  const url = usePhotoUrl(item.photoId, 'full');
  const isCover = plant.photoId === item.photoId;
  useEffect(() => {
    const f = (e) => e.key === 'Escape' && onClose();
    addEventListener('keydown', f);
    return () => removeEventListener('keydown', f);
  }, [onClose]);
  return (
    <div className="viewer" onClick={onClose}>
      {url && <img src={url} alt="" />}
      <div className="viewer-bar" onClick={(e) => e.stopPropagation()}>
        <button className="btn glass sm" onClick={onClose}><Icon name="x" size={18} /> Закрыть</button>
        {!isCover && (
          <button className="btn glass sm" onClick={async () => { await setCover(plant.id, item.photoId); onClose(); }}>
            <Icon name="star" size={18} /> Сделать главным
          </button>
        )}
        {item.id && (
          <button className="btn glass sm" aria-label="Удалить фото"
            onClick={async () => { if (confirm('Удалить эту запись с фото?')) { await deleteEntry(item); onClose(); } }}>
            <Icon name="trash" size={18} />
          </button>
        )}
      </div>
    </div>
  );
}

function CardSheet({ blob, plant, onClose }) {
  const [url, setUrl] = useState(null);
  useEffect(() => {
    const u = URL.createObjectURL(blob);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [blob]);
  const name = `${(plant.name || 'растение').replace(/[\\/:*?"<>|]+/g, '').slice(0, 40)}.jpg`;
  return (
    <div className="viewer card-sheet" onClick={onClose}>
      {url && <img src={url} alt="Карточка для покупателя" />}
      <div className="viewer-bar" onClick={(e) => e.stopPropagation()}>
        <button className="btn glass sm" onClick={onClose}><Icon name="x" size={18} /></button>
        <button className="btn primary sm" onClick={() => shareOrDownload(blob, name, plant.name)}>
          <Icon name="share" size={18} /> Отправить / сохранить
        </button>
      </div>
    </div>
  );
}
