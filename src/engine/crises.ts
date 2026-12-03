// Les crises du mode Élysée : un niveau (crise, crise grave, crise majeure), des phases heure par heure
// puis jour par jour, et une note de gestion de A à E sur quatre critères (rapidité, présence, justesse, résultat).
// Le contenu est dans src/data/json/elysee-crises.json.
import type { GameState, Player, Message } from './types';
import { clamp } from './rng';
import { R, addNews, sendMsg, fmtDay, dateOf } from './core';
import { ctxOf } from './events';
import { applyEl, fill, mandateDay, type Fx } from './elysee';
import XJ from '../data/json/elysee-crises.json';

export interface CriseChoix { id: string; label: string; fx: Fx; note?: Record<string, number>; niveau?: number; risque?: { chance: number; fx: Fx; note?: Record<string, number>; texte: string } }
export interface CrisePhase { jour: number; quand: string; texte: string; choix: CriseChoix[] }
export interface CriseDef { id: string; nom: string; ico: string; niveau: number; theme: string; cond?: Record<string, any>; poids?: number; hommage?: boolean; phases: CrisePhase[] }
const X = XJ as any;
export const CRISES = X.crises as CriseDef[];
export const CRISE_BY_ID: Record<string, CriseDef> = Object.fromEntries(CRISES.map((c) => [c.id, c]));
export const NIVEAUX = X.niveaux as string[];
export const CRITERES = X.notes.criteres as { k: string; nom: string; desc: string }[];
const EFFETS = X.notes.effets as Record<string, Fx>;
const MOTS = X.notes.mots as Record<string, string>;
const LET = ['E', 'D', 'C', 'B', 'A'];
export const letterOf = (v: number) => LET[clamp(Math.round(v), 0, 4)];
export interface CriseNote { nom: string; ico: string; niveau: number; criteres: { k: string; nom: string; v: string }[]; global: string; mot: string; fx: Fx }

function condOk(s: GameState, pl: Player, cond?: Record<string, any>) {
  if (!cond) return true;
  const c = s.countries['250'];
  const t = s.govs['250']?.mods?.tension ?? 30;
  if (cond.tensionMin !== undefined && t < cond.tensionMin) return false;
  if (cond.deficitMin !== undefined && c.deficit < cond.deficitMin) return false;
  if (cond.fatigueMin !== undefined && (s.pols[pl.polId].fatigue ?? 0) < cond.fatigueMin) return false;
  if (cond.mois && !cond.mois.includes(dateOf(s, s.day).getUTCMonth() + 1)) return false;
  return true;
}

/** Déclencher une crise (au hasard, ou provoquée par une réforme). */
export function startCrise(s: GameState, pl: Player, id: string, vars?: Record<string, string>) {
  const e = pl.elysee;
  const def = CRISE_BY_ID[id];
  if (!e || !def || e.crise) return false;
  e.crise = { id, start: s.day, next: 0, niveau: def.niveau, rises: 0, pts: { r: 0, p: 0, j: 0, s: 0 }, log: [], vars };
  e.lastCrisis = s.day;
  addNews(s, '250', def.nom, 'societe', 'BFMTV', 'neg');
  deliver(s, pl);
  return true;
}

function deliver(s: GameState, pl: Player) {
  const e = pl.elysee!;
  const st = e.crise!;
  const def = CRISE_BY_ID[st.id];
  const jour = def.phases[st.next].jour;
  const idx = def.phases.map((_, i) => i).filter((i) => i >= st.next && def.phases[i].jour === jour);
  const vac = st.next === 0 && (e.vacances ?? -1) >= s.day;
  const m = sendMsg(s, pl, {
    kind: 'elysee', urgent: true, from: 'Cellule interministérielle de crise', role: `${NIVEAUX[st.niveau]} · ${def.nom}`,
    subject: st.next === 0 ? `${def.ico} ${def.nom}` : `${def.ico} ${def.nom} : la crise continue`,
    body: fill(def.phases[idx[0]].texte, st.vars ?? {}) + (idx.length > 1 ? `\n\n${idx.length} décisions à prendre d'affilée, heure par heure.` : ''),
    ref: { tpl: '_crise', p: { id: st.id, phases: idx, vac } },
  });
  st.wait = m.id;
}

export function criseResolve(s: GameState, pl: Player, m: Message, picks: { vac?: string; choix?: string[] }): { ok: boolean; text: string; data?: any } {
  const e = pl.elysee!;
  const p = m.ref!.p as { id: string; phases: number[]; vac?: boolean };
  const st = e.crise;
  m.resolved = 'ok';
  m.read = true;
  if (!st || st.id !== p.id) return { ok: true, text: 'Cette crise est terminée.' };
  const def = CRISE_BY_ID[st.id];
  const x = ctxOf(s, pl);
  const lines: string[] = [];
  const add = (n?: Record<string, number>) => { for (const k in n ?? {}) st.pts[k] = (st.pts[k] ?? 0) + n![k]; };
  if (p.vac) {
    if (picks.vac === 'rester') {
      add({ p: -2, j: -1 });
      lines.push('Tu restes au fort de Brégançon. Les chaînes info tournent en boucle : « Où est le président ? »');
    } else {
      add({ p: 2, r: 1 });
      applyEl(x, { fatigue: 10 });
      e.vacances = s.day - 1;
      addNews(s, '250', 'Le président interrompt ses vacances et rentre à Paris', 'institutions', 'franceinfo');
      lines.push('Tu interromps tes vacances et rentres à Paris dans la nuit.');
    }
  }
  p.phases.forEach((i, k) => {
    const ph = def.phases[i];
    if (!ph) return;
    const c = ph.choix.find((cc) => cc.id === picks.choix?.[k]) ?? ph.choix[ph.choix.length - 1];
    if (c.risque && R.chance(c.risque.chance)) {
      applyEl(x, c.risque.fx);
      add(c.risque.note);
      lines.push(`${ph.quand} — ${c.label}`, `   ⚠ ${c.risque.texte}`);
    } else {
      applyEl(x, c.fx);
      add(c.note);
      lines.push(`${ph.quand} — ${c.label}`);
    }
    if (c.niveau) {
      st.niveau = clamp(st.niveau + c.niveau, 1, 4);
      if (c.niveau > 0) {
        st.rises++;
        lines.push(`   La crise s'aggrave : ${NIVEAUX[st.niveau].toLowerCase()}.`);
      }
    }
  });
  st.log.push(...lines);
  st.next = Math.max(...p.phases) + 1;
  st.wait = undefined;
  m.outcome = lines.join('\n');
  if (st.next >= def.phases.length) {
    const note = finish(s, pl);
    return { ok: true, text: lines.join('\n'), data: { lines, note } };
  }
  const nextDay = st.start + def.phases[st.next].jour;
  lines.push(`La crise n'est pas finie. Prochain point : ${nextDay <= s.day ? 'demain' : fmtDay(s, nextDay)}.`);
  m.outcome = lines.join('\n');
  return { ok: true, text: lines.join('\n'), data: { lines } };
}

function finish(s: GameState, pl: Player): CriseNote {
  const e = pl.elysee!;
  const st = e.crise!;
  const def = CRISE_BY_ID[st.id];
  const t = s.govs['250']?.mods?.tension ?? 30;
  const res = (t > 65 ? -0.5 : t < 35 ? 0.3 : 0) - st.rises * 0.5 + R.range(-0.6, 0.6);
  const vals: Record<string, number> = { r: 2 + st.pts.r, p: 2 + st.pts.p, j: 2 + st.pts.j, s: 2 + st.pts.s + res };
  for (const k in vals) vals[k] = clamp(vals[k], 0, 4);
  const avg = (vals.r + vals.p + vals.j + vals.s) / 4;
  const g = letterOf(avg);
  const x = ctxOf(s, pl);
  applyEl(x, EFFETS[g]);
  (e.crises ??= []).push({ id: st.id, day: s.day, note: g, niveau: st.niveau });
  if (g === 'A' || g === 'E' || st.niveau >= 3) e.dates.push({ day: s.day, text: `${def.nom} : gestion notée ${g}` });
  addNews(s, '250', `${def.nom} : ${MOTS[g].charAt(0).toLowerCase() + MOTS[g].slice(1).replace(/\.$/, '')}`, 'institutions', 'Le Monde', g <= 'B' ? 'pos' : g >= 'D' ? 'neg' : 'neu');
  if (def.hommage) e.hommage = s.day + 3;
  e.crise = undefined;
  return { nom: def.nom, ico: def.ico, niveau: st.niveau, criteres: CRITERES.map((c) => ({ k: c.k, nom: c.nom, v: letterOf(vals[c.k]) })), global: g, mot: MOTS[g], fx: EFFETS[g] ?? {} };
}

export function crisesDaily(s: GameState, pl: Player) {
  const e = pl.elysee;
  if (!e || e.stage !== 'ok') return;
  const st = e.crise;
  if (st) {
    if (st.wait) {
      const m = pl.inbox.find((x) => x.id === st.wait);
      if (m && !m.resolved) return;
      st.wait = undefined;
    }
    const def = CRISE_BY_ID[st.id];
    if (!def || st.next >= def.phases.length) { e.crise = undefined; return; }
    if (s.day >= st.start + def.phases[st.next].jour) deliver(s, pl);
    return;
  }
  // la crise que le président sortant t'avait annoncée : tu es mieux préparé·e
  if (e.dossierCrise && s.day >= e.dossierCrise.day) {
    const id = e.dossierCrise.id;
    e.dossierCrise = undefined;
    if (startCrise(s, pl, id)) {
      e.crise!.pts.r += 1;
      e.crise!.pts.s += 1;
      e.crise!.log.push('Le président sortant t\'avait prévenu·e : tu étais préparé·e.');
      return;
    }
  }
  if (mandateDay(s, pl) < 25 || s.day - (e.lastCrisis ?? e.since) < 35) return;
  const t = s.govs['250']?.mods?.tension ?? 30;
  let ch = 0.012 + t / 4000;
  if ((e.vacances ?? -1) >= s.day) ch *= 1.6;
  if (!R.chance(ch)) return;
  const pool = CRISES.filter((d) => condOk(s, pl, d.cond) && !(e.crises ?? []).some((c) => c.id === d.id && s.day - c.day < 500));
  if (!pool.length) return;
  const tot = pool.reduce((a, d) => a + (d.poids ?? 1), 0);
  let roll = R.range(0, tot);
  const pick = pool.find((d) => (roll -= d.poids ?? 1) <= 0) ?? pool[pool.length - 1];
  startCrise(s, pl, pick.id, pick.id === 'greve' ? { cause: 'la vie chère' } : undefined);
}

/** Pour l'écran : la crise en cours. */
export function criseView(pl: Player) {
  const st = pl.elysee?.crise;
  if (!st) return null;
  const def = CRISE_BY_ID[st.id];
  return def ? { def, st, niveau: NIVEAUX[st.niveau] } : null;
}
