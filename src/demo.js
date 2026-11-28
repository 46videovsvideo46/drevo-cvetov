// Example collection with drawn plant pictures, so the app can be tried before adding real plants.
import { createPlant, addEntry, setCover, isoDay } from './db.js';

const ago = (days) => { const d = new Date(); d.setDate(d.getDate() - days); return isoDay(d); };

function art({ seed = 1, stems = 5, pairs = 6, leaf = '#2f5a34', pot = '#c4704f', variegated = false, scale = 1 }) {
  const c = document.createElement('canvas');
  c.width = 900;
  c.height = 1125;
  const x = c.getContext('2d');
  let s = seed;
  const rnd = () => (s = (s * 9301 + 49297) % 233280) / 233280;

  const g = x.createLinearGradient(0, 0, 900, 1125);
  g.addColorStop(0, '#f1e9da');
  g.addColorStop(1, '#d8cbb2');
  x.fillStyle = g;
  x.fillRect(0, 0, 900, 1125);
  const light = x.createRadialGradient(650, 200, 20, 650, 200, 520);
  light.addColorStop(0, 'rgba(255,255,245,0.7)');
  light.addColorStop(1, 'rgba(255,255,245,0)');
  x.fillStyle = light;
  x.fillRect(0, 0, 900, 1125);
  x.fillStyle = 'rgba(120,100,70,0.12)';
  x.fillRect(0, 930, 900, 195);

  const baseY = 820;
  for (let i = 0; i < stems; i++) {
    const a = -1.05 + (2.1 * (i + 0.5)) / stems + (rnd() - 0.5) * 0.25;
    const len = (380 + rnd() * 240) * scale;
    const tx = 450 + Math.sin(a) * len;
    const ty = baseY - Math.cos(a) * len;
    const cx = 450 + Math.sin(a) * len * 0.35;
    const cy = baseY - Math.cos(a) * len * 0.75;
    x.strokeStyle = '#3c5a2e';
    x.lineWidth = 12 * scale;
    x.lineCap = 'round';
    x.beginPath();
    x.moveTo(450, baseY);
    x.quadraticCurveTo(cx, cy, tx, ty);
    x.stroke();
    for (let j = 1; j <= pairs; j++) {
      const t = 0.35 + (0.65 * j) / pairs;
      const px = (1 - t) * (1 - t) * 450 + 2 * (1 - t) * t * cx + t * t * tx;
      const py = (1 - t) * (1 - t) * baseY + 2 * (1 - t) * t * cy + t * t * ty;
      for (const side of [-1, 1]) {
        const ang = a + side * 0.95;
        const L = (52 + rnd() * 14) * scale * (1.1 - t * 0.3);
        x.save();
        x.translate(px + Math.sin(ang) * L * 0.8, py - Math.cos(ang) * L * 0.8);
        x.rotate(ang);
        const lg = x.createLinearGradient(-L * 0.4, 0, L * 0.4, 0);
        lg.addColorStop(0, leaf);
        lg.addColorStop(1, '#4d7d45');
        x.fillStyle = lg;
        x.beginPath();
        x.ellipse(0, 0, L * 0.38, L, 0, 0, Math.PI * 2);
        x.fill();
        if (variegated && rnd() > 0.4) {
          x.fillStyle = 'rgba(250,248,235,0.9)';
          x.beginPath();
          x.ellipse(L * 0.12, -L * 0.2, L * 0.2, L * 0.6, 0.2, 0, Math.PI * 2);
          x.fill();
        }
        x.fillStyle = 'rgba(255,255,255,0.18)';
        x.beginPath();
        x.ellipse(-L * 0.12, -L * 0.25, L * 0.08, L * 0.5, 0, 0, Math.PI * 2);
        x.fill();
        x.restore();
      }
    }
  }
  // pot
  x.fillStyle = pot;
  x.beginPath();
  x.moveTo(270, 840);
  x.lineTo(630, 840);
  x.lineTo(590, 1060);
  x.lineTo(310, 1060);
  x.closePath();
  x.fill();
  x.fillStyle = 'rgba(0,0,0,0.12)';
  x.fillRect(255, 800, 390, 52);
  x.fillStyle = pot;
  x.fillRect(255, 796, 390, 48);
  x.fillStyle = '#4a3627';
  x.beginPath();
  x.ellipse(450, 800, 180, 14, 0, 0, Math.PI * 2);
  x.fill();
  return new Promise((resolve) => c.toBlob(resolve, 'image/jpeg', 0.88));
}

export async function seedDemo() {
  const raven = await createPlant({
    name: 'Замиокулькас Raven — первородка', species: 'Zamioculcas zamiifolia Raven', method: 'Первородка',
    date: ago(420), status: 'keep', color: 'Чёрный', waterEvery: '14',
    chars: [{ k: 'Высота', v: '70 см' }, { k: 'Горшок', v: '3 л' }, { k: 'Возраст', v: '3 года' }],
    description: 'Мать коллекции. Куплена взрослой, крепкие клубни, листья почти чёрные.',
  }, await art({ seed: 3, stems: 7, pairs: 7, leaf: '#1c2a1e', pot: '#b9a58c' }));
  await addEntry(raven, { kind: 'repot', text: 'Пересадила в горшок 3 л, корни здоровые', date: ago(200) });
  await addEntry(raven, { kind: 'water', date: ago(16) });

  const k1 = await createPlant({
    name: 'Raven — детка 1', species: 'Zamioculcas zamiifolia Raven', parentId: raven, method: 'Лист',
    date: ago(240), status: 'forsale', price: '1500', color: 'Чёрный', waterEvery: '10',
    chars: [{ k: 'Кол-во листьев', v: '4' }, { k: 'Клубень', v: '2 см' }, { k: 'Горшок', v: '0,5 л' }],
    description: 'Крепкая детка с листа, уже выпустила второй побег.',
  }, await art({ seed: 11, stems: 1, pairs: 3, leaf: '#1f2e21', scale: 0.55, pot: '#c4704f' }));
  await addEntry(k1, { kind: 'root', text: 'Появились корни и клубень', date: ago(200) });
  await addEntry(k1, { kind: 'leaf', text: 'Первый лист', date: ago(120) });
  const later = await addEntry(k1, { kind: 'photo', text: 'Уже два побега', date: ago(6) },
    await art({ seed: 12, stems: 2, pairs: 5, leaf: '#1c2a1e', scale: 0.8, pot: '#c4704f' }));
  await setCover(k1, later.photoId);
  await addEntry(k1, { kind: 'water', date: ago(3) });

  await createPlant({
    name: 'Raven — детка 2', species: 'Zamioculcas zamiifolia Raven', parentId: raven, method: 'Деление',
    date: ago(300), status: 'sold', price: '2500', color: 'Чёрный',
    sale: { buyer: 'Марина, Казань', price: '2300', date: ago(20) },
    chars: [{ k: 'Кол-во листьев', v: '6' }],
  }, await art({ seed: 21, stems: 3, pairs: 5, leaf: '#1c2a1e', scale: 0.85, pot: '#8c9a8a' }));

  const k3 = await createPlant({
    name: 'Raven — детка 3', species: 'Zamioculcas zamiifolia Raven', parentId: raven, method: 'Лист',
    date: ago(30), status: 'rooting', color: 'Чёрный', waterEvery: '7', chars: [{ k: 'Корни', v: 'появились' }],
  }, await art({ seed: 31, stems: 1, pairs: 2, leaf: '#22321f', scale: 0.45, pot: '#d9d2c3' }));
  await addEntry(k3, { kind: 'water', date: ago(9) });

  await createPlant({
    name: 'Raven — внучка 1', species: 'Zamioculcas zamiifolia Raven', parentId: k1, method: 'Лист',
    date: ago(45), status: 'rooting', color: 'Чёрный',
  }, await art({ seed: 41, stems: 1, pairs: 2, leaf: '#22321f', scale: 0.4, pot: '#c4704f' }));

  const zenzi = await createPlant({
    name: 'Замиокулькас Zenzi — первородка', species: 'Zamioculcas Zenzi', method: 'Первородка',
    date: ago(380), status: 'keep', color: 'Тёмно-зелёный', waterEvery: '14',
    chars: [{ k: 'Высота', v: '45 см' }, { k: 'Особенность', v: 'компактный, кудрявый' }],
  }, await art({ seed: 51, stems: 6, pairs: 8, leaf: '#2d5a2f', scale: 0.75, pot: '#e8e2d4' }));
  for (const [n, st, pr] of [[1, 'forsale', '1200'], [2, 'reserved', '1200']]) {
    const kidZ = await createPlant({
      name: `Zenzi — детка ${n}`, species: 'Zamioculcas Zenzi', parentId: zenzi, method: 'Деление',
      date: ago(90), status: st, price: pr, color: 'Тёмно-зелёный', waterEvery: '10',
    }, await art({ seed: 60 + n, stems: 2, pairs: 6, leaf: '#2d5a2f', scale: 0.6, pot: '#e8e2d4' }));
    await addEntry(kidZ, { kind: 'water', date: ago(4 + n * 2) });
  }
  await addEntry(zenzi, { kind: 'water', date: ago(5) });

  await createPlant({
    name: 'Замиокулькас Variegata', species: 'Zamioculcas zamiifolia Variegata', method: 'Куплено',
    date: ago(150), status: 'keep', color: 'Зелёный с белым', price: '9000', waterEvery: '12',
    chars: [{ k: 'Вариегатность', v: 'секторальная' }, { k: 'Высота', v: '35 см' }],
    description: 'Редкая вариегатная форма, растёт медленно. Пока не продаю.',
  }, await art({ seed: 71, stems: 4, pairs: 6, leaf: '#3f7a3c', variegated: true, scale: 0.7, pot: '#2f3a33' }));
  // (the Variegata has no watering yet on purpose: it shows up in "Пора полить")
}
