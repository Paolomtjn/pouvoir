// Les alliés à l'étranger : parlementer avec des personnalités étrangères (de ta famille politique européenne ou non),
// nouer des alliances, et financer ta campagne… légalement ou pas. Les vrais dirigeants respectent la loi française
// (et le disent) ; les offres illégales viennent d'intermédiaires FICTIFS, et laissent des secrets qui peuvent sortir.
import type { GameState, Player, Politician, Ideo } from './types';
import { R, addNews, nudge, sendMsg, candidacyOf, pollOf } from './core';
import { clamp } from './rng';
import { dist } from './ideology';
import { relOf, addRel } from './rel';
import { SEGMENTS } from '../data/france';
import DATA from '../data/json/international.json';

type Dir = { famille: string; image: number };
type Offre = { id: string; de: string; label: string; texte: string; gain: number; niveau: number; loi: string };
const DIRS = DATA.dirigeants as Record<string, Dir>;
export const FAMILLES = DATA.familles as Record<string, { nom: string; ue: boolean }>;
export const INTER_REGLES = DATA.regles as string[];
export const INTER_LEGAL = DATA.legal as { id: string; label: string; desc: string }[];
export const INTER_OFFRES = DATA.offres as unknown as Offre[];
const REP = DATA.reponses as Record<string, any>;
const pick = (a: string[]) => a[Math.floor(R.next() * a.length)];

export interface InterState {
  last: Record<string, number>; // dernier échange avec chaque personnalité
  soutiens: string[];
  conseils: string[];
  money?: boolean; // a demandé de l'argent : les intermédiaires se manifestent
  used: string[]; // offres déjà acceptées
  loanDue?: number;
  loanAmt?: number;
  lastCollecte?: number;
}
export const interOf = (pl: Player): InterState => ((pl as any).inter ??= { last: {}, soutiens: [], conseils: [], used: [] });

/** Les centres des familles, pour ranger un parti créé par le joueur. */
const CENTRES: Record<string, Ideo> = {
  Gauche: { eco: -75, auth: -20, souv: 10, soc: -60, env: 50 } as Ideo,
  Verts: { eco: -40, auth: -35, souv: -45, soc: -60, env: 90 } as Ideo,
  PSE: { eco: -35, auth: -5, souv: -40, soc: -40, env: 35 } as Ideo,
  Renew: { eco: 35, auth: 10, souv: -65, soc: -25, env: 15 } as Ideo,
  PPE: { eco: 50, auth: 45, souv: -10, soc: 25, env: -5 } as Ideo,
  ECR: { eco: 45, auth: 60, souv: 40, soc: 50, env: -20 } as Ideo,
  Patriotes: { eco: 0, auth: 70, souv: 75, soc: 50, env: -30 } as Ideo,
  ESN: { eco: 40, auth: 85, souv: 85, soc: 75, env: -40 } as Ideo,
};
function familleProche(ideo: Ideo) {
  return Object.entries(CENTRES).sort((a, b) => dist(ideo, a[1]) - dist(ideo, b[1]))[0][0];
}
/** La famille européenne de ton parti (celle qu'il a rejointe, ou sa famille naturelle). */
export function familleDuParti(s: GameState, partyId?: string | null): string | null {
  const p = partyId ? s.parties[partyId] : undefined;
  if (!p) return null;
  return (p as any).eu ?? (DATA.partisFR as Record<string, string>)[p.id] ?? (p.created ? familleProche(p.ideo) : null);
}
export const familleDe = (p: Politician) => DIRS[p.name]?.famille ?? 'Monde';
export const imageEnFrance = (p: Politician) => DIRS[p.name]?.image ?? 0;

/** Les personnalités étrangères qu'on peut contacter. */
export function interContacts(s: GameState): Politician[] {
  const byName = new Map(Object.values(s.pols).filter((p) => p.countryId !== '250' && p.alive).map((p) => [p.name, p]));
  return Object.keys(DIRS).map((n) => byName.get(n)).filter((p): p is Politician => !!p);
}

/** À quel point cette personnalité est proche de toi : idées, famille, relation, et ton poids en France. */
export function affinite(s: GameState, pl: Player, p: Politician) {
  const me = s.pols[pl.polId];
  const party = me.partyId ? s.parties[me.partyId] : undefined;
  const ref = party?.ideo ?? me.ideo;
  const fam = familleDuParti(s, me.partyId);
  let v = 42 + (0.35 - dist(ref, p.ideo)) * 90 + (fam && fam === familleDe(p) ? 20 : 0) + relOf(s, pl, p.id) / 4;
  if (candidacyOf(s, me.id)) v += Math.min(10, pollOf(s, me.id) / 2);
  return clamp(Math.round(v), 0, 100);
}
export const affLabel = (v: number) => (v >= 65 ? 'Proche de toi' : v >= 45 ? 'Courtois' : v >= 28 ? 'Méfiant' : 'Hostile');

/** L'effet d'être vu avec cette personnalité : ceux qui partagent ses idées apprécient, les autres moins. */
function effetImage(s: GameState, pl: Player, p: Politician, mult: number) {
  const me = s.pols[pl.polId];
  const img = imageEnFrance(p);
  const seg: Record<string, number> = {};
  for (const sg of SEGMENTS) seg[sg.id] = clamp(((0.4 - dist(sg.ideo, p.ideo)) * 6 + img / 25) * mult, -3, 3);
  nudge(me, { noto: 1.5 * mult, cred: (img / 20) * mult, seg });
  if (img <= -40) {
    nudge(me, { symp: -4 * mult });
    addNews(s, '250', `Polémique : ${me.name} s'affiche avec ${p.name}`, 'politique', undefined, 'neg');
  }
}

export function interAction(s: GameState, pl: Player, a: { op: string; polId?: string; id?: string }) {
  const st = interOf(pl);
  const me = s.pols[pl.polId];
  const party = me.partyId ? s.parties[me.partyId] : undefined;
  const p = a.polId ? s.pols[a.polId] : undefined;
  // ----- avec une personnalité étrangère : une fois par jour au plus
  if (['soutien', 'visite', 'conseils', 'alliance', 'argent'].includes(a.op)) {
    if (!p || p.countryId === '250') return { ok: false, text: 'Personnalité introuvable.' };
    if (st.last[p.id] === s.day) return { ok: false, text: `${p.name} : ${REP.deja}` };
    st.last[p.id] = s.day;
    const aff = affinite(s, pl, p) + R.normal(0, 4);
    const country = s.countries[p.countryId]?.name ?? '';
    if (a.op === 'soutien') {
      if (st.soutiens.includes(p.id)) return { ok: false, text: `${p.name} te soutient déjà.` };
      if (aff < 58) {
        addRel(s, pl, p.id, -2, 'une demande de soutien');
        return { ok: true, text: `${p.name} : ${pick(REP.soutien_non)}` };
      }
      st.soutiens.push(p.id);
      effetImage(s, pl, p, 1);
      addNews(s, '250', `${p.name} (${country}) apporte son soutien à ${me.name}`, 'politique', undefined, imageEnFrance(p) >= 0 ? 'pos' : 'neg');
      return { ok: true, text: `${p.name} : ${pick(REP.soutien_oui)}` };
    }
    if (a.op === 'visite') {
      if (aff < 42) return { ok: true, text: `${p.name} : ${pick(REP.visite_non)}` };
      effetImage(s, pl, p, 1.4);
      addRel(s, pl, p.id, 6, 'une visite officielle');
      addNews(s, '250', `${me.name} reçu·e par ${p.name} (${country})`, 'politique', undefined, imageEnFrance(p) >= 0 ? 'pos' : 'neg');
      return { ok: true, text: `${p.name} : ${pick(REP.visite_oui)} La photo fait le tour des médias.`, data: { costs: 1 } };
    }
    if (a.op === 'conseils') {
      if (st.conseils.includes(p.id)) return { ok: false, text: `L'équipe de ${p.name} t'a déjà conseillé·e.` };
      if (aff < 38) return { ok: true, text: `${p.name} : ${pick(REP.conseils_non)}` };
      st.conseils.push(p.id);
      nudge(me, { cred: 1.5 });
      me.stats.competence = clamp(me.stats.competence + 1, 0, 99);
      return { ok: true, text: `${p.name} : ${pick(REP.conseils_oui)} (crédibilité et compétence en hausse)` };
    }
    if (a.op === 'alliance') {
      const fam = familleDe(p);
      if (!FAMILLES[fam]?.ue) return { ok: false, text: `${p.name} ne fait pas partie d'une famille du Parlement européen.` };
      if (!party || (party.leaderId !== me.id && !party.created)) return { ok: false, text: 'Seul·e le ou la chef du parti peut engager une alliance européenne.' };
      const cur = familleDuParti(s, party.id);
      if (cur === fam && (party as any).eu === fam) return { ok: false, text: `${party.short} est déjà dans cette famille.` };
      if (aff < 60) return { ok: true, text: `${p.name} : ${pick(REP.alliance_non)}` };
      const far = dist(party.ideo, CENTRES[fam] ?? party.ideo);
      (party as any).eu = fam;
      if (cur && cur !== fam) {
        // changer de famille secoue le parti, d'autant plus que la nouvelle est loin de ses idées
        party.cohesion = clamp(party.cohesion - Math.round(far * 40), 0, 100);
        party.members = Math.round(party.members * (1 - Math.min(0.15, far * 0.3)));
      } else party.cohesion = clamp(party.cohesion + 3, 0, 100);
      addRel(s, pl, p.id, 10, 'une alliance européenne');
      addNews(s, '250', `${party.short} rejoint la famille ${FAMILLES[fam].nom} au Parlement européen`, 'politique');
      return { ok: true, text: `${p.name} : ${pick(REP.alliance_oui)}${cur && cur !== fam ? ' Une partie de tes militants ne comprend pas ce changement.' : ''}` };
    }
    if (a.op === 'argent') {
      addRel(s, pl, p.id, -1, 'une demande d\'argent');
      if (!st.money) {
        st.money = true;
        sendMsg(s, pl, { kind: 'info', from: 'Un inconnu', role: 'Message discret', subject: 'On m\'a dit que tu cherchais de l\'argent…', body: 'Des gens ont eu vent de tes besoins de financement. Plusieurs « bonnes volontés » aimeraient t\'aider, discrètement. Leurs propositions t\'attendent dans « Alliés à l\'étranger », rubrique « En coulisses ». Attention : rien de tout cela n\'est légal.' });
      }
      return { ok: true, text: `${p.name} : ${REP.argent}` };
    }
  }
  // ----- financer la campagne
  if (a.op === 'pret_ue') {
    if (!party) return { ok: false, text: 'Il faut un parti pour emprunter.' };
    if (st.loanDue) return { ok: false, text: 'Tu as déjà un prêt en cours.' };
    party.treasury = Math.round((party.treasury + 2) * 1000) / 1000;
    st.loanDue = s.day + 365;
    st.loanAmt = 2.2;
    return { ok: true, text: 'La banque accepte : 2 M€ sur le compte du parti. Remboursement de 2,2 M€ dans un an.' };
  }
  if (a.op === 'collecte') {
    if (!party) return { ok: false, text: 'Il faut un parti pour collecter.' };
    if (st.lastCollecte !== undefined && s.day - st.lastCollecte < 30) return { ok: false, text: 'Tu as déjà sollicité tes donateurs ce mois-ci.' };
    const gain = Math.round((0.1 + me.notoriete / 400 + Math.max(0, me.sympathie) / 500) * 100) / 100;
    party.treasury = Math.round((party.treasury + gain) * 1000) / 1000;
    st.lastCollecte = s.day;
    return { ok: true, text: `La collecte auprès des Français de l'étranger rapporte ${gain.toFixed(2).replace('.', ',')} M€, en dons plafonnés et légaux.`, data: { costs: 1 } };
  }
  if (a.op === 'offre') {
    const o = INTER_OFFRES.find((x) => x.id === a.id);
    if (!o || !st.money) return { ok: false, text: 'Cette proposition n\'existe pas.' };
    if (st.used.includes(o.id)) return { ok: false, text: 'Tu as déjà accepté cette proposition.' };
    if (!party) return { ok: false, text: 'Sans parti, personne ne peut recevoir cet argent.' };
    st.used.push(o.id);
    party.treasury = Math.round((party.treasury + o.gain) * 1000) / 1000;
    (pl.secrets ??= []).push({ id: 'sec' + s.idc++, kind: 'inter_' + o.id, label: `Financement illégal : ${o.label.charAt(0).toLowerCase() + o.label.slice(1)}`, level: o.niveau, day: s.day, accomplices: [{ name: o.de, role: 'Intermédiaire', loyalty: 40 }], stage: 'cache' });
    return { ok: true, text: `C'est fait : ${o.gain.toString().replace('.', ',')} M€ arrivent dans les caisses. Ce secret est maintenant dans « Mes secrets »… et il peut sortir un jour.` };
  }
  return { ok: false, text: 'Action inconnue.' };
}

/** Chaque jour : le remboursement du prêt, et le risque que les financements illégaux sortent dans la presse. */
export function interDaily(s: GameState) {
  for (const pl of s.players) {
    const st = (pl as any).inter as InterState | undefined;
    if (!st) continue;
    const me = s.pols[pl.polId];
    const party = me.partyId ? s.parties[me.partyId] : undefined;
    if (st.loanDue === s.day) {
      if (party) party.treasury = Math.round((party.treasury - (st.loanAmt ?? 2.2)) * 1000) / 1000;
      sendMsg(s, pl, { kind: 'info', from: pl.staff.tresorier, role: 'Trésorier·e', subject: 'Remboursement du prêt', body: `La banque prélève ${(st.loanAmt ?? 2.2).toString().replace('.', ',')} M€ : le prêt est remboursé.` });
      st.loanDue = undefined;
    }
    for (const sec of pl.secrets ?? []) {
      if (!sec.kind.startsWith('inter_') || sec.stage !== 'cache') continue;
      // plus c'est grave, plus il y a de monde au courant… et plus ça finit par sortir
      if (R.chance(sec.level * 0.0015)) {
        sec.stage = 'article';
        s.scheduled.push({ day: s.day + 2, tpl: 'secret_article', p: { sec: sec.id }, playerId: pl.id });
      }
    }
  }
}
