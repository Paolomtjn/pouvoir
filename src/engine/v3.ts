// V3 (top 40) : sujets prioritaires, effets à retardement, équipe de campagne, stratégie, mandats locaux,
// soutiens des perdants, cohabitation, pacte écrit, explications, packs d'actualité, événements JSON,
// relation avec les médias, petite phrase, chaîne d'événements.
import type { Choice, GameState, Player, StaffMember, Pact } from './types';
import type { Ctx, Tpl } from './events';
import { registerTemplates, schedule, ctxOf, DELIVER_HOOKS, SPECIAL_HOOKS, TPL_BY_ID } from './events';
import { validatePack } from './validate';
import { Rng, clamp, hashStr } from './rng';
import { dist } from './ideology';
import { R, addNews, addPost, candidacyOf, computeShares, dateOf, isHeadOfState, nudge, playerOfPol, pollOf, presShares, sendMsg, uid, weekday, calibrate } from './core';
import { genName } from './names';
import { pickCommune, habitants } from './communes';
import { DEPTS, familyOfParty } from '../data/departements';
import { SEGMENTS } from '../data/france';
import { THEME_BY_ID } from '../data/themes';
import eventsJson from '../data/json/events.json';
import eventsTome2 from '../data/json/events-tome2.json';
import eventsRoles from '../data/json/events-roles.json';
import { resolveDebate, mirrorDebate } from './media';
import { registerDataEvents, type DataEvent } from './dataev';
export { registerDataEvents, dataEventToTpl, type DataEvent } from './dataev';

const ch = (id: string, label: string, tag?: string, cost?: number, money?: number): Choice => ({ id, label, tag, cost, money });

// ======================================================================
// B-11 · Les sujets prioritaires qui bougent
// ======================================================================
export const TOPIC_BASE: Record<string, number> = {
  pouvoir_achat: 70, securite: 50, immigration: 45, sante: 40, ecologie: 35, retraites: 35, logement: 35, travail: 35, dette: 30, ecole: 30,
  moyen_orient: 30, fiscalite: 25, ukraine: 25, drogues: 25, institutions: 20, societe: 20, europe: 20, tech: 15, agriculture: 15,
};
const TOPIC_BUMP: Record<string, [string, number][]> = {
  attentat: [['securite', 30]], emeutes: [['securite', 20]], fait_divers: [['securite', 10]], petrole: [['pouvoir_achat', 15]], epidemie: [['sante', 30]], epidemie2: [['sante', 15]],
  migrants: [['immigration', 20]], greve: [['travail', 12]], greve_generale: [['retraites', 12], ['travail', 10]], notation: [['dette', 20]], agri_blocage: [['agriculture', 25]],
  salon_agri: [['agriculture', 10]], usine: [['travail', 10]], cyber: [['tech', 12]], ukraine_aide: [['ukraine', 10]], catastrophe: [['ecologie', 12]], tech: [['tech', 10]],
  chaine_blocage: [['travail', 15], ['pouvoir_achat', 10]],
};
export function topics(s: GameState): Record<string, number> {
  if (!s.fr.topics) s.fr.topics = { ...TOPIC_BASE };
  return s.fr.topics;
}
export function bumpTopic(s: GameState, id: string, d: number) {
  const t = topics(s);
  t[id] = clamp((t[id] ?? 20) + d, 0, 100);
}
function topicsMonthly(s: GameState) {
  const t = topics(s);
  for (const k of Object.keys(TOPIC_BASE)) t[k] = clamp((t[k] ?? TOPIC_BASE[k]) + (TOPIC_BASE[k] - (t[k] ?? TOPIC_BASE[k])) * 0.25 + R.normal(0, 3), 0, 100);
  if (s.world.oil > 100) t.pouvoir_achat = clamp(t.pouvoir_achat + 5, 0, 100);
  const avg = (ids: string[]) => ids.reduce((a, k) => a + (t[k] ?? 20), 0) / ids.length / 100;
  s.fr.salience = {
    eco: clamp(0.75 + avg(['pouvoir_achat', 'dette', 'retraites', 'travail', 'fiscalite', 'logement']) * 1.2, 0.4, 2),
    auth: clamp(0.6 + avg(['securite', 'drogues', 'institutions']) * 1.3, 0.4, 2),
    souv: clamp(0.6 + avg(['immigration', 'europe', 'ukraine', 'moyen_orient']) * 1.4, 0.4, 2),
    soc: clamp(0.5 + avg(['societe', 'ecole', 'immigration']) * 1.1, 0.3, 2),
    env: clamp(0.45 + avg(['ecologie', 'agriculture']) * 1.3, 0.3, 2),
  };
  const top = Object.entries(t).sort((a, b) => b[1] - a[1]).slice(0, 5);
  addNews(s, '250', `Baromètre : les sujets qui comptent pour les Français — ${top.map(([k], i) => `${i + 1}. ${THEME_BY_ID[k]?.name ?? k}`).join(', ')}`, 'opinion', 'Ifop');
}

// ======================================================================
// M-07 · Effets à retardement
// ======================================================================
function processDelayed(s: GameState) {
  if (!s.delayed?.length) return;
  const due = s.delayed.filter((d) => d.day <= s.day);
  s.delayed = s.delayed.filter((d) => d.day > s.day);
  for (const d of due) {
    const g = s.govs[d.countryId];
    const c = s.countries[d.countryId];
    if (g) {
      g.mods ??= { growth: 0, unemployment: 0, deficit: 0, tension: 30 };
      g.mods.growth += d.fx.growth ?? 0;
      g.mods.unemployment += d.fx.unemployment ?? 0;
      g.mods.deficit += d.fx.deficit ?? 0;
    }
    if (d.fx.approval) c.approval = clamp(c.approval + d.fx.approval, 1, 97);
    addNews(s, d.countryId, `Deux ans après, les effets de « ${d.label} » se font sentir${(d.fx.growth ?? 0) > 0 ? ' : l\'économie en profite' : (d.fx.growth ?? 0) < 0 ? ' : l\'activité ralentit' : ''}`, 'eco', 'Les Échos', (d.fx.growth ?? 0) >= 0 ? 'pos' : 'neg');
  }
}

// ======================================================================
// D-01 / D-02 · L'équipe de campagne
// ======================================================================
export const STAFF_ROLES: { id: string; name: string; effect: string }[] = [
  { id: 'directeur', name: 'Directeur·rice de campagne', effect: 'Un très bon directeur te donne un créneau de plus par semaine et plus de promesses de parrainages.' },
  { id: 'dircom', name: 'Directeur·rice de la com', effect: 'Tes interviews réussissent plus souvent.' },
  { id: 'plume', name: 'Plume', effect: 'Tes conférences de presse, allocutions et meetings marquent davantage.' },
  { id: 'tresorier', name: 'Trésorier·e', effect: 'Tes levées de fonds rapportent plus, et il/elle sait garder un secret.' },
  { id: 'conseiller', name: 'Conseiller·e politique', effect: 'Tu cernes plus vite les personnalités (loyauté, ambition).' },
  { id: 'numerique', name: 'Responsable du numérique', effect: 'Tes posts touchent plus de monde et font moins de bad buzz.' },
  { id: 'porteparole', name: 'Porte-parole', effect: 'Ta notoriété monte un peu chaque semaine.' },
  { id: 'avocat', name: 'Avocat·e pénaliste', effect: 'Fait traîner les procédures et baisser les peines si une affaire arrive devant les juges.' },
  { id: 'stagiaire', name: 'Stagiaire', effect: 'Pas cher et progresse vite… mais peut faire une bourde sur les réseaux.' },
];
export function mkStaff(rng: Rng, role: string, region: string, base = 50): StaffMember {
  const g = rng.chance(0.5) ? 'F' : 'H';
  const talent = clamp(Math.round(rng.normal(base, 15)), 15, 98);
  return { id: 'st' + rng.int(1e5, 1e6), role, name: genName(rng, g, region), talent, loyalty: clamp(Math.round(rng.normal(60, 15)), 15, 98), discretion: clamp(Math.round(rng.normal(55, 18)), 10, 98), network: clamp(Math.round(rng.normal(50, 15)), 10, 95), salary: Math.round(3 + talent / 12 + rng.next() * 2) };
}
export function ensureStaff(s: GameState, pl: Player) {
  if (pl.staffV3) return;
  const rng = new Rng(hashStr(pl.polId + 'staff'));
  const region = s.countries[pl.countryId].id === '250' ? 'France' : s.countries[pl.countryId].region;
  pl.staffV3 = ['directeur', 'dircom', 'tresorier', 'conseiller'].map((r) => {
    const m = mkStaff(rng, r, region, 48);
    if (r === 'dircom') m.name = pl.staff.dircom;
    if (r === 'tresorier') m.name = pl.staff.tresorier;
    if (r === 'conseiller') m.name = pl.staff.conseiller;
    if (r === 'directeur') m.name = pl.staff.secretaire;
    return m;
  });
}
export function staffBonus(pl: Player, role: string): number {
  const m = pl.staffV3?.find((x) => x.role === role);
  return m ? (m.talent - 50) / 50 : -0.2;
}
/** Le « mercato » des conseillers : 6 profils disponibles cette semaine (même liste chez les deux joueurs). */
export function staffMarket(s: GameState, pl: Player): StaffMember[] {
  const week = Math.floor(s.day / 7);
  const rng = new Rng(hashStr(`mercato|${pl.id}|${week}`));
  const region = pl.countryId === '250' ? 'France' : s.countries[pl.countryId].region;
  const hired = new Set((pl.staffV3 ?? []).map((m) => m.id));
  return Array.from({ length: 6 }, () => mkStaff(rng, rng.pick(STAFF_ROLES).id, region, rng.chance(0.3) ? 68 : 52)).filter((m) => !hired.has(m.id));
}
export function hireStaff(s: GameState, pl: Player, id: string): string {
  ensureStaff(s, pl);
  const m = staffMarket(s, pl).find((x) => x.id === id);
  if (!m) return 'Ce profil n\'est plus disponible.';
  const old = pl.staffV3!.find((x) => x.role === m.role);
  pl.staffV3 = pl.staffV3!.filter((x) => x.role !== m.role);
  pl.staffV3.push(m);
  if (m.role === 'dircom') pl.staff.dircom = m.name;
  if (m.role === 'tresorier') pl.staff.tresorier = m.name;
  if (m.role === 'conseiller') pl.staff.conseiller = m.name;
  if (m.role === 'directeur') pl.staff.secretaire = m.name;
  if (old) departure(s, pl, old);
  return `${m.name} rejoint ton équipe (${STAFF_ROLES.find((r) => r.id === m.role)?.name}).`;
}
export function fireStaff(s: GameState, pl: Player, role: string): string {
  const m = pl.staffV3?.find((x) => x.role === role);
  if (!m) return 'Personne à ce poste.';
  pl.staffV3 = pl.staffV3!.filter((x) => x.role !== role);
  departure(s, pl, m);
  return `${m.name} quitte ton équipe.`;
}
function departure(s: GameState, pl: Player, m: StaffMember) {
  const me = s.pols[pl.polId];
  if (m.loyalty < 50 && R.chance(0.4)) {
    const sec = pl.secrets?.find((k) => k.stage === 'cache');
    if (sec && R.chance(0.5)) {
      sec.stage = 'article';
      schedule(s, pl, 'secret_article', R.int(3, 12), { sec: sec.id });
    } else addNews(s, me.countryId, `Un ancien proche de ${me.name} règle ses comptes dans la presse`, 'polemique', 'Le Parisien', 'neg');
  }
}
function staffWeekly(s: GameState, pl: Player) {
  ensureStaff(s, pl);
  const me = s.pols[pl.polId];
  const party = pl.partyId ? s.parties[pl.partyId] : null;
  const cost = pl.staffV3!.reduce((a, m) => a + m.salary, 0) / 4.3 / 1000;
  if (party) party.treasury = Math.max(0, Math.round((party.treasury - cost) * 1000) / 1000);
  const dir = pl.staffV3!.find((m) => m.role === 'directeur');
  const cand = candidacyOf(s, me.id);
  if (dir && cand && s.day < s.fr.pres.parrClose) cand.promesses = Math.round(cand.promesses + Math.max(0, dir.talent - 40) / 6);
  const pp = pl.staffV3!.find((m) => m.role === 'porteparole');
  if (pp) nudge(me, { noto: (pp.talent - 40) / 120 });
  const cons = pl.staffV3!.find((m) => m.role === 'conseiller');
  if (cons) {
    const pool = Object.values(s.pols).filter((p) => p.countryId === pl.countryId && p.notoriete > 40 && !p.playerId);
    if (pool.length) {
      const p = R.pick(pool);
      pl.knowledge[p.id] = clamp((pl.knowledge[p.id] ?? 20) + cons.talent / 8, 0, 100);
    }
  }
  for (const m of pl.staffV3!) {
    m.talent = clamp(m.talent + 0.05, 0, 99);
    if (m.discretion < 40 && m.loyalty < 50 && R.chance(0.025)) {
      addNews(s, me.countryId, `« Off » : un membre de l'équipe de ${me.name} raconte les coulisses de la campagne`, 'polemique', 'Le Canard enchaîné', 'neg');
      nudge(me, { symp: -1.5, cred: -1 });
    }
  }
}

// ======================================================================
// K-26 · La stratégie de campagne (façon tactique FM)
// ======================================================================
export const LIGNES = [
  { id: 'rassembler', name: 'Rassembler', desc: 'Moins de rejet et plus de crédibilité, mais une base moins enthousiaste.' },
  { id: 'cliver', name: 'Cliver', desc: 'Ta base s\'enflamme et on parle de toi, mais ton rejet monte.' },
  { id: 'cibler', name: 'Cibler une catégorie', desc: 'Tout pour une catégorie d\'électeurs, un peu au détriment des autres.' },
];
export const TONS = [
  { id: 'offensif', name: 'Offensif', desc: 'Tes attaques portent plus, la dynamique bouge davantage, ta crédibilité s\'use un peu.' },
  { id: 'apaise', name: 'Apaisé', desc: 'Ta crédibilité monte doucement, mais on parle moins de toi.' },
];
function strategyWeekly(s: GameState, pl: Player) {
  const st = pl.strategy;
  if (!st) return;
  const me = s.pols[pl.polId];
  const cand = candidacyOf(s, me.id);
  if (st.ligne === 'rassembler') {
    nudge(me, { symp: 0.6, cred: 0.3 });
    if (cand) cand.enthusiasm = clamp((cand.enthusiasm ?? 50) - 1.5, 0, 100);
  } else if (st.ligne === 'cliver') {
    nudge(me, { symp: -0.5, noto: 0.5 });
    if (cand) cand.enthusiasm = clamp((cand.enthusiasm ?? 50) + 2.5, 0, 100);
  } else if (st.ligne === 'cibler' && st.cible) {
    const seg: Record<string, number> = Object.fromEntries(SEGMENTS.map((x) => [x.id, x.id === st.cible ? 1.2 : -0.15]));
    nudge(me, { seg });
  }
  if (st.ton === 'offensif') {
    nudge(me, { noto: 0.6, cred: -0.2 });
    if (cand) cand.momentum += R.normal(0, 0.02);
  } else nudge(me, { cred: 0.4, noto: -0.1 });
}

// ======================================================================
// T-02 · Le conseiller qui explique
// ======================================================================
function snapshot(s: GameState, pl: Player) {
  const me = s.pols[pl.polId];
  const c = s.countries[pl.countryId];
  let seg: Record<string, number> = {};
  let total = 0;
  if (c.id === '250' && candidacyOf(s, me.id)) {
    const r = presShares(s);
    seg = Object.fromEntries(Object.entries(r.bySeg).map(([k, v]) => [k, v[me.id] ?? 0]));
    total = r.shares[me.id] ?? 0;
  }
  pl.snap = { day: s.day, seg, total, approval: c.approval };
}
export function explain(s: GameState, pl: Player): string[] {
  const me = s.pols[pl.polId];
  const c = s.countries[pl.countryId];
  const out: string[] = [];
  const snap = pl.snap;
  if (isHeadOfState(s, pl)) {
    const g = s.govs[c.id];
    const comp = g ? g.ministers.reduce((a, m) => a + (s.pols[m.polId]?.stats.competence ?? 50), 0) / Math.max(1, g.ministers.length) : 50;
    const f: [string, number][] = [
      ['la croissance', (c.growth - 1) * 0.5],
      ['l\'inflation', -(c.inflation - 2.5) * 0.25],
      ['la compétence de tes ministres', (comp - 55) * 0.03],
      ['la tension sociale', g?.mods ? (40 - g.mods.tension) * 0.015 : 0],
      [g?.graceUntil && g.graceUntil > s.day ? 'l\'état de grâce' : 'l\'usure du pouvoir', g?.graceUntil && g.graceUntil > s.day ? 0.3 : -0.5],
    ];
    out.push(`Popularité : ${Math.round(c.approval)} %${snap ? ` (${c.approval - snap.approval >= 0 ? '+' : ''}${(c.approval - snap.approval).toFixed(1)} depuis le ${snap.day > 0 ? 'dernier point' : 'début'})` : ''}.`);
    out.push('Chaque mois, ta popularité bouge à cause de :');
    for (const [l, v] of f.sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))) out.push(`• ${l} : ${v >= 0 ? '+' : ''}${v.toFixed(2)} point/mois`);
  } else if (c.id === '250' && candidacyOf(s, me.id)) {
    const r = presShares(s);
    const cur = r.shares[me.id] ?? 0;
    out.push(`Intentions de vote (modèle) : ${cur.toFixed(1)} %${snap?.total ? ` (${cur - snap.total >= 0 ? '+' : ''}${(cur - snap.total).toFixed(1)} pt en une semaine)` : ''}.`);
    if (snap?.seg) {
      const diffs = SEGMENTS.map((x) => [x.name, (r.bySeg[x.id]?.[me.id] ?? 0) - (snap.seg[x.id] ?? 0)] as [string, number]).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, 3);
      out.push('Ce qui a le plus bougé :');
      for (const [n, d] of diffs) out.push(`• ${n} : ${d >= 0 ? '+' : ''}${d.toFixed(1)} pt`);
    }
    const cand = candidacyOf(s, me.id)!;
    out.push(`Dynamique ${Math.round(cand.momentum * 250)}, enthousiasme ${Math.round(cand.enthusiasm ?? 50)}, notoriété ${Math.round(me.notoriete)}, crédibilité ${Math.round(me.credibilite)}.`);
  } else out.push(`Notoriété ${Math.round(me.notoriete)}, opinion ${Math.round(me.sympathie)}, crédibilité ${Math.round(me.credibilite)}.`);
  const recent = pl.log.filter((l) => l.day > s.day - 10).slice(0, 5);
  if (recent.length) {
    out.push('Ce que tu as fait ces derniers jours :');
    for (const l of recent) out.push(`• ${l.text}`);
  }
  return out;
}

// ======================================================================
// X-02 / V-01 · Événements au format de données et packs d'actualité
// ======================================================================
registerDataEvents((eventsJson as any).events as DataEvent[]);
registerDataEvents((eventsTome2 as any).events as DataEvent[]);
registerDataEvents((eventsRoles as any).events as DataEvent[]);

/** Applique un pack d'actualité (V-01). Format décrit dans docs/pack-exemple.json. */
export function applyPack(s: GameState, pack: any): string {
  if (!pack || pack.pouvoirPack !== 1) return 'Ce fichier n\'est pas un pack d\'actualité Pouvoir.';
  // 2A-50 : le vérificateur signale les erreurs avant d'appliquer le pack
  const errs = validatePack(pack, new Set(Object.keys(TPL_BY_ID)));
  if (errs.length) return `Le pack contient ${errs.length} erreur(s), il n'a pas été appliqué : ${errs.slice(0, 3).join(' ; ')}`;
  const done: string[] = [];
  for (const p of pack.politicians ?? []) {
    const pol = s.pols[p.id];
    if (!pol) continue;
    for (const k of ['name', 'role', 'partyId', 'notoriete', 'sympathie', 'credibilite', 'age']) if (p[k] !== undefined) (pol as any)[k] = p[k];
  }
  if (pack.politicians?.length) done.push(`${pack.politicians.length} personnalités mises à jour`);
  for (const c of pack.countries ?? []) {
    const ct = s.countries[c.id];
    if (!ct) continue;
    for (const k of ['leader', 'leaderTitle', 'notes', 'approval', 'growth', 'unemployment', 'inflation']) if (c[k] !== undefined) (ct as any)[k] = c[k];
  }
  if (pack.countries?.length) done.push(`${pack.countries.length} pays mis à jour`);
  if (pack.polls?.targets) {
    const cands = s.fr.pres.candidates.filter((c) => pack.polls.targets[c.polId] !== undefined && c.status !== 'retire');
    calibrate(s, cands, pack.polls.targets);
    done.push('sondages recalés');
  }
  if (pack.events?.length) {
    s.packEvents = [...(s.packEvents ?? []), ...pack.events];
    registerDataEvents(pack.events);
    done.push(`${pack.events.length} événements ajoutés`);
  }
  if (pack.news?.length) for (const n of pack.news) addNews(s, n.country ?? '250', n.title, 'pack', n.media ?? 'AFP');
  (s.packs ??= []).push(pack.name ?? 'Pack');
  return `Pack « ${pack.name ?? 'sans nom'} » appliqué : ${done.join(', ') || 'rien à changer'}.`;
}

// ======================================================================
// S-05 · Le pacte écrit entre joueurs
// ======================================================================
export const CLAUSES: { id: string; label: string; who: 'A' | 'B' | 'AB' }[] = [
  { id: 'noattack', label: 'On ne s\'attaque plus (ni attaques, ni déstabilisation)', who: 'AB' },
  { id: 'retrait', label: 'Tu retires ta candidature à la présidentielle', who: 'B' },
  { id: 'pm', label: 'Si je suis élu·e, je te nomme Premier ministre', who: 'A' },
  { id: 'finance', label: 'Je verse 0,5 M€ à ton parti dès la signature', who: 'A' },
  { id: 'lois', label: 'Tes députés votent mes lois', who: 'B' },
  { id: 'desist', label: 'Accord de désistement aux législatives', who: 'AB' },
  { id: 'circos', label: 'On se partage les circonscriptions', who: 'AB' },
  { id: 'referendum', label: 'Référendum commun sur une grande réforme', who: 'AB' },
  { id: 'soutien2t', label: 'Celui qui est éliminé soutient l\'autre au 2nd tour', who: 'AB' },
  { id: 'ministere', label: 'Si je gagne, tu as un grand ministère', who: 'A' },
  { id: 'nodebauche', label: 'On ne débauche pas les élus de l\'autre', who: 'AB' },
];
/** Le texte d'une clause, vu par celui qui reçoit le pacte. */
export function clauseForReceiver(id: string, fromName: string): string {
  const m: Record<string, string> = {
    noattack: 'Vous ne vous attaquez plus (ni attaques, ni déstabilisation)',
    retrait: 'Tu retires ta candidature à la présidentielle',
    pm: `Si ${fromName} est élu·e, il/elle te nomme Premier ministre`,
    finance: `${fromName} verse 0,5 M€ à ton parti dès la signature`,
    lois: `Tes députés votent les lois de ${fromName}`,
    desist: 'Accord de désistement aux législatives',
    circos: 'Vous vous partagez les circonscriptions',
    referendum: 'Un référendum commun sur une grande réforme',
    soutien2t: 'Celui qui est éliminé soutient l\'autre au 2nd tour',
    ministere: `Si ${fromName} gagne, tu as un grand ministère`,
    nodebauche: 'Vous ne débauchez pas les élus de l\'autre',
  };
  return m[id] ?? id;
}
export function proposePact(s: GameState, pl: Player, clauses: string[], days: number, secret = false): string {
  const other = s.players.find((p) => p.id !== pl.id);
  if (!other) return 'Pas d\'autre joueur.';
  const pact: Pact = { id: uid(s, 'pact'), from: pl.id, to: other.id, clauses, day: s.day, until: s.day + days, status: 'propose', secret };
  (s.pacts ??= []).push(pact);
  const me = s.pols[pl.polId];
  sendMsg(s, other, {
    kind: 'event', urgent: true, from: me.name, role: 'Proposition de pacte', subject: `${me.name} te propose un pacte`,
    body: `Durée : ${days} jours. Clauses :\n${clauses.map((c) => '• ' + clauseForReceiver(c, me.name)).join('\n')}\n\nLe jeu enregistre le pacte. Le trahir coûte cher en crédibilité.`,
    choices: [ch('signer', 'Signer le pacte', 'Alliance'), ch('refuser', 'Refuser')],
    ref: { tpl: '_pacte', p: { id: pact.id } },
  });
  return 'Pacte proposé. Il faut maintenant que l\'autre joueur signe.';
}
export function answerPact(s: GameState, pl: Player, pactId: string, ok: boolean): string {
  const pact = s.pacts?.find((p) => p.id === pactId);
  if (!pact || pact.status !== 'propose') return 'Ce pacte n\'est plus valable.';
  const A = s.players.find((p) => p.id === pact.from)!;
  if (!ok) {
    pact.status = 'refuse';
    sendMsg(s, A, { kind: 'info', from: s.pols[pl.polId].name, role: 'Réponse', subject: 'Pacte refusé', body: `${s.pols[pl.polId].name} refuse ton pacte.` });
    return 'Tu refuses le pacte.';
  }
  pact.status = 'actif';
  if (pact.clauses.includes('finance')) {
    const pa = A.partyId ? s.parties[A.partyId] : null;
    const pb = pl.partyId ? s.parties[pl.partyId] : null;
    if (pa && pb) {
      pa.treasury = Math.max(0, pa.treasury - 0.5);
      pb.treasury += 0.5;
    }
  }
  if (pact.clauses.includes('desist')) {
    if (A.partyId && pl.partyId) {
      A.ally = pl.partyId;
      pl.ally = A.partyId;
    }
  }
  // 2A-36 : un pacte public rapporte en crédibilité ; un pacte secret peut fuiter
  if (!pact.secret) {
    addNews(s, '250', `${s.pols[A.polId].name} et ${s.pols[pl.polId].name} scellent un accord`, 'politique');
    nudge(s.pols[A.polId], { cred: 2 });
    nudge(s.pols[pl.polId], { cred: 2 });
  }
  if (pact.clauses.includes('circos') && A.partyId && pl.partyId) {
    A.ally = pl.partyId;
    pl.ally = A.partyId;
  }
  sendMsg(s, A, { kind: 'info', from: s.pols[pl.polId].name, role: 'Réponse', subject: 'Pacte signé', body: `${s.pols[pl.polId].name} signe ton pacte.` });
  return 'Pacte signé et enregistré.';
}
export function betray(s: GameState, pact: Pact, breakerId: string, why: string) {
  if (pact.status !== 'actif') return;
  pact.status = 'trahi';
  pact.breaker = breakerId;
  const br = s.players.find((p) => p.id === breakerId)!;
  const vic = s.players.find((p) => p.id !== breakerId)!;
  const bp = s.pols[br.polId];
  nudge(bp, { cred: -8, symp: -4 });
  br.partyConfidence = clamp((br.partyConfidence ?? 60) - 6, 0, 100);
  addNews(s, '250', `Trahison : ${bp.name} rompt son pacte avec ${s.pols[vic.polId].name} (${why})`, 'politique', 'Le Monde', 'neg');
  sendMsg(s, vic, { kind: 'info', urgent: false, from: 'Ta cellule de veille', role: 'Trahison', subject: `${bp.name} a trahi votre pacte`, body: `Motif : ${why}. Sa crédibilité en prend un coup.` });
}
/** Vérifie les pactes chaque jour, et à chaque attaque. */
export function checkPacts(s: GameState, attackerId?: string) {
  for (const pact of s.pacts ?? []) {
    if (pact.status !== 'actif') continue;
    if (s.day > pact.until) {
      pact.status = 'expire';
      continue;
    }
    if (attackerId && pact.clauses.includes('noattack') && (attackerId === pact.from || attackerId === pact.to)) betray(s, pact, attackerId, 'attaque contre son partenaire');
    const B = s.players.find((p) => p.id === pact.to);
    const A = s.players.find((p) => p.id === pact.from);
    if (!A || !B) continue;
    if (pact.clauses.includes('retrait') && s.day >= Math.min(pact.until, s.fr.pres.parrClose) && candidacyOf(s, B.polId)) betray(s, pact, B.id, 'il/elle ne s\'est pas retiré·e de la présidentielle');
    const g = s.govs['250'];
    if (pact.clauses.includes('pm') && g && g.headId === A.polId && s.day - g.since > 30 && g.pmId !== B.polId) betray(s, pact, A.id, 'il/elle n\'a pas nommé son partenaire à Matignon');
    if (pact.clauses.includes('ministere') && g && g.headId === A.polId && s.day - g.since > 30 && !g.ministers.some((m) => m.polId === B.polId) && g.pmId !== B.polId) betray(s, pact, A.id, 'il/elle n\'a pas donné de ministère à son partenaire');
    // soutien au 2nd tour : l'éliminé soutient automatiquement l'autre
    const P = s.fr.pres;
    if (pact.clauses.includes('soutien2t') && P.finalists && s.day === P.round1 + 1) {
      for (const [x, y] of [[A, B], [B, A]] as const) if (!P.finalists.includes(x.polId) && P.finalists.includes(y.polId)) {
        const cy = candidacyOf(s, y.polId);
        if (cy) cy.momentum += ((P.r1?.[x.polId] ?? 5) / 100) * 0.8;
        addNews(s, '250', `Comme promis, ${s.pols[x.polId].name} appelle à voter pour ${s.pols[y.polId].name}`, 'election');
      }
    }
    // pacte secret : risque de fuite chaque mois
    if (pact.secret && s.day % 30 === 8 && R.chance(0.05)) {
      pact.secret = false;
      nudge(s.pols[A.polId], { cred: -4, symp: -2 });
      nudge(s.pols[B.polId], { cred: -4, symp: -2 });
      addNews(s, '250', `Révélations : un pacte secret liait ${s.pols[A.polId].name} et ${s.pols[B.polId].name}`, 'polemique', 'Le Canard enchaîné', 'neg');
    }
  }
}
/** Bonus de vote pour les députés d'un partenaire (clause « lois »). */
export function pactVoteBonus(s: GameState, headPlayer: Player | undefined, partyIds: string[]): number {
  if (!headPlayer) return 0;
  for (const pact of s.pacts ?? []) {
    if (pact.status !== 'actif' || !pact.clauses.includes('lois') || pact.from !== headPlayer.id) continue;
    const B = s.players.find((p) => p.id === pact.to);
    if (B?.partyId && partyIds.includes(B.partyId)) return 0.6;
  }
  return 0;
}

// ======================================================================
// S-01 · La cohabitation
// ======================================================================
/** Le joueur peut-il gouverner (président ou Premier ministre) ? */
export function govRole(s: GameState, pl: Player): 'president' | 'pm' | null {
  const c = s.countries[pl.countryId];
  if (c.leaderId === pl.polId) return 'president';
  const g = s.govs[c.id];
  if (g?.pmId === pl.polId) return 'pm';
  return null;
}
export const DOMAINE_RESERVE = ['Armées', 'Affaires étrangères'];
function checkCohabitation(s: GameState) {
  const fr = s.countries['250'];
  const g = s.govs['250'];
  if (!g || s.players.length < 2) return;
  const pres = s.players.find((p) => p.polId === fr.leaderId);
  const other = s.players.find((p) => p.id !== pres?.id && p.countryId === '250' && p.partyId);
  if (!pres || !other || g.pmId === other.polId) return;
  if (pres.elysee?.stage === 'ok') return; // en mode Élysée, le choix du Premier ministre après les législatives s'en charge
  const ch = fr.chambers[0];
  const top = ch.groups.slice().sort((a, b) => b.seats - a.seats)[0];
  if (!top?.partyIds.includes(other.partyId!)) return;
  if ((pres.flags.cohabAsked ?? -999) > s.day - 60) return;
  pres.flags.cohabAsked = s.day;
  schedule(s, pres, 'cohabitation', 0, { other: other.id });
}

// ======================================================================
// Modèles d'événements de la V3
// ======================================================================
const V3_TEMPLATES: Tpl[] = [
  {
    id: 'cohabitation', who: 'chef', w: 0, cd: 0, followup: true,
    make: (x, p) => {
      const other = x.s.players.find((q) => q.id === p.other);
      if (!other) return null;
      const op = x.s.pols[other.polId];
      return {
        from: 'conseiller', role: 'Secrétaire général·e', subject: 'Cohabitation : la majorité est chez ton adversaire',
        body: `Le parti de ${op.name} (l'autre joueur) est le premier groupe à l'Assemblée. La logique institutionnelle voudrait que tu le/la nommes Premier ministre : il/elle gouvernerait la politique intérieure, toi tu garderais la défense et les affaires étrangères.`,
        choices: [ch('nommer', `Nommer ${op.name} à Matignon`, 'Cohabitation'), ch('refuser', 'Nommer quelqu\'un d\'autre', 'Bras de fer')],
        urgent: true,
        p,
      };
    },
    res: {
      nommer: (x, p) => {
        const other = x.s.players.find((q) => q.id === p.other)!;
        const g = x.gov!;
        if (g.pmId) x.s.pols[g.pmId].role = 'Ancien Premier ministre';
        g.pmId = other.polId;
        x.s.pols[other.polId].role = 'Premier ministre';
        x.c.hog = other.polId;
        addNews(x.s, x.c.id, `Cohabitation : ${x.s.pols[other.polId].name} nommé·e Premier ministre`, 'institutions', 'TF1');
        sendMsg(x.s, other, { kind: 'event', urgent: true, from: 'Palais présidentiel', role: 'Nomination', subject: 'Tu es Premier ministre !', body: 'Tu gouvernes la politique intérieure : lois, budget, ministres (sauf Armées et Affaires étrangères, le domaine réservé du président). L\'onglet Gouvernement est à toi.', choices: [{ id: 'ok', label: 'Au travail' }], ref: { tpl: '_ok', p: {} } });
        return 'Tu entres en cohabitation. Ton adversaire gouverne le pays au quotidien.';
      },
      refuser: (x) => {
        x.c.approval = clamp(x.c.approval - 5, 1, 97);
        x.c.democracy = clamp(x.c.democracy - 2, 0, 100);
        addNews(x.s, x.c.id, `${x.me.name} refuse la cohabitation : crise institutionnelle`, 'institutions', 'Le Monde', 'neg');
        return 'Tu refuses. L\'opposition menace de censurer chaque gouvernement que tu nommeras.';
      },
    },
  },
  {
    id: 'soutien_perdant', who: 'any', w: 0, cd: 0, followup: true,
    make: (x, p) => {
      const loser = x.s.pols[p.id];
      if (!loser) return null;
      return {
        from: 'conseiller', role: 'Directeur·rice de campagne', subject: `Négocier le soutien de ${loser.name} (${p.score.toFixed(1)} %)`,
        body: `${loser.name} a été éliminé·e au premier tour avec ${p.score.toFixed(1)} %. Son équipe est prête à discuter. Que proposes-tu en échange d'un appel à voter pour toi ?`,
        choices: [ch('ministere', 'Lui promettre un grand ministère', 'Poste'), ch('mesure', 'Reprendre une de ses mesures phares', 'Programme'), ch('rien', 'Ne rien proposer')],
        urgent: true,
        p,
      };
    },
    res: {
      ministere: (x, p) => soutien(x, p, 0.3, 'un grand ministère'),
      mesure: (x, p) => soutien(x, p, 0.18, 'une mesure de son programme'),
      rien: (x, p) => soutien(x, p, 0, ''),
    },
  },
  {
    id: 'exclu_media', who: 'any', w: 1.6, cd: 50,
    cond: (x) => Object.keys(x.pl.flags).some((k) => k.startsWith('rel_') && x.pl.flags[k] >= 20),
    make: (x) => {
      const k = Object.keys(x.pl.flags).filter((f) => f.startsWith('rel_') && x.pl.flags[f] >= 20);
      const mid = R.pick(k).slice(4);
      const m = x.s.medias[mid];
      if (!m) return null;
      return {
        from: 'dircom', role: 'Directeur·rice de la com', subject: `${m.name} te propose une exclusivité`,
        body: `Tu as soigné ta relation avec ${m.name}. La rédaction te propose de leur réserver une annonce en exclusivité.`,
        choices: [ch('oui', 'Leur donner l\'exclusivité', 'Relation'), ch('non', 'Garder l\'annonce pour tout le monde')],
        p: { mid },
      };
    },
    res: {
      oui: (x, p) => {
        nudge(x.me, { noto: 3, cred: 1 });
        x.pl.flags['rel_' + p.mid] = (x.pl.flags['rel_' + p.mid] ?? 0) + 8;
        for (const f of Object.keys(x.pl.flags)) if (f.startsWith('rel_') && f !== 'rel_' + p.mid) x.pl.flags[f] -= 2;
        addNews(x.s, x.c.id, `EXCLUSIF — ${x.me.name} se confie à ${x.s.medias[p.mid]?.name}`, 'media', x.s.medias[p.mid]?.name);
        return 'Ton annonce fait la une. Les autres rédactions sont un peu vexées.';
      },
      non: () => 'Tu restes équitable avec tout le monde.',
    },
  },
  {
    id: 'media_vengeance', who: 'any', w: 2, cd: 80,
    cond: (x) => Object.keys(x.pl.flags).some((k) => k.startsWith('rel_') && x.pl.flags[k] <= -30) && (x.me.skeletons.some((s) => !s.exposed) || (x.pl.secrets ?? []).some((s) => s.stage === 'cache')),
    make: (x) => {
      const k = Object.keys(x.pl.flags).filter((f) => f.startsWith('rel_') && x.pl.flags[f] <= -30);
      const m = x.s.medias[R.pick(k).slice(4)];
      return {
        from: 'dircom', role: 'Directeur·rice de la com', subject: `${m?.name ?? 'Un média'} a décidé de s'occuper de toi`,
        body: `Tu as attaqué ${m?.name} trop souvent. La rédaction a mis une équipe d'enquête sur ton passé.`,
        choices: [ch('apaiser', 'Tenter d\'apaiser (déjeuner avec la direction)', 'Diplomatie', 1), ch('ignorer', 'Laisser faire')],
        p: { mid: m?.id },
      };
    },
    res: {
      apaiser: (x, p) => {
        x.pl.flags['rel_' + p.mid] = (x.pl.flags['rel_' + p.mid] ?? 0) + 25;
        return 'Le déjeuner détend l\'atmosphère. L\'enquête est mise en pause.';
      },
      ignorer: (x) => {
        const sec = (x.pl.secrets ?? []).find((s) => s.stage === 'cache');
        if (sec) {
          sec.stage = 'article';
          schedule(x.s, x.pl, 'secret_article', R.int(2, 8), { sec: sec.id });
          return 'Les journalistes ont trouvé quelque chose…';
        }
        const sk = x.me.skeletons.find((s) => !s.exposed);
        if (sk) {
          sk.exposed = true;
          nudge(x.me, { symp: -sk.severity * 2, cred: -sk.severity });
          addNews(x.s, x.c.id, `Révélations sur ${x.me.name} : ${sk.label.toLowerCase()}`, 'scandale', undefined, 'neg');
        }
        return 'L\'enquête sort. Elle n\'est pas tendre.';
      },
    },
  },
  {
    id: 'partielle', who: 'candidat', w: 1.1, cd: 75,
    cond: (x) => x.c.id === '250' && !!x.party,
    make: (x) => {
      const kind = R.pick(['municipale', 'departementale', 'regionale']);
      const dept = DEPTS.find((d) => d.code === x.pl.home) ?? R.pick(DEPTS);
      // 2R-06 : une vraie commune du département, avec sa vraie population
      const com = kind === 'municipale' ? pickCommune(R, { dept: dept.code, maxPop: 80000 }) : null;
      const city = com ? `${com.nom} (${dept.name}, ${habitants(com.pop)})` : kind === 'departementale' ? `un canton de ${dept.name}` : `la région autour de ${dept.name}`;
      return {
        from: 'conseiller', role: 'Fédération du parti', subject: `Élection partielle : ${kind === 'municipale' ? 'mairie' : kind === 'departementale' ? 'conseil départemental' : 'conseil régional'} à prendre`,
        body: `Une élection partielle est organisée dans ${city}. La fédération te propose d'être candidat·e. Un mandat local, c'est du réseau, des élus qui parrainent… et une base.`,
        choices: [ch('go', 'Me présenter', 'Mandat local', 2, 0.05), ch('soutien', 'Soutenir un candidat local du parti', 'Parti'), ch('non', 'Ne pas y aller')],
        p: { kind, dept: dept.code, deptName: dept.name, city: com?.nom, sortant: genName(R, R.chance(0.5) ? 'H' : 'F', 'France') },
      };
    },
    res: {
      go: (x, p) => {
        schedule(x.s, x.pl, 'partielle_resultat', 14, p);
        return 'Tu entres en campagne locale. Résultat dans deux semaines.';
      },
      soutien: (x) => {
        if (x.party) x.party.elus += R.chance(0.45) ? 6 : 0;
        return 'Tu soutiens un candidat local. Le parti apprécie.';
      },
      non: () => 'Tu passes ton tour.',
    },
  },
  {
    id: 'partielle_resultat', who: 'any', w: 0, cd: 0, followup: true,
    make: (x, p) => {
      const d = DEPTS.find((z) => z.code === p.dept);
      const fam = familyOfParty(x.party?.id ?? '', x.party?.ideo);
      const strength = (d?.lean[fam] ?? 1) * (0.35 + x.me.notoriete / 150 + x.me.sympathie / 300 + (x.me.stats.charisme - 50) / 300);
      const won = R.chance(clamp(strength * 0.55, 0.08, 0.85));
      const mandate = p.kind === 'municipale' ? `maire:${p.city ?? p.deptName}` : p.kind === 'departementale' ? `conseiller_departemental:${p.deptName}` : `conseiller_regional:${p.deptName}`;
      if (won) {
        x.me.mandates.push(mandate);
        if (x.party) x.party.elus += p.kind === 'municipale' ? 40 : 15;
        x.me.stats.reseau = clamp(x.me.stats.reseau + 4, 0, 99);
        nudge(x.me, { noto: 3, cred: 3 });
        addNews(x.s, '250', `Partielle : ${x.me.name} (${x.party?.short}) l'emporte`, 'election');
        if (p.kind === 'municipale' && x.me.mandates.includes('depute')) schedule(x.s, x.pl, 'cumul_choix', 0, {});
      } else nudge(x.me, { cred: -1 });
      return {
        from: 'conseiller', role: 'Fédération du parti', subject: won ? 'Tu as gagné la partielle !' : 'Partielle perdue',
        body: won ? `Tu es élu·e (${mandate.split(':')[0].replace('_', ' ')}${p.city ? ` de ${p.city}` : ''}). Ton réseau d'élus grossit, et tu gagnes une vraie base locale.` : `${p.sortant ? `Le sortant, ${p.sortant},` : 'Le candidat sortant'} a résisté. Il faudra mieux t'implanter.`,
      };
    },
  },
  {
    id: 'cumul_choix', who: 'any', w: 0, cd: 0, followup: true,
    make: () => ({ from: 'conseiller', role: 'Conseiller·e', subject: 'Le cumul est interdit', body: 'Un député ne peut pas être maire. Il faut choisir.', choices: [ch('depute', 'Garder le siège de député·e'), ch('maire', 'Garder la mairie')], urgent: true }),
    res: {
      depute: (x) => {
        x.me.mandates = x.me.mandates.filter((m) => !m.startsWith('maire:'));
        return 'Tu restes à l\'Assemblée.';
      },
      maire: (x) => {
        x.me.mandates = x.me.mandates.filter((m) => m !== 'depute');
        return 'Tu choisis ta ville.';
      },
    },
  },
  {
    id: 'gestion_locale', who: 'any', w: 1.2, cd: 60,
    cond: (x) => x.me.mandates.some((m) => m.startsWith('maire:') || m.startsWith('conseiller_')),
    make: (x) => {
      const what = R.pick([
        ['Le budget de ta collectivité', 'Faut-il augmenter les impôts locaux pour financer une nouvelle école ?', 'Augmenter les impôts', 'Reporter le projet'],
        ['Un projet de tramway', 'Le projet de tramway divise : les commerçants craignent les travaux, les jeunes le réclament.', 'Lancer le tram', 'Enterrer le projet'],
        ['La police municipale', 'Des habitants réclament plus de policiers municipaux et des caméras.', 'Armer et renforcer la police municipale', 'Miser sur la médiation'],
        ['Un centre d\'accueil', 'L\'État veut installer un centre d\'accueil de demandeurs d\'asile chez toi.', 'Accepter', 'Refuser'],
      ]);
      return { from: 'conseiller', role: 'Ton cabinet local', subject: what[0], body: what[1], choices: [ch('a', what[2], 'Action'), ch('b', what[3], 'Prudence')], p: { i: what[0] } };
    },
    res: {
      a: (x, p) => {
        const key: Record<string, string> = { 'Le budget de ta collectivité': 'ecole', 'Un projet de tramway': 'tram', 'La police municipale': 'police', 'Un centre d\'accueil': 'accueil' };
        if (key[p.i]) x.pl.flags['ville_' + key[p.i]] = x.s.day;
        const seg: Record<string, Record<string, number>> = { 'Le budget de ta collectivité': { intermediaires: 1, retraites: -1 }, 'Un projet de tramway': { jeunes: 2, artisans: -1 }, 'La police municipale': { retraites: 2, jeunes: -1 }, 'Un centre d\'accueil': { cadres: 1, retraites: -2 } };
        nudge(x.me, { seg: seg[p.i] ?? {}, cred: 1 });
        return 'Ta décision fait parler localement. Tu gagnes en expérience.';
      },
      b: (x) => {
        nudge(x.me, { cred: 0.5 });
        return 'Tu joues la prudence.';
      },
    },
  },
  // ---------- P-151 : une vraie chaîne d'événements (grève → blocage → négociation → issue) ----------
  {
    id: 'chaine_preavis', who: 'chef', w: 0.8, cd: 150,
    make: () => ({
      from: 'conseiller', role: 'Ministre du Travail', subject: 'Les syndicats déposent un préavis de grève reconductible',
      body: 'L\'intersyndicale annonce une grève reconductible dans les transports et l\'énergie dans dix jours si le gouvernement ne recule pas sur ses projets.',
      choices: [ch('concerter', 'Ouvrir une concertation tout de suite', 'Dialogue', 1), ch('ignorer', 'Ne pas céder au chantage', 'Fermeté'), ch('provoquer', 'Dénoncer une grève politique', 'Provocation')],
      urgent: true,
    }),
    res: {
      concerter: (x) => {
        if (R.chance(0.55)) return 'La concertation désamorce le mouvement. Le préavis est levé.';
        schedule(x.s, x.pl, 'chaine_blocage', R.int(8, 12), { force: 1 });
        return 'La concertation n\'aboutit pas : la grève est maintenue.';
      },
      ignorer: (x) => {
        schedule(x.s, x.pl, 'chaine_blocage', R.int(8, 12), { force: 2 });
        return 'Tu ne bouges pas. Le bras de fer commence.';
      },
      provoquer: (x) => {
        nudge(x.me, { seg: { retraites: 1, artisans: 1, ouvriers: -2 } });
        schedule(x.s, x.pl, 'chaine_blocage', R.int(6, 10), { force: 3 });
        return 'Les syndicats sont furieux. La mobilisation s\'annonce massive.';
      },
    },
  },
  {
    id: 'chaine_blocage', who: 'chef', w: 0, cd: 0, followup: true,
    make: (x, p) => ({
      from: 'conseiller', role: 'Ministre de l\'Intérieur', subject: 'Le pays se bloque',
      body: `Jour ${R.int(3, 9)} de grève. ${p.force >= 3 ? 'Des millions de manifestants, des' : 'Des'} raffineries bloquées, des stations-service à sec, des trains supprimés.`,
      choices: [ch('requisition', 'Réquisitionner les raffineries', 'Autorité'), ch('table', 'Convoquer une table ronde', 'Négociation', 1), ch('attendre', 'Attendre l\'essoufflement')],
      urgent: true,
      p,
    }),
    res: {
      requisition: (x, p) => {
        x.c.democracy = clamp(x.c.democracy - 1, 0, 100);
        x.c.approval = clamp(x.c.approval - 2, 1, 97);
        schedule(x.s, x.pl, 'chaine_nego', R.int(5, 9), { ...p, force: p.force + 1 });
        return 'Les dépôts redémarrent, la colère monte d\'un cran.';
      },
      table: (x, p) => {
        schedule(x.s, x.pl, 'chaine_nego', R.int(3, 6), { ...p, force: Math.max(1, p.force - 1) });
        return 'Les syndicats acceptent de venir à la table.';
      },
      attendre: (x, p) => {
        x.c.approval = clamp(x.c.approval - 1, 1, 97);
        schedule(x.s, x.pl, 'chaine_nego', R.int(7, 12), p);
        return 'Tu parie sur l\'usure du mouvement.';
      },
    },
  },
  {
    id: 'chaine_nego', who: 'chef', w: 0, cd: 0, followup: true,
    make: (x, p) => ({
      from: 'conseiller', role: 'Ministre du Travail', subject: 'La nuit de la négociation',
      body: 'Négociation marathon au ministère. Les syndicats demandent le retrait pur et simple, le patronat refuse tout recul.',
      choices: [ch('concession', 'Faire une vraie concession', 'Compromis'), ch('tenir', 'Tenir bon jusqu\'au bout', 'Fermeté')],
      urgent: true,
      p,
    }),
    res: {
      concession: (x, p) => {
        if (x.gov?.mods) {
          x.gov.mods.deficit += 0.15;
          x.gov.mods.tension = clamp(x.gov.mods.tension - 25, 0, 100);
        }
        schedule(x.s, x.pl, 'chaine_issue', 2, { ...p, accord: 1 });
        return 'Tu lâches du lest. Un accord se dessine.';
      },
      tenir: (x, p) => {
        schedule(x.s, x.pl, 'chaine_issue', 2, { ...p, accord: R.chance(0.35 - p.force * 0.05) ? 1 : 0 });
        return 'Tu ne cèdes rien. Tout se jouera dans les prochains jours.';
      },
    },
  },
  {
    id: 'chaine_issue', who: 'chef', w: 0, cd: 0, followup: true,
    make: (x, p) => {
      if (p.accord) {
        x.c.approval = clamp(x.c.approval + 3, 1, 97);
        addNews(x.s, x.c.id, 'Accord trouvé : fin de la grève', 'social', 'franceinfo', 'pos');
        return { from: 'conseiller', role: 'Ministre du Travail', subject: 'Accord signé, fin du conflit', body: 'Les syndicats signent. Le pays redémarre. Tu sors de la crise.' };
      }
      x.c.approval = clamp(x.c.approval - 6, 1, 97);
      if (x.gov?.mods) x.gov.mods.tension = clamp(x.gov.mods.tension + 20, 0, 100);
      addNews(x.s, x.c.id, 'La grève s\'enlise : le pays au bord de la paralysie', 'social', 'Le Monde', 'neg');
      return { from: 'conseiller', role: 'Ministre du Travail', subject: 'Le conflit s\'enlise', body: 'Pas d\'accord. Le mouvement s\'installe pour des semaines et ta popularité plonge.' };
    },
  },
];

function soutien(x: Ctx, p: any, bonus: number, what: string): string {
  const loser = x.s.pols[p.id];
  const d = dist(loser.ideo, x.me.ideo);
  const chance = clamp(0.2 + (1 - d * 2.5) * 0.45 + bonus, 0.03, 0.92);
  if (R.chance(chance)) {
    const c = candidacyOf(x.s, x.me.id);
    if (c) c.momentum += (p.score / 100) * 0.7 + 0.02;
    addNews(x.s, '250', `${loser.name} appelle à voter pour ${x.me.name}${what ? ` (en échange de ${what})` : ''}`, 'election', undefined, 'pos');
    if (bonus >= 0.3) x.pl.flags.ministrePromis = (x.pl.flags.ministrePromis ?? 0) + 1;
    return `${loser.name} accepte et appelle ses électeurs à voter pour toi.`;
  }
  const P = x.s.fr.pres;
  const rival = P.finalists?.find((id) => id !== x.me.id);
  if (rival && dist(loser.ideo, x.s.pols[rival].ideo) < 0.3) {
    const rc = candidacyOf(x.s, rival);
    if (rc) rc.momentum += (p.score / 100) * 0.6;
    addNews(x.s, '250', `${loser.name} appelle à voter pour ${x.s.pols[rival].name}`, 'election');
    return `${loser.name} refuse… et appelle à voter pour ton adversaire.`;
  }
  return `${loser.name} refuse de donner une consigne de vote.`;
}

registerTemplates(V3_TEMPLATES);

// ======================================================================
// Crochets quotidiens
// ======================================================================
SPECIAL_HOOKS._pacte = (s, pl, choiceId, p) => answerPact(s, pl, p.id, choiceId === 'signer');
SPECIAL_HOOKS._ok = () => '';
DELIVER_HOOKS.push((s, _pl, tplId) => {
  for (const [k, d] of TOPIC_BUMP[tplId] ?? []) bumpTopic(s, k, d);
});

/** Appelé après le 1er tour : propositions de négociation avec les éliminés (K-35). */
export function offerSupports(s: GameState) {
  const P = s.fr.pres;
  if (!P.finalists || !P.r1) return;
  for (const pl of s.players) {
    if (!P.finalists.includes(pl.polId)) continue;
    const losers = Object.entries(P.r1).filter(([id]) => !P.finalists!.includes(id) && !playerOfPol(s, id)).sort((a, b) => b[1] - a[1]).slice(0, 3);
    for (const [id, score] of losers) schedule(s, pl, 'soutien_perdant', 0, { id, score });
  }
}

/** Débat entre joueurs resté en attente : celui qui a joué l'emporte face à un adversaire absent. */
function settlePvp(s: GameState) {
  for (const [key, slot] of Object.entries(s.pvp ?? {})) {
    if (slot.results) {
      if (slot.day < s.day - 40) delete s.pvp![key];
      continue;
    }
    if (slot.day >= s.day) continue;
    const A = s.players.find((p) => slot[p.id]);
    const B = A && s.players.find((p) => p.id !== A.id);
    if (!A || !B) {
      delete s.pvp![key];
      continue;
    }
    const today = s.day;
    s.day = slot.day;
    const r = resolveDebate(s, A, [B.polId], slot[A.id].picks, slot.final, { opening: slot[A.id].opening, closing: slot[A.id].closing });
    s.day = today;
    slot.results = { [A.id]: r, [B.id]: mirrorDebate(s, r, A.polId) };
    const cb = candidacyOf(s, B.polId);
    if (cb) cb.momentum -= 0.04;
    for (const who of [A, B]) {
      const m = who.inbox.find((x) => x.kind === 'debate' && !x.resolved);
      if (m) {
        m.resolved = who === A ? 'joue' : 'manque';
        m.read = true;
        m.outcome = r.headline;
      }
    }
    sendMsg(s, B, { kind: 'info', from: B.staff.dircom, role: 'Directeur·rice de la com', subject: 'Tu as raté le débat', body: `Tu n'as pas préparé tes réponses à temps : ${s.pols[A.polId].name} a eu le champ libre. ${r.headline}.` });
  }
}

/** Appelé chaque jour par la boucle principale. */
export function dailyV3(s: GameState) {
  topics(s);
  settlePvp(s);
  processDelayed(s);
  checkPacts(s);
  if (s.day % 30 === 7) topicsMonthly(s);
  if (weekday(s) === 1) for (const p of Object.values(s.pols)) for (const k in p.segImage) p.segImage[k] *= 0.97;
  if (s.day % 14 === 3) checkCohabitation(s);
  for (const pl of s.players) {
    if (pl.gameOver) continue;
    const me = s.pols[pl.polId];
    if (weekday(s) === 1) {
      staffWeekly(s, pl);
      strategyWeekly(s, pl);
      snapshot(s, pl);
    }
    if (pl.pp && s.day - pl.pp.day <= 6 && (s.day - pl.pp.day) % 2 === 1) {
      addNews(s, me.countryId, `« ${pl.pp.quote} » : la petite phrase de ${me.name} ${pl.pp.good ? 'continue de faire réagir' : 'ne passe toujours pas'}`, 'media', R.pick(['BFMTV', 'CNews', 'franceinfo', 'Quotidien']), pl.pp.good ? 'neu' : 'neg');
      nudge(me, { noto: 0.8, symp: pl.pp.good ? 0.5 : -1 });
      addPost(s, R.pick(['Un internaute', 'Le Comptoir Politique', 'Mathieu, 34 ans', 'Une militante']), '@reaction', 'x', pl.pp.good ? `« ${pl.pp.quote} » 👏` : `« ${pl.pp.quote} »… sérieusement ?`, R.int(200, 20000));
    }
  }
}

export { computeShares, pollOf, uid, ctxOf, clamp };
