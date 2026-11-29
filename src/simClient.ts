// 2R-01 · Le fil principal confie l'avance rapide au fil séparé (web worker). Sans worker (vieux navigateur,
// erreur), on retombe sur la simulation dans le fil principal : le jeu marche toujours, hors ligne compris.
import type { GameState } from './engine/types';
import type { FFRequest, FFResponse } from './engine/simWorker';

let worker: Worker | null = null;
let broken = false;

function getWorker(): Worker | null {
  if (broken || typeof Worker === 'undefined') return null;
  if (!worker) {
    try {
      worker = new Worker(new URL('./engine/simWorker.ts', import.meta.url), { type: 'module' });
    } catch {
      broken = true;
      return null;
    }
  }
  return worker;
}

/** Avance rapide dans le fil séparé. Renvoie null si le worker n'est pas disponible (le jeu fait alors le calcul lui-même). */
export function fastForwardInWorker(req: FFRequest, timeoutMs = 20000): Promise<GameState | null> {
  const w = getWorker();
  if (!w) return Promise.resolve(null);
  return new Promise((resolve) => {
    const done = (r: GameState | null) => {
      clearTimeout(timer);
      w.removeEventListener('message', onMsg);
      w.removeEventListener('error', onErr);
      resolve(r);
    };
    const onMsg = (e: MessageEvent<FFResponse>) => {
      if (!e.data.ok) console.warn('Simulation en fil séparé :', e.data.error);
      done(e.data.ok && e.data.s ? e.data.s : null);
    };
    const onErr = (e: ErrorEvent) => {
      console.warn('Le fil séparé est indisponible, calcul dans le fil principal.', e.message);
      broken = true;
      worker?.terminate();
      worker = null;
      done(null);
    };
    const timer = setTimeout(() => onErr(new ErrorEvent('error', { message: 'délai dépassé' })), timeoutMs);
    w.addEventListener('message', onMsg);
    w.addEventListener('error', onErr);
    try {
      w.postMessage(req);
    } catch {
      done(null);
    }
  });
}
