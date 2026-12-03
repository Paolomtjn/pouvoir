// Boucle principale : avancer d'un jour, appliquer les actions des joueurs.
import type { Action, GameState, Player } from './types';
import { clamp } from './rng';
import { dist } from './ideology';
import {
  R, addNews, addPost, candidacyOf, dayOf, isHeadOfState, logPl, nudge, playerById, pollOf, presShares, saveRng, sendMsg, useRng, weekday, fmtDay, computeShares,
} from './core';
import { dailyEvents, resolveChoice, ctxOf, losePower, schedule } from './events';
import { frenchDaily, monthlyWorld, proposeLaw, legislativeElection, withdraw, expectedParrainages, majorityParties, can493, TAX_BASE, TAX_LINES, taxSegments, NICHES } from './politics';
import { dailyV2, migrate } from './v2';
import { BALANCE } from '../data/balance';
import { normAvatar } from './style';
import { OUTFIT_BY_ID } from '../data/style';
import { resolveInterview, resolveSocial, resolveDebate, mirrorDebate, coherence, rememberPosition } from './media';

export const pvpKey = (s: GameState, a: string, b: string) => `${s.day}|${[a, b].sort().join('|')}`;
import { THEME_BY_ID } from '../data/themes';
import { LAW_BY_ID } from '../data/laws';
import { SEGMENTS } from '../data/france';
import { genName } from './names';
import { dailyV3, hireStaff, fireStaff, staffBonus, proposePact, applyPack, checkPacts, DOMAINE_RESERVE, betray } from './v3';
import { cohabPM } from './core';
import { primaireAction, primairePossible } from './primaire';
import { interAction } from './international';
import { dailyV4 } from './v4';
import { onAttack, onLunch, onAppoint } from './rel';
import { microTrottoir, bump, unlock, markSeen } from './vie';
import { rebelsOf } from './parlement';
import { currentsReact } from './partis';
import { lobbiesOnLaw, lobbiesOnTaxes, consult } from './societe';
import { observe, denounce } from './equipe2';
import { negoStep, openNego } from './monde2';
import { journalistAct, JOURNALIST_ACTS, passToHeir, makeJournalist } from './roles';
import { makeRole, roleAct } from './roles2';
import { prologueStep } from './prologue';
import { communeByName } from './communes';
import { draftPick, traitorCheck, accuse, aiAgainstOther } from './multi2';
import { addRel, favor, relOf } from './rel';
import { LAW_BY_ID as LAWS_BY_ID2, lawWithParam as lawWithParam2 } from '../data/laws';
import { buriedNews } from './rythme';
import { launchProject, motionCensure, introduce, passFief, childHeir } from './extras';
import { hoursStep } from './hours';
import { CITY_DEPT, REGION_CODE, DEPTS } from '../data/departements';
import { defierCandidat } from './debats';
import { resolvePresInterview, entretienPossible } from './entretien';
import { elyseeDaily, elyseeAction, elyseeOnAct, elyseeBlock493, elyseeOnLaw, elyseeOnAppoint, elyseeAppointCost, expoFactor } from './elysee';
import { elysee2Daily, elysee2Action, reformeAction, matignonAction } from './elysee2';
import { reformLawBlock } from './reformes';
import { EL_ACT_DEFS, EL_ACTS } from './pouvoir';

export interface ActResult {
  ok: boolean;
  text: string;
  data?: any;
}

/** Messages qui empêchent d'avancer tant que le joueur n'a pas répondu. */
export function blockers(s: GameState, pl: Player) {
  const al = pl.alerts;
  return pl.inbox.filter(
    (m) =>
      !m.resolved &&
      ((m.choices && m.urgent) ||
        m.kind === 'debate' ||
        (m.kind === 'election' && !m.read) ||
        ((m.kind === 'nego' || m.kind === 'hours') && !m.resolved) ||
        (m.kind === 'elysee' && m.urgent) ||
        (!m.read && m.day === s.day && al?.polls && m.kind === 'poll') ||
        (!m.read && m.day === s.day && al?.unes && m.from === 'Revue de presse') ||
        (!m.read && m.day === s.day && al?.infos && (m.kind === 'info' || m.kind === 'report') && m.from !== 'Revue de presse')),
  );
}

export function advanceDay(s: GameState) {
  useRng(s);
  s.day++;
  try {
    dailyV2(s);
  } catch (e) {
    console.error(e);
  }
  try {
    frenchDaily(s);
  } catch (e) {
    console.error(e);
  }
  try {
    dailyV3(s);
  } catch (e) {
    console.error(e);
  }
  try {
    dailyV4(s);
  } catch (e) {
    console.error(e);
  }
  try {
    elyseeDaily(s);
  } catch (e) {
    console.error(e);
  }
  try {
    elysee2Daily(s);
  } catch (e) {
    console.error(e);
  }
  dailyEvents(s);
  const wd = weekday(s);
  if (wd === 1) weekly(s);
  if (s.day % 30 === 0) {
    monthlyWorld(s);
    checkObjectives(s);
  }
  playerElections(s);
  for (const k of Object.keys(s.players)) {
    const pl = s.players[+k];
    for (const f of Object.keys(pl.flags))
      if (f.startsWith('inv:') && pl.flags[f] < s.day) {
        pl.flags['rel_' + f.slice(4)] = (pl.flags['rel_' + f.slice(4)] ?? 0) - 5; // invitation refusée (G-02)
        delete pl.flags[f];
      }
  }
  saveRng(s);
}

function weekly(s: GameState) {
  for (const pl of s.players) {
    const me = s.pols[pl.polId];
    pl.creneaux = pl.creneauxMax + ((pl.flags.extraSlotsUntil ?? 0) > s.day ? 1 : 0) + (staffBonus(pl, 'directeur') >= 0.4 ? 1 : 0);
    const party = pl.partyId ? s.parties[pl.partyId] : null;
    if (party) {
      const c = s.countries[party.countryId];
      const seats = c.chambers[0]?.groups.filter((g) => g.partyIds.includes(party.id)).reduce((a, g) => a + g.seats, 0) ?? 0;
      const income = (party.members * 25) / 52 / 1e6 + seats * 0.0035;
      const cost = party.created ? 0.012 + party.members / 4e6 : 0;
      party.treasury = Math.round(Math.max(0, party.treasury + income - cost) * 1000) / 1000;
    }
    me.fatigue = 0; // fatigue retirée du jeu
    if (s.day % 14 === 1) weeklyReport(s, pl);
  }
}

function weeklyReport(s: GameState, pl: Player) {
  const me = s.pols[pl.polId];
  const c = s.countries[pl.countryId];
  const party = pl.partyId ? s.parties[pl.partyId] : null;
  const lines: string[] = [];
  if (isHeadOfState(s, pl)) {
    lines.push(`Popularité : ${Math.round(c.approval)} %`, `Croissance : ${c.growth.toFixed(1)} % · Chômage : ${c.unemployment.toFixed(1)} % · Inflation : ${c.inflation.toFixed(1)} %`, `Déficit : ${c.deficit.toFixed(1)} % du PIB · Dette : ${Math.round(c.debt)} %`, `Démocratie : ${Math.round(c.democracy)}/100 · Stabilité : ${Math.round(c.stability)}/100`);
    const g = s.govs[c.id];
    if (g?.mods) lines.push(`Tension sociale : ${Math.round(g.mods.tension)}/100`);
  } else {
    if (c.id === '250') {
      const cand = candidacyOf(s, me.id);
      lines.push(cand ? `Intentions de vote : ${pollOf(s, me.id)} %` : 'Tu n\'es pas candidat·e à la présidentielle.');
    }
    lines.push(`Notoriété : ${Math.round(me.notoriete)} · Image : ${me.sympathie > 0 ? '+' : ''}${Math.round(me.sympathie)} · Crédibilité : ${Math.round(me.credibilite)}`);
  }
  if (party) lines.push(`${party.short} : ${party.members.toLocaleString('fr-FR')} adhérents · ${party.treasury.toFixed(2)} M€ en caisse · cohésion ${Math.round(party.cohesion)}`);
  sendMsg(s, pl, { kind: 'report', from: pl.staff.conseiller, role: 'Conseiller·e', subject: `Point de la quinzaine — ${fmtDay(s, s.day)}`, body: lines.join('\n'), read: false });
}

function playerElections(s: GameState) {
  for (const pl of s.players) {
    const c = s.countries[pl.countryId];
    if (c.id === '250' || !isHeadOfState(s, pl) || !c.nextElection) continue;
    const d = dayOf(s, c.nextElection);
    if (s.day === d - 7 && c.democracy < 55 && !pl.flags.electChoice) {
      pl.flags.electChoice = 1;
      sendMsg(s, pl, {
        kind: 'event', urgent: true, from: pl.staff.conseiller, role: 'Conseiller·e spécial·e', subject: `Élections dans 7 jours (${c.electionType})`, ref: { tpl: '_elect', p: {} },
        body: `Les élections approchent. Ta popularité est de ${Math.round(c.approval)} %. Avec le niveau de contrôle actuel (démocratie ${Math.round(c.democracy)}/100), d'autres options existent…`,
        choices: [{ id: 'honnete', label: 'Laisser les élections se dérouler', tag: 'Démocratie' }, { id: 'truquer', label: 'Truquer le scrutin', tag: 'Fraude' }, { id: 'reporter', label: 'Reporter les élections', tag: 'Dictature' }],
      });
    }
    if (s.day === d) {
      const fraud = pl.flags.fraud === 1;
      pl.flags.electChoice = 0;
      pl.flags.fraud = 0;
      if (pl.flags.postponed === 1) {
        pl.flags.postponed = 0;
        continue;
      }
      const me = s.pols[pl.polId];
      const bonus = fraud ? 1.4 : 0;
      nudge(me, { symp: (c.approval - 45) * 0.4 });
      const summary = legislativeElection(s, c, 0.3 + bonus + (c.approval - 40) / 40);
      const ch = c.chambers[0];
      const mine = ch.groups.filter((g) => g.partyIds.includes(me.partyId ?? '')).reduce((a, g) => a + g.seats, 0);
      const top = ch.groups.slice().sort((a, b) => b.seats - a.seats)[0];
      const presidential = c.regime === 'presidentiel' || c.regime === 'semi_presidentiel';
      const kept = presidential ? R.chance(clamp((c.approval - 30) / 25 + (fraud ? 0.4 : 0), 0.05, 0.95)) : top?.partyIds.includes(me.partyId ?? '') || mine > ch.seats * 0.4;
      const idx = s.elections.length - 1;
      if (fraud) {
        c.democracy = clamp(c.democracy - 8, 0, 100);
        if (R.chance(0.35)) addNews(s, c.id, `${c.name} : des observateurs dénoncent des fraudes massives`, 'monde', 'Reuters', 'neg');
      }
      if (kept) {
        sendMsg(s, pl, { kind: 'election', urgent: true, from: 'Soirée électorale', role: 'Résultats', subject: 'Tu restes au pouvoir !', body: summary, ref: { tpl: '_election', p: { idx } } });
        c.approval = clamp(c.approval + 4, 0, 95);
      } else {
        sendMsg(s, pl, { kind: 'election', urgent: true, from: 'Soirée électorale', role: 'Résultats', subject: 'Défaite électorale', body: summary + '\n\nTu perds le pouvoir. Tu deviens chef·fe de l\'opposition.', ref: { tpl: '_election', p: { idx } } });
        const opp = Object.values(s.pols).find((p) => p.countryId === c.id && p.partyId === top?.partyIds[0] && p.id !== me.id);
        c.leaderId = opp?.id ?? c.leaderId;
        c.leader = opp?.name ?? 'Nouveau gouvernement';
        delete s.govs[c.id];
        pl.mode = 'carriere';
        me.role = 'Chef·fe de l\'opposition';
      }
      const years = presidential ? 5 : 4;
      c.nextElection = new Date(Date.parse(s.start) + (s.day + years * 365) * 86400000).toISOString().slice(0, 10);
    }
  }
}

function checkObjectives(s: GameState) {
  for (const pl of s.players) {
    // le score d'un·e journaliste ou d'un autre métier est calculé par son module (roles.ts, roles2.ts)
    if (pl.role && pl.role !== 'politique') continue;
    const me = s.pols[pl.polId];
    const c = s.countries[pl.countryId];
    const party = pl.partyId ? s.parties[pl.partyId] : null;
    const g = s.govs[c.id];
    for (const o of pl.objectives) {
      if (o.done) continue;
      if (o.id === 'noto' && me.notoriete >= 85) o.done = true;
      if (o.id === 'parti' && party && party.members > 100000) o.done = true;
      if (o.id === 'gagner' && isHeadOfState(s, pl)) o.done = true;
      if (o.id === 'popu' && isHeadOfState(s, pl) && c.approval > 50) o.done = true;
      if (o.id === 'croissance' && isHeadOfState(s, pl) && c.growth >= 2) o.done = true;
      if (o.id === 'chomage' && isHeadOfState(s, pl) && c.unemployment <= (pl.flags.startUnemp ?? (pl.flags.startUnemp = c.unemployment)) - 1) o.done = true;
      if (o.id === 'lois' && g && g.laws.filter((l) => l.status === 'adoptee').length >= 5) o.done = true;
      if (o.id === 'duree' && g && s.day - Math.max(0, g.since) > 365 * 3 && isHeadOfState(s, pl)) o.done = true;
      if (o.id === 'deficit' && isHeadOfState(s, pl) && c.deficit < 3) o.done = true;
    }
    pl.score = Math.round(
      (isHeadOfState(s, pl) ? 300 + c.approval * 3 : 0) + me.notoriete + me.credibilite + me.sympathie / 2 + (c.id === '250' ? pollOf(s, me.id) * 8 : 0) + pl.objectives.filter((o) => o.done).length * 150 + (party ? Math.log10(party.members + 10) * 20 : 0),
    );
  }
}

// ======================================================================
// ACTIONS
// ======================================================================
export interface ActDef {
  id: string;
  label: string;
  cost: number;
  money?: number;
  who: 'candidat' | 'chef' | 'any' | 'journaliste';
  desc: string;
  el?: boolean; // réservé au mode Élysée
  target?: 'city' | 'theme' | 'pol' | 'party' | 'country' | 'region' | 'law' | 'stance' | 'player' | 'media' | 'lobby' | 'chantier' | 'entretien';
}

export const ACTS: ActDef[] = [
  { id: 'meeting', label: 'Meeting', cost: 2, money: 0.15, who: 'candidat', target: 'city', desc: 'Un grand meeting dans une ville. Notoriété, militants, et un peu de dynamique.' },
  { id: 'maires', label: 'Tournée des maires', cost: 2, who: 'candidat', desc: 'Sillonner la France rurale pour obtenir des promesses de parrainages.' },
  { id: 'porte', label: 'Porte-à-porte', cost: 1, who: 'candidat', desc: 'Mobiliser les militants sur le terrain. Adhésions et image locale.' },
  { id: 'conf', label: 'Conférence de presse', cost: 1, who: 'candidat', target: 'stance', desc: 'Annoncer une mesure sur un thème. Pas de questions pièges.' },
  { id: 'dossier', label: 'Travailler un dossier', cost: 1, who: 'any', target: 'theme', desc: 'Bosser un sujet avec des experts. Compétence et crédibilité.' },
  { id: 'dejeuner', label: 'Déjeuner discret', cost: 1, who: 'any', target: 'pol', desc: 'Rencontrer quelqu\'un en tête-à-tête. Tu apprends à le connaître (loyauté, ambition) et tu soignes ton réseau.' },
  { id: 'debaucher', label: 'Débaucher', cost: 1, who: 'candidat', target: 'pol', desc: 'Tenter de faire venir une personnalité d\'un autre parti chez toi.' },
  { id: 'attaque', label: 'Attaquer un rival', cost: 1, who: 'any', target: 'pol', desc: 'Communiqué et éléments de langage contre un adversaire. Risqué.' },
  { id: 'attaque_media', label: 'S\'en prendre à un média', cost: 1, who: 'any', target: 'media', desc: 'Dénoncer un média. Ta base adore, mais la rédaction s\'en souviendra (enquêtes, interviews plus dures).' },
  { id: 'fonds', label: 'Lever des fonds', cost: 1, who: 'candidat', desc: 'Dîners de donateurs et appels aux dons.' },
  { id: 'sondage', label: 'Sondage interne', cost: 0, money: 0.04, who: 'candidat', desc: 'Commander un sondage détaillé par catégorie d\'électeurs.' },
  { id: 'repos', label: 'Se reposer', cost: 1, who: 'any', desc: 'Récupérer. La fatigue te rend moins bon en interview et en débat.' },
  { id: 'prep_debat', label: 'Préparer un débat', cost: 1, who: 'candidat', desc: 'Séance avec des sparring-partners. Bonus au prochain débat (jusqu\'à 3 séances).' },
  { id: 'declarer', label: 'Déclarer sa candidature', cost: 0, who: 'candidat', desc: 'Entrer officiellement dans la course à la présidentielle.' },
  { id: 'retirer', label: 'Retirer sa candidature', cost: 0, who: 'candidat', target: 'pol', desc: 'Abandonner la course et soutenir quelqu\'un.' },
  { id: 'allocution', label: 'Allocution télévisée', cost: 1, who: 'chef', target: 'stance', desc: 'Parler seul·e face caméra, depuis ton bureau : s\'adresser à la nation sur un sujet.' },
  { id: 'entretien_pres', label: 'Grand entretien présidentiel', cost: 1, who: 'chef', target: 'entretien', desc: 'Deux journalistes t\'interrogent en direct : 10 à 15 questions sur ton bilan, tes lois, tes promesses et ce qui se passe dans le monde.' },
  { id: 'deplacement', label: 'Déplacement de terrain', cost: 1, who: 'chef', target: 'region', desc: 'Visiter une région, une usine, un hôpital.' },
  { id: 'syndicats', label: 'Recevoir les syndicats', cost: 1, who: 'chef', desc: 'Faire baisser la tension sociale.' },
  { id: 'sonder', label: 'Sonder un ministre', cost: 1, who: 'chef', target: 'pol', desc: 'Long tête-à-tête pour savoir à qui tu peux te fier.' },
  { id: 'visite', label: 'Visite d\'État', cost: 2, who: 'chef', target: 'country', desc: 'Améliorer les relations avec un pays. Contrats à la clé.' },
  { id: 'sanctions', label: 'Sanctions économiques', cost: 1, who: 'chef', target: 'country', desc: 'Punir un pays. Ça coûte aussi un peu à ton économie.' },
  { id: 'pleins_pouvoirs', label: 'Pleins pouvoirs (art. 16)', cost: 1, who: 'chef', desc: 'Tu gouvernes par décret, sans le Parlement. Énorme glissement autoritaire, colère dans la rue. Relance l\'action pour y renoncer.' },
  { id: 'dissoudre', label: 'Dissoudre l\'Assemblée', cost: 0, who: 'chef', desc: 'Législatives anticipées dans 5 semaines. Une fois par an maximum.' },
  { id: 'referendum', label: 'Référendum', cost: 2, who: 'chef', target: 'law', desc: 'Soumettre directement une loi au peuple.' },
  { id: 'observer', label: 'Rapport d\'observation', cost: 1, money: 0.05, who: 'any', target: 'pol', desc: 'Faire étudier un rival : sa tactique, ses forces, ses failles… et parfois ses secrets.' },
  { id: 'denoncer', label: 'Dénoncer un rival', cost: 1, who: 'any', target: 'pol', desc: 'Refiler discrètement le secret d\'un rival à un journaliste. Risque : qu\'on remonte jusqu\'à toi.' },
  { id: 'preparer_attaque', label: 'Préparer une attaque', cost: 1, who: 'candidat', target: 'pol', desc: 'Préparer un chiffre, une contradiction, une citation contre un adversaire. Bonus au prochain débat contre lui.' },
  { id: 'consulter', label: 'Recevoir un groupe d\'intérêt', cost: 1, who: 'any', target: 'lobby', desc: 'Écouter un syndicat, le patronat, les agriculteurs… Ça améliore la relation, mais tout est noté au registre public.' },
  { id: 'faveur', label: 'Encaisser une faveur', cost: 0, who: 'any', target: 'pol', desc: 'Quelqu\'un te doit un service : demande-lui un soutien public maintenant.' },
  { id: 'reconcilier', label: 'Se réconcilier', cost: 2, who: 'any', target: 'pol', desc: 'Un geste public envers un ennemi (hommage, poignée de main). Rare et puissant.' },
  { id: 'negocier_syndicats', label: 'Négocier avec les syndicats', cost: 1, who: 'chef', desc: 'Une vraie négociation : offres, contre-offres, et une ligne rouge cachée.' },
  { id: 'enqueter', label: 'Enquêter', cost: 1, who: 'journaliste', target: 'pol', desc: 'Creuser sur une personnalité. Une piste solide peut devenir un scoop.' },
  { id: 'scoop', label: 'Sortir un scoop', cost: 1, who: 'journaliste', target: 'pol', desc: 'Publier ce que tu as trouvé. Trop léger : procès en diffamation.' },
  { id: 'interview_pol', label: 'Décrocher une interview', cost: 1, who: 'journaliste', target: 'pol', desc: 'Interviewer une personnalité. Plus elle est connue, plus l\'audience monte.' },
  { id: 'edito', label: 'Écrire un édito', cost: 1, who: 'journaliste', desc: 'Donner ton avis. Ça fait de l\'audience, parfois au prix de la confiance.' },
  { id: 'factcheck', label: 'Fact-checker', cost: 1, who: 'journaliste', target: 'pol', desc: 'Vérifier les chiffres d\'une personnalité. Bon pour la confiance.' },
  { id: 'marche', label: 'Le marché du dimanche', cost: 1, who: 'any', desc: 'Serrer des mains, éviter les râleurs, ne pas rater la photo.' },
  { id: 'chantier', label: 'Lancer un grand chantier', cost: 2, who: 'chef', target: 'chantier', desc: 'TGV, métro, centrale, canal… Des années de travaux, des coûts qui dérapent, une inauguration parfois par ton successeur.' },
  { id: 'meeting_multi', label: 'Meeting dans plusieurs villes', cost: 3, money: 0.6, who: 'candidat', desc: 'Un meeting retransmis sur écrans géants dans dix villes à la fois. Très cher, effet spectaculaire.' },
  { id: 'motion_censure', label: 'Déposer une motion de censure', cost: 1, who: 'any', desc: 'Il faut 58 députés de ton camp. Si 289 députés la votent, le gouvernement tombe.' },
  { id: 'presenter', label: 'Présenter deux personnes', cost: 1, who: 'any', target: 'pol', desc: 'Mettre en relation un allié avec un autre de tes alliés. Une alliance qui te sert.' },
  { id: 'preparer_succession', label: 'Préparer ta succession', cost: 1, who: 'any', desc: 'Former un héritier dans ton parti. Sans ça, ton parti risque de se déchirer après toi.' },
  { id: 'transmettre_fief', label: 'Transmettre ta mairie', cost: 1, who: 'any', desc: 'Passer ta mairie à un proche, au risque d\'être accusé·e de népotisme.' },
  { id: 'sommet_joueurs', label: 'Sommet avec l\'autre joueur', cost: 1, who: 'chef', target: 'player', desc: 'Si vous dirigez deux pays : une négociation face à face sur le commerce et la défense.' },
  { id: 'defier', label: 'Défier en débat', cost: 0, who: 'any', target: 'player', desc: 'Défier l\'autre joueur en débat télévisé. Refuser lui coûtera en image.' },
  { id: 'defier_cand', label: 'Défier un candidat en débat', cost: 0, who: 'candidat', target: 'pol', desc: 'Lancer un défi à un autre candidat : s\'il accepte, débat dans deux jours sur LCI. Le favori refuse souvent… mais refuser lui coûte (la chaise vide).' },
  { id: 'accuser', label: 'Accuser de trahison', cost: 0, who: 'any', target: 'player', desc: 'Si tu penses que l\'autre joueur est le traître caché. Une seule fois.' },
  { id: 'p2_ia', label: 'Pousser une IA contre l\'autre joueur', cost: 1, money: 0.1, who: 'any', target: 'pol', desc: 'Convaincre un candidat géré par l\'ordinateur d\'attaquer l\'autre joueur.' },
  { id: 'p2_alliance', label: 'Proposer une alliance', cost: 0, who: 'any', target: 'player', desc: 'Proposer un pacte écrit à l\'autre joueur : on ne s\'attaque plus, désistements, Matignon, argent… Le jeu repère les trahisons.' },
  { id: 'p2_financer', label: 'Financer en secret', cost: 1, who: 'any', target: 'player', desc: 'Verser 0,5 M€ au parti de l\'autre joueur. Personne ne doit le savoir…' },
  { id: 'p2_destab', label: 'Opération de déstabilisation', cost: 2, who: 'any', target: 'player', desc: 'Faux comptes, fuites, rumeurs contre l\'autre joueur. Si ça se sait, c\'est un scandale.' },
];
// les actions de l'Agenda du président (mode Élysée)
ACTS.push(...(EL_ACT_DEFS as ActDef[]));

/** Une activité par jour (par défaut en solo) : impossible de tout dépenser le lundi. */
export function dailyOn(s: GameState, pl: Player) {
  return pl.alerts?.daily ?? s.players.length === 1;
}
export const actedToday = (s: GameState, pl: Player) => pl.flags.actDay === s.day;
/** Les rassemblements attirent plus de monde le week-end. */
export const isWeekend = (s: GameState) => [0, 6].includes(weekday(s));
/** Dépenser des créneaux : renvoie null si c'est bon, sinon la raison du refus. */
function spend(s: GameState, pl: Player, cost: number): string | null {
  if (pl.creneaux < cost) return 'Plus de créneaux cette semaine. Appuie sur Continuer.';
  if (cost > 0 && dailyOn(s, pl) && actedToday(s, pl)) return 'Une activité par jour : tu as déjà agi aujourd\'hui. Appuie sur Continuer pour passer à demain.';
  pl.creneaux -= cost;
  if (cost > 0) pl.flags.actDay = s.day;
  return null;
}

export function applyAction(s: GameState, pid: string, a: Action): ActResult {
  useRng(s);
  try {
    const r = doAction(s, playerById(s, pid), a);
    return r;
  } finally {
    saveRng(s);
  }
}

function doAction(s: GameState, pl: Player, a: Action): ActResult {
  const me = s.pols[pl.polId];
  const c = s.countries[pl.countryId];
  const party = pl.partyId ? s.parties[pl.partyId] : null;
  switch (a.t) {
    case 'read': {
      const m = pl.inbox.find((x) => x.id === a.msgId);
      if (m) {
        m.read = true;
        // ouvrir le message d'un débat ne l'annule pas : il reste à jouer (seule la soirée électorale se « lit »)
        if (m.kind === 'election' && !m.choices) m.resolved = m.resolved ?? 'lu';
      }
      return { ok: true, text: '' };
    }
    case 'choose': {
      const out = resolveChoice(s, pl, a.msgId, a.choice);
      return out ? { ok: true, text: out } : { ok: false, text: 'Pas assez de créneaux dans ton agenda cette semaine.' };
    }
    case 'interview': {
      const long = !!pl.flags['inv:' + a.mediaId];
      const candI = candidacyOf(s, me.id);
      const P0 = s.fr.pres;
      const officialPeriod = c.id === '250' && candI && s.day >= P0.listDay && s.day < P0.round1;
      if (officialPeriod) {
        const others = P0.candidates.filter((k) => k.status !== 'retire' && k.polId !== me.id);
        const avg = others.reduce((x, k) => x + (k.arcom ?? 0), 0) / Math.max(1, others.length);
        if ((candI!.arcom ?? 0) > avg * BALANCE.arcomTolerance + 30) return { ok: false, text: `L'Arcom veille : tu as déjà parlé ${Math.round(candI!.arcom ?? 0)} minutes, contre ${Math.round(avg)} en moyenne pour les autres candidats. Les chaînes ne peuvent plus t'inviter pour l'instant.` };
        candI!.arcom = (candI!.arcom ?? 0) + (long ? BALANCE.arcomLong : BALANCE.arcomInterview);
      }
      const cost = long ? 1 : 1;
      const sp = spend(s, pl, cost);
      if (sp) return { ok: false, text: sp };
      if (long) delete pl.flags['inv:' + a.mediaId];
      const r = resolveInterview(s, pl, a.mediaId, a.answers, long, a.perf);
      logPl(s, pl, r.headline);
      pl.lastAct = { day: s.day, id: 'interview:' + a.mediaId };
      return { ok: true, text: r.summary, data: r };
    }
    case 'social': {
      const used = (pl.flags['posts' + Math.floor(s.day / 7)] ?? 0) + 1;
      const spp = used > 3 ? spend(s, pl, 1) : null;
      if (spp) return { ok: false, text: 'Tu as déjà posté 3 fois cette semaine : ' + spp.charAt(0).toLowerCase() + spp.slice(1) };
      pl.flags['posts' + Math.floor(s.day / 7)] = used;
      const r = resolveSocial(s, pl, a.platform, a.theme, a.stance, a.tone);
      if (r.stats.viral) unlock(s, pl, 'viral');
      return { ok: true, text: r.text, data: r.stats };
    }
    case 'debate': {
      const m = pl.inbox.find((x) => x.kind === 'debate' && !x.resolved);
      const final = !!m?.ref?.p?.final;
      const format: string | undefined = m?.ref?.p?.format;
      const rivals = a.rivalId.split(',');
      // S-02 · face-à-face entre les deux joueurs : on attend les choix des deux
      const other = rivals.length === 1 ? s.players.find((o) => o.id !== pl.id && o.polId === rivals[0]) : undefined;
      if (other) {
        const key = pvpKey(s, me.id, other.polId);
        const slot = ((s.pvp ??= {})[key] ??= { day: s.day, final });
        slot[pl.id] = { picks: a.picks, opening: a.opening, closing: a.closing };
        const theirs = slot[other.id];
        if (!theirs) return { ok: true, text: `Tes réponses sont enregistrées. On attend ${s.pols[other.polId].name}…`, data: { pending: true } };
        const r = resolveDebate(s, pl, rivals, a.picks, final, { format, opening: a.opening, closing: a.closing, human: { pl: other, picks: theirs.picks, opening: theirs.opening, closing: theirs.closing } });
        slot.results = { [pl.id]: r, [other.id]: mirrorDebate(s, r, me.id) };
        for (const [who, res] of [[pl, r], [other, slot.results[other.id]]] as const) {
          const mm = who.inbox.find((x) => x.kind === 'debate' && !x.resolved);
          if (mm) {
            mm.resolved = 'joue';
            mm.read = true;
            mm.outcome = res.headline;
          }
        }
        return { ok: true, text: r.headline, data: r };
      }
      const r = resolveDebate(s, pl, rivals, a.picks, final, { format, opening: a.opening, closing: a.closing, perf: a.perf, punch: a.punch, interrupts: a.interrupts });
      bump(pl, 'debats');
      if (Object.entries(r.verdict).sort((x, y) => y[1] - x[1])[0]?.[0] === me.id) {
        bump(pl, 'debatsGagnes');
        unlock(s, pl, 'debat_gagne');
      }
      if (m) {
        m.resolved = 'joue';
        m.read = true;
        m.outcome = r.headline;
      }
      return { ok: true, text: r.headline, data: r };
    }
    case 'chat': {
      s.chat.push({ day: s.day, from: pl.id, text: a.text.slice(0, 500), t: Date.now() });
      if (s.chat.length > 200) s.chat.shift();
      return { ok: true, text: '' };
    }
    case 'ready': {
      pl.ready = a.ready;
      return { ok: true, text: '' };
    }
    case 'elysee':
      if (a.step !== 'investiture' && a.step !== 'feuille' && a.step !== 'conseil' && a.step !== 'renvoi' && a.step !== 'lu') return elysee2Action(s, pl, a.step, a.msgId, a.data);
      if (a.step === 'lu') {
        // « lu » sur une scène à jouer : on la joue avec les choix par défaut, pour ne jamais la laisser en suspens
        const tpl = pl.inbox.find((x) => x.id === a.msgId)?.ref?.tpl;
        const step2 = tpl === '_rdv' ? 'rdv' : tpl === '_crise' ? 'crise' : tpl === '_pmchoix' ? 'pmchoix' : tpl === '_transition' ? 'transition' : '';
        if (step2) return elysee2Action(s, pl, step2, a.msgId, {});
      }
      return elyseeAction(s, pl, a.step, a.msgId, a.data);
    case 'reforme':
      return reformeAction(s, pl, a.id, a.conc, a.ordo);
    case 'matignon':
      return matignonAction(s, pl, a.msgId, a.data);
    case 'debate_skip': {
      // ne pas aller au débat : la chaise vide, ça se paie
      const m = pl.inbox.find((x) => x.kind === 'debate' && !x.resolved);
      if (!m) return { ok: false, text: 'Aucun débat prévu.' };
      const final = !!m.ref?.p?.final;
      m.resolved = 'absent';
      m.read = true;
      m.outcome = 'Tu ne t\'es pas présenté·e : la chaise vide.';
      const cd = candidacyOf(s, me.id);
      if (cd) cd.momentum -= final ? 0.03 : 0.012;
      nudge(me, { cred: final ? -3 : -1, noto: 0.5 });
      addNews(s, c.id, `${me.name} sèche le débat : la chaise vide`, 'campagne', 'BFMTV');
      return { ok: true, text: 'Tu ne vas pas au débat. Les commentateurs parlent de la chaise vide : ça te coûte un peu.' };
    }
    case 'where': {
      pl.where = { label: String(a.label ?? '').slice(0, 60), t: Date.now() };
      return { ok: true, text: '' };
    }
    case 'style': {
      const before = normAvatar(me.avatar, me.gender);
      const next = { ...normAvatar(a.avatar, me.gender), skin: before.skin, face: before.face };
      let text = 'Ton style est mis à jour.';
      if (next.outfit !== before.outfit) {
        if (before.outfitSince !== undefined && s.day - before.outfitSince < 21) {
          nudge(me, { cred: -1.5 });
          text = 'Encore un changement de look en moins de trois semaines : on te trouve un peu girouette (crédibilité −1,5).';
        } else text = `Nouveau look : ${OUTFIT_BY_ID[next.outfit!]?.name.toLowerCase()}.`;
        next.outfitSince = s.day;
        if (me.notoriete > 40) addNews(s, c.id, `${me.name} change de style : ${OUTFIT_BY_ID[next.outfit!]?.name.toLowerCase()}`, 'media');
      }
      me.avatar = next;
      return { ok: true, text };
    }
    case 'inter': {
      // une visite officielle ou une collecte prennent l'activité du jour (seulement si elles ont lieu) ; parlementer, non
      const needs = a.op === 'visite' || a.op === 'collecte';
      if (needs) {
        if (pl.creneaux < 1) return { ok: false, text: 'Plus de créneaux cette semaine. Appuie sur Continuer.' };
        if (dailyOn(s, pl) && actedToday(s, pl)) return { ok: false, text: 'Une activité par jour : tu as déjà agi aujourd\'hui. Appuie sur Continuer pour passer à demain.' };
      }
      const ri = interAction(s, pl, a);
      if (needs && (ri as any).data?.costs) spend(s, pl, 1);
      return ri;
    }
    case 'primaire': {
      // lancer la primaire prend l'activité du jour ; parlementer et débattre, non
      if (a.op === 'lancer') {
        const ok = primairePossible(s, pl);
        if (!ok.ok) return { ok: false, text: ok.why! };
        const sp = spend(s, pl, 1);
        if (sp) return { ok: false, text: sp };
      }
      return primaireAction(s, pl, a);
    }
    case 'alerts': {
      pl.alerts = { ...a.alerts };
      return { ok: true, text: 'Alertes mises à jour.' };
    }
    case 'program': {
      if (!party) return { ok: false, text: 'Pas de parti.' };
      party.program = party.program ?? [];
      if (a.add && !party.program.includes(a.measure)) party.program.push(a.measure);
      if (!a.add) party.program = party.program.filter((m) => m !== a.measure);
      return { ok: true, text: '' };
    }
    case 'budget': {
      const g = s.govs[c.id];
      if (!g || !isHeadOfState(s, pl)) return { ok: false, text: 'Tu ne diriges pas le pays.' };
      if (cohabPM(s, c.id) && cohabPM(s, c.id)!.id !== pl.id) return { ok: false, text: 'Cohabitation : c\'est ton Premier ministre (l\'autre joueur) qui fait le budget.' };
      if (pl.elysee?.cohab && pl.elysee.stage === 'ok') return { ok: false, text: 'Cohabitation : c\'est le gouvernement de Matignon qui fait le budget.' };
      const before = g.budget.taxes ?? { ...TAX_BASE };
      const prevB = { ...g.budget };
      g.budget = { ...g.budget, ...a.budget };
      // 2A-32 : supprimer une niche fâche ceux qui en profitent
      for (const n of NICHES) if (g.budget.niches?.[n.id] && !prevB.niches?.[n.id]) {
        nudge(me, { seg: n.seg });
        addNews(s, c.id, `Budget : suppression du ${n.name.toLowerCase()}`, 'eco', 'Les Échos', 'neg');
      }
      // 2A-33 : les contrôleurs du fisc rapportent quelques mois plus tard
      const df = (g.budget.fraude ?? 0) - (prevB.fraude ?? 0);
      if (df > 0) (s.delayed ??= []).push({ day: s.day + 180, countryId: c.id, label: 'la lutte contre la fraude fiscale', fx: { deficit: -0.07 * df } });
      // 2L-03 : le Livret A
      const dl = (g.budget.livretA ?? 2.4) - (prevB.livretA ?? 2.4);
      if (dl) nudge(me, { seg: { retraites: dl * 1.5, employes: dl * 0.5 } });
      const ups = Object.entries(g.budget).reduce((x: number, [k, y]) => x + (k === 'taxes' ? 0 : Math.abs(y as number)), 0);
      if (ups > 10) nudge(me, { cred: -1 });
      if (g.budget.taxes) {
        const seg = taxSegments(before, g.budget.taxes);
        nudge(me, { seg: Object.fromEntries(Object.entries(seg).map(([k, v]) => [k, v * buriedNews(s)])) });
        lobbiesOnTaxes(s, pl, before as any, g.budget.taxes as any);
        if (Object.values(seg).some((v) => Math.abs(v) > 0.5)) microTrottoir(s, pl, 'les impôts', seg);
        const up = TAX_LINES.filter((l) => g.budget.taxes![l.k] > before[l.k]).map((l) => l.name);
        const down = TAX_LINES.filter((l) => g.budget.taxes![l.k] < before[l.k]).map((l) => l.name);
        if (up.length) addNews(s, c.id, `Budget : hausse de ${up.join(', ').toLowerCase()}`, 'eco', 'Les Échos', 'neg');
        if (down.length) addNews(s, c.id, `Budget : baisse de ${down.join(', ').toLowerCase()}`, 'eco', 'Les Échos', 'pos');
      }
      return { ok: true, text: 'Budget mis à jour. Les effets se feront sentir mois après mois.' };
    }
    case 'appoint': {
      const g = s.govs[c.id];
      if (!g || !isHeadOfState(s, pl)) return { ok: false, text: 'Tu ne diriges pas le pays.' };
      const pmP = cohabPM(s, c.id);
      if (pmP && pmP.id === pl.id && (DOMAINE_RESERVE.includes(a.portfolio) || a.portfolio === 'Premier ministre')) return { ok: false, text: 'Cohabitation : la Défense et les Affaires étrangères sont le domaine réservé du président.' };
      if (pmP && pmP.id !== pl.id && !DOMAINE_RESERVE.includes(a.portfolio)) return { ok: false, text: 'Cohabitation : tu ne peux nommer que les ministres de ton domaine réservé (Armées, Affaires étrangères).' };
      if (!pmP && pl.elysee?.cohab && pl.elysee.stage === 'ok' && !DOMAINE_RESERVE.includes(a.portfolio)) return { ok: false, text: 'Cohabitation : le gouvernement est celui de Matignon. Tu ne nommes que les ministres de ton domaine réservé (Armées, Affaires étrangères). Pour en sortir, il faut dissoudre l\'Assemblée.' };
      const p = s.pols[a.polId];
      if (!p) return { ok: false, text: '' };
      const elCost = elyseeAppointCost(s, pl, a.portfolio);
      if (a.portfolio === 'Premier ministre' && elCost && (pl.elysee?.capital ?? 0) < elCost) return { ok: false, text: `Changer de Premier ministre coûte ${elCost} de capital politique. Tu n'en as que ${Math.round(pl.elysee?.capital ?? 0)}.` };
      if (a.portfolio === 'Premier ministre') {
        if (g.pmId) s.pols[g.pmId].role = 'Ancien Premier ministre';
        g.pmId = p.id;
        c.hog = p.id;
        p.role = 'Premier ministre';
      } else {
        const m = g.ministers.find((x) => x.portfolio === a.portfolio);
        if (m) {
          s.pols[m.polId].role = 'Ancien·ne ministre';
          m.polId = p.id;
        } else g.ministers.push({ portfolio: a.portfolio, polId: p.id });
        p.role = `Ministre (${a.portfolio})`;
      }
      g.ministers = g.ministers.filter((m) => m.polId !== g.pmId);
      onAppoint(s, pl, p.id);
      if (p.partyId && p.partyId !== me.partyId) addNews(s, c.id, `Ouverture : ${p.name} (${s.parties[p.partyId]?.short}) entre au gouvernement`, 'gouvernement');
      else addNews(s, c.id, `Remaniement : ${p.name} nommé·e ${a.portfolio === 'Premier ministre' ? 'Premier ministre' : 'ministre (' + a.portfolio + ')'}`, 'gouvernement');
      return { ok: true, text: `${p.name} est nommé·e.` + elyseeOnAppoint(s, pl, a.portfolio) };
    }
    case 'law': {
      const g = s.govs[c.id];
      if (!g || !isHeadOfState(s, pl)) return { ok: false, text: 'Tu ne diriges pas le pays.' };
      if (g.laws.some((l) => l.id === a.lawId && l.status === 'adoptee') && a.lawId !== 'loi_finances') return { ok: false, text: 'Cette loi est déjà adoptée.' };
      if (a.use493 && c.id === '250' && !can493(s, g, a.lawId)) return { ok: false, text: 'Le 49.3 a déjà servi sur un autre texte pendant cette session parlementaire (octobre à juin). Il reste utilisable pour le budget.' };
      const pmL = cohabPM(s, c.id);
      if (pmL && pmL.id !== pl.id) return { ok: false, text: 'Cohabitation : c\'est le gouvernement de ton Premier ministre (l\'autre joueur) qui présente les lois. Il te reste le référendum et la dissolution.' };
      if (!pmL && pl.elysee?.cohab && pl.elysee.stage === 'ok') return { ok: false, text: 'Cohabitation : c\'est le gouvernement de Matignon qui présente les lois. Il te reste les réserves, le référendum et la dissolution.' };
      const rfb = reformLawBlock(s, pl, a.lawId);
      if (rfb) return { ok: false, text: rfb };
      const b493 = a.use493 ? elyseeBlock493(s, pl) : null;
      if (b493) return { ok: false, text: b493 };
      const sp = spend(s, pl, 1);
      if (sp) return { ok: false, text: sp };
      const r = proposeLaw(s, pl, a.lawId, a.use493, a.param, a.deals);
      const elTxt = a.lawId !== 'loi_finances' ? elyseeOnLaw(s, pl, !!a.use493, r.ok, lawWithParam2(LAWS_BY_ID2[a.lawId], a.param).name) : '';
      if (r.ok && a.lawId === 'mandat_illimite' && c.id === '250') {
        const cand = s.fr.pres.candidates.find((k) => k.polId === me.id);
        if (cand) cand.status = 'declare';
        else s.fr.pres.candidates.push({ polId: me.id, partyId: me.partyId ?? 'fr_re', status: 'declare', bias: -0.5, momentum: 0, parrainages: 0, promesses: 800, validated: false });
        addNews(s, '250', `${me.name} pourra se représenter : la limite de mandats est supprimée`, 'institutions', 'Le Monde', 'neg');
      }
      if (r.ok) {
        const law = lawWithParam2(LAWS_BY_ID2[a.lawId], a.param);
        lobbiesOnLaw(s, pl, a.lawId);
        currentsReact(s, pl, law.ideo);
        bump(pl, 'lois');
        if (a.lawId !== 'loi_finances') microTrottoir(s, pl, `la loi « ${law.name} »`, Object.fromEntries(Object.entries(law.fx.seg ?? {}).map(([k, v]) => [k, (v as number) / 3])));
      }
      const rebels = r.an?.byGroup ? rebelsOf(s, c, r.an.byGroup) : [];
      return { ok: r.ok, text: r.text + (rebels.length ? `\nParmi les frondeurs : ${rebels.join(', ')}.` : '') + elTxt, data: r };
    }
    case 'act': {
      const r = doAct(s, pl, a.act, a.target, a.extra);
      if (r.ok) {
        pl.lastAct = { day: s.day, id: a.act };
        elyseeOnAct(s, pl, a.act);
      }
      return r;
    }
    case 'strategy': {
      if (pl.strategy && (pl.flags.stratDay ?? -999) > s.day - 30 && (pl.strategy.ligne !== a.strategy.ligne || pl.strategy.ton !== a.strategy.ton)) nudge(me, { cred: -1.5 });
      pl.flags.stratDay = s.day;
      pl.strategy = { ...a.strategy };
      return { ok: true, text: 'Nouvelle stratégie de campagne. Les effets se font sentir chaque semaine.' };
    }
    case 'staff': {
      const txt = a.hire ? hireStaff(s, pl, a.hire) : a.fire ? fireStaff(s, pl, a.fire) : '';
      return { ok: true, text: txt };
    }
    case 'pack':
      return { ok: true, text: applyPack(s, a.pack) };
    case 'nego': {
      const r = negoStep(s, pl, a.msgId, Math.round(clamp(a.offer, 0, 100)), a.tactic);
      return { ok: true, text: r.text, data: r };
    }
    case 'draft':
      return { ok: true, text: draftPick(s, pl, a.pick) };
    case 'dauphin': {
      // 2K-15 : sans succession préparée, le parti se déchire
      if (!pl.flags.succession && party) {
        party.members = Math.round(party.members * 0.75);
        party.cohesion = clamp(party.cohesion - 15, 0, 100);
        addNews(s, c.id, `Sans successeur préparé, ${party.short} se déchire`, 'politique', undefined, 'neg');
      }
      const heir = a.polId === 'enfant' ? childHeir(s, pl) : a.polId;
      return { ok: true, text: passToHeir(s, pl, heir) };
    }
    case 'reconversion': {
      pl.gameOver = undefined;
      if (a.role && a.role !== 'journaliste' && a.role !== 'politique') return { ok: true, text: 'Nouvelle vie : ' + makeRole(s, pl, a.role, a.target) };
      makeJournalist(s, pl, a.media);
      return { ok: true, text: 'Nouvelle vie : te voilà journaliste politique.' };
    }
    case 'role':
      return roleAct(s, pl, a.act, a.target);
    case 'prologue':
      return { ok: true, text: prologueStep(s, pl, a.choice) };
    case 'pace': {
      s.pace = clamp(a.pace, 0.5, 1.6);
      return { ok: true, text: 'Rythme des événements réglé.' };
    }
    case 'hours':
      return { ok: true, text: hoursStep(s, pl, a.msgId, a.choice) };
    case 'memoires': {
      if (pl.flags.memoires) return { ok: false, text: 'Tes mémoires sont déjà écrites.' };
      pl.flags.memoires = 1;
      if (a.choice === 'comptes') { for (const id of Object.keys(pl.grudges ?? {}).slice(0, 3)) nudge(s.pols[id], { symp: -3 }); pl.score += 10; return { ok: true, text: 'Un best-seller : tes anciens rivaux en prennent pour leur grade.' }; }
      if (a.choice === 'secrets') { for (const id of Object.keys(s.aiSecrets ?? {}).slice(0, 2)) nudge(s.pols[id], { cred: -4 }); pl.score += 15; return { ok: true, text: 'Tes révélations font scandale : plusieurs carrières vacillent.' }; }
      pl.score += 5;
      return { ok: true, text: 'Des mémoires dignes, saluées par la critique.' };
    }
    case 'redemption': {
      if (!pl.gameOver) return { ok: false, text: '' };
      pl.gameOver = undefined;
      pl.flags.redemption = s.day + 540;
      nudge(me, { noto: -25, cred: -15, symp: -10 });
      me.role = 'Ancien·ne responsable politique';
      for (const k of s.fr.pres.candidates) if (k.polId === me.id) k.status = 'retire';
      return { ok: true, text: 'La longue remontée commence : excuses, terrain, un livre… Tu ne pourras pas te présenter avant un an et demi.' };
    }
    case 'seen': {
      markSeen(s, pl);
      return { ok: true, text: '' };
    }
    case 'pacte': {
      if (!a.clauses.length) return { ok: false, text: 'Choisis au moins une clause.' };
      return { ok: true, text: proposePact(s, pl, a.clauses, clamp(a.days, 14, 2000), !!a.secret) };
    }
  }
  return { ok: false, text: 'Action inconnue.' };
}

function doAct(s: GameState, pl: Player, act: string, target?: string, extra?: any): ActResult {
  const def = ACTS.find((x) => x.id === act);
  if (!def) return { ok: false, text: 'Action inconnue.' };
  const me = s.pols[pl.polId];
  const c = s.countries[pl.countryId];
  const party = pl.partyId ? s.parties[pl.partyId] : null;
  const cand = candidacyOf(s, me.id);
  if (def.money && party && party.treasury < def.money) return { ok: false, text: `Pas assez d'argent (il faut ${def.money} M€).` };
  if (act === 'entretien_pres') {
    const ok = entretienPossible(s, pl);
    if (!ok.ok) return { ok: false, text: ok.text };
  }
  if (EL_ACTS[act] && !pl.elysee) return { ok: false, text: 'Réservé au président de la République.' };
  const sp = spend(s, pl, def.cost);
  if (sp) return { ok: false, text: sp };
  if (EL_ACTS[act]) {
    const r = EL_ACTS[act](s, pl, target, extra);
    if (!r.ok) pl.creneaux += def.cost; // rien n'a eu lieu : le créneau est rendu
    return r;
  }
  if (def.money && party) party.treasury = Math.round((party.treasury - def.money) * 1000) / 1000;
  (pl.stats2 ??= {})['act_' + act] = (pl.stats2['act_' + act] ?? 0) + 1;
  const adapted = pl.flags['adapt_' + act] ? 0.85 : 1;
  // la fatigue a été retirée du jeu : les actions ne fatiguent plus
  const fatigue = (_n: number) => (me.fatigue = 0);
  const P = s.fr.pres;
  switch (act) {
    case 'meeting': {
      const city = target ?? 'Lyon';
      const cityDept = CITY_DEPT[city] ?? communeByName(city)?.dept; // 2R-06 : toutes les vraies communes
      if (cityDept) (pl.visits ??= {})[cityDept] = (pl.visits[cityDept] ?? 0) + 2;
      const crowd = Math.round((300 + me.notoriete * 60 + (cand ? pollOf(s, me.id) * 300 : 0)) * R.range(0.6, 1.4) * (isWeekend(s) ? 1.6 : 1));
      const score = typeof extra?.score === 'number' ? clamp(extra.score, 0, 1) : null;
      const good = score !== null ? score >= 0.55 || R.chance(score * 0.4) : R.chance(0.35 + me.stats.charisme / 200 + staffBonus(pl, 'plume') * 0.08);
      if (score !== null && score >= 0.99) unlock(s, pl, 'meeting_100');
      if (score !== null && score >= 0.8) {
        nudge(me, { noto: 1.5, symp: 1 });
        if (extra?.slogan) addPost(s, me.name, '@' + me.name.toLowerCase().replace(/[^a-z]/g, ''), 'x', `« ${extra.slogan} » 🔥 Merci ${target ?? 'Lyon'} !`, Math.round(1000 + me.notoriete * 300));
      }
      const wk = isWeekend(s) ? 1.3 : 1; // le week-end, la place est pleine : l'effet est plus fort
      nudge(me, { noto: 1.5 * wk, symp: good ? 1.5 * wk : 0, seg: { ouvriers: good ? wk : 0, employes: good ? wk : 0, retraites: 0.5 * wk } });
      if (cand) cand.momentum += (good ? 0.02 : 0.004) * adapted * wk;
      if (party) party.members += Math.round(crowd * 0.04);
      if (cand) {
        cand.spent = (cand.spent ?? 0) + BALANCE.coutMeeting;
        cand.enthusiasm = clamp((cand.enthusiasm ?? 50) + (good ? 4 : 1.5), 0, 100);
      }
      fatigue(10);
      addNews(s, c.id, `Meeting de ${me.name} à ${city} : ${crowd.toLocaleString('fr-FR')} personnes`, 'campagne', undefined, good ? 'pos' : 'neu');
      return { ok: true, text: `${crowd.toLocaleString('fr-FR')} personnes à ${city}. ${good ? (score !== null && score >= 0.8 ? 'Triomphe : la salle scande ton nom.' : 'Discours électrique, la salle est debout.') : 'Meeting correct, sans plus.'}` };
    }
    case 'maires': {
      const gain = Math.round((8 + me.stats.charisme * 0.25 + me.stats.reseau * 0.2 + (cand ? pollOf(s, me.id) * 1.2 : 0)) * R.range(0.7, 1.3));
      if (cand) {
        cand.promesses += gain;
        cand.spent = (cand.spent ?? 0) + BALANCE.coutTournee;
      } else pl.flags.promesses = (pl.flags.promesses ?? 0) + gain;
      pl.flags.depts = (pl.flags.depts ?? 0) + R.int(2, 4);
      nudge(me, { seg: { agriculteurs: 1.5, retraites: 1 } });
      fatigue(8);
      const exp = cand ? Math.round(expectedParrainages(s, cand)) : 0;
      return { ok: true, text: `${gain} maires te promettent leur signature.${cand ? ` Estimation finale : environ ${exp} parrainages.` : ' (Déclare ta candidature pour qu\'elles comptent.)'}` };
    }
    case 'porte': {
      // joué en 3D : la tournée (0 à 1) décide ; sinon, un peu de hasard
      const ps = typeof extra?.score === 'number' ? clamp(extra.score, 0, 1) : null;
      const n = Math.round((50 + (party?.members ?? 100) * 0.01 * (ps !== null ? 0.5 + ps : R.range(0.5, 1.5))) * (isWeekend(s) ? 1.3 : 1));
      if (party) party.members += n;
      const k = ps !== null ? 0.5 + ps : 1;
      nudge(me, { seg: { employes: 0.8 * k, ouvriers: 0.6 * k, precaires: 0.6 * k }, noto: 0.3, symp: ps !== null ? ps * 1.5 - 0.3 : 0 });
      fatigue(4);
      return { ok: true, text: `Tes militants frappent à ${(n * 40).toLocaleString('fr-FR')} portes. +${n} adhérents.` };
    }
    case 'conf':
    case 'allocution': {
      const th = THEME_BY_ID[target ?? 'pouvoir_achat'];
      const ex = typeof extra === 'object' && extra ? extra : { stance: extra };
      const st = th.stances.find((x) => x.id === ex.stance) ?? th.stances[0];
      const seg: Record<string, number> = {};
      // 2F-01 / 2F-02 : un discours bien écrit ou une conférence bien menée porte davantage
      const speech = typeof ex.score === 'number' ? 0.6 + ex.score * 0.8 : 1;
      if (ex.rel) for (const [mid, d] of Object.entries(ex.rel as Record<string, number>)) pl.flags['rel_' + mid] = (pl.flags['rel_' + mid] ?? 0) + d;
      const k = (act === 'allocution' ? 2.2 : 1.4) * (1 + staffBonus(pl, 'plume') * 0.25) * speech * expoFactor(pl);
      for (const sg of SEGMENTS) seg[sg.id] = clamp((1 - 2.6 * dist(sg.ideo, st.ideo)) * k, -3, 3);
      nudge(me, { seg, noto: 0.8 });
      currentsReact(s, pl, st.ideo, 0.5);
      if (act === 'allocution') microTrottoir(s, pl, `l'allocution sur ${th.name.toLowerCase()}`, seg);
      // ton profil se construit avec tes annonces : on ne te reproche que les vrais revirements
      const co = coherence(s, pl, me, th.id, st.id, st.ideo);
      if (co.cred) nudge(me, { cred: co.cred });
      rememberPosition(s, pl, me, th.id, st.id, st.ideo, co.kind);
      if (act === 'allocution') {
        const tot = Object.values(seg).reduce((x, y) => x + y, 0);
        c.approval = clamp(c.approval + tot * 0.12 + (me.stats.eloquence - 60) / 40, 1, 97);
      }
      fatigue(3);
      addNews(s, c.id, `${me.name} : « ${st.quote} »`, act === 'allocution' ? 'gouvernement' : 'campagne', act === 'allocution' ? 'TF1' : undefined);
      return { ok: true, text: `Ton annonce « ${st.quote} » fait les titres.${co.kind === 'volte' || co.kind === 'oppose' ? ' ' + co.note : ''}` };
    }
    case 'dossier': {
      const th = THEME_BY_ID[target ?? 'dette'];
      me.stats.competence = clamp(me.stats.competence + 1.5, 0, 99);
      nudge(me, { cred: 1.5 });
      pl.flags['dossier:' + th.id] = (pl.flags['dossier:' + th.id] ?? 0) + 1;
      return { ok: true, text: `Tu maîtrises mieux le dossier « ${th.name} ». Compétence +1,5.` };
    }
    case 'dejeuner': {
      const p = s.pols[target ?? ''];
      if (!p) return { ok: false, text: 'Personne choisie.' };
      onLunch(s, pl, p.id);
      pl.knowledge[p.id] = clamp((pl.knowledge[p.id] ?? 20) + 30, 0, 100);
      me.stats.reseau = clamp(me.stats.reseau + 1, 0, 99);
      return { ok: true, text: `Déjeuner avec ${p.name}. Tu cernes mieux le personnage : ambition ${p.stats.ambition}, loyauté envers son camp ${p.stats.loyaute}, imprévisibilité ${p.stats.imprevisibilite}.` };
    }
    case 'sonder': {
      const p = s.pols[target ?? ''];
      if (!p) return { ok: false, text: '' };
      pl.knowledge[p.id] = clamp((pl.knowledge[p.id] ?? 20) + 45, 0, 100);
      return { ok: true, text: `Après deux heures avec ${p.name}, tu en sais plus : loyauté ${p.stats.loyaute}, ambition ${p.stats.ambition}, imprévisibilité ${p.stats.imprevisibilite}.` };
    }
    case 'debaucher': {
      { const tp = s.pols[target ?? '']; const oth = s.players.find((o) => o.id !== pl.id); if (tp && oth?.partyId && tp.partyId === oth.partyId) for (const pact of s.pacts ?? []) if (pact.status === 'actif' && pact.clauses.includes('nodebauche')) betray(s, pact, pl.id, 'il/elle a tenté de débaucher un élu de son partenaire'); }
      const p = s.pols[target ?? ''];
      if (!p || !party) return { ok: false, text: 'Il te faut un parti.' };
      if (p.partyId === party.id) return { ok: false, text: 'Cette personne est déjà dans ton parti.' };
      if (p.playerId) return { ok: false, text: 'Impossible : c\'est un joueur.' };
      const fromParty = p.partyId ? s.parties[p.partyId] : null;
      const d = dist(p.ideo, party.ideo);
      const leader = fromParty?.leaderId === p.id;
      let chance = 0.35 - d * 0.9 + (p.stats.ambition - p.stats.loyaute) / 150 + (me.stats.charisme - 50) / 200 + (pl.knowledge[p.id] ?? 0) / 400 + (cand ? pollOf(s, me.id) / 100 : 0) - (leader ? 0.5 : 0) - (p.real && p.notoriete > 80 ? 0.15 : 0);
      if (me.traits.includes('opportuniste') || me.traits.includes('rassembleur')) chance += 0.08;
      chance = clamp(chance, 0.02, 0.75);
      if (R.chance(chance)) {
        p.partyId = party.id;
        p.role = `Rallié·e à ${party.short}`;
        party.elus += 20 + Math.round(p.notoriete / 3);
        nudge(me, { noto: 2, cred: 1 });
        if (fromParty) fromParty.cohesion = clamp(fromParty.cohesion - 6, 0, 100);
        pl.flags.debauches = (pl.flags.debauches ?? 0) + 1;
        const o = pl.objectives.find((x) => x.id === 'debauche');
        if (o && (pl.flags.debauches ?? 0) >= 3) o.done = true;
        if (p.mandates.includes('depute') && c.chambers[0]) {
          const from = c.chambers[0].groups.find((g) => g.partyIds.includes(fromParty?.id ?? '') && g.seats > 0);
          let to = c.chambers[0].groups.find((g) => g.partyIds.includes(party.id));
          if (!to) {
            to = { id: party.id, name: party.name, short: party.short, color: party.color, seats: 0, ideo: { ...party.ideo }, partyIds: [party.id] };
            c.chambers[0].groups.push(to);
          }
          if (from) {
            from.seats--;
            to.seats++;
          }
        }
        addNews(s, c.id, `Coup de tonnerre : ${p.name} quitte ${fromParty?.short ?? 'son camp'} pour rejoindre ${party.short}`, 'politique', undefined, 'pos');
        return { ok: true, text: `${p.name} accepte de te rejoindre ! (chances estimées : ${Math.round(chance * 100)} %)` };
      }
      if (R.chance(0.35)) {
        addNews(s, c.id, `${p.name} révèle avoir été approché·e par ${me.name} et refuse`, 'politique', undefined, 'neg');
        nudge(me, { cred: -1.5 });
        return { ok: true, text: `${p.name} refuse… et le fait savoir à la presse. (chances : ${Math.round(chance * 100)} %)` };
      }
      return { ok: true, text: `${p.name} décline poliment. (chances : ${Math.round(chance * 100)} %)` };
    }
    case 'attaque': {
      const p = s.pols[target ?? ''];
      if (!p) return { ok: false, text: '' };
      if (s.players.some((o) => o.id !== pl.id && o.polId === p.id)) {
        checkPacts(s, pl.id);
      traitorCheck(s, pl);
        traitorCheck(s, pl);
      }
      onAttack(s, pl, p.id);
      const ok = R.chance(0.3 + me.stats.eloquence / 200 - p.stats.eloquence / 300);
      const rc = candidacyOf(s, p.id);
      if (ok) {
        nudge(p, { symp: -2.5, cred: -1.5 });
        if (rc) rc.momentum -= 0.03;
        nudge(me, { noto: 1 });
        addNews(s, c.id, `${me.name} charge ${p.name} : « ${R.pick(['Une imposture', 'Un danger pour le pays', 'Le roi des volte-face', 'Un programme bidon', 'L\'homme/la femme du système'])} »`, 'campagne');
        return { ok: true, text: `L'attaque porte. ${p.name} est sur la défensive.` };
      }
      nudge(me, { symp: -2, cred: -1 });
      if (rc) rc.momentum += 0.01;
      return { ok: true, text: `${p.name} retourne l'attaque contre toi avec humour. Raté.` };
    }
    case 'observer':
      return { ok: true, text: observe(s, pl, target ?? '') };
    case 'chantier':
      return { ok: true, text: launchProject(s, pl, target ?? '') };
    case 'marche': {
      const sc = typeof extra?.score === 'number' ? clamp(extra.score, 0, 1) : R.next() * 0.6 + me.stats.charisme / 250;
      const wkm = isWeekend(s) ? 1.3 : 1; // le marché est plein le week-end
      nudge(me, { symp: (sc * 2.5 - 0.5) * (sc > 0.2 ? wkm : 1), noto: 0.6 * wkm, seg: { retraites: sc * wkm, employes: sc * 0.6 * wkm } });
      fatigue(4);
      return { ok: true, text: sc > 0.7 ? 'Un marché parfait : poignées de main, sourires, et la bonne photo.' : sc > 0.4 ? 'Un marché sympathique.' : 'Un râleur t\'a coincé·e devant les caméras.' };
    }
    case 'meeting_multi': {
      const good = R.chance(0.55 + me.stats.charisme / 250 + (isWeekend(s) ? 0.1 : 0));
      nudge(me, { noto: 4 * (isWeekend(s) ? 1.3 : 1), symp: good ? 2.5 : 0.5 });
      if (cand) { cand.momentum += good ? 0.04 : 0.01; cand.enthusiasm = clamp((cand.enthusiasm ?? 50) + 6, 0, 100); cand.spent = (cand.spent ?? 0) + 0.6; }
      fatigue(14);
      addNews(s, c.id, `Meeting géant de ${me.name}, retransmis dans dix villes`, 'campagne', undefined, good ? 'pos' : 'neu');
      return { ok: true, text: good ? 'Un show spectaculaire : des dizaines de milliers de personnes devant les écrans géants.' : 'Spectaculaire, mais la technique a eu des ratés.' };
    }
    case 'motion_censure':
      return { ok: true, text: motionCensure(s, pl) };
    case 'presenter':
      return { ok: true, text: introduce(s, pl, target ?? '') };
    case 'preparer_succession':
      pl.flags.succession = (pl.flags.succession ?? 0) + 1;
      return { ok: true, text: 'Tu formes la relève. Ton parti survivra mieux à ton départ.' };
    case 'transmettre_fief':
      return { ok: true, text: passFief(s, pl) };
    case 'denoncer': {
      const r = denounce(s, pl, target ?? '');
      if (s.players.some((o) => o.id !== pl.id && o.polId === target)) traitorCheck(s, pl);
      return { ok: true, text: r };
    }
    case 'preparer_attaque': {
      const p = s.pols[target ?? ''];
      if (!p) return { ok: false, text: 'Choisis un adversaire.' };
      pl.flags['atk_' + p.id] = Math.min(2, (pl.flags['atk_' + p.id] ?? 0) + 1);
      return { ok: true, text: `Attaque préparée contre ${p.name} (${pl.flags['atk_' + p.id]}/2) : un chiffre, une contradiction, une citation. Bonus au prochain débat face à lui.` };
    }
    case 'consulter':
      return { ok: true, text: consult(s, pl, target ?? '') };
    case 'faveur': {
      const p = s.pols[target ?? ''];
      if (!p) return { ok: false, text: '' };
      if ((pl.favors?.[p.id] ?? 0) < 1) return { ok: false, text: `${p.name} ne te doit rien.` };
      favor(pl, p.id, -1);
      nudge(me, { cred: 1, noto: 1 });
      if (cand) cand.momentum += p.notoriete / 2500;
      addNews(s, c.id, `${p.name} apporte son soutien à ${me.name}`, 'politique', undefined, 'pos');
      return { ok: true, text: `${p.name} paie sa dette : un soutien public qui tombe à pic.` };
    }
    case 'reconcilier': {
      const p = s.pols[target ?? ''];
      if (!p) return { ok: false, text: '' };
      if (relOf(s, pl, p.id) > -25) return { ok: false, text: 'Vous n\'êtes pas fâchés.' };
      if (R.chance(0.45 + me.stats.charisme / 300)) {
        addRel(s, pl, p.id, 50, 'Une réconciliation publique');
        if (pl.grudges?.[p.id]) delete pl.grudges[p.id];
        nudge(me, { symp: 2, cred: 2 });
        addNews(s, c.id, `Réconciliation spectaculaire entre ${me.name} et ${p.name}`, 'politique', 'Le Monde', 'pos');
        return { ok: true, text: 'Poignée de main historique. Vous tournez la page.' };
      }
      addRel(s, pl, p.id, 5, 'Une tentative de réconciliation');
      return { ok: true, text: `${p.name} refuse ta main tendue. Le geste est quand même remarqué.` };
    }
    case 'negocier_syndicats':
      openNego(s, pl, 'syndicats', 'L\'intersyndicale', 'les salaires et les conditions de travail');
      return { ok: true, text: 'La négociation t\'attend dans ta boîte de réception.' };
    case 'defier_cand':
      return defierCandidat(s, pl, target ?? '');
    case 'entretien_pres': {
      const ex = (typeof extra === 'object' && extra) || {};
      return resolvePresInterview(s, pl, Array.isArray(ex.items) ? ex.items : [], Array.isArray(ex.perf) ? ex.perf : []);
    }
    case 'defier': {
      const other = s.players.find((o) => o.id !== pl.id);
      if (!other) return { ok: false, text: '' };
      schedule(s, other, 'defi_debat', 0, { from: pl.id });
      return { ok: true, text: 'Défi lancé. L\'autre joueur doit répondre.' };
    }
    case 'accuser':
      return { ok: true, text: accuse(s, pl) };
    case 'sommet_joueurs': {
      const other = s.players.find((o) => o.id !== pl.id && isHeadOfState(s, o) && o.countryId !== pl.countryId);
      if (!other) { pl.creneaux += def.cost; return { ok: false, text: 'Il faut que l\'autre joueur dirige un autre pays.' }; }
      openNego(s, pl, 'default', s.countries[other.countryId].name, `un accord avec ${s.countries[other.countryId].name}`);
      openNego(s, other, 'default', c.name, `un accord avec ${c.name}`);
      addNews(s, c.id, `Sommet entre ${c.name} et ${s.countries[other.countryId].name}`, 'international');
      return { ok: true, text: 'Le sommet est ouvert : chacun négocie dans sa boîte de réception.' };
    }
    case 'p2_ia':
      return { ok: true, text: aiAgainstOther(s, pl, target ?? '') };
    case 'attaque_media': {
      const m = s.medias[target ?? ''];
      if (!m) return { ok: false, text: 'Choisis un média.' };
      pl.flags['rel_' + m.id] = (pl.flags['rel_' + m.id] ?? 0) - 15;
      if (cand) cand.enthusiasm = clamp((cand.enthusiasm ?? 50) + 3, 0, 100);
      nudge(me, { noto: 1, cred: -0.5, seg: { ouvriers: 0.6, precaires: 0.4, cadres: -0.6 } });
      addNews(s, c.id, `${me.name} s'en prend à ${m.name} : « ${R.pick(['Un média militant', 'Ils ne disent pas la vérité aux Français', 'Une rédaction aux ordres', 'Le parti des médias'])} »`, 'media');
      return { ok: true, text: `Ta base adore. ${m.name} ne va pas oublier (relation −15).` };
    }
    case 'fonds': {
      const amount = Math.round((0.03 + me.stats.reseau / 1200 + me.notoriete / 2000) * R.range(0.6, 1.5) * (1 + staffBonus(pl, 'tresorier') * 0.3) * 1000) / 1000;
      if (party) party.treasury = Math.round((party.treasury + amount) * 1000) / 1000;
      fatigue(3);
      if (R.chance(0.07 - staffBonus(pl, 'tresorier') * 0.03)) {
        me.skeletons.push({ id: 'sk' + s.idc++, kind: 'don', label: 'Un donateur lié à une affaire de blanchiment', severity: 3, exposed: false });
        return { ok: true, text: `+${amount} M€. Ton trésorier a un doute sur l'un des donateurs…` };
      }
      return { ok: true, text: `+${amount} M€ dans les caisses.` };
    }
    case 'sondage': {
      if (c.id !== '250') return { ok: true, text: 'Sondage commandé : ta popularité est de ' + Math.round(c.approval) + ' %.' };
      const { bySeg } = presShares(s);
      const lines = SEGMENTS.map((sg) => `• ${sg.name} : ${(bySeg[sg.id]?.[me.id] ?? 0).toFixed(1)} %`);
      sendMsg(s, pl, { kind: 'poll', from: pl.staff.conseiller, role: 'Institut (sondage interne)', subject: 'Ton sondage interne par catégorie', body: `Intentions de vote pour toi, par catégorie :\n${lines.join('\n')}\n\nPerçu·e comme : ${['eco', 'auth', 'souv', 'soc', 'env'].map((k) => `${k} ${Math.round((me.ideo as any)[k])}`).join(' · ')}`, read: false });
      return { ok: true, text: 'Les résultats détaillés sont dans ta boîte de réception.' };
    }
    case 'prep_debat': {
      pl.flags.debatePrep = Math.min(3, (pl.flags.debatePrep ?? 0) + 1);
      if (cand) cand.spent = (cand.spent ?? 0) + 0.03;
      me.stats.eloquence = clamp(me.stats.eloquence + 0.5, 0, 99);
      return { ok: true, text: `Séance de préparation n°${pl.flags.debatePrep} : tes réponses sont rodées. Bonus au prochain débat.` };
    }
    case 'repos': {
      fatigue(-35);
      return { ok: true, text: 'Tu coupes ton téléphone pour la journée.' };
    }
    case 'declarer': {
      if (c.id !== '250') return { ok: false, text: 'Pas d\'élection présidentielle prévue pour l\'instant dans ton pays.' };
      if ((pl.flags.redemption ?? 0) > s.day) {
        pl.creneaux += def.cost;
        return { ok: false, text: `Ta traversée du désert n'est pas finie : tu pourras revenir après le ${fmtDay(s, pl.flags.redemption!)}.` };
      }
      if ((pl.flags.ineligibleUntil ?? 0) > s.day) {
        pl.creneaux += def.cost;
        return { ok: false, text: `Tu es inéligible jusqu'au ${fmtDay(s, pl.flags.ineligibleUntil!)}.` };
      }
      if (s.day >= P.parrClose) return { ok: false, text: 'Trop tard : la date limite des parrainages est passée.' };
      let k = s.fr.pres.candidates.find((x) => x.polId === me.id);
      if (!k) {
        k = { polId: me.id, partyId: party?.id ?? '', status: 'declare', bias: -2, momentum: 0, parrainages: 0, promesses: 0, validated: false };
        s.fr.pres.candidates.push(k);
      }
      if (k.status !== 'retire') return { ok: false, text: 'Tu es déjà candidat·e.' };
      k.status = 'declare';
      k.partyId = party?.id ?? k.partyId;
      // tu avais perdu la primaire et promis de soutenir le vainqueur : c'est une trahison
      if (pl.flags.perdantPrimaire) {
        nudge(me, { cred: -10, symp: -5 });
        addNews(s, '250', `${me.name} trahit sa parole : candidat·e malgré sa défaite à la primaire`, 'politique', undefined, 'neg');
      }
      k.promesses += pl.flags.promesses ?? 0;
      pl.flags.promesses = 0;
      const rival = s.fr.pres.candidates.find((x) => x.polId !== me.id && x.status !== 'retire' && x.partyId === party?.id);
      nudge(me, { noto: 6 });
      k.momentum += 0.05;
      addNews(s, '250', `${me.name} se déclare candidat·e à l'élection présidentielle`, 'campagne', 'TF1', 'pos');
      if (rival) {
        const rp = s.pols[rival.polId];
        const mine = me.notoriete + me.credibilite + me.stats.reseau;
        const theirs = rp.notoriete + rp.credibilite + rp.stats.reseau + 20;
        if (R.chance(mine / (mine + theirs))) {
          withdraw(s, rival, me.id);
          addNews(s, '250', `Coup de théâtre : ${rp.name} se retire au profit de ${me.name}`, 'campagne', 'Le Monde');
          return { ok: true, text: `Candidature déclarée ! Après un bras de fer interne, ${rp.name} se retire et te soutient.` };
        }
        if (party) party.cohesion = clamp(party.cohesion - 20, 0, 100);
        addNews(s, '250', `Guerre des chefs : ${me.name} défie ${rp.name}, ${party?.short} au bord de l'implosion`, 'campagne', 'Le Figaro', 'neg');
        return { ok: true, text: `Candidature déclarée… mais ${rp.name} refuse de se retirer. Ton parti est coupé en deux.` };
      }
      return { ok: true, text: 'Candidature déclarée ! Il te faut maintenant 500 parrainages d\'ici le ' + fmtDay(s, P.parrClose) + '.' };
    }
    case 'retirer': {
      const k = candidacyOf(s, me.id);
      if (!k) return { ok: false, text: 'Tu n\'es pas candidat·e.' };
      withdraw(s, k, target);
      addNews(s, '250', `${me.name} retire sa candidature${target ? ' et soutient ' + s.pols[target].name : ''}`, 'campagne');
      return { ok: true, text: 'Candidature retirée.' };
    }
    case 'enqueter':
    case 'scoop':
    case 'interview_pol':
    case 'edito':
    case 'factcheck':
      if (!pl.journalist) {
        pl.creneaux += def.cost;
        return { ok: false, text: 'Réservé aux journalistes.' };
      }
      return { ok: true, text: journalistAct(s, pl, act, target) };
    case 'deplacement': {
      const rc = REGION_CODE[target ?? ''];
      if (rc) for (const d of DEPTS.filter((x) => x.region === rc)) (pl.visits ??= {})[d.code] = (pl.visits[d.code] ?? 0) + 1;
      const good = R.chance(0.55 + me.stats.charisme / 300);
      c.approval = clamp(c.approval + (good ? 1.2 : -0.8), 1, 97);
      nudge(me, { seg: { ouvriers: good ? 1 : -1, retraites: good ? 1 : 0 } });
      fatigue(6);
      return { ok: true, text: good ? `Bon accueil en ${target ?? 'région'}. Les images sont positives.` : `Tu te fais interpeller sévèrement en ${target ?? 'région'}. Les images tournent.` };
    }
    case 'syndicats': {
      const g = s.govs[c.id];
      if (g) {
        if (!g.mods) g.mods = { growth: 0, unemployment: 0, deficit: 0, tension: 30 };
        g.mods.tension = clamp(g.mods.tension - R.range(6, 14), 0, 100);
      }
      if (R.chance(0.5)) schedule(s, pl, 'syndicats_choix', 0, {});
      return { ok: true, text: 'Réunion à l\'Élysée avec les partenaires sociaux. La tension baisse un peu.' };
    }
    case 'visite':
    case 'sanctions': {
      const t = s.countries[target ?? ''];
      if (!t) return { ok: false, text: '' };
      const otherChef = s.players.find((o) => o.id !== pl.id && o.countryId === t.id && isHeadOfState(s, o));
      if (otherChef && act === 'sanctions') {
        t.approval = clamp(t.approval - 1.5, 1, 97);
        sendMsg(s, otherChef, { kind: 'info', urgent: false, from: 'Ministère des Affaires étrangères', role: 'Sanctions', subject: `${me.name} sanctionne ton pays`, body: `${c.name} impose des droits de douane et gèle des accords avec ton pays. Tu peux répliquer avec les mêmes armes.`, read: false });
      }
      const key = c.id < t.id ? `${c.id}|${t.id}` : `${t.id}|${c.id}`;
      const cur = s.rel[key] ?? 0;
      if (act === 'visite') {
        s.rel[key] = clamp(cur + 15, -100, 100);
        const g = s.govs[c.id];
        if (g) {
          if (!g.mods) g.mods = { growth: 0, unemployment: 0, deficit: 0, tension: 30 };
          g.mods.growth += Math.min(0.1, t.gdp / 40000);
        }
        addNews(s, c.id, `Visite d'État de ${me.name} en ${t.name} : contrats signés`, 'international');
        return { ok: true, text: `Relations avec ${t.name} : ${Math.round(s.rel[key])}.` };
      }
      s.rel[key] = clamp(cur - 30, -100, 100);
      const g = s.govs[c.id];
      if (g) {
        if (!g.mods) g.mods = { growth: 0, unemployment: 0, deficit: 0, tension: 30 };
        g.mods.growth -= Math.min(0.15, t.gdp / 30000);
      }
      addNews(s, c.id, `${c.name} impose des sanctions à ${t.name}`, 'international');
      return { ok: true, text: `Sanctions contre ${t.name}. Relations : ${Math.round(s.rel[key])}.` };
    }
    case 'pleins_pouvoirs': {
      const g = s.govs[c.id];
      if (!g) return { ok: false, text: '' };
      if (g.usedArt16) {
        g.usedArt16 = false;
        c.democracy = clamp(c.democracy + 4, 0, 100);
        addNews(s, c.id, `${me.name} renonce aux pleins pouvoirs`, 'institutions');
        return { ok: true, text: 'Tu rends la main au Parlement. Le pays respire.' };
      }
      g.usedArt16 = true;
      c.democracy = clamp(c.democracy - 14, 0, 100);
      c.stability = clamp(c.stability - 6, 0, 100);
      c.approval = clamp(c.approval - 6, 1, 97);
      if (g.mods) g.mods.tension = clamp(g.mods.tension + 20, 0, 100);
      addNews(s, c.id, `${me.name} s'arroge les pleins pouvoirs : l'opposition dénonce un coup de force`, 'institutions', 'Le Monde', 'neg');
      return { ok: true, text: 'Pleins pouvoirs activés. Tes lois passeront par décret, sans vote. La rue, l\'opposition et l\'étranger vont réagir.' };
    }
    case 'dissoudre': {
      const g = s.govs[c.id];
      if (!g) return { ok: false, text: '' };
      if (g.lastDissolution !== undefined && s.day - g.lastDissolution < 365) {
        pl.creneaux += def.cost;
        return { ok: false, text: 'Tu as déjà dissous il y a moins d\'un an.' };
      }
      g.lastDissolution = s.day;
      c.nextElection = new Date(Date.parse(s.start) + (s.day + 35) * 86400000).toISOString().slice(0, 10);
      c.electionType = 'Législatives';
      addNews(s, c.id, `${me.name} dissout l'Assemblée : législatives le ${fmtDay(s, s.day + 35)}`, 'institutions', 'franceinfo');
      return { ok: true, text: 'Dissolution prononcée. Législatives dans 5 semaines.' };
    }
    case 'referendum': {
      const law = LAW_BY_ID[target ?? ''];
      const g = s.govs[c.id];
      if (!law || !g) return { ok: false, text: '' };
      const opts = [
        { id: 'oui', ideo: { ...me.ideo, ...law.ideo } as any, bias: (c.approval - 45) / 25 },
        { id: 'non', ideo: { eco: 0, auth: 0, souv: 0, soc: 0, env: 0, ...Object.fromEntries(Object.entries(law.ideo).map(([k, v]) => [k, -(v as number) * 0.3])) } as any, bias: 0 },
      ];
      const { shares } = computeShares(s, opts, 0.1);
      const yes = Math.round(shares.oui * 10) / 10;
      const ok = yes > 50 || (c.democracy < 30 && R.chance(0.8));
      s.elections.push({ day: s.day, countryId: c.id, type: 'referendum', title: `Référendum : ${law.name}`, results: [{ id: 'oui', name: 'Oui', color: '#2e7d32', pct: c.democracy < 30 ? Math.max(yes, 78) : yes }, { id: 'non', name: 'Non', color: '#c62828', pct: c.democracy < 30 ? 100 - Math.max(yes, 78) : 100 - yes }], turnout: R.int(45, 75), winner: ok ? 'oui' : 'non' });
      if (ok) {
        g.laws.push({ id: law.id, uid: 'ref' + s.idc++, status: 'adoptee', day: s.day });
        const { applyLaw } = require_applyLaw();
        applyLaw(s, c, g, law);
        if (law.id === 'mandat_illimite' && c.id === '250') {
          const k = s.fr.pres.candidates.find((x) => x.polId === me.id);
          if (k) k.status = 'declare';
          else s.fr.pres.candidates.push({ polId: me.id, partyId: me.partyId ?? '', status: 'declare', bias: -0.5, momentum: 0, parrainages: 0, promesses: 800, validated: false });
        }
        return { ok: true, text: `Le OUI l'emporte (${c.democracy < 30 ? Math.max(yes, 78) : yes} %). La loi est adoptée.` };
      }
      c.approval = clamp(c.approval - 6, 1, 97);
      nudge(me, { cred: -5 });
      return { ok: true, text: `Le NON l'emporte (${(100 - yes).toFixed(1)} %). Désaveu cinglant.` };
    }
    case 'p2_alliance': {
      const other = s.players.find((x) => x.id !== pl.id);
      if (!other) return { ok: false, text: 'Pas d\'autre joueur.' };
      sendMsg(s, other, { kind: 'event', urgent: true, from: me.name, role: 'Proposition de l\'autre joueur', subject: `${me.name} te propose une alliance`, body: extra?.text || `${me.name} propose un pacte : on ne s'attaque plus et on se soutient. Tu acceptes ?`, choices: [{ id: 'oui', label: 'Accepter' }, { id: 'non', label: 'Refuser' }], ref: { tpl: '_p2alliance', p: { from: pl.id } } });
      return { ok: true, text: 'Proposition envoyée.' };
    }
    case 'p2_financer': {
      const other = s.players.find((x) => x.id !== pl.id);
      const op = other?.partyId ? s.parties[other.partyId] : null;
      if (!other || !op || !party) return { ok: false, text: 'Impossible.' };
      if (party.treasury < 0.5) {
        pl.creneaux += def.cost;
        return { ok: false, text: 'Il faut 0,5 M€.' };
      }
      party.treasury -= 0.5;
      op.treasury += 0.5;
      sendMsg(s, other, { kind: 'info', from: pl.staff.tresorier, role: 'Ton trésorier', subject: 'Un virement mystérieux', body: '0,5 M€ sont arrivés sur un compte de ton parti, via une fondation à l\'étranger. Ton trésorier préfère ne pas poser de questions.' });
      if (R.chance(0.15)) {
        addNews(s, c.id, `Révélations : ${me.name} aurait financé secrètement ${op.short}`, 'polemique', 'Mediapart', 'neg');
        nudge(me, { cred: -5, symp: -4 });
        return { ok: true, text: 'L\'argent est versé… mais Mediapart a tout découvert !' };
      }
      return { ok: true, text: 'L\'argent est versé, discrètement.' };
    }
    case 'p2_destab': {
      const other = s.players.find((x) => x.id !== pl.id);
      if (!other) return { ok: false, text: 'Pas d\'autre joueur.' };
      checkPacts(s, pl.id);
      const op = s.pols[other.polId];
      const ok = R.chance(0.6);
      if (ok) {
        nudge(op, { symp: -4, cred: -2 });
        const oc = s.countries[other.countryId];
        if (isHeadOfState(s, other)) oc.approval = clamp(oc.approval - 3, 1, 97);
        sendMsg(s, other, { kind: 'info', from: other.staff.dircom, role: 'Directeur·rice de la com', subject: 'Campagne de dénigrement contre toi', body: 'Des milliers de faux comptes relaient des rumeurs sur toi. On ne sait pas qui est derrière.' });
      }
      if (R.chance(0.2)) {
        addNews(s, c.id, `Ingérence : ${me.name} derrière une campagne de faux comptes contre ${op.name}`, 'polemique', 'Le Monde', 'neg');
        nudge(me, { cred: -6, symp: -5 });
        sendMsg(s, other, { kind: 'info', urgent: false, from: other.staff.dircom, role: 'Directeur·rice de la com', subject: `C'est ${me.name} !`, body: `Une enquête révèle que ${me.name} était derrière la campagne contre toi.` });
        return { ok: true, text: 'Catastrophe : l\'opération est éventée !' };
      }
      return { ok: true, text: ok ? 'L\'opération fonctionne. L\'autre joueur ne sait pas que c\'est toi.' : 'L\'opération ne prend pas.' };
    }
  }
  return { ok: true, text: '' };
}

// import différé (évite une dépendance circulaire au chargement)
import { applyLaw as _applyLaw } from './politics';
function require_applyLaw() {
  return { applyLaw: _applyLaw };
}

export { majorityParties, ctxOf, losePower, genName };
