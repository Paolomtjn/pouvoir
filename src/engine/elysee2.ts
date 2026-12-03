// Élysée 2 : le temps long du mandat. Ce fichier relie au reste du jeu les grandes réformes (reformes.ts),
// le calendrier du président (calendrier.ts), les crises (crises.ts) et la cohabitation (cohabitation.ts).
import type { GameState, Player } from './types';
import { elyseeOn } from './elysee';
import { reformesDaily, reformesHooks, canLaunch, launchReforme } from './reformes';
import { calendrierDaily, rdvResolve } from './calendrier';
import { crisesDaily, criseResolve } from './crises';
import { syncCohab, cohabHooks, pmChoix, dissoudre, matignonConseil } from './cohabitation';

export function elysee2Daily(s: GameState) {
  reformesHooks();
  cohabHooks();
  reformesDaily(s);
  for (const pl of s.players) {
    if (!elyseeOn(s, pl)) continue;
    syncCohab(s, pl);
    calendrierDaily(s, pl);
    crisesDaily(s, pl);
  }
}

/** Les actions du mode Élysée qui viennent de ces modules. */
export function elysee2Action(s: GameState, pl: Player, step: string, msgId: string, d: any): { ok: boolean; text: string; data?: any } {
  reformesHooks();
  cohabHooks();
  if (!pl.elysee) return { ok: false, text: 'Tu n\'es pas à l\'Élysée.' };
  if (step === 'dissoudre') return dissoudre(s, pl);
  const m = pl.inbox.find((x) => x.id === msgId);
  if (!m || m.resolved) return { ok: false, text: 'C\'est déjà fait.' };
  if (step === 'rdv' && m.ref?.tpl === '_rdv') return rdvResolve(s, pl, m, d?.picks ?? []);
  if (step === 'crise' && m.ref?.tpl === '_crise') return criseResolve(s, pl, m, d ?? {});
  if (step === 'pmchoix' && m.ref?.tpl === '_pmchoix') return pmChoix(s, pl, m, d ?? {});
  return { ok: false, text: 'Action impossible.' };
}

export function reformeAction(s: GameState, pl: Player, id: string, conc: number, ordo?: boolean) {
  reformesHooks();
  const why = canLaunch(s, pl, id);
  if (why) return { ok: false, text: why };
  return launchReforme(s, pl, id, conc, ordo);
}

export function matignonAction(s: GameState, pl: Player, msgId: string, d: any) {
  cohabHooks();
  const m = pl.inbox.find((x) => x.id === msgId);
  if (!m || m.resolved || m.ref?.tpl !== '_conseil') return { ok: false, text: 'Ce Conseil est déjà clos.' };
  return matignonConseil(s, pl, m, d?.pick, d?.nom);
}
