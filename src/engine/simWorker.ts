// 2R-01 · La simulation dans un fil séparé : l'avance rapide tourne ici, hors du fil de l'interface,
// pour que l'écran reste fluide (iPad compris). Même moteur, même résultat : le fil principal reçoit l'état final.
import { advanceDay, blockers } from './sim';
import { migrate } from './v2';
import type { GameState } from './types';
import './v4';

export interface FFRequest { s: GameState; me: string; maxDays: number; keyDays: number[] }
export interface FFResponse { ok: boolean; s?: GameState; error?: string; ms?: number }

function canRun(s: GameState) {
  for (const pl of s.players) if (blockers(s, pl).length) return false;
  return true;
}
/** Une soirée électorale arrive pour ce joueur : on s'arrête pour qu'il la vive. */
function electionFor(s: GameState, me: string) {
  const pl = s.players.find((p) => p.id === me);
  return !!pl?.inbox.some((x) => x.kind === 'election' && !x.read && x.day >= s.day - 1 && x.ref?.tpl === '_election');
}

self.onmessage = (e: MessageEvent<FFRequest>) => {
  const t0 = Date.now();
  try {
    const s = migrate(e.data.s);
    const key = new Set(e.data.keyDays);
    for (let i = 0; i < e.data.maxDays; i++) {
      if (!canRun(s)) break;
      if (i > 0 && key.has(s.day + 1)) break;
      advanceDay(s);
      if (electionFor(s, e.data.me)) break;
    }
    (self as unknown as Worker).postMessage({ ok: true, s, ms: Date.now() - t0 } satisfies FFResponse);
  } catch (err) {
    (self as unknown as Worker).postMessage({ ok: false, error: String((err as Error)?.stack ?? err) } satisfies FFResponse);
  }
};
