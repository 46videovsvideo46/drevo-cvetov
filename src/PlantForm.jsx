import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  db, STATUSES, METHODS, CHAR_SUGGEST, COLOR_SUGGEST, emptyPlant, createPlant, updatePlant, descendantIds, today,
} from './db.js';
import { Icon, PhotoPick, TopBar, Chips, Loading, getCurrency } from './ui.jsx';

function Field({ label, hint, children }) {
  return (
    <div className="field">
      <span className="label">{label}</span>
      {children}
      {hint && <span className="hint">{hint}</span>}
    </div>
  );
}

export default function PlantForm({ id, parentId }) {
  const plants = useLiveQuery(() => db.plants.toArray(), []);
  const existing = useLiveQuery(() => (id ? db.plants.get(id).then((p) => p ?? null) : Promise.resolve(null)), [id]);
  const [form, setForm] = useState(null);
  const [file, setFile] = useState(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (form || !plants || existing === undefined) return;
    if (id) {
      if (existing) setForm({ ...emptyPlant(), ...existing, chars: existing.chars || [] });
      return;
    }
    const base = emptyPlant();
    const parent = plants.find((p) => p.id === parentId);
    if (parent) {
      const n = plants.filter((p) => p.parentId === parent.id).length + 1;
      const stem = parent.name.replace(/\s*[—–-]\s*(первородка|детка.*)$/i, '');
      Object.assign(base, {
        parentId: parent.id, method: 'Детка', species: parent.species, color: parent.color,
        name: `${stem} — детка ${n}`, waterEvery: parent.waterEvery, status: 'rooting',
      });
    }
    setForm(base);
  }, [plants, existing, form, id, parentId]);

  if (id && existing === null) return <><TopBar title="Не найдено" /><p className="muted">Это растение удалено.</p></>;
  if (!form || !plants) return <Loading />;

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  const banned = id ? new Set([id, ...descendantIds(plants, id)]) : new Set();
  const parentOptions = plants.filter((p) => !banned.has(p.id)).sort((a, b) => a.code - b.code);
  const species = [...new Set(plants.map((p) => p.species).filter(Boolean))];
  const usedKeys = new Set(form.chars.map((c) => c.k));
  const setChar = (i, key, v) => set('chars', form.chars.map((c, j) => (j === i ? { ...c, [key]: v } : c)));
  const addChar = (k) => set('chars', [...form.chars, { k, v: '' }]);
  const removeChar = (i) => set('chars', form.chars.filter((_, j) => j !== i));
  const setSale = (k, v) => set('sale', { ...(form.sale || {}), [k]: v });
  const num = (v) => v.replace(/[^\d.,]/g, '').replace(',', '.');

  function onStatus(k) {
    setForm((f) => ({ ...f, status: k, sale: k === 'sold' && !f.sale ? { buyer: '', price: f.price, date: today() } : f.sale }));
  }

  async function save(e) {
    e.preventDefault();
    if (!form.name.trim()) { alert('Напишите название'); return; }
    setSaving(true);
    try {
      const { id: _i, code: _c, createdAt: _a, photoId: _p, ...data } = form;
      data.name = form.name.trim();
      data.parentId = form.parentId || null;
      data.chars = form.chars.map((c) => ({ k: c.k.trim(), v: c.v.trim() })).filter((c) => c.k && c.v);
      if (data.status !== 'sold') data.sale = null;
      const newId = id ? (await updatePlant(id, data, file), id) : await createPlant(data, file);
      location.replace('#/p/' + newId);
    } catch (err) {
      alert('Не сохранилось: ' + err.message);
      setSaving(false);
    }
  }

  const title = id ? 'Изменить' : form.parentId ? 'Новая детка' : 'Новое растение';
  return (
    <form className="form" onSubmit={save}>
      <TopBar title={title} />
      <PhotoPick file={file} onFile={setFile} existingId={form.photoId} />

      <Field label="Название">
        <input value={form.name} onChange={(e) => set('name', e.target.value)} placeholder="Замиокулькас Raven — первородка" />
      </Field>
      <Field label="Вид / сорт">
        <input list="species-list" value={form.species} onChange={(e) => set('species', e.target.value)} placeholder="Zamioculcas zamiifolia" />
        <datalist id="species-list">{species.map((s) => <option key={s} value={s} />)}</datalist>
      </Field>
      <Field label="Родитель" hint="От кого эта детка. Пусто — значит это первородка.">
        <select value={form.parentId || ''} onChange={(e) => set('parentId', e.target.value || null)}>
          <option value="">— нет, это первородка —</option>
          {parentOptions.map((p) => <option key={p.id} value={p.id}>#{p.code} {p.name}</option>)}
        </select>
      </Field>
      <Field label="Как получен">
        <Chips options={METHODS.map((m) => [m, m])} value={form.method} onChange={(v) => set('method', v)} />
      </Field>
      <Field label="Статус">
        <Chips options={Object.entries(STATUSES).map(([k, s]) => [k, s.label])} value={form.status} onChange={onStatus} />
      </Field>

      {form.status === 'sold' && (
        <div className="sale-box">
          <Field label="Кому продано">
            <input value={form.sale?.buyer || ''} onChange={(e) => setSale('buyer', e.target.value)} placeholder="Имя, город, контакт" />
          </Field>
          <div className="two">
            <Field label={`Цена продажи, ${getCurrency()}`}>
              <input inputMode="decimal" value={form.sale?.price ?? ''} onChange={(e) => setSale('price', num(e.target.value))} />
            </Field>
            <Field label="Дата продажи">
              <input type="date" value={form.sale?.date || today()} max={today()} onChange={(e) => setSale('date', e.target.value)} />
            </Field>
          </div>
        </div>
      )}

      <div className="two">
        <Field label={`Цена, ${getCurrency()}`}>
          <input inputMode="decimal" value={form.price} onChange={(e) => set('price', num(e.target.value))} placeholder="1500" />
        </Field>
        <Field label="Дата появления">
          <input type="date" value={form.date} max={today()} onChange={(e) => set('date', e.target.value || today())} />
        </Field>
      </div>
      <div className="two">
        <Field label="Цвет">
          <input list="color-list" value={form.color} onChange={(e) => set('color', e.target.value)} placeholder="Чёрный" />
          <datalist id="color-list">{COLOR_SUGGEST.map((s) => <option key={s} value={s} />)}</datalist>
        </Field>
        <Field label="Полив, раз в … дней">
          <input inputMode="numeric" value={form.waterEvery} onChange={(e) => set('waterEvery', e.target.value.replace(/\D/g, ''))} placeholder="14" />
        </Field>
      </div>

      <Field label="Характеристики">
        {form.chars.length > 0 && (
          <div className="chars">
            {form.chars.map((c, i) => (
              <div className="char-row" key={i}>
                <input value={c.k} onChange={(e) => setChar(i, 'k', e.target.value)} placeholder="Название" />
                <input value={c.v} onChange={(e) => setChar(i, 'v', e.target.value)} placeholder="Значение" autoFocus={!c.v && !!c.k} />
                <button type="button" className="iconbtn sm" onClick={() => removeChar(i)} aria-label="Убрать"><Icon name="x" size={16} /></button>
              </div>
            ))}
          </div>
        )}
        <div className="chips wrap">
          {CHAR_SUGGEST.filter((k) => !usedKeys.has(k)).map((k) => (
            <button type="button" key={k} className="chip" onClick={() => addChar(k)}>+ {k}</button>
          ))}
          <button type="button" className="chip" onClick={() => addChar('')}>+ Своя</button>
        </div>
      </Field>

      <Field label="Описание">
        <textarea rows={4} value={form.description} onChange={(e) => set('description', e.target.value)}
          placeholder="Особенности, откуда, состояние корней…" />
      </Field>

      <div className="savebar">
        <button className="btn primary wide" disabled={saving}>{saving ? 'Сохраняю…' : 'Сохранить'}</button>
      </div>
    </form>
  );
}
