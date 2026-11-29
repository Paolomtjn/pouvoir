// 2R-09 · Des sauvegardes plus légères : avant d'écrire une sauvegarde, on retire ce qui ne sert plus
// (vieux messages lus, historiques trop longs, détails d'anciennes élections). Rien d'utile au jeu n'est perdu :
// les messages en attente, les secrets, les élections et les résultats restent.
import type { GameState } from './types';

const keepLast = <T,>(a: T[] | undefined, n: number, newestFirst = false): T[] | undefined => {
  if (!a || a.length <= n) return a;
  return newestFirst ? a.slice(0, n) : a.slice(a.length - n);
};
/** Garde un point sur 7 pour l'historique plus vieux qu'un an (les courbes restent lisibles). */
function thin<T extends { day: number }>(a: T[] | undefined, today: number): T[] | undefined {
  if (!a || a.length < 400) return a;
  return a.filter((x, i) => today - x.day < 365 || i % 7 === 0);
}

export function compactState(s: GameState): GameState {
  const today = s.day;
  s.unes = keepLast(s.unes, 45);
  s.quotesAll = keepLast(s.quotesAll, 150);
  s.polls = s.polls.filter((p, i) => today - p.day < 200 || i % 3 === 0);
  // les cartes des vieilles élections étrangères ne servent plus ; les résultats restent
  for (const e of s.elections) if (today - e.day > 730 && e.countryId !== '250') delete e.map;
  for (const pl of s.players) {
    // messages lus et réglés de plus de 4 mois : on ne garde que le dernier de chaque soirée électorale
    pl.inbox = pl.inbox.filter((m) => !m.read || (m.choices && !m.resolved) || today - m.day < 75 || m.kind === 'election');
    for (const m of pl.inbox) if (m.read && m.resolved && today - m.day > 30 && m.body.length > 400) m.body = m.body.slice(0, 380) + '…';
    pl.relLog = keepLast(pl.relLog, 150);
    pl.sms = keepLast(pl.sms, 80);
    pl.hist = thin(pl.hist, today);
    pl.quotes = keepLast(pl.quotes, 60);
  }
  return s;
}
