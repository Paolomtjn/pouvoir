// Outils partagés par tout le moteur : hasard, dates, messages, actu, électorat, sondages.
import type { Candidacy, Country, GameState, Ideo, Message, Party, Player, Politician, PollEntry } from './types';
import { Rng, clamp } from './rng';
import { AXES, dist } from './ideology';
import { SEGMENTS } from '../data/france';
import { styleFx, type StyleFx } from './style';
import { BALANCE } from '../data/balance';

const styleCache = new WeakMap<object, StyleFx>();
export function styleOf(p: Politician): StyleFx {
  let v = styleCache.get(p.avatar);
  if (!v) {
    v = styleFx(p.avatar);
    styleCache.set(p.avatar, v);
  }
  return v;
}

// ---------- Hasard ----------
export let R = new Rng(1);
export function useRng(s: GameState) {
  R = new Rng(s.rng);
}
export function saveRng(s: GameState) {
  s.rng = R.s;
}

// ---------- Identifiants et dates ----------
export function uid(s: GameState, p = 'x'): string {
  s.idc++;
  return p + s.idc.toString(36);
}
const DAY_MS = 86400000;
export function dateOf(s: GameState, day: number): Date {
  return new Date(Date.parse(s.start + 'T12:00:00Z') + day * DAY_MS);
}
export function dayOf(s: GameState, iso: string): number {
  return Math.round((Date.parse(iso + 'T12:00:00Z') - Date.parse(s.start + 'T12:00:00Z')) / DAY_MS);
}
const MONTHS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const MONTHS_L = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const WD = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'];
export function fmtDay(s: GameState, day: number, long = false): string {
  const d = dateOf(s, day);
  return long
    ? `${WD[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS_L[d.getUTCMonth()]} ${d.getUTCFullYear()}`
    : `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}
export function weekday(s: GameState, day = s.day) {
  return dateOf(s, day).getUTCDay();
}
export function monthOf(s: GameState, day = s.day) {
  return dateOf(s, day).getUTCMonth();
}
export function yearOf(s: GameState, day = s.day) {
  return dateOf(s, day).getUTCFullYear();
}

// ---------- Accès rapides ----------
export function shortName(name: string) {
  const w = name.split(' ');
  if (w.length <= 1) return name;
  let rest = w.slice(1).join(' ');
  if (rest.startsWith('de ')) rest = rest.slice(3);
  return rest;
}
export const pol = (s: GameState, id: string): Politician => s.pols[id];
export const party = (s: GameState, id: string | null | undefined): Party | null => (id ? s.parties[id] ?? null : null);
export const playerById = (s: GameState, id: string): Player => s.players.find((p) => p.id === id)!;
export const playerOfPol = (s: GameState, polId: string): Player | undefined => s.players.find((p) => p.polId === polId);
export function isHeadOfState(s: GameState, pl: Player): boolean {
  const c = s.countries[pl.countryId];
  if (!c) return false;
  if (c.leaderId === pl.polId) return true;
  // cohabitation entre joueurs : le Premier ministre gouverne la politique intérieure
  const g = s.govs[c.id];
  return !!g && g.pmId === pl.polId && (s.players.some((o) => o.id !== pl.id && o.polId === c.leaderId) || !!pl.flags.pmIA);
}
/** Cohabitation entre les deux joueurs : renvoie le joueur Premier ministre. */
export function cohabPM(s: GameState, countryId: string): Player | undefined {
  const c = s.countries[countryId];
  const g = s.govs[countryId];
  if (!c || !g?.pmId) return undefined;
  const pm = s.players.find((o) => o.polId === g.pmId);
  return pm && s.players.some((o) => o.id !== pm.id && o.polId === c.leaderId) ? pm : undefined;
}

// ---------- Messages, actu, réseaux ----------
export function sendMsg(s: GameState, pl: Player, m: Partial<Message> & { subject: string; body: string }): Message {
  const msg: Message = {
    id: uid(s, 'm'),
    day: s.day,
    from: m.from ?? pl.staff.secretaire,
    role: m.role ?? 'Secrétariat',
    kind: m.kind ?? 'info',
    ...m,
  } as Message;
  pl.inbox.unshift(msg);
  if (pl.inbox.length > 250) pl.inbox.length = 250;
  return msg;
}
export function addNews(s: GameState, countryId: string, title: string, cat = 'politique', media?: string, tone: 'pos' | 'neg' | 'neu' = 'neu') {
  s.news.unshift({ id: uid(s, 'n'), day: s.day, countryId, title, cat, media, tone });
  if (s.news.length > 400) s.news.length = 400;
}
export function addPost(s: GameState, author: string, handle: string, platform: string, text: string, likes: number, color?: string, mine = false) {
  s.feed.unshift({ id: uid(s, 'f'), day: s.day, author, handle, platform, text, likes: Math.round(likes), color, mine });
  if (s.feed.length > 250) s.feed.length = 250;
}
export function logPl(s: GameState, pl: Player, text: string) {
  pl.log.unshift({ day: s.day, text });
  if (pl.log.length > 200) pl.log.length = 200;
}

// ---------- Effets sur un politicien ----------
export function nudge(p: Politician, d: { symp?: number; cred?: number; noto?: number; seg?: Record<string, number> }) {
  if (d.symp) p.sympathie = clamp(p.sympathie + d.symp, -100, 100);
  if (d.cred) p.credibilite = clamp(p.credibilite + d.cred, 0, 100);
  if (d.noto) p.notoriete = clamp(p.notoriete + d.noto * (d.noto > 0 ? (100 - p.notoriete) / 100 + 0.15 : 1), 0, 100);
  if (d.seg) for (const k in d.seg) p.segImage[k] = clamp((p.segImage[k] ?? 0) + d.seg[k] * (1 - Math.abs(p.segImage[k] ?? 0) / 80), -45, 45);
}
export function moveIdeo(p: Politician, target: Partial<Ideo>, t: number) {
  for (const ax of AXES) {
    const v = target[ax.key];
    if (v !== undefined) p.ideo[ax.key] = clamp(p.ideo[ax.key] + (v - p.ideo[ax.key]) * t, -100, 100);
  }
}

// ---------- Électorat ----------
export interface Option {
  id: string;
  ideo: Ideo;
  bias: number;
  pol?: Politician;
}

function salienceW(s: GameState) {
  return s.fr.salience;
}

export function optionUtility(s: GameState, seg: (typeof SEGMENTS)[number], o: Option): number {
  let u = -4.6 * dist(seg.ideo, o.ideo, salienceW(s)) + o.bias;
  const p = o.pol;
  if (p) {
    const sf = styleOf(p);
    u += 0.022 * p.sympathie + 0.03 * (p.credibilite + sf.cred - 50) + 0.045 * ((p.segImage[seg.id] ?? 0) + (sf.seg[seg.id] ?? 0) * 0.8) + Math.log(p.notoriete / 100 + 0.04);
    if (p.fatigue > 70) u -= (p.fatigue - 70) * 0.01;
  }
  return u;
}

/** Parts de voix (%) par option, en tenant compte de la participation de chaque segment. */
export function computeShares(s: GameState, opts: Option[], noise = 0): { shares: Record<string, number>; bySeg: Record<string, Record<string, number>>; turnout: number } {
  const shares: Record<string, number> = {};
  const bySeg: Record<string, Record<string, number>> = {};
  for (const o of opts) shares[o.id] = 0;
  let totW = 0;
  let totPop = 0;
  for (const seg of SEGMENTS) {
    const us = opts.map((o) => optionUtility(s, seg, o) + (noise ? R.normal(0, noise) : 0));
    const m = Math.max(...us);
    const ex = us.map((u) => Math.exp(u - m));
    const sum = ex.reduce((a, b) => a + b, 0);
    const w = seg.share * seg.turnout * (1 + s.fr.mood * -0.0015);
    totW += w;
    totPop += seg.share;
    bySeg[seg.id] = {};
    opts.forEach((o, i) => {
      const sh = ex[i] / sum;
      bySeg[seg.id][o.id] = sh * 100;
      shares[o.id] += sh * w;
    });
  }
  for (const k in shares) shares[k] = (shares[k] / totW) * 100;
  return { shares, bySeg, turnout: (totW / totPop) * 100 };
}

export function presOptions(s: GameState): Option[] {
  const P = s.fr.pres;
  const left = P.round1 - s.day;
  const vu = left >= 0 && left < BALANCE.voteUtileDays ? BALANCE.voteUtile * (1 - left / BALANCE.voteUtileDays) : 0;
  return P.candidates
    .filter((c) => c.status !== 'retire')
    .map((c) => ({
      id: c.polId,
      ideo: s.pols[c.polId].ideo,
      bias: c.bias + c.momentum + (((c.enthusiasm ?? 50) - 50) / 100) * BALANCE.enthusiasmWeight + (vu ? vu * Math.min(0, Math.log((pollOf(s, c.polId) + 1) / 13)) : 0),
      pol: s.pols[c.polId],
    }));
}

let MEDIAN: Ideo | null = null;
export function medianIdeo(): Ideo {
  if (MEDIAN) return MEDIAN;
  const tot = SEGMENTS.reduce((a, x) => a + x.share * x.turnout, 0);
  const m: any = { eco: 0, auth: 0, souv: 0, soc: 0, env: 0 };
  for (const sg of SEGMENTS) for (const k in m) m[k] += ((sg.ideo as any)[k] * sg.share * sg.turnout) / tot;
  MEDIAN = m;
  return m;
}

/** Stature présidentielle (A-01) : est-ce qu'on t'imagine à la tête de l'État. */
export function statureOf(s: GameState, p: Politician): number {
  const head = s.countries[p.countryId]?.leaderId === p.id;
  const v = p.credibilite * 0.55 + p.notoriete * 0.2 + styleOf(p).stature * 2 + (head ? 12 : 0) + (p.mandates.includes('pm') || p.mandates.includes('president') ? 8 : 0) + (p.traits.includes('calme') ? 4 : 0) - p.fatigue * 0.05;
  return Math.round(clamp(v, 0, 100));
}

/** Taux de rejet (A-16) : part des électeurs qui ne voteront jamais pour toi. */
export function rejetOf(s: GameState, p: Politician): number {
  let tot = 0;
  let w = 0;
  const exposed = p.skeletons.filter((k) => k.exposed).reduce((a, k) => a + k.severity, 0);
  for (const sg of SEGMENTS) {
    const d = dist(sg.ideo, p.ideo, s.fr.salience);
    const z = d * 5.2 - 1.75 - p.sympathie * 0.022 - (p.credibilite - 50) * 0.012 + exposed * 0.08 - (p.segImage[sg.id] ?? 0) * 0.02;
    tot += sg.share * (1 / (1 + Math.exp(-z * 2.2)));
    w += sg.share;
  }
  return Math.round(clamp((tot / w) * 100, 3, 95));
}

/** Ajuste les biais pour reproduire des sondages réels au départ. */
export function calibrate(s: GameState, cands: Candidacy[], targets: Record<string, number>) {
  for (let it = 0; it < 90; it++) {
    const opts = cands.map((c) => ({ id: c.polId, ideo: s.pols[c.polId].ideo, bias: c.bias, pol: s.pols[c.polId] }));
    const { shares } = computeShares(s, opts);
    for (const c of cands) {
      const t = targets[c.polId];
      if (!t) continue;
      c.bias += 0.85 * Math.log(t / Math.max(0.01, shares[c.polId]));
    }
  }
}

export function presShares(s: GameState, noise = 0) {
  const r = computeShares(s, presOptions(s), noise);
  // plafond de verre : au-delà de 38 %, chaque point est de plus en plus dur à gagner (aucun candidat
  // n'a dépassé 47 % au premier tour sous la Ve République). Le surplus est redistribué aux autres.
  const CAP = 36;
  const capped = new Set<string>();
  const ids = Object.keys(r.shares);
  for (let pass = 0; pass < 6; pass++) {
    let excess = 0;
    for (const id of ids) {
      const v = r.shares[id];
      if (v > CAP && !capped.has(id)) {
        const nv = CAP + 12 * (1 - Math.exp(-(v - CAP) / 12)); // ne peut pas dépasser 48 %
        excess += v - nv;
        r.shares[id] = nv;
        capped.add(id);
        for (const k in r.bySeg) if (r.bySeg[k][id] !== undefined) r.bySeg[k][id] *= nv / v;
      }
    }
    if (excess <= 0.001) break;
    // le surplus va aux autres, sans qu'aucun ne puisse dépasser le plafond à son tour
    const rest = ids.filter((id) => !capped.has(id));
    const tot = rest.reduce((a, id) => a + r.shares[id], 0);
    if (!rest.length) break;
    for (const id of rest) r.shares[id] += tot > 0 ? (excess * r.shares[id]) / tot : excess / rest.length;
  }
  return r;
}

/** Second tour : deux candidats + abstention / blanc. */
export function secondRound(s: GameState, a: string, b: string, noise = 0): { a: number; b: number; turnout: number } {
  const ca = s.fr.pres.candidates.find((c) => c.polId === a)!;
  const cb = s.fr.pres.candidates.find((c) => c.polId === b)!;
  const opts: Option[] = [
    { id: a, ideo: s.pols[a].ideo, bias: ca.bias * 0.6 + ca.momentum, pol: s.pols[a] },
    { id: b, ideo: s.pols[b].ideo, bias: cb.bias * 0.6 + cb.momentum, pol: s.pols[b] },
  ];
  let va = 0;
  let vb = 0;
  let tw = 0;
  let tp = 0;
  const front = s.front ?? BALANCE.front;
  const med = medianIdeo();
  const extra = (id: string) => {
    const p = s.pols[id];
    // le front républicain vise l'extrême droite (autorité + souverainisme très élevés)
    const farRight = Math.max(0, (p.ideo.souv + p.ideo.auth) / 2 - 45) / 100;
    return (statureOf(s, p) - 50) * BALANCE.statureWeight2 - front * farRight * 1.2 - Math.max(0, dist(med, p.ideo) - 0.3) * 0.8;
  };
  const extraA = extra(a);
  const extraB = extra(b);
  for (const seg of SEGMENTS) {
    const ua = optionUtility(s, seg, opts[0]) + (noise ? R.normal(0, noise) : 0) + extraA;
    const ub = optionUtility(s, seg, opts[1]) + (noise ? R.normal(0, noise) : 0) + extraB;
    const abst = Math.max(ua, ub) - 0.2 - Math.abs(ua - ub) * 0.15 - 1.3;
    const m = Math.max(ua, ub, abst);
    const ea = Math.exp(ua - m);
    const eb = Math.exp(ub - m);
    const ez = Math.exp(abst - m);
    const sum = ea + eb + ez;
    const w = seg.share * seg.turnout;
    va += (ea / sum) * w;
    vb += (eb / sum) * w;
    tw += ((ea + eb) / sum) * w;
    tp += seg.share;
  }
  return { a: (va / (va + vb)) * 100, b: (vb / (va + vb)) * 100, turnout: (tw / tp) * 100 };
}

const INSTITUTES: [string, number][] = [
  ['Ifop', 1700],
  ['Elabe', 1500],
  ['Ipsos BVA', 2000],
  ['Odoxa', 1000],
  ['OpinionWay', 950],
  ['Harris Interactive', 2100],
  ['YouGov', 950],
  ['Cluster17', 1200],
  ['Toluna', 1300],
];

export function publishPoll(s: GameState): PollEntry {
  const [inst, n] = R.pick(INSTITUTES);
  const { shares } = presShares(s);
  const scores: Record<string, number> = {};
  let tot = 0;
  for (const id in shares) {
    const p = shares[id] / 100;
    const se = Math.sqrt((p * (1 - p)) / n) * 100;
    const v = Math.max(0.5, shares[id] + R.normal(0, se * 1.1) + R.normal(0, 0.4));
    scores[id] = v;
    tot += v;
  }
  for (const id in scores) scores[id] = Math.round(((scores[id] / tot) * 100) * 2) / 2;
  const e: PollEntry = { day: s.day, institute: inst, kind: 'T1', scores, n };
  s.polls.push(e);
  if (s.polls.length > 400) s.polls.shift();
  return e;
}

export function publishPollT2(s: GameState, a: string, b: string): PollEntry {
  const [inst, n] = R.pick(INSTITUTES);
  const r = secondRound(s, a, b);
  const se = Math.sqrt((0.25) / n) * 100;
  const va = clamp(Math.round((r.a + R.normal(0, se)) * 2) / 2, 1, 99);
  const e: PollEntry = { day: s.day, institute: inst, kind: 'T2', scores: { [a]: va, [b]: 100 - va }, n };
  s.polls.push(e);
  return e;
}

export function latestPoll(s: GameState): PollEntry | undefined {
  for (let i = s.polls.length - 1; i >= 0; i--) if (s.polls[i].kind === 'T1') return s.polls[i];
  return undefined;
}

export function pollOf(s: GameState, polId: string): number {
  const lp = latestPoll(s);
  if (lp && lp.scores[polId] !== undefined) return lp.scores[polId];
  return 0.5;
}

export function candidacyOf(s: GameState, polId: string): Candidacy | undefined {
  return s.fr.pres.candidates.find((c) => c.polId === polId && c.status !== 'retire');
}

export function countryOf(s: GameState, pl: Player): Country {
  return s.countries[pl.countryId];
}
