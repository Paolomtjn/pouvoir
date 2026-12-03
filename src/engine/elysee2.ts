// Élysée 2 et 3 : le temps long du mandat. Ce fichier relie au reste du jeu les grandes réformes (reformes.ts),
// le calendrier du président (calendrier.ts), les crises (crises.ts), la cohabitation (cohabitation.ts),
// la transition (transition.ts), la majorité (majorite.ts), le pouvoir présidentiel (pouvoir.ts),
// le mois (mois.ts), l'Histoire et la fin du mandat (histoire.ts), et le jeu à deux (duo.ts).
import type { GameState, Player } from './types';
import { elyseeOn } from './elysee';
import { reformesDaily, reformesHooks, canLaunch, launchReforme } from './reformes';
import { calendrierDaily, rdvResolve } from './calendrier';
import { crisesDaily, criseResolve } from './crises';
import { syncCohab, cohabHooks, pmChoix, dissoudre, matignonConseil } from './cohabitation';
import { transitionDaily, transitionHooks, transitionResolve, legcampDaily, registerScenes } from './transition';
import { majoriteDaily, majoriteHooks, remaniementLarge } from './majorite';
import { pouvoirDaily, pouvoirHooks } from './pouvoir';
import { moisDaily } from './mois';
import { histoireDaily, histoireHooks, demission } from './histoire';
import { duoDaily, duoHooks, oppositionAction } from './duo';

function allHooks() {
  reformesHooks();
  cohabHooks();
  transitionHooks();
  majoriteHooks();
  pouvoirHooks();
  histoireHooks();
  duoHooks();
  registerScenes();
}

export function elysee2Daily(s: GameState) {
  allHooks();
  transitionDaily(s);
  reformesDaily(s);
  for (const pl of s.players) {
    if (pl.elysee) histoireDaily(s, pl);
    if (!elyseeOn(s, pl)) continue;
    syncCohab(s, pl);
    legcampDaily(s, pl);
    calendrierDaily(s, pl);
    crisesDaily(s, pl);
    majoriteDaily(s, pl);
    pouvoirDaily(s, pl);
    moisDaily(s, pl);
  }
  duoDaily(s);
}

const SCENES = new Set(['_rdv']);
/** Les actions du mode Élysée qui viennent de ces modules. */
export function elysee2Action(s: GameState, pl: Player, step: string, msgId: string, d: any): { ok: boolean; text: string; data?: any } {
  allHooks();
  if (step === 'transition') return transitionResolve(s, pl, msgId, d ?? {});
  if (step === 'motion' || step === 'contre_budget') return oppositionAction(s, pl, step);
  const m0 = pl.inbox.find((x) => x.id === msgId);
  if (step === 'rdv' && m0 && SCENES.has(m0.ref?.tpl ?? '') && !m0.resolved) return rdvResolve(s, pl, m0, d?.picks ?? []);
  if (!pl.elysee) return { ok: false, text: 'Tu n\'es pas à l\'Élysée.' };
  if (step === 'dissoudre') return dissoudre(s, pl);
  if (step === 'remaniement') return remaniementLarge(s, pl);
  if (step === 'demission') return demission(s, pl);
  if (step === 'portrait') {
    pl.elysee.portrait = String(d?.style ?? 'bureau');
    return { ok: true, text: 'Ton portrait officiel est choisi.' };
  }
  const m = pl.inbox.find((x) => x.id === msgId);
  if (!m || m.resolved) return { ok: false, text: 'C\'est déjà fait.' };
  if (step === 'crise' && m.ref?.tpl === '_crise') return criseResolve(s, pl, m, d ?? {});
  if (step === 'pmchoix' && m.ref?.tpl === '_pmchoix') return pmChoix(s, pl, m, d ?? {});
  return { ok: false, text: 'Action impossible.' };
}

export function reformeAction(s: GameState, pl: Player, id: string, conc: number, ordo?: boolean) {
  allHooks();
  const why = canLaunch(s, pl, id);
  if (why) return { ok: false, text: why };
  return launchReforme(s, pl, id, conc, ordo);
}

export function matignonAction(s: GameState, pl: Player, msgId: string, d: any) {
  allHooks();
  const m = pl.inbox.find((x) => x.id === msgId);
  if (!m || m.resolved || m.ref?.tpl !== '_conseil') return { ok: false, text: 'Ce Conseil est déjà clos.' };
  return matignonConseil(s, pl, m, d?.pick, d?.nom);
}
