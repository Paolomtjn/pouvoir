// Le mode Élysée : quand on devient président·e de la République, la partie change de peau.
// Cérémonie d'investiture, choix du Premier ministre, premières signatures, feuille de route des 100 jours,
// capital politique, usure, Conseil des ministres du mercredi, réunion de cabinet du lundi, tête-à-tête du vendredi.
// Tout le texte est dans src/data/json/elysee.json et conseil-ministres.json ; ce fichier ne fait que l'interpréter.
import type { GameState, Player, Politician, Message, Elysee } from './types';
import { clamp } from './rng';
import { R, useRng, saveRng, addNews, sendMsg, fmtDay, dateOf, weekday, uid, logPl, nudge } from './core';
import { ctxOf, SPECIAL_HOOKS, resolveChoice, type Ctx } from './events';
import { applyFx } from './dataev';
import { dist } from './ideology';
import { genName } from './names';
import { addRel } from './rel';
import { lobbyRel, addLobby, LOBBIES } from './societe';
import { indicators } from './v2';
import { campSeats } from './politics';
import { SEGMENTS } from '../data/france';
import EJ from '../data/json/elysee.json';
import CJ from '../data/json/conseil-ministres.json';
import XJ from '../data/json/elysee-crises.json';
import RFJ from '../data/json/elysee-reformes.json';

export const ELYSEE = EJ as any;
export const CONSEIL = CJ as any;
export type Fx = Record<string, any>;
export interface Dilemme { id: string; titre: string; theme: string; cond?: Record<string, any>; a: string; b: string; contexte: string; phraseA: string; phraseB: string; choix: { id: string; label: string; fx: Fx; loy?: { a?: number; b?: number }; capital?: number; risque?: { chance: number; fx: Fx; texte: string } }[] }
export interface Priorite { id: string; nom: string; ico: string; theme: string; objectifs: { t: string; label: string; ids?: string[]; acts?: string[]; id?: string; n?: number; themes?: string[]; k?: string; d?: number }[] }
export const DILEMMES = CONSEIL.dilemmes as Dilemme[];
export const DIL_BY_ID: Record<string, Dilemme> = Object.fromEntries(DILEMMES.map((d) => [d.id, d]));
export const PRIORITES = ELYSEE.priorites as Priorite[];
export const PRIO_BY_ID: Record<string, Priorite> = Object.fromEntries(PRIORITES.map((p) => [p.id, p]));
export const DECRETS = ELYSEE.decrets as { id: string; label: string; effet: string; fx: Fx }[];
export const PM_PROFILS = ELYSEE.pm_profils as Record<string, { nom: string; plus: string; moins: string; fx: Fx }>;
export const CREN_ELYSEE = 5;

// ---------------------------------------------------------------- petits outils
const fr = (s: GameState, pl: Player) => s.countries[pl.countryId];
/** Branchements posés par les autres modules du mode Élysée (cohabitation…), pour éviter les imports croisés. */
export const EL_HOOKS: { duo?: (s: GameState, pl: Player, playerId: string) => string; conseil?: (s: GameState, pl: Player) => boolean; enter?: (s: GameState, pl: Player) => void; conseilDone?: (s: GameState, pl: Player, d: Dilemme, pickId: string) => void; tete?: (s: GameState, pl: Player, choiceId: string) => void } = {};
/** Le joueur qui est à l'Élysée (s'il y en a un). */
export function presidentPlayer(s: GameState): Player | undefined {
  return s.players.find((p) => elyseeOn(s, p));
}
/** La scène du vote : l'hémicycle qui s'allume voix par voix (une grande réforme, une motion de censure). */
export function sendVoteScene(s: GameState, pl: Player, v: { titre: string; kind: 'reforme' | 'censure' | 'destitution'; pour: number; contre: number; needed?: number; passed: boolean; texte: string }) {
  sendMsg(s, pl, { kind: 'elysee', urgent: true, from: 'L\'Assemblée nationale', role: v.kind === 'censure' ? 'Motion de censure' : v.kind === 'destitution' ? 'La Haute Cour' : 'Le vote solennel', subject: v.titre, body: v.texte, ref: { tpl: '_vote', p: v } });
}
/** Le journal des décisions du mois (pour « le mois en une » : la meilleure et la pire). */
export function logMois(s: GameState, pl: Player, text: string, score: number) {
  const e = pl.elysee;
  if (!e) return;
  (e.moisLog ??= []).push({ day: s.day, text, score: Math.round(score * 10) / 10 });
  if (e.moisLog.length > 40) e.moisLog.splice(0, e.moisLog.length - 40);
}
/** La relation de la France avec un pays (−100 à +100). */
export function relOf(s: GameState, id: string) {
  return s.rel[id < '250' ? `${id}|250` : `250|${id}`] ?? 0;
}
/** Le joueur est-il le chef de l'État français ? (le mode Élysée n'existe qu'en France) */
export function isPresidentFr(s: GameState, pl: Player) {
  const c = fr(s, pl);
  return !!c && c.id === '250' && c.leaderId === pl.polId && !pl.gameOver;
}
/** L'interface Élysée est-elle active pour ce joueur ? */
export function elyseeOn(s: GameState, pl: Player) {
  return pl.elysee?.stage === 'ok' && isPresidentFr(s, pl);
}
export function titreOf(p: Politician) {
  return p.gender === 'F' ? 'Madame la Présidente' : 'Monsieur le Président';
}
export function fill(t: string, vars: Record<string, string>) {
  return t.replace(/\{(\w+)\}/g, (m, k) => vars[k] ?? m);
}
export function mandateDay(s: GameState, pl: Player) {
  return Math.max(1, s.day - (pl.elysee?.since ?? s.day) + 1);
}
export function mandateYear(s: GameState, pl: Player) {
  return Math.min(5, Math.floor((s.day - (pl.elysee?.since ?? s.day)) / 365) + 1);
}
export const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V'];
export function ministerOf(s: GameState, portfolio: string): Politician | undefined {
  const g = s.govs['250'];
  const m = g?.ministers.find((x) => x.portfolio === portfolio);
  return m ? s.pols[m.polId] : undefined;
}
export function campParties(s: GameState, pl: Player): Set<string> {
  const me = s.pols[pl.polId];
  const set = new Set<string>();
  if (me.partyId) set.add(me.partyId);
  for (const pid of fr(s, pl).parties) {
    const p = s.parties[pid];
    if (pl.elysee?.groupes?.[pid]?.quitte) continue; // ce groupe a quitté la majorité
    if (p && me.partyId && pid !== me.partyId && dist(p.ideo, s.parties[me.partyId]?.ideo ?? me.ideo) < 0.18) set.add(pid);
  }
  return set;
}
export function seatsOf(s: GameState, parties: Set<string>) {
  const ch = s.countries['250'].chambers[0];
  return ch ? ch.groups.filter((g) => g.partyIds.some((p) => parties.has(p))).reduce((a, g) => a + g.seats, 0) : 0;
}
/** Les sièges qui soutiendraient un gouvernement mené par ce Premier ministre, et sa chance de survivre à une censure :
 *  les groupes hors de ton camp votent la censure d'autant plus que la ligne du gouvernement est loin de leurs idées. */
export function censureSurvival(s: GameState, pl: Player, pmId: string) {
  const parties = campParties(s, pl);
  const pm = s.pols[pmId];
  const me = s.pols[pl.polId];
  if (pm?.partyId) parties.add(pm.partyId);
  const line = Object.fromEntries(Object.keys(me.ideo).map((k) => [k, ((me.ideo as any)[k] + ((pm?.ideo ?? me.ideo) as any)[k]) / 2])) as any;
  const ch = s.countries['250'].chambers[0];
  let seats = 0;
  let votes = 0;
  for (const g of ch?.groups ?? []) {
    if (g.partyIds.some((p) => parties.has(p))) { seats += g.seats; continue; }
    const party = s.parties[g.partyIds[0]];
    votes += g.seats * clamp(((party ? dist(party.ideo, line) : 0.5) - 0.12) / 0.3, 0, 1);
  }
  return { seats, votes: Math.round(votes), survie: clamp(Math.round(50 + (289 - votes) * 0.5), 5, 97), groupes: [...parties].map((p) => s.parties[p]?.short).filter(Boolean) as string[] };
}

/** Les effets du mode Élysée : ceux du jeu (applyFx) + capital, loyauté, lobbies, pays, confiance de Matignon, inflation. */
export function applyEl(x: Ctx, fx: Fx | undefined, k = 1) {
  if (!fx) return;
  const e = x.pl.elysee;
  const sc = (v: any) => (typeof v === 'number' ? v * k : v);
  const base: Fx = {};
  for (const key of ['symp', 'cred', 'noto', 'approval', 'democracy', 'stability', 'tension', 'growth', 'deficit', 'unemployment', 'cohesion', 'confidence', 'members', 'fatigue']) if (fx[key] !== undefined) base[key] = sc(fx[key]);
  if (fx.seg) base.seg = Object.fromEntries(Object.entries(fx.seg).map(([a, v]) => [a, sc(v)]));
  if (fx.topic) base.topic = Object.fromEntries(Object.entries(fx.topic).map(([a, v]) => [a, sc(v)]));
  if (fx.news) base.news = fx.news;
  applyFx(x, base);
  if (e && fx.capital) e.capital = clamp(e.capital + fx.capital * (fx.capital > 0 ? k : 1), 0, 100);
  if (e && fx.pmTrust) e.pmTrust = clamp(e.pmTrust + fx.pmTrust, 0, 100);
  if (e && fx.poids) e.poids = clamp((e.poids ?? 50) + fx.poids * k, 0, 100);
  if (e && fx.senat) e.senat = clamp((e.senat ?? 50) + fx.senat * k, 0, 100);
  if (e && fx.usure) e.usure = clamp(e.usure + fx.usure, 0, 100);
  if (fx.inflation) x.c.inflation = Math.max(-1, x.c.inflation + fx.inflation * k);
  if (fx.lobby) for (const id in fx.lobby) addLobby(x.s, x.pl, id, fx.lobby[id] * k);
  if (fx.rel) for (const id in fx.rel) {
    if (!x.s.countries[id]) continue;
    const key = id < '250' ? `${id}|250` : `250|${id}`;
    x.s.rel[key] = clamp((x.s.rel[key] ?? 0) + fx.rel[id] * k, -100, 100);
  }
}

let NAMES: { seg: Record<string, string>; lobby: Record<string, string> } | null = null;
const names = () => (NAMES ??= { seg: Object.fromEntries(SEGMENTS.map((g) => [g.id, g.name])), lobby: Object.fromEntries(LOBBIES.map((l: any) => [l.id, l.name])) });
const COUNTRY_NAME: Record<string, string> = { '276': 'Allemagne', '840': 'États-Unis', '804': 'Ukraine', '826': 'Royaume-Uni', '380': 'Italie', '724': 'Espagne', '616': 'Pologne', '356': 'Inde', '156': 'Chine', '643': 'Russie', '392': 'Japon', '124': 'Canada', '076': 'Brésil', '686': 'Sénégal' };
const num = (v: number, d = 1) => (v > 0 ? '+' : '−') + Math.abs(v).toFixed(d).replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '').replace('.', ',');
/** Les effets en clair, pour les montrer avant de cliquer (« Popularité +2 », « Déficit +0,1 pt »…). */
export function fxLabels(fx: Fx | undefined, capital?: number): { t: string; good: boolean }[] {
  const out: { t: string; good: boolean }[] = [];
  if (!fx) return out;
  const add = (t: string, good: boolean) => out.push({ t, good });
  if (fx.approval) add(`Popularité ${num(fx.approval, 0)}`, fx.approval > 0);
  if (capital ?? fx.capital) { const v = capital ?? fx.capital; add(`Capital politique ${num(v, 0)}`, v > 0); }
  if (fx.symp) add(fx.symp > 0 ? 'Bonne opinion ▲' : 'Bonne opinion ▼', fx.symp > 0);
  if (fx.cred) add(fx.cred > 0 ? 'Crédibilité ▲' : 'Crédibilité ▼', fx.cred > 0);
  if (fx.tension) add(`Tension sociale ${num(fx.tension, 0)}`, fx.tension < 0);
  if (fx.deficit) add(`Déficit ${num(fx.deficit, 2)} pt`, fx.deficit < 0);
  if (fx.growth) add(`Croissance ${num(fx.growth, 2)} pt`, fx.growth > 0);
  if (fx.unemployment) add(`Chômage ${num(fx.unemployment, 2)} pt`, fx.unemployment < 0);
  if (fx.democracy) add(`Démocratie ${num(fx.democracy, 0)}`, fx.democracy > 0);
  if (fx.cohesion) add(`Cohésion du parti ${num(fx.cohesion, 0)}`, fx.cohesion > 0);
  if (fx.confidence) add(`Confiance du parti ${num(fx.confidence, 0)}`, fx.confidence > 0);
  if (fx.members) add(fx.members > 0 ? 'Militants ▲' : 'Militants ▼', fx.members > 0);
  if (fx.pmTrust) add(`Confiance de Matignon ${num(fx.pmTrust, 0)}`, fx.pmTrust > 0);
  if (fx.poids) add(`Poids de la France ${num(fx.poids, 0)}`, fx.poids > 0);
  if (fx.senat) add(`Relation avec le Sénat ${num(fx.senat, 0)}`, fx.senat > 0);
  if (fx.usure) add(`Usure ${num(fx.usure, 0)}`, fx.usure < 0);
  if (fx.stability) add(`Stabilité ${num(fx.stability, 0)}`, fx.stability > 0);
  for (const k in fx.seg ?? {}) add(`${names().seg[k] ?? k} ${fx.seg[k] > 0 ? '▲' : '▼'}`, fx.seg[k] > 0);
  for (const k in fx.lobby ?? {}) add(`${names().lobby[k] ?? k} ${fx.lobby[k] > 0 ? '▲' : '▼'}`, fx.lobby[k] > 0);
  for (const k in fx.rel ?? {}) add(`${COUNTRY_NAME[k] ?? 'Un pays'} ${fx.rel[k] > 0 ? '▲' : '▼'}`, fx.rel[k] > 0);
  return out;
}

function snapshot(s: GameState, pl: Player): Elysee['start'] {
  const c = fr(s, pl);
  const me = s.pols[pl.polId];
  return {
    pa: indicators(s, pl).pouvoirAchat, tension: s.govs['250']?.mods?.tension ?? 30, cred: me.credibilite, approval: c.approval,
    unemp: c.unemployment, growth: c.growth, deficit: c.deficit, seg: { ...me.segImage },
    lobbies: Object.fromEntries(LOBBIES.map((l: any) => [l.id, lobbyRel(s, pl, l.id)])),
  };
}

// ---------------------------------------------------------------- l'entrée à l'Élysée
/** Appelé au chargement et chaque jour : fait entrer (ou sortir) les joueurs du mode Élysée. */
export function ensureElysee(s: GameState) {
  hooks();
  // la cérémonie s'appelait « _investiture », comme le message des investitures aux législatives : on les sépare
  for (const pl of s.players ?? []) for (const m of pl.inbox) if (m.kind === 'elysee' && m.ref?.tpl === '_investiture') m.ref.tpl = '_ceremonie';
  if (!s.players?.some((pl) => isPresidentFr(s, pl) !== (!!pl.elysee && pl.elysee.stage !== 'fini') || (isPresidentElu(s, pl) && !pl.flags.passationAsk))) return;
  useRng(s);
  try {
    syncElysee(s);
  } finally {
    saveRng(s);
  }
}
/** Entre la victoire et la passation : président·e élu·e. */
export function isPresidentElu(s: GameState, pl: Player) {
  const P = s.fr.pres;
  return pl.countryId === '250' && P.winner === pl.polId && P.phase === 'fini' && s.countries['250'].leaderId !== pl.polId && s.day < (P.passation ?? s.day + 1);
}
function syncElysee(s: GameState) {
  for (const pl of s.players) {
    if (isPresidentElu(s, pl) && !pl.flags.passationAsk) {
      pl.flags.passationAsk = 1;
      const P = s.fr.pres;
      const old = s.countries['250'].leaderId ? s.pols[s.countries['250'].leaderId!] : undefined;
      sendMsg(s, pl, {
        kind: 'event', urgent: true, from: old?.name ?? 'L\'Élysée', role: 'Président·e sortant·e', subject: 'Organiser la passation de pouvoir',
        body: `Félicitations. ${old ? old.name + ' t\'appelle' : 'L\'Élysée t\'appelle'} pour organiser la passation de pouvoir.\n\nPlus tôt, tu gouvernes plus tôt. Plus tard, tu as plus de temps pour préparer ton équipe.`,
        choices: [
          { id: 'vite', label: 'Dès demain : je veux gouverner tout de suite', tag: 'Vite' },
          { id: 'prevu', label: `Le ${fmtDay(s, P.passation ?? s.day + 6)}, comme prévu`, tag: 'Prudence' },
        ],
        ref: { tpl: '_passation', p: {} },
      });
    }
    if (isPresidentFr(s, pl) && (!pl.elysee || pl.elysee.stage === 'fini')) enterElysee(s, pl);
    else if (pl.elysee && pl.elysee.stage !== 'fini' && !isPresidentFr(s, pl)) {
      pl.elysee.stage = 'fini';
      pl.elysee.ended = s.day;
      if (pl.creneauxMax < 7) pl.creneauxMax = 7;
    }
  }
}

function lastR2(s: GameState, polId: string): number | undefined {
  for (let i = s.elections.length - 1; i >= 0; i--) {
    const el = s.elections[i];
    if (el.type === 'presidentielle' && el.round === 2 && el.winner === polId) return el.results.find((r) => r.id === polId)?.pct;
  }
  return undefined;
}

export function enterElysee(s: GameState, pl: Player) {
  const c = fr(s, pl);
  const g = s.govs['250'];
  const me = s.pols[pl.polId];
  const since = g?.since ?? s.day;
  const ceremony = !!g && since > 0 && s.day - since <= 60;
  const r2 = lastR2(s, me.id) ?? Math.max(50, c.approval - 5);
  const camp = seatsOf(s, campParties(s, pl));
  const sortant = Object.values(s.pols).filter((p) => p.role === 'Ancien·ne président·e de la République' && p.id !== me.id).sort((a, b) => b.notoriete - a.notoriete)[0];
  const e: Elysee = {
    stage: ceremony ? 'investiture' : 'feuille', since: ceremony ? since : s.day,
    capital: clamp(Math.round(40 + (r2 - 50) * 1.5 + (camp >= 289 ? 10 : 0)), 15, 75),
    usure: 0, ambiance: 3, pmTrust: 60, priorities: [], done: [], decrets: [], acts: {}, conseilThemes: [], nominations: [], dilemmes: {},
    start: snapshot(s, pl), conseils: 0, dates: [], sortant: sortant?.id,
  };
  pl.elysee = e;
  pl.creneauxMax = CREN_ELYSEE;
  pl.creneaux = Math.min(pl.creneaux, CREN_ELYSEE);
  // la question de la dissolution attendra la fin de la cérémonie
  const held = pl.inbox.filter((m) => !m.resolved && m.ref?.tpl === '_dissolution');
  if (held.length && ceremony) {
    e.held = held;
    pl.inbox = pl.inbox.filter((m) => !held.includes(m));
  }
  if (ceremony) {
    // le profil « surprise » : une figure de la société civile, inventée pour l'occasion
    const gg = R.chance(0.5) ? 'F' : 'H';
    const sp: Politician = {
      id: uid(s, 'sc'), name: genName(R, gg, 'France'), gender: gg, age: R.int(45, 62), countryId: '250', partyId: null as any,
      role: R.pick(['Ancienne patronne d\'une grande entreprise', 'Médecin urgentiste reconnu·e', 'Ancien·ne préfet', 'Économiste respecté·e', 'Maire d\'une ville moyenne, sans étiquette']),
      background: 'entrepreneur', traits: [], ideo: { ...me.ideo },
      stats: { charisme: R.int(55, 80), eloquence: R.int(50, 75), competence: R.int(65, 88), integrite: R.int(60, 90), ambition: R.int(25, 55), loyaute: R.int(55, 85), imprevisibilite: R.int(30, 70), reseau: R.int(20, 45) },
      notoriete: R.int(15, 30), sympathie: R.int(10, 25), credibilite: 60, segImage: {}, skeletons: [], real: false, alive: true,
      avatar: { skin: R.int(0, 5), hair: gg === 'F' ? R.int(3, 6) : R.int(0, 3), hairColor: R.int(0, 5), face: R.int(0, 2), glasses: R.chance(0.4), beard: false, suit: R.int(0, 5) }, mandates: [], fatigue: 0,
    } as Politician;
    s.pols[sp.id] = sp;
    e.surpriseId = sp.id;
    sendMsg(s, pl, {
      kind: 'elysee', urgent: true, from: 'Protocole de l\'Élysée', role: 'Cérémonie d\'investiture', subject: 'Ta cérémonie d\'investiture',
      body: `${titreOf(me)}, tout est prêt dans la cour de l'Élysée.\n\nLa passation de pouvoir, la proclamation, le grand collier, ton premier discours, la remontée des Champs-Élysées… puis tes premières décisions : ton Premier ministre, tes trois premières signatures et ta feuille de route des 100 jours.\n\nQuand tu sors de la cérémonie, la partie change : bienvenue à l'Élysée.`,
      ref: { tpl: '_ceremonie', p: {} },
    });
  } else {
    sendMsg(s, pl, {
      kind: 'elysee', urgent: true, from: 'Secrétariat général de l\'Élysée', role: 'Note pour le Président', subject: 'Ta feuille de route',
      body: `${titreOf(me)}, avant d'aller plus loin : quelles sont vos trois priorités ? Elles deviendront votre feuille de route des 100 prochains jours.`,
      ref: { tpl: '_feuille', p: {} },
    });
  }
  EL_HOOKS.enter?.(s, pl);
}

// ---------------------------------------------------------------- le choix du Premier ministre
export interface PmCard { profil: string; polId: string; seats: number; votes: number; survie: number; groupes: string[] }
export function pmProfiles(s: GameState, pl: Player): PmCard[] {
  const me = s.pols[pl.polId];
  const e = pl.elysee;
  const pool = Object.values(s.pols).filter((p) => p.countryId === '250' && p.alive && !p.playerId && p.id !== me.id && p.age < 78 && !/Retiré|Ancien·ne président/.test(p.role ?? '') && p.id !== e?.sortant);
  const camp = campParties(s, pl);
  const mine = pool.filter((p) => p.partyId === me.partyId);
  const close = pool.filter((p) => p.partyId && camp.has(p.partyId));
  const by = (arr: Politician[], f: (p: Politician) => number) => arr.slice().sort((a, b) => f(b) - f(a));
  const leader = me.partyId ? s.parties[me.partyId]?.leaderId : undefined;
  const lists: [string, Politician[]][] = [
    ['fidele', by(mine.length ? mine : close, (p) => p.stats.loyaute * 2 + p.stats.competence * 0.5 + p.notoriete * 0.3)],
    ['technicien', by(close, (p) => p.stats.competence * 2 - p.notoriete * 0.3)],
    ['ouverture', by(pool.filter((p) => p.partyId && !camp.has(p.partyId) && (() => { const d = dist(s.parties[p.partyId!].ideo, me.ideo); return d > 0.1 && d < 0.5; })() && seatsOf(s, new Set([p.partyId!])) >= 15), (p) => p.notoriete + p.stats.competence)],
    ['rival', by(close, (p) => p.notoriete + p.stats.ambition)],
    ['poids_lourd', [...(leader && leader !== me.id && s.pols[leader] ? [s.pols[leader]] : []), ...by(mine, (p) => p.stats.reseau + p.notoriete)]],
    ['surprise', e?.surpriseId && s.pols[e.surpriseId] ? [s.pols[e.surpriseId]] : []],
  ];
  const used = new Set<string>();
  const out: PmCard[] = [];
  for (const [profil, list] of lists) {
    const p = list.find((x) => !used.has(x.id));
    if (!p) continue;
    used.add(p.id);
    out.push({ profil, polId: p.id, ...censureSurvival(s, pl, p.id) });
  }
  // le jeu à deux : l'autre joueur, s'il est de ton camp, peut devenir ton Premier ministre (le duo)
  const other = s.players.find((o) => o.id !== pl.id && o.countryId === '250' && !o.gameOver && o.partyId && camp.has(o.partyId));
  if (other) out.push({ profil: 'joueur', polId: other.polId, ...censureSurvival(s, pl, other.polId) });
  return out;
}

export function appointPM(s: GameState, pl: Player, pmId: string) {
  const g = s.govs['250'];
  const c = s.countries['250'];
  const p = s.pols[pmId];
  if (!g || !p) return;
  if (g.pmId && g.pmId !== pmId && s.pols[g.pmId]) s.pols[g.pmId].role = 'Ancien Premier ministre';
  g.ministers = g.ministers.filter((m) => m.polId !== pmId);
  const changed = !!g.pmId && g.pmId !== pmId && pl.elysee?.stage === 'ok';
  if (changed && pl.elysee) {
    // le Premier ministre fusible : un effet nouveauté, et un ancien Premier ministre qui ne pardonne pas toujours
    pl.elysee.pmChanges = (pl.elysee.pmChanges ?? 0) + 1;
    pl.elysee.nouveaute = s.day + 56;
    pl.elysee.usureGouv = 20;
    const old = s.pols[g.pmId!];
    if (old) {
      addRel(s, pl, old.id, -25, 'son renvoi de Matignon');
      old.stats.ambition = clamp(old.stats.ambition + 15, 0, 99);
      addNews(s, '250', `Remercié, ${old.name} ne cache plus ses ambitions pour la prochaine présidentielle`, 'politique', 'Le Figaro');
    }
  }
  g.pmId = pmId;
  c.hog = pmId;
  p.role = 'Premier ministre';
  if (pl.elysee) pl.elysee.pmSince = s.day;
}

// ---------------------------------------------------------------- les actions du mode Élysée
export type ElyseeStep = 'investiture' | 'feuille' | 'conseil' | 'renvoi' | 'lu';
export function elyseeAction(s: GameState, pl: Player, step: ElyseeStep, msgId: string, d: any): { ok: boolean; text: string; data?: any } {
  hooks();
  const e = pl.elysee;
  if (!e) return { ok: false, text: 'Tu n\'es pas à l\'Élysée.' };
  const m = pl.inbox.find((x) => x.id === msgId);
  if (step === 'renvoi') return renvoi(s, pl, m);
  if (!m || m.resolved) return { ok: false, text: 'C\'est déjà fait.' };
  if (step === 'investiture' && m.ref?.tpl === '_ceremonie') return investiture(s, pl, m, d ?? {});
  if (step === 'feuille' && m.ref?.tpl === '_feuille') {
    const pr = ((d?.priorites ?? []) as string[]).filter((id) => PRIO_BY_ID[id]).slice(0, 3);
    if (pr.length < 3) return { ok: false, text: 'Choisis trois priorités.' };
    e.priorities = pr;
    e.stage = 'ok';
    e.since = s.day;
    e.start = snapshot(s, pl);
    e.dates.push({ day: s.day, text: 'Feuille de route : ' + pr.map((id) => PRIO_BY_ID[id].nom).join(', ') });
    m.resolved = 'ok';
    m.read = true;
    m.outcome = 'Ta feuille de route est fixée : ' + pr.map((id) => PRIO_BY_ID[id].nom).join(', ') + '.';
    return { ok: true, text: m.outcome };
  }
  if (step === 'conseil' && m.ref?.tpl === '_conseil') {
    // « Reporter d'une semaine » les textes dont tu doutes
    for (const uid2 of (d?.reporter ?? []) as string[]) { const r = (s.reformes ?? []).find((x) => x.uid === uid2 && x.status === 'encours'); if (r) r.until = Math.max(r.until, s.day) + 7; }
    return conseil(s, pl, m, d?.pick, d?.nom, 1);
  }
  if (step === 'lu' && m.kind === 'elysee') {
    m.resolved = 'lu';
    m.read = true;
    return { ok: true, text: '' };
  }
  return { ok: false, text: 'Action impossible.' };
}

function investiture(s: GameState, pl: Player, m: Message, d: any): { ok: boolean; text: string; data?: any } {
  const e = pl.elysee!;
  const x = ctxOf(s, pl);
  const me = x.me;
  const I = ELYSEE.investiture;
  const lines: string[] = [];
  const pick = (list: any[], id: string) => list.find((c) => c.id === id) ?? list[0];
  const sortant = e.sortant ? s.pols[e.sortant] : undefined;
  const perf = clamp((typeof d.perf === 'number' ? d.perf : 0.5) + (pl.transition?.prep ?? 0), 0, 1);
  // la question au sortant
  const q = pick(I.question.choix, d.question);
  applyEl(x, q.fx);
  if (q.id === 'dossier') {
    pl.flags.elyseeDossier = 1;
    const cr = R.pick((XJ as any).crises.filter((c: any) => !c.cond && c.id !== 'attentat') as { id: string; nom: string }[]);
    e.dossierCrise = { id: cr.id, day: s.day + R.int(60, 300) };
    lines.push(`Le dossier qui l'empêchait de dormir : ${cr.nom.toLowerCase()}. Ça risque d'éclater dans l'année. Tu es prévenu·e : si ça arrive, tu seras mieux préparé·e.`);
    nudge(me, { cred: 0.5 });
  } else if (q.id === 'surveiller') {
    const g = s.govs['250'];
    const cands = [...(g?.ministers.map((mm) => s.pols[mm.polId]) ?? []), ...pmProfiles(s, pl).map((p) => s.pols[p.polId])].filter((p): p is Politician => !!p);
    const amb = cands.sort((a, b) => b.stats.ambition - a.stats.ambition)[0];
    if (amb) {
      pl.knowledge[amb.id] = Math.max(pl.knowledge[amb.id] ?? 0, 95);
      lines.push(`« Méfiez-vous de ${amb.name}. » Ambition : ${amb.stats.ambition}/100, loyauté : ${amb.stats.loyaute}/100.`);
    }
  } else if (q.id === 'conseil') {
    if (sortant) addRel(s, pl, sortant.id, 15, 'la passation');
    lines.push('Son conseil : ' + R.pick(I.question.conseils as string[]));
  } else if (sortant) addRel(s, pl, sortant.id, -10, 'ta froideur à la passation');
  // le départ du sortant
  const dep = pick(I.depart.choix, d.depart);
  applyEl(x, dep.fx);
  if (sortant && dep.id === 'raccompagner') addRel(s, pl, sortant.id, 5, 'ton geste républicain');
  if (dep.id === 'rester') addNews(s, '250', `${me.name} reste en haut des marches : la rupture est assumée`, 'institutions', 'Le Monde');
  // le discours
  const blocs = ((d.blocs ?? []) as string[]).slice(0, 3);
  const k = 0.6 + perf * 0.8;
  for (const id of blocs) {
    const b = I.discours.blocs.find((x2: any) => x2.id === id);
    if (!b) continue;
    applyEl(x, b.fx, k);
    if (b.flag) pl.flags[b.flag] = 1;
  }
  const fin = pick(I.discours.finales, d.finale);
  if (fin.quote) {
    const good = perf >= 0.55;
    pl.pp = { quote: fin.quote, day: s.day, good };
    nudge(me, good ? { noto: 2, symp: 1 } : { symp: -1 });
    lines.push(good ? `« ${fin.quote} » : ta phrase tourne en boucle, elle te colle déjà à la peau.` : `« ${fin.quote} » : ta phrase tombe un peu à plat, les éditorialistes s'en moquent.`);
  }
  lines.push(perf >= 0.6 ? 'Ton discours d\'investiture est salué, même par tes adversaires.' : perf >= 0.35 ? 'Un discours correct, sans plus.' : 'Ton discours manque de souffle. La presse reste sur sa faim.');
  if (typeof d.revue === 'number') pl.flags.photoOfficielle = Math.round(clamp(d.revue, 0, 1) * 100);
  // les Champs-Élysées
  const ch = pick(I.champs.choix, d.champs);
  if (ch.risque && R.chance(ch.risque.chance)) {
    applyEl(x, ch.risque.fx);
    lines.push(ch.risque.texte);
  } else applyEl(x, ch.fx);
  if (ch.id === 'fermee') addNews(s, '250', `Voiture fermée sur les Champs-Élysées : « un président distant » ?`, 'institutions', 'Libération');
  // le premier geste
  const ge = pick(I.geste.choix, d.geste);
  applyEl(x, ge.fx);
  addNews(s, '250', `Premier geste de ${me.name} : ${ge.label.charAt(0).toLowerCase() + ge.label.slice(1)}`, 'institutions', 'franceinfo', 'pos');
  // le Premier ministre
  const cards = pmProfiles(s, pl);
  const card = cards.find((c) => c.polId === d.pm) ?? cards[0];
  if (card?.profil === 'joueur') {
    const o = s.players.find((q) => q.polId === card.polId);
    if (o) lines.push(EL_HOOKS.duo?.(s, pl, o.id) ?? '');
  } else if (card) {
    appointPM(s, pl, card.polId);
    const pr = PM_PROFILS[card.profil];
    applyEl(x, pr?.fx);
    if (card.profil === 'surprise') pl.flags.pmSurprise = s.day + 60;
    if (card.profil === 'rival') addRel(s, pl, card.polId, 10, 'Matignon');
    const pm = s.pols[card.polId];
    addNews(s, '250', `${pm.name} nommé·e Premier ministre${card.profil === 'ouverture' && pm.partyId ? ` : l'ouverture vers ${s.parties[pm.partyId]?.short}` : ''}`, 'gouvernement', 'AFP');
    lines.push(`${pm.name} est ton Premier ministre (${pr?.nom.toLowerCase()}). Survie estimée à une censure : ${card.survie} %.`);
  }
  // les trois premières signatures
  for (const id of ((d.decrets ?? []) as string[]).slice(0, 3)) {
    const dc = DECRETS.find((x2) => x2.id === id);
    if (!dc) continue;
    applyEl(x, dc.fx);
    e.decrets.push(id);
  }
  if (e.decrets.length) addNews(s, '250', `Premières signatures à l'Élysée : ${e.decrets.map((id) => DECRETS.find((x2) => x2.id === id)!.label.toLowerCase()).slice(0, 2).join(' ; ')}`, 'gouvernement', 'Le Parisien');
  // la feuille de route
  e.priorities = ((d.priorites ?? []) as string[]).filter((id) => PRIO_BY_ID[id]).slice(0, 3);
  if (e.priorities.length < 3) for (const p of PRIORITES) if (e.priorities.length < 3 && !e.priorities.includes(p.id)) e.priorities.push(p.id);
  e.stage = 'ok';
  e.start = snapshot(s, pl);
  e.dates.push({ day: s.day, text: 'Investiture à l\'Élysée' });
  addNews(s, '250', `Investiture : ${me.name} prend ses fonctions à l'Élysée`, 'institutions', 'France 2', 'pos');
  m.resolved = 'ok';
  m.read = true;
  m.outcome = lines.join('\n');
  // ce qui attendait la fin de la cérémonie (la dissolution…) revient sur le bureau
  for (const h of e.held ?? []) {
    h.day = s.day;
    pl.inbox.unshift(h);
  }
  e.held = undefined;
  sendMsg(s, pl, { kind: 'info', from: pl.staff.secretaire, role: 'Secrétaire général·e de l\'Élysée', subject: 'Bienvenue à l\'Élysée', body: fill(ELYSEE.investiture.bascule, { titre: titreOf(me) }) + `\n\nTa feuille de route : ${e.priorities.map((id) => PRIO_BY_ID[id].nom).join(', ')}. Tu as 100 jours.` , read: false });
  logPl(s, pl, 'Investiture à l\'Élysée');
  return { ok: true, text: lines.join('\n'), data: { lines } };
}

// ---------------------------------------------------------------- le Conseil des ministres
const condOk = (s: GameState, cond?: Record<string, any>) => {
  if (!cond) return true;
  const c = s.countries['250'];
  const t = s.govs['250']?.mods?.tension ?? 30;
  if (cond.deficitMin !== undefined && c.deficit < cond.deficitMin) return false;
  if (cond.tensionMin !== undefined && t < cond.tensionMin) return false;
  if (cond.chomageMin !== undefined && c.unemployment < cond.chomageMin) return false;
  if (cond.inflationMin !== undefined && c.inflation < cond.inflationMin) return false;
  if (cond.mois && !cond.mois.includes(dateOf(s, s.day).getUTCMonth() + 1)) return false;
  return true;
};
export interface ConseilP { reformes?: { uid: string; nom: string }[]; dil: string; nom?: { id: string; poste: string; ministre: string; cands: { id: 'ministre' | 'moi'; name: string; comp: number; loy: number; desc: string }[] }; comm?: { ministre: string; texte: string }; textes: string[]; retour?: boolean }
export function buildConseil(s: GameState, pl: Player): ConseilP | null {
  const e = pl.elysee!;
  const has = (pf: string) => !!ministerOf(s, pf);
  let dil: Dilemme | undefined;
  let retour = false;
  if (e.pendingDil && e.pendingDil.day <= s.day && DIL_BY_ID[e.pendingDil.id]) {
    dil = DIL_BY_ID[e.pendingDil.id];
    retour = true;
    e.pendingDil = undefined;
  }
  if (!dil) {
    const pool = DILEMMES.filter((x) => condOk(s, x.cond) && has(x.a) && has(x.b) && s.day - (e.dilemmes[x.id] ?? -999) > 150);
    const capPool = e.cap && e.cap.until >= s.day ? pool.filter((x) => x.theme === e.cap!.theme) : [];
    const prioThemes = e.priorities.map((id) => PRIO_BY_ID[id]?.theme);
    const weighted = (capPool.length ? capPool : pool).flatMap((x) => (prioThemes.includes(x.theme) ? [x, x] : [x]));
    dil = weighted.length ? R.pick(weighted) : DILEMMES.filter((x) => has(x.a) && has(x.b)).sort((a, b) => (e.dilemmes[a.id] ?? -999) - (e.dilemmes[b.id] ?? -999))[0];
  }
  if (!dil) return null;
  // une nomination, une semaine sur deux environ
  let nom: ConseilP['nom'];
  const noms = (CONSEIL.nominations as { id: string; poste: string; ministre: string }[]).filter((n) => !e.nominations.includes(n.id) && has(n.ministre));
  const wantPrefet = e.priorities.includes('securite') && noms.some((n) => n.id === 'prefet_police');
  if (noms.length && R.chance(wantPrefet ? 0.7 : 0.45)) {
    const n = wantPrefet && R.chance(0.6) ? noms.find((x) => x.id === 'prefet_police')! : R.pick(noms);
    const g1 = R.chance(0.5) ? 'F' : 'H';
    const g2 = R.chance(0.5) ? 'F' : 'H';
    const min = ministerOf(s, n.ministre);
    nom = {
      id: n.id, poste: n.poste, ministre: n.ministre,
      cands: [
        { id: 'ministre', name: genName(R, g1, 'France'), comp: R.int(70, 88), loy: R.int(35, 55), desc: `Le choix ${min ? 'de ' + min.name : 'du ministre'} : très compétent·e, mais fidèle à son ministre avant tout.` },
        { id: 'moi', name: genName(R, g2, 'France'), comp: R.int(42, 75), loy: R.int(75, 95), desc: 'Ton choix : une personne qui te doit tout. Compétence variable, et la presse parlera de copinage.' },
      ],
    };
  }
  const comms = (CONSEIL.communications as { ministre: string; texte: string; cond?: any }[]).filter((c) => has(c.ministre) && condOk(s, c.cond));
  const comm = comms.length ? R.pick(comms) : undefined;
  const g = s.govs['250'];
  const textes: string[] = [];
  for (const id of e.priorities) {
    const o = PRIO_BY_ID[id]?.objectifs.find((x) => x.t === 'law');
    const lid = o?.ids?.find((l) => !g?.laws.some((ls) => ls.id === l && ls.status === 'adoptee'));
    if (lid && !textes.includes(lid) && textes.length < 2) textes.push(lid);
  }
  const reformes = (s.reformes ?? []).filter((r) => r.status === 'encours' && r.etape === 3).map((r) => ({ uid: r.uid, nom: (RFJ as any).reformes.find((x: any) => x.id === r.id)?.nom ?? r.id }));
  return { dil: dil.id, nom, comm, textes, retour, reformes };
}

function sendConseil(s: GameState, pl: Player) {
  const p = buildConseil(s, pl);
  if (!p) return;
  const d = DIL_BY_ID[p.dil];
  sendMsg(s, pl, {
    kind: 'elysee', urgent: true, from: 'Secrétariat général du gouvernement', role: 'Conseil des ministres',
    subject: `Conseil des ministres du ${fmtDay(s, s.day)}`,
    body: `Salon Murat, 10 heures. L'ordre du jour :\n\n• Les textes : ${p.textes.length ? p.textes.length + ' projet(s) prêt(s) pour le Parlement' : 'aucun texte cette semaine'}\n• Les nominations : ${p.nom ? p.nom.poste : 'aucune'}\n• L'arbitrage du jour : ${d.titre}${p.retour ? ' (le dossier revient sur la table)' : ''}\n• La communication : ${p.comm ? 'le ministère ' + (p.comm.ministre === 'Intérieur' ? 'de l\'' : 'de ') + p.comm.ministre : 'aucune'}`,
    ref: { tpl: '_conseil', p },
  });
}

export function recomputeAmbiance(s: GameState, pl: Player) {
  const g = s.govs['250'];
  if (!g || !pl.elysee) return;
  const loys = [g.pmId, ...g.ministers.map((m) => m.polId)].map((id) => (id ? s.pols[id]?.stats.loyaute : undefined)).filter((v): v is number => v !== undefined);
  const avg = loys.length ? loys.reduce((a, b) => a + b, 0) / loys.length : 50;
  pl.elysee.ambiance = clamp(Math.round((avg - 25) / 11), 1, 5);
}
export function grumpiest(s: GameState): { pf: string; p: Politician } | undefined {
  const g = s.govs['250'];
  if (!g) return undefined;
  const list = g.ministers.map((m) => ({ pf: m.portfolio, p: s.pols[m.polId] })).filter((x) => x.p);
  return list.sort((a, b) => a.p.stats.loyaute - b.p.stats.loyaute)[0];
}

function conseil(s: GameState, pl: Player, m: Message, pickId: string, nomId: string | undefined, k: number, byPM = false): { ok: boolean; text: string; data?: any } {
  const e = pl.elysee!;
  const x = ctxOf(s, pl);
  const p = m.ref!.p as ConseilP;
  const d = DIL_BY_ID[p.dil];
  const lines: string[] = [];
  const A = ministerOf(s, d.a);
  const B = ministerOf(s, d.b);
  if (e.capAn && e.capAn.until >= s.day && e.capAn.theme === d.theme && pickId !== 'D') {
    k *= 1.2;
    lines.push('   Le thème de l\'année : cet arbitrage compte davantage.');
  }
  const loyLine = (who: Politician | undefined, pf: string, v: number) => {
    if (!who || !v) return;
    who.stats.loyaute = clamp(who.stats.loyaute + v, 0, 99);
    lines.push(`   ${pf} (${who.name}) : loyauté ${v > 0 ? '+' : '−'}${Math.abs(v)}`);
  };
  if (pickId === 'D') {
    e.pendingDil = { id: d.id, day: s.day + 21 };
    lines.push(`⏳ « ${d.titre} » : tu renvoies le dossier. Il reviendra dans trois semaines, plus urgent.`);
    loyLine(A, d.a, -3);
    loyLine(B, d.b, -3);
  } else {
    const c = d.choix.find((x2) => x2.id === pickId);
    if (!c) return { ok: false, text: 'Choisis une option.' };
    if (c.capital && e.capital + c.capital < 0) return { ok: false, text: `Pas assez de capital politique pour ce compromis (il en faut ${-c.capital}).` };
    if (c.capital) e.capital = clamp(e.capital + c.capital, 0, 100);
    if (c.risque && R.chance(c.risque.chance)) {
      applyEl(x, c.fx, k);
      applyEl(x, c.risque.fx);
      lines.push(`⚔ « ${d.titre} » : ${c.label.toLowerCase()}.`, `   ⚠ ${c.risque.texte}`);
    } else {
      applyEl(x, c.fx, k);
      lines.push(`⚔ « ${d.titre} » : ${c.label.toLowerCase()}.`);
    }
    if (pickId === 'A') lines[lines.length - 1] += ` Tu donnes raison au ministère ${d.a === 'Intérieur' ? 'de l\'' : 'de '}${d.a}.`;
    if (pickId === 'B') lines[lines.length - 1] += ` Tu donnes raison au ministère ${d.b === 'Intérieur' ? 'de l\'' : 'de '}${d.b}.`;
    loyLine(A, d.a, c.loy?.a ?? 0);
    loyLine(B, d.b, c.loy?.b ?? 0);
    if (!e.conseilThemes.includes(d.theme)) e.conseilThemes.push(d.theme);
    if (e.cap && e.cap.until >= s.day && e.cap.theme === d.theme) {
      e.capital = clamp(e.capital + 2, 0, 100);
      lines.push('   Le cap de la semaine est tenu : capital politique +2.');
    }
  }
  e.dilemmes[d.id] = s.day;
  EL_HOOKS.conseilDone?.(s, pl, d, pickId);
  if (p.nom) {
    const min = ministerOf(s, p.nom.ministre);
    const cand = p.nom.cands.find((c) => c.id === (nomId === 'moi' ? 'moi' : 'ministre'))!;
    e.nominations.push(p.nom.id);
    if (cand.id === 'ministre') {
      if (min) min.stats.loyaute = clamp(min.stats.loyaute + 4, 0, 99);
      nudge(x.me, { cred: 0.5 });
      lines.push(`✓ ${p.nom.poste} : ${cand.name}, le choix du ministre, est nommé·e.`);
    } else {
      if (min) min.stats.loyaute = clamp(min.stats.loyaute - 5, 0, 99);
      e.capital = clamp(e.capital + 1, 0, 100);
      lines.push(`✓ ${p.nom.poste} : ${cand.name}, ton candidat·e, est nommé·e.${min ? ` (loyauté de ${min.name} −5)` : ''}`);
      if (R.chance(0.25)) {
        applyEl(x, { approval: -1 });
        addNews(s, '250', `Nomination de ${cand.name} : l'opposition dénonce « le fait du prince »`, 'gouvernement', 'Mediapart', 'neg');
        lines.push('   La presse parle de copinage : popularité −1.');
      }
    }
  }
  const before = e.ambiance;
  recomputeAmbiance(s, pl);
  lines.push(`Ambiance autour de la table : ${'●'.repeat(e.ambiance)}${'○'.repeat(5 - e.ambiance)}${e.ambiance !== before ? ` (${e.ambiance > before ? '+' : '−'}${Math.abs(e.ambiance - before)})` : ''}`);
  // les ministres à bout
  const low = grumpiest(s);
  if (low && low.p.stats.loyaute < 25 && R.chance(0.3)) {
    lines.push(`💥 ${low.p.name} claque la porte du gouvernement : « Je ne peux plus cautionner ces arbitrages. »`);
    resign(s, pl, low.pf);
  } else if (e.ambiance <= 1 && R.chance(0.5)) {
    addNews(s, '250', `« Selon un ministre présent… » : les fuites se multiplient après le Conseil des ministres`, 'gouvernement', 'Le Canard enchaîné', 'neg');
    applyEl(x, { approval: -0.5 });
    lines.push('   Des fuites dans la presse : l\'ambiance au gouvernement est exécrable.');
  }
  e.conseils++;
  if (e.conseils === 1) e.dates.push({ day: s.day, text: 'Premier Conseil des ministres' });
  if (byPM) lines.unshift('Le Premier ministre a présidé à ta place.');
  e.lastConseil = { day: s.day, lines };
  m.resolved = byPM ? 'pm' : 'tenu';
  m.read = true;
  m.outcome = lines.join('\n');
  addNews(s, '250', `Conseil des ministres : ${d.titre.toLowerCase()}, l'arbitrage de l'Élysée`, 'gouvernement', 'AFP');
  return { ok: true, text: lines.join('\n'), data: { lines } };
}

function resign(s: GameState, pl: Player, pf: string) {
  const g = s.govs['250'];
  const m = g?.ministers.find((x) => x.portfolio === pf);
  if (!g || !m) return;
  const old = s.pols[m.polId];
  const me = s.pols[pl.polId];
  const camp = campParties(s, pl);
  const pool = Object.values(s.pols).filter((p) => p.countryId === '250' && p.alive && !p.playerId && p.id !== me.id && p.partyId && camp.has(p.partyId) && !g.ministers.some((x) => x.polId === p.id) && p.id !== g.pmId).sort((a, b) => b.stats.competence - a.stats.competence);
  const nw = pool[0];
  if (old) {
    old.role = 'Ancien·ne ministre';
    addRel(s, pl, old.id, -20, 'sa démission');
  }
  if (nw) {
    m.polId = nw.id;
    nw.role = `Ministre (${pf})`;
  } else g.ministers = g.ministers.filter((x) => x !== m);
  addNews(s, '250', `Démission fracassante : ${old?.name ?? 'un·e ministre'} quitte le gouvernement${nw ? `, remplacé·e par ${nw.name}` : ''}`, 'gouvernement', 'BFMTV', 'neg');
  applyEl(ctxOf(s, pl), { approval: -1.5 });
  if (pl.elysee) pl.elysee.capital = clamp(pl.elysee.capital - 3, 0, 100);
}

/** « Renvoyer au Premier ministre » : il décide à ta place. Pratique, mais un président absent perd du crédit. */
function renvoi(s: GameState, pl: Player, m: Message | undefined): { ok: boolean; text: string; data?: any } {
  const e = pl.elysee!;
  if (!m || m.resolved) return { ok: false, text: 'C\'est déjà décidé.' };
  const month = Math.floor(s.day / 30);
  if (!e.renvois || e.renvois.month !== month) e.renvois = { month, n: 0 };
  e.renvois.n++;
  e.renvoisTotal = (e.renvoisTotal ?? 0) + 1;
  let extra = '';
  if (e.renvois.n > 3) {
    e.capital = clamp(e.capital - 1, 0, 100);
    extra = '\nTu renvoies beaucoup de dossiers à Matignon ce mois-ci : la presse parle d\'un « président absent ». Capital politique −1.';
  }
  e.pmTrust = clamp(e.pmTrust + 1, 0, 100);
  if (m.ref?.tpl === '_conseil') {
    const p = m.ref.p as ConseilP;
    const d = DIL_BY_ID[p.dil];
    const pickId = R.chance(0.5) ? 'A' : 'B';
    const r = conseil(s, pl, m, pickId, 'ministre', 0.7, true);
    return { ...r, text: r.text + extra, data: { ...(r.data ?? {}), d: d.id } };
  }
  if (!m.choices?.length) return { ok: false, text: 'Rien à décider ici.' };
  const out = resolveChoice(s, pl, m.id, m.choices[m.choices.length - 1].id, true);
  if (m.outcome) m.outcome = m.outcome.replace('(Sans réponse de ta part, ton équipe a tranché.) ', '(Le Premier ministre a tranché.) ');
  return { ok: true, text: 'Le Premier ministre a tranché. ' + (out ?? '').replace('(Sans réponse de ta part, ton équipe a tranché.) ', '') + extra };
}

// ---------------------------------------------------------------- les rendez-vous de la semaine
function sendCabinet(s: GameState, pl: Player) {
  const e = pl.elysee!;
  const themes: { id: string; nom: string }[] = [];
  for (const id of e.priorities) { const p = PRIO_BY_ID[id]; if (p && !themes.some((t) => t.id === p.theme)) themes.push({ id: p.theme, nom: p.nom }); }
  const top = Object.entries(s.fr.topics ?? {}).sort((a, b) => b[1] - a[1]).map(([k]) => k);
  const extra = PRIORITES.find((p) => top.includes(p.theme) && !themes.some((t) => t.id === p.theme));
  if (extra) themes.push({ id: extra.theme, nom: extra.nom });
  sendMsg(s, pl, {
    kind: 'event', urgent: false, from: pl.staff.secretaire, role: 'Réunion de cabinet du lundi', subject: 'Le cap de la semaine',
    body: ELYSEE.cabinet.texte, expires: s.day + 2,
    choices: [...themes.slice(0, 4).map((t) => ({ id: 't_' + t.id, label: `Cap sur : ${t.nom}`, tag: 'Cap' })), { id: 'aucun', label: 'Laisser chacun travailler', tag: 'Libre' }],
    ref: { tpl: '_cabinet', p: {} },
  });
}
function sendPmTete(s: GameState, pl: Player) {
  const g = s.govs['250'];
  const pm = g?.pmId ? s.pols[g.pmId] : undefined;
  if (!pm) return;
  const me = s.pols[pl.polId];
  const e = pl.elysee!;
  const ombre = pm.notoriete > me.notoriete - 5 && pm.sympathie > me.sympathie;
  if (e.cohab) {
    sendMsg(s, pl, {
      kind: 'event', urgent: false, from: pm.name, role: 'Premier ministre de cohabitation · l\'entretien du vendredi', subject: 'L\'entretien avec Matignon',
      body: `${pm.name} vient pour l'entretien hebdomadaire. Vous n'êtes pas du même camp, et tout le monde le sait. Confiance entre l'Élysée et Matignon : ${Math.round(e.pmTrust)}/100.\n\nQuelle attitude adoptes-tu ?`,
      expires: s.day + 2,
      choices: (ELYSEE.cohab_consignes as any[]).map((c) => ({ id: c.id, label: c.label, desc: c.desc })),
      ref: { tpl: '_pmtete', p: { pm: pm.id, cohab: 1 } },
    });
    return;
  }
  sendMsg(s, pl, {
    kind: 'event', urgent: false, from: pm.name, role: 'Premier ministre · tête-à-tête du vendredi', subject: 'Le point avec Matignon',
    body: `${pm.name} vient faire le point de la semaine. Confiance entre l'Élysée et Matignon : ${Math.round(e.pmTrust)}/100.${ombre ? '\n\nLa presse commence à dire que « le vrai patron, c\'est Matignon ». Attention à l\'ombre de ton Premier ministre.' : ''}\n\nQuelle consigne lui donnes-tu pour la semaine prochaine ?`,
    expires: s.day + 2,
    choices: [
      ...(() => { const r = (s.reformes ?? []).find((x) => x.status === 'encours' && x.by === pl.id); const nom = r ? ((RFJ as any).reformes.find((d: any) => d.id === r.id)?.nom ?? 'la réforme') : ''; return r ? [{ id: 'prep_' + r.uid, label: `« Préparez ${nom.charAt(0).toLowerCase() + nom.slice(1)} »`, desc: 'La réforme avance d\'une semaine plus vite.' }] : []; })(),
      ...(ELYSEE.pm_consignes as any[]).map((c) => ({ id: c.id, label: c.label, desc: c.desc })),
    ],
    ref: { tpl: '_pmtete', p: { pm: pm.id } },
  });
}

let hooked = false;
function hooks() {
  if (hooked) return;
  hooked = true;
  SPECIAL_HOOKS._passation = (s, _pl, choiceId) => {
    const P = s.fr.pres;
    if (choiceId === 'vite' && (P.passation ?? 0) > s.day + 1) {
      P.passation = s.day + 1;
      addNews(s, '250', `La passation de pouvoir aura lieu dès demain à l'Élysée`, 'institutions', 'franceinfo');
      return 'La passation aura lieu demain. Appuie sur Continuer : l\'Élysée t\'attend.';
    }
    return `La passation aura lieu le ${fmtDay(s, P.passation ?? s.day)}. Tu as le temps de préparer ton équipe.`;
  };
  SPECIAL_HOOKS._cabinet = (s, pl, choiceId) => {
    const e = pl.elysee;
    if (!e || !choiceId.startsWith('t_')) return 'Chaque ministre travaille à son rythme cette semaine.';
    const theme = choiceId.slice(2);
    e.cap = { theme, until: s.day + 6 };
    const t = (s.fr.topics ??= {});
    t[theme] = clamp((t[theme] ?? 20) + 12, 0, 100);
    const p = PRIORITES.find((x) => x.theme === theme);
    return `Cap sur ${p?.nom.toLowerCase() ?? theme} : les dossiers de ce thème passent en priorité au Conseil de mercredi, et toute la communication en parle.`;
  };
  SPECIAL_HOOKS._pmtete = (s, pl, choiceId, p) => {
    const e = pl.elysee;
    if (e && choiceId.startsWith('prep_')) {
      const r = (s.reformes ?? []).find((x) => x.uid === choiceId.slice(5) && x.status === 'encours');
      if (r) r.until = Math.max(s.day, r.until - 7);
      e.pmTrust = clamp(e.pmTrust + 2, 0, 100);
      EL_HOOKS.tete?.(s, pl, choiceId);
      return 'Matignon met les bouchées doubles : la réforme avance d\'une semaine plus vite.';
    }
    const c = ((p.cohab ? ELYSEE.cohab_consignes : ELYSEE.pm_consignes) as any[]).find((x) => x.id === choiceId);
    if (!e || !c) return '';
    applyEl(ctxOf(s, pl), c.fx);
    e.pmTrust = clamp(e.pmTrust + (c.pmTrust ?? 0), 0, 100);
    const pm = p.pm ? s.pols[p.pm] : undefined;
    if (pm && c.pmNoto) nudge(pm, { noto: c.pmNoto, symp: 1 });
    if (pm && c.pmSymp) nudge(pm, { symp: c.pmSymp });
    if (c.id === 'parlement') e.parlementBonus = s.day + 7;
    if (c.id === 'front') e.expo = clamp((e.expo ?? 30) - 10, 0, 100);
    EL_HOOKS.tete?.(s, pl, choiceId);
    const pmPl = pm?.playerId ? s.players.find((q) => q.polId === pm.id) : undefined;
    if (pmPl && p.cohab) (pmPl.sms ??= []).unshift({ id: uid(s, 'sm'), day: s.day, from: 'L\'Élysée', text: `Entretien du vendredi : ${c.label}`, tone: c.pmTrust > 0 ? 'pos' : 'neg' });
    return c.effet;
  };
}

// ---------------------------------------------------------------- les objectifs des 100 jours
export function objectiveDone(s: GameState, pl: Player, o: Priorite['objectifs'][number]): boolean {
  const e = pl.elysee;
  if (!e) return false;
  const c = fr(s, pl);
  const me = s.pols[pl.polId];
  const g = s.govs['250'];
  switch (o.t) {
    case 'law': return !!g?.laws.some((l) => o.ids!.includes(l.id) && l.status === 'adoptee' && l.day >= e.since);
    case 'decret': return (o.ids ?? []).some((id) => e.decrets.includes(id)) || (o.acts ?? []).some((a) => (e.acts[a] ?? 0) > 0);
    case 'act': return (e.acts[o.id!] ?? 0) >= (o.n ?? 1);
    case 'conseil': return (o.themes ?? []).some((t) => e.conseilThemes.includes(t));
    case 'nomination': return (o.ids ?? []).some((id) => e.nominations.includes(id));
    case 'kpi':
      if (o.k === 'pouvoirAchat') return indicators(s, pl).pouvoirAchat >= e.start.pa + (o.d ?? 0);
      if (o.k === 'cred') return me.credibilite >= e.start.cred + (o.d ?? 0);
      return false;
    case 'seg': return (me.segImage[o.id!] ?? 0) >= (e.start.seg[o.id!] ?? 0) + (o.d ?? 0);
    case 'lobby': return lobbyRel(s, pl, o.id!) >= (e.start.lobbies[o.id!] ?? 0) + (o.d ?? 0);
    case 'unemp': return s.day - e.since >= 60 && c.unemployment <= e.start.unemp + 0.05;
  }
  return false;
}
/** L'avancement de chaque priorité : objectifs atteints (une fois atteint, un objectif reste acquis). */
export function prioProgress(pl: Player) {
  const e = pl.elysee;
  return (e?.priorities ?? []).map((id) => {
    const p = PRIO_BY_ID[id];
    const done = p ? p.objectifs.map((_, i) => e!.done.includes(`${id}:${i}`)) : [];
    return { p, done, n: done.filter(Boolean).length };
  }).filter((x) => x.p);
}

function checkObjectives(s: GameState, pl: Player) {
  const e = pl.elysee!;
  if (s.day > e.since + 100) return;
  for (const id of e.priorities) {
    const p = PRIO_BY_ID[id];
    if (!p) continue;
    p.objectifs.forEach((o, i) => {
      const key = `${id}:${i}`;
      if (e.done.includes(key) || !objectiveDone(s, pl, o)) return;
      e.done.push(key);
      e.capital = clamp(e.capital + 1, 0, 100);
      (pl.sms ??= []).unshift({ id: uid(s, 'sm'), day: s.day, from: 'Secrétariat général', text: `Feuille de route · ${p.nom} : « ${o.label} » ✓`, tone: 'pos' });
      if (p.objectifs.every((_, j) => e.done.includes(`${id}:${j}`))) e.dates.push({ day: s.day, text: `Priorité tenue : ${p.nom}` });
    });
  }
}

/** Le bulletin des 100 jours : des notes sur 20, comme une édition spéciale. */
export function bilanNotes(s: GameState, pl: Player) {
  const e = pl.elysee!;
  const c = fr(s, pl);
  const t = s.govs['250']?.mods?.tension ?? 30;
  const prio = prioProgress(pl);
  const full = prio.filter((x) => x.n === x.p.objectifs.length).length;
  const n20 = (v: number) => clamp(Math.round(v), 3, 19);
  const notes = [
    { k: 'Feuille de route', v: n20(4 + prio.reduce((a, x) => a + x.n, 0) * 1.7) },
    { k: 'Économie', v: n20(10 + (c.growth - e.start.growth) * 6 - (c.unemployment - e.start.unemp) * 8 - (c.deficit - e.start.deficit) * 3) },
    { k: 'Climat social', v: n20(10 - (t - e.start.tension) / 2) },
    { k: 'Popularité', v: n20(c.approval / 3.6) },
    { k: 'Gouvernement', v: n20(e.ambiance * 3 + 3) },
  ];
  const avg = notes.reduce((a, n) => a + n.v, 0) / notes.length;
  const mot = (ELYSEE.bilan100.mots as { min: number; texte: string }[]).find((m) => avg >= m.min)?.texte ?? '';
  return { notes, avg: Math.round(avg * 10) / 10, mot, full, satisfaits: Math.round(c.approval) };
}

function sendBilan100(s: GameState, pl: Player) {
  const e = pl.elysee!;
  e.bilan100 = true;
  const b = bilanNotes(s, pl);
  const x = ctxOf(s, pl);
  for (let i = 0; i < b.full; i++) applyEl(x, { capital: 5, approval: 2 });
  const g = s.govs['250'];
  if (g && (g.graceUntil ?? 0) > s.day) g.graceUntil = s.day;
  e.dates.push({ day: s.day, text: `Les 100 jours : ${b.mot.replace(/[«»]/g, '').trim()}` });
  addNews(s, '250', `Les 100 jours de ${x.me.name} : ${b.mot}`, 'institutions', 'Le Monde', b.avg >= 12 ? 'pos' : 'neg');
  sendMsg(s, pl, {
    kind: 'elysee', urgent: true, from: 'La presse', role: 'Édition spéciale', subject: 'Les 100 jours du président',
    body: `${b.mot}\n\nPriorités tenues : ${b.full} sur 3. ${b.full ? `Récompense : capital politique +${b.full * 5}, popularité +${b.full * 2}.` : 'Aucune priorité tenue en entier.'}\nL'état de grâce est terminé.`,
    ref: { tpl: '_bilan100', p: b },
  });
}

// ---------------------------------------------------------------- chaque jour
export function elyseeDaily(s: GameState) {
  hooks();
  syncElysee(s);
  for (const pl of s.players) {
    const e = pl.elysee;
    if (!e || e.stage !== 'ok' || !isPresidentFr(s, pl)) continue;
    const c = fr(s, pl);
    const g = s.govs['250'];
    // l'usure : elle monte dès que l'état de grâce est fini, et elle abaisse le plafond de popularité
    // en cohabitation, c'est Matignon qui s'use : l'usure du président redescend doucement
    if (e.cohab) e.usure = clamp(e.usure - 1 / 90, 0, 100);
    else if (!g?.graceUntil || s.day > g.graceUntil) e.usure = clamp(e.usure + 1 / 30, 0, 100);
    const ceiling = 75 - e.usure * 0.5 - (e.cohab ? 8 : 0);
    if (c.approval > ceiling) c.approval = Math.max(ceiling, c.approval - 0.6);
    const wd = weekday(s);
    if (wd === 1) {
      if (c.approval > 50 && e.capital < 70) e.capital = Math.min(70, e.capital + 1);
      else if (c.approval < 30) e.capital = clamp(e.capital - 1, 0, 100);
      if (!e.cohab) sendCabinet(s, pl);
    }
    if (wd === 3 && s.day > e.since + 1) {
      // un Conseil pas tenu la semaine dernière : le Premier ministre l'a présidé
      for (const old of pl.inbox.filter((m) => !m.resolved && m.ref?.tpl === '_conseil')) conseil(s, pl, old, R.chance(0.5) ? 'A' : 'B', 'ministre', 0.7, true);
      if (!(e.cohab && EL_HOOKS.conseil?.(s, pl))) sendConseil(s, pl);
    }
    if (wd === 5 && s.day > e.since + 2) sendPmTete(s, pl);
    checkObjectives(s, pl);
    if (!e.bilan100 && s.day >= e.since + 100) sendBilan100(s, pl);
    if (e.capital < 10 && !e.finRegne) {
      e.finRegne = true;
      addNews(s, '250', `Dans la majorité, on commence à parler de « fin de règne »`, 'politique', 'Le Figaro', 'neg');
      pl.partyConfidence = clamp((pl.partyConfidence ?? 60) - 5, 0, 100);
    } else if (e.capital >= 20) e.finRegne = false;
  }
}

// ---------------------------------------------------------------- branchements avec le reste du jeu
/** La parole présidentielle : trop exposée, elle porte moins (« hyperprésidence »). */
export function expoFactor(pl: Player) {
  const x = pl.elysee?.expo ?? 30;
  return pl.elysee?.stage === 'ok' && x > 70 ? 0.7 : 1;
}
const EXPO_ACTS: Record<string, number> = { allocution: 20, entretien_pres: 15, attaque_media: 8, deplacement: 3 };
export function elyseeOnAct(s: GameState, pl: Player, act: string) {
  const e = pl.elysee;
  if (!e || e.stage !== 'ok') return;
  e.acts[act] = (e.acts[act] ?? 0) + 1;
  if (EXPO_ACTS[act]) e.expo = clamp((e.expo ?? 30) + EXPO_ACTS[act], 0, 100);
  void s;
}
/** Le 49.3 coûte 15 de capital politique en mode Élysée. */
export function elyseeBlock493(s: GameState, pl: Player): string | null {
  return elyseeOn(s, pl) && pl.elysee!.capital < 15 ? `Pas assez de capital politique pour un 49.3 (il en faut 15, tu en as ${Math.round(pl.elysee!.capital)}). Fais voter le texte normalement, ou regagne du capital.` : null;
}
export function elyseeOnLaw(s: GameState, pl: Player, use493: boolean, ok: boolean, name: string) {
  const e = pl.elysee;
  if (!e || !elyseeOn(s, pl)) return '';
  if (use493) {
    e.capital = clamp(e.capital - 15, 0, 100);
    e.usure = clamp(e.usure + 5, 0, 100);
    e.n493 = (e.n493 ?? 0) + 1;
    e.last493 = s.day;
  }
  if (ok) {
    if (!use493) e.capital = clamp(e.capital + 2, 0, 100);
    for (const k in e.groupes ?? {}) e.groupes![k].humeur = clamp(e.groupes![k].humeur + (use493 ? -3 : 2), 0, 100);
    e.dates.push({ day: s.day, text: `Loi adoptée : ${name}` });
    if (e.dates.length > 60) e.dates.splice(0, e.dates.length - 60);
  }
  return use493 ? '\nCapital politique −15, usure +5.' : ok ? '\nCapital politique +2.' : '';
}
/** Remanier coûte du capital : 20 pour changer de Premier ministre, 5 pour un ministre. */
export function elyseeAppointCost(s: GameState, pl: Player, portfolio: string) {
  return elyseeOn(s, pl) ? (portfolio === 'Premier ministre' ? 20 : 5) : 0;
}
export function elyseeOnAppoint(s: GameState, pl: Player, portfolio: string) {
  const cost = elyseeAppointCost(s, pl, portfolio);
  if (!cost || !pl.elysee) return '';
  pl.elysee.capital = clamp(pl.elysee.capital - cost, 0, 100);
  if (portfolio === 'Premier ministre') {
    pl.elysee.usure = clamp(pl.elysee.usure - 10, 0, 100);
    pl.elysee.pmTrust = 60;
    pl.elysee.dates.push({ day: s.day, text: 'Changement de Premier ministre' });
    pl.elysee.pmChanges = (pl.elysee.pmChanges ?? 0) + 1;
    pl.elysee.nouveaute = s.day + 56;
    pl.elysee.usureGouv = 20;
  } else pl.elysee.remaniements = (pl.elysee.remaniements ?? 0) + 1;
  recomputeAmbiance(s, pl);
  return ` Capital politique −${cost}.`;
}

/** La note du matin du secrétaire général : trois lignes qui changent chaque jour. */
export function morningNote(s: GameState, pl: Player): string[] {
  const c = fr(s, pl);
  const g = s.govs['250'];
  const e = pl.elysee;
  const out: string[] = [];
  const h = (pl.hist ?? []).filter((x) => x.approval !== undefined);
  const prev = h.length > 7 ? h[h.length - 8].approval! : undefined;
  const dA = prev !== undefined ? Math.round(c.approval - prev) : 0;
  const k = s.day % 3;
  if (k === 0) out.push(`Popularité : ${Math.round(c.approval)} %${dA ? ` (${dA > 0 ? '+' : '−'}${Math.abs(dA)} en une semaine)` : ', stable sur la semaine'}.`);
  else if (k === 1) out.push(`Chômage ${c.unemployment.toFixed(1).replace('.', ',')} %, inflation ${c.inflation.toFixed(1).replace('.', ',')} %, déficit ${c.deficit.toFixed(1).replace('.', ',')} % du PIB.`);
  else out.push(`Tension sociale : ${Math.round(g?.mods?.tension ?? 30)}/100. ${(g?.mods?.tension ?? 30) > 60 ? 'La rue gronde.' : (g?.mods?.tension ?? 30) > 40 ? 'Le climat est tendu.' : 'Le pays est plutôt calme.'}`);
  const low = grumpiest(s);
  const grace = g?.graceUntil ? g.graceUntil - s.day : 0;
  if (e && e.capital < 15) out.push(`Votre capital politique est au plus bas (${Math.round(e.capital)}) : évitez les passages en force.`);
  else if (low && low.p.stats.loyaute < 35) out.push(`${low.p.name} (${low.pf}) est très mécontent·e. Un départ n'est pas exclu.`);
  else if (grace > 0 && grace < 20) out.push(`L'état de grâce se termine dans ${grace} jours : c'est le moment des réformes difficiles.`);
  else if (e && e.pmTrust < 35) out.push('Matignon traîne des pieds : la confiance avec votre Premier ministre s\'abîme.');
  else {
    const seats = g ? campSeats(s, c, g) : seatsOf(s, campParties(s, pl));
    if (e?.cohab) out.push(`Cohabitation : le gouvernement de Matignon s'appuie sur ${seats} sièges sur 577. C'est lui qui gouverne au quotidien ; à vous la défense et le monde.`);
    else out.push(seats >= 289 ? `Votre majorité tient (${seats} sièges sur 577). Prochain Conseil des ministres : mercredi.` : `Vous n'avez pas de majorité absolue : ${seats} sièges sur 577 pour votre camp. Chaque vote sera un combat.`);
  }
  const n = s.news.find((x) => x.countryId === '250' && x.day >= s.day - 2);
  if (n) out.push(`À la une : « ${n.title} ».`);
  return out;
}
