// npm run check:data : vérifie tous les fichiers de données du jeu (idée 2R-10).
import { TPL_BY_ID } from '../src/engine/events';
import '../src/engine/sim';
import { validateEvents, validateLaws, validatePack } from '../src/engine/validate';
import ev1 from '../src/data/json/events.json';
import ev2 from '../src/data/json/events-tome2.json';
import ev3 from '../src/data/json/events-roles.json';
import roles from '../src/data/json/roles.json';
import laws from '../src/data/json/laws.json';
import lobbies from '../src/data/json/lobbies.json';
import pack from '../docs/pack-exemple.json';

const known = new Set(Object.keys(TPL_BY_ID));
const errs: string[] = [];
const dataIds = new Set([...(ev1 as any).events, ...(ev2 as any).events, ...(ev3 as any).events].map((e: any) => e.id));
const tsOnly = new Set([...known].filter((k) => !dataIds.has(k)));
errs.push(...validateEvents((ev1 as any).events, tsOnly, 'events.json › '));
errs.push(...validateEvents((ev2 as any).events, new Set([...tsOnly, ...(ev1 as any).events.map((e: any) => e.id)]), 'events-tome2.json › '));
errs.push(...validateEvents((ev3 as any).events, new Set([...tsOnly, ...(ev1 as any).events.map((e: any) => e.id), ...(ev2 as any).events.map((e: any) => e.id)]), 'events-roles.json › '));
for (const e of (ev3 as any).events) if (!e.conditions?.role || !(roles as any).roles.some((r: any) => r.id === e.conditions.role)) errs.push(`events-roles.json › ${e.id} : métier inconnu`);
for (const r of (roles as any).roles) if (!r.acts?.length || !r.kpis?.length) errs.push(`roles.json › ${r.id} : il manque des actions ou des jauges`);
errs.push(...validateLaws((laws as any).laws));
const lawIds = new Set((laws as any).laws.map((l: any) => l.id));
for (const l of (lobbies as any).lobbies) for (const d of l.demands) if (d.type !== 'tax' && !lawIds.has(d.ref)) errs.push(`lobbies.json › ${l.id} : la loi « ${d.ref} » n'existe pas`);
errs.push(...validatePack(pack, known));
const nEv = (ev1 as any).events.length + (ev2 as any).events.length + (ev3 as any).events.length;
console.log(`${nEv} événements en données, ${known.size} modèles d'événements au total, ${(laws as any).laws.length} lois, ${(lobbies as any).lobbies.length} groupes d'intérêt, ${(roles as any).roles.length} nouveaux métiers.`);
if (errs.length) {
  console.log(`\n❌ ${errs.length} erreur(s) :\n- ` + errs.join('\n- '));
  process.exit(1);
}
console.log('✅ Données valides.');
