// La cohabitation dans le mode Élysée : après des législatives perdues, le président nomme un Premier ministre
// du camp adverse (un personnage du jeu, ou l'autre joueur). Matignon gouverne la politique intérieure ;
// le président garde la défense et les affaires étrangères, préside le Conseil des ministres (et peut y
// exprimer des réserves), signe ou refuse les ordonnances et les nominations, et garde l'arme de la dissolution.
import type { GameState, Player, Message } from './types';
import { clamp } from './rng';
import { R, addNews, sendMsg, fmtDay, cohabPM, nudge, logPl } from './core';
import { ctxOf, SPECIAL_HOOKS } from './events';
import { dist } from './ideology';
import { dissolve } from './politics';
import { DOMAINE_RESERVE } from './v3';
import {
  ELYSEE, EL_HOOKS, DIL_BY_ID, PM_PROFILS, applyEl, appointPM, buildConseil, campParties, censureSurvival, ministerOf, pmProfiles, recomputeAmbiance, titreOf,
  type ConseilP, type PmCard,
} from './elysee';

export interface CohabCard { polId: string; partyId: string; seats: number; survie: number; player?: string }

/** La chance de survie d'un gouvernement mené par ce Premier ministre (sa ligne à lui, son camp à lui). */
export function cohabSurvival(s: GameState, pmId: string) {
  const pm = s.pols[pmId];
  const party = pm?.partyId ? s.parties[pm.partyId] : undefined;
  const ch = s.countries['250'].chambers[0];
  let seats = 0;
  let votes = 0;
  for (const g of ch?.groups ?? []) {
    const gp = s.parties[g.partyIds[0]];
    if (party && gp && (gp.id === party.id || dist(gp.ideo, party.ideo) < 0.18)) { seats += g.seats; continue; }
    votes += g.seats * clamp(((gp && pm ? dist(gp.ideo, pm.ideo) : 0.5) - 0.12) / 0.3, 0, 1);
  }
  return { seats, votes: Math.round(votes), survie: clamp(Math.round(50 + (289 - votes) * 0.5), 5, 97) };
}

/** Le chef du premier groupe hors de ton camp : le Premier ministre de cohabitation possible. */
export function cohabCard(s: GameState, pl: Player): CohabCard | null {
  const camp = campParties(s, pl);
  const ch = s.countries['250'].chambers[0];
  const top = ch?.groups.filter((g) => g.partyIds.length && !g.partyIds.some((p) => camp.has(p))).sort((a, b) => b.seats - a.seats)[0];
  if (!top) return null;
  const partyId = top.partyIds[0];
  const party = s.parties[partyId];
  if (!party) return null;
  const other = s.players.find((o) => o.id !== pl.id && o.countryId === '250' && o.partyId === partyId && !o.gameOver);
  let leaderId = other?.polId ?? party.leaderId;
  if (!leaderId || leaderId === pl.polId || !s.pols[leaderId]?.alive || (s.pols[leaderId].playerId && !other)) {
    leaderId = Object.values(s.pols).filter((q) => q.partyId === partyId && q.alive && !q.playerId && q.id !== pl.polId).sort((a, b) => b.notoriete - a.notoriete)[0]?.id;
  }
  if (!leaderId) return null;
  return { polId: leaderId, partyId, ...cohabSurvival(s, leaderId), player: other?.id };
}

/** Après des législatives (ou une censure) : le choix du Premier ministre. */
export function sendPmChoix(s: GameState, pl: Player, why: 'legislatives' | 'censure') {
  const g = s.govs['250'];
  const camp = campParties(s, pl);
  const ch = s.countries['250'].chambers[0];
  const mine = ch?.groups.filter((x) => x.partyIds.some((p) => camp.has(p))).reduce((a, x) => a + x.seats, 0) ?? 0;
  const co = cohabCard(s, pl);
  const pm = g?.pmId ? s.pols[g.pmId] : undefined;
  sendMsg(s, pl, {
    kind: 'elysee', urgent: true, from: 'Secrétariat général de l\'Élysée', role: why === 'legislatives' ? 'Après les législatives' : 'Après la censure', subject: 'Qui nommes-tu à Matignon ?',
    body: `${why === 'legislatives' ? 'Les Français ont voté.' : 'Le gouvernement est tombé.'} Ton camp a ${mine} siège${mine > 1 ? 's' : ''} sur 577 (majorité absolue : 289).${co ? `\nLe premier groupe hors de ton camp : ${s.parties[co.partyId]?.name} (${co.seats} sièges avec ses alliés).` : ''}\n\n${pm ? `Ton Premier ministre actuel : ${pm.name}. ` : ''}Tu peux le garder, en nommer un autre de ton camp… ou accepter la cohabitation : un Premier ministre du camp adverse, qui gouvernera le pays au quotidien.`,
    ref: { tpl: '_pmchoix', p: { why } },
  });
}

export function pmChoixCards(s: GameState, pl: Player) {
  const g = s.govs['250'];
  const cur = g?.pmId && s.pols[g.pmId] ? { profil: 'garder', polId: g.pmId, ...censureSurvival(s, pl, g.pmId) } as PmCard : undefined;
  const co = cohabCard(s, pl);
  // le parti adverse majoritaire ne te prête pas un des siens sans gouverner lui-même : c'est la cohabitation ou rien
  const cards = pmProfiles(s, pl).filter((c) => c.polId !== cur?.polId && c.polId !== co?.polId && c.profil !== 'surprise' && c.profil !== 'joueur' && !(co && s.pols[c.polId]?.partyId === co.partyId));
  const other = s.players.find((o) => o.id !== pl.id && o.countryId === '250' && !o.gameOver && o.partyId && campParties(s, pl).has(o.partyId) && o.polId !== g?.pmId);
  const duo = other ? { profil: 'joueur', polId: other.polId, player: other.id, ...censureSurvival(s, pl, other.polId) } : null;
  return { cur: pl.elysee?.cohab ? undefined : cur, cards, cohab: co && co.polId !== g?.pmId ? co : null, duo };
}

export function pmChoix(s: GameState, pl: Player, m: Message, d: { pm?: string }): { ok: boolean; text: string; data?: any } {
  const e = pl.elysee!;
  const { cur, cards, cohab, duo } = pmChoixCards(s, pl);
  const x = ctxOf(s, pl);
  let text = '';
  if (d.pm === 'cohab' && cohab) text = enterCohab(s, pl, cohab.polId, cohab.player);
  else if (d.pm === 'duo' && duo) {
    if (e.cohab) exitCohab(s, pl, 'Tu nommes un Premier ministre de ton camp');
    text = nommerDuo(s, pl, duo.player!);
  }
  else if (!d.pm || d.pm === 'garder' || d.pm === cur?.polId) {
    if (e.cohab) return { ok: false, text: 'Choisis un Premier ministre.' };
    text = `Tu gardes ${cur ? s.pols[cur.polId].name : 'ton Premier ministre'} à Matignon. Survie estimée à une censure : ${cur?.survie ?? '?'} %.`;
  } else {
    const card = cards.find((c) => c.polId === d.pm);
    if (!card) return { ok: false, text: 'Choisis un Premier ministre.' };
    if (e.cohab) exitCohab(s, pl, 'Tu nommes un Premier ministre de ton camp');
    appointPM(s, pl, card.polId);
    applyEl(x, PM_PROFILS[card.profil]?.fx);
    e.pmTrust = 60;
    const pmP = s.pols[card.polId];
    addNews(s, '250', `${pmP.name} nommé·e Premier ministre`, 'institutions', 'TF1');
    e.dates.push({ day: s.day, text: `Nouveau Premier ministre : ${pmP.name}` });
    text = `${pmP.name} s'installe à Matignon (${PM_PROFILS[card.profil]?.nom.toLowerCase() ?? 'profil'}). Survie estimée à une censure : ${card.survie} %.`;
    if (R.chance((100 - card.survie) / 160)) {
      text += `\n\nCensuré·e dans la foulée ! L'Assemblée renverse ${pmP.name}. Il faut recommencer.`;
      addNews(s, '250', `Le gouvernement ${pmP.name.split(' ').slice(-1)[0]} est censuré dès sa nomination`, 'institutions', 'franceinfo', 'neg');
      e.capital = clamp(e.capital - 5, 0, 100);
      m.resolved = 'ok';
      m.read = true;
      m.outcome = text;
      sendPmChoix(s, pl, 'censure');
      return { ok: true, text };
    }
  }
  m.resolved = 'ok';
  m.read = true;
  m.outcome = text;
  return { ok: true, text };
}

/** Le duo : l'autre joueur, du même camp, devient Premier ministre. */
export function nommerDuo(s: GameState, pl: Player, playerId: string) {
  const o = s.players.find((q) => q.id === playerId);
  const g = s.govs['250'];
  if (!o || !g) return '';
  appointPM(s, pl, o.polId);
  g.ministers = g.ministers.filter((mm) => mm.polId !== o.polId);
  o.matignon = { since: s.day, presId: pl.id, conseils: 0, duo: true };
  pl.elysee!.pmTrust = 65;
  addNews(s, '250', `${s.pols[o.polId].name} nommé·e Premier ministre`, 'institutions', 'TF1');
  sendMsg(s, o, {
    kind: 'event', urgent: true, from: 'L\'Élysée', role: 'Le duo de l\'exécutif', subject: 'Tu es Premier ministre !',
    body: `${s.pols[pl.polId].name} (l'autre joueur) te nomme à Matignon. Vous êtes du même camp : c'est un duo.\n\n• Chaque vendredi, le président te donne une consigne : tu peux la suivre… ou n'en faire qu'à ta tête.\n• Vous partagez la feuille de route des 100 jours.\n• Attention : le président peut te renvoyer à tout moment (le fusible). Et un seul de vous deux pourra être candidat à la prochaine présidentielle.`,
    choices: [{ id: 'ok', label: 'Au travail' }], ref: { tpl: '_ok', p: {} },
  });
  return `${s.pols[o.polId].name} (l'autre joueur) s'installe à Matignon. Un duo… et un rival pour la suite.`;
}

/** Entrer en cohabitation : le Premier ministre et son gouvernement viennent du camp adverse. */
export function enterCohab(s: GameState, pl: Player, pmId: string, playerId?: string) {
  const g = s.govs['250'];
  const e = pl.elysee!;
  const pm = s.pols[pmId];
  if (!g || !pm) return '';
  const keep = g.ministers.filter((mm) => DOMAINE_RESERVE.includes(mm.portfolio));
  appointPM(s, pl, pmId);
  const party = pm.partyId ? s.parties[pm.partyId] : undefined;
  const pool = Object.values(s.pols).filter((q) => q.countryId === '250' && q.alive && !q.playerId && q.id !== pmId && q.id !== pl.polId && q.partyId && party && (q.partyId === party.id || dist(s.parties[q.partyId].ideo, party.ideo) < 0.18) && !keep.some((k) => k.polId === q.id))
    .sort((a, b) => b.stats.competence + b.notoriete / 2 - (a.stats.competence + a.notoriete / 2));
  const others = g.ministers.filter((mm) => !DOMAINE_RESERVE.includes(mm.portfolio));
  for (const mm of others) {
    const nw = pool.shift();
    if (!nw) continue;
    const old = s.pols[mm.polId];
    if (old) old.role = 'Ancien·ne ministre';
    mm.polId = nw.id;
    nw.role = `Ministre (${mm.portfolio})`;
  }
  g.ministers = [...keep, ...others].filter((mm) => mm.polId !== pmId);
  e.cohab = { pmId, since: s.day, player: playerId };
  e.pmTrust = 40;
  recomputeAmbiance(s, pl);
  e.dates.push({ day: s.day, text: `Début de la cohabitation avec ${pm.name}` });
  addNews(s, '250', `Cohabitation : ${pm.name} (${party?.short ?? 'opposition'}) nommé·e Premier ministre`, 'institutions', 'TF1');
  logPl(s, pl, `Cohabitation avec ${pm.name}`);
  sendMsg(s, pl, {
    kind: 'info', from: pl.staff.secretaire, role: 'Secrétaire général·e de l\'Élysée', subject: 'Les règles de la cohabitation', read: false,
    body: `${titreOf(s.pols[pl.polId])}, ${pm.name} gouverne désormais le pays au quotidien.\n\n• Matignon fait les lois, le budget et les réformes. Le 49.3 est à lui.\n• Toi, tu gardes ton domaine réservé : la défense et les affaires étrangères (sommets, 14 juillet, ONU…).\n• Tu présides toujours le Conseil des ministres le mercredi : tu peux y exprimer des réserves.\n• Les nominations demandent ta signature, et tu peux refuser de signer les ordonnances.\n• Tu gardes l'arme absolue : la dissolution (pas dans l'année qui suit des législatives anticipées).\n\nEn cohabitation, c'est Matignon qui s'use. À toi de garder ta stature.`,
  });
  if (playerId) {
    const o = s.players.find((q) => q.id === playerId);
    if (o) {
      o.matignon = { since: s.day, presId: pl.id, conseils: 0 };
      sendMsg(s, o, {
        kind: 'event', urgent: true, from: 'L\'Élysée', role: 'Cohabitation', subject: 'Tu es Premier ministre !',
        body: `${s.pols[pl.polId].name} (l'autre joueur) te nomme à Matignon. C'est la cohabitation.\n\n• Tu gouvernes la politique intérieure : lois, budget, grandes réformes (écran « Les réformes »), et le 49.3.\n• Chaque mercredi, tu prépares le Conseil des ministres : c'est toi qui tranches les arbitrages. Le président peut exprimer des réserves.\n• Le président garde la défense et les affaires étrangères, signe (ou pas) tes ordonnances et tes nominations, et peut dissoudre l'Assemblée.\n\nObjectif : prouver que tu sais gouverner, avant 2032.`,
        choices: [{ id: 'ok', label: 'Au travail' }], ref: { tpl: '_ok', p: {} },
      });
    }
  }
  return `Cohabitation : ${pm.name} s'installe à Matignon avec un gouvernement de son camp. Tu gardes la défense et les affaires étrangères.`;
}

export function exitCohab(s: GameState, pl: Player, why: string) {
  const e = pl.elysee;
  if (!e?.cohab) return;
  const o = e.cohab.player ? s.players.find((q) => q.id === e.cohab!.player) : undefined;
  if (o) {
    o.matignon = undefined;
    sendMsg(s, o, { kind: 'info', from: 'L\'Élysée', role: 'Fin de la cohabitation', subject: 'Tu quittes Matignon', body: `${why}. Tu n'es plus Premier ministre.`, read: false });
  }
  e.dates.push({ day: s.day, text: `Fin de la cohabitation (${e.cohab ? Math.round((s.day - e.cohab.since) / 30) : 0} mois)` });
  e.cohab = undefined;
  e.pmTrust = 60;
}

/** Chaque jour : les législatives à traiter, la cohabitation qui commence ou qui finit. */
export function syncCohab(s: GameState, pl: Player) {
  hooks();
  const e = pl.elysee;
  const g = s.govs['250'];
  if (!e || e.stage !== 'ok' || !g) return;
  if (e.lastLeg === undefined) e.lastLeg = s.fr.lastLeg ?? -1;
  if (e.cohab && g.pmId !== e.cohab.pmId) exitCohab(s, pl, 'Un nouveau Premier ministre est nommé');
  // la cohabitation entre les deux joueurs, décidée par l'ancien chemin (événement « cohabitation »)
  const pmPl = cohabPM(s, '250');
  // le duo (Premier ministre joueur du même camp) n'est pas une cohabitation ; s'il quitte Matignon, il redevient libre
  for (const o of s.players) if (o.matignon?.duo && g.pmId !== o.polId) {
    o.matignon = undefined;
    sendMsg(s, o, { kind: 'info', from: 'L\'Élysée', role: 'Le fusible', subject: 'Tu quittes Matignon', body: 'Le président a choisi un autre Premier ministre. Tu redeviens libre : chef d\'un courant… et peut-être candidat·e un jour.', read: false });
  }
  if (!e.cohab && pmPl && pmPl.id !== pl.id && !pmPl.matignon?.duo) {
    e.cohab = { pmId: pmPl.polId, since: s.day, player: pmPl.id };
    pmPl.matignon ??= { since: s.day, presId: pl.id, conseils: 0 };
    e.dates.push({ day: s.day, text: `Début de la cohabitation avec ${s.pols[pmPl.polId].name}` });
  }
  if (s.fr.lastLeg !== undefined && s.fr.lastLeg !== e.lastLeg) {
    e.lastLeg = s.fr.lastLeg;
    const camp = campParties(s, pl);
    const ch = s.countries['250'].chambers[0];
    const mine = ch?.groups.filter((x) => x.partyIds.some((p) => camp.has(p))).reduce((a, x) => a + x.seats, 0) ?? 0;
    if (s.fr.lastLeg >= e.since && mine >= 289) {
      e.capital = clamp(e.capital + 20, 0, 100);
      e.usure = clamp(e.usure - 5, 0, 100);
      e.dates.push({ day: s.day, text: `Législatives gagnées : ${mine} sièges pour ton camp` });
      addNews(s, '250', `Législatives : le camp présidentiel obtient la majorité absolue (${mine} sièges)`, 'election', 'France 2', 'pos');
    }
    if (s.fr.lastLeg >= e.since && !pl.inbox.some((m) => !m.resolved && m.ref?.tpl === '_pmchoix')) sendPmChoix(s, pl, 'legislatives');
  }
}

/** Le Conseil des ministres en cohabitation : Matignon tranche, le président peut marquer sa différence. */
function cohabConseil(s: GameState, pres: Player): boolean {
  const e = pres.elysee!;
  if (!e.cohab) return false;
  const p = buildConseil(s, pres);
  if (!p) return true;
  const d = DIL_BY_ID[p.dil];
  const pmPl = e.cohab.player ? s.players.find((q) => q.id === e.cohab!.player) : undefined;
  if (pmPl) {
    for (const old of pmPl.inbox.filter((m) => !m.resolved && m.ref?.tpl === '_conseil')) matignonConseil(s, pmPl, old, R.chance(0.5) ? 'A' : 'B', 'ministre', true);
    sendMsg(s, pmPl, {
      kind: 'elysee', urgent: true, from: 'Secrétariat général du gouvernement', role: 'Conseil des ministres · Matignon', subject: `Conseil des ministres du ${fmtDay(s, s.day)}`,
      body: `Tu prépares l'ordre du jour et tu tranches. Le président préside, et peut exprimer des réserves.\n\n• L'arbitrage du jour : ${d.titre}\n• Les nominations : ${p.nom ? p.nom.poste + ' (le président devra signer)' : 'aucune'}`,
      ref: { tpl: '_conseil', p: { ...p, cohab: pres.id } as ConseilP & { cohab: string } },
    });
    return true;
  }
  // le Premier ministre non joueur tranche lui-même
  const pick = R.chance(0.25) && d.choix.find((c) => c.id === 'C') ? 'C' : R.chance(0.5) ? 'A' : 'B';
  const c = d.choix.find((cc) => cc.id === pick) ?? d.choix[0];
  applyEl(ctxOf(s, pres), c.fx, 0.5);
  const A = ministerOf(s, d.a);
  const B = ministerOf(s, d.b);
  if (A && c.loy?.a) A.stats.loyaute = clamp(A.stats.loyaute + c.loy.a, 0, 99);
  if (B && c.loy?.b) B.stats.loyaute = clamp(B.stats.loyaute + c.loy.b, 0, 99);
  e.dilemmes[d.id] = s.day;
  e.conseils++;
  const nom = p.nom ? { poste: p.nom.poste, name: p.nom.cands.find((x) => x.id === 'ministre')?.name ?? '' } : undefined;
  if (p.nom) e.nominations.push(p.nom.id);
  e.lastConseil = { day: s.day, lines: [`Matignon a tranché : « ${d.titre} » — ${c.label.toLowerCase()}.`, ...(nom ? [`Nomination proposée : ${nom.poste}, ${nom.name}.`] : [])] };
  sendRecap(s, pres, d.titre, c.label, nom);
  return true;
}

function sendRecap(s: GameState, pres: Player, titre: string, label: string, nom?: { poste: string; name: string }) {
  const pm = s.pols[pres.elysee!.cohab!.pmId];
  sendMsg(s, pres, {
    kind: 'event', urgent: false, from: 'Secrétariat général du gouvernement', role: 'Cohabitation · Conseil des ministres', subject: 'Le Conseil des ministres de Matignon',
    body: `Tu as présidé le Conseil, mais c'est ${pm?.name ?? 'le Premier ministre'} qui a tranché.\n\n⚔ ${titre} : ${label.charAt(0).toLowerCase() + label.slice(1)}.${nom ? `\n✓ Nomination proposée : ${nom.poste}, ${nom.name}. Il faut ta signature.` : ''}\n\nTu peux laisser faire, ou marquer ta différence.`,
    expires: s.day + 2,
    choices: [
      { id: 'reserves', label: 'Exprimer des réserves en sortant du Conseil', tag: 'Distance' },
      ...(nom ? [{ id: 'bloquer', label: `Refuser de signer la nomination (${nom.poste})`, tag: 'Bras de fer' }] : []),
      { id: 'laisser', label: 'Laisser faire', tag: 'Courtoisie' },
    ],
    ref: { tpl: '_cohabconseil', p: { poste: nom?.poste } },
  });
}

/** Le Premier ministre joueur tranche le Conseil des ministres. */
export function matignonConseil(s: GameState, pmPl: Player, m: Message, pickId: string, nomId: string | undefined, auto = false): { ok: boolean; text: string; data?: any } {
  const p = m.ref?.p as ConseilP & { cohab?: string };
  const pres = p?.cohab ? s.players.find((q) => q.id === p.cohab) : undefined;
  const d = p ? DIL_BY_ID[p.dil] : undefined;
  if (!d || m.resolved) return { ok: false, text: 'Ce Conseil est déjà clos.' };
  const lines: string[] = [];
  const x = ctxOf(s, pmPl);
  if (pickId === 'D') {
    if (pres?.elysee) pres.elysee.pendingDil = { id: d.id, day: s.day + 21 };
    lines.push(`⏳ « ${d.titre} » : tu renvoies le dossier à plus tard.`);
  } else {
    const c = d.choix.find((cc) => cc.id === pickId);
    if (!c) return { ok: false, text: 'Choisis une option.' };
    applyEl(x, { ...c.fx, capital: undefined, pmTrust: undefined });
    const A = ministerOf(s, d.a);
    const B = ministerOf(s, d.b);
    if (A && c.loy?.a) A.stats.loyaute = clamp(A.stats.loyaute + c.loy.a, 0, 99);
    if (B && c.loy?.b) B.stats.loyaute = clamp(B.stats.loyaute + c.loy.b, 0, 99);
    lines.push(`⚔ « ${d.titre} » : ${c.label.toLowerCase()}.`);
    nudge(x.me, { noto: 0.5 });
  }
  let nom: { poste: string; name: string } | undefined;
  if (p.nom) {
    const cand = p.nom.cands.find((cc) => cc.id === (nomId === 'moi' ? 'moi' : 'ministre')) ?? p.nom.cands[0];
    nom = { poste: p.nom.poste, name: cand.name };
    lines.push(`✓ ${p.nom.poste} : tu proposes ${cand.name}. Le président doit signer.`);
    if (pres?.elysee) pres.elysee.nominations.push(p.nom.id);
  }
  if (pres?.elysee) {
    pres.elysee.dilemmes[d.id] = s.day;
    pres.elysee.conseils++;
    pres.elysee.lastConseil = { day: s.day, lines: [`Matignon a tranché : « ${d.titre} ».`] };
    if (pres.elysee.cohab) sendRecap(s, pres, d.titre, pickId === 'D' ? 'le dossier est renvoyé' : d.choix.find((cc) => cc.id === pickId)?.label ?? '', nom);
  }
  if (pmPl.matignon) pmPl.matignon.conseils++;
  if (auto) lines.unshift('Ton directeur de cabinet a tranché à ta place.');
  m.resolved = auto ? 'auto' : 'tenu';
  m.read = true;
  m.outcome = lines.join('\n');
  return { ok: true, text: lines.join('\n'), data: { lines } };
}

/** La dissolution : l'arme du président, pas dans l'année qui suit des législatives anticipées. */
export function dissoudre(s: GameState, pl: Player): { ok: boolean; text: string } {
  const g = s.govs['250'];
  const c = s.countries['250'];
  const e = pl.elysee!;
  if (!g) return { ok: false, text: '' };
  if (c.electionType === 'Législatives' && c.nextElection) return { ok: false, text: 'Des législatives sont déjà prévues.' };
  if (s.day - (g.lastDissolution ?? -9999) < 365) return { ok: false, text: `Pas de nouvelle dissolution dans l'année qui suit la précédente (possible à partir du ${fmtDay(s, (g.lastDissolution ?? 0) + 365)}).` };
  dissolve(s, c);
  e.capital = clamp(e.capital - 5, 0, 100);
  e.dates.push({ day: s.day, text: 'Dissolution de l\'Assemblée nationale' });
  return { ok: true, text: `L'Assemblée est dissoute. Législatives dans cinq semaines, le ${fmtDay(s, s.day + 35)}. Après le vote, tu choisiras ton Premier ministre.` };
}

let hooked = false;
function hooks() {
  if (hooked) return;
  hooked = true;
  EL_HOOKS.conseil = cohabConseil;
  EL_HOOKS.duo = (s, pl, playerId) => nommerDuo(s, pl, playerId);
  SPECIAL_HOOKS._cohabconseil = (s, pl, choiceId) => {
    const e = pl.elysee;
    const g = s.govs['250'];
    const pm = g?.pmId ? s.pols[g.pmId] : undefined;
    const pmPl = e?.cohab?.player ? s.players.find((q) => q.id === e.cohab!.player) : undefined;
    if (!e) return '';
    if (choiceId === 'reserves') {
      e.pmTrust = clamp(e.pmTrust - 5, 0, 100);
      e.capital = clamp(e.capital + 1, 0, 100);
      nudge(s.pols[pl.polId], { symp: 1 });
      if (pm) nudge(pm, { symp: -1 });
      addNews(s, '250', '« Des réserves » : le président marque sa différence à la sortie du Conseil des ministres', 'institutions', 'Le Figaro');
      if (pmPl) (pmPl.sms ??= []).unshift({ id: 'sm' + s.day + Math.random().toString(36).slice(2, 6), day: s.day, from: 'L\'Élysée', text: 'Le président a exprimé des réserves sur ton arbitrage.', tone: 'neg' });
      return 'Tes réserves font la une. Tes électeurs apprécient, Matignon beaucoup moins.';
    }
    if (choiceId === 'bloquer') {
      e.pmTrust = clamp(e.pmTrust - 10, 0, 100);
      nudge(s.pols[pl.polId], { cred: 0.5 });
      addNews(s, '250', 'Le président refuse de signer une nomination de Matignon', 'institutions', 'Le Monde');
      if (pmPl) (pmPl.sms ??= []).unshift({ id: 'sm' + s.day + Math.random().toString(36).slice(2, 6), day: s.day, from: 'L\'Élysée', text: 'Le président refuse de signer ta nomination. Le poste reste vacant.', tone: 'neg' });
      return 'Tu refuses de signer. Le poste reste vacant, Matignon enrage.';
    }
    e.pmTrust = clamp(e.pmTrust + 2, 0, 100);
    return 'Tu laisses faire Matignon.';
  };
}
export function cohabHooks() { hooks(); }
export const COHAB_CONSIGNES = () => ELYSEE.cohab_consignes as { id: string; label: string; desc: string; effet: string; fx: any; pmTrust?: number; pmSymp?: number }[];
