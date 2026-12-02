// Le débat comme un combat : chaque thème est une manche. L'adversaire annonce son coup (ton équipe essaie
// de le lire), tu choisis ta position et ton coup, tu le places (mini-jeu), et les barres de vie baissent.
// Coupures de parole entre les manches, « phrase qui tue » quand la jauge est pleine, K.O. possible.
// Tout est tiré au sort de façon fixe (même graine) : l'écran et le moteur calculent exactement le même combat.
import type { GameState, Player, Politician } from './types';
import { Rng, hashStr, clamp } from './rng';
import { dist } from './ideology';
import { THEME_BY_ID } from '../data/themes';
import { buildDebate, fitOf, medianVoter, BEATS, OPEN_BEATS, OPENINGS, DEBATE_TACTICS } from './media';
import C from '../data/json/debat-combat.json';

const D = C as any;
export const HP_MAX = 100;
/** La jauge de la phrase qui tue : deux manches gagnées. */
export const GAUGE_MAX = 2;

export interface RivalMove { rv: string; stance: string; tactic: string; tell: string; sure: boolean; line: string }
export interface CombatSetup { themes: string[]; rivals: string[]; moves: RivalMove[]; interrupts: number[]; rOpen: string; seed: string }
export interface CombatInput { picks: { stance: string; tactic: string }[]; perf?: number[]; punch?: number; interrupts?: string[]; opening?: string }
export interface Exchange { i: number; theme: string; rv: string; win: boolean | null; dmgMe: number; dmgRv: number; text: string; kind: 'contre' | 'contre_subi' | 'critique' | 'gagne' | 'perdu' | 'nul' | 'punch_ok' | 'punch_rate'; me: string; rival: string }
export interface InterruptEvent { k: number; text: string }
export interface InterruptResult { ok: boolean; dmgMe: number; dmgRv: number; text: string }
export interface CombatState { hpMe: number; hpRv: Record<string, number>; gauge: number; punchUsed: boolean; ko: 'moi' | 'rival' | null; log: Exchange[]; cuts: InterruptResult[] }

const tacticLabel = (id: string) => DEBATE_TACTICS.find((t) => t.id === id)?.label ?? id;
const fill = (t: string, o: Record<string, string>) => t.replace(/\{(\w+)\}/g, (_, k) => o[k] ?? '');
const last = (n: string) => n.split(' ').slice(-1)[0];

/** Le combat préparé : les coups de l'adversaire, ce que ton équipe en devine, les coupures de parole. */
export function combatSetup(s: GameState, pl: Player, rivals: string[], final = false, format?: string): CombatSetup {
  const me = s.pols[pl.polId];
  const plan = buildDebate(s, pl, rivals, final, format);
  const seed = `combat|${s.day}|${me.id}|${[...rivals].sort().join(',')}|${format ?? ''}|${final ? 1 : 0}`;
  const rng = new Rng(hashStr(seed));
  // lire l'adversaire : la compétence et la préparation aident
  const read = clamp(0.25 + me.stats.competence / 320 + Math.min(3, pl.flags.debatePrep ?? 0) * 0.12, 0.25, 0.8);
  const moves = plan.themes.map((tid, i) => {
    const th = THEME_BY_ID[tid];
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
    const tactic = rp.traits.includes('tribun') || rp.stats.imprevisibilite > 50 ? rng.pick(['attaque', 'emotion', 'attaque', 'chiffres']) : rp.traits.includes('techno') ? rng.pick(['chiffres', 'chiffres', 'projet']) : rng.pick(['attaque', 'chiffres', 'emotion', 'projet']);
    // toujours les mêmes tirages, quelle que soit ta préparation : la suite des coups ne change pas
    const sureRoll = rng.next();
    const guessRoll = rng.next();
    const wrong = rng.pick(['attaque', 'chiffres', 'emotion', 'projet'].filter((t) => t !== tactic));
    const sure = sureRoll < read;
    // sans certitude, l'équipe devine… et se trompe une fois sur deux
    const guess = sure || guessRoll < 0.5 ? tactic : wrong;
    const tell = fill(D.lectures[sure ? 'sure' : 'doute'], { nom: rp.name, tactique: tacticLabel(guess) });
    const line = `${rng.pick(D.attaques[tactic] as string[])} « ${rst.quote} »`;
    return { rv, stance: rst.id, tactic, tell, sure, line };
  });
  const interrupts: number[] = [];
  if (plan.themes.length >= 3) {
    interrupts.push(0);
    if (plan.themes.length >= 4 && rng.chance(0.7)) interrupts.push(2);
  }
  return { themes: plan.themes, rivals, moves, interrupts, rOpen: rng.pick(OPENINGS).id, seed };
}

export function newCombat(setup: CombatSetup): CombatState {
  return { hpMe: HP_MAX, hpRv: Object.fromEntries(setup.rivals.map((r) => [r, HP_MAX])), gauge: 0, punchUsed: false, ko: null, log: [], cuts: [] };
}

const base = (p: Politician) => p.stats.eloquence * 0.5 + p.stats.charisme * 0.3 + p.stats.competence * 0.2;

/** Une manche : ta position et ton coup contre ceux de l'adversaire. */
export function exchange(s: GameState, pl: Player, setup: CombatSetup, i: number, pick: { stance: string; tactic: string }, perf: number, punch: boolean, opening?: string): Exchange {
  const me = s.pols[pl.polId];
  const mv = setup.moves[i];
  const rp = s.pols[mv.rv];
  const th = THEME_BY_ID[setup.themes[i]];
  const st = th.stances.find((x) => x.id === pick.stance) ?? th.stances[0];
  const rst = th.stances.find((x) => x.id === mv.stance) ?? th.stances[0];
  const rng = new Rng(hashStr(setup.seed + '|' + i));
  const med = medianVoter();
  let a = base(me) + (1 - dist(med, st.ideo) * 2.5) * 14 + fitOf(me, st.ideo) * 8 + rng.normal(0, 8);
  // l'adversaire se bat : il connaît ses dossiers et ne lâche rien
  let b = base(rp) + (1 - dist(med, rst.ideo) * 2.5) * 14 + 10 + rng.normal(0, 8);
  a += Math.min(3, pl.flags.debatePrep ?? 0) * 4;
  if (pick.tactic === 'attaque' && pl.flags['atk_' + mv.rv]) a += 8 * pl.flags['atk_' + mv.rv];
  // bien placer son coup (le mini-jeu) compte beaucoup
  a += (clamp(perf, 0, 1) - 0.5) * 24;
  if (me.traits.includes('calme')) a += 4;
  if (i === 0 && opening) {
    if (OPEN_BEATS[opening] === setup.rOpen) a += 8;
    if (OPEN_BEATS[setup.rOpen] === opening) b += 8;
  }
  const contre = BEATS[pick.tactic] === mv.tactic;
  const subi = BEATS[mv.tactic] === pick.tactic;
  if (contre) a += 12;
  if (subi) b += 12;
  const diff = a - b;
  let win: boolean | null = Math.abs(diff) < 3 ? null : diff > 0;
  let dmg = Math.round(clamp(10 + Math.abs(diff) * 0.55, 8, 30));
  let kind: Exchange['kind'] = win === null ? 'nul' : win ? (contre ? 'contre' : perf >= 0.85 ? 'critique' : 'gagne') : subi ? 'contre_subi' : 'perdu';
  if (kind === 'critique') dmg = Math.round(dmg * 1.3);
  let dmgMe = win === false ? dmg : win === null ? 5 : 0;
  let dmgRv = win === true ? dmg : win === null ? 5 : 0;
  if (punch) {
    if (perf >= 0.6) {
      win = true;
      kind = 'punch_ok';
      dmgRv = Math.max(dmgRv, 20) * 2;
      dmgMe = 0;
    } else {
      kind = 'punch_rate';
      dmgMe += 14;
    }
  }
  return {
    i, theme: th.name, rv: mv.rv, win, dmgMe, dmgRv, kind,
    text: fill(D.coups[kind], { nom: last(rp.name) }),
    me: `${tacticLabel(pick.tactic)} · « ${st.quote} »`,
    rival: `${rp.name} : ${tacticLabel(mv.tactic)} · « ${rst.quote} »`,
  };
}

/** Une coupure de parole après la manche k. */
export function interruptOf(s: GameState, setup: CombatSetup, k: number): InterruptEvent {
  const rng = new Rng(hashStr(setup.seed + '|cut|' + k));
  const rv = setup.moves[Math.min(k, setup.moves.length - 1)].rv;
  return { k, text: fill(rng.pick(D.coupures as string[]), { nom: s.pols[rv].name }) };
}
export const REACTIONS = Object.entries(D.reactions as Record<string, { label: string; desc: string; ok: string; ko: string }>).map(([id, r]) => ({ id, ...r }));

/** Ta réaction à la coupure : selon ton sang-froid, ton charisme ou ton éloquence. */
export function interruptResult(s: GameState, pl: Player, setup: CombatSetup, k: number, choice: string): InterruptResult {
  const me = s.pols[pl.polId];
  const rv = setup.moves[Math.min(k, setup.moves.length - 1)].rv;
  const rng = new Rng(hashStr(setup.seed + '|react|' + k));
  const score = choice === 'calme' ? 45 - me.stats.imprevisibilite * 0.4 + me.stats.competence * 0.3 + (me.traits.includes('calme') ? 25 : 0)
    : choice === 'couper' ? me.stats.charisme * 0.8 - 5
    : me.stats.eloquence * 0.75 + (me.traits.includes('mediatique') ? 10 : 0);
  const ok = score + rng.normal(0, 12) >= 48;
  const r = (D.reactions as any)[choice] ?? (D.reactions as any).calme;
  const nom = last(s.pols[rv].name);
  if (choice === 'couper') return ok ? { ok, dmgMe: 0, dmgRv: 14, text: fill(r.ok, { nom }) } : { ok, dmgMe: 12, dmgRv: 6, text: fill(r.ko, { nom }) };
  if (choice === 'ironie') return ok ? { ok, dmgMe: 0, dmgRv: 12, text: fill(r.ok, { nom }) } : { ok, dmgMe: 8, dmgRv: 0, text: fill(r.ko, { nom }) };
  return ok ? { ok, dmgMe: 0, dmgRv: 8, text: fill(r.ok, { nom }) } : { ok, dmgMe: 9, dmgRv: 0, text: fill(r.ko, { nom }) };
}

export function applyExchange(st: CombatState, ex: Exchange): CombatState {
  const hpRv = { ...st.hpRv, [ex.rv]: Math.max(0, (st.hpRv[ex.rv] ?? HP_MAX) - ex.dmgRv) };
  const hpMe = Math.max(0, st.hpMe - ex.dmgMe);
  const punch = ex.kind === 'punch_ok' || ex.kind === 'punch_rate';
  const gauge = punch ? 0 : Math.min(GAUGE_MAX, st.gauge + (ex.win === true ? 1 : 0));
  const allDown = Object.values(hpRv).every((v) => v <= 0) || hpRv[ex.rv] <= 0 && Object.keys(hpRv).length === 1;
  const ko = hpMe <= 0 ? 'rival' : allDown ? 'moi' : null;
  return { ...st, hpMe, hpRv, gauge, punchUsed: st.punchUsed || punch, ko, log: [...st.log, ex] };
}
export function applyCut(st: CombatState, rv: string, r: InterruptResult): CombatState {
  const hpRv = { ...st.hpRv, [rv]: Math.max(0, (st.hpRv[rv] ?? HP_MAX) - r.dmgRv) };
  const hpMe = Math.max(0, st.hpMe - r.dmgMe);
  const ko = hpMe <= 0 ? 'rival' : Object.values(hpRv).every((v) => v <= 0) ? 'moi' : null;
  return { ...st, hpMe, hpRv, ko, cuts: [...st.cuts, r] };
}

/** Le combat complet, dans le même ordre que l'écran (le moteur s'en sert pour le résultat officiel). */
export function runCombat(s: GameState, pl: Player, setup: CombatSetup, input: CombatInput): CombatState {
  let st = newCombat(setup);
  let k = 0;
  for (let i = 0; i < setup.themes.length && !st.ko; i++) {
    const pick = input.picks[i] ?? { stance: THEME_BY_ID[setup.themes[i]].stances[0].id, tactic: 'projet' };
    const punch = input.punch === i && st.gauge >= GAUGE_MAX && !st.punchUsed;
    st = applyExchange(st, exchange(s, pl, setup, i, pick, input.perf?.[i] ?? 0.6, punch, input.opening));
    if (!st.ko && setup.interrupts.includes(i)) {
      const choice = input.interrupts?.[k] ?? 'calme';
      st = applyCut(st, setup.moves[i].rv, interruptResult(s, pl, setup, i, choice));
      k++;
    }
  }
  return st;
}

/** Le sondage flash, à partir des barres de vie. */
export function combatVerdict(st: CombatState, me: string): Record<string, number> {
  const rivals = Object.keys(st.hpRv);
  const avg = rivals.reduce((a, r) => a + st.hpRv[r], 0) / Math.max(1, rivals.length);
  let mine = st.ko === 'moi' ? 86 : st.ko === 'rival' ? 14 : 50 + (st.hpMe - avg) / 2;
  if (rivals.length > 1) mine = mine * (2 / (rivals.length + 1));
  mine = Math.round(clamp(mine, 8, 88));
  const out: Record<string, number> = { [me]: mine };
  const rest = 100 - mine;
  const tot = rivals.reduce((a, r) => a + st.hpRv[r] + 10, 0);
  for (const r of rivals) out[r] = Math.round((rest * (st.hpRv[r] + 10)) / tot);
  return out;
}
