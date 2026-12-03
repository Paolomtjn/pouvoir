// La mécanique politique : campagne présidentielle, parrainages, élections, Parlement, économie, monde.
import type { Budget, Candidacy, Chamber, Country, GameState, Government, LawState, Player, Politician , Taxes } from './types';
import { clamp, hashStr } from './rng';
import { dist, I } from './ideology';
import {
  R, addNews, addPost, candidacyOf, computeShares, fmtDay, isHeadOfState, logPl, nudge, playerOfPol, pollOf, presShares,
  publishPoll, publishPollT2, secondRound, sendMsg, uid, weekday, Option, dayOf, yearOf, shortName,
} from './core';
import { FR_DATES, SEGMENTS } from '../data/france';
import { THEMES } from '../data/themes';
import { LAW_BY_ID, lawWithParam, DEALS, type LawDef } from '../data/laws';
import { genName } from './names';
import { genericGov } from './world';
import { BALANCE } from '../data/balance';
import { legislatives577, investitureMessage, deptMap } from './legislatives';
import { dateOf } from './core';
import { AI_PROFILES, DEFAULT_PROFILE } from '../data/ai';
import { offerSupports, topics } from './v3';
import { smsAfterElection } from './rel';
import { afterElection } from './vie';
import { planDebats, debatsDaily } from './debats';

export function mods(g: Government) {
  if (!g.mods) g.mods = { growth: 0, unemployment: 0, deficit: 0, tension: 30 };
  return g.mods;
}

/** La position la plus proche d'un politicien sur un thème (pour générer ses déclarations). */
export function closestStance(p: Politician, themeId?: string) {
  const th = themeId ? THEMES.find((t) => t.id === themeId)! : R.pick(THEMES);
  let best = th.stances[0];
  let bd = 9;
  for (const st of th.stances) {
    const d = dist(p.ideo, st.ideo) + R.next() * 0.05;
    if (d < bd) {
      bd = d;
      best = st;
    }
  }
  return { theme: th, stance: best };
}

function handle(name: string) {
  return '@' + name.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z]/g, '').slice(0, 15);
}

// ======================================================================
// PRÉSIDENTIELLE FRANÇAISE
// ======================================================================

export function frenchDaily(s: GameState) {
  const P = s.fr.pres;
  const wd = weekday(s);
  // dynamique des candidats IA
  for (const c of P.candidates) {
    if (c.status === 'retire') continue;
    const isPlayer = !!playerOfPol(s, c.polId);
    c.momentum *= 0.988;
    if (!isPlayer) c.momentum += R.normal(0, 0.014);
    const p = s.pols[c.polId];
    p.fatigue = 0; // fatigue retirée du jeu
  }
  // l'actualité des candidats IA
  if (R.chance(0.55)) aiCampaignMoment(s);
  // salience : ce dont parlent les Français dérive doucement
  for (const k of Object.keys(s.fr.salience) as (keyof typeof s.fr.salience)[]) {
    const base = { eco: 1.25, auth: 1.05, souv: 1, soc: 0.75, env: 0.7 }[k];
    s.fr.salience[k] = clamp(s.fr.salience[k] + (base - s.fr.salience[k]) * 0.02 + R.normal(0, 0.01), 0.3, 2.2);
  }
  s.fr.mood = clamp(s.fr.mood * 0.995 + R.normal(0, 0.6), -100, 100);

  if (P.phase !== 'fini') {
    // sondages : mardi et vendredi
    if ((wd === 2 || wd === 5) && s.day < P.round1) {
      const poll = publishPoll(s);
      if (R.chance(0.35)) {
        const sorted = Object.entries(poll.scores).sort((a, b) => b[1] - a[1]);
        if (sorted.length > 1) publishPollT2(s, sorted[0][0], sorted[1][0]);
      }
      for (const pl of s.players) {
        if (pl.countryId !== '250') continue;
        const mine = poll.scores[pl.polId];
        const top = Object.entries(poll.scores).sort((a, b) => b[1] - a[1]).slice(0, 5);
        sendMsg(s, pl, {
          from: pl.staff.conseiller, role: 'Conseiller·e stratégie', kind: 'poll', subject: `Sondage ${poll.institute} : ${top.map(([id, v]) => `${shortName(s.pols[id].name)} ${v} %`).slice(0, 3).join(', ')}`,
          body: `Nouveau sondage ${poll.institute} (${poll.n} personnes), premier tour :\n${Object.entries(poll.scores).sort((a, b) => b[1] - a[1]).map(([id, v]) => `• ${s.pols[id].name} : ${v} %`).join('\n')}${mine !== undefined ? `\n\nToi : ${mine} %.` : ''}`,
        });
      }
    }
    // Philippe officialise sa candidature
    const ph = P.candidates.find((c) => c.polId === 'philippe');
    if (ph && ph.status === 'pressenti' && !playerOfPol(s, 'philippe') && R.chance(0.02)) {
      ph.status = 'declare';
      ph.momentum += 0.08;
      addNews(s, '250', 'Édouard Philippe officialise sa candidature à l\'élection présidentielle', 'campagne', 'TF1');
    }
    // retraits tactiques (bloc central)
    if (s.day > 50 && s.day < P.parrClose) {
      for (const c of P.candidates) {
        if (c.status === 'retire' || playerOfPol(s, c.polId)) continue;
        const poll = pollOf(s, c.polId);
        if (poll < 3.5 && ['attal', 'retailleau', 'tondelier', 'roussel'].includes(c.polId) && R.chance(0.006)) {
          const p = s.pols[c.polId];
          const target = bestEndorse(s, c.polId);
          withdraw(s, c, target);
          addNews(s, '250', `${p.name} renonce à la présidentielle${target ? ` et se rallie à ${s.pols[target].name}` : ''}`, 'campagne', 'Le Monde');
        }
      }
    }
  }

  // ----- calendrier -----
  if (s.day === P.parrOpen) {
    P.phase = 'parrainages';
    addNews(s, '250', 'Le Conseil constitutionnel ouvre la collecte des 500 parrainages', 'campagne', 'franceinfo');
    for (const pl of s.players) if (pl.countryId === '250') sendMsg(s, pl, { from: pl.staff.secretaire, role: 'Secrétariat', kind: 'info', urgent: true, subject: 'Les parrainages sont ouverts !', body: `Les élus peuvent envoyer leurs signatures au Conseil constitutionnel jusqu'au ${fmtDay(s, P.parrClose)}. Il en faut 500, venant d'au moins 30 départements.\n\nTes promesses de signatures vont commencer à se transformer en vrais parrainages. Fais des tournées des maires pour en avoir plus.` });
  }
  if (P.phase === 'parrainages' && s.day < P.parrClose) parrainagesTick(s);
  if (s.day === P.parrClose) closeParrainages(s);
  if (s.day === P.listDay) {
    P.phase = 'campagne';
    const list = P.candidates.filter((c) => c.status !== 'retire');
    addNews(s, '250', `Le Conseil constitutionnel publie la liste officielle : ${list.length} candidats`, 'campagne', 'Le Monde');
  }
  for (const d of P.debates ?? FR_DATES.debats.map((x) => dayOf(s, x))) if (s.day === d) multiDebate(s);
  debatsDaily(s);
  if (s.day === P.round1) round1(s);
  if (P.phase === 'entre2' && s.day === (P.debatT2 ?? dayOf(s, FR_DATES.debatT2))) finalDebate(s);
  if (s.day === P.round2 && P.finalists) round2(s);
  if (s.day === (P.passation ?? dayOf(s, FR_DATES.passation)) && P.winner) passation(s);

  // Législatives après dissolution, ou législatives normales tous les 5 ans (juin)
  const fr = s.countries['250'];
  const lastLeg = s.fr.lastLeg ?? dayOf(s, '2024-07-07');
  const dd = dateOf(s, s.day);
  if (!fr.electionType && s.day - lastLeg > 365 * 5 - 40 && dd.getUTCMonth() === 4 && dd.getUTCDate() === 10) {
    const d = new Date(Date.parse(s.start) + (s.day + 35) * 86400000);
    fr.nextElection = d.toISOString().slice(0, 10);
    fr.electionType = 'Législatives';
    addNews(s, '250', `Fin de la législature : élections législatives le ${fmtDay(s, s.day + 35)}`, 'institutions');
  }
  if (fr.electionType === 'Législatives' && fr.nextElection && s.day === dayOf(s, fr.nextElection) - 33) for (const pl of s.players) if (pl.countryId === '250') investitureMessage(s, pl);
  if (fr.electionType === 'Législatives' && fr.nextElection && s.day === dayOf(s, fr.nextElection)) frenchLegislatives(s);
}

function bestEndorse(s: GameState, polId: string): string | undefined {
  const me = s.pols[polId];
  let best: string | undefined;
  let bd = 0.22;
  for (const c of s.fr.pres.candidates) {
    if (c.status === 'retire' || c.polId === polId) continue;
    const d = dist(me.ideo, s.pols[c.polId].ideo);
    if (d < bd) {
      bd = d;
      best = c.polId;
    }
  }
  return best;
}

export function withdraw(s: GameState, c: Candidacy, endorse?: string) {
  c.status = 'retire';
  if (endorse) {
    const t = s.fr.pres.candidates.find((x) => x.polId === endorse);
    if (t) {
      t.momentum += 0.12;
      t.promesses += Math.round(c.promesses * 0.6);
    }
  }
}

function aiCampaignMoment(s: GameState) {
  const active = s.fr.pres.candidates.filter((c) => c.status !== 'retire' && !playerOfPol(s, c.polId));
  if (!active.length) return;
  // W-24 · chaque personnalité a son style de campagne
  const prof = (id: string) => AI_PROFILES[id] ?? DEFAULT_PROFILE;
  const c = R.pickW(active, (x) => (1 + pollOf(s, x.polId) / 4) / (1 + prof(x.polId).prudence * 0.5));
  // 2J-11 : le niveau des IA dépend de la difficulté ; 2J-10 : elles font aussi des erreurs
  const lvl = s.difficulty === 'facile' ? 0.8 : s.difficulty === 'difficile' ? 1.2 : s.difficulty === 'realiste' ? 1.3 : 1;
  const m0 = c.momentum;
  const p = s.pols[c.polId];
  const pr = prof(c.polId);
  const tp = topics(s);
  const themeId = pr.themes.length && R.chance(0.65) ? R.pickW(pr.themes, (t) => 1 + (tp[t] ?? 20) / 25) : undefined;
  const { theme, stance } = closestStance(p, themeId && THEMES.some((t) => t.id === themeId) ? themeId : undefined);
  const media = R.pick(['TF1', 'France 2', 'BFMTV', 'CNews', 'France Inter', 'RTL', 'LCI', 'franceinfo', 'Le Parisien', 'Le Figaro', 'Le Monde', 'RMC', 'Europe 1']);
  const kinds = ['tv', 'meeting', 'programme', 'polemique', 'attaque', 'social'] as const;
  const kind = R.pickW([...kinds], (k) => pr[k] * (k === 'polemique' ? (s.difficulty === 'facile' ? 1.6 : s.difficulty === 'difficile' || s.difficulty === 'realiste' ? 0.7 : 1) : 1));
  const roll = kind === 'tv' ? 0.2 : kind === 'meeting' ? 0.6 : kind === 'programme' ? 0.75 : kind === 'polemique' ? 0.85 : kind === 'attaque' ? 0.95 : -1;
  const short = p.name;
  if (roll < 0) {
    const plat = R.pick(['TikTok', 'X', 'Instagram', 'YouTube']);
    addPost(s, p.name, handle(p.name), plat === 'X' ? 'x' : plat.toLowerCase(), `${stance.quote}. ${R.pick(['Partagez !', 'Vous êtes avec moi ?', 'La vérité qu\'on vous cache.', '#Présidentielle2027'])}`, p.notoriete * 200 * (0.5 + R.next()), s.parties[c.partyId]?.color);
    c.momentum += R.normal(0.006, 0.018);
    if (R.chance(0.25)) addNews(s, '250', `La vidéo de ${short} sur ${theme.name.toLowerCase()} cartonne sur ${plat}`, 'campagne', plat);
  } else if (roll < 0.45) {
    addNews(s, '250', `${short} sur ${media} : « ${stance.quote} »`, 'campagne', media);
    if (R.chance(0.3)) {
      (s.quotesAll ??= []).unshift({ day: s.day, text: stance.quote, by: p.name });
      if (s.quotesAll.length > 80) s.quotesAll.length = 80;
    }
    c.momentum += R.normal(0.008, 0.02);
    if (R.chance(0.5)) addPost(s, p.name, handle(p.name), 'x', `${stance.quote}. ${R.pick(['Je ne lâcherai rien.', 'Les Français méritent mieux.', 'C\'est ça, le changement.', 'Rendez-vous en avril.', '#Présidentielle2027'])}`, (p.notoriete * 120) * (0.5 + R.next()), s.parties[c.partyId]?.color);
  } else if (roll < 0.7) {
    const city = R.pick(['Marseille', 'Lyon', 'Lille', 'Toulouse', 'Bordeaux', 'Nantes', 'Perpignan', 'Strasbourg', 'Rennes', 'Nice', 'Metz', 'Montpellier']);
    const n = Math.round((800 + pollOf(s, c.polId) * 400) * (0.6 + R.next()));
    addNews(s, '250', `Meeting de ${short} à ${city} devant ${n.toLocaleString('fr-FR')} personnes`, 'campagne', media);
    c.momentum += 0.01;
  } else if (roll < 0.82) {
    addNews(s, '250', `${short} présente son programme sur ${theme.name.toLowerCase()}`, 'campagne', media);
    c.momentum += R.normal(0.005, 0.015);
  } else if (roll < 0.92) {
    const what = R.pick(['un dérapage verbal', 'une vieille déclaration ressortie', 'un chiffre faux sur le plateau', 'une phrase sur les retraités', 'un clash avec un journaliste', 'une photo embarrassante']);
    addNews(s, '250', `Polémique : ${short} rattrapé·e par ${what}`, 'polemique', media, 'neg');
    c.momentum -= R.range(0.03, 0.08);
    nudge(p, { symp: -2 });
  } else {
    // 2A-45 : des rivalités entre IA ; 2J-12 : si un joueur domine, les IA s'allient contre lui
    const all = s.fr.pres.candidates.filter((x) => x.status !== 'retire' && x.polId !== c.polId);
    const leader = all.slice().sort((a, b) => pollOf(s, b.polId) - pollOf(s, a.polId))[0];
    const second = all.slice().sort((a, b) => pollOf(s, b.polId) - pollOf(s, a.polId))[1];
    const gangUp = leader && playerOfPol(s, leader.polId) && second && pollOf(s, leader.polId) - pollOf(s, second.polId) > 8 && R.chance(0.5);
    const other = gangUp ? leader : R.pickW(all.length ? all : active, (x) => 1 + (hashStr([c.polId, x.polId].sort().join('|')) % 5) + pollOf(s, x.polId) / 10);
    if (other && other.polId !== c.polId) {
      addNews(s, '250', `${short} attaque ${s.pols[other.polId].name} : « ${R.pick(['Un programme irréaliste', 'Une imposture', 'Le candidat du système', 'Un danger pour la France', 'Le roi des volte-face'])} »`, 'campagne', media);
      other.momentum -= 0.015;
      c.momentum += R.normal(0, 0.02);
    }
  }
  if (c.momentum > m0) c.momentum = m0 + (c.momentum - m0) * lvl;
}

// ---------- Parrainages ----------
function respectability(s: GameState, polId: string) {
  const p = s.pols[polId];
  const extreme = Math.max(Math.abs(p.ideo.eco), Math.abs(p.ideo.souv), Math.abs(p.ideo.auth)) / 100;
  return clamp(1 - extreme * 0.45 + (p.credibilite - 50) / 200, 0.35, 1.1);
}
export function expectedParrainages(s: GameState, c: Candidacy): number {
  const party = s.parties[c.partyId];
  const network = (party?.elus ?? 10) * 0.1 * (1 + (party?.cohesion ?? 60) / 200);
  const poll = pollOf(s, c.polId);
  const sansEtiquette = 18000 * (poll / (poll + 25)) * 0.04 * respectability(s, c.polId);
  return network + sansEtiquette + c.promesses * 0.85;
}
function parrainagesTick(s: GameState) {
  const P = s.fr.pres;
  const days = P.parrClose - P.parrOpen;
  for (const c of P.candidates) {
    if (c.status === 'retire') continue;
    const exp = expectedParrainages(s, c);
    const remaining = Math.max(1, P.parrClose - s.day);
    const target = exp * (1 + R.normal(0, 0.04));
    const gain = Math.max(0, ((target - c.parrainages) / remaining) * R.range(0.6, 1.4));
    c.parrainages = Math.round(c.parrainages + gain);
    const pl = playerOfPol(s, c.polId);
    c.depts = deptsOf(s, c);
    if (pl && weekday(s) === 3) {
      sendMsg(s, pl, { from: pl.staff.secretaire, role: 'Secrétariat', kind: 'info', subject: `Parrainages : ${c.parrainages} / 500`, body: `Le Conseil constitutionnel a validé ${c.parrainages} signatures pour toi.${c.parrainages < 500 ? `\n\nAu rythme actuel, on peut espérer environ ${Math.round(exp)} à la date limite. ${exp < 520 ? 'C\'est trop juste : il faut faire des tournées des maires, vite.' : 'Ça devrait passer.'}` : '\n\nC\'est bon, le seuil est franchi !'}` });
    }
  }
  if (s.day === P.parrOpen + Math.floor(days / 2)) {
    const short = P.candidates.filter((c) => c.status !== 'retire' && c.parrainages < 250);
    if (short.length) addNews(s, '250', `Parrainages : ${short.map((c) => s.pols[c.polId].name).join(', ')} encore loin du compte`, 'campagne', 'Le Parisien');
  }
}
export function deptsOf(s: GameState, c: Candidacy): number {
  const party = s.parties[c.partyId];
  const pl = playerOfPol(s, c.polId);
  return Math.round(clamp(8 + (party?.elus ?? 10) / 45 + c.parrainages / 14 + (pl?.flags.depts ?? 0), 0, 101));
}

function closeParrainages(s: GameState) {
  const P = s.fr.pres;
  for (const c of P.candidates) {
    if (c.status === 'retire') continue;
    c.depts = deptsOf(s, c);
    c.validated = c.parrainages >= 500 && c.depts >= BALANCE.parrainagesDeptsMin;
    if (c.parrainages >= 500 && !c.validated) addNews(s, '250', `${s.pols[c.polId].name} a 500 parrainages mais venant de seulement ${c.depts} départements : candidature invalidée`, 'campagne', 'Le Monde', 'neg');
    const p = s.pols[c.polId];
    const pl = playerOfPol(s, c.polId);
    if (!c.validated) {
      c.status = 'retire';
      addNews(s, '250', `${p.name} n'a pas obtenu ses 500 parrainages et ne sera pas candidat·e`, 'campagne', 'Le Monde', 'neg');
      if (pl) {
        sendMsg(s, pl, { kind: 'event', urgent: true, from: pl.staff.conseiller, role: 'Conseiller·e', subject: 'Échec : pas de parrainages', body: `Avec ${c.parrainages} signatures venant de ${c.depts} départements (il en faut 500, venant d'au moins 30 départements), tu n'es pas candidat·e à la présidentielle.\n\nCe n'est pas fini : il te reste les législatives, les municipales, les européennes… et 2032. Tu peux aussi soutenir un·e candidat·e.`, choices: endorseChoices(s, c.polId), ref: { tpl: '_endorse', p: {} } });
        logPl(s, pl, 'Pas de 500 parrainages : pas candidat·e.');
      }
    } else if (pl) {
      sendMsg(s, pl, { kind: 'info', urgent: true, from: pl.staff.secretaire, role: 'Secrétariat', subject: `Tu es officiellement candidat·e (${c.parrainages} parrainages)`, body: 'Le Conseil constitutionnel valide ta candidature. La campagne officielle commence le 5 avril, avec égalité stricte du temps de parole.' });
      const o = pl.objectives.find((x) => x.id === 'parr');
      if (o) o.done = true;
    }
  }
}

function endorseChoices(s: GameState, polId: string) {
  const opts = s.fr.pres.candidates.filter((c) => c.status !== 'retire' && c.polId !== polId).sort((a, b) => pollOf(s, b.polId) - pollOf(s, a.polId)).slice(0, 4);
  return [...opts.map((c) => ({ id: 'end_' + c.polId, label: `Soutenir ${s.pols[c.polId].name}`, tag: s.parties[c.partyId]?.short })), { id: 'neutre', label: 'Ne soutenir personne' }];
}

// ---------- Débats ----------
function multiDebate(s: GameState) {
  const cands = s.fr.pres.candidates.filter((c) => c.status !== 'retire').sort((a, b) => pollOf(s, b.polId) - pollOf(s, a.polId));
  const invited = cands.filter((c, i) => i < 6 || pollOf(s, c.polId) >= 5);
  addNews(s, '250', `Grand débat télévisé TF1-France 2 : ${invited.map((c) => shortName(s.pols[c.polId].name)).join(', ')}`, 'campagne', 'TF1');
  for (const c of invited) {
    const pl = playerOfPol(s, c.polId);
    if (pl) {
      const rivals = invited.filter((x) => x.polId !== c.polId).slice(0, 4).map((x) => x.polId);
      sendMsg(s, pl, { kind: 'debate', urgent: true, from: pl.staff.dircom, role: 'Directeur·rice de la com', subject: 'Ce soir : grand débat télévisé', body: `Tu es invité·e au grand débat face à ${rivals.map((r) => s.pols[r].name).join(', ')}. 9 millions de téléspectateurs.\n\nOuvre l'onglet Débat pour le jouer.`, ref: { tpl: '_debate', p: { rivals, big: true } } });
    } else {
      const p = s.pols[c.polId];
      c.momentum += ((p.stats.eloquence - 60) / 100) * 0.12 + R.normal(0, 0.05);
    }
  }
}
function finalDebate(s: GameState) {
  const [a, b] = s.fr.pres.finalists!;
  addNews(s, '250', `Débat d'entre-deux-tours : ${s.pols[a].name} face à ${s.pols[b].name}`, 'campagne', 'TF1');
  for (const id of [a, b]) {
    const pl = playerOfPol(s, id);
    const other = id === a ? b : a;
    if (pl) sendMsg(s, pl, { kind: 'debate', urgent: true, from: pl.staff.dircom, role: 'Directeur·rice de la com', subject: 'LE débat d\'entre-deux-tours', body: `Ce soir, 17 millions de Français vont te regarder face à ${s.pols[other].name}. C'est le moment le plus important de ta vie politique.`, ref: { tpl: '_debate', p: { rivals: [other], big: true, final: true } } });
  }
  if (!playerOfPol(s, a) && !playerOfPol(s, b)) {
    const ea = s.pols[a].stats.eloquence + R.normal(0, 12);
    const eb = s.pols[b].stats.eloquence + R.normal(0, 12);
    const ca = s.fr.pres.candidates.find((c) => c.polId === a)!;
    const cb = s.fr.pres.candidates.find((c) => c.polId === b)!;
    ca.momentum += (ea - eb) / 400;
    cb.momentum += (eb - ea) / 400;
  }
}

// ---------- Tours ----------
function round1(s: GameState) {
  const P = s.fr.pres;
  const { shares, turnout } = presShares(s, 0.08);
  const sorted = Object.entries(shares).sort((a, b) => b[1] - a[1]);
  P.r1 = Object.fromEntries(sorted.map(([k, v]) => [k, Math.round(v * 100) / 100]));
  const res = {
    day: s.day, countryId: '250', type: 'presidentielle', title: `Présidentielle ${P.year ?? 2027} — premier tour`, round: 1,
    results: sorted.map(([id, v]) => ({ id, name: s.pols[id].name, color: s.parties[P.candidates.find((c) => c.polId === id)!.partyId]?.color ?? '#888', pct: Math.round(v * 100) / 100 })),
    turnout: Math.round(turnout * 0.97 * 10) / 10, winner: sorted[0][0],
    map: deptMap(s, Object.fromEntries(sorted.slice(0, 6)), (id) => P.candidates.find((c) => c.polId === id)!.partyId, (id) => s.parties[P.candidates.find((c) => c.polId === id)!.partyId]?.color ?? '#888'),
  };
  s.elections.push(res);
  const idx = s.elections.length - 1;
  if (sorted[0][1] > 50) {
    P.winner = sorted[0][0];
    P.phase = 'fini';
  } else {
    P.finalists = [sorted[0][0], sorted[1][0]];
    P.phase = 'entre2';
  }
  addNews(s, '250', `Premier tour : ${s.pols[sorted[0][0]].name} (${sorted[0][1].toFixed(1)} %) et ${s.pols[sorted[1][0]].name} (${sorted[1][1].toFixed(1)} %) qualifiés`, 'election', 'France 2');
  // ralliements IA (K-35 : si un joueur est qualifié, les trois premiers éliminés négocient avec lui)
  const playerFinalist = !!P.finalists?.some((id) => playerOfPol(s, id));
  const negotiate = new Set(playerFinalist ? sorted.slice(2).filter(([id]) => !playerOfPol(s, id)).slice(0, 3).map(([id]) => id) : []);
  if (playerFinalist) offerSupports(s);
  for (const [id] of sorted.slice(2)) {
    const c = P.candidates.find((x) => x.polId === id)!;
    if (playerOfPol(s, id)) continue;
    if (negotiate.has(id)) {
      c.status = 'retire';
      continue;
    }
    const me = s.pols[id];
    const [a, b] = P.finalists ?? [];
    if (!a) break;
    const da = dist(me.ideo, s.pols[a].ideo);
    const db = dist(me.ideo, s.pols[b].ideo);
    if (Math.min(da, db) < 0.3) {
      const t = da < db ? a : b;
      const tc = P.candidates.find((x) => x.polId === t)!;
      tc.momentum += (P.r1[id] / 100) * 0.6;
      addNews(s, '250', `${me.name} appelle à voter pour ${s.pols[t].name}`, 'election');
    }
    c.status = 'retire';
  }
  for (const pl of s.players) campaignAccounts(s, pl);
  for (const pl of s.players) {
    if (pl.countryId !== '250') continue;
    const mine = P.r1[pl.polId];
    const qualified = P.finalists?.includes(pl.polId);
    sendMsg(s, pl, {
      kind: 'election', urgent: true, from: 'Soirée électorale', role: '20h00', subject: 'Résultats du premier tour', ref: { tpl: '_election', p: { idx } },
      body: mine !== undefined ? (qualified ? `Tu es qualifié·e pour le second tour avec ${mine.toFixed(1)} % !` : `Tu fais ${mine.toFixed(1)} %. C'est terminé pour cette présidentielle.`) : 'Les résultats sont tombés.',
      choices: mine !== undefined && !qualified ? endorseChoices(s, pl.polId).filter((ch) => ch.id === 'neutre' || (P.finalists ?? []).some((f) => ch.id === 'end_' + f)) : undefined,
    });
    if (qualified) {
      const o = pl.objectives.find((x) => x.id === 'qualif');
      if (o) o.done = true;
    }
    if (mine !== undefined && mine >= 15) {
      const o = pl.objectives.find((x) => x.id === 'quinze');
      if (o) o.done = true;
    }
  }
}

/** Comptes de campagne (A-17, K-03) : plafond, remboursement, contrôle. */
function campaignAccounts(s: GameState, pl: Player) {
  const P = s.fr.pres;
  const c = P.candidates.find((k) => k.polId === pl.polId);
  if (!c || P.r1?.[pl.polId] === undefined) return;
  const party = pl.partyId ? s.parties[pl.partyId] : null;
  const spent = c.spent ?? 0;
  const declared = Math.max(0, spent - (c.hidden ?? 0));
  const score = P.r1[pl.polId];
  const plafond = P.finalists?.includes(pl.polId) ? BALANCE.plafond2 : BALANCE.plafond1;
  let body: string;
  if (declared > plafond) {
    body = `Tes dépenses déclarées (${declared.toFixed(2)} M€) dépassent le plafond légal (${plafond} M€). La Commission des comptes de campagne rejette ton compte : aucun remboursement.`;
    if (R.chance(0.5)) {
      pl.flags.ineligibleUntil = s.day + 365;
      body += ' Le Conseil constitutionnel te déclare inéligible pour un an.';
    }
    addNews(s, '250', `Comptes de campagne de ${s.pols[pl.polId].name} rejetés : dépassement du plafond`, 'justice', 'Le Monde', 'neg');
  } else {
    const rate = score >= BALANCE.rembourseSeuil ? BALANCE.rembourseHaut : BALANCE.rembourseBas;
    const refund = Math.round(Math.min(declared, plafond * rate) * 100) / 100;
    if (party) party.treasury = Math.round((party.treasury + refund) * 100) / 100;
    body = `Dépenses déclarées : ${declared.toFixed(2)} M€ (plafond ${plafond} M€). Avec ${score.toFixed(1)} %, l'État te rembourse ${refund.toFixed(2)} M€${score < BALANCE.rembourseSeuil ? ' (sous les 5 %, presque rien : attention à la dette du parti)' : ''}.`;
    if ((c.hidden ?? 0) > 0 && R.chance(0.3)) {
      const sec = pl.secrets?.find((k) => k.kind === 'y_factures' && k.stage === 'cache');
      if (sec) {
        sec.stage = 'article';
        s.scheduled.push({ day: s.day + 3, tpl: 'secret_article', p: { sec: sec.id }, playerId: pl.id });
        body += '\n\n⚠️ Les rapporteurs de la Commission posent des questions sur certaines factures de ton agence…';
      }
    }
  }
  sendMsg(s, pl, { kind: 'report', from: pl.staff.tresorier, role: 'Trésorier·e', subject: 'Tes comptes de campagne', body });
}

function round2(s: GameState) {
  const P = s.fr.pres;
  const [a, b] = P.finalists!;
  const r = secondRound(s, a, b, 0.06);
  const winner = r.a > r.b ? a : b;
  P.winner = winner;
  P.r2 = { [a]: Math.round(r.a * 100) / 100, [b]: Math.round(r.b * 100) / 100 };
  P.phase = 'fini';
  const colorOf = (id: string) => s.parties[P.candidates.find((c) => c.polId === id)!.partyId]?.color ?? '#888';
  smsAfterElection(s, winner);
  afterElection(s, winner);
  s.elections.push({ day: s.day, countryId: '250', type: 'presidentielle', title: `Présidentielle ${P.year ?? 2027} — second tour`, round: 2, results: [a, b].map((id) => ({ id, name: s.pols[id].name, color: colorOf(id), pct: P.r2![id] })).sort((x, y) => y.pct - x.pct), turnout: Math.round(r.turnout * 10) / 10, winner, map: deptMap(s, { [a]: r.a, [b]: r.b }, (id) => P.candidates.find((c) => c.polId === id)!.partyId, colorOf) });
  const idx = s.elections.length - 1;
  addNews(s, '250', `${s.pols[winner].name} est élu·e président·e de la République avec ${P.r2[winner].toFixed(1)} %`, 'election', 'France 2', 'neu');
  for (const pl of s.players) {
    if (pl.countryId !== '250') continue;
    const won = pl.polId === winner;
    sendMsg(s, pl, { kind: 'election', urgent: true, from: 'Soirée électorale', role: '20h00', subject: won ? 'TU ES ÉLU·E PRÉSIDENT·E DE LA RÉPUBLIQUE' : `${s.pols[winner].name} est élu·e`, body: won ? `${(P.r2[winner] ?? 0).toFixed(2)} % des voix. La passation de pouvoir aura lieu le 14 mai à l'Élysée. Il va falloir nommer un Premier ministre… et peut-être dissoudre.` : 'Le pays a choisi.', ref: { tpl: '_election', p: { idx } } });
    if (won) {
      const o = pl.objectives.find((x) => x.id === 'gagner');
      if (o) o.done = true;
      pl.score += 500;
    }
  }
}

function passation(s: GameState) {
  const fr = s.countries['250'];
  const winner = s.fr.pres.winner!;
  const old = fr.leaderId!;
  const oldPl = playerOfPol(s, old);
  s.pols[old].role = 'Ancien·ne président·e de la République';
  fr.leaderId = winner;
  fr.leader = s.pols[winner].name;
  s.pols[winner].role = 'Président·e de la République';
  s.pols[winner].mandates.push('president');
  fr.approval = clamp((s.fr.pres.r2?.[winner] ?? s.fr.pres.r1?.[winner] ?? 52) + 5, 40, 70);
  const gov = s.govs['250'];
  gov.headId = winner;
  gov.since = s.day;
  gov.termEnd = s.day + 365 * 5;
  gov.graceUntil = s.day + BALANCE.graceDays;
  gov.laws = [];
  formGovernment(s, fr, gov, winner);
  addNews(s, '250', `Passation de pouvoir à l'Élysée : ${s.pols[winner].name} succède à ${s.pols[old].name}`, 'institutions', 'TF1');
  if (oldPl) {
    oldPl.mode = 'carriere';
    oldPl.creneauxMax = 7;
    sendMsg(s, oldPl, { kind: 'report', urgent: true, from: oldPl.staff.conseiller, role: 'Conseiller·e', subject: 'Fin de ton mandat', body: 'Tu quittes l\'Élysée. Tu restes une figure politique : tu peux continuer à jouer dans l\'opposition, préparer ton retour… ou écrire tes mémoires.' });
  }
  const pl = playerOfPol(s, winner);
  if (pl) {
    pl.mode = 'nation';
    pl.creneauxMax = 8;
    sendMsg(s, pl, {
      kind: 'event', urgent: true, from: pl.staff.conseiller, role: 'Secrétaire général·e de l\'Élysée', subject: 'Dissoudre l\'Assemblée nationale ?',
      body: `Ton Premier ministre est ${s.pols[gov.pmId!].name}. L'Assemblée actuelle ne t'est pas favorable : ton camp n'y a que ${campSeats(s, fr, gov)} sièges sur 577.\n\nTu peux dissoudre pour obtenir une majorité… ou tenter de gouverner avec cette Assemblée.`,
      choices: [{ id: 'dissoudre', label: 'Dissoudre : législatives dans 5 semaines', tag: 'Pari' }, { id: 'garder', label: 'Gouverner avec cette Assemblée', tag: 'Prudence' }],
      ref: { tpl: '_dissolution', p: {} },
    });
  } else if (campSeats(s, fr, gov) < 220 && R.chance(0.75)) {
    dissolve(s, fr);
  }
  startPresidential(s, (s.fr.pres.year ?? 2027) + 5);
}

/** Cycle infini (K-22) : prépare la présidentielle suivante, cinq ans plus tard. */
export function startPresidential(s: GameState, year: number) {
  let r1 = dayOf(s, `${year}-04-10`);
  while (dateOf(s, r1).getUTCDay() !== 0) r1++;
  const fr = s.countries['250'];
  const ch = fr.chambers[0];
  const candidates: Candidacy[] = [];
  const president = fr.leaderId ? s.pols[fr.leaderId] : undefined;
  const termOk = (p: Politician) => p.mandates.filter((m) => m === 'president').length < 2;
  for (const pid of fr.parties) {
    const party = s.parties[pid];
    if (!party || party.members < 6000) continue;
    const members = Object.values(s.pols).filter((p) => p.partyId === pid && p.alive && p.countryId === '250');
    let cand: Politician | undefined;
    if (president && president.partyId === pid && termOk(president)) cand = president;
    else {
      const leader = party.leaderId ? s.pols[party.leaderId] : undefined;
      const pool = [leader, ...members.sort((a, b) => b.notoriete + b.credibilite - (a.notoriete + a.credibilite))].filter((p): p is Politician => !!p && p.alive && !(president?.id === p.id && !termOk(p)));
      cand = pool[0];
    }
    if (!cand) continue;
    const seats = ch?.groups.filter((g) => g.partyIds.includes(pid)).reduce((a, g) => a + g.seats, 0) ?? 0;
    const bias = Math.log((seats + 5) / 577) * 0.9 + Math.log(party.elus / 2000 + 0.3) * 0.25 + (president?.id === cand.id ? 0.3 : 0);
    const isPlayer = !!playerOfPol(s, cand.id);
    candidates.push({ polId: cand.id, partyId: pid, status: isPlayer ? 'retire' : 'declare', bias, momentum: 0, parrainages: 0, promesses: Math.round(party.elus * 0.12), validated: false, enthusiasm: 50 });
  }
  for (const pl of s.players) {
    if (pl.countryId === '250' && !candidates.find((c) => c.polId === pl.polId)) candidates.push({ polId: pl.polId, partyId: pl.partyId ?? '', status: 'retire', bias: -1.6, momentum: 0, parrainages: 0, promesses: 0, validated: false, enthusiasm: 50 });
  }
  s.fr.pres = {
    year, round1: r1, round2: r1 + 14, parrOpen: r1 - 72, parrClose: r1 - 37, listDay: r1 - 33, candidates, phase: 'precampagne',
    debates: [r1 - 87, r1 - 24], debatT2: r1 + 10, passation: r1 + 26, debatsPlus: planDebats(r1),
  };
  fr.nextElection = dateOf(s, r1).toISOString().slice(0, 10);
  addNews(s, '250', `Présidentielle ${year} : la course est lancée, ${candidates.filter((c) => c.status !== 'retire').length} prétendants déjà sur les rangs`, 'campagne', 'Le Monde');
}

export function campSeats(s: GameState, c: Country, gov: Government) {
  const parties = majorityParties(s, gov);
  const ch = c.chambers[0];
  return ch.groups.filter((g) => g.partyIds.some((p) => parties.has(p))).reduce((a, g) => a + g.seats, 0);
}

export function dissolve(s: GameState, c: Country) {
  const d = new Date(Date.parse(s.start) + (s.day + 35) * 86400000);
  c.nextElection = d.toISOString().slice(0, 10);
  c.electionType = 'Législatives';
  const g = s.govs[c.id];
  if (g) g.lastDissolution = s.day;
  addNews(s, c.id, `${c.leader} dissout l'Assemblée nationale : législatives anticipées le ${fmtDay(s, s.day + 35)}`, 'institutions', 'franceinfo');
}

/** Formation d'un gouvernement autour d'un chef d'État. */
export function formGovernment(s: GameState, c: Country, gov: Government, headId: string) {
  const head = s.pols[headId];
  const pool = Object.values(s.pols).filter((p) => p.countryId === c.id && p.alive && p.id !== headId && !p.playerId && (p.partyId === head.partyId || (p.partyId && dist(s.parties[p.partyId].ideo, head.ideo) < 0.18)));
  pool.sort((a, b) => b.stats.competence + b.notoriete / 2 - (a.stats.competence + a.notoriete / 2));
  const take = () => pool.shift();
  const pm = take();
  if (pm) {
    gov.pmId = pm.id;
    pm.role = 'Premier ministre';
    c.hog = pm.id;
  }
  const portfolios = ['Intérieur', 'Économie et Finances', 'Justice', 'Armées', 'Affaires étrangères', 'Santé', 'Éducation', 'Travail', 'Écologie', 'Comptes publics', 'Agriculture', 'Porte-parole'];
  gov.ministers = [];
  for (const pf of portfolios) {
    let m = take();
    if (!m) {
      const g = R.chance(0.45) ? 'F' : 'H';
      m = { id: uid(s, 'min'), name: genName(R, g, 'France'), gender: g, age: R.int(35, 65), countryId: c.id, partyId: head.partyId, role: '', background: 'militant', traits: [], ideo: { ...head.ideo }, stats: { charisme: R.int(30, 70), eloquence: R.int(30, 70), competence: R.int(35, 80), integrite: R.int(30, 85), ambition: R.int(30, 85), loyaute: R.int(30, 90), imprevisibilite: R.int(5, 60), reseau: R.int(20, 70) }, notoriete: R.int(5, 30), sympathie: 0, credibilite: 45, segImage: {}, skeletons: [], real: false, alive: true, avatar: { skin: R.int(0, 5), hair: g === 'F' ? R.int(3, 6) : R.int(0, 3), hairColor: R.int(0, 5), face: R.int(0, 2), glasses: R.chance(0.3), beard: false, suit: R.int(0, 5) }, mandates: [], fatigue: 0 } as Politician;
      s.pols[m.id] = m;
    }
    m.role = `Ministre (${pf})`;
    gov.ministers.push({ portfolio: pf, polId: m.id });
  }
}

export function majorityParties(s: GameState, gov: Government): Set<string> {
  const set = new Set<string>();
  const add = (id?: string) => {
    const p = id ? s.pols[id] : undefined;
    if (p?.partyId) set.add(p.partyId);
  };
  add(gov.headId);
  add(gov.pmId);
  for (const m of gov.ministers) add(m.polId);
  if (gov.countryId === '250' && gov.headId === 'macron') ['fr_re', 'fr_modem', 'fr_hor', 'fr_lr'].forEach((x) => set.add(x));
  return set;
}

// ---------- Législatives (France) ----------
export function frenchLegislatives(s: GameState) {
  const fr = s.countries['250'];
  const res = legislatives577(s).summary;
  s.fr.lastLeg = s.day;
  s.fr.legBonus = undefined; // la campagne menée depuis l'Élysée ne vaut que pour cette élection
  fr.electionType = undefined;
  fr.nextElection = undefined;
  const idx = s.elections.length - 1;
  for (const pl of s.players) if (pl.countryId === '250') sendMsg(s, pl, { kind: 'election', urgent: true, from: 'Soirée électorale', role: '20h00', subject: 'Résultats des législatives', body: res, ref: { tpl: '_election', p: { idx } } });
}

/** Élection législative générique (tous pays) : recalcule la chambre basse. Retourne un résumé. */
export function legislativeElection(s: GameState, c: Country, presidentBonus = 0.3): string {
  const ch = c.chambers[0];
  const head = c.leaderId ? s.pols[c.leaderId] : undefined;
  const opts: Option[] = c.parties
    .map((pid) => s.parties[pid])
    .filter((p) => p && p.members > 50)
    .map((p) => {
      const members = Object.values(s.pols).filter((q) => q.partyId === p.id && q.alive);
      const candMember = members.find((q) => candidacyOf(s, q.id));
      const leader = candMember ?? (p.leaderId ? s.pols[p.leaderId] : undefined) ?? members.sort((a, b) => b.notoriete - a.notoriete)[0];
      const cand = leader ? candidacyOf(s, leader.id) : undefined;
      const curSeats = ch.groups.filter((g) => g.partyIds.includes(p.id)).reduce((a, g) => a + g.seats, 0);
      const base = Math.log((curSeats + 6) / ch.seats) * 0.9 + Math.log(p.elus / 2000 + 0.3) * 0.25 + Math.log(p.members / 50000 + 0.2) * 0.2;
      return { id: p.id, ideo: p.ideo, bias: base + (cand ? cand.momentum * 0.5 : 0) + (head?.partyId === p.id ? presidentBonus : 0), pol: leader };
    });
  const { shares, turnout } = computeShares(s, opts, 0.08);
  const fixedSmall = c.id === '250' ? 28 : 0;
  const pow = c.id === '826' ? 2.1 : c.id === '250' ? 1.7 : c.id === '840' ? 2.5 : 1.08;
  const eligible = Object.entries(shares).filter(([, v]) => v >= (c.id === '250' ? 2 : 3));
  const w = eligible.map(([id, v]) => [id, Math.pow(v, pow)] as [string, number]);
  const tw = w.reduce((a, [, v]) => a + v, 0);
  const avail = ch.seats - fixedSmall;
  const groups: Chamber['groups'] = [];
  let given = 0;
  for (const [id, v] of w) {
    const seats = Math.round((v / tw) * avail);
    given += seats;
    const p = s.parties[id];
    groups.push({ id, name: p.name, short: p.short, color: p.color, seats, ideo: { ...p.ideo }, partyIds: [id] });
  }
  if (groups.length) groups.sort((a, b) => b.seats - a.seats)[0].seats += avail - given;
  if (fixedSmall) groups.push({ id: 'liot', name: 'Divers et régionalistes', short: 'DIV', color: '#d4a017', seats: fixedSmall, ideo: I(10, 10, 0, 5, 10), partyIds: [] });
  groups.sort((a, b) => a.ideo.eco + a.ideo.souv * 0.5 - (b.ideo.eco + b.ideo.souv * 0.5));
  ch.groups = groups;
  const sorted = Object.entries(shares).sort((a, b) => b[1] - a[1]);
  s.elections.push({ day: s.day, countryId: c.id, type: 'legislatives', title: `Législatives — ${c.name}`, results: sorted.map(([id, v]) => ({ id, name: s.parties[id].name, color: s.parties[id].color, pct: Math.round(v * 10) / 10, seats: groups.find((g) => g.id === id)?.seats ?? 0 })), turnout: Math.round(turnout * 0.9), winner: groups.slice().sort((a, b) => b.seats - a.seats)[0]?.id ?? '' });
  const top = groups.slice().sort((a, b) => b.seats - a.seats);
  const maj = Math.floor(ch.seats / 2) + 1;
  addNews(s, c.id, `${c.name} — législatives : ${top[0].short} en tête avec ${top[0].seats} sièges${top[0].seats >= maj ? ' (majorité absolue)' : ' (pas de majorité absolue)'}`, 'election');
  return `${top.map((g) => `• ${g.name} : ${g.seats} sièges`).join('\n')}\n\nMajorité absolue : ${maj} sièges.`;
}

// ======================================================================
// PARLEMENT : VOTE DES LOIS
// ======================================================================

export interface VoteResult {
  pour: number;
  contre: number;
  abst: number;
  byGroup: Record<string, 'pour' | 'contre' | 'abst'>;
  seats: ('pour' | 'contre' | 'abst')[];
}

/** Branchements sur les votes (le mode Élysée : l'humeur des groupes de la majorité, les frondeurs). */
export const VOTE_HOOKS: ((s: GameState, groupId: string, partyIds: string[]) => number)[] = [];
export function voteChamber(s: GameState, c: Country, ch: Chamber, law: LawDef, gov: Government, bonus = 0, groupBonus: Record<string, number> = {}): VoteResult {
  const maj = majorityParties(s, gov);
  const head = s.pols[gov.headId];
  const demoDocile = Math.max(0, (60 - c.democracy) / 60);
  const minister = gov.ministers.find((m) => m.portfolio === law.portfolio);
  const mComp = minister ? (s.pols[minister.polId].stats.competence - 50) / 250 : 0;
  const nego = head.traits.includes('negociateur') ? 0.12 : 0;
  const grace = gov.graceUntil && gov.graceUntil > s.day ? BALANCE.graceVoteBonus * ((gov.graceUntil - s.day) / BALANCE.graceDays) : 0;
  const byGroup: VoteResult['byGroup'] = {};
  const seats: VoteResult['seats'] = [];
  let pour = 0;
  let contre = 0;
  let abst = 0;
  for (const g of ch.groups) {
    if (g.id === 'vac') {
      for (let i = 0; i < g.seats; i++) seats.push('abst');
      continue;
    }
    const inMaj = g.partyIds.some((p) => maj.has(p));
    const lawIdeo = law.id === 'loi_finances' ? head.ideo : law.ideo;
    let score = (law.id === 'loi_finances' && !inMaj ? -0.45 : 0) + 0.85 - 3.0 * dist(g.ideo, lawIdeo) + (inMaj ? 0.45 + grace : -0.12 + grace * 0.4) + demoDocile * (inMaj ? 0.6 : 0.35) + mComp + nego + bonus + (groupBonus[g.id] ?? 0) + VOTE_HOOKS.reduce((a2, h) => a2 + h(s, g.id, g.partyIds), 0) + R.normal(0, 0.12);
    if (law.authoritarian) score -= (inMaj ? 1.0 : 1.3) * (c.democracy / 100);
    const v: 'pour' | 'contre' | 'abst' = score > 0.18 ? 'pour' : score < -0.12 ? 'contre' : 'abst';
    byGroup[g.id] = v;
    const dissent = Math.round(g.seats * R.range(0.02, 0.12));
    for (let i = 0; i < g.seats; i++) {
      let vv = v;
      if (i < dissent) vv = v === 'pour' ? (R.chance(0.6) ? 'abst' : 'contre') : v === 'contre' ? 'abst' : R.chance(0.5) ? 'pour' : 'contre';
      seats.push(vv);
      if (vv === 'pour') pour++;
      else if (vv === 'contre') contre++;
      else abst++;
    }
  }
  return { pour, contre, abst, byGroup, seats };
}

export interface LawOutcome {
  ok: boolean;
  text: string;
  an: VoteResult;
  senat?: VoteResult;
  censure?: { pour: number; needed: number; fell: boolean };
  cc?: boolean;
}

/** Propose une loi : vote, 49.3 éventuel, Sénat, Conseil constitutionnel. */
/** Bonus de vote par groupe : négociations (L-15) et pacte entre joueurs (S-05). */
export function dealBonus(s: GameState, pl: Player, ch: Chamber, deals?: Record<string, string>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const g of ch.groups) {
    const d = deals?.[g.id] ? DEALS.find((x) => x.id === deals[g.id]) : undefined;
    if (d) out[g.id] = d.bonus;
    for (const pact of s.pacts ?? []) {
      if (pact.status !== 'actif' || !pact.clauses.includes('lois') || pact.from !== pl.id) continue;
      const B = s.players.find((p) => p.id === pact.to);
      if (B?.partyId && g.partyIds.includes(B.partyId)) out[g.id] = (out[g.id] ?? 0) + 0.6;
    }
  }
  return out;
}

export function proposeLaw(s: GameState, pl: Player, lawId: string, use493 = false, param?: number, deals?: Record<string, string>): LawOutcome {
  const c = s.countries[pl.countryId];
  const gov = s.govs[c.id];
  const law = lawWithParam(LAW_BY_ID[lawId], param);
  const ch = c.chambers[0];
  const isFr = c.id === '250';
  const gb = dealBonus(s, pl, ch, deals);
  // le prix des négociations, payé que la loi passe ou non
  const me = s.pols[pl.polId];
  const party = pl.partyId ? s.parties[pl.partyId] : null;
  for (const d of Object.values(deals ?? {})) {
    if (d === 'amendement') nudge(me, { cred: -0.5 });
    if (d === 'poste' && party) party.cohesion = clamp(party.cohesion - 3, 0, 100);
    if (d === 'enveloppe') mods(gov).deficit += 0.05;
    if (d === 'circo') pl.flags.circosPromises = (pl.flags.circosPromises ?? 0) + 1;
  }
  const an = voteChamber(s, c, ch, law, gov, 0, gb);
  let ok = an.pour > an.contre;
  let text = '';
  let censure: LawOutcome['censure'];
  let senat: VoteResult | undefined;
  let cc = false;
  const ls: LawState = { id: lawId, uid: uid(s, 'l'), status: 'projet', day: s.day, param, votes: { pour: an.pour, contre: an.contre, abst: an.abst, byGroup: an.byGroup } };
  if (use493 && isFr && lawId !== 'loi_finances') gov.used493Session = sessionOf(s, s.day);
  if (gov.usedArt16) {
    ls.via493 = true;
    c.democracy = clamp(c.democracy - 2, 0, 100);
    ok = true;
    text = 'Adoptée par décret : tu gouvernes avec les pleins pouvoirs, sans vote du Parlement.';
  } else if (use493 && isFr) {
    ls.via493 = true;
    const maj = majorityParties(s, gov);
    let cens = 0;
    for (const g of ch.groups) {
      if (g.partyIds.some((p) => maj.has(p)) || g.id === 'vac') continue;
      const opp = dist(g.ideo, law.ideo) > 0.22 || dist(g.ideo, s.pols[gov.headId].ideo) > 0.3;
      if (opp && R.chance(0.85)) cens += g.seats;
    }
    const needed = 289;
    const fell = cens >= needed;
    censure = { pour: cens, needed, fell };
    nudge(s.pols[gov.headId], { symp: -4, cred: -1 });
    c.approval = clamp(c.approval - 3, 2, 95);
    if (fell) {
      ok = false;
      text = `49.3 : la motion de censure est ADOPTÉE (${cens} voix, il en fallait ${needed}). Le gouvernement tombe !`;
      governmentFalls(s, pl, c, gov);
    } else {
      ok = true;
      text = `49.3 : la motion de censure échoue (${cens} voix sur ${needed} nécessaires). La loi est adoptée sans vote.`;
    }
  } else {
    text = ok ? `Adoptée à l'Assemblée : ${an.pour} pour, ${an.contre} contre, ${an.abst} abstentions.` : `Rejetée : ${an.pour} pour, ${an.contre} contre.`;
  }
  if (ok && isFr && c.chambers[1] && !gov.usedArt16) {
    senat = voteChamber(s, c, c.chambers[1], law, gov);
    if (senat.pour <= senat.contre) text += `\nLe Sénat rejette le texte (${senat.pour} pour, ${senat.contre} contre). L'Assemblée a le dernier mot : adoption après navette.`;
    else text += `\nLe Sénat vote le texte (${senat.pour} pour, ${senat.contre} contre).`;
  }
  if (ok && law.constitutional) {
    const total = an.pour + an.contre + (senat ? senat.pour + senat.contre : 0);
    const yes = an.pour + (senat?.pour ?? 0);
    if (yes / Math.max(1, total) < 0.6) {
      ok = false;
      text += `\nRévision constitutionnelle : il faut 3/5 des parlementaires réunis en Congrès. Échec (${Math.round((yes / Math.max(1, total)) * 100)} %). Tu peux tenter un référendum.`;
      ls.status = 'rejetee';
    }
  }
  const ccMuzzled = gov.laws.some((l) => l.id === 'justice_ordres' && l.status === 'adoptee');
  if (ok && (law.authoritarian || law.constitutional) && c.democracy >= 35 && !ccMuzzled) {
    if (R.chance(0.55 * (c.democracy / 100) + 0.1)) {
      ok = false;
      cc = true;
      text += `\nLe Conseil constitutionnel CENSURE la loi : contraire aux libertés fondamentales.`;
      ls.status = 'censuree';
    }
  }
  if (ok) {
    ls.status = 'adoptee';
    applyLaw(s, c, gov, law);
  } else if (ls.status === 'projet') ls.status = 'rejetee';
  gov.laws.push(ls);
  return { ok, text, an, senat, censure, cc };
}

/** Session parlementaire (d'octobre à juin) : sert à la limite du 49.3 (L-06). */
export function sessionOf(s: GameState, day: number) {
  const d = dateOf(s, day);
  return d.getUTCMonth() >= 9 ? d.getUTCFullYear() : d.getUTCFullYear() - 1;
}
export function can493(s: GameState, gov: Government, lawId: string) {
  return lawId === 'loi_finances' || gov.used493Session !== sessionOf(s, s.day);
}

export function applyLaw(s: GameState, c: Country, gov: Government, law: LawDef) {
  const m = mods(gov);
  const fx = law.fx;
  // M-07 · effets à retardement : une partie de l'effet économique n'arrive que 1 à 3 ans plus tard
  const now = 0.35;
  if (fx.growth) m.growth += fx.growth * now;
  if (fx.unemployment) m.unemployment += fx.unemployment * now;
  if (fx.growth || fx.unemployment) {
    (s.delayed ??= []).push({ day: s.day + R.int(400, 1000), countryId: c.id, label: law.name, fx: { growth: (fx.growth ?? 0) * (1 - now), unemployment: (fx.unemployment ?? 0) * (1 - now), approval: (fx.growth ?? 0) > 0 || (fx.unemployment ?? 0) < 0 ? 2 : -1 } });
  }
  if (fx.deficit) m.deficit += fx.deficit;
  if (fx.tension) m.tension = clamp(m.tension + fx.tension, 0, 100);
  if (fx.democracy) c.democracy = clamp(c.democracy + fx.democracy, 0, 100);
  if (fx.stability) c.stability = clamp(c.stability + fx.stability, 0, 100);
  const head = s.pols[gov.headId];
  if (fx.seg) nudge(head, { seg: fx.seg });
  if (fx.seg) {
    const tot = Object.values(fx.seg).reduce((a, b) => a + b, 0);
    c.approval = clamp(c.approval + tot * 0.08, 2, 95);
  }
  addNews(s, c.id, `${c.name} : la loi « ${law.name} » est adoptée`, 'lois');
  if (law.authoritarian) addNews(s, c.id, `Inquiétude internationale après l'adoption de « ${law.name} »`, 'international', 'Reuters', 'neg');
}

export function governmentFalls(s: GameState, pl: Player, c: Country, gov: Government) {
  const pm = gov.pmId ? s.pols[gov.pmId] : undefined;
  if (pm) pm.role = 'Ancien Premier ministre';
  addNews(s, c.id, `Le gouvernement ${pm ? pm.name.split(' ').slice(-1)[0] : ''} est renversé par l'Assemblée`, 'institutions', 'franceinfo', 'neg');
  formGovernment(s, c, gov, gov.headId);
  sendMsg(s, pl, { kind: 'info', urgent: false, from: pl.staff.conseiller, role: 'Secrétaire général·e', subject: 'Ton gouvernement est tombé', body: `Un gouvernement intérimaire est formé autour de ${s.pols[gov.pmId!].name}. Il va falloir trouver un Premier ministre qui ne sera pas censuré.` });
  (pl.stats2 ??= {}).censures = (pl.stats2.censures ?? 0) + 1;
  // M-05 : choisir un Premier ministre capable de survivre à la censure
  s.scheduled.push({ day: s.day + 1, playerId: pl.id, tpl: 'choisir_pm', p: {} });
}

// ======================================================================
// ÉCONOMIE ET MONDE (chaque mois)
// ======================================================================

export function monthlyWorld(s: GameState) {
  const hormuzShock = s.world.hormuz / 100;
  s.world.oil = clamp(s.world.oil + R.normal((70 + hormuzShock * 55 - s.world.oil) * 0.15, 4), 45, 190);
  s.world.hormuz = clamp(s.world.hormuz + R.normal(-1.2, 4), 0, 100);
  s.world.tension = clamp(s.world.tension + R.normal(-0.3, 2), 10, 100);
  s.world.growth = clamp(s.world.growth + R.normal((3 - (s.world.oil - 80) / 60 - s.world.growth) * 0.2, 0.08), -2, 5);
  for (const c of Object.values(s.countries)) {
    const gov = s.govs[c.id];
    const playerLed = s.players.some((p) => p.countryId === c.id && isHeadOfState(s, p));
    const trend = (c.region === 'Afrique' ? 3.5 : c.region === 'Asie' ? 3.8 : c.region === 'Europe' ? 1 : 2) + (s.world.growth - 2.6) * 0.5;
    const oilFx = c.oil > 50 ? (s.world.oil - 85) / 100 : -(s.world.oil - 85) / 150;
    const m = gov ? mods(gov) : undefined;
    const budgetFx = gov ? budgetEffects(gov) : { growth: 0, deficit: 0, approval: 0 };
    const target = trend + oilFx + (m?.growth ?? 0) + budgetFx.growth - (c.atWar.length ? 0.6 : 0) - (c.stability < 25 ? 1.5 : 0);
    c.growth = Math.round((c.growth + (target - c.growth) * 0.12 + R.normal(0, 0.12)) * 100) / 100;
    c.unemployment = Math.round(clamp(c.unemployment - (c.growth - 1.3) * 0.035 + (m ? m.unemployment * 0.02 : 0) + R.normal(0, 0.04), 1.5, 35) * 100) / 100;
    c.inflation = Math.round(clamp(c.inflation + ((2 + (s.world.oil - 80) / 40) - c.inflation) * 0.08 + R.normal(0, 0.1), -2, 80) * 100) / 100;
    if (gov) c.deficit = Math.round(clamp(c.deficit + ((5.4 + (m?.deficit ?? 0) + budgetFx.deficit - (c.growth - 1) * 0.4) - c.deficit) * 0.15, -5, 20) * 100) / 100;
    c.debt = Math.round(clamp(c.debt + c.deficit / 12 - ((c.growth + c.inflation) / 1200) * c.debt, 0, 400) * 10) / 10;
    if (playerLed && gov) {
      const head = s.pols[gov.headId];
      const comp = gov.ministers.reduce((a, mm) => a + (s.pols[mm.polId]?.stats.competence ?? 50), 0) / Math.max(1, gov.ministers.length);
      const inGrace = !!gov.graceUntil && gov.graceUntil > s.day;
      const delta = (c.growth - 1) * 0.5 - (c.inflation - 2.5) * 0.25 + (comp - 55) * 0.03 + (inGrace ? 0.3 : -0.5) + (42 - c.approval) * 0.045 + budgetFx.approval + (m ? (40 - m.tension) * 0.015 : 0) + R.normal(0, 0.8);
      c.approval = clamp(c.approval + delta, 2, 95);
      head.sympathie = clamp((c.approval - 50) * 1.6, -100, 100);
      if (m) m.tension = clamp(m.tension + R.normal(0.5, 2) + (c.inflation - 3) * 0.3, 0, 100);
      gov.history.push({ day: s.day, approval: Math.round(c.approval), democracy: Math.round(c.democracy) });
    } else {
      c.approval = clamp(c.approval + (40 - c.approval) * 0.05 + (c.growth - 1.5) * 0.3 + R.normal(0, 1.5), 3, 90);
    }
    c.stability = clamp(c.stability + ((c.democracy * 0.5 + 35 - (c.atWar.length ? 15 : 0)) - c.stability) * 0.02 + R.normal(0, 1), 0, 100);
    // élections dans les autres pays
    if (c.nextElection && !playerLed && c.id !== '250' && s.day >= dayOf(s, c.nextElection)) foreignElection(s, c);
    // coups d'État
    if (!playerLed && c.democracy < 40 && c.stability < 22 && R.chance(0.008)) coup(s, c);
  }
  worldNews(s);
}

export function budgetEffects(gov: Government) {
  const b = gov.budget;
  const spend = b.social + b.education + b.sante + b.defense + b.securite + b.ecologie;
  const t = taxEffects(b.taxes);
  const n = nichesEffects(b);
  return {
    growth: -b.impots * 0.04 + spend * 0.012 + t.growth + n.growth,
    deficit: -b.impots * 0.18 + spend * 0.09 + t.deficit + n.deficit,
    approval: -b.impots * 0.06 + (b.social + b.sante + b.education) * 0.025 + t.approval + n.approval,
  };
}

// ---------- 2A-32 niches fiscales, 2A-33 lutte contre la fraude, 2L-03 Livret A ----------
export const NICHES: { id: string; name: string; recettes: number; seg: Record<string, number>; growth?: number }[] = [
  { id: 'emploi_domicile', name: 'Crédit d\'impôt pour l\'emploi à domicile', recettes: 0.17, seg: { retraites: -2, cadres: -1.5 } },
  { id: 'dons', name: 'Réduction d\'impôt pour les dons', recettes: 0.06, seg: { cadres: -1, retraites: -0.5 } },
  { id: 'locatif', name: 'Avantages pour l\'investissement locatif', recettes: 0.05, seg: { retraites: -1, cadres: -0.8 }, growth: -0.02 },
  { id: 'cir', name: 'Crédit d\'impôt recherche', recettes: 0.25, seg: { cadres: -1, artisans: -0.5 }, growth: -0.06 },
];
export function nichesEffects(b: Budget) {
  let deficit = 0;
  let growth = 0;
  for (const n of NICHES) if (b.niches?.[n.id]) {
    deficit -= n.recettes;
    growth += n.growth ?? 0;
  }
  deficit += (b.fraude ?? 0) * 0.012;
  const la = (b.livretA ?? 2.4) - 2.4;
  growth -= la * 0.02;
  return { deficit, growth, approval: la * 0.03 };
}

// ---------- M-10 · Les vrais impôts ----------
export const TAX_BASE: Taxes = { tva: 20, ir: 0, is: 25, csg: 9.2, fonciere: 0, succession: 0 };
export const TAX_LINES: { k: keyof Taxes; name: string; min: number; max: number; step: number; unit: string; help: string }[] = [
  { k: 'tva', name: 'TVA (taux normal)', min: 15, max: 25, step: 0.5, unit: ' %', help: 'Rapporte gros, mais pèse sur tout le monde, surtout les petits revenus.' },
  { k: 'ir', name: 'Impôt sur le revenu (barème)', min: -20, max: 20, step: 1, unit: ' %', help: 'Payé surtout par les classes moyennes et aisées.' },
  { k: 'is', name: 'Impôt sur les sociétés', min: 15, max: 35, step: 0.5, unit: ' %', help: 'Le baisser attire les entreprises, le monter fait rentrer de l\'argent.' },
  { k: 'csg', name: 'CSG', min: 7, max: 12, step: 0.1, unit: ' %', help: 'Prélevée sur presque tous les revenus, retraites comprises.' },
  { k: 'fonciere', name: 'Taxe foncière', min: -30, max: 30, step: 5, unit: ' %', help: 'Payée par les propriétaires, souvent retraités.' },
  { k: 'succession', name: 'Droits de succession', min: -50, max: 50, step: 5, unit: ' %', help: 'Très impopulaire, même chez ceux qui ne la paient pas.' },
];
/** Effets mensuels d'un barème (écart au barème de départ). Recettes en points de PIB. */
export function taxEffects(t?: Taxes) {
  if (!t) return { growth: 0, deficit: 0, approval: 0, recettes: 0 };
  const d = { tva: t.tva - TAX_BASE.tva, ir: t.ir - TAX_BASE.ir, is: t.is - TAX_BASE.is, csg: t.csg - TAX_BASE.csg, fonciere: t.fonciere - TAX_BASE.fonciere, succession: t.succession - TAX_BASE.succession };
  const recettes = d.tva * 0.33 + d.ir * 0.03 + d.is * 0.11 + d.csg * 0.5 + d.fonciere * 0.012 + d.succession * 0.004;
  return {
    recettes,
    deficit: -recettes,
    growth: -d.tva * 0.05 - d.ir * 0.006 - d.is * 0.035 - d.csg * 0.04 - d.fonciere * 0.001,
    approval: -d.tva * 0.12 - d.ir * 0.012 - d.is * 0.008 - d.csg * 0.12 - d.fonciere * 0.006 - d.succession * 0.004,
  };
}
/** Qui gagne, qui perd quand on change un impôt (effet ponctuel sur l'image du chef). */
export function taxSegments(before: Taxes, after: Taxes): Record<string, number> {
  const d = (k: keyof Taxes) => after[k] - before[k];
  const seg: Record<string, number> = {};
  const add = (id: string, v: number) => (seg[id] = (seg[id] ?? 0) + v);
  for (const id of ['ouvriers', 'employes', 'precaires', 'jeunes']) add(id, -d('tva') * 1.2);
  add('retraites', -d('tva') * 0.6 - d('csg') * 1.5 - d('fonciere') * 0.08 - d('succession') * 0.05);
  for (const id of ['cadres', 'intermediaires']) add(id, -d('ir') * 0.12 - d('csg') * 0.6);
  add('artisans', -d('is') * 0.5 - d('succession') * 0.04);
  add('agriculteurs', -d('succession') * 0.06 - d('fonciere') * 0.05);
  return seg;
}

function foreignElection(s: GameState, c: Country) {
  const keep = R.chance(clamp((c.approval - 30) / 30, 0.1, 0.85));
  const old = c.leader;
  if (!keep && c.parties.length > 1) {
    const opp = c.parties.map((p) => s.parties[p]).filter((p) => p && p.id !== s.pols[c.leaderId!]?.partyId).sort((a, b) => b.members - a.members)[0];
    if (opp) {
      let newLeader = opp.leaderId ? s.pols[opp.leaderId] : undefined;
      if (!newLeader) {
        const g = R.chance(0.35) ? 'F' : 'H';
        newLeader = { id: uid(s, 'ldr'), name: genName(R, g, c.region), gender: g, age: R.int(45, 68), countryId: c.id, partyId: opp.id, role: c.leaderTitle, background: 'militant', traits: [], ideo: { ...opp.ideo }, stats: { charisme: 60, eloquence: 60, competence: 60, integrite: 55, ambition: 70, loyaute: 50, imprevisibilite: 30, reseau: 60 }, notoriete: 70, sympathie: 10, credibilite: 55, segImage: {}, skeletons: [], real: false, alive: true, avatar: { skin: R.int(0, 5), hair: 1, hairColor: 1, face: 0, glasses: false, beard: false, suit: 1 }, mandates: [], fatigue: 0 };
        s.pols[newLeader.id] = newLeader;
        opp.leaderId = newLeader.id;
      }
      c.leaderId = newLeader.id;
      c.leader = newLeader.name;
      c.approval = R.int(45, 60);
      addNews(s, c.id, `${c.name} : alternance, ${newLeader.name} (${opp.short}) remporte les élections face au camp de ${old}`, 'monde');
    }
  } else {
    c.approval = clamp(c.approval + 5, 0, 90);
    addNews(s, c.id, `${c.name} : ${old} conserve le pouvoir après les élections`, 'monde');
  }
  const years = c.regime === 'presidentiel' ? 4 + R.int(0, 2) : 4 + R.int(0, 1);
  const d = new Date(Date.parse(s.start) + (s.day + years * 365) * 86400000);
  c.nextElection = d.toISOString().slice(0, 10);
}

function coup(s: GameState, c: Country) {
  const g = 'H';
  const name = `Général ${genName(R, g, c.region).split(' ').slice(-1)[0]}`;
  const id = uid(s, 'junte');
  s.pols[id] = { id, name, gender: g, age: R.int(40, 60), countryId: c.id, partyId: null, role: 'Chef de la junte', background: 'militaire', traits: [], ideo: I(0, 90, 70, 50, -20), stats: { charisme: 50, eloquence: 40, competence: 50, integrite: 30, ambition: 90, loyaute: 30, imprevisibilite: 60, reseau: 50 }, notoriete: 40, sympathie: -10, credibilite: 30, segImage: {}, skeletons: [], real: false, alive: true, avatar: { skin: R.int(1, 5), hair: 0, hairColor: 0, face: 1, glasses: false, beard: false, suit: 5 }, mandates: [], fatigue: 0 };
  addNews(s, c.id, `Coup d'État en ${c.name} : l'armée renverse ${c.leader}`, 'monde', 'Reuters', 'neg');
  c.leader = name;
  c.leaderId = id;
  c.leaderTitle = 'Président de la transition';
  c.regime = 'junte';
  c.democracy = Math.min(c.democracy, 10);
  c.stability = 30;
  c.nextElection = undefined;
}

const WORLD_HEADLINES: ((s: GameState) => [string, string, string] | null)[] = [
  (s) => (s.world.hormuz > 60 ? ['364', `Détroit d'Ormuz : seulement ${R.int(2, 12)} navires ont franchi le passage cette semaine`, 'monde'] : null),
  (s) => ['804', R.pick(['Frappes massives de drones russes sur les infrastructures énergétiques ukrainiennes', 'L\'armée ukrainienne revendique une contre-offensive locale près de Zaporijia', 'Nouvel échange de prisonniers entre Moscou et Kyiv', 'Les émissaires américains attendus à Moscou pour un nouveau round']), 'guerre'],
  (s) => ['376', R.pick(['Israël : les tractations pour former un gouvernement s\'enlisent', 'Herzog consulte les partis après les élections du 27 octobre', 'Gaza : l\'aide humanitaire toujours bloquée aux points de passage', 'Liban : nouvelles frappes israéliennes dans le Sud']), 'monde'],
  (s) => ['840', R.pick(['Washington : les Démocrates préparent leur programme pour le nouveau Congrès', 'Trump menace l\'Europe de nouveaux droits de douane', 'La Fed laisse ses taux inchangés', 'Bras de fer budgétaire au Congrès']), 'monde'],
  (s) => ['156', R.pick(['Pékin annonce de nouvelles manœuvres militaires autour de Taïwan', 'La Chine dévoile un nouveau modèle d\'IA concurrent des américains', 'Exportations chinoises de véhicules électriques : nouveau record', 'Xi Jinping reçoit plusieurs dirigeants africains']), 'monde'],
  (s) => ['729', 'Soudan : l\'ONU alerte sur la famine au Darfour et au Kordofan', 'humanitaire'],
  (s) => ['180', 'RDC : combats entre l\'armée et le M23 au Nord-Kivu', 'guerre'],
  (s) => ['076', R.pick(['Brésil : Flávio Bolsonaro maintient son recours contre la réélection de Lula', 'Lula prépare son quatrième mandat']), 'monde'],
  (s) => ['826', R.pick(['Royaume-Uni : Andy Burnham promet une « nouvelle donne » économique', 'Londres et Bruxelles discutent d\'un rapprochement commercial']), 'monde'],
  (s) => ['276', R.pick(['Allemagne : la coalition de Friedrich Merz sous pression face à l\'AfD', 'Berlin annonce un nouveau plan d\'investissement militaire']), 'monde'],
  (s) => ['862', 'Venezuela : Delcy Rodríguez promet des élections « en temps voulu »', 'monde'],
  (s) => ['724', 'Espagne : dépouillement en cours après les élections générales', 'monde'],
  (s) => [R.pick(['392', '410', '356', '360']), R.pick(['Percée dans la fusion nucléaire annoncée par un consortium international', 'Un laboratoire annonce une IA capable de concevoir de nouveaux médicaments', 'Batteries solides : la production de masse démarre', 'Record mondial de chaleur pour un mois de l\'année']), 'tech'],
];

function worldNews(s: GameState) {
  const n = R.int(3, 6);
  for (let i = 0; i < n; i++) {
    const f = R.pick(WORLD_HEADLINES);
    const r = f(s);
    if (r) addNews(s, r[0], r[1], r[2], R.pick(['Reuters', 'AFP', 'Al Jazeera', 'France 24', 'Le Monde', 'BBC']));
  }
}

export function yearsSince(s: GameState, day: number) {
  return (s.day - day) / 365;
}
export { yearOf };
