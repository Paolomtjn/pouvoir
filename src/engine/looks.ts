// L'apparence des personnalités réelles (src/data/json/looks.json) : des portraits stylisés qui leur ressemblent.
import type { Avatar, GameState, Politician } from './types';
import looksJson from '../data/json/looks.json';

const D = looksJson as unknown as { byId: Record<string, Partial<Avatar>>; byName: Record<string, Partial<Avatar>> };
export const LOOK_VERSION = 4;
const PHYSICAL = ['skin', 'hairColor', 'hairStyle', 'eyeColor', 'brows', 'face', 'build', 'glassesStyle', 'beardStyle', 'nose', 'eyeSize', 'lips', 'smile', 'cheeks', 'chin', 'ears', 'browArch', 'temples', 'hairVolume'] as const;
const CLOTHES = ['outfit', 'suit', 'tie', 'shirt', 'tiePattern', 'pocket', 'bijou', 'headwear'] as const;

export function lookOf(id: string, name?: string): Partial<Avatar> | undefined {
  return D.byId[id] ?? (name ? D.byName[name] : undefined);
}
/** Applique l'apparence réelle à un avatar. Les vêtements ne changent pas si le joueur les a déjà choisis lui-même. */
export function withLook(a: Avatar, look: Partial<Avatar>, age?: number, keepClothes = false): Avatar {
  const out: Avatar = { ...a, look: LOOK_VERSION };
  for (const k of PHYSICAL) if (look[k] !== undefined) (out as any)[k] = look[k];
  if (!keepClothes) for (const k of CLOTHES) if (look[k] !== undefined) (out as any)[k] = look[k];
  out.glasses = (out.glassesStyle ?? 'aucune') !== 'aucune';
  out.beard = (out.beardStyle ?? 'aucune') !== 'aucune';
  if (age) out.age = age;
  return out;
}
/** Pour les parties déjà commencées : met à jour les visages des personnalités réelles et l'âge de tout le monde. */
export function applyLooks(s: GameState) {
  for (const p of Object.values(s.pols) as Politician[]) {
    if (!p.avatar) continue;
    const look = p.real ? lookOf(p.id, p.name) : undefined;
    if (look && (p.avatar.look ?? 0) < LOOK_VERSION) {
      // le vrai sexe et le vrai âge (les dirigeants étrangers étaient tous créés « homme, 60 ans »)
      const meta = look as Partial<Avatar> & { gender?: 'H' | 'F'; age?: number };
      if (meta.gender && !p.playerId) p.gender = meta.gender;
      if (meta.age && !p.playerId) p.age = meta.age;
      p.avatar = withLook(p.avatar, look, p.age, p.avatar.outfitSince !== undefined);
    }
    p.avatar.age = p.age;
  }
}
