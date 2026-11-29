import { createRoot } from 'react-dom/client';
import App from './App';
import './styles.css';
import { startTranslator } from './i18n';
import { useGame } from './store';
import { installConfirmClicks } from './ui/confirmClicks';

createRoot(document.getElementById('root')!).render(<App />);
// l'appli Mac appelle ceci juste avant de se fermer (⌘Q, mise à jour) : la partie est sauvegardée
(window as any).pouvoirSaveNow = () => useGame.getState().save();
// le double clic de confirmation sur les réponses et les décisions
installConfirmClicks();
// 2R-08 : l'interface en anglais ou en espagnol si le joueur l'a choisi
startTranslator();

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
// lisibilité : taille du texte et contraste renforcé
const txt = localStorage.getItem('pouvoir_txt');
if (txt) document.body.classList.add('txt-' + txt);
if (localStorage.getItem('pouvoir_contrast')) document.body.classList.add('contrast');
// 2Q-08 : le style d'époque choisi par le joueur
const epoque = localStorage.getItem('pouvoir_style');
if (epoque) document.body.classList.add('style-' + epoque);
