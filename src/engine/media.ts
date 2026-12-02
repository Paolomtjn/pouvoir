// Médias : interviews (questions générées selon le média, ton passé, tes casseroles), réseaux sociaux, débats.
import type { GameState, Ideo, Player, Politician } from './types';
import { Rng, clamp, hashStr } from './rng';
import { dist, ideoLabel } from './ideology';
import { R, addNews, addPost, candidacyOf, nudge, moveIdeo, pollOf, presShares, fmtDay } from './core';
import { SEGMENTS } from '../data/france';
import { BACKGROUNDS, PROGRAM_MEASURES } from '../data/backgrounds';
import { addRel } from './rel';
import questionsPlus from '../data/json/questions-plus.json';
import { THEMES, THEME_BY_ID, TONES, PLATFORMS, type Stance } from '../data/themes';
import { DEBATE_FORMATS } from './debats';
import { combatSetup, runCombat, combatVerdict } from './debatCombat';
import { schedule } from './events';
import { pickCommune } from './communes';
import questionsJson from '../data/json/questions.json';

// ---------- la banque de questions (retour de jeu) : infinie et différente selon le média ----------
type Angle = 'gauche' | 'droite' | 'neutre';
const QB = questionsJson as unknown as { openers: Record<string, string[]>; themesByAngle: Record<string, string[]>; themes: Record<string, Record<Angle, { c: string[]; q: string[] }>> };
/** L'angle d'un média : de gauche, de droite, ou neutre (selon sa ligne éditoriale). */
export function mediaAngle(media: { ideo: Partial<Ideo> }): Angle {
  const l = lean(media.ideo);
  return l < -0.18 ? 'gauche' : l > 0.18 ? 'droite' : 'neutre';
}
/** Les thèmes qu'un média aime aborder. */
function mediaThemes(media: { ideo: Partial<Ideo>; tone?: string; id: string }): string[] {
  const a = mediaAngle(media);
  const out = [...(a === 'neutre' ? [] : QB.themesByAngle[a] ?? [])];
  if (media.tone === 'jeune') out.push(...QB.themesByAngle.jeune);
  if (media.id === 'echos' || (media.ideo.eco ?? 0) > 50) out.push(...QB.themesByAngle.eco);
  return out.filter((t) => THEME_BY_ID[t]);
}
/** Une question jamais posée : ouverture du journaliste + constat + question, avec les chiffres du moment. */
function genQuestion(s: GameState, pl: Player, me: Politician, media: { name: string; ideo: Partial<Ideo> }, tid: string, style: string, rng: Rng, openers: Set<string>): { text: string; key: string } {
  const th = THEME_BY_ID[tid];
  const bank = QB.themes[tid];
  const c = s.countries[me.countryId];
  const asked = new Set(pl.askedQ ?? []);
  const base = mediaAngle(media);
  for (let tries = 0; tries < 10; tries++) {
    // la plupart du temps l'angle du média, parfois une question plus neutre
    const angle: Angle = base !== 'neutre' && rng.chance(0.72) ? base : 'neutre';
    const b = bank?.[angle];
    if (!b || me.countryId !== '250') {
      const qi = rng.int(0, th.questions.length - 1);
      const key = `${tid}|old|${qi}`;
      if (!asked.has(key) || tries > 6) return { text: th.questions[qi], key };
      continue;
    }
    const ci = rng.int(0, b.c.length - 1);
    const qi = rng.int(0, b.q.length - 1);
    const key = `${tid}|${angle}|${ci}|${qi}`;
    if (asked.has(key) && tries < 9) continue;
    const rivals = s.fr.pres.candidates.filter((k) => k.status !== 'retire' && k.polId !== me.id);
    const fill = (x: string) => x.replace(/\{(\w+)\}/g, (m, k) => {
      switch (k) {
        case 'chomage': return c.unemployment.toFixed(1).replace('.', ',');
        case 'inflation': return c.inflation.toFixed(1).replace('.', ',');
        case 'dette': return String(Math.round(c.debt));
        case 'deficit': return c.deficit.toFixed(1).replace('.', ',');
        case 'essence': return (1.5 + s.world.oil * 0.0045).toFixed(2).replace('.', ',');
        case 'ville': return pickCommune(rng).nom;
        case 'rival': return rivals.length ? s.pols[rng.pick(rivals).polId].name : 'vos adversaires';
        case 'media': return media.name;
        case 'annee': return String(2026 + Math.floor(s.day / 365));
        case 'sondage': return String(pollOf(s, me.id)).replace('.', ',');
      }
      return m;
    });
    // une ouverture de temps en temps, jamais deux fois la même dans l'interview
    let opener = rng.chance(0.4) ? rng.pick(QB.openers[style] ?? QB.openers.neutre ?? ['']) : '';
    if (openers.has(opener)) opener = '';
    if (opener) openers.add(opener);
    const text = [opener, fill(b.c[ci]), fill(b.q[qi])].filter(Boolean).join(' ');
    return { text, key };
  }
  return { text: rng.pick(th.questions), key: `${tid}|old` };
}

export interface IAnswer {
  id: string;
  label: string;
  text: string;
  tag: string;
  style: 'stance' | 'esquive' | 'attaque_media' | 'attaque_rival' | 'perso' | 'nier' | 'excuse' | 'complot' | 'financement' | 'parti';
  ideo?: Partial<Ideo>;
  quote?: string;
  fit?: number; // 0..1 cohérence avec ton profil
  lean?: number; // -1 gauche .. +1 droite (pour trier et colorer)
}
export interface IQuestion {
  id: string;
  text: string;
  kind: 'theme' | 'perso' | 'casserole' | 'rival' | 'financement' | 'parti';
  theme?: string;
  answers: IAnswer[];
  rival?: string;
  member?: string; // une personnalité de ton parti
  skeleton?: string;
  key?: string; // pour ne pas reposer la même question
}
export interface Interview {
  mediaId: string;
  mediaName: string;
  show: string;
  journalist: string;
  long: boolean;
  hostility: number; // 0..1
  questions: IQuestion[];
}

const JOURNALISTS = ['Léa Salamé', 'Apolline de Malherbe', 'Anne-Claire Coudray', 'Gilles Bouleau', 'Thomas Sotto', 'Sonia Mabrouk', 'Laurent Delahousse', 'Benjamin Duhamel', 'Pascal Praud', 'Hugo Travers', 'Darius Rochebin', 'Caroline Roux', 'Nathalie Saint-Cricq', 'Ruth Elkrief', 'Jean-Jacques Bourdin', 'Yann Barthès', 'Marc Fauvelle', 'Amandine Bégot'];
const JOURNALIST_BY_MEDIA: Record<string, string> = { hugo: 'Hugo Travers', quotidien: 'Yann Barthès', cnews: 'Sonia Mabrouk', bfm: 'Apolline de Malherbe', tf1: 'Anne-Claire Coudray', lci: 'Darius Rochebin', inter: 'Léa Salamé', rmc: 'Apolline de Malherbe', fr2: 'Caroline Roux', franceinfo: 'Marc Fauvelle', europe1: 'Sonia Mabrouk', rtl: 'Amandine Bégot' };

export function lean(i: Partial<Ideo>): number {
  const v = (i.eco ?? 0) * 0.5 + (i.auth ?? 0) * 0.2 + (i.souv ?? 0) * 0.15 + (i.soc ?? 0) * 0.25 - (i.env ?? 0) * 0.15;
  return clamp(v / 70, -1, 1);
}

/**
 * La cohérence d'une prise de position. Tes réponses construisent ton profil : on ne te reproche un changement
 * que si tu contredis ce que tu as déjà dit sur ce thème, ou si la position est vraiment à l'opposé de tes idées.
 */
export function coherence(s: GameState, pl: Player, me: Politician, themeId: string, stanceId: string, ideo: Partial<Ideo>): { kind: 'nouveau' | 'constant' | 'nuance' | 'volte' | 'oppose'; note: string; cred: number } {
  const th = THEME_BY_ID[themeId];
  const prev = pl.positions?.[themeId];
  const prevSt = prev ? th?.stances.find((x) => x.id === prev.stance) : undefined;
  const nbPositions = Object.keys(pl.positions ?? {}).length;
  if (prevSt && prev!.stance === stanceId) return { kind: 'constant', note: 'Tu restes fidèle à ce que tu as toujours dit.', cred: 1.5 };
  if (prevSt) {
    const gap = dist({ eco: 0, auth: 0, souv: 0, soc: 0, env: 0, ...prevSt.ideo } as Ideo, ideo);
    if (gap > 0.42) return { kind: 'volte', note: `Le ${fmtDay(s, prev!.day)}, tu disais l'inverse (« ${prevSt.quote} »). On te reproche de changer d'avis.`, cred: -4 };
    return { kind: 'nuance', note: 'Tu nuances ta position, sans te contredire.', cred: 0 };
  }
  // première prise de position sur ce thème : seul un vrai grand écart idéologique choque
  const gap = dist(me.ideo, ideo);
  if (gap > 0.7 && (nbPositions >= 4 || me.real)) return { kind: 'oppose', note: 'Cette position est à l\'opposé de tes idées : ton camp ne comprend pas.', cred: -2.5 };
  return { kind: 'nouveau', note: '', cred: 0 };
}
/** Retient ce que tu as dit, et ton profil se déplace un peu vers ta réponse. */
export function rememberPosition(s: GameState, pl: Player, me: Politician, themeId: string, stanceId: string, ideo: Partial<Ideo>, kind: string) {
  (pl.positions ??= {})[themeId] = { stance: stanceId, day: s.day };
  moveIdeo(me, ideo, kind === 'oppose' || kind === 'volte' ? 0.05 : 0.025);
  if (kind === 'volte' || kind === 'oppose') pl.flags.flipflops = (pl.flags.flipflops ?? 0) + 1;
}

export function fitOf(me: Politician, ideo: Partial<Ideo>) {
  return clamp(1 - dist(me.ideo, ideo) * 2.3, 0, 1);
}

function stanceAnswers(me: Politician, themeId: string): IAnswer[] {
  const th = THEME_BY_ID[themeId];
  const arr: IAnswer[] = th.stances.map((st) => ({ id: st.id, label: st.label, text: st.text, tag: st.label, style: 'stance', ideo: st.ideo, quote: st.quote, fit: fitOf(me, st.ideo), lean: lean(st.ideo) }));
  arr.sort((a, b) => (a.lean ?? 0) - (b.lean ?? 0));
  const other = THEMES.find((t) => t.id !== themeId && t.axis[0] !== th.axis[0])!;
  arr.push({ id: 'esquive', label: 'Esquiver', text: `Ce n'est pas le vrai sujet. Ce qui intéresse les Français, c'est ${other.name.toLowerCase()}.`, tag: 'Esquive', style: 'esquive' });
  return arr;
}

const staffB = (pl: Player, role: string) => {
  const m = pl.staffV3?.find((x) => x.role === role);
  return m ? (m.talent - 50) / 50 : -0.2;
};

/** G-01 : le style des intervieweurs vedettes de chaque média (personnages du jeu). */
export const JOURNALIST_STYLE: Record<string, 'dur' | 'complaisant' | 'technique' | 'provocateur' | 'neutre'> = { tf1: 'neutre', fr2: 'technique', bfm: 'provocateur', cnews: 'provocateur', lci: 'technique', franceinfo: 'technique', inter: 'dur', rtl: 'neutre', europe1: 'provocateur', rmc: 'dur', monde: 'technique', figaro: 'technique', libe: 'dur', parisien: 'neutre', mediapart: 'dur', hugo: 'complaisant', brut: 'complaisant', quotidien: 'provocateur', huma: 'dur', marianne: 'dur' };

function hotTheme(s: GameState, rng: Rng): string {
  // B-11 : les journalistes parlent des sujets qui préoccupent les Français en ce moment
  const t = s.fr.topics;
  if (t) {
    const pool = Object.entries(t).filter(([k]) => THEME_BY_ID[k]);
    if (pool.length) return rng.pickW(pool, (x) => Math.pow(Math.max(1, x[1]), 1.5))[0];
  }
  const sal = s.fr.salience;
  const pool: [string, number][] = [
    ['pouvoir_achat', sal.eco * 2 + (s.world.oil > 100 ? 1.5 : 0)],
    ['dette', sal.eco],
    ['immigration', sal.souv + sal.auth * 0.5],
    ['securite', sal.auth * 1.4],
    ['ecologie', sal.env * 1.3],
    ['moyen_orient', s.world.hormuz > 50 ? 1.6 : 0.5],
    ['ukraine', 0.9],
    ['retraites', 0.8],
    ['institutions', 0.6],
    ['ecole', 0.8],
    ['sante', 0.7],
    ['societe', sal.soc],
    ['tech', 0.6],
    ['agriculture', 0.5],
    ['europe', sal.souv * 0.6],
  ];
  return rng.pickW(pool, (x) => x[1])[0];
}

/** Construit une interview de manière déterministe (même résultat chez les deux joueurs). */
export function buildInterview(s: GameState, pl: Player, mediaId: string, long = false): Interview {
  const media = s.medias[mediaId];
  const me = s.pols[pl.polId];
  const rng = new Rng(hashStr(`${s.day}|${mediaId}|${me.id}|${pl.flags.interviews ?? 0}`));
  // G-02 : une rédaction que tu ménages est moins dure avec toi, et inversement
  const rel = pl.flags['rel_' + mediaId] ?? 0;
  const jStyle = JOURNALIST_STYLE[mediaId] ?? 'neutre';
  const diff = s.difficulty === 'facile' ? -0.1 : s.difficulty === 'difficile' ? 0.08 : s.difficulty === 'realiste' ? 0.15 : 0;
  const hostility = clamp(dist(me.ideo, media.ideo) * 1.6 + (media.tone === 'investigation' ? 0.15 : 0) - rel / 200 + (jStyle === 'dur' ? 0.15 : jStyle === 'complaisant' ? -0.15 : jStyle === 'provocateur' ? 0.1 : 0) + diff, 0, 1);
  const n = long || media.tone === 'jeune' ? 5 : 3;
  const qs: IQuestion[] = [];
  const used = new Set<string>();
  const openers = new Set<string>();
  const asked = new Set(pl.askedQ ?? []);
  const addTheme = (tid: string) => {
    if (used.has(tid)) return;
    used.add(tid);
    const g = genQuestion(s, pl, me, media, tid, jStyle, rng, openers);
    qs.push({ id: 'q' + qs.length, text: g.text, key: g.key, kind: 'theme', theme: tid, answers: stanceAnswers(me, tid) });
  };
  // un sujet d'actualité, puis les sujets de prédilection du média (un média de gauche parle de sujets de gauche, et inversement)
  addTheme(hotTheme(s, rng));
  // les journalistes se servent de ce que tu as fait : tes anciennes déclarations, le coût de ton programme, ton parti
  let budget = n >= 5 ? 2 : 1;
  const QP = questionsPlus as any;
  const esquive: IAnswer = { id: 'esquive', label: 'Esquiver', text: 'Ce n\'est pas le sujet. Ce qui compte, c\'est le cap que je fixe.', tag: 'Esquive', style: 'esquive' };
  // 1) ce que tu as déjà dit, avec la date
  const past = Object.entries(pl.positions ?? {}).filter(([tid, p]) => s.day - p.day >= 5 && THEME_BY_ID[tid] && !used.has(tid) && !asked.has(`rappel|${tid}|${p.day}`));
  if (budget > 0 && past.length && rng.chance(0.65)) {
    const [tid, pos] = rng.pick(past);
    const st = THEME_BY_ID[tid].stances.find((x) => x.id === pos.stance);
    if (st) {
      used.add(tid);
      budget--;
      const answers = stanceAnswers(me, tid).map((a) => (a.style === 'stance' ? { ...a, label: `${a.id === pos.stance ? QP.rappel_maintien : QP.rappel_change} : ${a.label}` } : a));
      answers.sort((a, b) => (b.id === pos.stance ? 1 : 0) - (a.id === pos.stance ? 1 : 0));
      qs.push({ id: 'q' + qs.length, kind: 'theme', theme: tid, key: `rappel|${tid}|${pos.day}`, text: rng.pick(QP.rappel as string[]).replace('{date}', fmtDay(s, pos.day)).replace('{quote}', st.quote), answers });
    }
  }
  // 2) le financement d'une mesure de ton programme
  const myParty = me.partyId ? s.parties[me.partyId] : undefined;
  const progs = (myParty?.program ?? []).map((id) => PROGRAM_MEASURES.find((m) => m.id === id)).filter((m): m is (typeof PROGRAM_MEASURES)[number] => !!m && m.cost !== 0 && !asked.has('fin|' + m.id));
  if (budget > 0 && progs.length && rng.chance(media.tone === 'investigation' ? 0.7 : 0.5)) {
    const m = rng.pick(progs);
    const gain = m.cost < 0;
    budget--;
    const answers: IAnswer[] = (gain ? QP.fin_gain_reponses : QP.fin_reponses).map((r: any) => ({ ...r, style: 'financement' as const }));
    answers.push(esquive);
    qs.push({ id: 'q' + qs.length, kind: 'financement', key: 'fin|' + m.id, text: rng.pick((gain ? QP.financement_gain : QP.financement) as string[]).replace('{mesure}', m.label).replace('{cout}', String(Math.abs(m.cost))), answers });
  }
  // 3) une personnalité de ton parti
  const members = Object.values(s.pols).filter((p) => p.alive && !!p.partyId && p.partyId === me.partyId && p.id !== me.id && p.notoriete >= 20 && !s.players.some((x) => x.polId === p.id)).sort((a, b) => b.notoriete - a.notoriete).slice(0, 5);
  if (budget > 0 && members.length && rng.chance(0.4)) {
    const mb = rng.pick(members);
    const ti = rng.int(0, QP.parti.length - 1);
    const key = `parti|${mb.id}|${ti}`;
    if (!asked.has(key)) {
      budget--;
      const tids = Object.keys(pl.positions ?? {}).filter((t) => THEME_BY_ID[t]);
      const th = tids.length ? THEME_BY_ID[rng.pick(tids)] : rng.pick(THEMES);
      const answers: IAnswer[] = QP.parti_reponses.map((r: any) => ({ ...r, style: 'parti' as const }));
      answers.push(esquive);
      qs.push({ id: 'q' + qs.length, kind: 'parti', member: mb.id, key, text: QP.parti[ti].replace('{nom}', mb.name).replace('{theme}', th.name.toLowerCase()), answers });
    }
  }
  const fav = [...mediaThemes(media), ...THEMES.filter((t) => t.mediaBias?.includes(mediaId)).map((t) => t.id)];
  // un format court garde une place pour la question personnelle
  if (fav.length && (n >= 5 || budget > 0)) addTheme(rng.pick(fav));
  // question personnelle : légitimité, casserole ou rival
  const bg = BACKGROUNDS.find((b) => b.id === me.background);
  const exposed = me.skeletons.filter((k) => k.exposed);
  if (exposed.length && rng.chance(0.75)) {
    const sk = rng.pick(exposed);
    qs.push({
      id: 'q' + qs.length, kind: 'casserole', skeleton: sk.id, text: `On ne peut pas ne pas en parler : ${sk.label.charAt(0).toLowerCase() + sk.label.slice(1)}. Vous avez des comptes à rendre aux Français ?`,
      answers: [
        { id: 'nier', label: 'Nier en bloc', text: 'C\'est faux, totalement faux. Mes avocats s\'en occupent.', tag: 'Déni', style: 'nier' },
        { id: 'excuse', label: 'Reconnaître et s\'excuser', text: 'J\'ai commis une erreur. Je l\'assume et je m\'en excuse sincèrement.', tag: 'Transparence', style: 'excuse' },
        { id: 'complot', label: 'Dénoncer un acharnement', text: 'Comme par hasard, ça sort à quelques mois de l\'élection. Le système a peur.', tag: 'Contre-attaque', style: 'complot' },
        { id: 'esquive', label: 'Changer de sujet', text: 'Les Français veulent qu\'on parle de leur vie, pas de ragots.', tag: 'Esquive', style: 'esquive' },
      ],
    });
  } else if (bg && !me.real && rng.chance(me.credibilite < 62 ? 0.4 : 0.2) && bg.attack.some((_, i) => !asked.has(`perso|${bg.id}|${i}`))) {
    // ton passé : chaque attaque ne revient pas avant longtemps
    const free = bg.attack.map((x, i) => [x, i] as const).filter(([, i]) => !asked.has(`perso|${bg.id}|${i}`));
    const [at, ai] = rng.pick(free);
    const rivalName = 'un patron condamné';
    qs.push({
      id: 'q' + qs.length, kind: 'perso', key: `perso|${bg.id}|${ai}`, text: at.q.replace('{client}', rivalName).replace('{n}', String(rng.int(40, 400))),
      answers: at.a.map((a, i) => ({ id: 'p' + i, label: ['Assumer', 'Rassurer', 'Contre-attaquer'][i] ?? 'Répondre', text: a, tag: ['Sincérité', 'Compétence', 'Attaque'][i] ?? '', style: 'perso' as const })),
    });
  } else {
    const rivals = s.fr.pres.candidates.filter((c) => c.status !== 'retire' && c.polId !== me.id).sort((a, b) => Math.abs(pollOf(s, a.polId) - pollOf(s, me.id)) - Math.abs(pollOf(s, b.polId) - pollOf(s, me.id)));
    // un des rivaux les plus proches, une phrase et un qualificatif jamais servis récemment
    const RB = (questionsJson as any).rival as { templates: string[]; epithetes: string[] };
    let rv = rivals[0]?.polId ?? 'macron';
    let text = '';
    let key = '';
    for (let tries = 0; tries < 12; tries++) {
      rv = rng.pick(rivals.slice(0, 4))?.polId ?? 'macron';
      const ti = rng.int(0, RB.templates.length - 1);
      const ei = rng.int(0, RB.epithetes.length - 1);
      key = `rival|${rv}|${ti}|${ei}`;
      text = RB.templates[ti].replace('{rival}', s.pols[rv].name).replace('{epithete}', RB.epithetes[ei]);
      if (!asked.has(key)) break;
    }
    const rp = s.pols[rv];
    qs.push({
      id: 'q' + qs.length, kind: 'rival', rival: rv, key, text,
      answers: [
        { id: 'respect', label: 'Rester au-dessus', text: `Je respecte ${rp.name}. Je préfère parler de mon projet.`, tag: 'Hauteur', style: 'perso' },
        { id: 'attaque', label: 'Riposter fort', text: `${rp.name} a eu sa chance et a échoué. Les Français ne sont pas dupes.`, tag: 'Attaque', style: 'attaque_rival' },
        { id: 'ironie', label: 'Ironiser', text: `Si ${rp.name.split(' ').slice(-1)[0]} parle de moi, c'est qu'il/elle a peur. Ça me fait plaisir.`, tag: 'Humour', style: 'perso' },
        { id: 'tend', label: 'Tendre la main', text: `Sur certains sujets, nous pourrions travailler ensemble. Ma porte est ouverte.`, tag: 'Ouverture', style: 'perso' },
      ],
    });
  }
  for (let guard = 0; qs.length < n && guard < 40; guard++) addTheme(fav.length && rng.chance(0.65) ? rng.pick(fav) : rng.pick(THEMES).id);
  if (hostility > 0.45 && qs[0]?.kind === 'theme') {
    qs[0].answers.push({ id: 'attaque_media', label: 'Attaquer le média', text: `Votre question est un éditorial. ${media.name} a choisi son camp depuis longtemps.`, tag: 'Contre-attaque', style: 'attaque_media' });
  }
  const show = media.shows ? rng.pick(media.shows) : 'une interview';
  return { mediaId, mediaName: media.name, show, journalist: JOURNALIST_BY_MEDIA[mediaId] ?? rng.pick(JOURNALISTS), long: n > 3, hostility, questions: qs };
}

export interface AnswerFeedback {
  q: string;
  a: string;
  success: boolean;
  note: string;
  /** le score du mini-jeu de timing (0 à 1), quand la réponse a été jouée */
  perf?: number;
}

function audienceW(media: { audience: Record<string, number> }, segId: string) {
  return media.audience[segId] ?? 1;
}

/** Applique les réponses choisies. Retourne un compte-rendu. */
/** Tes chances de bien sortir ta réponse (éloquence, charisme, hostilité…). Sert à régler le mini-jeu :
 *  plus elles sont hautes, plus la zone dorée est large. */
export function deliveryOdds(s: GameState, pl: Player, me: Politician, hostility: number, kind?: string): number {
  const skill = (me.stats.eloquence * 0.55 + me.stats.charisme * 0.25 + me.stats.competence * 0.2) / 100;
  let p = 0.32 + skill * 0.62 - hostility * 0.28 - (kind === 'casserole' ? 0.15 : 0);
  if (me.traits.includes('mediatique')) p += 0.08;
  if (me.traits.includes('gaffeur')) p -= 0.1;
  p += staffB(pl, 'dircom') * 0.06;
  return clamp(p, 0.08, 0.93);
}

/** perf : le score du mini-jeu pour chaque réponse (0 à 1, réussi à partir de 0,5). Sans lui (personnage géré par
 *  l'ordinateur, anciens appels), on retombe sur le tirage selon les chances. */
export function resolveInterview(s: GameState, pl: Player, mediaId: string, answers: string[], long = false, perf?: number[]): { feedback: AnswerFeedback[]; headline: string; summary: string } {
  const iv = buildInterview(s, pl, mediaId, long);
  const media = s.medias[mediaId];
  const me = s.pols[pl.polId];
  const cand = candidacyOf(s, me.id);
  // ces questions ne reviendront pas avant longtemps
  pl.askedQ = [...(pl.askedQ ?? []), ...iv.questions.map((q) => q.key).filter((k): k is string => !!k)].slice(-200);
  const reach = media.reach / 100;
  const feedback: AnswerFeedback[] = [];
  let bestQuote = '';
  let worst = false;
  let scoreTot = 0;
  const before = presShares(s).shares[me.id] ?? 0;
  const b0 = { cred: me.credibilite, symp: me.sympathie, noto: me.notoriete };
  let prevEsquive = false;
  // joué au mini-jeu : plus aucun dé caché, tout découle de ton timing
  const skillMode = !!perf?.length;
  let bestScore = -1;
  let perfects = 0;
  iv.questions.forEach((q, i) => {
    const a = q.answers.find((x) => x.id === answers[i]) ?? q.answers[q.answers.length - 1];
    // I-01 : le journaliste relance ; deux esquives de suite font un moment gênant
    if (a.style === 'esquive' && prevEsquive) {
      nudge(me, { cred: -2.5, symp: -1 });
      worst = true;
    }
    prevEsquive = a.style === 'esquive';
    // le mini-jeu décide : tu bafouilles seulement si tu as raté ton timing
    const played = typeof perf?.[i] === 'number' && isFinite(perf[i]);
    const score = played ? clamp(perf![i], 0, 1) : 0;
    const success = played ? score >= 0.5 : R.chance(deliveryOdds(s, pl, me, iv.hostility, q.kind));
    const quality = played ? (success ? 0.6 + (score - 0.5) * 0.8 : Math.min(0.45, score)) : success ? R.range(0.6, 1) : R.range(0, 0.45);
    if (played && score >= 0.85) perfects++;
    let note = '';
    if (a.style === 'stance' && a.ideo) {
      const seg: Record<string, number> = {};
      for (const sg of SEGMENTS) {
        const appeal = 1 - 2.6 * dist(sg.ideo, a.ideo);
        seg[sg.id] = clamp(appeal * 2.6 * (quality - 0.15) * reach * audienceW(media, sg.id), -4, 4);
      }
      const co = coherence(s, pl, me, q.theme!, a.id, a.ideo);
      nudge(me, { seg, noto: reach * 2.2, cred: (quality - 0.5) * 4 + co.cred });
      rememberPosition(s, pl, me, q.theme!, a.id, a.ideo, co.kind);
      if (co.kind === 'volte' || co.kind === 'oppose') note = co.note;
      else if (success) note = co.kind === 'constant' ? 'Réponse claire et solide. ' + co.note : 'Réponse claire et solide.';
      else note = 'Le fond était bon, mais tu as bafouillé.';
      if (success && (played ? score > bestScore : !bestQuote || R.chance(0.5))) {
        bestQuote = a.quote ?? '';
        bestScore = played ? score : bestScore;
      }
    } else if (a.style === 'esquive') {
      nudge(me, { cred: -1.5 + quality });
      note = success ? 'Esquive habile, le journaliste n\'a pas insisté.' : 'L\'esquive se voit. Le journaliste te relance trois fois.';
    } else if (a.style === 'attaque_media') {
      const seg: Record<string, number> = {};
      for (const sg of SEGMENTS) seg[sg.id] = clamp((dist(sg.ideo, media.ideo) - 0.25) * 8 * quality, -3, 4);
      nudge(me, { seg, cred: -2, noto: 2 });
      pl.flags['rel_' + mediaId] = (pl.flags['rel_' + mediaId] ?? 0) - 15;
      note = 'Ta base adore. Les rédactions beaucoup moins.';
      if (success) bestQuote = `${media.name} a choisi son camp`;
    } else if (a.style === 'attaque_rival') {
      const rc = q.rival ? candidacyOf(s, q.rival) : undefined;
      if (rc) rc.momentum -= 0.025 * quality;
      if (cand) cand.momentum += success ? 0.015 : -0.02;
      nudge(me, { cred: success ? 0 : -2, noto: 1.5 });
      note = success ? 'La riposte fait mouche, elle tourne sur les réseaux.' : 'La riposte tombe à plat et paraît agressive.';
      if (success) bestQuote = a.text.split('.')[0];
    } else if (a.style === 'perso') {
      // déstabilisé·e seulement si tu as raté ton timing ; plus tu es près du centre, plus tu marques
      const gain = played ? (success ? 2 + ((quality - 0.6) / 0.4) * 4 : -(2 + (1 - quality / 0.45) * 3)) : success ? R.range(2, 6) : -R.range(2, 5);
      nudge(me, { cred: gain, symp: success ? 2 : -2 });
      note = success ? 'Tu as marqué des points sur ta légitimité.' : 'Tu as raté ton timing : la question t\'a déstabilisé·e, ça se voit.';
      if (!success && q.kind === 'perso') worst = true;
    } else if (a.style === 'nier') {
      const sk = me.skeletons.find((k) => k.id === q.skeleton);
      nudge(me, { symp: success ? 1 : -2 });
      // nier de façon convaincante (timing bien centré) n'attire pas les enquêteurs ; sinon, des journalistes creusent
      const digs = played ? score < 0.7 : R.chance(0.45);
      if (sk && digs) schedule(s, pl, 'casserole_preuves', R.int(5, 15), { sk: sk.id });
      note = played ? (digs ? 'Tu nies, mais ça sonne faux : des journalistes vont creuser.' : 'Tu nies avec aplomb : personne n\'a envie de creuser.') : 'Tu nies. Si des preuves sortent, ce sera terrible.';
    } else if (a.style === 'excuse') {
      const sk = me.skeletons.find((k) => k.id === q.skeleton);
      if (sk) sk.severity = Math.max(0, sk.severity - 2);
      nudge(me, { symp: -1, cred: 2 + quality * 2 });
      note = 'Tu assumes. Ça coûte maintenant, mais l\'affaire se dégonfle.';
    } else if (a.style === 'financement') {
      // le financement de ta mesure : une réponse chiffrée et bien dite rassure, la dette et le flou inquiètent
      const QP = questionsPlus as any;
      const eff: Record<string, [number, number]> = { economies: [3, -1], impots: [2, -2], croissance: [0.5, -2], dette: [-3, -3], chiffrage: [3, -1], debut: [1, -1] };
      const [okE, koE] = eff[a.id] ?? [0, 0];
      nudge(me, { cred: success ? okE : koE, symp: a.id === 'impots' ? -1 : 0 });
      const notes = QP.fin_notes[a.id] ?? ['', ''];
      note = success ? notes[0] : notes[1];
    } else if (a.style === 'parti') {
      // une personnalité de ton parti : recadrer, laisser débattre ou tendre la main
      const party = me.partyId ? s.parties[me.partyId] : undefined;
      const mb = q.member;
      if (a.id === 'recadrer') {
        if (party) party.cohesion = clamp(party.cohesion + (success ? -2 : -6), 0, 100);
        nudge(me, { cred: success ? 2 : -1 });
        if (mb) addRel(s, pl, mb, -10, 'un recadrage public');
        note = success ? 'Tu reprends la main : on sait qui commande.' : 'Le recadrage tourne au règlement de comptes en direct.';
      } else if (a.id === 'debat') {
        if (party) party.cohesion = clamp(party.cohesion + 1, 0, 100);
        nudge(me, { cred: -0.5 });
        note = 'Réponse apaisante, mais certains te trouvent un peu faible.';
      } else {
        if (party) party.cohesion = clamp(party.cohesion + (success ? 4 : 1), 0, 100);
        if (mb) addRel(s, pl, mb, success ? 8 : 2, 'une main tendue en interview');
        note = success ? 'La main tendue est saluée : ton camp se ressoude.' : 'La main tendue sonne faux.';
      }
    } else if (a.style === 'complot') {
      const seg: Record<string, number> = {};
      for (const sg of SEGMENTS) seg[sg.id] = sg.ideo.souv > 20 ? 2 : -2;
      nudge(me, { seg, cred: -3, noto: 2 });
      note = 'Ton noyau dur se mobilise. Le reste du pays doute.';
    }
    // un gros raté (curseur très loin de la zone) devient une séquence gênante
    if (!success && a.style === 'stance' && (played ? score < 0.15 : R.chance(0.25))) worst = true;
    scoreTot += success ? 1 : 0;
    feedback.push({ q: q.text, a: a.label, success, note, perf: played ? score : undefined });
  });
  me.stats.eloquence = clamp(me.stats.eloquence + 0.3, 0, 99);
  pl.flags.interviews = (pl.flags.interviews ?? 0) + 1;
  if (!answers.some((id, i) => iv.questions[i]?.answers.find((x) => x.id === id)?.style === 'attaque_media')) pl.flags['rel_' + mediaId] = clamp((pl.flags['rel_' + mediaId] ?? 0) + (long ? 5 : 3), -100, 100);
  const after = presShares(s).shares[me.id] ?? 0;
  let headline: string;
  if (worst && scoreTot <= iv.questions.length / 2) {
    headline = `Interview ratée de ${me.name} sur ${media.name} : la séquence tourne en boucle`;
    nudge(me, { symp: -3 });
    if (skillMode ? scoreTot === 0 : R.chance(0.5)) schedule(s, pl, 'badbuzz', 1, { src: media.name });
  } else headline = bestQuote ? `${me.name} sur ${media.name} : « ${bestQuote} »` : `${me.name} invité·e de ${iv.show} (${media.name})`;
  addNews(s, me.countryId, headline, 'media', media.name, worst ? 'neg' : 'pos');
  reactPosts(s, me, bestQuote || headline, !worst);
  // I-04 · la petite phrase qui tourne en boucle pendant des jours
  // la petite phrase : elle tourne si tu as eu au moins deux timings parfaits (ou si l'interview a viré au fiasco)
  if (bestQuote && media.reach >= 50 && (worst || (skillMode ? perfects >= 2 : R.chance(0.3 + (scoreTot === iv.questions.length ? 0.2 : 0))))) {
    pl.pp = { quote: bestQuote, day: s.day, good: !worst };
    (pl.quotes ??= []).unshift({ day: s.day, text: bestQuote, by: me.name });
    if (pl.quotes.length > 60) pl.quotes.length = 60;
    nudge(me, { noto: 2 });
  }
  const delta = after - before;
  const sg = (v: number) => (v >= 0 ? '+' : '') + v.toFixed(1);
  const imageTxt = `crédibilité ${sg(me.credibilite - b0.cred)}, opinion ${sg(me.sympathie - b0.symp)}, notoriété ${sg(me.notoriete - b0.noto)}`;
  const summary = `${scoreTot}/${iv.questions.length} réponses réussies. ${cand ? `Intentions de vote : ${delta >= 0 ? '+' : ''}${delta.toFixed(2)} pt. ` : ''}Image : ${imageTxt}.`;
  return { feedback, headline, summary };
}

function reactPosts(s: GameState, me: Politician, about: string, good: boolean) {
  const fans = ['Militant·e de terrain', 'Une électrice déçue', 'Le Comptoir Politique', 'Mathieu, 34 ans', 'Infos France Direct', 'Un prof de SES', 'Agriculteur du Gers', 'Étudiante en droit'];
  const n = R.int(1, 3);
  for (let i = 0; i < n; i++) {
    const pos = R.chance(good ? 0.65 : 0.25);
    const t = pos
      ? R.pick([`Enfin quelqu'un qui parle vrai. ${me.name.split(' ').slice(-1)[0]} 2027 🇫🇷`, `« ${about.slice(0, 80)} » 👏`, 'Ça fait du bien d\'entendre ça', 'Très solide ce soir.'])
      : R.pick([`${me.name.split(' ').slice(-1)[0]}, c'est non. Jamais.`, 'Encore des promesses en l\'air…', 'La blague 😂', 'Aucune crédibilité.', 'Qui finance tout ça ?']);
    const author = R.pick(fans);
    addPost(s, author, '@' + author.replace(/[^A-Za-z]/g, '').slice(0, 12).toLowerCase(), R.pick(['x', 'tiktok', 'instagram']), t, R.int(30, 9000));
  }
}

// ---------- Réseaux sociaux ----------
export interface PostStats {
  views: number;
  shares: number;
  comments: number;
  positive: number;
  followersGained: number;
  touched: { seg: string; v: number }[];
  viral: boolean;
  badbuzz: boolean;
}
export function resolveSocial(s: GameState, pl: Player, platformId: string, themeId: string, stanceId: string, toneId: string): { text: string; stats: PostStats } {
  const me = s.pols[pl.polId];
  const plat = PLATFORMS.find((p) => p.id === platformId)!;
  const tone = TONES.find((t) => t.id === toneId)!;
  const th = THEME_BY_ID[themeId];
  const st: Stance = th.stances.find((x) => x.id === stanceId) ?? th.stances[0];
  const fit = fitOf(me, st.ideo);
  const viral = Math.exp(R.normal(0, 0.8));
  const followers = pl.followers?.[platformId] ?? 0;
  const views = Math.round((Math.pow(me.notoriete / 100 + 0.05, 0.8) * 500000 + followers * 0.35) * plat.reach * tone.viral * viral * (1 + staffB(pl, 'numerique') * 0.25));
  const seg: Record<string, number> = {};
  for (const sg of SEGMENTS) {
    const appeal = 1 - 2.6 * dist(sg.ideo, st.ideo);
    const w = (plat.aud as unknown as Record<string, number>)[sg.id] ?? 0.8;
    seg[sg.id] = clamp(appeal * 1.6 * w * Math.min(2, views / 400000) * tone.cred, -3, 3);
  }
  const co = coherence(s, pl, me, themeId, st.id, st.ideo);
  nudge(me, { seg, noto: Math.min(4, views / 300000), cred: co.cred * tone.cred });
  rememberPosition(s, pl, me, themeId, st.id, st.ideo, co.kind);
  if (toneId === 'clash') pl.flags.clashes = (pl.flags.clashes ?? 0) + 1;
  const gained = Math.round(views * 0.006 * (0.5 + fit) * (toneId === 'clash' ? 0.7 : 1));
  if (pl.followers) pl.followers[platformId] = (pl.followers[platformId] ?? 0) + gained;
  let bad = false;
  let risk = tone.risk * (me.traits.includes('gaffeur') ? 2 : 1) * (1 + (60 - me.stats.eloquence) / 100) * (1 - staffB(pl, 'numerique') * 0.3);
  const text = toneId === 'clash' ? `${st.quote}. Pendant que d'autres ${R.pick(['font des promesses', 'dorment', 'se cachent', 'mentent'])}, moi j'agis.` : toneId === 'humour' ? `POV : tu découvres que ${st.quote.toLowerCase()} 😅 #${th.name.split(' ')[0]}` : toneId === 'pedago' ? `🧵 ${th.name} : pourquoi je dis « ${st.quote} ». Les chiffres, les solutions. (1/8)` : toneId === 'emotion' ? `Ce matin j'ai rencontré Sylvie, aide-soignante. Elle m'a dit : « on n'en peut plus ». ${st.quote}.` : toneId === 'coulisses' ? `Dans les coulisses de la campagne 🎬 ${st.quote}.` : `${st.quote}.`;
  addPost(s, me.name, '@' + me.name.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z]/g, '').slice(0, 15), platformId, text, views / 40, s.parties[me.partyId ?? '']?.color, true);
  let out = `${views.toLocaleString('fr-FR')} vues sur ${plat.name}.`;
  if (R.chance(risk)) {
    nudge(me, { symp: -R.range(3, 6), cred: -3, noto: 3 });
    addNews(s, me.countryId, `Bad buzz : le post de ${me.name} sur ${plat.name} provoque un tollé`, 'polemique', 'BFMTV', 'neg');
    schedule(s, pl, 'badbuzz', 0, { src: plat.name });
    bad = true;
    out += ' ⚠️ BAD BUZZ : ton post est repris partout, pas pour les bonnes raisons.';
  } else if (viral > 2.2) {
    nudge(me, { noto: 4, symp: 2 });
    out += ' 🔥 Le post devient viral !';
    addNews(s, me.countryId, `Le post de ${me.name} fait un carton sur ${plat.name}`, 'media', 'HugoDécrypte', 'pos');
  }
  if (fit < 0.35) out += ' Tes soutiens ne comprennent pas cette prise de position.';
  me.stats.charisme = clamp(me.stats.charisme + 0.1, 0, 99);
  const positive = Math.round(clamp(50 + Object.values(seg).reduce((a, b) => a + b, 0) * 4 - (bad ? 35 : 0) + (fit - 0.5) * 20, 3, 97));
  const touched = Object.entries(seg).map(([k, v]) => ({ seg: SEGMENTS.find((x) => x.id === k)?.name ?? k, v: Math.round(v * 10) / 10 })).sort((a, b) => Math.abs(b.v) - Math.abs(a.v)).slice(0, 3);
  return { text: out, stats: { views, shares: Math.round(views * 0.018 * tone.viral), comments: Math.round(views * 0.004 * (toneId === 'clash' ? 3 : 1)), positive, followersGained: gained, touched, viral: viral > 2.2, badbuzz: bad } };
}

// ---------- Débats ----------
export const DEBATE_TACTICS = [
  { id: 'attaque', label: 'Attaquer', desc: 'Mettre l\'adversaire face à ses contradictions. Bat « Défendre son projet ».' },
  { id: 'chiffres', label: 'Chiffres et faits', desc: 'Fact-checker en direct. Bat « Attaquer ».' },
  { id: 'emotion', label: 'Émotion', desc: 'Parler des vrais gens. Bat « Chiffres ».' },
  { id: 'projet', label: 'Défendre son projet', desc: 'Rester sur le fond. Bat « Émotion ».' },
];
export const BEATS: Record<string, string> = { attaque: 'projet', chiffres: 'attaque', emotion: 'chiffres', projet: 'emotion' };

export interface DebatePlan {
  themes: string[];
  rivals: string[];
}
/** Les thèmes du débat. Même tirage pour tous les participants (utile quand les deux joueurs s'affrontent). */
export function buildDebate(s: GameState, pl: Player, rivals: string[], final = false, format?: string): DebatePlan {
  const rng = new Rng(hashStr(`deb|${s.day}|${[pl.polId, ...rivals].sort().join(',')}`));
  const F = format ? DEBATE_FORMATS[format] : undefined;
  // un débat à thème (économie, territoires…) pioche dans ses propres sujets
  const pool = F?.pool?.length ? F.pool.filter((x) => THEME_BY_ID[x]) : ['pouvoir_achat', 'immigration', 'securite', 'retraites', 'ecologie', 'ukraine', 'moyen_orient', 'dette', 'institutions', 'ecole'];
  const t = s.fr.topics;
  // les sujets du moment ont plus de chances de tomber
  const ordered = t ? [...pool].sort((a, b) => (t[b] ?? 20) * (0.6 + rng.next()) - (t[a] ?? 20) * (0.6 + rng.next())) : rng.shuffle([...pool]);
  const themes = ordered.slice(0, final ? 5 : Math.min(pool.length, F?.themes ?? 3));
  return { themes, rivals };
}

// I-18 · le grand duel : une ouverture et une conclusion en plus des thèmes
export const OPENINGS = [
  { id: 'vision', label: 'Une vision pour le pays', desc: 'Prendre de la hauteur. Bat « Attaquer d\'entrée ».' },
  { id: 'attaque', label: 'Attaquer d\'entrée', desc: 'Déstabiliser l\'adversaire dès la première minute. Bat « Parler de soi ».' },
  { id: 'proximite', label: 'Parler de soi, de ses racines', desc: 'Toucher les gens. Bat « Une vision ».' },
];
export const OPEN_BEATS: Record<string, string> = { vision: 'attaque', attaque: 'proximite', proximite: 'vision' };
export const CLOSINGS = [
  { id: 'espoir', label: 'L\'espoir', desc: 'Finir sur une note positive. Efficace si tu as bien débattu.' },
  { id: 'peur', label: 'Le danger', desc: '« Si mon adversaire gagne… ». Mobilise ta base, braque les autres.' },
  { id: 'rassembler', label: 'La main tendue', desc: 'S\'adresser aux électeurs des autres. Plus de crédibilité.' },
];
export interface DebateExtra {
  /** le format d'un débat en plus (débat à thème, face-à-face d'entre-deux-tours, défi) */
  format?: string;
  /** le combat : la réussite de chaque coup (mini-jeu), la manche de la phrase qui tue, tes réactions aux coupures */
  perf?: number[];
  punch?: number;
  interrupts?: string[];
  opening?: string;
  closing?: string;
  /** l'adversaire est l'autre joueur : ses vrais choix remplacent ceux de l'ordinateur (S-02) */
  human?: { pl: Player; picks: { stance: string; tactic: string }[]; opening?: string; closing?: string };
}
export type DebateResult = { rounds: { theme: string; me: string; rival: string; rivalTactic: string; win: boolean | null; text: string }[]; verdict: Record<string, number>; headline: string; opening?: string; closing?: string; ko?: 'moi' | 'rival' | null; hp?: { me: number; rv: Record<string, number> } };

/** Le point de vue de l'autre joueur sur le même débat. */
export function mirrorDebate(s: GameState, r: DebateResult, aId: string): DebateResult {
  const a = s.pols[aId];
  return {
    ...r,
    rounds: r.rounds.map((x) => ({ theme: x.theme, me: x.rival.replace(/^[^:]+ : /, ''), rival: `${a.name} : ${x.me}`, rivalTactic: '', win: x.win === null ? null : !x.win, text: x.win === null ? 'Match nul sur ce thème.' : x.win ? `${a.name.split(' ').slice(-1)[0]} prend le dessus.` : 'Tu remportes cet échange.' })),
  };
}

export function medianVoter(): Ideo {
  const tot = SEGMENTS.reduce((a, s) => a + s.share * s.turnout, 0);
  const m: any = { eco: 0, auth: 0, souv: 0, soc: 0, env: 0 };
  for (const sg of SEGMENTS) for (const k in m) m[k] += ((sg.ideo as any)[k] * sg.share * sg.turnout) / tot;
  return m;
}

export function resolveDebate(s: GameState, pl: Player, rivals: string[], picks: { stance: string; tactic: string }[], final = false, ex: DebateExtra = {}): DebateResult {
  // contre l'ordinateur, le débat se joue comme un combat (manches, barres de vie, K.O.)
  if (!ex.human) return resolveCombatDebate(s, pl, rivals, picks, final, ex);
  const plan = buildDebate(s, pl, rivals, final, ex.format);
  const H = ex.human;
  // ouverture
  const rOpen = H?.opening ?? R.pick(OPENINGS).id;
  let openA = 0;
  let openB = 0;
  if (final && ex.opening) {
    if (OPEN_BEATS[ex.opening] === rOpen) openA = 8;
    if (OPEN_BEATS[rOpen] === ex.opening) openB = 8;
  }
  const me = s.pols[pl.polId];
  const mv = medianVoter();
  const rounds: { theme: string; me: string; rival: string; rivalTactic: string; win: boolean | null; text: string }[] = [];
  let myScore = 0;
  const rivalScore: Record<string, number> = Object.fromEntries(rivals.map((r) => [r, 0]));
  plan.themes.forEach((tid, i) => {
    const th = THEME_BY_ID[tid];
    const pick = picks[i] ?? { stance: th.stances[0].id, tactic: 'projet' };
    const st = th.stances.find((x) => x.id === pick.stance) ?? th.stances[0];
    const rv = rivals[i % rivals.length];
    const rp = s.pols[rv];
    let rst = th.stances[0];
    let bd = 9;
    for (const x of th.stances) {
      const d = dist(rp.ideo, x.ideo);
      if (d < bd) {
        bd = d;
        rst = x;
      }
    }
    const hp = H && H.pl.polId === rv ? H.picks[i] : undefined;
    if (hp) rst = th.stances.find((x) => x.id === hp.stance) ?? rst;
    const rTactic = hp ? hp.tactic : rp.traits.includes('tribun') || rp.stats.imprevisibilite > 50 ? R.pick(['attaque', 'emotion', 'attaque']) : rp.traits.includes('techno') ? 'chiffres' : R.pick(['attaque', 'chiffres', 'emotion', 'projet']);
    const base = (p: Politician) => p.stats.eloquence * 0.5 + p.stats.charisme * 0.3 + p.stats.competence * 0.2;
    let a = base(me) + (1 - dist(mv, st.ideo) * 2.5) * 14 + fitOf(me, st.ideo) * 8 + R.normal(0, 9);
    let b = base(rp) + (1 - dist(mv, rst.ideo) * 2.5) * 14 + (hp ? fitOf(rp, rst.ideo) * 8 + Math.min(3, H!.pl.flags.debatePrep ?? 0) * 4 : 6) + R.normal(0, 9);
    a += Math.min(3, pl.flags.debatePrep ?? 0) * 4;
    // I-11 : une attaque préparée contre ce rival
    if (pick.tactic === 'attaque' && pl.flags['atk_' + rv]) a += 8 * pl.flags['atk_' + rv];
    if (i === 0) {
      a += openA;
      b += openB;
    }
    if (BEATS[pick.tactic] === rTactic) a += 12;
    if (BEATS[rTactic] === pick.tactic) b += 12;
    if (me.traits.includes('calme')) a += 4;
    const win = Math.abs(a - b) < 3 ? null : a > b;
    if (win === true) myScore++;
    if (win === false) rivalScore[rv]++;
    const tl = DEBATE_TACTICS.find((t) => t.id === pick.tactic)!.label;
    const rl = DEBATE_TACTICS.find((t) => t.id === rTactic)!.label;
    rounds.push({ theme: th.name, me: `${tl} · « ${st.quote} »`, rival: `${rp.name} : ${rl} · « ${rst.quote} »`, rivalTactic: rTactic, win, text: win === true ? 'Tu remportes cet échange.' : win === false ? `${rp.name.split(' ').slice(-1)[0]} prend le dessus.` : 'Match nul sur ce thème.' });
  });
  pl.flags.debatePrep = 0;
  for (const r of rivals) delete pl.flags['atk_' + r];
  if (H) H.pl.flags.debatePrep = 0;
  const total = rounds.length;
  let myPct = clamp(Math.round(((myScore + 0.5) / (total + 1)) * 100 + R.normal(0, 5)), 8, 85);
  // conclusion
  const closeFx = (id: string | undefined, p: Politician, won: boolean) => {
    if (!final || !id) return 0;
    const c = candidacyOf(s, p.id);
    if (id === 'espoir') return won ? 4 : 1;
    if (id === 'peur') {
      if (c) c.enthusiasm = clamp((c.enthusiasm ?? 50) + 4, 0, 100);
      nudge(p, { symp: -1 });
      return 2;
    }
    nudge(p, { cred: 1 });
    return 2;
  };
  const rvTot = rivals.reduce((a, r) => a + rivalScore[r], 0);
  myPct = clamp(myPct + closeFx(ex.closing, me, myScore >= rvTot) - (H ? closeFx(H.closing, s.pols[H.pl.polId], rvTot >= myScore) : rivals.length === 1 && final ? 2 : 0), 8, 88);
  const verdict: Record<string, number> = { [me.id]: myPct };
  const rest = 100 - myPct;
  const rtot = rivals.reduce((acc, r) => acc + rivalScore[r] + 1, 0);
  for (const r of rivals) verdict[r] = Math.round((rest * (rivalScore[r] + 1)) / rtot);
  const mult = final ? 2 : ex.format && DEBATE_FORMATS[ex.format] ? 1.2 * DEBATE_FORMATS[ex.format].poids : 1.2;
  const cand = candidacyOf(s, me.id);
  const myExpected = 100 / (rivals.length + 1);
  if (cand) cand.momentum += ((myPct - myExpected) / 100) * 0.35 * mult;
  for (const r of rivals) {
    const rc = candidacyOf(s, r);
    if (rc) rc.momentum += ((verdict[r] - myExpected) / 100) * (H?.pl.polId === r ? 0.35 : 0.25) * mult;
  }
  if (H) {
    const hp = s.pols[H.pl.polId];
    nudge(hp, { noto: 3, cred: ((verdict[hp.id] ?? 50) - myExpected) / 6 });
  }
  nudge(me, { noto: 3, cred: (myPct - myExpected) / 6 });
  const winner = Object.entries(verdict).sort((a, b) => b[1] - a[1])[0][0];
  const headline = `Débat : ${s.pols[winner].name} jugé·e le/la plus convaincant·e (${verdict[winner]} %)`;
  addNews(s, '250', headline, 'campagne', 'Elabe pour BFMTV');
  return { rounds, verdict, headline, opening: final ? `${OPENINGS.find((o) => o.id === ex.opening)?.label ?? '—'} contre ${OPENINGS.find((o) => o.id === rOpen)?.label}${openA ? ' : tu prends l\'ascendant d\'entrée.' : openB ? ' : ton adversaire démarre mieux.' : '.'}` : undefined, closing: final ? CLOSINGS.find((c) => c.id === ex.closing)?.label : undefined };
}

/** Le débat-combat contre l'ordinateur : le moteur rejoue exactement le combat de l'écran. */
function resolveCombatDebate(s: GameState, pl: Player, rivals: string[], picks: { stance: string; tactic: string }[], final: boolean, ex: DebateExtra): DebateResult {
  const me = s.pols[pl.polId];
  const setup = combatSetup(s, pl, rivals, final, ex.format);
  const st = runCombat(s, pl, setup, { picks, perf: ex.perf, punch: ex.punch, interrupts: ex.interrupts, opening: final ? ex.opening : undefined });
  pl.flags.debatePrep = 0;
  for (const r of rivals) delete pl.flags['atk_' + r];
  const verdict = combatVerdict(st, me.id);
  // la conclusion du grand duel
  if (final && ex.closing) {
    const c = candidacyOf(s, me.id);
    const won = st.hpMe >= Math.min(...Object.values(st.hpRv));
    let bonus = 2;
    if (ex.closing === 'espoir') bonus = won ? 4 : 1;
    if (ex.closing === 'peur') {
      if (c) c.enthusiasm = clamp((c.enthusiasm ?? 50) + 4, 0, 100);
      nudge(me, { symp: -1 });
    }
    if (ex.closing === 'rassembler') nudge(me, { cred: 1 });
    verdict[me.id] = clamp(verdict[me.id] + bonus, 8, 90);
    const rest = 100 - verdict[me.id];
    const tot = rivals.reduce((a, r) => a + (verdict[r] ?? 1), 0) || 1;
    for (const r of rivals) verdict[r] = Math.round((rest * (verdict[r] ?? 1)) / tot);
  }
  const myPct = verdict[me.id];
  const F = ex.format ? DEBATE_FORMATS[ex.format] : undefined;
  const mult = (final ? 2 : F ? 1.2 * F.poids : 1.2) * (st.ko ? 1.25 : 1);
  const cand = candidacyOf(s, me.id);
  const myExpected = 100 / (rivals.length + 1);
  if (cand) cand.momentum += ((myPct - myExpected) / 100) * 0.35 * mult;
  for (const r of rivals) {
    const rc = candidacyOf(s, r);
    if (rc) rc.momentum += ((verdict[r] - myExpected) / 100) * 0.25 * mult;
  }
  nudge(me, { noto: 3, cred: (myPct - myExpected) / 6 });
  const winner = Object.entries(verdict).sort((a, b) => b[1] - a[1])[0][0];
  const headline = st.ko ? `Débat : ${s.pols[winner].name} met son adversaire K.O. (${verdict[winner]} % le jugent plus convaincant·e)` : `Débat : ${s.pols[winner].name} jugé·e le/la plus convaincant·e (${verdict[winner]} %)`;
  addNews(s, '250', headline, 'campagne', 'Elabe pour BFMTV');
  const rounds = st.log.map((x) => ({ theme: x.theme, me: x.me, rival: x.rival, rivalTactic: setup.moves[x.i].tactic, win: x.win, text: x.text }));
  return {
    rounds, verdict, headline,
    opening: final ? `${OPENINGS.find((o) => o.id === ex.opening)?.label ?? '—'} contre ${OPENINGS.find((o) => o.id === setup.rOpen)?.label}` : undefined,
    closing: final ? CLOSINGS.find((c) => c.id === ex.closing)?.label : undefined,
    ko: st.ko, hp: { me: st.hpMe, rv: st.hpRv },
  } as DebateResult;
}

export function profileLabel(me: Politician) {
  return ideoLabel(me.ideo);
}
