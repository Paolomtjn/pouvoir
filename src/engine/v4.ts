// V4 (tome 2 + lot suivant du tome 1) : branche tous les nouveaux systèmes sur la boucle de jeu.
import type { GameState, Player } from './types';
import { registerTemplates, schedule, SPECIAL_HOOKS } from './events';
import { R, isHeadOfState, sendMsg, candidacyOf } from './core';
import { clamp } from './rng';
import { REL_TEMPLATES, relMonthly } from './rel';
import { VIE_TEMPLATES, pricesMonthly, snapshotHist, checkAchievements, bump } from './vie';
import { PARLEMENT_TEMPLATES, parlementDaily } from './parlement';
import { PARTIS_TEMPLATES, partisDaily } from './partis';
import { primaireDaily } from './primaire';
import { interDaily } from './international';
import { ATTAQUES_TEMPLATES, attaquesDaily } from './attaques';
import { SOCIETE_TEMPLATES, societeMonthly } from './societe';
import { EQUIPE_TEMPLATES, equipeDaily } from './equipe2';
import { RYTHME_TEMPLATES, rythmeDaily } from './rythme';
import { MONDE_TEMPLATES, mondeDaily } from './monde2';
import { ROLES_TEMPLATES, rolesDaily } from './roles';
import { hoursDaily } from './hours';
import { extrasDaily } from './extras';
import { MULTI2_TEMPLATES, multi2Daily, startDraft, setupTraitor, applyHandicap } from './multi2';
import { makeJournalist } from './roles';
import { ROLES2_TEMPLATES, roles2Daily, makeRole } from './roles2';
import { startPrologue } from './prologue';
import { applyLooks } from './looks';
import { addRealNames } from './names';
import type { PlayerSetup } from './world';

registerTemplates([...REL_TEMPLATES, ...VIE_TEMPLATES, ...PARLEMENT_TEMPLATES, ...PARTIS_TEMPLATES, ...SOCIETE_TEMPLATES, ...EQUIPE_TEMPLATES, ...RYTHME_TEMPLATES, ...MONDE_TEMPLATES, ...ROLES_TEMPLATES, ...ROLES2_TEMPLATES, ...MULTI2_TEMPLATES, ...ATTAQUES_TEMPLATES]);
SPECIAL_HOOKS._nego = () => '';
SPECIAL_HOOKS._hours = () => '';

/** Initialise les nouveautés dans une partie existante (les vieilles sauvegardes restent valables). */
export function migrateV4(s: GameState) {
  addRealNames(Object.values(s.pols).filter((p) => p.real).map((p) => p.name));
  s.priceIdx ??= 1;
  s.difficulty ??= 'normal';
  s.pace ??= 1;
  s.director ??= { lastCrisis: 0, crises: 0 };
  applyLooks(s); // V4.2 : visages des personnalités réelles
  for (const pl of s.players) {
    pl.role ??= 'politique';
    pl.stats2 ??= {};
  }
}

/** Les options de la partie (W-15 difficulté, W-16 départ aléatoire, options à deux) et le rôle de journaliste. */
export function applySetupOptions(s: GameState, setups: PlayerSetup[]) {
  const o = setups[0]?.options;
  if (o) {
    s.gameOptions = { ...o, applied: {} };
    s.difficulty = (o.difficulty as any) ?? 'normal';
    if (o.random) randomizeStart(s);
  }
  setups.forEach((st, i) => {
    const pl = s.players[i];
    if (pl && st.role === 'journaliste') makeJournalist(s, pl, st.media ?? 'monde');
    else if (pl && st.role && st.role !== 'politique') makeRole(s, pl, st.role, st.roleTarget);
    if (pl && st.prologue && st.custom) startPrologue(s, pl);
  });
  applyTwoPlayerOptions(s);
}
/** W-16 : mélanger la situation de départ pour ne jamais rejouer la même partie. */
export function randomizeStart(s: GameState) {
  for (const c of s.fr.pres.candidates) c.bias += R.normal(0, 0.3);
  for (const p of Object.values(s.pols)) {
    if (p.playerId) continue;
    for (const k of Object.keys(p.stats)) (p.stats as any)[k] = clamp((p.stats as any)[k] + R.int(-8, 8), 5, 99);
    p.sympathie = clamp(p.sympathie + R.int(-10, 10), -100, 100);
  }
  s.world.oil = clamp(s.world.oil + R.int(-25, 20), 60, 160);
  s.world.tension = clamp(s.world.tension + R.int(-15, 15), 20, 95);
  for (const pl of s.players) schedule(s, pl, R.pick(['cr_agri1', 'cr_rp1', 'cr_hop1', 'cr_mig1', 'cr_epi1']), R.int(10, 50), {});
}
function applyTwoPlayerOptions(s: GameState) {
  const o = s.gameOptions;
  if (!o || s.players.length < 2) return;
  o.applied ??= {};
  if (o.draft && !o.applied.draft) { o.applied.draft = true; startDraft(s); }
  if (o.traitor && !o.applied.traitor) { o.applied.traitor = true; setupTraitor(s); }
  if (o.handicap && !o.applied.handicap) { o.applied.handicap = true; applyHandicap(s, o.handicap); }
  if (o.coop && !o.applied.coop) {
    o.applied.coop = true;
    for (const pl of s.players) {
      pl.objectives.push({ id: 'coop', label: 'Objectif commun : que l\'un de vous deux gagne la présidentielle', done: false });
      pl.flags.alliance = 1;
    }
  }
}

const tryRun = (f: () => void) => {
  try {
    f();
  } catch (e) {
    console.error(e);
  }
};
/** Appelé chaque jour par la boucle principale. */
export function dailyV4(s: GameState) {
  tryRun(() => applyTwoPlayerOptions(s));
  tryRun(() => parlementDaily(s));
  tryRun(() => partisDaily(s));
  tryRun(() => primaireDaily(s));
  tryRun(() => interDaily(s));
  tryRun(() => attaquesDaily(s));
  tryRun(() => equipeDaily(s));
  tryRun(() => rythmeDaily(s));
  tryRun(() => mondeDaily(s));
  tryRun(() => rolesDaily(s));
  tryRun(() => roles2Daily(s));
  tryRun(() => multi2Daily(s));
  tryRun(() => hoursDaily(s));
  tryRun(() => extrasDaily(s));
  if (s.day % 30 === 15) tryRun(() => societeMonthly(s));
  if (s.day % 30 === 2) tryRun(() => pricesMonthly(s));
  for (const pl of s.players) {
    if (pl.gameOver) continue;
    if (s.day % 7 === 0) tryRun(() => snapshotHist(s, pl));
    if (s.day % 7 === 4) tryRun(() => checkAchievements(s, pl));
    if (s.day % 30 === 17) tryRun(() => relMonthly(s, pl));
    // 2I-01 / 2I-02 : le premier Conseil des ministres et le portrait officiel
    if (isHeadOfState(s, pl) && s.countries[pl.countryId].leaderId === pl.polId && !pl.flags.elyseeStart) {
      pl.flags.elyseeStart = 1;
      if (s.day > 5) {
        schedule(s, pl, '2i_conseil1', 1, {});
        schedule(s, pl, '2i_portrait', 6, {});
      }
    }
    // 2F-13 : la réunion de crise du parti après une élimination
    const P = s.fr.pres;
    if (s.day === P.round1 + 1 && P.r1 && P.r1[pl.polId] !== undefined && !P.finalists?.includes(pl.polId) && pl.partyId) schedule(s, pl, '2f_crise_parti', 0, {});
    // 2D-09 : la promo d'école pour les anciens des grandes écoles
    if (s.day === 20 && ['enarque', 'avocat', 'haut_fonctionnaire'].includes(s.pols[pl.polId].background)) schedule(s, pl, '2d_promo', 0, {});
    // 2N-21 : les promesses intenables reviennent hanter
    if (s.day % 30 === 25 && (pl.flags.promessesIntenables ?? 0) >= 3 && R.chance(0.3)) schedule(s, pl, 'promesse_rappel', 0, {});
    // G-29 / 2N-22 : le fact-checking du lendemain
    for (const sec of pl.secrets ?? []) {
      if (sec.kind === '2n_chiffre' && !pl.flags['fc_' + sec.id] && s.day - sec.day >= 1) {
        pl.flags['fc_' + sec.id] = 1;
        schedule(s, pl, 'factcheck', 0, { sec: sec.id });
      }
    }
  }
}

/** G-29 : le fact-checking. */
registerTemplates([
  {
    id: 'factcheck', who: 'any', w: 0, cd: 0, followup: true,
    make: (x, p) => {
      const media = R.pick(['Les Décodeurs', 'CheckNews', 'AFP Factuel', 'Vrai ou Faux (franceinfo)']);
      x.me.credibilite = clamp(x.me.credibilite - 3, 0, 100);
      const sec = x.pl.secrets?.find((k) => k.id === p.sec);
      if (sec) sec.stage = 'clos';
      return { from: media, role: 'Fact-checking', subject: `${media} : ton chiffre était faux`, body: `${media} a vérifié le chiffre que tu as lancé : il est faux. L'article est très partagé (crédibilité −3).`, choices: [{ id: 'reconnaitre', label: 'Reconnaître l\'erreur' }, { id: 'persister', label: 'Persister' }] };
    },
    res: {
      reconnaitre: (x) => { x.me.credibilite = clamp(x.me.credibilite + 1, 0, 100); return 'Tu reconnais l\'erreur. Ça limite les dégâts.'; },
      persister: (x) => { x.me.credibilite = clamp(x.me.credibilite - 2, 0, 100); x.me.notoriete = clamp(x.me.notoriete + 1, 0, 100); return 'Tu persistes. Ta base te suit, les autres décrochent.'; },
    },
  },
]);

export { afterElection } from './vie';
export { isHeadOfState, sendMsg, candidacyOf };
