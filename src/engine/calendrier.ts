// Le calendrier du président : les rendez-vous qui reviennent chaque année (vœux, Salon de l'agriculture,
// sommets, 14 juillet, Brégançon, ONU, budget, COP, congrès des maires…), l'anniversaire de l'élection
// avec « le mot qui colle », la mi-mandat, et l'hommage national après une crise grave.
// Le contenu est dans src/data/json/elysee-calendrier.json.
import type { GameState, Player, Message } from './types';
import { clamp } from './rng';
import { R, addNews, sendMsg, dateOf } from './core';
import { ctxOf, SPECIAL_HOOKS } from './events';
import { applyEl, fill, relOf, logMois, type Fx } from './elysee';
import CJ from '../data/json/elysee-calendrier.json';

export interface RdvChoix { id: string; label: string; desc?: string; fx: Fx; cap?: string; risque?: { chance: number; fx: Fx; texte: string }; obj?: number; chance?: number; [k: string]: any }
export interface RdvStep { type: 'choix' | 'blocs' | 'nego'; titre: string; texte: string; n?: number; special?: string; choix?: RdvChoix[]; objectifs?: string[]; manches?: { titre: string; choix: RdvChoix[] }[]; gain?: Fx }
export interface RdvDef { id: string; nom: string; ico: string; date?: [number, number]; lieu: string; intro: string; urgent?: boolean; special?: string; minJour?: number; etapes: RdvStep[]; absent?: { texte: string; fx: Fx } }
const C = CJ as any;
export const RDVS = C.rendezvous as RdvDef[];
const SPECIAL: Record<string, RdvDef> = { anniversaire: C.anniversaire, mi_mandat: C.mi_mandat, hommage: C.hommage };
const ETIQUETTES = C.etiquettes as { id: string; texte: string; fx: Fx }[];
/** Les scènes ajoutées par les autres modules (soirée de victoire, conférence de presse, épilogue…). */
export const EXTRA_RDV: Record<string, RdvDef> = {};
export const rdvDef = (id: string): RdvDef | undefined => RDVS.find((r) => r.id === id) ?? SPECIAL[id] ?? EXTRA_RDV[id];
/** Ce que voit un module qui ajoute un moment particulier à une scène. */
export interface RdvCtx { s: GameState; pl: Player; m: Message; def: RdvDef; chosen: string[]; objs: (RdvChoix | RdvChoix[] | undefined)[]; lines: string[]; apply: (fx: Fx | undefined, k?: number) => void; nego: number }
export const RDV_HOOKS: Record<string, (c: RdvCtx) => void> = {};
/** En cohabitation, le budget et la trajectoire des finances sont l'affaire de Matignon. */
const MATIGNON_RDV = new Set(['stabilite', 'budget', 'rentree']);
const lc = (t: string) => t.charAt(0).toLowerCase() + t.slice(1);
/** Appelés quand un rendez-vous de l'année est envoyé (le jeu à deux s'y branche : l'autre président au sommet). */
export const RDV_SEND_HOOKS: ((s: GameState, pl: Player, def: RdvDef) => void)[] = [];

function allowed(s: GameState, pl: Player, def: RdvDef, day: number) {
  const e = pl.elysee;
  if (!e || e.stage !== 'ok') return false;
  if (day - e.since < (def.minJour ?? 12)) return false;
  if (e.cohab && MATIGNON_RDV.has(def.id)) return false;
  const last = e.rdv?.[def.id];
  return !(last !== undefined && day - last < 300);
}

/** Les rendez-vous des prochains jours (pour le Bureau et l'agenda). */
export function rdvUpcoming(s: GameState, pl: Player, horizon = 45): { day: number; def: RdvDef }[] {
  const e = pl.elysee;
  if (!e || e.stage !== 'ok') return [];
  const out: { day: number; def: RdvDef }[] = [];
  for (let d = s.day; d <= s.day + horizon; d++) {
    const dt = dateOf(s, d);
    const mo = dt.getUTCMonth() + 1;
    const da = dt.getUTCDate();
    for (const r of RDVS) if (r.date && r.date[0] === mo && r.date[1] === da && allowed(s, pl, r, d)) out.push({ day: d, def: r });
    const md = d - e.since;
    if (md > 0 && md % 365 === 0 && md < 1825) {
      const def = md === 730 ? SPECIAL.mi_mandat : SPECIAL.anniversaire;
      if (!(e.rdv?.[def.id] !== undefined && d - e.rdv![def.id] < 300)) out.push({ day: d, def });
    }
  }
  return out;
}

/** Envoyer une scène à jouer (elle arrête la semaine). */
export function sendScene(s: GameState, pl: Player, def: RdvDef, extra: Record<string, any> = {}) {
  send(s, pl, def, extra);
}
function send(s: GameState, pl: Player, def: RdvDef, extra: Record<string, any> = {}) {
  const e = pl.elysee;
  if (e) (e.rdv ??= {})[def.id] = s.day;
  sendMsg(s, pl, {
    // tous les rendez-vous arrêtent la semaine : on ne rate pas le 14 juillet en avançant d'une semaine
    kind: 'elysee', urgent: true, from: 'Le protocole de l\'Élysée', role: `Le calendrier du président · ${def.lieu}`,
    subject: `${def.ico} ${def.nom}`, body: def.intro,
    ref: { tpl: '_rdv', p: { id: def.id, ...extra } },
  });
}

export function calendrierDaily(s: GameState, pl: Player) {
  hooks();
  const e = pl.elysee;
  if (!e || e.stage !== 'ok') return;
  // les rendez-vous manqués
  for (const m of pl.inbox) {
    if (m.resolved || m.ref?.tpl !== '_rdv' || m.expires === undefined || m.expires >= s.day) continue;
    const def = rdvDef(m.ref.p.id);
    if (def?.absent) applyEl(ctxOf(s, pl), def.absent.fx);
    m.resolved = 'absent';
    m.read = true;
    m.outcome = def?.absent?.texte ?? 'Tu n\'y es pas allé·e.';
  }
  for (const u of rdvUpcoming(s, pl, 0)) {
    let extra: Record<string, any> = {};
    // cohabitation : le Premier ministre veut-il venir au G7 ?
    if (u.def.id === 'g7' && e.cohab) {
      const pmPl = e.cohab.player ? s.players.find((p) => p.id === e.cohab!.player) : undefined;
      if (pmPl) {
        sendMsg(s, pmPl, {
          kind: 'event', urgent: false, from: 'Ton cabinet', role: 'Cohabitation · le G7', subject: 'Le G7 commence : réclamer ta place ?',
          body: 'La politique étrangère est le domaine du président. Mais tu peux réclamer de venir au G7 : tu y gagnes en stature… et la France y parle à deux voix.',
          expires: s.day + 1, choices: [{ id: 'venir', label: 'Réclamer ma place au sommet', tag: 'Stature' }, { id: 'laisser', label: 'Laisser le président y aller seul', tag: 'Courtoisie' }],
          ref: { tpl: '_g7duo', p: { pres: pl.id } },
        });
      } else if (R.chance(0.35)) extra = { duo: true };
    }
    send(s, pl, u.def, extra);
    for (const h of RDV_SEND_HOOKS) h(s, pl, u.def);
  }
  if (e.hommage !== undefined && s.day >= e.hommage) {
    e.hommage = undefined;
    send(s, pl, SPECIAL.hommage);
  }
}

function etiquette(s: GameState, pl: Player) {
  const e = pl.elysee!;
  const c = s.countries['250'];
  const g = s.govs['250'];
  const reformes = (s.reformes ?? []).filter((r) => r.by === pl.id && r.status === 'faite').length;
  const bonnes = (e.crises ?? []).filter((x) => x.note === 'A' || x.note === 'B').length;
  const riches = !!g?.laws.some((l) => l.id === 'baisse_ir' && l.status === 'adoptee' && l.day >= e.since);
  const id = c.approval < 28 ? 'impopulaire' : reformes >= 2 ? 'action' : bonnes >= 2 ? 'tempetes' : riches ? 'riches' : (e.renvoisTotal ?? 0) >= 12 ? 'absent' : (e.poids ?? 50) >= 65 ? 'monde' : c.approval >= 50 ? 'rassembleur' : 'discret';
  return ETIQUETTES.find((x) => x.id === id) ?? ETIQUETTES[ETIQUETTES.length - 1];
}

/** Jouer un rendez-vous : picks[i] = l'id choisi (choix), la liste des ids (blocs) ou un id par manche (nego). */
export function rdvResolve(s: GameState, pl: Player, m: Message, picks: any[]): { ok: boolean; text: string; data?: any } {
  hooks();
  const e = pl.elysee;
  const p = m.ref!.p as { id: string; duo?: boolean };
  const def = rdvDef(p.id);
  if (!def) return { ok: false, text: 'Rendez-vous inconnu.' };
  const x0 = ctxOf(s, pl);
  const tot: Fx = {};
  const addTot = (fx: Fx | undefined, k = 1) => {
    for (const [key, v] of Object.entries(fx ?? {})) {
      if (typeof v === 'number') tot[key] = (tot[key] ?? 0) + v * k;
      else if (v && typeof v === 'object') { tot[key] ??= {}; for (const [k2, v2] of Object.entries(v as Record<string, number>)) tot[key][k2] = (tot[key][k2] ?? 0) + v2 * k; }
    }
  };
  // chaque effet appliqué est aussi compté, pour le montrer à la fin
  const x = x0;
  const apply = (fx: Fx | undefined, k = 1) => { applyEl(x, fx, k); addTot(fx, k); };
  const me = x.me;
  const fem = me.gender === 'F';
  const lines: string[] = [];
  const chosen: string[] = [];
  const objs: (RdvChoix | RdvChoix[] | undefined)[] = [];
  let nego = -1;
  def.etapes.forEach((st, i) => {
    const pk = picks?.[i];
    if (st.type === 'choix') {
      const list = st.choix ?? [];
      const c = list.find((cc) => cc.id === pk) ?? list[list.length - 1];
      if (!c) return;
      chosen[i] = c.id;
      objs[i] = c;
      if (c.risque && R.chance(c.risque.chance)) {
        apply(c.risque.fx);
        lines.push(`${st.titre} : ${lc(c.label)}.`, `   ⚠ ${c.risque.texte}`);
      } else {
        apply(c.fx);
        lines.push(`${st.titre} : ${lc(c.label)}.`);
      }
      if (c.cap && e) {
        const days = st.special === 'capRentree' ? 60 : 90;
        e.capAn = { theme: c.cap, until: s.day + days };
        lines.push(`   Pendant ${days === 60 ? 'deux' : 'trois'} mois, les arbitrages du Conseil sur ce thème ont plus d'effet.`);
      }
    } else if (st.type === 'blocs') {
      const n = st.n ?? 2;
      const ids = (Array.isArray(pk) ? pk : []).slice(0, n);
      let cs = (st.choix ?? []).filter((cc) => ids.includes(cc.id));
      if (!cs.length) cs = (st.choix ?? []).slice(0, n);
      for (const cc of cs) apply(cc.fx);
      chosen[i] = cs.map((cc) => cc.id).join(',');
      objs[i] = cs;
      lines.push(`${st.titre} : ${cs.map((cc) => lc(cc.label)).join(' ; ')}.`);
    } else if (st.type === 'nego') {
      const objs = st.objectifs ?? [];
      const won = objs.map(() => false);
      (st.manches ?? []).forEach((ma, j) => {
        const c = ma.choix.find((cc) => cc.id === pk?.[j]) ?? ma.choix[0];
        apply(c.fx);
        const rels = Object.keys(c.fx?.rel ?? {}).map((id) => relOf(s, id));
        const relB = rels.length ? rels.reduce((a, b) => a + b, 0) / rels.length / 400 : 0;
        const s2 = s.sommet2 && s.sommet2.id === def.id && s.day - s.sommet2.day <= 3 ? s.sommet2.choix : undefined;
        const ch = clamp((c.chance ?? 0.5) + (((e?.poids ?? 50) - 50) / 200) + relB + (s2 === 'soutenir' ? 0.12 : s2 === 'opposer' ? -0.12 : 0), 0.1, 0.92);
        const ok = R.chance(ch);
        if (ok && c.obj !== undefined) won[c.obj] = true;
        lines.push(`${ma.titre} : ${lc(c.label)} → ${ok ? 'ça marche' : 'ça bloque'}.`);
      });
      nego = won.filter(Boolean).length;
      objs.forEach((o, k) => lines.push(`   ${won[k] ? '✓' : '✗'} ${o}`));
      if (e && def.id.startsWith('ce_') && nego >= 2) e.sommetsOk = (e.sommetsOk ?? 0) + 1;
      if (nego && st.gain) apply(st.gain, nego);
      lines.push(`Bilan : ${nego} objectif${nego > 1 ? 's' : ''} sur ${objs.length}.`);
    }
  });
  // ---- les moments particuliers
  const sp = def.special;
  if (sp === 'salon') {
    const longs = chosen.filter((c) => c === 'long').length;
    if (longs >= 3) {
      apply({ lobby: { fnsea: 4 }, seg: { agriculteurs: 1 } });
      addNews(s, '250', `Record : ${me.name} passe plus de dix heures au Salon de l'agriculture`, 'societe', 'Ouest-France', 'pos');
      lines.push('Plus de dix heures dans les allées : un record. Les éleveurs s\'en souviendront.');
    }
  }
  if (sp === 'photo') {
    const duo = p.duo || (pl.flags.g7duo ?? -99) >= s.day - 3;
    if (duo) {
      apply({ poids: -3 });
      lines.push('Ton Premier ministre a tenu à venir : sur la photo, « la France à deux voix ». Poids de la France −3.');
    }
    const w = e?.poids ?? 50;
    lines.push(w >= 65 ? '📸 La photo de famille : tu es au centre, à côté de l\'hôte du sommet.' : w >= 45 ? '📸 La photo de famille : au premier rang, mais sur le côté.' : '📸 La photo de famille : au bout du rang. Les commentateurs le remarquent.');
  }
  if (sp === 'vacances' && e) {
    if (chosen[0] === 'partir') e.vacances = s.day + 21;
    else if (chosen[0] === 'court') e.vacances = s.day + 7;
    if (e.vacances && e.vacances > s.day) lines.push('Attention : une crise pendant tes vacances t\'obligera à choisir entre rentrer ou rester.');
  }
  if (sp === 'budget') {
    const c = s.countries['250'];
    const v = chosen[0] === 'rigueur' ? 'prudentes et crédibles' : chosen[0] === 'relance' && c.deficit > 4 ? 'peu réalistes' : 'plausibles';
    apply({ cred: v === 'peu réalistes' ? -1 : v === 'prudentes et crédibles' ? 1 : 0 });
    lines.push(`Le Haut Conseil des finances publiques juge tes prévisions « ${v} ».`);
    addNews(s, '250', `Budget : le Haut Conseil des finances publiques juge les prévisions « ${v} »`, 'eco', 'Les Échos', v === 'peu réalistes' ? 'neg' : 'neu');
  }
  if (sp === 'bilan_an' && e) {
    const et = etiquette(s, pl);
    const texte = fill(et.texte, { lp: fem ? 'La présidente' : 'Le président', e: fem ? 'e' : '' });
    e.etiquette = { id: et.id, texte, day: s.day };
    apply(et.fx);
    const c = s.countries['250'];
    const oui = clamp(Math.round(c.approval * 0.8 + (e.done?.length ?? 0) * 1.5), 8, 85);
    lines.push(`Sondage : « ${fem ? 'La présidente' : 'Le président'} a-t-${fem ? 'elle' : 'il'} tenu ses promesses ? » Oui ${oui} % · Non ${100 - oui} %.`, `Le mot qui te colle à la peau pour un an : « ${texte} ».`);
    addNews(s, '250', `Un an après : « ${texte} »`, 'institutions', 'Le Monde');
    e.dates.push({ day: s.day, text: `Un an à l'Élysée : « ${texte} »` });
  }
  if (sp === 'mi_mandat' && e) {
    const g = s.govs['250'];
    if (chosen[0] === 'relancer' && g) {
      for (const mm of g.ministers) { const q = s.pols[mm.polId]; if (q) q.stats.loyaute = clamp(q.stats.loyaute + 8, 0, 99); }
      e.ambiance = 4;
      lines.push('Grand remaniement : nouvelles têtes, nouveau souffle. Les ministres renouvelés te sont reconnaissants.');
      addNews(s, '250', 'Mi-mandat : grand remaniement et nouveau cap à l\'Élysée', 'gouvernement', 'AFP');
    } else lines.push('Tu gardes ton équipe et ta ligne jusqu\'au bout.');
    e.dates.push({ day: s.day, text: chosen[0] === 'relancer' ? 'Mi-mandat : la relance' : 'Mi-mandat : on continue' });
  }
  if (sp && RDV_HOOKS[sp]) RDV_HOOKS[sp]({ s, pl, m, def, chosen, objs, lines, apply, nego });
  if (e && def.urgent && !['bilan_an', 'mi_mandat', 'victoire', 'appels', 'epilogue', 'passation_inverse', 'test_electoral'].includes(sp ?? '')) e.dates.push({ day: s.day, text: nego >= 0 ? `${def.nom} : ${nego} objectif${nego > 1 ? 's' : ''} sur 3` : def.nom });
  if (e && e.dates.length > 60) e.dates.splice(0, e.dates.length - 60);
  if (e) logMois(s, pl, def.nom, (tot.approval ?? 0) + Object.values((tot.seg ?? {}) as Record<string, number>).reduce((a, b) => a + b, 0) / 6 + (nego >= 0 ? nego - 1.5 : 0));
  if (def.id !== 'bilan_an' && e) addNews(s, '250', `${def.nom} : ${me.name} ${nego >= 0 ? `obtient ${nego} objectif${nego > 1 ? 's' : ''} sur 3` : 'à la manœuvre'}`, 'institutions', 'franceinfo', nego === 0 ? 'neg' : 'neu');
  m.resolved = 'fait';
  m.read = true;
  m.outcome = lines.join('\n');
  return { ok: true, text: lines.join('\n'), data: { lines, fx: tot } };
}

let hooked = false;
function hooks() {
  if (hooked) return;
  hooked = true;
  SPECIAL_HOOKS._g7duo = (s, _pl, choiceId, p) => {
    const pres = s.players.find((q) => q.id === p.pres);
    if (choiceId === 'venir') {
      if (pres) pres.flags.g7duo = s.day;
      const me = s.pols[_pl.polId];
      me.notoriete = clamp(me.notoriete + 2, 0, 100);
      return 'Tu seras sur la photo du G7. Le président grince des dents : la France parlera à deux voix.';
    }
    return 'Tu laisses le président représenter la France.';
  };
}
