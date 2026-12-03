// Les grandes réformes du mode Élysée : un chemin en 9 étapes sur plusieurs mois (annonce, concertation,
// Conseil d'État, Conseil des ministres, Assemblée, Sénat, commission mixte paritaire, Conseil constitutionnel, effets).
// Trois réformes à la fois au maximum. Un effet immédiat (souvent douloureux) et un effet réel qui arrive des mois plus tard.
// Le contenu est dans src/data/json/elysee-reformes.json.
import type { GameState, Player, Reforme, Message } from './types';
import { clamp } from './rng';
import { R, addNews, sendMsg, fmtDay, uid, weekday, cohabPM, nudge } from './core';
import { ctxOf, SPECIAL_HOOKS } from './events';
import { dist } from './ideology';
import { LAW_BY_ID, type LawDef } from '../data/laws';
import { voteChamber, applyLaw, governmentFalls, majorityParties, sessionOf } from './politics';
import { elyseeOn, applyEl, fill, presidentPlayer, sendVoteScene, logMois, type Fx } from './elysee';
import { startCrise } from './crises';
import RJ from '../data/json/elysee-reformes.json';

export interface ReformeDef { id: string; nom: string; ico: string; theme: string; loi: string; resume: string; greve: number; cc: number; immediat: Fx; reel: Fx; delai: [number, number] }
export const REF = RJ as any;
export const REFORMES = REF.reformes as ReformeDef[];
export const REF_BY_ID: Record<string, ReformeDef> = Object.fromEntries(REFORMES.map((r) => [r.id, r]));
export const ETAPES = REF.etapes as { id: string; nom: string; court: string; ico: string; desc: string }[];
export const CONCERTATION = REF.concertation as { sem: number; label: string; desc: string; greve: number; fx: Fx }[];
export const MAX_REFORMES = 3;
/** Ce que coûte le lancement d'une réforme en capital politique (10 à 30 selon sa difficulté). */
export function coutReforme(id: string) {
  const d = REF_BY_ID[id];
  return d ? Math.round(10 + d.greve * 20 + (d.cc > 0.25 ? 5 : 0)) : 10;
}
const T = REF.textes as Record<string, string>;
const REFORM_LAWS = new Set(REFORMES.map((r) => r.loi));

const lc = (t: string) => t.charAt(0).toLowerCase() + t.slice(1);
const ownerOf = (s: GameState, r: Reforme) => (r.by === 'ia' ? undefined : s.players.find((p) => p.id === r.by));
const lawOf = (r: Reforme): LawDef | undefined => LAW_BY_ID[REF_BY_ID[r.id]?.loi];
function log(s: GameState, r: Reforme, text: string, sms = true) {
  r.log.push({ day: s.day, text });
  if (r.log.length > 30) r.log.splice(0, r.log.length - 30);
  const o = ownerOf(s, r);
  if (o && sms) (o.sms ??= []).unshift({ id: uid(s, 'sm'), day: s.day, from: 'Secrétariat général du gouvernement', text: `${REF_BY_ID[r.id]?.ico ?? '📜'} ${text}`, tone: 'neu' });
}

/** Qui peut porter une grande réforme : le président (sans cohabitation) ou le Premier ministre joueur. */
export function reformRole(s: GameState, pl: Player): 'president' | 'pm' | null {
  if (pl.countryId !== '250' || pl.gameOver) return null;
  const g = s.govs['250'];
  if (!g) return null;
  if (s.countries['250'].leaderId === pl.polId) return elyseeOn(s, pl) && !pl.elysee!.cohab ? 'president' : null;
  if (g.pmId === pl.polId && (cohabPM(s, '250')?.id === pl.id || !!pl.flags.pmIA)) return 'pm';
  return null;
}
export function activeReformes(s: GameState, by?: string) {
  return (s.reformes ?? []).filter((r) => r.status === 'encours' && (!by || r.by === by));
}
/** Les grandes lois passent par le chemin des réformes quand on gouverne en mode Élysée. */
export function reformLawBlock(s: GameState, pl: Player, lawId: string): string | null {
  if (activeReformes(s).some((r) => REF_BY_ID[r.id]?.loi === lawId)) return 'Ce texte suit déjà son chemin de grande réforme (voir « Les réformes »).';
  if (REFORM_LAWS.has(lawId) && reformRole(s, pl)) return 'Au pouvoir, une grande réforme prend des mois : lance-la depuis l\'écran « Les réformes ».';
  return null;
}

export function canLaunch(s: GameState, pl: Player, id: string): string | null {
  const def = REF_BY_ID[id];
  if (!def) return 'Réforme inconnue.';
  if (!reformRole(s, pl)) return pl.elysee?.cohab ? 'Cohabitation : c\'est Matignon qui mène les réformes. Toi, tu peux exprimer des réserves.' : 'Seul celui qui gouverne peut lancer une grande réforme.';
  if (activeReformes(s, pl.id).length >= MAX_REFORMES) return `Tu mènes déjà ${MAX_REFORMES} grandes réformes. Il faut en finir une avant d'en lancer une autre.`;
  if (activeReformes(s).some((r) => r.id === id)) return 'Cette réforme est déjà en route.';
  if (s.govs['250']?.laws.some((l) => l.id === def.loi && l.status === 'adoptee')) return 'Cette loi est déjà en vigueur.';
  if (pl.creneaux < 1) return 'Il te faut un rendez-vous libre cette semaine pour l\'annoncer.';
  if (pl.elysee && reformRole(s, pl) === 'president') {
    if (pl.elysee.capital < 20) return 'Sous 20 de capital politique, impossible de lancer une grande réforme : regagne d\'abord du crédit.';
    if (pl.elysee.capital < coutReforme(id)) return `Cette réforme coûte ${coutReforme(id)} de capital politique. Tu n'en as que ${Math.round(pl.elysee.capital)}.`;
  }
  return null;
}

/** Lancer une réforme. pl = undefined pour le Premier ministre de cohabitation non joueur. */
export function launchReforme(s: GameState, pl: Player | undefined, id: string, conc: number, ordo = false): { ok: boolean; text: string } {
  const def = REF_BY_ID[id];
  const co = CONCERTATION.find((c) => c.sem === conc) ?? CONCERTATION[1];
  const r: Reforme = { uid: uid(s, 'rf'), id, by: pl?.id ?? 'ia', start: s.day, etape: 0, until: s.day + 1, conc: co.sem, k: 1, cc: def.cc, status: 'encours', ordo: ordo || undefined, log: [] };
  (s.reformes ??= []).push(r);
  if (s.reformes.length > 40) {
    const all = s.reformes;
    s.reformes = all.filter((x, i) => x.status === 'encours' || (x.status === 'faite' && !x.reelDone) || i >= all.length - 30);
  }
  log(s, r, fill(T.annonce, { nom: def.nom }), false);
  const extra: string[] = [];
  if (pl) {
    const x = ctxOf(s, pl);
    applyEl(x, def.immediat);
    applyEl(x, co.fx);
    pl.creneaux = Math.max(0, pl.creneaux - 1);
    if (pl.elysee && reformRole(s, pl) === 'president') {
      pl.elysee.capital = clamp(pl.elysee.capital - coutReforme(id), 0, 100);
      extra.push(`Capital politique −${coutReforme(id)}.`);
    }
    if (ordo && pl.elysee) {
      pl.elysee.capital = clamp(pl.elysee.capital - 8, 0, 100);
      x.c.democracy = clamp(x.c.democracy - 1, 0, 100);
      extra.push('Par ordonnances : pas de long débat au Parlement, mais capital politique −8 et on t\'accuse de contourner les députés.');
    }
  } else {
    const g = s.govs['250'];
    if (g?.mods && def.immediat.tension) g.mods.tension = clamp(g.mods.tension + def.immediat.tension, 0, 100);
  }
  const who = pl ? s.pols[pl.polId] : s.govs['250']?.pmId ? s.pols[s.govs['250'].pmId!] : undefined;
  addNews(s, '250', `${who?.name ?? 'Le gouvernement'} lance ${lc(def.nom)}${ordo ? ', par ordonnances' : ''}`, 'gouvernement', 'AFP');
  return { ok: true, text: `${fill(T.annonce, { nom: def.nom })}\nConcertation : ${co.sem} semaines. ${extra.join(' ')}`.trim() };
}

function nextWednesday(s: GameState) {
  const wd = weekday(s);
  return s.day + (((3 - wd + 7) % 7) || 7);
}
function oppositionSeats(s: GameState) {
  const g = s.govs['250'];
  const ch = s.countries['250'].chambers[0];
  if (!g || !ch) return 0;
  const maj = majorityParties(s, g);
  return ch.groups.filter((x) => !x.partyIds.some((p) => maj.has(p))).reduce((a, x) => a + x.seats, 0);
}

function strikeRoll(s: GameState, r: Reforme) {
  if (r.greve) return;
  const def = REF_BY_ID[r.id];
  const co = CONCERTATION.find((c) => c.sem === r.conc) ?? CONCERTATION[1];
  const t = s.govs['250']?.mods?.tension ?? 30;
  if (!R.chance(def.greve * co.greve * (0.45 + t / 100))) return;
  r.greve = true;
  log(s, r, `Grève contre « ${lc(def.nom)} » : les syndicats appellent à bloquer le pays.`);
  const pres = presidentPlayer(s);
  if (pres && !pres.elysee!.crise) startCrise(s, pres, 'greve', { cause: lc(def.nom) });
  else {
    const g = s.govs['250'];
    if (g?.mods) g.mods.tension = clamp(g.mods.tension + 6, 0, 100);
    addNews(s, '250', `Grève massive contre ${lc(def.nom)}`, 'social', 'franceinfo', 'neg');
  }
}

function toConseilMinistres(s: GameState, r: Reforme) {
  r.etape = 3;
  r.until = nextWednesday(s);
}
function toAssemblee(s: GameState, r: Reforme) {
  r.etape = 4;
  r.until = s.day + R.int(21, 42) + (oppositionSeats(s) > 300 ? 7 : 0);
  log(s, r, fill(T.an_debut, { nom: REF_BY_ID[r.id].nom }));
  strikeRoll(s, r);
}
function toSenat(s: GameState, r: Reforme) {
  r.etape = 5;
  const pres = presidentPlayer(s);
  r.until = s.day + R.int(21, 42) + ((pres?.elysee?.senat ?? 50) < 35 ? 28 : 0);
}
function toCC(s: GameState, r: Reforme) {
  r.etape = 7;
  const nom = REF_BY_ID[r.id].nom;
  if (oppositionSeats(s) >= 60 && R.chance(0.75)) {
    r.saisi = true;
    r.until = s.day + 28;
    log(s, r, fill(T.cc_saisi, { nom }));
  } else r.until = s.day + 1;
}

/** La décision attendue de celui qui porte la réforme (ou automatique pour le Premier ministre non joueur). */
function ask(s: GameState, r: Reforme, kind: 'ce' | 'vote', body: string, choices: { id: string; label: string; desc?: string; tag?: string }[], urgent: boolean) {
  const o = ownerOf(s, r);
  const def = REF_BY_ID[r.id];
  if (!o) {
    resolveDecision(s, undefined, r, kind, kind === 'ce' ? 'accepter' : 'vote');
    return;
  }
  const m = sendMsg(s, o, {
    kind: 'event', urgent, from: 'Secrétariat général du gouvernement', role: `Réforme · ${ETAPES[r.etape].nom}`, subject: `${def.ico} ${def.nom} : ${kind === 'ce' ? 'l\'avis du Conseil d\'État' : 'le vote à l\'Assemblée'}`,
    body, choices, expires: urgent ? undefined : s.day + 3, ref: { tpl: '_reforme', p: { uid: r.uid, kind } },
  });
  r.wait = m.id;
}

function endStage(s: GameState, r: Reforme) {
  const def = REF_BY_ID[r.id];
  const nom = def.nom;
  const g = s.govs['250'];
  const c = s.countries['250'];
  switch (r.etape) {
    case 0:
      r.etape = 1;
      r.until = s.day + r.conc * 7;
      log(s, r, `Concertation de ${r.conc} semaines sur « ${lc(nom)} ».`, false);
      return;
    case 1:
      strikeRoll(s, r);
      r.etape = 2;
      r.until = s.day + 14;
      log(s, r, fill(T.concertation_fin, { nom }));
      return;
    case 2:
      if (R.chance(0.35)) {
        ask(s, r, 'ce', fill(T.ce_demande, { nom }) + '\n\nSi tu acceptes, le texte est un peu moins ambitieux mais il a moins de risques d\'être censuré à la fin. Si tu passes outre, tu gardes tout… et tu prends le risque.', [
          { id: 'outre', label: 'Passer outre et garder le texte tel quel', desc: 'Risque de censure plus fort au Conseil constitutionnel.', tag: 'Audace' },
          { id: 'accepter', label: 'Accepter les changements', desc: 'Le texte perd un peu de sa force, mais il est sécurisé.', tag: 'Prudence' },
        ], false);
        return;
      }
      log(s, r, fill(T.ce_ok, { nom }));
      toConseilMinistres(s, r);
      return;
    case 3: {
      log(s, r, fill(T.cm, { nom }));
      const pres = presidentPlayer(s);
      // cohabitation : le texte du gouvernement passe devant le président
      if (pres && r.by !== pres.id && pres.elysee?.cohab) {
        sendMsg(s, pres, {
          kind: 'event', urgent: false, from: 'Secrétariat général de l\'Élysée', role: 'Cohabitation · Conseil des ministres', subject: `Le texte de Matignon : ${lc(nom)}`,
          body: `Le gouvernement présente « ${lc(nom)} » en Conseil des ministres. Tu présides, mais ce n'est pas ta réforme.\n\nTu peux la laisser passer en silence, ou exprimer publiquement tes réserves : tes électeurs apprécieront, Matignon beaucoup moins, et le vote sera un peu plus difficile pour le gouvernement.`,
          expires: s.day + 3, choices: [{ id: 'reserves', label: 'Exprimer publiquement des réserves', tag: 'Distance' }, { id: 'laisser', label: 'Laisser passer', tag: 'Courtoisie' }],
          ref: { tpl: '_reforme', p: { uid: r.uid, kind: 'reserves' } },
        });
        if (r.ordo) {
          const m = sendMsg(s, pres, {
            kind: 'event', urgent: true, from: 'Secrétariat général de l\'Élysée', role: 'Cohabitation · ordonnances', subject: `Signer les ordonnances sur ${lc(nom)} ?`,
            body: `Le gouvernement veut faire passer « ${lc(nom)} » par ordonnances, sans long débat au Parlement. Il faut ta signature.\n\nTu peux refuser de signer, comme Mitterrand en 1986 : le texte devra passer par l'Assemblée et le Sénat, ce qui prendra des mois.`,
            choices: [{ id: 'refuser', label: 'Refuser de signer : « Que le Parlement en débatte »', tag: 'Bras de fer' }, { id: 'signer', label: 'Signer les ordonnances', tag: 'Courtoisie' }],
            ref: { tpl: '_reforme', p: { uid: r.uid, kind: 'sign' } },
          });
          r.wait = m.id;
          return;
        }
      }
      if (r.ordo) {
        log(s, r, `Ordonnances signées : « ${lc(nom)} » échappe au long débat parlementaire.`);
        toCC(s, r);
      } else toAssemblee(s, r);
      return;
    }
    case 4: {
      const law = lawOf(r);
      if (!law || !g) { r.status = 'retiree'; return; }
      const pred = voteChamber(s, c, c.chambers[0], law, g, r.reserves ? -0.08 : 0);
      const pres = ownerOf(s, r)?.elysee ? ownerOf(s, r) : undefined;
      ask(s, r, 'vote', fill(T.an_vote, { nom, pour: String(pred.pour), contre: String(pred.contre) }) + '\n\nMajorité : il faut plus de « pour » que de « contre ».', [
        { id: 'n493', label: 'Passer en force avec le 49.3', desc: `${pres ? 'Capital politique −15, usure +5. ' : ''}L'opposition peut déposer une motion de censure.`, tag: '49.3' },
        { id: 'nego', label: 'Négocier avec un ou deux groupes, puis voter', desc: `${pres ? 'Capital politique −5. ' : ''}Quelques dizaines de voix en plus.`, tag: 'Compromis' },
        { id: 'retirer', label: 'Retirer le texte', desc: `${pres ? 'Capital politique −6. ' : ''}L'opposition crie victoire.`, tag: 'Recul' },
        { id: 'vote', label: 'Laisser les députés voter', desc: `Prévision : ${pred.pour} pour, ${pred.contre} contre.`, tag: 'Vote' },
      ], true);
      return;
    }
    case 5: {
      const law = lawOf(r);
      const ch = c.chambers[1];
      if (law && g && ch) {
        const v = voteChamber(s, c, ch, law, g);
        if (v.pour <= v.contre) {
          r.senatRej = true;
          r.k *= 0.9;
          log(s, r, fill(T.senat_modif, { nom, pour: String(v.pour), contre: String(v.contre) }));
        } else log(s, r, fill(T.senat_ok, { nom, pour: String(v.pour), contre: String(v.contre) }));
      }
      r.etape = 6;
      r.until = s.day + R.int(7, 14);
      return;
    }
    case 6:
      if (r.senatRej && R.chance(0.5)) {
        r.senatRej = false;
        r.until = s.day + 14;
        log(s, r, fill(T.cmp_echec, { nom }));
        return;
      }
      log(s, r, fill(T.cmp_ok, { nom }), false);
      toCC(s, r);
      return;
    case 7: {
      const law = lawOf(r);
      if (r.saisi && law) {
        const total = law.authoritarian ? 0.5 : law.constitutional ? 0.15 : 0.02;
        if (c.democracy >= 35 && R.chance(total)) {
          r.status = 'censuree';
          log(s, r, fill(T.cc_total, { nom }));
          addNews(s, '250', `Le Conseil constitutionnel censure ${lc(nom)}`, 'institutions', 'Le Monde', 'neg');
          const o = ownerOf(s, r);
          if (o?.elysee) o.elysee.capital = clamp(o.elysee.capital - 6, 0, 100);
          return;
        }
        if (R.chance(r.cc)) {
          r.k *= 0.7;
          log(s, r, fill(T.cc_partiel, { nom }));
        } else log(s, r, fill(T.cc_valide, { nom }));
      }
      promulgate(s, r);
      return;
    }
  }
}

function scaleFx<T extends Record<string, any>>(fx: T, k: number): T {
  const out: any = {};
  for (const [key, v] of Object.entries(fx)) out[key] = typeof v === 'number' ? v * k : v && typeof v === 'object' ? scaleFx(v, k) : v;
  return out;
}

function promulgate(s: GameState, r: Reforme) {
  const def = REF_BY_ID[r.id];
  const law = lawOf(r);
  const g = s.govs['250'];
  const c = s.countries['250'];
  if (law && g) {
    applyLaw(s, c, g, { ...law, fx: scaleFx(law.fx, r.k) });
    g.laws.push({ id: law.id, uid: uid(s, 'l'), status: 'adoptee', day: s.day, votes: r.votes ? { ...r.votes, abst: 0, byGroup: {} } : undefined, via493: r.log.some((l) => l.text.includes('49.3')) || undefined });
  }
  const months = R.int(def.delai[0], def.delai[1]);
  r.reelDay = s.day + months * 30;
  r.etape = 8;
  r.status = 'faite';
  log(s, r, fill(T.promulgation, { nom: def.nom, date: fmtDay(s, r.reelDay) }));
  const o = ownerOf(s, r);
  if (o) logMois(s, o, `Promulgation : ${lc(def.nom)}`, 3);
  if (o?.elysee) {
    o.elysee.capital = clamp(o.elysee.capital + 4, 0, 100);
    o.elysee.dates.push({ day: s.day, text: `Réforme promulguée : ${lc(def.nom)}` });
  } else if (o) nudge(s.pols[o.polId], { noto: 2, cred: 1 });
}

function applyReel(s: GameState, r: Reforme) {
  const def = REF_BY_ID[r.id];
  r.reelDone = true;
  const o = ownerOf(s, r) ?? presidentPlayer(s);
  if (o) {
    const fx = r.by === 'ia' ? Object.fromEntries(Object.entries(def.reel).filter(([k]) => ['deficit', 'growth', 'unemployment', 'democracy'].includes(k))) : def.reel;
    applyEl(ctxOf(s, o), fx, r.k);
    if (o.elysee && o.id === r.by) o.elysee.dates.push({ day: s.day, text: `Les effets de la réforme arrivent : ${lc(def.nom)}` });
  }
  log(s, r, fill(T.effets, { nom: def.nom }));
  addNews(s, '250', `${def.nom} : les premiers effets se font sentir`, 'eco', 'Les Échos', 'pos');
}

/** Résoudre une décision (message du Parapheur, ou automatique pour Matignon). */
function resolveDecision(s: GameState, pl: Player | undefined, r: Reforme, kind: string, choiceId: string): string {
  const def = REF_BY_ID[r.id];
  const nom = def.nom;
  const c = s.countries['250'];
  const g = s.govs['250'];
  r.wait = undefined;
  if (kind === 'ce') {
    if (choiceId === 'outre') {
      r.cc = Math.min(0.9, r.cc * 2 + 0.1);
      log(s, r, `Tu passes outre l'avis du Conseil d'État sur « ${lc(nom)} ».`, false);
    } else {
      r.k *= 0.85;
      r.cc *= 0.5;
      log(s, r, `Les changements demandés par le Conseil d'État sont intégrés.`, false);
    }
    toConseilMinistres(s, r);
    return choiceId === 'outre' ? 'Tu gardes le texte intact. Le risque de censure augmente.' : 'Le texte est sécurisé, un peu moins ambitieux.';
  }
  if (kind === 'sign') {
    const pres = presidentPlayer(s);
    if (choiceId === 'refuser') {
      r.ordo = undefined;
      if (pres?.elysee) {
        pres.elysee.capital = clamp(pres.elysee.capital + 2, 0, 100);
        pres.elysee.pmTrust = clamp(pres.elysee.pmTrust - 10, 0, 100);
        nudge(s.pols[pres.polId], { symp: 1, cred: 0.5 });
      }
      addNews(s, '250', `Le président refuse de signer les ordonnances sur ${lc(nom)}`, 'institutions', 'Le Monde');
      log(s, r, `Le président refuse de signer les ordonnances : « ${lc(nom)} » passera par le Parlement.`);
      const o = ownerOf(s, r);
      if (o) sendMsg(s, o, { kind: 'info', from: 'L\'Élysée', role: 'Cohabitation', subject: 'Le président refuse de signer tes ordonnances', body: `« ${nom} » devra passer par l'Assemblée et le Sénat. Des mois de plus.`, read: false });
      toAssemblee(s, r);
      return 'Tu refuses de signer. Le texte devra passer devant le Parlement : ta stature en sort grandie, Matignon enrage.';
    }
    log(s, r, `Le président signe les ordonnances sur « ${lc(nom)} ».`);
    if (pres?.elysee) pres.elysee.pmTrust = clamp(pres.elysee.pmTrust + 3, 0, 100);
    toCC(s, r);
    return 'Tu signes. Le texte échappe au long débat parlementaire.';
  }
  if (kind === 'reserves') {
    const pres = presidentPlayer(s);
    const pm = g?.pmId ? s.pols[g.pmId] : undefined;
    if (choiceId === 'reserves') {
      r.reserves = true;
      if (pres?.elysee) {
        pres.elysee.pmTrust = clamp(pres.elysee.pmTrust - 6, 0, 100);
        nudge(s.pols[pres.polId], { symp: 1, cred: 0.5 });
      }
      if (pm) nudge(pm, { symp: -1 });
      addNews(s, '250', `« Des réserves » : le président prend ses distances avec ${lc(nom)}`, 'institutions', 'Le Figaro');
      return 'Tes réserves font la une. Tes électeurs apprécient, Matignon fulmine, et le vote sera plus serré.';
    }
    if (pres?.elysee) pres.elysee.pmTrust = clamp(pres.elysee.pmTrust + 2, 0, 100);
    return 'Tu laisses passer le texte sans commentaire.';
  }
  // le vote à l'Assemblée
  const law = lawOf(r);
  if (!law || !g) { r.status = 'retiree'; return ''; }
  const o = ownerOf(s, r);
  const e = o?.elysee;
  if (choiceId === 'retirer') {
    r.status = 'retiree';
    if (e) e.capital = clamp(e.capital - 6, 0, 100);
    if (o) nudge(s.pols[o.polId], { cred: -1 });
    log(s, r, fill(T.retrait, { nom }));
    addNews(s, '250', `Le gouvernement retire ${lc(nom)}`, 'gouvernement', 'franceinfo', 'neg');
    return fill(T.retrait, { nom });
  }
  let use493 = choiceId === 'n493';
  let note = '';
  if (use493 && ((e && e.capital < 15) || g.used493Session === sessionOf(s, s.day))) {
    use493 = false;
    note = e && e.capital < 15 ? 'Pas assez de capital politique pour un 49.3 : vote normal. ' : 'Le 49.3 a déjà servi pendant cette session : vote normal. ';
  }
  if (use493) {
    g.used493Session = sessionOf(s, s.day);
    if (e) {
      e.capital = clamp(e.capital - 15, 0, 100);
      e.usure = clamp(e.usure + 5, 0, 100);
      e.n493 = (e.n493 ?? 0) + 1;
      e.last493 = s.day;
    }
    c.approval = clamp(c.approval - 3, 2, 95);
    const maj = majorityParties(s, g);
    const head = s.pols[g.headId];
    const pm = g.pmId ? s.pols[g.pmId] : head;
    let cens = 0;
    for (const gr of c.chambers[0].groups) {
      if (gr.partyIds.some((p) => maj.has(p)) || gr.id === 'vac') continue;
      if ((dist(gr.ideo, law.ideo) > 0.22 || dist(gr.ideo, pm.ideo) > 0.3) && R.chance(0.85)) cens += gr.seats;
    }
    if (cens >= 289) {
      r.status = 'rejetee';
      log(s, r, `49.3 sur « ${lc(nom)} » : la motion de censure est adoptée (${cens} voix). Le gouvernement tombe.`);
      if (o) governmentFalls(s, o, c, g);
      return `49.3 : la motion de censure est ADOPTÉE (${cens} voix sur 289). Le gouvernement tombe, et la réforme avec lui.`;
    }
    r.votes = { pour: 0, contre: cens };
    if (e) e.censures = (e.censures ?? 0) + 1;
    if (o) sendVoteScene(s, o, { titre: `49.3 : la motion de censure`, kind: 'censure', pour: cens, contre: 577 - cens, needed: 289, passed: false, texte: `${cens} voix pour la censure, il en fallait 289. Le gouvernement survit, et « ${def.nom} » est adopté sans vote.` });
    log(s, r, `49.3 sur « ${lc(nom)} » : la censure échoue (${cens} voix sur 289). Le texte est adopté sans vote.`);
    toSenat(s, r);
    return `49.3 : la motion de censure échoue (${cens} voix, il en fallait 289). Le texte est adopté à l'Assemblée sans vote.${e ? ' Capital politique −15, usure +5.' : ''}`;
  }
  const gb: Record<string, number> = {};
  if (choiceId === 'nego') {
    const maj = majorityParties(s, g);
    const near = c.chambers[0].groups.filter((gr) => !gr.partyIds.some((p) => maj.has(p)) && gr.id !== 'vac').sort((a, b) => dist(a.ideo, law.ideo) - dist(b.ideo, law.ideo)).slice(0, 2);
    for (const gr of near) gb[gr.id] = 0.35;
    if (e) e.capital = clamp(e.capital - 5, 0, 100);
    r.k *= 0.95;
    note += `Tu négocies avec ${near.map((x) => x.short).join(' et ') || 'personne'}. `;
  }
  const v = voteChamber(s, c, c.chambers[0], law, g, r.reserves ? -0.08 : 0, gb);
  if (o) sendVoteScene(s, o, { titre: def.nom, kind: 'reforme', pour: v.pour, contre: v.contre, passed: v.pour > v.contre, texte: v.pour > v.contre ? `${v.pour} voix pour, ${v.contre} contre. « ${def.nom} » est adopté à l'Assemblée.` : `${v.pour} voix pour, ${v.contre} contre. « ${def.nom} » est rejeté.` });
  if (v.pour > v.contre) {
    r.votes = { pour: v.pour, contre: v.contre };
    log(s, r, `Adopté à l'Assemblée : ${v.pour} pour, ${v.contre} contre.`);
    if (e) e.capital = clamp(e.capital + 2, 0, 100);
    toSenat(s, r);
    return `${note}Adopté à l'Assemblée : ${v.pour} pour, ${v.contre} contre. Direction le Sénat.`;
  }
  r.status = 'rejetee';
  if (e) e.capital = clamp(e.capital - 6, 0, 100);
  log(s, r, fill(T.rejet, { nom, pour: String(v.pour), contre: String(v.contre) }));
  addNews(s, '250', `Coup de tonnerre : l'Assemblée rejette ${lc(nom)}`, 'gouvernement', 'Le Monde', 'neg');
  return `${note}${fill(T.rejet, { nom, pour: String(v.pour), contre: String(v.contre) })}`;
}

/** Le Premier ministre de cohabitation non joueur lance lui aussi ses réformes. */
function iaReformes(s: GameState) {
  const pres = presidentPlayer(s);
  const co = pres?.elysee?.cohab;
  if (!co || co.player || s.day % 30 !== 7 || activeReformes(s, 'ia').length >= 2) return;
  const pm = s.pols[co.pmId];
  const g = s.govs['250'];
  if (!pm || !g) return;
  const cands = REFORMES.filter((d) => LAW_BY_ID[d.loi] && !activeReformes(s).some((r) => r.id === d.id) && !g.laws.some((l) => l.id === d.loi && l.status === 'adoptee'))
    .map((d) => ({ d, dd: dist(pm.ideo, LAW_BY_ID[d.loi].ideo) })).filter((x) => x.dd < 0.35).sort((a, b) => a.dd - b.dd);
  if (!cands.length) return;
  const d = R.pick(cands.slice(0, 3)).d;
  launchReforme(s, undefined, d.id, 4);
  sendMsg(s, pres!, { kind: 'info', from: 'Secrétariat général de l\'Élysée', role: 'Cohabitation', subject: `Matignon lance ${lc(d.nom)}`, body: `${pm.name} annonce « ${lc(d.nom)} ». Ce n'est pas ta réforme. Tu pourras exprimer tes réserves quand le texte passera en Conseil des ministres.`, read: false });
}

export function reformesDaily(s: GameState) {
  hooks();
  iaReformes(s);
  const pres = presidentPlayer(s);
  for (const r of s.reformes ?? []) {
    if (r.status === 'faite' && r.reelDay && !r.reelDone && s.day >= r.reelDay) applyReel(s, r);
    if (r.status !== 'encours') continue;
    // le gouvernement a changé : la réforme est abandonnée
    const o = ownerOf(s, r);
    if ((o && !reformRole(s, o)) || (r.by === 'ia' && !pres?.elysee?.cohab)) {
      r.status = 'retiree';
      log(s, r, `Le gouvernement a changé : « ${lc(REF_BY_ID[r.id].nom)} » est abandonnée.`, false);
      continue;
    }
    if (r.wait) {
      const m = o?.inbox.find((x) => x.id === r.wait) ?? pres?.inbox.find((x) => x.id === r.wait);
      if (m && !m.resolved) continue;
      r.wait = undefined;
    }
    if (s.day >= r.until) endStage(s, r);
  }
}

let hooked = false;
function hooks() {
  if (hooked) return;
  hooked = true;
  SPECIAL_HOOKS._reforme = (s, pl, choiceId, p) => {
    const r = (s.reformes ?? []).find((x) => x.uid === p.uid);
    if (!r || r.status !== 'encours') return 'La réforme n\'est plus sur la table.';
    return resolveDecision(s, pl, r, p.kind, choiceId);
  };
}
export function reformesHooks() { hooks(); }

/** Pour l'écran : l'étape en cours et la date estimée de la suivante. */
export function reformeEta(s: GameState, r: Reforme) {
  return { etape: ETAPES[r.etape], until: r.until, left: Math.max(0, r.until - s.day) };
}
/** Le soutien attendu à l'Assemblée (sans hasard) : pour, contre. */
export function supportEstimate(s: GameState, id: string) {
  const def = REF_BY_ID[id];
  const law = def ? LAW_BY_ID[def.loi] : undefined;
  const g = s.govs['250'];
  const ch = s.countries['250'].chambers[0];
  if (!law || !g || !ch) return { pour: 0, contre: 0 };
  const maj = majorityParties(s, g);
  let pour = 0;
  let contre = 0;
  for (const gr of ch.groups) {
    if (gr.id === 'vac') continue;
    const sc = 0.85 - 3 * dist(gr.ideo, law.ideo) + (gr.partyIds.some((p) => maj.has(p)) ? 0.45 : -0.12);
    if (sc > 0.18) pour += gr.seats;
    else if (sc < -0.12) contre += gr.seats;
  }
  return { pour, contre };
}
export type { Message };
