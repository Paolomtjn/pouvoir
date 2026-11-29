import type { AxisKey, Ideo } from './types';
import { clamp } from './rng';

export const AXES: { key: AxisKey; name: string; neg: string; pos: string }[] = [
  { key: 'eco', name: 'Économie', neg: 'Étatisme / redistribution', pos: 'Libéralisme' },
  { key: 'auth', name: 'Autorité', neg: 'Libertaire', pos: 'Ordre / autorité' },
  { key: 'souv', name: 'Souveraineté', neg: 'Européiste / mondialiste', pos: 'Souverainiste / nationaliste' },
  { key: 'soc', name: 'Société', neg: 'Progressiste', pos: 'Conservateur' },
  { key: 'env', name: 'Écologie', neg: 'Productiviste', pos: 'Écologiste' },
];

export const I = (eco: number, auth: number, souv: number, soc: number, env: number): Ideo => ({ eco, auth, souv, soc, env });
export const ZERO: Ideo = I(0, 0, 0, 0, 0);

/** Distance pondérée entre deux positions (0 = identiques, ~1 = opposées). */
export function dist(a: Ideo, b: Partial<Ideo>, w?: Partial<Record<AxisKey, number>>): number {
  let s = 0;
  let tw = 0;
  for (const ax of AXES) {
    const bv = b[ax.key];
    if (bv === undefined) continue;
    const ww = w?.[ax.key] ?? 1;
    s += ww * Math.abs(a[ax.key] - bv);
    tw += ww;
  }
  return tw ? s / tw / 200 : 0;
}

export function mix(a: Ideo, b: Partial<Ideo>, t: number): Ideo {
  const r = { ...a };
  for (const ax of AXES) {
    const bv = b[ax.key];
    if (bv !== undefined) r[ax.key] = clamp(a[ax.key] + (bv - a[ax.key]) * t, -100, 100);
  }
  return r;
}

/** Étiquette lisible d'une position politique. */
export function ideoLabel(i: Ideo): string {
  const left = -i.eco * 0.6 - i.soc * 0.25 + i.env * 0.15;
  const nat = i.souv * 0.5 + i.auth * 0.3 + i.soc * 0.2;
  if (nat > 60 && left < 10) return 'Extrême droite';
  if (left > 65) return 'Gauche radicale';
  if (left > 40) return i.env > 60 ? 'Gauche écologiste' : 'Gauche';
  if (left > 18) return i.env > 60 ? 'Écologie' : 'Centre gauche';
  if (nat > 45) return 'Droite nationale';
  if (left < -35 && i.auth > 35) return 'Droite';
  if (left < -18) return 'Centre droit';
  if (i.souv > 55) return 'Souverainisme';
  return 'Centre';
}

export function axisWord(ax: AxisKey, v: number): string {
  const a = AXES.find((x) => x.key === ax)!;
  if (Math.abs(v) < 15) return 'modéré';
  return v < 0 ? a.neg : a.pos;
}
