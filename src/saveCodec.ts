// 2R-09 · Des sauvegardes plus légères : compactage (engine/compact.ts) puis compression gzip avant d'écrire
// dans IndexedDB. Les anciennes sauvegardes (texte JSON brut) se lisent toujours.
// En multijoueur, l'hôte n'envoie que ce qui a changé depuis le dernier envoi (diffState / applyDelta).
import type { GameState } from './engine/types';

export type Packed = string | { z: 'gzip'; b: ArrayBuffer };

export async function packSave(json: string): Promise<Packed> {
  if (typeof CompressionStream === 'undefined') return json;
  try {
    const stream = new Blob([json]).stream().pipeThrough(new CompressionStream('gzip'));
    return { z: 'gzip', b: await new Response(stream).arrayBuffer() };
  } catch {
    return json;
  }
}
export async function unpackSave(raw: unknown): Promise<string | null> {
  if (raw == null) return null;
  if (typeof raw === 'string') return raw;
  const p = raw as { z?: string; b?: ArrayBuffer };
  if (p.z === 'gzip' && p.b && typeof DecompressionStream !== 'undefined') {
    const stream = new Blob([p.b]).stream().pipeThrough(new DecompressionStream('gzip'));
    return await new Response(stream).text();
  }
  return null;
}

// ---------- multijoueur : n'envoyer que ce qui a changé ----------
/** Les grandes tables (une entrée par personnalité, pays, parti…) sont comparées entrée par entrée. */
const MAPS = ['pols', 'countries', 'parties', 'govs', 'medias', 'circos'] as const;
export interface NetSnap { keys: Map<string, string>; maps: Record<string, Map<string, string>> }
export interface Delta { day: number; keys: Record<string, unknown>; maps: Record<string, Record<string, unknown>>; gone?: string[] }

const isMap = (k: string) => (MAPS as readonly string[]).includes(k);
/** Compare l'état à la photo du dernier envoi ; renvoie le delta et met la photo à jour. */
export function diffState(s: GameState, snap: NetSnap): Delta {
  const d: Delta = { day: s.day, keys: {}, maps: {} };
  const seen = new Set<string>();
  for (const [k, v] of Object.entries(s)) {
    seen.add(k);
    if (isMap(k) && v && typeof v === 'object' && !Array.isArray(v)) {
      const m = (snap.maps[k] ??= new Map());
      for (const [id, e] of Object.entries(v as Record<string, unknown>)) {
        const j = JSON.stringify(e);
        if (m.get(id) !== j) {
          (d.maps[k] ??= {})[id] = e;
          m.set(id, j);
        }
      }
      continue;
    }
    const j = JSON.stringify(v);
    if (snap.keys.get(k) !== j) {
      d.keys[k] = v;
      snap.keys.set(k, j);
    }
  }
  for (const k of [...snap.keys.keys()]) if (!seen.has(k)) { (d.gone ??= []).push(k); snap.keys.delete(k); }
  return d;
}
export function snapOf(s: GameState): NetSnap {
  const snap: NetSnap = { keys: new Map(), maps: {} };
  diffState(s, snap);
  return snap;
}
export const deltaEmpty = (d: Delta) => !Object.keys(d.keys).length && !Object.keys(d.maps).length && !d.gone;
/** Le client applique le delta reçu sur son état. */
export function applyDelta(s: GameState, d: Delta): GameState {
  const out = { ...s, ...(d.keys as Partial<GameState>) } as any;
  for (const k of d.gone ?? []) delete out[k];
  for (const [k, entries] of Object.entries(d.maps)) out[k] = { ...(out[k] ?? {}), ...entries };
  return out as GameState;
}
