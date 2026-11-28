// Owner screen: set up and publish the view-only showcase.
import { useEffect, useState } from 'react';
import { Icon, TopBar, Loading, fmtDate } from './ui.jsx';
import { isoDay } from './db.js';

const isoDayFromMs = (ms) => isoDay(new Date(ms));
import { getToken, setToken, getShareSettings, saveShareSettings, publish } from './share.js';
import { SHARE_LINK, GH_OWNER, GH_REPO } from './config.js';

const TOKEN_URL = 'https://github.com/settings/personal-access-tokens/new?' + new URLSearchParams({
  name: 'Древо цветов — витрина',
  description: 'Публикация витрины из приложения Древо цветов',
  target_name: GH_OWNER,
  expires_in: 'none',
  contents: 'write',
}).toString();

export default function ShareSettings() {
  const [s, setS] = useState(null);
  const [hasToken, setHasToken] = useState(false);
  const [tok, setTok] = useState('');
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState('');
  const [done, setDone] = useState('');

  useEffect(() => {
    getShareSettings().then(setS);
    getToken().then((t) => setHasToken(!!t));
  }, []);
  if (!s) return <Loading />;

  const update = (k, v) => { const n = { ...s, [k]: v }; setS(n); saveShareSettings(n); };

  async function saveTok() {
    const t = tok.trim();
    if (!/^(github_pat_|ghp_|gho_)/.test(t)) { alert('Это не похоже на ключ GitHub. Он начинается с github_pat_'); return; }
    await setToken(t);
    setTok('');
    setHasToken(true);
  }
  async function run(close = false) {
    if (close && !confirm('Закрыть витрину? По ссылке будет надпись «Витрина закрыта». Открыть снова можно в любой момент.')) return;
    setBusy(true);
    setDone('');
    try {
      const r = await publish(setProgress, { close });
      setS(await getShareSettings());
      setDone(close ? 'Витрина закрыта.' : `Готово! Опубликовано растений: ${r.count}. У всех обновится примерно через минуту.`);
    } catch (e) {
      alert('Не получилось: ' + e.message);
    }
    setProgress('');
    setBusy(false);
  }
  async function copy() {
    try { await navigator.clipboard.writeText(SHARE_LINK); alert('Ссылка скопирована'); } catch { prompt('Скопируйте ссылку:', SHARE_LINK); }
  }
  async function shareLink() {
    if (navigator.share) {
      try { await navigator.share({ title: s.title || 'Моя коллекция растений', url: SHARE_LINK }); } catch { /* cancelled */ }
    } else copy();
  }

  return (
    <>
      <TopBar title="Витрина" />
      <p className="muted lead">Ссылка, по которой любой человек видит вашу коллекцию: растения, цены, древо, дневник роста. <b>Только просмотр</b> — менять ничего нельзя.</p>

      {s.publishedAt && (
        <section className="panel share-link">
          <h3>Ссылка для людей</h3>
          <div className="linkbox">{SHARE_LINK.replace('https://', '')}</div>
          <p className="small muted">Обновлено: {fmtDate(isoDayFromMs(s.publishedAt))}</p>
          <div className="row gap wrap">
            <button className="btn primary sm" onClick={shareLink}><Icon name="share" size={16} /> Поделиться</button>
            <button className="btn ghost sm" onClick={copy}>Скопировать</button>
            <a className="btn ghost sm" href="#/v">Посмотреть как гость</a>
          </div>
        </section>
      )}

      {!hasToken ? (
        <section className="panel">
          <h3>Шаг 1. Ключ GitHub (один раз)</h3>
          <p>Витрина хранится бесплатно на вашем GitHub. Приложению нужен ключ, который разрешает писать <b>только в хранилище витрины</b>.</p>
          <ol className="steps">
            <li>Нажмите кнопку ниже — откроется GitHub (войдите, если попросит).</li>
            <li><b>Repository access</b> → <b>Only select repositories</b> → выберите <b>{GH_REPO}</b>.</li>
            <li><b>Permissions</b> → <b>Repositories</b> → <b>Contents</b> → <b>Read and write</b> (если не выбрано само).</li>
            <li>Внизу <b>Generate token</b> → ещё раз <b>Generate token</b> → скопируйте ключ (начинается с <code>github_pat_</code>).</li>
            <li>Вернитесь сюда и вставьте его в поле.</li>
          </ol>
          <a className="btn ghost" href={TOKEN_URL} target="_blank" rel="noreferrer">Открыть GitHub</a>
          <div className="row gap tokrow">
            <input type="password" placeholder="github_pat_…" value={tok} onChange={(e) => setTok(e.target.value)} autoComplete="off" />
            <button className="btn primary sm" onClick={saveTok} disabled={!tok.trim()}>Сохранить</button>
          </div>
          <p className="small muted">Ключ хранится только в этом телефоне и не попадает в резервную копию.</p>
        </section>
      ) : (
        <section className="panel">
          <h3>Ключ GitHub</h3>
          <p className="small ok">✓ Ключ сохранён на этом телефоне</p>
          <button className="btn ghost sm" onClick={async () => { if (confirm('Удалить ключ? Публиковать без него будет нельзя.')) { await setToken(''); setHasToken(false); } }}>Заменить ключ</button>
        </section>
      )}

      <section className="panel">
        <h3>{hasToken ? 'Шаг 2. ' : ''}Как будет выглядеть</h3>
        <div className="field">
          <span className="label">Название витрины</span>
          <input value={s.title} onChange={(e) => update('title', e.target.value)} placeholder="Например: Замиокулькасы от Jared" />
        </div>
        <div className="field">
          <span className="label">Контакт для покупателей</span>
          <input value={s.contact} onChange={(e) => update('contact', e.target.value)} placeholder="@telegram, телефон или ссылка" />
          <span className="hint">Появится кнопка «Написать продавцу». Можно оставить пустым.</span>
        </div>
        <label className="check">
          <input type="checkbox" checked={s.showSold} onChange={(e) => update('showSold', e.target.checked)} />
          <span>Показывать проданные растения (без имени покупателя и суммы)</span>
        </label>
      </section>

      <button className="btn primary wide" onClick={() => run(false)} disabled={busy || !hasToken}>
        <Icon name="share" size={18} /> {busy ? (progress || 'Публикую…') : s.publishedAt ? 'Обновить витрину' : 'Опубликовать витрину'}
      </button>
      {done && <p className="small ok center">{done}</p>}
      <p className="small muted center">Новые растения и фото появятся у людей только после нажатия «Обновить витрину».</p>

      <section className="panel">
        <h3>Что видят люди</h3>
        <ul className="steps">
          <li><b>Видят:</b> все растения (кроме «Погибло»), фото, цены, статусы, характеристики, описание, древо, дневник роста.</li>
          <li><b>Не видят:</b> кому и за сколько продано, график полива, резервные копии.</li>
          <li><b>Не могут:</b> ничего добавить, изменить или удалить. Копирование текста и сохранение фото долгим нажатием отключены.</li>
          <li>Запретить скриншот на телефоне невозможно, поэтому на каждом фото — водяной знак «Древо цветов{s.title ? ' · ' + s.title : ''}».</li>
        </ul>
      </section>

      {s.publishedAt && <button className="danger-link" onClick={() => run(true)} disabled={busy}><Icon name="x" size={18} /> Закрыть витрину</button>}
    </>
  );
}
