import { createRoot } from 'react-dom/client';
import '@fontsource/manrope/400.css';
import '@fontsource/manrope/600.css';
import '@fontsource/manrope/700.css';
import '@fontsource/manrope/800.css';
import '@fontsource/playfair-display/600.css';
import '@fontsource/playfair-display/700.css';
import './styles.css';
import App from './App.jsx';
import { db } from './db.js';
import { seedDemo } from './demo.js';

createRoot(document.getElementById('root')).render(<App />);

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
}
// ask the browser not to auto-clear our data (granted automatically for installed apps)
navigator.storage?.persist?.().catch(() => {});

// ?demo — fill an empty collection with the example (used for screenshots)
if (new URLSearchParams(location.search).has('demo')) {
  db.plants.count().then((n) => (n ? null : seedDemo()));
}
