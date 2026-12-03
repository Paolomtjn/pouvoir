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
import refs from '../src/data/json/elysee-reformes.json';
import cal from '../src/data/json/elysee-calendrier.json';
import crises from '../src/data/json/elysee-crises.json';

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
// le mode Élysée : réformes, calendrier, crises
for (const r of (refs as any).reformes) {
  if (!lawIds.has(r.loi)) errs.push(`elysee-reformes.json › ${r.id} : la loi « ${r.loi} » n'existe pas`);
  if (!(r.delai?.[0] <= r.delai?.[1])) errs.push(`elysee-reformes.json › ${r.id} : délai invalide`);
}
if ((refs as any).etapes.length !== 9) errs.push('elysee-reformes.json : il faut 9 étapes');
const rdvs = [...(cal as any).rendezvous, (cal as any).anniversaire, (cal as any).mi_mandat, (cal as any).hommage];
for (const r of rdvs) {
  if (r.date && !(r.date[0] >= 1 && r.date[0] <= 12 && r.date[1] >= 1 && r.date[1] <= 31)) errs.push(`elysee-calendrier.json › ${r.id} : date invalide`);
  for (const st of r.etapes ?? []) {
    if (!['choix', 'blocs', 'nego'].includes(st.type)) errs.push(`elysee-calendrier.json › ${r.id} : type d'étape inconnu (${st.type})`);
    if (st.type !== 'nego' && !(st.choix?.length >= 2)) errs.push(`elysee-calendrier.json › ${r.id} › ${st.titre} : il faut au moins deux choix`);
    if (st.type === 'blocs' && !(st.n >= 1 && st.n <= st.choix.length)) errs.push(`elysee-calendrier.json › ${r.id} › ${st.titre} : n invalide`);
    if (st.type === 'nego') for (const ma of st.manches ?? []) for (const c of ma.choix) if (!(c.obj >= 0 && c.obj < st.objectifs.length)) errs.push(`elysee-calendrier.json › ${r.id} › ${c.id} : objectif inconnu`);
  }
}
for (const c of (crises as any).crises) {
  if (!(c.niveau >= 1 && c.niveau <= 4) || !c.phases?.length) errs.push(`elysee-crises.json › ${c.id} : niveau ou phases invalides`);
  let last = -1;
  for (const ph of c.phases ?? []) {
    if (ph.jour < last) errs.push(`elysee-crises.json › ${c.id} : les phases doivent être dans l'ordre des jours`);
    last = ph.jour;
    if (!(ph.choix?.length >= 2)) errs.push(`elysee-crises.json › ${c.id} › ${ph.quand} : il faut au moins deux choix`);
    for (const ch of ph.choix ?? []) for (const k of Object.keys({ ...ch.note, ...ch.risque?.note })) if (!'rpjs'.includes(k)) errs.push(`elysee-crises.json › ${c.id} › ${ch.id} : critère inconnu (${k})`);
  }
}
const nEv = (ev1 as any).events.length + (ev2 as any).events.length + (ev3 as any).events.length;
console.log(`${nEv} événements en données, ${known.size} modèles d'événements au total, ${(laws as any).laws.length} lois, ${(lobbies as any).lobbies.length} groupes d'intérêt, ${(roles as any).roles.length} nouveaux métiers.`);
console.log(`Mode Élysée : ${(refs as any).reformes.length} grandes réformes, ${rdvs.length} rendez-vous du calendrier, ${(crises as any).crises.length} crises.`);
if (errs.length) {
  console.log(`\n❌ ${errs.length} erreur(s) :\n- ` + errs.join('\n- '));
  process.exit(1);
}
console.log('✅ Données valides.');
