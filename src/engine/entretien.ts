// Le grand entretien présidentiel : deux journalistes, 10 à 15 questions sur ton mandat (bilan, lois, promesses,
// gouvernement, affaires) et sur ce qui se passe dans le monde. Les questions viennent de ce qui s'est vraiment
// passé dans ta partie.
import type { GameState, Player } from './types';
import type { ActResult } from './sim';
import { addNews, nudge, logPl, isHeadOfState } from './core';
import { Rng, hashStr, clamp } from './rng';
import { THEME_BY_ID } from '../data/themes';
import { LAW_BY_ID } from '../data/laws';
import { PROGRAM_MEASURES } from '../data/backgrounds';
import E from '../data/json/entretien-presidentiel.json';

type Fx = { approval?: number; cred?: number; symp?: number };
type AnsDef = { label: string; text: string; tag: string; fx: Fx; fx_bad?: Fx; fx_good?: Fx; note: [string, string] };
const Q = (E as any).questions as Record<string, { textes: string[]; textes_493?: string[]; reponses?: Record<string, AnsDef> }>;
export const ENTRETIEN_ATTENTE: number = (E as any).attente_jours ?? 30;

export interface PresAnswer { id: string; label: string; text: string; tag: string }
export interface PresQuestion { kind: string; who: 0 | 1; text: string; ctx: 'bad' | 'good' | 'neutre'; ref?: string; answers: PresAnswer[] }
export interface PresInterview { journalists: [string, string]; medias: [string, string]; questions: PresQuestion[]; mois: number }
/** Ce que le joueur a répondu : le moteur recalcule les effets à partir de ça. */
export interface PresItem { kind: string; ans: string; ctx?: string; ref?: string }

const fill = (t: string, o: Record<string, string | number>) => t.replace(/\{(\w+)\}/g, (_, k) => String(o[k] ?? ''));
/** Les textes sont écrits au masculin : on les accorde si tu es une présidente. */
function accord(t: string, g: 'H' | 'F') {
  if (g !== 'F') return t;
  return t
    .replace(/\bIl\b/g, 'Elle').replace(/\bil\b/g, 'elle')
    .replace(/Un président/g, 'Une présidente').replace(/le président de tous/g, 'la présidente de tous')
    .replace(/hyperprésident/g, 'hyperprésidente').replace(/homme d'État/g, 'femme d\'État')
    .replace(/Je suis prêt\b/g, 'Je suis prête').replace(/Je suis concentré\b/g, 'Je suis concentrée')
    .replace(/sûr\./g, 'sûre.').replace(/candidat à/g, 'candidate à').replace(/combatif/g, 'combative');
}

/** Quand peut-on refaire un grand entretien ? */
export function entretienPossible(s: GameState, pl: Player): { ok: boolean; text: string } {
  if (!isHeadOfState(s, pl)) return { ok: false, text: 'Réservé au chef de l\'État.' };
  const last = pl.flags.lastEntretien ?? -999;
  if (s.day - last < ENTRETIEN_ATTENTE) return { ok: false, text: `Un grand entretien ne se fait pas tous les jours : le prochain est possible dans ${ENTRETIEN_ATTENTE - (s.day - last)} jours.` };
  return { ok: true, text: '' };
}

export function buildPresInterview(s: GameState, pl: Player): PresInterview {
  const me = s.pols[pl.polId];
  const c = s.countries[pl.countryId];
  const g = s.govs[c.id];
  const since = g?.since ?? Math.max(0, s.day - 30);
  const mois = Math.max(1, Math.round((s.day - since) / 30));
  const rng = new Rng(hashStr(`entretien|${s.day}|${me.id}|${pl.flags.entretiens ?? 0}`));
  const J = (E as any).journalistes as { F: string[]; H: string[] };
  const journalists: [string, string] = [rng.pick(J.F), rng.pick(J.H)];
  const medias = rng.pick((E as any).plateaux as [string, string][]);
  const titre = me.gender === 'F' ? 'Madame la Présidente' : 'Monsieur le Président';
  const out: PresQuestion[] = [];
  const add = (kind: string, vars: Record<string, string | number>, ctx: PresQuestion['ctx'] = 'neutre', ref?: string, textes?: string[]) => {
    const def = Q[kind];
    if (!def) return;
    const raw = accord(fill(rng.pick(textes ?? def.textes), { titre, mois, ...vars }), me.gender);
    const text = raw.charAt(0).toUpperCase() + raw.slice(1);
    let answers: PresAnswer[];
    if (kind === 'sujet' && ref) {
      // un sujet de fond : tes positions possibles sur le thème
      answers = THEME_BY_ID[ref].stances.map((st) => ({ id: st.id, label: st.label, text: `« ${st.quote} »`, tag: 'Position' }));
    } else {
      answers = Object.entries(def.reponses ?? {}).map(([id, a]) => ({ id, label: accord(fill(a.label, vars), me.gender), text: accord(fill(a.text, { mois, ...vars }), me.gender), tag: a.tag }));
    }
    out.push({ kind, who: (out.length % 2) as 0 | 1, text, ctx, ref, answers });
  };
  const eco = c as any;
  const appr = Math.round(c.approval);
  add('ouverture', {}, appr < 35 ? 'bad' : appr > 55 ? 'good' : 'neutre');
  add('popularite', { approval: appr }, appr < 35 ? 'bad' : appr > 55 ? 'good' : 'neutre');
  // l'économie : les chiffres du moment
  const ecoQs: [string, Record<string, string | number>, PresQuestion['ctx']][] = [];
  if (eco?.unemployment !== undefined) ecoQs.push(['chomage', { chomage: eco.unemployment.toFixed(1).replace('.', ',') }, eco.unemployment > 8 ? 'bad' : eco.unemployment < 6.5 ? 'good' : 'neutre']);
  if (eco?.inflation !== undefined) ecoQs.push(['inflation', { inflation: eco.inflation.toFixed(1).replace('.', ',') }, eco.inflation > 3 ? 'bad' : eco.inflation < 1.5 ? 'good' : 'neutre']);
  if (eco?.debt !== undefined) ecoQs.push(['dette', { dette: Math.round(eco.debt) }, eco.debt > 110 ? 'bad' : 'neutre']);
  if (eco?.growth !== undefined) ecoQs.push(['croissance', { croissance: eco.growth.toFixed(1).replace('.', ',') }, eco.growth < 0.5 ? 'bad' : eco.growth > 1.5 ? 'good' : 'neutre']);
  // on pose d'abord les sujets qui fâchent
  ecoQs.sort((a, b) => (a[2] === 'bad' ? -1 : 0) - (b[2] === 'bad' ? -1 : 0));
  for (const [k, v, ctx] of ecoQs.slice(0, 2)) add(k, v, ctx);
  // tes lois
  const laws = (g?.laws ?? []).filter((l) => l.status === 'adoptee' && l.day >= since && LAW_BY_ID[l.id]).sort((a, b) => b.day - a.day).slice(0, 2);
  for (const l of laws) add('loi', { loi: LAW_BY_ID[l.id].name }, l.via493 ? 'bad' : 'neutre', l.id, l.via493 ? Q.loi.textes_493 : undefined);
  // tes promesses de campagne
  const party = pl.partyId ? s.parties[pl.partyId] : undefined;
  const promesses = (party?.program ?? []).map((id) => PROGRAM_MEASURES.find((m) => m.id === id)).filter(Boolean) as typeof PROGRAM_MEASURES;
  if (promesses.length) {
    const m = rng.pick(promesses);
    add('promesse', { mesure: m.label }, 'neutre', m.id);
  }
  // le monde pendant ton mandat
  const seen = new Set<string>();
  const world = s.news.filter((n) => n.day >= since && (n.cat === 'monde' || n.cat === 'international') && !seen.has(n.title) && seen.add(n.title)).slice(0, 12);
  for (const n of rng.shuffle([...world]).slice(0, 2)) add('monde', { titre_news: n.title.replace(/[«»"]/g, '').replace(/\s+/g, ' ').trim() }, 'neutre', n.id);
  const war = (s.wars ?? []).find((w) => w.phase === 'guerre');
  if (war && s.countries[war.a] && s.countries[war.b]) add('guerre', { pays_a: s.countries[war.a].name, pays_b: s.countries[war.b].name });
  // la colère sociale
  const social = s.news.find((n) => n.day >= since && n.cat === 'social' && n.countryId === c.id);
  if (social) add('social', { titre_news: social.title.replace(/[«»"]/g, '').replace(/\s+/g, ' ').trim() }, 'bad', social.id);
  // tes affaires
  const sec = (pl.secrets ?? []).find((k) => k.stage === 'article' || k.stage === 'enquete' || k.stage === 'proces');
  if (sec) add('scandale', { secret: sec.label }, 'bad', sec.id);
  // ton gouvernement
  if (g?.pmId && g.pmId !== me.id && s.pols[g.pmId]) add('gouvernement', { pm: s.pols[g.pmId].name }, appr < 35 ? 'bad' : 'neutre');
  // le sujet du moment
  const topics = s.fr.topics ? Object.entries(s.fr.topics).filter(([t]) => THEME_BY_ID[t]).sort((a, b) => b[1] - a[1]) : [];
  for (const [t] of topics.slice(0, out.length < 9 ? 2 : 1)) add('sujet', { theme: THEME_BY_ID[t].name.toLowerCase() }, 'neutre', t);
  // de quoi tenir au moins dix questions : le reste de l'économie, puis d'autres nouvelles du monde
  for (const [k, v, ctx] of ecoQs.slice(2)) if (out.length < 10) add(k, v, ctx);
  for (const n of world.filter((n) => !out.some((q) => q.ref === n.id)).slice(0, 3)) if (out.length < 10) add('monde', { titre_news: n.title.replace(/[«»"]/g, '').replace(/\s+/g, ' ').trim() }, 'neutre', n.id);
  // un long mandat, un long entretien : jusqu'à 15 questions (en gardant de la place pour la fin)
  const max = mois >= 6 ? 13 : 10;
  const body = out.slice(0, max);
  out.length = 0;
  out.push(...body);
  add('avenir', {});
  add('cloture', {});
  out.forEach((q, i) => (q.who = (i % 2) as 0 | 1));
  return { journalists, medias, questions: out, mois };
}

export function resolvePresInterview(s: GameState, pl: Player, items: PresItem[], perf: number[]): ActResult {
  const me = s.pols[pl.polId];
  const c = s.countries[pl.countryId];
  let appr = 0;
  let cred = 0;
  let symp = 0;
  const feedback: { q: string; a: string; note: string; success: boolean; perf?: number }[] = [];
  items.slice(0, 16).forEach((it, i) => {
    const p = clamp(perf[i] ?? 0.6, 0, 1);
    const mult = 0.5 + p;
    if (it.kind === 'sujet') {
      const th = THEME_BY_ID[it.ref ?? ''];
      const st = th?.stances.find((x) => x.id === it.ans);
      if (!th || !st) return;
      // une position claire sur le sujet du moment : ça marque, surtout bien dite
      appr += 0.4 * mult;
      cred += (p >= 0.5 ? 0.4 : -0.4);
      (pl.positions ??= {})[th.id] = { stance: st.id, day: s.day };
      feedback.push({ q: th.name, a: st.label, note: p >= 0.5 ? 'Une position nette sur le sujet du moment.' : 'Tu cherches tes mots sur un sujet attendu.', success: p >= 0.5, perf: p });
      return;
    }
    const def = Q[it.kind]?.reponses?.[it.ans];
    if (!def) return;
    const fx: Fx = { ...def.fx };
    const extra = it.ctx === 'bad' ? def.fx_bad : it.ctx === 'good' ? def.fx_good : undefined;
    for (const [k, v] of Object.entries(extra ?? {})) (fx as any)[k] = ((fx as any)[k] ?? 0) + v;
    const a = (fx.approval ?? 0) * (fx.approval && fx.approval > 0 ? mult : 1);
    appr += a;
    cred += (fx.cred ?? 0) * (fx.cred && fx.cred > 0 ? mult : 1);
    symp += fx.symp ?? 0;
    // tu bafouilles : ça se voit
    if (p < 0.35) {
      appr -= 0.4;
      cred -= 0.3;
    }
    const good = (fx.approval ?? 0) + (fx.cred ?? 0) * 0.6 + (fx.symp ?? 0) * 0.5 >= 0 && p >= 0.35;
    feedback.push({ q: it.kind, a: accord(def.label, me.gender), note: accord(def.note[good ? 0 : 1], me.gender), success: good, perf: p });
  });
  // la popularité bouge, mais pas d'un coup : un entretien ne retourne pas un pays
  const dA = clamp(appr * 0.45, -6, 6);
  c.approval = clamp(c.approval + dA, 1, 97);
  nudge(me, { cred: clamp(cred * 0.5, -4, 4), symp: clamp(symp * 0.6, -3, 3), noto: 2 });
  pl.flags.entretiens = (pl.flags.entretiens ?? 0) + 1;
  pl.flags.lastEntretien = s.day;
  const T = (E as any).titres as Record<string, string>;
  const headline = fill(dA > 2 ? T.top : dA > 0 ? T.bon : dA > -2 ? T.moyen : T.mauvais, { nom: me.name });
  addNews(s, c.id, headline, 'gouvernement', 'TF1');
  logPl(s, pl, headline);
  const sign = (v: number) => (v >= 0 ? '+' : '') + v.toFixed(1).replace('.', ',');
  return { ok: true, text: `${headline}. Popularité ${sign(dA)} point${Math.abs(dA) >= 2 ? 's' : ''}.`, data: { headline, feedback, approval: dA } };
}
