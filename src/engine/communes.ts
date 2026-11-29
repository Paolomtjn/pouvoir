// 2R-06 · La liste réelle des communes : les 5 564 communes de plus de 2 000 habitants (INSEE, via geo.api.gouv.fr).
// Elle sert aux faits divers, aux élections partielles, aux déplacements et aux meetings dans de vrais lieux.
import type { Rng } from './rng';
import communesJson from '../data/json/communes.json';

export interface Commune { nom: string; dept: string; pop: number; lat: number; lon: number; insee: string }
export const COMMUNES: Commune[] = ((communesJson as any).communes as [string, string, number, number, number, string][]).map(([nom, dept, pop, lat, lon, insee]) => ({ nom, dept, pop, lat, lon, insee }));
const BY_NAME = new Map<string, Commune>();
for (const c of COMMUNES) if (!BY_NAME.has(c.nom)) BY_NAME.set(c.nom, c);
const BY_DEPT = new Map<string, Commune[]>();
for (const c of COMMUNES) (BY_DEPT.get(c.dept) ?? BY_DEPT.set(c.dept, []).get(c.dept)!).push(c);

export const communeByName = (nom: string) => BY_NAME.get(nom);
export const communesOf = (dept: string) => BY_DEPT.get(dept) ?? [];

/** Tire une commune au hasard, plus souvent les grandes (poids = racine de la population). */
export function pickCommune(R: Rng, o: { dept?: string; minPop?: number; maxPop?: number } = {}): Commune {
  let pool = o.dept ? communesOf(o.dept) : COMMUNES;
  if (o.minPop || o.maxPop) {
    const f = pool.filter((c) => c.pop >= (o.minPop ?? 0) && c.pop <= (o.maxPop ?? Infinity));
    if (f.length) pool = f;
  }
  if (!pool.length) pool = COMMUNES;
  return R.pickW(pool, (c) => Math.sqrt(c.pop));
}
export const habitants = (n: number) => `${n.toLocaleString('fr-FR')} habitants`;
/** Cherche des communes par leur nom (accents et majuscules ignorés), pour les déplacements et les meetings. */
export function searchCommunes(q: string, max = 30): Commune[] {
  const norm = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const n = norm(q.trim());
  if (n.length < 2) return [];
  const starts: Commune[] = [];
  const inside: Commune[] = [];
  for (const c of COMMUNES) {
    const k = norm(c.nom);
    if (k.startsWith(n)) starts.push(c);
    else if (k.includes(n)) inside.push(c);
    if (starts.length >= max) break;
  }
  return [...starts, ...inside].slice(0, max);
}
