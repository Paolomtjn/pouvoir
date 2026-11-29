import { createRoot } from 'react-dom/client';
import App from './App';
import './styles.css';

createRoot(document.getElementById('root')!).render(<App />);

if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker
    .register('./sw.js')
    .then((reg) => {
      reg.addEventListener('updatefound', () => {
        const w = reg.installing;
        w?.addEventListener('statechange', () => {
          // 2Q-10 : une nouvelle version est prête
          if (w.state === 'installed' && navigator.serviceWorker.controller) window.dispatchEvent(new CustomEvent('pouvoir-update'));
        });
      });
    })
    .catch(() => {});
}
// 2Q-09 : couper les animations
if (localStorage.getItem('pouvoir_noanim')) document.body.classList.add('noanim');
