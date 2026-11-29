// Le format d'événement unique (X-02), version étendue (tome 2) : conditions, offres, zone grise, suites, rancunes.
// Tout le contenu est dans src/data/json/*.json ; ce fichier ne fait que l'interpréter.
import type { Choice, Secret } from './types';
import type { Ctx, Tpl } from './events';
import { registerTemplates, schedule } from './events';
import { clamp } from './rng';
import { R, addNews, candidacyOf, dateOf, nudge, uid, logPl, pollOf } from './core';
import { genName } from './names';
import { BALANCE } from '../data/balance';
import { pickCommune, habitants } from './communes';
import { DEPTS } from '../data/departements';

export interface DataChoice {
  id: string;
  label: string;
  tag?: string;
  cost?: number;
  money?: number;
  desc?: string;
  effects?: Record<string, any>;
  text: string;
  /** autre issue possible : avec cette probabilité, ce sont ces effets et ce texte qui s'appliquent */
  risk?: { chance: number; effects?: Record<string, any>; text: string };
  next?: { event: string; days: number; chance?: number } | { event: string; days: number; chance?: number }[];
  secret?: { label: string; level: number; gris?: boolean; accomplices?: number };
  flag?: Record<string, number>;
}
export interface DataEvent {
  id: string;
  who: 'any' | 'candidat' | 'chef' | 'maire' | 'depute' | 'opposant';
  weight: number;
  cooldown: number;
  once?: boolean;
  followup?: boolean;
  tags?: string[];
  conditions?: {
    country?: string; dateFrom?: string; dateTo?: string; minYear?: number; maxYear?: number;
    minNoto?: number; maxNoto?: number; hasParty?: boolean; candidate?: boolean; campaign?: boolean;
    minTension?: number; minApproval?: number; maxApproval?: number; minDemocracy?: number; maxDemocracy?: number;
    flag?: string; notFlag?: string; mandate?: 'maire' | 'local' | 'depute'; minDebt?: number; minOil?: number;
    /** réservé à un métier (2B) */ role?: string; minKpi?: Record<string, number>; maxKpi?: Record<string, number>;
  };
  from: string;
  role?: string;
  subject: string;
  body: string | string[];
  choices?: DataChoice[];
  /** une offre illégale ou douteuse : accepter / refuser / piéger, avec 18 % de pièges (Y-09) */
  offer?: { gain: string; level: number; gris?: boolean; label: string; effects: Record<string, any>; text: string; accomplices?: number; returns?: boolean };
}

const LEVEL_TXT = ['', 'simple polémique', 'polémique sérieuse', 'mise en examen possible', 'inéligibilité possible', 'prison possible'];
const ch = (c: DataChoice): Choice => ({ id: c.id, label: c.label, tag: c.tag, cost: c.cost, desc: c.desc, money: c.money });

/** Remplace {nom}, {rival}, {ville}, {media}, {pays}, {parti}, {montant}… par des valeurs tirées au hasard (fixées pour tout l'événement). */
function fill(t: string, p: Record<string, any>) {
  return t.replace(/\{(\w+)\}/g, (m, k) => (p[k] !== undefined ? String(p[k]) : m));
}
function placeholders(x: Ctx): Record<string, any> {
  const fr = x.c.id === '250';
  const rivals = fr ? x.s.fr.pres.candidates.filter((c) => c.status !== 'retire' && c.polId !== x.me.id).sort((a, b) => pollOf(x.s, b.polId) - pollOf(x.s, a.polId)).slice(0, 5) : [];
  const rivalId = rivals.length ? R.pick(rivals).polId : Object.values(x.s.pols).find((p) => p.countryId === x.c.id && p.id !== x.me.id && p.notoriete > 50)?.id;
  const home = DEPTS.find((d) => d.code === x.pl.home);
  const others = Object.values(x.s.countries).filter((c) => c.id !== x.c.id && c.pop > 5);
  // 2R-06 : de vraies communes, souvent près de chez toi
  const commune = fr ? pickCommune(R, home && R.chance(0.4) ? { dept: home.code } : {}) : null;
  return {
    nom: genName(R, R.chance(0.5) ? 'H' : 'F', fr ? 'France' : x.c.region),
    nom2: genName(R, R.chance(0.5) ? 'H' : 'F', fr ? 'France' : x.c.region),
    rival: rivalId ? x.s.pols[rivalId].name : 'un adversaire',
    rivalId: rivalId ?? '',
    ville: commune ? commune.nom : 'la capitale',
    commune: commune ? `${commune.nom} (${commune.dept})` : 'la capitale',
    habitants: commune ? habitants(commune.pop) : '',
    dept: home ? home.name : fr ? R.pick(DEPTS).name : 'une province',
    media: R.pick(fr ? ['Le Monde', 'Le Figaro', 'BFMTV', 'France 2', 'Le Parisien', 'Mediapart', 'Libération', 'TF1', 'CNews', 'franceinfo'] : ['la télévision nationale', 'la presse']),
    pays: R.pick(others)?.name ?? 'un pays voisin',
    parti: x.party?.name ?? 'ton camp',
    montant: R.pick([0.3, 0.5, 0.8, 1.2]),
    moi: x.me.name,
    cible: x.pl.roleState?.label ?? '',
    client: x.pl.roleState?.clients?.length ? x.s.pols[R.pick(x.pl.roleState.clients)]?.name ?? 'ton client' : 'ton client',
    rang: R.pick(['dans le top 5 des mieux habillés', 'parmi les « fautes de goût » de l\'année', 'cité·e pour ton élégance', 'moqué·e pour ta cravate']),
    profession: R.pick(['taxis', 'routiers', 'pharmaciens', 'notaires', 'médecins', 'contrôleurs aériens']),
    bord: R.pick(['de gauche', 'libéral', 'de droite', 'écologiste', 'social-démocrate']),
    signataires: R.pick(['économistes', 'médecins', 'enseignants', 'chefs d\'entreprise', 'artistes', 'élus locaux']),
    sujet_ue: R.pick(['les normes agricoles', 'l\'intelligence artificielle', 'la protection des données', 'le pacte migratoire', 'les émissions des voitures']),
    crise_ia: R.pick(['une grève qui s\'éternise', 'une affaire au gouvernement', 'une motion de censure manquée de peu', 'des chiffres du chômage en hausse']),
    action_opp: R.pick(['dépose une motion de censure', 'saisit le Conseil constitutionnel sur ta dernière loi', 'lance une commission d\'enquête sur ton gouvernement', 'multiplie les questions écrites sur tes dépenses']),
    tendance: R.pick(['l\'essor du télétravail', 'la baisse de la natalité', 'le vieillissement de la population', 'la passion pour le vélo en ville', 'la défiance envers les institutions']),
    entreprise: R.pick(['EDF', 'la SNCF', 'La Poste', 'la RATP', 'France Télévisions']),
  };
}

/** Applique un bloc d'effets (même vocabulaire partout : événements, packs, crises). */
export function applyFx(x: Ctx, e: Record<string, any> | undefined, p: Record<string, any> = {}) {
  if (!e) return;
  nudge(x.me, { symp: e.symp, cred: e.cred, noto: e.noto, seg: e.seg });
  if (e.money && x.party) x.party.treasury = Math.max(0, Math.round((x.party.treasury + e.money) * 1000) / 1000);
  if (e.approval) {
    if (x.chef) x.c.approval = clamp(x.c.approval + e.approval, 1, 97);
    else nudge(x.me, { symp: e.approval * 0.8 });
  }
  if (e.democracy) x.c.democracy = clamp(x.c.democracy + e.democracy, 0, 100);
  if (e.stability) x.c.stability = clamp(x.c.stability + e.stability, 0, 100);
  const cand = candidacyOf(x.s, x.me.id);
  if (e.momentum && cand) cand.momentum += e.momentum;
  if (e.enthusiasm && cand) cand.enthusiasm = clamp((cand.enthusiasm ?? 50) + e.enthusiasm, 0, 100);
  if (x.gov && (e.tension || e.growth || e.deficit || e.unemployment)) {
    x.gov.mods ??= { growth: 0, unemployment: 0, deficit: 0, tension: 30 };
    x.gov.mods.tension = clamp(x.gov.mods.tension + (e.tension ?? 0), 0, 100);
    x.gov.mods.growth += e.growth ?? 0;
    x.gov.mods.deficit += e.deficit ?? 0;
    x.gov.mods.unemployment += e.unemployment ?? 0;
  }
  if (e.cohesion && x.party) x.party.cohesion = clamp(x.party.cohesion + e.cohesion, 0, 100);
  if (e.members && x.party) x.party.members = Math.max(0, Math.round(x.party.members * (1 + e.members / 100)));
  if (e.elus && x.party) x.party.elus = Math.max(0, x.party.elus + e.elus);
  if (e.confidence) x.pl.partyConfidence = clamp((x.pl.partyConfidence ?? 60) + e.confidence, 0, 100);
  if (e.fatigue) x.me.fatigue = clamp(x.me.fatigue + e.fatigue, 0, 100);
  if (e.promise) x.pl.flags.promessesIntenables = (x.pl.flags.promessesIntenables ?? 0) + e.promise;
  if (e.stats) for (const k in e.stats) (x.me.stats as any)[k] = clamp(((x.me.stats as any)[k] ?? 50) + e.stats[k], 0, 99);
  if (e.topic) for (const k in e.topic) {
    const t = (x.s.fr.topics ??= {});
    t[k] = clamp((t[k] ?? 20) + e.topic[k], 0, 100);
  }
  if (e.rival && p.rivalId) {
    const rp = x.s.pols[p.rivalId];
    if (rp) {
      nudge(rp, { symp: e.rival.symp, cred: e.rival.cred, noto: e.rival.noto });
      const rc = candidacyOf(x.s, rp.id);
      if (rc && e.rival.momentum) rc.momentum += e.rival.momentum;
    }
  }
  if (e.rel && p.rivalId) relHook(x, p.rivalId, e.rel, 'événement');
  if (e.grudge && p.rivalId) grudgeHook(x, p.rivalId, e.grudge, p.why ?? 'un affront');
  if (e.news) addNews(x.s, x.c.id, fill(e.news, p), e.newsCat ?? 'politique', p.media, e.newsTone);
  if (e.kpi) kpiHook(x, e.kpi);
}
/** Crochets branchés par le module des relations (V4) pour éviter les dépendances circulaires. */
export let relHook: (x: Ctx, polId: string, d: number, why: string) => void = () => {};
export let grudgeHook: (x: Ctx, polId: string, d: number, why: string) => void = () => {};
/** Les jauges des métiers (2B), branchées par roles2.ts. */
export let kpiHook: (x: Ctx, fx: Record<string, number>) => void = () => {};
export function setKpiHook(h: typeof kpiHook) {
  kpiHook = h;
}
export function setRelHooks(rel: typeof relHook, grudge: typeof grudgeHook) {
  relHook = rel;
  grudgeHook = grudge;
}

function addSecretX(x: Ctx, kind: string, label: string, level: number, gris: boolean, n: number) {
  const acc = Array.from({ length: n }, () => ({ name: genName(R, R.chance(0.5) ? 'H' : 'F', 'France'), role: R.pick(['intermédiaire', 'collaborateur', 'chef d\'entreprise', 'ami']), loyalty: R.int(35, 80) }));
  const sec: Secret = { id: uid(x.s, 'sec'), kind, label, level, day: x.s.day, accomplices: acc, stage: 'cache', gris };
  (x.pl.secrets ??= []).push(sec);
  logPl(x.s, x.pl, `${gris ? 'Zone grise' : 'Secret'} : ${label}`);
  return sec;
}

function condOk(d: DataEvent, x: Ctx): boolean {
  if (d.who === 'maire' && !x.me.mandates.some((m) => m.startsWith('maire:'))) return false;
  if (d.who === 'depute' && !x.me.mandates.includes('depute')) return false;
  if (d.who === 'opposant' && x.chef) return false;
  if (d.once && x.pl.flags['once_' + d.id]) return false;
  const c = d.conditions;
  if (!c) return true;
  const s = x.s;
  if (c.country && x.c.id !== c.country) return false;
  const dt = dateOf(s, s.day);
  const y = dt.getUTCFullYear();
  if (c.minYear && y < c.minYear) return false;
  if (c.maxYear && y > c.maxYear) return false;
  if (c.dateFrom && c.dateTo) {
    const md = `${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
    if (c.dateFrom <= c.dateTo ? md < c.dateFrom || md > c.dateTo : md < c.dateFrom && md > c.dateTo) return false;
  }
  if (c.minNoto !== undefined && x.me.notoriete < c.minNoto) return false;
  if (c.maxNoto !== undefined && x.me.notoriete > c.maxNoto) return false;
  if (c.hasParty && !x.party) return false;
  const cand = candidacyOf(s, x.me.id);
  if (c.candidate !== undefined && !!cand !== c.candidate) return false;
  if (c.campaign && !(x.c.id === '250' && s.day < s.fr.pres.round1 && s.day > s.fr.pres.round1 - 200)) return false;
  if (c.minTension !== undefined && (x.gov?.mods?.tension ?? 30) < c.minTension) return false;
  if (c.minApproval !== undefined && x.c.approval < c.minApproval) return false;
  if (c.maxApproval !== undefined && x.c.approval > c.maxApproval) return false;
  if (c.minDemocracy !== undefined && x.c.democracy < c.minDemocracy) return false;
  if (c.maxDemocracy !== undefined && x.c.democracy > c.maxDemocracy) return false;
  if (c.flag && !x.pl.flags[c.flag]) return false;
  if (c.notFlag && x.pl.flags[c.notFlag]) return false;
  if (c.mandate === 'maire' && !x.me.mandates.some((m) => m.startsWith('maire:'))) return false;
  if (c.mandate === 'local' && !x.me.mandates.some((m) => m.includes(':'))) return false;
  if (c.mandate === 'depute' && !x.me.mandates.includes('depute')) return false;
  if (c.minDebt !== undefined && x.c.debt < c.minDebt) return false;
  if (c.minOil !== undefined && s.world.oil < c.minOil) return false;
  if (c.role && (x.pl.role ?? 'politique') !== c.role) return false;
  if (c.minKpi) for (const k in c.minKpi) if ((x.pl.roleState?.k[k] ?? 0) < c.minKpi[k]) return false;
  if (c.maxKpi) for (const k in c.maxKpi) if ((x.pl.roleState?.k[k] ?? 0) > c.maxKpi[k]) return false;
  return true;
}

function runChoice(x: Ctx, c: DataChoice, p: Record<string, any>, d: DataEvent): string {
  let fx = c.effects;
  let text = c.text;
  if (c.risk && R.chance(c.risk.chance)) {
    fx = c.risk.effects;
    text = c.risk.text;
  }
  applyFx(x, fx, p);
  if (d.tags?.includes('buzz') && fx && (fx.symp || fx.noto)) BUZZ.push({ day: x.s.day + 14, pid: x.pl.id, symp: fx.symp ?? 0, noto: fx.noto ?? 0 });
  if (c.secret) {
    const sec = addSecretX(x, d.id, fill(c.secret.label, p), c.secret.level, !!c.secret.gris, c.secret.accomplices ?? 1);
    if (c.secret.gris) text += ' (Noté dans « Mes secrets », rubrique « Pas illégal, mais… ».)';
    void sec;
  }
  if (c.flag) for (const k in c.flag) x.pl.flags[k] = (x.pl.flags[k] ?? 0) + c.flag[k];
  for (const n of c.next ? (Array.isArray(c.next) ? c.next : [c.next]) : []) {
    if (n.chance === undefined || R.chance(n.chance)) schedule(x.s, x.pl, n.event, n.days, p);
  }
  // 2A-49 : ton conseiller estime ce qui se serait passé avec une autre option
  const alt = (d.choices ?? []).filter((o) => o.id !== c.id && o.text)[0];
  return fill(text, p) + (alt ? `\n\n💭 Ton conseiller : « Si tu avais choisi « ${fill(alt.label, p)} », à mon avis : ${fill(alt.text, p).toLowerCase()} »` : '');
}

export function dataEventToTpl(d: DataEvent): Tpl {
  const who = d.who === 'candidat' || d.who === 'chef' ? d.who : 'any';
  const res: Record<string, (x: Ctx, p: Record<string, any>) => string> = {};
  if (d.offer) {
    const o = d.offer;
    res.accepter = (x, p) => {
      if (p.trap) {
        const sec = addSecretX(x, d.id, fill(o.label, p), o.level, !!o.gris, o.accomplices ?? 1);
        sec.stage = 'article';
        nudge(x.me, { symp: -o.level * 2.5, cred: -o.level * 2 });
        addNews(x.s, x.c.id, `PIÈGE : ${x.me.name} filmé·e en train d'accepter une offre douteuse`, 'scandale', R.pick(['Mediapart', 'Le Canard enchaîné', 'Complément d\'enquête']), 'neg');
        if (!o.gris) schedule(x.s, x.pl, 'secret_enquete', R.int(5, 15), { sec: sec.id });
        return 'C\'était un piège tendu par des journalistes. La vidéo sort ce soir.';
      }
      applyFx(x, o.effects, p);
      addSecretX(x, d.id, fill(o.label, p), o.level, !!o.gris, o.accomplices ?? 1);
      if (o.returns) schedule(x.s, x.pl, 'donateur_retour', R.int(90, 240), { qui: p.nom, quoi: fill(o.label, p) });
      return fill(o.text, p) + (o.gris ? ' Ce n\'est pas illégal… mais c\'est noté dans « Mes secrets ».' : ' Personne ne doit jamais savoir… C\'est noté dans « Mes secrets ».');
    };
    res.refuser = () => 'Tu refuses. Rien ne se passe… pour l\'instant.';
    res.pieger = (x, p) => {
      x.me.stats.integrite = clamp(x.me.stats.integrite + 3, 0, 99);
      nudge(x.me, { cred: 3, symp: 2 });
      addNews(x.s, x.c.id, `${x.me.name} dénonce une tentative de corruption`, 'justice', 'franceinfo', 'pos');
      return p.trap ? 'Bien vu : c\'était un piège tendu par des journalistes. Ton honnêteté fait la une.' : 'Tu as tout enregistré et transmis à la justice. Ton intégrité est saluée.';
    };
  } else for (const c of d.choices ?? []) res[c.id] = (x, p) => runChoice(x, c, p, d);
  return {
    id: d.id,
    who,
    w: d.weight,
    cd: d.cooldown,
    followup: d.followup,
    cond: (x) => condOk(d, x),
    make: (x, p0) => {
      const p = { ...placeholders(x), ...p0 };
      if (d.once) x.pl.flags['once_' + d.id] = 1;
      let body = fill(Array.isArray(d.body) ? R.pick(d.body) : d.body, p);
      // 2O-105 : le même événement raconté sur des tons différents selon la presse
      if (!Array.isArray(d.body) || d.body.length === 1) {
        const tone = R.next();
        if (tone < 0.2) body = `${body} (Le ton est grave dans la presse du matin.)`;
        else if (tone < 0.35) body = `« ${d.subject} » : les chaînes info en font des tonnes. ${body}`;
        else if (tone < 0.45) body = `${body} Sur les réseaux, l'ironie domine.`;
      }
      if (d.offer) {
        p.trap = R.chance(BALANCE.trapChance);
        return {
          from: fill(d.from, p), role: d.role ?? '', subject: fill(d.subject, p),
          body: `${body}\n\n💰 Ce que ça rapporte : ${d.offer.gain}\n⚠️ Risque si ça sort : ${d.offer.gris ? 'rien d\'illégal, mais ton image en prendrait un coup' : LEVEL_TXT[d.offer.level]}.`,
          choices: [{ id: 'accepter', label: 'Accepter', tag: d.offer.gris ? 'Zone grise' : 'Tentation' }, { id: 'refuser', label: 'Refuser poliment', tag: 'Prudence' }, { id: 'pieger', label: 'Faire semblant d\'accepter… et dénoncer', tag: 'Intégrité', cost: 1 }],
          p,
        };
      }
      const choices = d.choices?.map((c) => ({ ...ch(c), label: fill(c.label, p) }));
      return { from: fill(d.from, p), role: fill(d.role ?? '', p), subject: fill(d.subject, p), body, choices: choices?.length ? choices : undefined, p, urgent: d.tags?.includes('crise') && !!choices?.length };
    },
    res,
  };
}

export const DATA_TAGS: Record<string, string[]> = {};
/** 2O-104 : les effets d'un buzz s'estompent ; ceux d'une catastrophe restent. */
export const BUZZ: { day: number; pid: string; symp: number; noto: number }[] = [];
export function registerDataEvents(list: DataEvent[]) {
  for (const d of list) DATA_TAGS[d.id] = d.tags ?? [];
  registerTemplates(list.map(dataEventToTpl));
}
