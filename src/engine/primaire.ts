// La primaire de la droite et du centre (à la française, comme en 2016) : tu l'organises, tu invites les
// personnalités, tu parlementes (arguments, promesses en sous-main, pression), elles décident vraiment (pas de oui
// automatique), puis campagne, débats télévisés, deux tours de vote, ralliements… et parfois des fuites dans la presse.
import type { GameState, Player, Politician, Ideo } from './types';
import { R, addNews, nudge, candidacyOf, pollOf, sendMsg, fmtDay, isHeadOfState, weekday } from './core';
import { clamp } from './rng';
import { dist } from './ideology';
import { lean } from './media';
import { relOf, addRel, grudge } from './rel';
import DATA from '../data/json/primaire.json';

export type PrimFormat = 'ouverte' | 'fermee';
export interface PrimPerson {
  st: 'contact' | 'reflexion' | 'oui' | 'non' | 'soutien' | 'condition';
  interest: number;
  last?: number;
  talks: number;
  deals: string[];
  quote?: string;
  cond?: PrimFormat;
}
export interface Primaire {
  by: string; // le joueur qui organise
  host: string; // son personnage
  format: PrimFormat;
  launched: number;
  round1: number;
  round2: number;
  status: 'invitations' | 'campagne' | 'tour2' | 'finie' | 'annulee';
  people: Record<string, PrimPerson>;
  debates: number[]; // numéros des débats déjà joués
  bonus: Record<string, number>;
  r1?: Record<string, number>;
  r2?: Record<string, number>;
  t1?: number;
  t2?: number;
  winner?: string;
  leaks: { polId: string; deal: string; day: number }[];
  rallied?: Record<string, boolean>;
  log: { day: number; text: string }[];
}
type Arg = { id: string; cat: 'argument' | 'secret' | 'pression'; label: string; base: number; si: Record<string, number>; fuite?: number; rel?: number; cout?: number };
export const PRIM_ARGS = DATA.arguments as unknown as Arg[];
export const PRIM_DEBATS = DATA.debats as unknown as { id: string; q: string; r: { id: string; l: string; ouverte: number; fermee: number }[] }[];
const REP = DATA.reponses as Record<string, any>;

const pick = (a: string[]) => a[Math.floor(R.next() * a.length)];
const prim = (s: GameState) => (s.fr as any).primaire as Primaire | undefined;
export const primaireOf = prim;
/** Les jours des deux débats télévisés de la primaire. */
export const debateDays = (pr: Primaire) => [pr.round1 - 10, pr.round1 - 4];

/** Un parti de droite ou du centre (ton parti créé compte s'il est au centre ou à droite, sans être extrême). */
function rightCenter(s: GameState, partyId?: string | null) {
  if (!partyId) return false;
  if (DATA.partis.includes(partyId)) return true;
  const p = s.parties[partyId];
  if (!p || p.countryId !== '250' || !p.created) return false;
  // un parti créé par le joueur : du centre à la droite dure, tant qu'il n'est pas souverainiste
  // (les partis à l'extrême droite existants, RN, Reconquête, UDR…, ne sont pas dans la liste)
  const l = lean(p.ideo);
  return l > -0.1 && p.ideo.souv < 60;
}

export function primairePossible(s: GameState, pl: Player): { ok: boolean; why?: string } {
  const P = s.fr.pres;
  const me = s.pols[pl.polId];
  const pr = prim(s);
  if (pl.countryId !== '250') return { ok: false, why: 'La primaire de la droite et du centre, c\'est en France.' };
  if ((pl.role ?? 'politique') !== 'politique') return { ok: false, why: 'Il faut être une personnalité politique pour l\'organiser.' };
  if (isHeadOfState(s, pl)) return { ok: false, why: 'Tu es déjà à l\'Élysée.' };
  if (!rightCenter(s, me.partyId)) return { ok: false, why: 'Elle réunit la droite et le centre : ton parti n\'en fait pas partie.' };
  if (pr && pr.status !== 'annulee') return { ok: false, why: pr.status === 'finie' ? 'La primaire a déjà eu lieu.' : 'Une primaire est déjà en cours.' };
  if (P.phase !== 'precampagne' || s.day > P.parrClose - 45) return { ok: false, why: 'Trop tard : il faut le temps d\'organiser le vote avant la fin des parrainages.' };
  return { ok: true };
}

/** Les personnalités qu'on peut inviter. */
export function primairePool(s: GameState, pl: Player): Politician[] {
  const others = new Set(s.players.map((p) => p.polId));
  return Object.values(s.pols)
    .filter((p) => p.alive && p.countryId === '250' && !others.has(p.id) && !DATA.exclus.includes(p.id) && rightCenter(s, p.partyId) && p.notoriete >= 40)
    .sort((a, b) => b.notoriete - a.notoriete)
    .slice(0, 10);
}

function standing(s: GameState, p: Politician) {
  // le poids électoral : sondage si candidat, sinon notoriété et image
  return candidacyOf(s, p.id) ? pollOf(s, p.id) : p.notoriete / 12 + p.sympathie / 20;
}
/** Le profil d'une personnalité face à toi : ce qui la fera bouger (ou pas). */
function profile(s: GameState, pl: Player, p: Politician) {
  const me = s.pols[pl.polId];
  const party = me.partyId ? s.parties[me.partyId] : undefined;
  const r = relOf(s, pl, p.id);
  const f: Record<string, boolean> = {
    centre: Math.abs(lean(p.ideo)) < 0.3,
    fort: standing(s, p) > standing(s, me) + 1,
    faible: standing(s, p) < 6,
    ambitieux: p.stats.ambition > 65,
    ami: r > 25,
    ennemi: r < -15,
    loin: dist(me.ideo, p.ideo) > 0.28,
    appareil: p.stats.reseau > 65,
    memeparti_chef: !!party && party.leaderId === me.id && p.partyId === me.partyId,
  };
  return f;
}
function baseInterest(s: GameState, pl: Player, p: Politician, format: PrimFormat) {
  const me = s.pols[pl.polId];
  const f = profile(s, pl, p);
  let v = 26 + (0.35 - dist(me.ideo, p.ideo)) * 45 + relOf(s, pl, p.id) / 5 - (standing(s, p) - standing(s, me)) * 2.4;
  if (p.partyId === me.partyId) v += 8;
  else v -= 10; // aller dans la primaire organisée par un autre parti, c'est se mettre sous sa tutelle
  const party = p.partyId ? s.parties[p.partyId] : undefined;
  if (party?.leaderId === p.id && p.partyId !== me.partyId) v -= 12; // un chef de parti veut porter ses propres couleurs
  if (candidacyOf(s, p.id)?.status === 'declare') v -= 10;
  if (f.ambitieux && f.faible) v += 8; // un ambitieux à la traîne y voit sa chance
  if (format === 'ouverte' && f.fort) v += 6; // les favoris préfèrent un vote ouvert
  if (format === 'fermee' && f.appareil) v += 6; // les hommes et femmes d'appareil préfèrent les adhérents
  // personne ne dit oui au premier coup de fil
  return clamp(Math.round(v), 5, 62);
}
/** La personnalité préfère-t-elle l'autre format ? (elle en fera une condition) */
function wantsFormat(s: GameState, pl: Player, p: Politician): PrimFormat | undefined {
  const f = profile(s, pl, p);
  if (f.fort && !f.appareil) return 'ouverte';
  if (f.appareil && !f.fort && p.ideo.auth > 50) return 'fermee';
  return undefined;
}

const say = (pr: Primaire, s: GameState, text: string) => pr.log.unshift({ day: s.day, text });

export function lancerPrimaire(s: GameState, pl: Player, format: PrimFormat) {
  const ok = primairePossible(s, pl);
  if (!ok.ok) return { ok: false, text: ok.why! };
  const me = s.pols[pl.polId];
  // le premier tour un dimanche, environ cinq semaines plus tard ; le second une semaine après
  let r1 = s.day + 35;
  while (weekday(s, r1) !== 0) r1++;
  const pr: Primaire = { by: pl.id, host: me.id, format, launched: s.day, round1: r1, round2: r1 + 7, status: 'invitations', people: {}, debates: [], bonus: {}, leaks: [], log: [] };
  for (const p of primairePool(s, pl)) pr.people[p.id] = { st: 'contact', interest: baseInterest(s, pl, p, format), talks: 0, deals: [] };
  (s.fr as any).primaire = pr;
  const fmtTxt = format === 'ouverte' ? 'ouverte à tous les électeurs (2 € par vote et la signature d\'une charte des valeurs)' : 'réservée aux adhérents des partis de la droite et du centre';
  say(pr, s, `Tu lances une primaire ${format === 'ouverte' ? 'ouverte' : 'des adhérents'}.`);
  addNews(s, '250', `${me.name} propose une primaire de la droite et du centre`, 'politique');
  sendMsg(s, pl, { kind: 'info', from: 'secretaire', role: 'Comité d\'organisation', subject: 'La primaire de la droite et du centre est lancée', body: `Primaire ${fmtTxt}.\n\nPremier tour : ${fmtDay(s, pr.round1, true)}. Second tour : ${fmtDay(s, pr.round2, true)}. Deux débats télévisés avant le premier tour.\n\nRègles : chaque candidat s'engage à soutenir le vainqueur. Il faut des parrainages d'élus et d'adhérents.\n\nÀ toi de convaincre les personnalités : va dans « Primaire » et parlemente avec chacune. Elles ne diront pas oui toutes seules.` });
  return { ok: true, text: `Primaire lancée : premier tour le ${fmtDay(s, pr.round1, true)}. Maintenant, convaincs les personnalités de te rejoindre.` };
}

/** Parlementer avec une personnalité : un argument, une promesse en sous-main, ou un peu de pression. */
export function parlerPrimaire(s: GameState, pl: Player, polId: string, argId: string) {
  const pr = prim(s);
  const p = s.pols[polId];
  const arg = PRIM_ARGS.find((a) => a.id === argId);
  if (!pr || pr.by !== pl.id || !p || !arg) return { ok: false, text: 'Impossible.' };
  if (pr.status !== 'invitations') return { ok: false, text: 'Les candidatures sont closes.' };
  const pe = pr.people[polId];
  if (!pe || ['oui', 'non', 'soutien'].includes(pe.st)) return { ok: false, text: `${p.name} a déjà donné sa réponse.` };
  if (pe.last === s.day) return { ok: false, text: REP.deja };
  const me = s.pols[pl.polId];
  const party = me.partyId ? s.parties[me.partyId] : undefined;
  if (arg.cout && (!party || party.treasury < arg.cout)) return { ok: false, text: 'Pas assez d\'argent dans la caisse du parti.' };
  const f = profile(s, pl, p);
  let d = (arg.base + Object.entries(arg.si).reduce((a, [k, v]) => a + (f[k] ? v : 0), 0)) * 0.8 + R.normal(0, 3);
  // on ne répète pas le même argument : il porte de moins en moins
  if (pe.deals.includes(arg.id) || (pe as any)['used_' + arg.id]) d *= 0.35;
  (pe as any)['used_' + arg.id] = 1;
  // plus on insiste, plus c'est dur
  d -= pe.talks * 2;
  pe.interest = clamp(Math.round(pe.interest + d), 0, 100);
  pe.last = s.day;
  pe.talks++;
  if (arg.rel) addRel(s, pl, polId, arg.rel, 'la primaire');
  if (arg.cat === 'secret') {
    pe.deals.push(arg.id);
    if (arg.cout && party) party.treasury = Math.round((party.treasury - arg.cout) * 1000) / 1000;
    if (arg.id === 'mesure') me.ideo = { ...me.ideo, eco: me.ideo.eco + (p.ideo.eco - me.ideo.eco) * 0.06, auth: me.ideo.auth + (p.ideo.auth - me.ideo.auth) * 0.06 } as Ideo;
    // une promesse secrète peut finir dans la presse, des semaines plus tard
    if (R.chance(arg.fuite ?? 0)) pr.leaks.push({ polId, deal: arg.id, day: s.day + 20 + Math.floor(R.next() * 40) });
  }
  // la réponse
  let bucket: string;
  if (pe.interest >= 72) {
    const want = wantsFormat(s, pl, p);
    if (want && want !== pr.format) {
      pe.st = 'condition';
      pe.cond = want;
      pe.quote = REP['condition_' + want];
      say(pr, s, `${p.name} pose une condition : une primaire ${want === 'ouverte' ? 'ouverte' : 'des adhérents'}.`);
      return { ok: true, text: `${p.name} : ${pe.quote}` };
    }
    if (p.stats.ambition < 45 && !candidacyOf(s, p.id)) {
      pe.st = 'soutien';
      bucket = 'soutien';
      addNews(s, '250', `Primaire : ${p.name} soutiendra ${me.name}`, 'politique');
    } else {
      pe.st = 'oui';
      bucket = 'oui';
      addNews(s, '250', `${p.name} sera candidat·e à la primaire de la droite et du centre`, 'politique');
    }
  } else if (pe.interest <= 4 || (pe.interest <= 10 && pe.talks >= 3)) {
    // un non définitif seulement après plusieurs échanges (ou si c'est l'hostilité totale) : on peut parlementer
    pe.st = 'non';
    bucket = 'non';
    addNews(s, '250', `${p.name} refuse la primaire de la droite et du centre`, 'politique', undefined, 'neg');
  } else {
    pe.st = 'reflexion';
    bucket = pe.interest >= 50 ? 'chaud' : pe.interest >= 30 ? 'tiede' : 'froid';
  }
  pe.quote = pick(REP[bucket]);
  say(pr, s, `${p.name} : ${pe.quote}`);
  return { ok: true, text: `${p.name} : ${pe.quote}` };
}

/** Accepter (ou refuser) la condition posée : changer de format fâche ceux qui préféraient l'autre. */
export function conditionPrimaire(s: GameState, pl: Player, polId: string, accept: boolean) {
  const pr = prim(s);
  const pe = pr?.people[polId];
  const p = s.pols[polId];
  if (!pr || pr.by !== pl.id || !pe || pe.st !== 'condition' || !pe.cond) return { ok: false, text: 'Impossible.' };
  if (accept) {
    pr.format = pe.cond;
    pe.st = 'oui';
    pe.quote = pick(REP.oui);
    for (const [id, o] of Object.entries(pr.people)) {
      if (id === polId || ['oui', 'non', 'soutien'].includes(o.st)) continue;
      const w = wantsFormat(s, pl, s.pols[id]);
      if (w && w !== pr.format) o.interest = clamp(o.interest - 10, 0, 100);
    }
    addNews(s, '250', `Primaire : la règle change (${pr.format === 'ouverte' ? 'vote ouvert à tous' : 'vote des adhérents'}), ${p.name} entre dans la course`, 'politique');
    say(pr, s, `Tu acceptes la condition de ${p.name} : primaire ${pr.format === 'ouverte' ? 'ouverte' : 'des adhérents'}.`);
    return { ok: true, text: `${p.name} : ${pe.quote}` };
  }
  pe.interest = clamp(pe.interest - 18, 0, 100);
  pe.st = pe.interest <= 12 ? 'non' : 'reflexion';
  pe.cond = undefined;
  pe.quote = pick(REP[pe.st === 'non' ? 'non' : 'froid']);
  say(pr, s, `Tu refuses la condition de ${p.name}.`);
  return { ok: true, text: `${p.name} : ${pe.quote}` };
}

/** Le débat télévisé de la primaire : tes réponses (et ton aisance au mini-jeu) contre celles des autres. */
export function debatPrimaire(s: GameState, pl: Player, n: number, answers: string[], perf: number[]) {
  const pr = prim(s);
  if (!pr || pr.by !== pl.id || pr.status !== 'campagne') return { ok: false, text: 'Pas de débat en ce moment.' };
  if (pr.debates.includes(n) || s.day < debateDays(pr)[n]) return { ok: false, text: 'Ce débat n\'est pas encore prévu.' };
  const qs = debateQuestions(pr, n);
  let pts = 0;
  qs.forEach((q, i) => {
    const r = q.r.find((x) => x.id === answers[i]);
    if (r) pts += r[pr.format] * (0.45 + (perf[i] ?? 0.5) * 0.9);
  });
  const mine = Math.round(pts / qs.length);
  pr.bonus[pr.host] = (pr.bonus[pr.host] ?? 0) + mine;
  const cands = candidats(pr);
  for (const id of cands) if (id !== pr.host) pr.bonus[id] = (pr.bonus[id] ?? 0) + Math.round(s.pols[id].stats.eloquence / 12 + R.normal(0, 2.5));
  pr.debates.push(n);
  // le sondage « qui a été le plus convaincant ? »
  const w = cands.map((id) => Math.max(1, (id === pr.host ? mine : s.pols[id].stats.eloquence / 12) + 6));
  const tot = w.reduce((a, b) => a + b, 0);
  const myPct = Math.round((w[cands.indexOf(pr.host)] / tot) * 100);
  addNews(s, '250', `Débat de la primaire : ${myPct} % des téléspectateurs ont trouvé ${s.pols[pr.host].name} le plus convaincant`, 'politique', undefined, myPct > 100 / cands.length ? 'pos' : 'neg');
  say(pr, s, `Débat n°${n + 1} : ${myPct} % te trouvent le plus convaincant.`);
  return { ok: true, text: `Selon un sondage à chaud, ${myPct} % des téléspectateurs t'ont trouvé·e le plus convaincant·e.`, data: { myPct } };
}
export function debateQuestions(pr: Primaire, n: number) {
  const start = (pr.launched + n * 3) % PRIM_DEBATS.length;
  return [0, 1, 2].map((i) => PRIM_DEBATS[(start + i * 2) % PRIM_DEBATS.length]);
}

export const candidats = (pr: Primaire) => [pr.host, ...Object.entries(pr.people).filter(([, p]) => p.st === 'oui').map(([id]) => id)];

/** Le vote : notoriété, image, proximité avec l'électorat de la primaire, format, débats, soutiens. */
function vote(s: GameState, pr: Primaire, ids: string[]) {
  const median: Ideo = pr.format === 'ouverte' ? ({ eco: 30, auth: 25, souv: -10, soc: 10, env: 0 } as Ideo) : ({ eco: 50, auth: 50, souv: 10, soc: 30, env: -10 } as Ideo);
  const soutiens = Object.values(pr.people).filter((p) => p.st === 'soutien').length;
  const w = ids.map((id) => {
    const p = s.pols[id];
    let v = 8 + p.notoriete * 0.25 + p.sympathie * 0.3 + p.credibilite * 0.15 + (0.45 - dist(p.ideo, median)) * 40;
    v += pr.format === 'ouverte' ? p.notoriete * 0.12 : p.stats.reseau * 0.25;
    if (candidacyOf(s, id)) v += pollOf(s, id) * 0.8;
    v += pr.bonus[id] ?? 0;
    if (id === pr.host) v += soutiens * 4;
    return Math.pow(Math.max(1, v + R.normal(0, 2.5)), 1.7);
  });
  const tot = w.reduce((a, b) => a + b, 0);
  const out: Record<string, number> = {};
  ids.forEach((id, i) => (out[id] = Math.round((w[i] / tot) * 1000) / 10));
  return out;
}

function finir(s: GameState, pr: Primaire, winner: string) {
  pr.winner = winner;
  pr.status = 'finie';
  pr.rallied = {};
  const W = s.pols[winner];
  const P = s.fr.pres;
  const org = s.players.find((x) => x.id === pr.by)!;
  // le vainqueur devient LE candidat de la droite et du centre
  let c = candidacyOf(s, winner);
  if (!c) {
    c = { polId: winner, partyId: W.partyId!, status: 'declare', bias: 0, momentum: 0, parrainages: 0, promesses: 450, validated: false };
    P.candidates.push(c);
  }
  c.status = 'declare';
  c.momentum += 0.05;
  nudge(W, { noto: 6, cred: 3, symp: 2 });
  addNews(s, '250', `${W.name} remporte la primaire de la droite et du centre`, 'election', undefined, 'pos');
  // les perdants : ils s'étaient engagés à soutenir le vainqueur… la plupart tiennent parole
  for (const id of candidats(pr)) {
    if (id === winner) continue;
    const p = s.pols[id];
    const pc = candidacyOf(s, id);
    if (id === pr.host) {
      if (pc) pc.status = 'retire';
      pr.rallied[id] = true;
      continue;
    }
    const pe = pr.people[id];
    const loyal = R.chance(clamp(0.55 + (pe?.interest ?? 50) / 250 + (winner === pr.host ? relOf(s, org, id) / 300 : 0.1), 0.3, 0.95));
    pr.rallied[id] = loyal;
    if (loyal) {
      if (pc) pc.status = 'retire';
      addNews(s, '250', `${p.name} se rallie à ${W.name}`, 'politique');
      if (winner === pr.host) addRel(s, org, id, 8, 's\'est rallié après la primaire');
    } else {
      if (!pc) P.candidates.push({ polId: id, partyId: p.partyId!, status: 'declare', bias: -0.6, momentum: 0, parrainages: 0, promesses: 250, validated: false });
      else pc.status = 'declare';
      addNews(s, '250', `${p.name} conteste le résultat et maintient sa candidature`, 'politique', undefined, 'neg');
      if (winner === pr.host) grudge(s, org, id, 30, 'sa défaite à la primaire');
    }
  }
  if (winner === pr.host) {
    say(pr, s, 'Tu gagnes la primaire !');
    sendMsg(s, org, { kind: 'election', from: 'secretaire', role: 'Comité d\'organisation', subject: 'Tu remportes la primaire de la droite et du centre !', body: `Tu es désormais le candidat ou la candidate de la droite et du centre.\n\n${Object.entries(pr.rallied).filter(([id]) => id !== winner).map(([id, ok]) => `${s.pols[id].name} : ${ok ? 'se rallie' : 'refuse de se rallier et reste candidat·e'}`).join('\n') || 'Personne d\'autre ne s\'était présenté.'}` });
  } else {
    say(pr, s, `${W.name} gagne la primaire.`);
    sendMsg(s, org, { kind: 'election', from: 'secretaire', role: 'Comité d\'organisation', subject: `${W.name} remporte la primaire`, body: `Tu t'étais engagé·e à soutenir le vainqueur : ta candidature est retirée. Si tu te présentes quand même, ce sera vu comme une trahison.` });
    org.flags.perdantPrimaire = 1;
  }
}

/** Chaque jour : les personnalités réfléchissent (et décident parfois seules), puis les étapes du calendrier. */
export function primaireDaily(s: GameState) {
  const pr = prim(s);
  if (!pr) return;
  const org = s.players.find((x) => x.id === pr.by);
  if (!org) return;
  // les fuites des promesses secrètes
  for (const l of pr.leaks.filter((x) => x.day === s.day)) {
    const me = s.pols[org.polId];
    const what: Record<string, string> = { ministere: 'un grand ministère', investitures: 'des investitures aux législatives', frais: 'le paiement de ses frais de campagne', mesure: 'de reprendre ses idées' };
    nudge(me, { cred: -4, symp: -3 });
    addNews(s, '250', `Primaire : ${me.name} aurait promis ${what[l.deal] ?? 'des faveurs'} à ${s.pols[l.polId]?.name ?? 'un rival'}`, 'politique', 'Le Canard enchaîné', 'neg');
    sendMsg(s, org, { kind: 'info', from: 'dircom', role: 'Communication', subject: 'Fuite dans la presse', body: `Le Canard enchaîné révèle ta promesse à ${s.pols[l.polId]?.name} (${what[l.deal]}). Ça fait mauvais genre : crédibilité en baisse.` });
  }
  if (pr.status === 'invitations') {
    for (const [id, pe] of Object.entries(pr.people)) {
      if (!['contact', 'reflexion'].includes(pe.st)) continue;
      const p = s.pols[id];
      if (!p?.alive) continue;
      // sans nouvelles de toi, l'enthousiasme retombe doucement
      if (pe.last !== undefined && s.day - pe.last > 4) pe.interest = clamp(pe.interest - 1, 0, 100);
      // parfois, elles décident seules
      if (R.chance(0.025)) {
        if (pe.interest >= 66) {
          pe.st = 'oui';
          pe.quote = pick(REP.oui);
          addNews(s, '250', `${p.name} annonce sa participation à la primaire de la droite et du centre`, 'politique');
          sendMsg(s, org, { kind: 'info', from: p.name, role: 'Primaire', subject: `${p.name} rejoint la primaire`, body: pe.quote });
        } else if (pe.interest <= 22) {
          pe.st = 'non';
          pe.quote = pick(REP.non);
          addNews(s, '250', `${p.name} ne participera pas à la primaire`, 'politique', undefined, 'neg');
          sendMsg(s, org, { kind: 'info', from: p.name, role: 'Primaire', subject: `${p.name} refuse la primaire`, body: pe.quote });
        }
      }
    }
    // clôture des candidatures deux semaines avant le vote
    if (s.day >= pr.round1 - 14) {
      for (const pe of Object.values(pr.people)) if (['contact', 'reflexion', 'condition'].includes(pe.st)) pe.st = 'non';
      const cands = candidats(pr);
      if (cands.length < 2) {
        pr.status = 'annulee';
        const me = s.pols[pr.host];
        nudge(me, { noto: 2 });
        addNews(s, '250', `Faute de concurrents, pas de primaire : ${me.name} s'impose comme candidat·e de son camp`, 'politique');
        sendMsg(s, org, { kind: 'info', from: 'secretaire', role: 'Comité d\'organisation', subject: 'La primaire n\'aura pas lieu', body: 'Personne n\'a accepté d\'y aller contre toi. Pas de primaire : tu es seul·e dans ton camp… mais sans la dynamique d\'une victoire.' });
        return;
      }
      pr.status = 'campagne';
      addNews(s, '250', `Primaire de la droite et du centre : ${cands.length} candidats (${cands.map((id) => s.pols[id].name).join(', ')})`, 'politique');
      sendMsg(s, org, { kind: 'info', from: 'secretaire', role: 'Comité d\'organisation', subject: 'Les candidatures sont closes', body: `Candidats validés : ${cands.map((id) => s.pols[id].name).join(', ')}.\n\nDeux débats télévisés : ${debateDays(pr).map((d) => fmtDay(s, d, true)).join(' et ')}. Premier tour : ${fmtDay(s, pr.round1, true)}.` });
    }
    return;
  }
  if (pr.status === 'campagne' && s.day === pr.round1) {
    const ids = candidats(pr);
    pr.r1 = vote(s, pr, ids);
    pr.t1 = Math.round((pr.format === 'ouverte' ? 2.2 + ids.length * 0.35 + pr.debates.length * 0.3 : 0.09 + ids.length * 0.02) * 1e6);
    const sorted = ids.slice().sort((a, b) => pr.r1![b] - pr.r1![a]);
    addNews(s, '250', `Primaire, 1er tour : ${sorted.map((id) => `${s.pols[id].name} ${pr.r1![id].toFixed(1).replace('.', ',')} %`).join(', ')}`, 'election');
    if (pr.r1[sorted[0]] > 50 || ids.length === 2) return finir(s, pr, sorted[0]);
    pr.status = 'tour2';
    sendMsg(s, org, { kind: 'election', from: 'secretaire', role: 'Comité d\'organisation', subject: 'Premier tour de la primaire', body: `${sorted.map((id) => `${s.pols[id].name} : ${pr.r1![id].toFixed(1).replace('.', ',')} %`).join('\n')}\n\nSecond tour le ${fmtDay(s, pr.round2, true)} entre ${s.pols[sorted[0]].name} et ${s.pols[sorted[1]].name}.` });
    return;
  }
  if (pr.status === 'tour2' && s.day === pr.round2) {
    const sorted = candidats(pr).sort((a, b) => pr.r1![b] - pr.r1![a]).slice(0, 2);
    pr.r2 = vote(s, pr, sorted);
    pr.t2 = Math.round((pr.t1 ?? 3e6) * (1.03 + R.next() * 0.1));
    const w = sorted.sort((a, b) => pr.r2![b] - pr.r2![a])[0];
    addNews(s, '250', `Primaire, 2nd tour : ${s.pols[w].name} l'emporte avec ${pr.r2[w].toFixed(1).replace('.', ',')} %`, 'election');
    finir(s, pr, w);
  }
}

/** Point d'entrée des actions du joueur (passe par le moteur, donc marche aussi à deux). */
export function primaireAction(s: GameState, pl: Player, a: { op: string; format?: PrimFormat; polId?: string; arg?: string; accept?: boolean; n?: number; answers?: string[]; perf?: number[] }) {
  if (a.op === 'lancer') return lancerPrimaire(s, pl, a.format ?? 'ouverte');
  if (a.op === 'parler') return parlerPrimaire(s, pl, a.polId!, a.arg!);
  if (a.op === 'condition') return conditionPrimaire(s, pl, a.polId!, !!a.accept);
  if (a.op === 'debat') return debatPrimaire(s, pl, a.n ?? 0, a.answers ?? [], a.perf ?? []);
  return { ok: false, text: 'Action inconnue.' };
}
