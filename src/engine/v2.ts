// V2 : jauges, calendrier (vœux, chiffres officiels, Conseil des ministres), revue de presse,
// secrets qui fuitent, confiance du parti, abonnés par réseau, résumé de l'autre joueur, compatibilité des sauvegardes.
import type { GameState, Player, Politician, Country, Une } from './types';
import { ensureElysee } from './elysee';
import { clamp } from './rng';
import { dist } from './ideology';
import { R, addNews, candidacyOf, computeShares, dateOf, isHeadOfState, presShares, sendMsg, weekday, styleOf, dayOf, statureOf, rejetOf } from './core';
import { registerTemplates, schedule } from './events';
import { V2_TEMPLATES } from './tentations';
import { brandWords, normAvatar } from './style';
import { BALANCE } from '../data/balance';
import { FR_DATES, SEGMENTS } from '../data/france';
import { majorityParties } from './politics';
import { registerDataEvents, TOPIC_BASE, ensureStaff } from './v3';
import { migrateV4 } from './v4';
import { planDebats } from './debats';

registerTemplates(V2_TEMPLATES);

// ---------- Compatibilité des sauvegardes (règle 3) ----------
export function initFollowers(p: Politician): Record<string, number> {
  const tot = Math.pow(p.notoriete / 100, 2) * 3_000_000 + 800;
  const young = p.age < 40;
  const w: Record<string, number> = { x: 0.3, tiktok: young ? 0.3 : 0.08, instagram: young ? 0.22 : 0.15, youtube: 0.1, facebook: p.age > 55 ? 0.3 : 0.12 };
  const sum = Object.values(w).reduce((a, b) => a + b, 0);
  return Object.fromEntries(Object.entries(w).map(([k, v]) => [k, Math.round((tot * v) / sum)]));
}

export function migrate(s: GameState): GameState {
  s.unes ??= [];
  if (s.packEvents?.length) registerDataEvents(s.packEvents);
  s.fr.topics ??= { ...TOPIC_BASE };
  for (const pl of s.players) ensureStaff(s, pl);
  migrateV4(s);
  // la fatigue a été retirée du jeu (elle ajoutait du stress sans intérêt) : elle reste à zéro
  for (const p of Object.values(s.pols)) p.fatigue = 0;
  s.front ??= BALANCE.front;
  const P = s.fr.pres;
  P.year ??= 2027;
  P.debates ??= FR_DATES.debats.map((d) => dayOf(s, d));
  P.debatT2 ??= dayOf(s, FR_DATES.debatT2);
  // les débats en plus : aussi dans les parties déjà commencées (seuls ceux à venir auront lieu)
  // un débat du jour annulé par erreur en ouvrant son message (ancien bug) : il redevient jouable
  for (const pl of s.players) for (const m of pl.inbox) if (m.kind === 'debate' && m.resolved === 'lu' && m.day >= s.day - 1) delete m.resolved;
  if (!P.debatsPlus) {
    P.debatsPlus = planDebats(P.round1);
    // une partie déjà entre les deux tours : un face-à-face qui vient de passer est reprogrammé dans les jours qui viennent
    if (P.phase === 'entre2') {
      let next = s.day + 1;
      for (const d of P.debatsPlus) {
        if (d.kind !== 'duel' || d.day > s.day) continue;
        while (P.debatsPlus.some((x) => x !== d && x.day === next) || next === P.debatT2) next++;
        if (next < P.round2 - 1) d.day = next++;
      }
    }
  }
  P.passation ??= dayOf(s, FR_DATES.passation);
  for (const c of P.candidates) c.enthusiasm ??= 50;
  for (const pl of s.players) {
    const me = s.pols[pl.polId];
    pl.secrets ??= [];
    pl.alerts ??= { polls: false, infos: false, unes: false };
    const party = pl.partyId ? s.parties[pl.partyId] : null;
    pl.partyConfidence ??= party?.created ? 85 : BALANCE.confianceStart;
    if (me) {
      pl.followers ??= initFollowers(me);
      if (!me.avatar.outfit) me.avatar = normAvatar(me.avatar, me.gender);
    }
  }
  // le mode Élysée : un joueur déjà président bascule tout de suite (cérémonie si son élection est récente)
  ensureElysee(s);
  return s;
}

// ---------- Jauges (section A) ----------
export function essenceOf(s: GameState, c: Country): number {
  const g = s.govs[c.id];
  const bouclier = g?.laws.some((l) => l.id === 'carburant' && l.status === 'adoptee') ? 0.15 : 0;
  return Math.round((1.38 + (s.world.oil - 60) * 0.0085 - bouclier) * 100) / 100;
}
export function pouvoirAchatOf(s: GameState, c: Country): number {
  return Math.round(clamp(-c.inflation * 9 - (essenceOf(s, c) - 1.75) * 45 + c.growth * 6 - (c.unemployment - 7) * 3, -100, 100));
}
export function graceLeft(s: GameState, c: Country): number {
  const g = s.govs[c.id];
  return g?.graceUntil ? Math.max(0, g.graceUntil - s.day) : 0;
}
export function majoritySolidity(s: GameState, c: Country): number {
  const g = s.govs[c.id];
  const ch = c.chambers[0];
  if (!g || !ch) return 0;
  const maj = majorityParties(s, g);
  let seats = 0;
  let coh = 0;
  for (const gr of ch.groups) {
    if (!gr.partyIds.some((p) => maj.has(p))) continue;
    seats += gr.seats;
    coh += gr.seats * (s.parties[gr.partyIds[0]]?.cohesion ?? 60);
  }
  const need = Math.floor(ch.seats / 2) + 1;
  return Math.round(clamp((seats / need) * (seats ? coh / seats : 0) * 0.9 + (graceLeft(s, c) > 0 ? 10 : 0), 0, 100));
}

export const MEASURE_LAW: Record<string, string> = {
  smic: 'smic', retraite60: 'retraites62', retraite65: 'retraites65', baisse_impots: 'baisse_ir', taxe_zucman: 'taxe_riches', isf: 'taxe_riches', fonctionnaires: 'rigueur',
  immigration_stop: 'immigration', regularisation: 'regularisation', police: 'police', peines_planchers: 'police', nucleaire: 'nucleaire', planif_eco: 'planif_eco', carburant: 'carburant',
  proportionnelle: 'proportionnelle', ric: 'referendum_ric', fin_vie: 'fin_vie', medecins: 'hopital', ia: 'ia', logement: 'logement', uniforme: 'ecole', service_militaire: 'defense', protection: 'agri',
};
export function promisesKept(s: GameState, pl: Player): { done: number; total: number } {
  const party = pl.partyId ? s.parties[pl.partyId] : null;
  const prog = party?.program ?? [];
  const g = s.govs[pl.countryId];
  const done = prog.filter((m) => MEASURE_LAW[m] && g?.laws.some((l) => l.id === MEASURE_LAW[m] && l.status === 'adoptee')).length;
  return { done, total: prog.length };
}

export interface Indicators {
  rejet: number;
  enthousiasme: number;
  certitude: number;
  dynamique: number;
  stature: number;
  abstention: number;
  militants: number;
  essence: number;
  pouvoirAchat: number;
  grace: number;
  solidite: number;
  promesses: { done: number; total: number };
  confiance: number;
  marque: string[];
}

export function indicators(s: GameState, pl: Player): Indicators {
  const me = s.pols[pl.polId];
  const c = s.countries[pl.countryId];
  const cand = candidacyOf(s, me.id);
  const party = pl.partyId ? s.parties[pl.partyId] : null;
  const enth = cand?.enthusiasm ?? 50;
  const rejet = rejetOf(s, me);
  const turnout = c.id === '250' ? presShares(s).turnout : 70;
  return {
    rejet,
    enthousiasme: Math.round(enth),
    certitude: Math.round(clamp(35 + enth * 0.35 + (me.credibilite - 50) * 0.3 + (cand ? Math.min(20, (s.day - 0) / 10) : 0) - (pl.flags.flipflops ?? 0) * 3, 5, 95)),
    dynamique: Math.round(clamp((cand?.momentum ?? 0) * 250, -50, 50)),
    stature: statureOf(s, me),
    abstention: Math.round(100 - turnout),
    militants: party ? Math.round(party.members * (0.05 + enth / 1200)) : 0,
    essence: essenceOf(s, c),
    pouvoirAchat: pouvoirAchatOf(s, c),
    grace: graceLeft(s, c),
    solidite: majoritySolidity(s, c),
    promesses: promisesKept(s, pl),
    confiance: Math.round(pl.partyConfidence ?? BALANCE.confianceStart),
    marque: brandWords(me, { clashes: pl.flags.clashes ?? 0, flipflops: pl.flags.flipflops ?? 0, rejet }),
  };
}

// ---------- Revue de presse (G-33) ----------
const PAPERS: { name: string; prefer: string[]; spin: (t: string) => string }[] = [
  { name: 'Le Monde', prefer: ['international', 'monde', 'election', 'institutions', 'scandale'], spin: (t) => t },
  { name: 'Le Figaro', prefer: ['securite', 'campagne', 'gouvernement', 'lois', 'election'], spin: (t) => t },
  { name: 'Libération', prefer: ['scandale', 'polemique', 'justice', 'campagne'], spin: (t) => t },
  { name: 'Le Parisien', prefer: ['polemique', 'campagne', 'media', 'politique'], spin: (t) => t },
  { name: 'Les Échos', prefer: ['eco', 'lois', 'gouvernement', 'tech'], spin: (t) => t },
];
function buildUnes(s: GameState) {
  const recent = s.news.filter((n) => n.day >= s.day - 1 && n.countryId === '250');
  if (!recent.length) return;
  const used = new Set<string>();
  const players = s.players.map((p) => s.pols[p.polId]);
  const items: Une[] = [];
  for (const paper of PAPERS) {
    const scored = recent
      .filter((n) => !used.has(n.id))
      .map((n) => ({ n, sc: (paper.prefer.indexOf(n.cat) >= 0 ? 6 - paper.prefer.indexOf(n.cat) : 0) + (n.tone === 'neg' ? 2 : 0) + (players.some((p) => n.title.includes(p.name)) ? 3 : 0) + R.next() }))
      .sort((a, b) => b.sc - a.sc);
    const pick = scored[0]?.n;
    if (!pick) continue;
    used.add(pick.id);
    const about = players.find((p) => pick.title.includes(p.name))?.id;
    items.push({ media: paper.name, title: paper.spin(pick.title), about });
  }
  s.unes!.unshift({ day: s.day, items });
  if (s.unes!.length > 40) s.unes!.length = 40;
  for (const pl of s.players) {
    if (!pl.alerts?.unes) continue;
    sendMsg(s, pl, { kind: 'report', from: 'Revue de presse', role: 'Ton attaché·e de presse', subject: `Les unes du jour`, body: items.map((u) => `• ${u.media} : ${u.title}`).join('\n') });
  }
}

// ---------- Chiffres officiels (M-25) ----------
function officialStats(s: GameState) {
  const d = dateOf(s, s.day);
  const day = d.getUTCDate();
  const m = d.getUTCMonth();
  const pub: { key: string; label: string; val: (c: Country) => number; unit: string; goodDown: boolean }[] = [];
  if (day === 28) pub.push({ key: 'inflation', label: 'L\'inflation', val: (c) => c.inflation, unit: '% sur un an', goodDown: true });
  if (day === 15 && [1, 4, 7, 10].includes(m)) pub.push({ key: 'unemployment', label: 'Le taux de chômage', val: (c) => c.unemployment, unit: '%', goodDown: true });
  if (day === 30 && [0, 3, 6, 9].includes(m)) pub.push({ key: 'growth', label: 'La croissance', val: (c) => c.growth, unit: '% sur un an', goodDown: false });
  if (!pub.length) return;
  const countries = new Set(['250', ...s.players.map((p) => p.countryId)]);
  for (const cid of countries) {
    const c = s.countries[cid];
    for (const p of pub) {
      const v = Math.round(p.val(c) * 10) / 10;
      const prevKey = `stat_${cid}_${p.key}`;
      const prev = (s.cooldowns[prevKey] ?? v * 10) / 10;
      s.cooldowns[prevKey] = Math.round(v * 10);
      const better = p.goodDown ? v < prev : v > prev;
      const same = Math.abs(v - prev) < 0.05;
      const title = `${c.name} — ${p.label} ${same ? 'stable à' : better ? (p.goodDown ? 'recule à' : 'progresse à') : p.goodDown ? 'grimpe à' : 'ralentit à'} ${v.toString().replace('.', ',')} ${p.unit} (Insee)`;
      addNews(s, cid, title, 'eco', cid === '250' ? 'Insee' : 'Reuters', same ? 'neu' : better ? 'pos' : 'neg');
      for (const pl of s.players) {
        if (pl.countryId !== cid || !isHeadOfState(s, pl)) continue;
        if (!same) c.approval = clamp(c.approval + (better ? 0.8 : -0.8), 1, 97);
        sendMsg(s, pl, { kind: 'report', from: 'Institut de la statistique', role: 'Chiffres officiels', subject: title, body: `${title}.\nPrécédente publication : ${prev.toString().replace('.', ',')} ${p.unit}.` });
      }
    }
  }
}

// ---------- Secrets qui fuitent (Y-02, Y-03, Y-05, Y-57) ----------
function processSecrets(s: GameState, pl: Player) {
  const c = s.countries[pl.countryId];
  for (const sec of pl.secrets ?? []) {
    if (sec.stage !== 'cache') continue;
    for (const a of sec.accomplices) a.loyalty = clamp(a.loyalty - 0.03, 0, 100);
    const avgLoy = sec.accomplices.length ? sec.accomplices.reduce((x, a) => x + a.loyalty, 0) / sec.accomplices.length : 80;
    const monthly = (BALANCE.secretLeakBase[sec.level] ?? 0.02) * (1 + 0.35 * sec.accomplices.length) * (1.6 - avgLoy / 100) * clamp(c.democracy / 80, 0.25, 1.2);
    if (R.chance(monthly / 30)) {
      sec.stage = 'article';
      schedule(s, pl, 'secret_article', 0, { sec: sec.id });
      continue;
    }
    if (sec.accomplices.some((a) => a.loyalty < 45) && R.chance(0.004)) schedule(s, pl, 'secret_chantage', 0, { sec: sec.id });
  }
}

// ---------- Confiance du parti (A-51) ----------
function partyConfidence(s: GameState, pl: Player) {
  const party = pl.partyId ? s.parties[pl.partyId] : null;
  if (!party) return;
  const me = s.pols[pl.polId];
  const cand = candidacyOf(s, me.id);
  let d = (party.cohesion - 60) / 25 + me.sympathie / 50 + (cand ? cand.momentum * 30 : 0) - (pl.secrets ?? []).filter((k) => k.stage === 'article' || k.stage === 'enquete').length * 2;
  if (isHeadOfState(s, pl)) d += (s.countries[pl.countryId].approval - 35) / 15;
  pl.partyConfidence = clamp((pl.partyConfidence ?? BALANCE.confianceStart) + d + R.normal(0, 1), 0, 100);
  if (pl.partyConfidence < BALANCE.confiancePutsch && (pl.flags.putschCd ?? -999) < s.day) {
    pl.flags.putschCd = s.day + 70;
    schedule(s, pl, 'putsch_parti', 0, {});
  }
}

// ---------- Résumé de l'autre joueur (S-20) ----------
function otherSummary(s: GameState, pl: Player) {
  const other = s.players.find((p) => p.id !== pl.id);
  if (!other) return;
  const op = s.pols[other.polId];
  const lines = s.news.filter((n) => n.day > s.day - 7 && n.title.includes(op.name)).slice(0, 7).map((n) => `• ${n.title}`);
  sendMsg(s, pl, { kind: 'info', from: 'Ta cellule de veille', role: 'Veille sur l\'autre joueur', subject: `Ce que ${other.pseudo} a fait cette semaine`, body: lines.length ? `Actions visibles de ${op.name} :\n${lines.join('\n')}` : `${op.name} a été discret·e cette semaine. Rien de visible.` });
}

/** Appelé chaque jour, avant le tirage des événements. */
export function dailyV2(s: GameState) {
  migrate(s);
  const d = dateOf(s, s.day);
  const P = s.fr.pres;
  for (const c of P.candidates) {
    if (c.status === 'retire') continue;
    c.enthusiasm = clamp((c.enthusiasm ?? 50) * 0.97 + (50 + c.momentum * 120) * 0.03, 0, 100);
    if (s.day >= P.listDay && s.day < P.round1 && !s.players.some((p) => p.polId === c.polId)) c.arcom = (c.arcom ?? 0) + R.range(4, 12);
  }
  if (d.getUTCMonth() === 0 && d.getUTCDate() === 1) s.front = Math.max(0.1, (s.front ?? BALANCE.front) - BALANCE.frontDecayPerYear);
  for (const pl of s.players) {
    if (pl.gameOver) continue;
    if (d.getUTCMonth() === 11 && d.getUTCDate() === 31 && pl.elysee?.stage !== 'ok') schedule(s, pl, 'voeux', 0, {}); // à l'Élysée, les vœux sont un grand rendez-vous du calendrier
    if (weekday(s) === 3 && isHeadOfState(s, pl) && !pl.elysee?.stage?.match(/ok|investiture|feuille/) && !pl.matignon && (s.govs[pl.countryId]?.ministers.length ?? 0) >= 2) schedule(s, pl, 'conseil_ministres', 0, {}); // en mode Élysée, c'est le vrai Conseil du mercredi
    processSecrets(s, pl);
    if (weekday(s) === 1) {
      partyConfidence(s, pl);
      if (s.players.length > 1) otherSummary(s, pl);
      const me = s.pols[pl.polId];
      if (pl.followers) for (const k in pl.followers) pl.followers[k] = Math.round(pl.followers[k] * (1 + me.notoriete / 6000));
    }
    if (pl.hackUntil && pl.hackUntil === s.day) sendMsg(s, pl, { kind: 'info', from: 'Anonyme', role: 'Hacker', subject: 'Fin de l\'accès', body: 'L\'accès à la boîte de réception de l\'autre joueur est coupé.' });
  }
  officialStats(s);
  buildUnes(s);
  // popularité propre du Premier ministre (A-56)
  if (s.day % 30 === 15) {
    for (const g of Object.values(s.govs)) {
      const pm = g.pmId ? s.pols[g.pmId] : undefined;
      if (!pm) continue;
      const c = s.countries[g.countryId];
      pm.sympathie = clamp(pm.sympathie + ((c.approval - 50) * 1.1 + (pm.stats.competence - 55) * 0.4 - pm.sympathie) * 0.2 + R.normal(0, 3), -100, 100);
    }
  }
}

export { styleOf, computeShares, SEGMENTS, dist };
