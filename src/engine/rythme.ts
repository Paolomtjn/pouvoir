// Le rythme de la partie : metteur en scène (2E-01), saisons politiques (2E-02), enterrer une mauvaise nouvelle (2E-05),
// nouveaux visages (2E-10), retrait des anciens (2E-11), semaines de terrain (2E-12), compte à rebours (2E-13),
// rythme réglable (2E-14), poids des événements dans le temps (2O-104), événements locaux (2O-101).
import type { GameState, Player, Choice, Politician } from './types';
import type { Tpl } from './events';
import { RATE_HOOKS, WEIGHT_HOOKS, DELIVER_HOOKS, schedule } from './events';
import { clamp } from './rng';
import { R, addNews, nudge, dateOf, dayOf, uid, isHeadOfState, fmtDay } from './core';
import { genName } from './names';
import { DATA_TAGS } from './dataev';
import { THEMES } from '../data/themes';
import { aiSuccession } from './roles';
import { DEBATE_FORMATS } from './debats';

const ch = (id: string, label: string, tag?: string, cost?: number): Choice => ({ id, label, tag, cost });
const CRISIS_IDS = new Set(['attentat', 'emeutes', 'epidemie', 'catastrophe', 'cyber', 'petrole', 'greve_generale', 'chaine_preavis', 'migrants', 'agri_blocage', 'notation']);
const isCrisis = (id: string) => CRISIS_IDS.has(id) || (DATA_TAGS[id] ?? []).includes('crise');

export type Season = { id: string; name: string; desc: string; rate: number; boost?: Record<string, number> };
export function seasonOf(s: GameState, day = s.day): Season {
  const d = dateOf(s, day);
  const md = (d.getUTCMonth() + 1) * 100 + d.getUTCDate();
  if (md >= 1220 || md <= 105) return { id: 'treve', name: 'La trêve des confiseurs', desc: 'Les Français sont en famille : peu d\'actualité, mais une gaffe se remarque.', rate: 0.45 };
  if (md >= 714 && md <= 831) return { id: 'aout', name: 'Le mois d\'août', desc: 'Le pays est en vacances. Calme plat… sauf catastrophe.', rate: 0.5, boost: { crise: 1.3 } };
  if (md >= 901 && md <= 1015) return { id: 'rentree', name: 'La rentrée politique', desc: 'Universités d\'été, rentrée scolaire : tout le monde se remet en ordre de bataille.', rate: 1.3, boost: { annuel: 1.5, campagne: 1.3 } };
  if (md > 1015 && md < 1220) return { id: 'budget', name: 'La session budgétaire', desc: 'L\'automne du budget : tout tourne autour des impôts et des économies.', rate: 1.1, boost: { eco: 1.6, pouvoir: 1.3 } };
  if (md >= 301 && md <= 531) return { id: 'printemps', name: 'Le printemps social', desc: 'Grèves, manifestations, 1er Mai : la rue se réveille.', rate: 1.2, boost: { social: 2, crise: 1.2 } };
  if (md > 531 && md < 714) return { id: 'ete', name: 'Le début de l\'été', desc: 'Les derniers textes avant les vacances, les festivals, la canicule.', rate: 0.9, boost: { societe: 1.3 } };
  return { id: 'hiver', name: 'L\'hiver', desc: 'Le froid, les factures, la grippe : les sujets du quotidien dominent.', rate: 1, boost: { societe: 1.3, eco: 1.2 } };
}

RATE_HOOKS.push((s) => {
  let r = seasonOf(s).rate;
  r *= s.pace ?? 1;
  if (s.difficulty === 'facile') r *= 0.85;
  if (s.difficulty === 'difficile' || s.difficulty === 'realiste') r *= 1.15;
  return Math.min(0.9, r);
});
RATE_HOOKS.push((s, _pl, rate) => rate); // place pour d'autres réglages
WEIGHT_HOOKS.push((s, pl, t, w) => {
  const tags = DATA_TAGS[t.id] ?? [];
  const season = seasonOf(s);
  for (const k of tags) if (season.boost?.[k]) w *= season.boost[k];
  // le metteur en scène : après trois semaines calmes, une crise ; après une grosse crise, du répit
  if (isCrisis(t.id)) {
    const calm = s.day - (s.director?.lastCrisis ?? -30);
    w *= calm > 21 ? 2.2 : calm < 10 ? 0.25 : 1;
  }
  // 2O-101 : les événements locaux tombent plus souvent là où tu es implanté·e
  if (tags.includes('local') && s.pols[pl.polId].mandates.some((m) => m.includes(':') || m === 'depute')) w *= 1.8;
  return w;
});
DELIVER_HOOKS.push((s, pl, tplId) => {
  if (isCrisis(tplId)) s.director = { lastCrisis: s.day, crises: (s.director?.crises ?? 0) + 1 };
  if (isOffer(tplId)) pl.flags.lastOffer = s.day;
});
const isOffer = (id: string) => id.startsWith('y_') || (DATA_TAGS[id] ?? []).some((t) => t === 'tentation' || t === 'gris');
// les tentations ne s'enchaînent pas : après une offre, les suivantes se font rares pendant un mois
WEIGHT_HOOKS.push((s, pl, t, w) => (isOffer(t.id) && s.day - (pl.flags.lastOffer ?? -999) < 30 ? w * 0.15 : w));

/** 2E-13 : les prochaines échéances. */
export function upcoming(s: GameState, pl: Player): { label: string; day: number }[] {
  const out: { label: string; day: number }[] = [];
  const P = s.fr.pres;
  const add = (label: string, day?: number) => day !== undefined && day >= s.day && out.push({ label, day });
  if (pl.countryId === '250') {
    for (const d of P.debates ?? []) add('Débat télévisé', d);
    add('Clôture des parrainages', P.parrClose);
    add('1er tour de la présidentielle', P.round1);
    add('2nd tour de la présidentielle', P.round2);
    if (P.phase === 'entre2') add('Débat d\'entre-deux-tours', P.debatT2);
    for (const d of P.debatsPlus ?? []) {
      const F = DEBATE_FORMATS[d.format];
      if (!F) continue;
      if (d.kind === 'multi' && d.day < P.round1) add(`${F.nom} (${F.media})`, d.day);
      else if (d.kind === 'duel' && (d.a ? d.a === pl.polId || d.b === pl.polId : P.phase === 'entre2' && P.finalists?.includes(pl.polId))) add(`${F.nom} (${F.media})`, d.day);
    }
    const y = dateOf(s, s.day).getUTCFullYear();
    for (const yy of [2029, 2034]) if (yy >= y) add(`Européennes ${yy}`, dayOf(s, `${yy}-06-09`));
    for (const yy of [2032, 2038]) if (yy >= y) add(`Municipales ${yy}`, dayOf(s, `${yy}-03-15`));
    add('Budget à voter avant le', dayOf(s, `${dateOf(s, s.day).getUTCMonth() === 11 && dateOf(s, s.day).getUTCDate() > 18 ? y + 1 : y}-12-18`));
  }
  const party = pl.partyId ? s.parties[pl.partyId] : null;
  if (party?.congressDay) add(`Congrès de ${party.short}`, party.congressDay);
  const nextMonday = s.day + ((8 - dateOf(s, s.day).getUTCDay()) % 7 || 7);
  add('Prochain sondage et réunion d\'équipe', nextMonday);
  add('Prochains chiffres officiels', s.day + (30 - (s.day % 30)));
  const g = s.govs[pl.countryId];
  if (g && isHeadOfState(s, pl)) for (const a of [100, 365, 912]) add(a === 100 ? 'Les 100 jours' : a === 365 ? 'Un an de mandat' : 'La mi-mandat', g.since + a);
  return out.sort((a, b) => a.day - b.day).slice(0, 7);
}

/** Les nouvelles figures et les départs à la retraite, chaque mois de janvier. */
function yearly(s: GameState) {
  const fr = s.countries['250'];
  for (const p of Object.values(s.pols)) if (p.alive) {
    p.age += 1;
    if (p.avatar) p.avatar.age = p.age;
  }
  // 2E-11 : les plus âgés se retirent peu à peu
  for (const p of Object.values(s.pols)) {
    if (!p.alive || p.playerId || p.countryId !== '250' || p.age < 77) continue;
    if (s.fr.pres.candidates.some((c) => c.polId === p.id && c.status !== 'retire' && s.day < s.fr.pres.round2)) continue;
    if (R.chance((p.age - 75) / 12)) {
      p.role = 'Retiré·e de la vie politique';
      aiSuccession(s, p.id);
      p.notoriete = Math.max(10, p.notoriete - 30);
      addNews(s, '250', `${p.name} annonce son retrait de la vie politique`, 'politique');
    }
  }
  // 2E-10 : de nouveaux visages apparaissent
  const parties = fr.parties.map((id) => s.parties[id]).filter((p) => p && p.members > 5000);
  for (let i = 0; i < R.int(2, 3); i++) {
    const party = R.pick(parties);
    const g = R.chance(0.5) ? 'F' : 'H';
    const role = R.pick(['Député·e', 'Maire d\'une ville moyenne', 'Présidente de région', 'Jeune député·e', 'Maire remarqué·e']);
    const p: Politician = { id: uid(s, 'nf'), name: genName(R, g, 'France'), gender: g, age: R.int(29, 45), countryId: '250', partyId: party.id, role: role.replace('Présidente', g === 'F' ? 'Présidente' : 'Président'), background: R.pick(['avocat', 'enarque', 'militant', 'entrepreneur', 'enseignant', 'medecin']), traits: [], ideo: { ...party.ideo }, stats: { charisme: R.int(45, 80), eloquence: R.int(45, 80), competence: R.int(45, 80), integrite: R.int(40, 85), ambition: R.int(55, 95), loyaute: R.int(30, 80), imprevisibilite: R.int(10, 60), reseau: R.int(25, 60) }, notoriete: R.int(15, 35), sympathie: R.int(-5, 20), credibilite: 50, segImage: {}, skeletons: [], real: false, alive: true, avatar: { skin: R.int(0, 5), hair: g === 'F' ? R.int(3, 6) : R.int(0, 3), hairColor: R.int(0, 5), face: R.int(0, 2), glasses: R.chance(0.3), beard: g === 'H' && R.chance(0.25), suit: R.int(0, 5) }, mandates: [], fatigue: 0 } as Politician;
    s.pols[p.id] = p;
    addNews(s, '250', `Nouveau visage : ${p.name} (${party.short}), ${p.age} ans, ${p.role.toLowerCase()}, fait parler d'elle/lui`, 'politique');
  }
}

export function rythmeDaily(s: GameState) {
  const d = dateOf(s, s.day);
  if (d.getUTCMonth() === 0 && d.getUTCDate() === 2) yearly(s);
  const prev = seasonOf(s, s.day - 1);
  const cur = seasonOf(s);
  if (prev.id !== cur.id) addNews(s, '250', `${cur.name} : ${cur.desc}`, 'politique', 'Le Monde');
  // 2E-12 : une semaine sans crise devient une semaine de terrain
  if (s.day - (s.director?.lastCrisis ?? 0) === 28) for (const pl of s.players) if (!pl.gameOver) schedule(s, pl, 'semaine_terrain', 0, {});
}

export const RYTHME_TEMPLATES: Tpl[] = [
  {
    id: 'semaine_terrain', who: 'any', w: 0, cd: 0, followup: true,
    make: () => {
      const th = THEMES.slice().sort(() => R.next() - 0.5).slice(0, 3);
      return { from: 'dircom', role: 'Directeur·rice de la com', subject: 'Une semaine calme : à toi de fixer l\'agenda', body: 'Pas de crise, pas de polémique : c\'est une « semaine de terrain ». L\'occasion de placer tes sujets dans le débat.', choices: th.map((t) => ch('t_' + t.id, `Imposer le thème : ${t.name}`, 'Agenda')), p: { th: th.map((t) => t.id) } };
    },
    res: new Proxy({}, { get: (_t, key: string) => (typeof key === 'string' && key.startsWith('t_') ? (x: any) => {
      const id = key.slice(2);
      const t = (x.s.fr.topics ??= {});
      t[id] = clamp((t[id] ?? 20) + 15, 0, 100);
      nudge(x.me, { noto: 1.5, cred: 0.5 });
      return 'Tu imposes ton sujet : les plateaux en parlent toute la semaine.';
    } : undefined) }) as any,
  },
];

/** 2E-05 : une mauvaise nouvelle annoncée un vendredi d'été fait moins de bruit. */
export function buriedNews(s: GameState): number {
  const d = dateOf(s, s.day);
  const friday = d.getUTCDay() === 5;
  const summer = d.getUTCMonth() === 6 || d.getUTCMonth() === 7;
  return friday && summer ? 0.5 : friday ? 0.8 : 1;
}
export { fmtDay };
