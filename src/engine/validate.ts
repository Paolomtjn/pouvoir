// 2R-10 · Le validateur de contenu : vérifie les fichiers de données et les packs avant de jouer.
// Utilisé par « npm run check:data » et à l'import d'un pack d'actualité (2A-50).
const FX_KEYS = new Set(['symp', 'cred', 'noto', 'seg', 'money', 'approval', 'democracy', 'stability', 'momentum', 'enthusiasm', 'tension', 'growth', 'deficit', 'unemployment', 'cohesion', 'members', 'elus', 'confidence', 'fatigue', 'promise', 'stats', 'topic', 'rival', 'rel', 'grudge', 'news', 'newsCat', 'newsTone', 'flag', 'kpi']);
const COND_KEYS = new Set(['country', 'dateFrom', 'dateTo', 'minYear', 'maxYear', 'minNoto', 'maxNoto', 'hasParty', 'candidate', 'campaign', 'minTension', 'minApproval', 'maxApproval', 'minDemocracy', 'maxDemocracy', 'flag', 'notFlag', 'mandate', 'minDebt', 'minOil', 'role', 'minKpi', 'maxKpi']);
const WHO = new Set(['any', 'candidat', 'chef', 'maire', 'depute', 'opposant']);
const SEGS = new Set(['ouvriers', 'employes', 'intermediaires', 'cadres', 'artisans', 'agriculteurs', 'retraites', 'jeunes', 'precaires']);

export function validateEvents(list: any[], knownIds: Set<string>, where = ''): string[] {
  const errs: string[] = [];
  const ids = new Set<string>();
  const all = new Set([...knownIds, ...list.map((e) => e?.id)]);
  for (const e of list) {
    const at = `${where}${e?.id ?? '(sans id)'}`;
    if (!e?.id || typeof e.id !== 'string') { errs.push(`${at} : il manque un id`); continue; }
    if (ids.has(e.id)) errs.push(`${at} : id en double`);
    ids.add(e.id);
    if (!WHO.has(e.who)) errs.push(`${at} : « who » inconnu (${e.who})`);
    if (typeof e.weight !== 'number' || e.weight < 0) errs.push(`${at} : « weight » doit être un nombre positif`);
    if (typeof e.cooldown !== 'number') errs.push(`${at} : « cooldown » manquant`);
    if (!e.subject) errs.push(`${at} : pas de titre (« subject »)`);
    if (!e.body || (Array.isArray(e.body) && !e.body.length)) errs.push(`${at} : pas de texte (« body »)`);
    for (const k of Object.keys(e.conditions ?? {})) if (!COND_KEYS.has(k)) errs.push(`${at} : condition inconnue « ${k} »`);
    for (const k of ['dateFrom', 'dateTo']) if (e.conditions?.[k] && !/^\d\d-\d\d$/.test(e.conditions[k])) errs.push(`${at} : ${k} doit être au format MM-JJ`);
    const checkFx = (fx: any, w: string) => {
      for (const k of Object.keys(fx ?? {})) if (!FX_KEYS.has(k)) errs.push(`${at} ${w} : effet inconnu « ${k} »`);
      for (const k of Object.keys(fx?.seg ?? {})) if (!SEGS.has(k)) errs.push(`${at} ${w} : catégorie inconnue « ${k} »`);
    };
    if (e.offer) {
      if (!e.offer.label || !e.offer.text || typeof e.offer.level !== 'number') errs.push(`${at} : offre incomplète (label, text, level)`);
      checkFx(e.offer.effects, 'offre');
    } else {
      if (!Array.isArray(e.choices)) { if (!e.followup) errs.push(`${at} : ni choix ni offre`); continue; }
      const cids = new Set<string>();
      for (const c of e.choices) {
        if (!c.id || !c.label) errs.push(`${at} : un choix sans id ou sans libellé`);
        if (cids.has(c.id)) errs.push(`${at} : choix « ${c.id} » en double`);
        cids.add(c.id);
        if (!c.text) errs.push(`${at} choix ${c.id} : pas de texte de résultat`);
        checkFx(c.effects, `choix ${c.id}`);
        if (c.risk) { checkFx(c.risk.effects, `risque ${c.id}`); if (typeof c.risk.chance !== 'number' || c.risk.chance < 0 || c.risk.chance > 1) errs.push(`${at} choix ${c.id} : la chance du risque doit être entre 0 et 1`); }
        for (const n of c.next ? (Array.isArray(c.next) ? c.next : [c.next]) : []) if (!all.has(n.event)) errs.push(`${at} choix ${c.id} : la suite « ${n.event} » n'existe pas`);
        if (c.secret && (typeof c.secret.level !== 'number' || !c.secret.label)) errs.push(`${at} choix ${c.id} : secret incomplet`);
      }
    }
  }
  return errs;
}

export function validateLaws(laws: any[]): string[] {
  const errs: string[] = [];
  const ids = new Set<string>();
  for (const l of laws) {
    if (ids.has(l.id)) errs.push(`loi ${l.id} : id en double`);
    ids.add(l.id);
    if (!l.name || !l.portfolio || !l.fx) errs.push(`loi ${l.id} : nom, ministère ou effets manquants`);
    for (const k of Object.keys(l.fx?.seg ?? {})) if (!SEGS.has(k)) errs.push(`loi ${l.id} : catégorie inconnue « ${k} »`);
    if (l.param) {
      const p = l.param;
      if (!(p.min <= p.def && p.def <= p.max)) errs.push(`loi ${l.id} : le réglage par défaut doit être entre min et max`);
      if (p.def === p.neutral) errs.push(`loi ${l.id} : « def » et « neutral » ne peuvent pas être égaux`);
      if (!String(p.nameT).includes('{v}')) errs.push(`loi ${l.id} : nameT doit contenir {v}`);
    }
  }
  return errs;
}

/** 2A-50 : le vérificateur de packs d'actualité. */
export function validatePack(pack: any, knownIds: Set<string>): string[] {
  const errs: string[] = [];
  if (!pack || pack.pouvoirPack !== 1) return ['Ce fichier n\'est pas un pack Pouvoir (il manque « pouvoirPack »: 1).'];
  if (pack.events && !Array.isArray(pack.events)) errs.push('« events » doit être une liste.');
  if (Array.isArray(pack.events)) errs.push(...validateEvents(pack.events, knownIds, 'pack › '));
  for (const p of pack.politicians ?? []) if (!p.id) errs.push('Une personnalité du pack n\'a pas d\'id.');
  return errs;
}
