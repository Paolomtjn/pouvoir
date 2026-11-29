// 2B-16 · Le métier d'avant devient jouable : un prologue d'un an (hiver 2025 → 29 novembre 2026),
// trois scènes propres à ton ancien métier puis deux scènes communes. Les effets s'appliquent à ton personnage
// avant que la partie commence ; le calendrier politique n'avance pas.
import type { GameState, Player } from './types';
import { ctxOf } from './events';
import { applyFx } from './dataev';
import { logPl } from './core';
import { unlock } from './vie';
import prologuesJson from '../data/json/prologues.json';

export interface PrologueScene { title: string; text: string; choices: { id: string; label: string; text: string; effects: Record<string, any> }[] }
const DATA = prologuesJson as unknown as { byBackground: Record<string, PrologueScene[]>; generic: PrologueScene[] };

export function prologueScenes(s: GameState, pl: Player): PrologueScene[] {
  const bg = s.pols[pl.polId]?.background ?? '';
  return [...(DATA.byBackground[bg] ?? DATA.byBackground.militant), ...DATA.generic];
}
/** Lance le prologue (à la création d'un personnage inventé). */
export function startPrologue(s: GameState, pl: Player) {
  if (s.pols[pl.polId]?.real) return;
  pl.prologue = { step: 0, log: [] };
}
export function prologueStep(s: GameState, pl: Player, choice: string): string {
  const pr = pl.prologue;
  if (!pr || pr.done) return '';
  if (choice === '_skip') {
    pr.done = true;
    return 'Prologue passé. La partie commence.';
  }
  const scenes = prologueScenes(s, pl);
  const sc = scenes[pr.step];
  const c = sc?.choices.find((x) => x.id === choice);
  if (!sc || !c) return '';
  applyFx(ctxOf(s, pl), c.effects);
  pr.log.push(`${sc.title} : ${c.label}`);
  pr.step++;
  if (pr.step >= scenes.length) {
    pr.done = true;
    unlock(s, pl, 'prologue');
    logPl(s, pl, `Une année avant la politique : ${pr.log.map((l) => l.split(' : ')[1]).join(', ').toLowerCase()}`);
  }
  return c.text;
}
