// Effets du style vestimentaire et de l'apparence sur l'image du personnage.
import type { Avatar, Politician } from './types';
import { OUTFIT_BY_ID, GLASSES, PINS, WATCHES, HAIR_STYLES, SITUATIONS } from '../data/style';

const LEGACY_HAIR = ['court', 'raie', 'degrade', 'degarni', 'mi_long', 'carre', 'long'];

/** Complète un avatar ancien format (sauvegardes de la V1) avec les nouveaux champs. */
export function normAvatar(a: Avatar, gender: 'H' | 'F' = 'H'): Avatar {
  return {
    ...a,
    hairStyle: a.hairStyle ?? LEGACY_HAIR[Math.min(LEGACY_HAIR.length - 1, a.hair ?? 0)] ?? 'court',
    glassesStyle: a.glassesStyle ?? (a.glasses ? 'fines' : 'aucune'),
    beardStyle: a.beardStyle ?? (a.beard ? 'courte' : 'aucune'),
    outfit: a.outfit ?? (gender === 'F' && (a.suit ?? 0) % 2 ? 'tailleur' : 'costume'),
    tie: a.tie ?? (gender === 'F' ? -1 : (a.suit ?? 0) % 8),
    pin: a.pin ?? 'aucun',
    watch: a.watch ?? 'classique',
    age: a.age ?? 45,
    eyeColor: a.eyeColor ?? 1,
    brows: a.brows ?? 1,
    build: a.build ?? 1,
    nose: a.nose ?? 1,
    eyeSize: a.eyeSize ?? 1,
    lips: a.lips ?? 1,
    smile: a.smile ?? 0,
    cheeks: a.cheeks ?? 1,
    chin: a.chin ?? 1,
    ears: a.ears ?? 1,
    browArch: a.browArch ?? 0,
    temples: a.temples ?? 0,
    hairVolume: a.hairVolume ?? 1,
    shirt: a.shirt ?? 0,
    tiePattern: a.tiePattern ?? 'uni',
    pocket: a.pocket ?? false,
    bijou: a.bijou ?? 'aucun',
  };
}

export interface StyleFx {
  seg: Record<string, number>;
  cred: number;
  stature: number;
  words: string[];
}

export function styleFx(a0: Avatar): StyleFx {
  const a = normAvatar(a0);
  const o = OUTFIT_BY_ID[a.outfit!] ?? OUTFIT_BY_ID.costume;
  const seg: Record<string, number> = { ...o.seg };
  const words = [...o.words];
  let cred = o.cred;
  let stature = o.stature;
  if (o.tie && (a.tie ?? -1) >= 0) {
    stature += 1;
  } else if (o.tie) {
    // costume sans cravate choisi sur un costume classique
    stature -= 1;
  }
  const add = (s?: Record<string, number>) => {
    if (s) for (const k in s) seg[k] = (seg[k] ?? 0) + s[k];
  };
  const g = GLASSES.find((x) => x.id === a.glassesStyle);
  if (g?.cred) cred += g.cred;
  if (g?.words) words.push(...g.words);
  const p = PINS.find((x) => x.id === a.pin);
  add(p?.seg);
  if (p?.words) words.push(...p.words);
  const w = WATCHES.find((x) => x.id === a.watch);
  add(w?.seg);
  if (w?.words) words.push(...w.words);
  if (a.hairStyle === 'rase') words.push('austère');
  return { seg, cred, stature, words };
}

/** +1 si la tenue est un atout dans cette situation, -1 si c'est un handicap, 0 sinon. */
export function outfitFit(a: Avatar, situation: string): number {
  const o = OUTFIT_BY_ID[normAvatar(a).outfit!];
  if (!o) return 0;
  if (o.fits.includes(situation)) return 1;
  if (o.clash.includes(situation)) return -1;
  return 0;
}

export function fitText(a: Avatar, situation: string): string {
  const f = outfitFit(a, situation);
  const o = OUTFIT_BY_ID[normAvatar(a).outfit!];
  if (!o || f === 0) return '';
  return f > 0 ? ` Ta tenue (${o.name.toLowerCase()}) colle parfaitement au ${SITUATIONS[situation] ?? situation}.` : ` Ta tenue (${o.name.toLowerCase()}) détonne complètement : les photos font jaser.`;
}

/** Les 3 mots que les Français associent à toi (idée A-07). */
export function brandWords(p: Politician, extra: { clashes?: number; flipflops?: number; rejet?: number } = {}): string[] {
  const out: string[] = [];
  const push = (w: string) => {
    if (!out.includes(w)) out.push(w);
  };
  if ((extra.flipflops ?? 0) >= 3) push('flou');
  if ((extra.clashes ?? 0) >= 3) push('agressif');
  if (p.skeletons.some((k) => k.exposed && k.severity >= 3)) push('pas net');
  if (p.credibilite >= 68) push('compétent');
  if (p.sympathie >= 20) push('sympathique');
  if (p.sympathie <= -30) push('antipathique');
  if ((extra.rejet ?? 0) >= 55) push('clivant');
  if (p.traits.includes('tribun')) push('tribun');
  if (p.traits.includes('techno')) push('technocrate');
  if (p.traits.includes('populiste')) push('anti-système');
  for (const w of styleFx(p.avatar).words) push(w);
  if (p.notoriete < 25) push('inconnu');
  return out.slice(0, 3);
}

export const hairIsLong = (id?: string) => !!HAIR_STYLES.find((h) => h.id === id)?.long;
