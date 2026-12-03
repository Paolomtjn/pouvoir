// Le jeu à deux quand l'un des joueurs est à l'Élysée : président contre chef de l'opposition (questions au
// gouvernement du mardi, motion de censure, contre-budget, débat télévisé annuel), le duo président et
// Premier ministre du même camp (les consignes du vendredi), et deux présidents de deux pays aux sommets.
import type { GameState, Player } from './types';
import { clamp } from './rng';
import { R, addNews, sendMsg, weekday, nudge, isHeadOfState, dateOf } from './core';
import { ctxOf, SPECIAL_HOOKS } from './events';
import { applyEl, campParties, censureSurvival, elyseeOn, presidentPlayer, EL_HOOKS } from './elysee';
import { RDV_SEND_HOOKS } from './calendrier';
import { motion } from './majorite';
import { PLUS } from './transition';

const ANGLES = PLUS.opposition.angles as { id: string; label: string; bat: string; desc: string }[];
const REPONSES = PLUS.opposition.reponses as { id: string; label: string }[];
const SOMMETS = new Set(['ce_printemps', 'ce_juin', 'ce_automne', 'ce_hiver', 'g7', 'g20', 'onu', 'otan']);

/** L'autre joueur est-il le chef de l'opposition ? (ni président, ni Premier ministre, en France) */
export function opposant(s: GameState): { pres: Player; opp: Player } | null {
  const pres = presidentPlayer(s);
  if (!pres) return null;
  const opp = s.players.find((o) => o.id !== pres.id && o.countryId === '250' && !o.gameOver && !o.matignon && s.govs['250']?.pmId !== o.polId);
  return opp ? { pres, opp } : null;
}
export function oppositionRole(s: GameState, pl: Player) {
  const o = opposant(s);
  return !!o && o.opp.id === pl.id;
}

export function duoDaily(s: GameState) {
  hooks();
  const o = opposant(s);
  if (o) {
    const wd = weekday(s);
    const week = Math.floor(s.day / 7);
    // le mardi : les questions au gouvernement opposent les deux joueurs
    if (wd === 2 && s.qag?.week !== week) {
      s.qag = { week };
      sendMsg(s, o.opp, {
        kind: 'event', urgent: true, from: 'Ton groupe à l\'Assemblée', role: 'Questions au gouvernement', subject: 'Questions au gouvernement : ton attaque de la semaine',
        body: 'Cet après-midi, tu as deux minutes face au gouvernement, en direct. Le Premier ministre répondra selon la consigne du président (l\'autre joueur). Comment attaques-tu ?',
        choices: ANGLES.map((a) => ({ id: a.id, label: a.label, desc: a.desc })), ref: { tpl: '_qag', p: { week } },
      });
      sendMsg(s, o.pres, {
        kind: 'event', urgent: true, from: 'Ton Premier ministre', role: 'Questions au gouvernement', subject: `${o.opp.pseudo} va t'attaquer aux questions au gouvernement`,
        body: `Le chef de l'opposition (l'autre joueur) va interpeller le gouvernement cet après-midi. Quelle consigne donnes-tu au Premier ministre pour répondre ?`,
        choices: REPONSES.map((r) => ({ id: r.id, label: r.label })), ref: { tpl: '_qagrep', p: { week } },
      });
    }
    // une fois par an, en septembre : le grand débat télévisé, si les deux acceptent
    const dt = dateOf(s, s.day);
    if (dt.getUTCMonth() === 8 && dt.getUTCDate() === 15 && !s.players.some((p) => p.inbox.some((m) => m.ref?.tpl === '_debatan' && s.day - m.day < 300))) {
      for (const p of [o.pres, o.opp]) sendMsg(s, p, {
        kind: 'event', urgent: true, from: 'Les chaînes de télévision', role: 'Le débat de la rentrée', subject: 'Un grand débat télévisé entre le président et le chef de l\'opposition ?',
        body: 'Les chaînes proposent un face-à-face en direct. Il n\'aura lieu que si vous acceptez tous les deux.',
        choices: [{ id: 'accepter', label: 'Accepter le débat', tag: 'Duel' }, { id: 'refuser', label: 'Refuser', tag: 'Prudence' }], ref: { tpl: '_debatan', p: { year: dt.getUTCFullYear() } },
      });
    }
  }
}

/** Les actions du chef de l'opposition contre le président. */
export function oppositionAction(s: GameState, pl: Player, step: 'motion' | 'contre_budget'): { ok: boolean; text: string } {
  const o = opposant(s);
  if (!o || o.opp.id !== pl.id) return { ok: false, text: 'Ce n\'est possible que pour le chef de l\'opposition, face à un président joueur.' };
  const me = s.pols[pl.polId];
  if (step === 'motion') {
    const e = o.pres.elysee!;
    if (s.day - (e.lastMotion ?? -999) < 60) return { ok: false, text: 'Une motion de censure a déjà été votée il y a moins de deux mois.' };
    if (pl.creneaux < 1) return { ok: false, text: 'Il te faut un créneau.' };
    pl.creneaux--;
    const r = motion(s, o.pres, `Motion de censure déposée par ${me.name}`, 10);
    nudge(me, { noto: 2 });
    sendMsg(s, pl, { kind: 'info', from: 'Ton groupe', role: 'Motion de censure', subject: r.passed ? 'Ta motion de censure renverse le gouvernement !' : 'Ta motion de censure échoue', body: `${r.pour} voix pour la censure (il en fallait 289).`, read: false });
    return { ok: true, text: r.passed ? `Ta motion passe (${r.pour} voix) : le gouvernement tombe !` : `Ta motion échoue (${r.pour} voix sur 289 nécessaires).` };
  }
  const y = dateOf(s, s.day).getUTCFullYear();
  if (pl.flags.contreBudget === y) return { ok: false, text: 'Tu as déjà présenté ton contre-budget cette année.' };
  if (pl.creneaux < 1) return { ok: false, text: 'Il te faut un créneau.' };
  pl.creneaux--;
  pl.flags.contreBudget = y;
  nudge(me, { cred: 2, noto: 2 });
  addNews(s, '250', `${me.name} présente son contre-budget : « Voilà ce que nous ferions à leur place »`, 'eco', 'Les Échos');
  if (o.pres.elysee) o.pres.elysee.capital = clamp(o.pres.elysee.capital - 1, 0, 100);
  return { ok: true, text: 'Ton contre-budget est présenté : tu gagnes en crédibilité, et le gouvernement doit répondre.' };
}

function resolveQag(s: GameState) {
  const q = s.qag;
  const o = opposant(s);
  if (!q || q.done || !q.angle || !q.rep || !o) return;
  q.done = true;
  const a = ANGLES.find((x) => x.id === q.angle)!;
  const oppWins = a.bat === q.rep;
  const presWins = ANGLES.find((x) => x.id === q.rep)?.bat === q.angle;
  const meO = s.pols[o.opp.polId];
  let txt: string;
  if (oppWins) {
    nudge(meO, { noto: 2, symp: 1 });
    applyEl(ctxOf(s, o.pres), { approval: -1 });
    txt = `${meO.name} a mis le gouvernement en difficulté : la séquence tourne en boucle.`;
  } else if (presWins) {
    nudge(meO, { cred: -0.5 });
    applyEl(ctxOf(s, o.pres), { approval: 0.5 });
    txt = `Le Premier ministre a retourné l'attaque de ${meO.name}. La majorité applaudit debout.`;
  } else txt = 'Un échange sans vainqueur : chacun reste sur ses positions.';
  addNews(s, '250', `Questions au gouvernement : ${txt}`, 'politique', 'LCP');
  for (const p of [o.pres, o.opp]) sendMsg(s, p, { kind: 'info', from: 'L\'Assemblée nationale', role: 'Questions au gouvernement', subject: oppWins ? (p === o.opp ? 'Tu as gagné l\'échange' : 'Le gouvernement a perdu l\'échange') : presWins ? (p === o.opp ? 'Tu as perdu l\'échange' : 'Le gouvernement a gagné l\'échange') : 'Match nul aux questions au gouvernement', body: txt, read: false });
}

/** Le duo président et Premier ministre du même camp : la consigne du vendredi arrive au Premier ministre joueur. */
function consigneDuo(s: GameState, pres: Player, choiceId: string) {
  const g = s.govs['250'];
  const pmPl = g?.pmId ? s.players.find((p) => p.polId === g.pmId && p.matignon?.duo) : undefined;
  if (!pmPl) return;
  const c = choiceId;
  sendMsg(s, pmPl, {
    kind: 'event', urgent: false, from: s.pols[pres.polId].name, role: 'La consigne du président', subject: 'Le président te donne sa consigne pour la semaine',
    body: `Au tête-à-tête du vendredi, le président (l'autre joueur) te demande : « ${labelConsigne(choiceId)} »\n\nTu peux suivre la consigne, ou n'en faire qu'à ta tête.`,
    expires: s.day + 2, choices: [{ id: 'ignorer', label: 'N\'en faire qu\'à ta tête', desc: 'Confiance −10, mais tu te fais un prénom.', tag: 'Indépendance' }, { id: 'suivre', label: 'Suivre la consigne', desc: 'Confiance +5.', tag: 'Loyauté' }],
    ref: { tpl: '_consigne', p: { pres: pres.id, c } },
  });
}
function labelConsigne(id: string) {
  const L: Record<string, string> = { front: 'Montez au front cette semaine', calme: 'Calmez le jeu', lumiere: 'Laissez-moi la lumière', parlement: 'Occupez-vous du Parlement' };
  return L[id] ?? (id.startsWith('prep_') ? 'Préparez la réforme' : id);
}

/** Les sommets : si l'autre joueur dirige un autre pays, il choisit en secret de soutenir la France ou non. */
export function sommetDeuxPresidents(s: GameState, pres: Player, defId: string) {
  if (!SOMMETS.has(defId)) return;
  const other = s.players.find((o) => o.id !== pres.id && o.countryId !== '250' && isHeadOfState(s, o) && !o.gameOver);
  if (!other) return;
  s.sommet2 = { id: defId, day: s.day };
  sendMsg(s, other, {
    kind: 'event', urgent: true, from: 'Ton sherpa', role: 'Le sommet', subject: 'Le sommet commence : quelle position face à la France ?',
    body: `Le président français (l'autre joueur) arrive au sommet avec ses objectifs. Tu choisis en secret : il ne verra ton choix qu'à la fin.`,
    choices: [{ id: 'soutenir', label: 'Soutenir la France', desc: 'Ses chances augmentent. Relation avec la France +8.', tag: 'Allié' }, { id: 'neutre', label: 'Rester neutre', tag: 'Neutre' }, { id: 'opposer', label: 'S\'opposer à la France', desc: 'Ses chances baissent. Tu défends tes intérêts.', tag: 'Rival' }],
    ref: { tpl: '_sommet2', p: { id: defId } },
  });
}

let hooked = false;
function hooks() {
  if (hooked) return;
  hooked = true;
  RDV_SEND_HOOKS.push((s, pl, def) => sommetDeuxPresidents(s, pl, def.id));
  EL_HOOKS.tete = (s, pl, choiceId) => consigneDuo(s, pl, choiceId);
  SPECIAL_HOOKS._qag = (s, _pl, choiceId) => { if (s.qag) s.qag.angle = choiceId; resolveQag(s); return 'Ta question est prête. Réponse du gouvernement cet après-midi.'; };
  SPECIAL_HOOKS._qagrep = (s, _pl, choiceId) => { if (s.qag) s.qag.rep = choiceId; resolveQag(s); return 'Consigne transmise au Premier ministre.'; };
  SPECIAL_HOOKS._debatan = (s, pl, choiceId, p) => {
    pl.flags['debatan_' + p.year] = choiceId === 'accepter' ? 1 : -1;
    const o = opposant(s);
    if (!o) return '';
    const a = o.pres.flags['debatan_' + p.year];
    const b = o.opp.flags['debatan_' + p.year];
    if (a === 1 && b === 1) {
      for (const [x, y] of [[o.pres, o.opp], [o.opp, o.pres]] as [Player, Player][]) sendMsg(s, x, { kind: 'debate', urgent: true, from: 'France 2', role: 'Le débat de la rentrée', subject: `Ce soir : le grand débat face à ${s.pols[y.polId].name}`, body: 'Le face-à-face en direct, devant des millions de téléspectateurs.', ref: { tpl: '_debate', p: { rivals: [y.polId], big: true, format: 'defi' } } });
      return 'Vous avez accepté tous les deux : le débat a lieu ce soir.';
    }
    if (a === -1 || b === -1) {
      if (choiceId === 'refuser') addNews(s, '250', `${s.pols[pl.polId].name} refuse le débat : « La chaise vide », ironise l'autre camp`, 'media', 'Le Parisien', 'neg');
      return choiceId === 'refuser' ? 'Tu refuses le débat.' : 'L\'autre joueur a refusé : pas de débat cette année.';
    }
    return 'En attente de la réponse de l\'autre joueur.';
  };
  SPECIAL_HOOKS._sommet2 = (s, pl, choiceId) => {
    if (s.sommet2) s.sommet2.choix = choiceId;
    if (choiceId === 'soutenir') applyEl(ctxOf(s, pl), { rel: { '250': 8 } });
    if (choiceId === 'opposer') nudge(s.pols[pl.polId], { noto: 1 });
    return choiceId === 'soutenir' ? 'Tu soutiens la France à ce sommet.' : choiceId === 'opposer' ? 'Tu t\'opposes à la France.' : 'Tu restes neutre.';
  };
  SPECIAL_HOOKS._consigne = (s, pl, choiceId, p) => {
    const pres = s.players.find((q) => q.id === p.pres);
    const e = pres?.elysee;
    if (!e) return '';
    if (choiceId === 'suivre') { e.pmTrust = clamp(e.pmTrust + 5, 0, 100); return 'Tu suis la consigne du président.'; }
    e.pmTrust = clamp(e.pmTrust - 10, 0, 100);
    e.capital = clamp(e.capital - 1, 0, 100);
    nudge(s.pols[pl.polId], { noto: 1 });
    addNews(s, '250', 'Matignon prend ses distances avec l\'Élysée', 'politique', 'Le Figaro');
    return 'Tu n\'en fais qu\'à ta tête. La presse parle de tensions avec l\'Élysée.';
  };
}
export function duoHooks() { hooks(); }

/** Le Premier ministre joueur du même camp (le duo) : une carte de plus dans le choix du Premier ministre. */
export function duoCard(s: GameState, pl: Player) {
  const other = s.players.find((o) => o.id !== pl.id && o.countryId === '250' && !o.gameOver && o.partyId && campParties(s, pl).has(o.partyId));
  if (!other) return null;
  return { profil: 'joueur', polId: other.polId, player: other.id, ...censureSurvival(s, pl, other.polId) };
}
export { R, elyseeOn };
