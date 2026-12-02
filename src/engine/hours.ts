// Les grands jours heure par heure (2E-03), la cellule de crise en direct (2F-03), la tenue du grand débat (2A-02).
import type { GameState, Player } from './types';
import { DELIVER_HOOKS, ctxOf } from './events';
import { sendMsg, addNews, candidacyOf, pollOf, R } from './core';
import { applyFx } from './dataev';
import data from '../data/json/grands-jours.json';

const SC = (data as any).scenarios as Record<string, { title: string; steps: { h: string; t: string; c: { id: string; label: string; fx: Record<string, any>; txt: string }[] }[] }>;

export function openHours(s: GameState, pl: Player, id: string, vars: Record<string, string> = {}) {
  const sc = SC[id];
  if (!sc || pl.inbox.some((m) => m.kind === 'hours' && !m.resolved)) return;
  sendMsg(s, pl, { kind: 'hours', urgent: true, from: 'Ton cabinet', role: 'Heure par heure', subject: sc.title, body: 'Une journée hors du commun : plusieurs décisions à prendre, heure après heure.', ref: { tpl: '_hours', p: { id, step: 0, vars, log: [] } }, expires: s.day + 2 });
}
export function hoursStep(s: GameState, pl: Player, msgId: string, choice: string): string {
  const m = pl.inbox.find((x) => x.id === msgId);
  if (!m || m.kind !== 'hours' || m.resolved) return '';
  const p = m.ref!.p as any;
  const step = SC[p.id]?.steps[p.step];
  const c = step?.c.find((x) => x.id === choice);
  if (!step || !c) return '';
  const x = ctxOf(s, pl);
  const fx = { ...c.fx };
  if (fx.debatePrep) {
    pl.flags.debatePrep = Math.min(3, (pl.flags.debatePrep ?? 0) + fx.debatePrep);
    delete fx.debatePrep;
  }
  applyFx(x, fx);
  if (p.id === 'jour_debat' && step.h === '19 h') addNews(s, pl.countryId, `La tenue de ${s.pols[pl.polId].name} pour le débat fait parler : ${c.label.toLowerCase()}`, 'media', 'Le Parisien');
  p.log.push(`${step.h} — ${c.label} : ${c.txt}`);
  p.step++;
  if (p.step >= SC[p.id].steps.length) {
    m.resolved = 'fini';
    m.read = true;
    m.outcome = p.log.join('\n');
  }
  return c.txt;
}
export function hoursStepOf(m: { ref?: { p: any } }) {
  const p = m.ref?.p;
  const sc = p ? SC[p.id] : undefined;
  if (!sc) return null;
  const st = sc.steps[p.step];
  if (!st) return null;
  return { ...st, t: st.t.replace(/\{(\w+)\}/g, (_: string, k: string) => p.vars?.[k] ?? '') };
}

/** Quand une crise grave éclate, la cellule de crise s'ouvre. */
DELIVER_HOOKS.push((s, pl, tplId) => {
  if (['attentat', 'cr_otages1', 'catastrophe', '2o_027'].includes(tplId) && s.players.some((p) => p === pl)) openHours(s, pl, 'cellule_crise');
});

/** Les jours de vote et de débat. */
export function hoursDaily(s: GameState) {
  const P = s.fr.pres;
  for (const pl of s.players) {
    if (pl.gameOver || pl.countryId !== '250') continue;
    const c = candidacyOf(s, pl.polId);
    if (!c || c.status === 'retire') continue;
    if (s.day === P.round1 || (s.day === P.round2 && P.finalists?.includes(pl.polId))) {
      const score = s.day === P.round1 ? P.r1?.[pl.polId] : P.r2?.[pl.polId];
      const sc = score ?? pollOf(s, pl.polId);
      openHours(s, pl, 'soir_election', { score: sc.toFixed(1).replace('.', ','), tendance: sc > pollOf(s, pl.polId) ? 'plutôt bonnes' : R.chance(0.5) ? 'mitigées' : 'mauvaises' });
    }
    const plus = (P.debatsPlus ?? []).some((d) => d.day === s.day && (d.kind === 'multi' ? s.day < P.round1 : d.a ? d.a === pl.polId || d.b === pl.polId : P.phase === 'entre2' && P.finalists?.includes(pl.polId)));
    if ((P.debates ?? []).includes(s.day + 0) || plus || (P.phase === 'entre2' && s.day === P.debatT2 && P.finalists?.includes(pl.polId))) openHours(s, pl, 'jour_debat');
  }
}
