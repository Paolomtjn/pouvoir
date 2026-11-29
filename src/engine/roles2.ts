// Les nouveaux rôles jouables (tome 2) : directeur·rice de campagne (2B-03), conseiller·ère de l'ombre (2B-04),
// chef·fe syndical·e (2B-05), patron·ne de presse (2B-06), lobbyiste (2B-07), juge d'instruction (2B-08),
// maire de grande ville ou président·e de région (2B-11), leader d'un mouvement citoyen (2B-12), préfet·e (2B-13),
// président·e de la Commission européenne (2B-14).
// Les fiches (jauges, actions, textes) sont dans src/data/json/roles.json ; les événements dans events-roles.json.
import type { GameState, Player, Party, RoleId } from './types';
import type { Ctx, Tpl } from './events';
import { WEIGHT_HOOKS, schedule } from './events';
import { clamp } from './rng';
import { R, addNews, nudge, sendMsg, candidacyOf, pollOf, logPl } from './core';
import { DATA_TAGS, setKpiHook } from './dataev';
import { addRel, grudge, favor } from './rel';
import { addLobby, LOBBIES } from './societe';
import { openNego, NEGO_OUTCOMES } from './monde2';
import { breakAiSecret } from './equipe2';
import { LOBBY_HOOK } from './parlement';
import { bump, unlock } from './vie';
import { LAWS, LAW_BY_ID } from '../data/laws';
import { THEMES } from '../data/themes';
import { DEPTS } from '../data/departements';
import rolesJson from '../data/json/roles.json';

export interface RoleKpi { k: string; name: string }
export interface RoleActDef { id: string; label: string; cost: number; target: null | 'pol' | 'theme' | 'law'; desc: string }
export interface RoleDef { id: RoleId; emoji: string; name: string; desc: string; target: null | string; kpis: RoleKpi[]; acts: RoleActDef[] }
export const ROLES = (rolesJson as any).roles as RoleDef[];
export const ROLE_BY_ID: Record<string, RoleDef> = Object.fromEntries(ROLES.map((r) => [r.id, r]));
/** Les jauges qui ne sont pas sur 100 (argent, effectifs, compteurs). */
const UNBOUNDED = new Set(['budget', 'honoraires', 'finances', 'adherents', 'membres', 'acquis', 'mises', 'crises', 'victoires', 'directives']);

export const isNewRole = (pl: Player) => !!pl.role && pl.role !== 'politique' && pl.role !== 'journaliste';

// ---------- jauges ----------
export function kpi(pl: Player, k: string): number {
  return pl.roleState?.k[k] ?? 0;
}
export function addKpi(pl: Player, k: string, d: number) {
  const st = pl.roleState;
  if (!st || !d) return;
  const v = (st.k[k] ?? 0) + d;
  st.k[k] = UNBOUNDED.has(k) ? Math.max(0, Math.round(v * 100) / 100) : clamp(v, 0, 100);
}
setKpiHook((x, fx) => {
  for (const k in fx) addKpi(x.pl, k, fx[k]);
});

// un rôle ne reçoit que les événements de son métier ; un·e politique ne reçoit jamais ceux des autres métiers
WEIGHT_HOOKS.push((s, pl, t, w) => {
  const r = pl.role ?? 'politique';
  const rt = (DATA_TAGS[t.id] ?? []).find((x) => x.startsWith('role_')) ?? (t.id.startsWith('r2_') ? 'role_' + t.id.split('__')[1] : undefined);
  if (r === 'politique' || r === 'journaliste') return rt ? 0 : w;
  return rt === 'role_' + r ? w * 4 : 0;
});

// ---------- les cibles possibles à la création ----------
export const LOBBY_SECTORS = [
  { id: 'fnsea', name: 'l\'agriculture', theme: 'agriculture' },
  { id: 'pharma', name: 'l\'industrie pharmaceutique', theme: 'sante' },
  { id: 'tech', name: 'le numérique', theme: 'tech' },
  { id: 'nucleaire', name: 'l\'énergie', theme: 'ecologie' },
  { id: 'medef', name: 'les grandes entreprises', theme: 'fiscalite' },
  { id: 'taxis', name: 'les taxis et le transport', theme: 'travail' },
];
export const UNIONS = ['cgt', 'cfdt', 'fo'];
export const REGIONS = ['Île-de-France', 'Auvergne-Rhône-Alpes', 'Nouvelle-Aquitaine', 'Occitanie', 'Hauts-de-France', 'Grand Est', 'Provence-Alpes-Côte d\'Azur', 'Bretagne', 'Normandie', 'Pays de la Loire'];
export const LOCAL_CITIES = ['Paris', 'Marseille', 'Lyon', 'Toulouse', 'Nice', 'Nantes', 'Montpellier', 'Strasbourg', 'Bordeaux', 'Lille', 'Rennes'];
const MOVEMENT_NAMES = ['Colère commune', 'Les Voix d\'en bas', 'Le Cri des ronds-points', 'Mouvement du 1er mars', 'Assez !', 'La Relève citoyenne'];

/** Les candidats que peut diriger un·e directeur·rice de campagne : ceux gérés par l'ordinateur. */
export function directableCandidates(s: GameState) {
  return s.fr.pres.candidates.filter((c) => c.status !== 'retire' && !s.pols[c.polId]?.playerId).sort((a, b) => pollOf(s, b.polId) - pollOf(s, a.polId));
}

function startKpis(s: GameState, role: RoleId, target?: string): Record<string, number> {
  switch (role) {
    case 'directeur': return { poll: target ? pollOf(s, target) : 10, confiance: 55, budget: 3 };
    case 'conseiller_ombre': return { honoraires: 0.2, reputation: 50, risque: 10 };
    case 'syndicaliste': {
      const lb = LOBBIES.find((l) => l.id === target);
      return { mobilisation: 30, credibilite: 55, acquis: 0, adherents: Math.round((lb?.power ?? 50) * 9) };
    }
    case 'patron_presse': return { audience: Math.round(clamp((s.medias[target ?? '']?.reach ?? 45), 20, 80)), credibilite: 60, finances: 5, influence: 40 };
    case 'lobbyiste': return { victoires: 0, reseau: 30, discretion: 70, budget: 4 };
    case 'juge': return { independance: 70, pression: 10, mises: 0 };
    case 'elu_local': return { satisfaction: 55, transports: 40, budget: 120, relEtat: 50 };
    case 'mouvement': return { elan: 60, membres: 5, organisation: 15, image: 50 };
    case 'prefet': return { ordre: 60, confParis: 55, confElus: 50, crises: 0 };
    case 'commission': return { etats: 55, parlement: 50, popularite: 40, crises: 0, directives: 0 };
  }
  return {};
}
function targetLabel(s: GameState, role: RoleId, target?: string): string {
  switch (role) {
    case 'directeur': return target ? s.pols[target]?.name ?? '' : '';
    case 'syndicaliste': return LOBBIES.find((l) => l.id === target)?.name ?? 'ton syndicat';
    case 'patron_presse': return s.medias[target ?? '']?.name ?? 'ton média';
    case 'lobbyiste': return LOBBY_SECTORS.find((x) => x.id === target)?.name ?? 'ton secteur';
    case 'elu_local': return (target ?? 'ville:Lyon').split(':')[1] ?? 'Lyon';
    case 'prefet': return DEPTS.find((d) => d.code === target)?.name ?? 'ton département';
    case 'mouvement': return target && target.length > 2 ? target : R.pick(MOVEMENT_NAMES);
    case 'commission': return 'la Commission européenne';
  }
  return '';
}
function defaultTarget(s: GameState, role: RoleId): string | undefined {
  switch (role) {
    case 'directeur': return directableCandidates(s)[0]?.polId;
    case 'syndicaliste': return 'cgt';
    case 'patron_presse': return Object.values(s.medias).find((m) => m.countryId === '250')?.id;
    case 'lobbyiste': return 'fnsea';
    case 'elu_local': return 'ville:Lyon';
    case 'prefet': return '69';
  }
  return undefined;
}
/** « de Le Monde » → « du Monde », « de CGT » → « de la CGT ». */
function de(l: string) {
  if (/^Le /.test(l)) return 'du ' + l.slice(3);
  if (/^Les /.test(l)) return 'des ' + l.slice(4);
  if (/^(CGT|CFDT|FO)$/.test(l)) return 'de la ' + l;
  return (/^[AEIOUÉÈHaeiouéè]/.test(l) ? 'd\'' : 'de ') + l;
}
const TITLE: Record<string, (l: string, f: boolean) => string> = {
  directeur: (l, f) => `${f ? 'Directrice' : 'Directeur'} de campagne ${de(l)}`,
  conseiller_ombre: (_l, f) => `${f ? 'Conseillère' : 'Conseiller'} en communication`,
  syndicaliste: (l) => `Secrétaire général·e ${de(l)}`,
  patron_presse: (l, f) => `${f ? 'Directrice' : 'Directeur'} ${de(l)}`,
  lobbyiste: (l) => `Représentant·e d'intérêts pour ${l}`,
  juge: () => 'Juge d\'instruction au pôle financier',
  elu_local: (l) => (REGIONS.includes(l) ? `Président·e de la région ${l}` : `Maire ${de(l)}`),
  mouvement: (l) => `Fondateur·rice du mouvement « ${l} »`,
  prefet: (l, f) => `${f ? 'Préfète' : 'Préfet'} ${de(l)}`,
  commission: (_l, f) => `${f ? 'Présidente' : 'Président'} de la Commission européenne`,
};

/** Transforme un joueur en un des nouveaux rôles (à la création ou en cours de carrière : 2B-15). */
export function makeRole(s: GameState, pl: Player, role: RoleId, target0?: string): string {
  const def = ROLE_BY_ID[role];
  if (!def) return 'Rôle inconnu.';
  const me = s.pols[pl.polId];
  const target = target0 || defaultTarget(s, role);
  const label = targetLabel(s, role, target);
  pl.role = role;
  pl.roleState = { id: role, target, label, k: startKpis(s, role, target), since: s.day, clients: [], cases: {} };
  me.role = TITLE[role](label, me.gender === 'F');
  // on ne se présente plus à la présidentielle dans ces métiers
  for (const c of s.fr.pres.candidates) if (c.polId === me.id) c.status = 'retire';
  if (role === 'elu_local') {
    const mandate = REGIONS.includes(label) ? `president_region:${label}` : `maire:${label}`;
    for (const p of Object.values(s.pols)) if (p.id !== me.id) p.mandates = p.mandates.filter((m) => m !== mandate);
    me.mandates = [...me.mandates.filter((m) => !m.startsWith('maire:') && !m.startsWith('president_region:')), mandate];
  }
  if (role === 'directeur' && target) {
    const cp = s.pols[target];
    if (cp) {
      pl.rel = { ...(pl.rel ?? {}), [cp.id]: 45 };
      if (cp.partyId) pl.partyId = cp.partyId;
    }
  }
  if (role === 'syndicaliste' && target) addLobby(s, pl, target, 40);
  const acts = def.acts.map((a) => `• ${a.label} : ${a.desc}`).join('\n');
  const kp = def.kpis.map((k) => k.name).join(', ');
  sendMsg(s, pl, { kind: 'report', from: 'Pouvoir', role: def.name, subject: `${def.emoji} Ton nouveau métier : ${def.name}`, body: `${def.desc}\n\nTes jauges : ${kp}.\n\nTes actions sont dans l'Agenda :\n${acts}`, read: false });
  logPl(s, pl, `Nouveau métier : ${me.role}`);
  return `Te voilà ${me.role.charAt(0).toLowerCase() + me.role.slice(1)}.`;
}

// ---------- les actions de chaque métier ----------
function lead(s: GameState, pl: Player, txt: string, tone: 'pos' | 'neg' | 'neu' = 'neu', cat = 'politique') {
  addNews(s, '250', txt, cat, undefined, tone);
}
function themeName(id?: string) {
  return THEMES.find((t) => t.id === id)?.name ?? 'ce sujet';
}
function topic(s: GameState, id: string | undefined, d: number) {
  if (!id) return;
  const t = (s.fr.topics ??= {});
  t[id] = clamp((t[id] ?? 20) + d, 0, 100);
}
function tension(s: GameState, d: number) {
  const g = s.govs['250'];
  if (!g) return;
  g.mods ??= { growth: 0, unemployment: 0, deficit: 0, tension: 30 };
  g.mods.tension = clamp(g.mods.tension + d, 0, 100);
}
const tensionOf = (s: GameState) => s.govs['250']?.mods?.tension ?? 30;

export function roleAct(s: GameState, pl: Player, act: string, target?: string): { ok: boolean; text: string } {
  const st = pl.roleState;
  const def = st && ROLE_BY_ID[st.id];
  const a = def?.acts.find((x) => x.id === act);
  if (!st || !def || !a) return { ok: false, text: 'Cette action n\'existe pas dans ton métier.' };
  if (a.target && !target) return { ok: false, text: 'Choisis une cible.' };
  if (pl.creneaux < a.cost) return { ok: false, text: 'Plus de créneaux cette semaine. Appuie sur Continuer.' };
  pl.creneaux -= a.cost;
  bump(pl, 'act_' + act);
  const me = s.pols[pl.polId];
  me.fatigue = clamp(me.fatigue + a.cost * 3, 0, 100);
  const text = run(s, pl, act, target);
  return { ok: true, text };
}

function run(s: GameState, pl: Player, act: string, target?: string): string {
  const st = pl.roleState!;
  const me = s.pols[pl.polId];
  const p = target ? s.pols[target] : undefined;
  const K = (k: string) => kpi(pl, k);
  const add = (k: string, d: number) => addKpi(pl, k, d);
  switch (act) {
    // ===== 2B-03 directeur·rice de campagne =====
    case 'dir_meeting':
    case 'dir_ligne':
    case 'dir_debat':
    case 'dir_recadrer':
    case 'dir_fonds': {
      const cp = s.pols[st.target ?? ''];
      const cand = cp ? candidacyOf(s, cp.id) : undefined;
      if (!cp || !cand || cand.status === 'retire') return 'Tu n\'as plus de candidat à faire élire.';
      // l'IA suit ton conseil… ou pas, selon sa confiance en toi
      const follows = R.chance(clamp(0.25 + K('confiance') / 130, 0.15, 0.95));
      if (act === 'dir_fonds') {
        const g = Math.round(R.range(0.2, 0.6) * 100) / 100;
        add('budget', g);
        return `Dîner de donateurs réussi : +${String(g).replace('.', ',')} M€ dans les caisses de la campagne.`;
      }
      if (act === 'dir_recadrer') {
        add('confiance', -6);
        nudge(cp, { cred: 2, symp: 0.5 });
        pl.flags.recadre = s.day + 30;
        return `Tu recadres ${cp.name} : plus de petites phrases improvisées pendant un mois. Il·elle t'en veut un peu.`;
      }
      if (act === 'dir_debat') {
        if (!follows) { add('confiance', -1); return `${cp.name} trouve que ça ne sert à rien de répéter. La séance est écourtée.`; }
        cp.stats.eloquence = clamp(cp.stats.eloquence + 1.5, 0, 99);
        cp.stats.competence = clamp(cp.stats.competence + 1, 0, 99);
        return `Séance de préparation intense avec ${cp.name}. Il·elle sera plus solide au prochain débat.`;
      }
      if (act === 'dir_meeting') {
        if (K('budget') < 0.2) return 'Plus assez d\'argent dans la campagne pour un grand meeting. Lève des fonds d\'abord.';
        add('budget', -0.2);
        if (!follows) {
          cand.momentum += 0.004;
          add('confiance', -2);
          return `${cp.name} préfère un plateau télé à ton meeting. Effet modeste.`;
        }
        cand.momentum += 0.025;
        cand.enthusiasm = clamp((cand.enthusiasm ?? 50) + 4, 0, 100);
        nudge(cp, { noto: 1.5, symp: 1 });
        add('confiance', 3);
        lead(s, pl, `Grand meeting de ${cp.name} : la campagne prend de l'élan`, 'pos', 'campagne');
        return `Le meeting est une réussite : ${cp.name} te remercie publiquement.`;
      }
      // dir_ligne
      if (!follows) {
        add('confiance', -3);
        return `${cp.name} refuse de faire campagne sur « ${themeName(target)} ». « C'est moi le candidat. »`;
      }
      topic(s, target, 6);
      cand.momentum += 0.012;
      add('confiance', 1);
      return `${cp.name} martèle ton thème : « ${themeName(target)} ». Le sujet monte dans la campagne.`;
    }
    // ===== 2B-04 conseiller·ère de l'ombre =====
    case 'co_client': {
      if (!p) return 'Choisis une personnalité.';
      const cl = (st.clients ??= []);
      if (cl.includes(p.id)) return `${p.name} est déjà ton client.`;
      if (cl.length >= 4) return 'Tu as déjà quatre clients : tu ne peux pas en suivre plus.';
      if (!R.chance(clamp(0.3 + K('reputation') / 150, 0.1, 0.9))) return `${p.name} décline ton offre de services.`;
      const rivals = cl.filter((id) => s.pols[id]?.partyId !== p.partyId);
      cl.push(p.id);
      add('risque', 6 + rivals.length * 8);
      addRel(s, pl, p.id, 10, 'Ton client');
      return `${p.name} devient ton client.${rivals.length ? ' Attention : tu travailles désormais pour des camps rivaux. Le risque de conflit d\'intérêts monte.' : ''}`;
    }
    case 'co_mission': {
      if (!p || !st.clients?.includes(p.id)) return 'Choisis un de tes clients.';
      const good = R.chance(0.45 + K('reputation') / 200 + me.stats.charisme / 400);
      nudge(p, good ? { symp: 2, cred: 1.5 } : { symp: -0.5 });
      add('honoraires', Math.round(R.range(0.08, 0.2) * 100) / 100);
      add('reputation', good ? 3 : -2);
      const c = candidacyOf(s, p.id);
      if (c && good) c.momentum += 0.01;
      return good ? `Ta stratégie pour ${p.name} fonctionne : bonnes images, bons sondages. Honoraires encaissés.` : `Ta mission pour ${p.name} tombe à plat. Tu factures quand même.`;
    }
    case 'co_lacher': {
      if (!p || !st.clients?.includes(p.id)) return 'Choisis un de tes clients.';
      st.clients = st.clients.filter((id) => id !== p.id);
      add('risque', -12);
      addRel(s, pl, p.id, -15, 'Tu l\'as lâché·e');
      return `Tu laisses tomber ${p.name}. Moins de risques… et un ennemi de plus.`;
    }
    case 'co_fuite': {
      if (!p || !st.clients?.includes(p.id)) return 'Choisis le client qui profitera de la fuite.';
      const victim = s.fr.pres.candidates.filter((c) => c.status !== 'retire' && c.polId !== p.id && !st.clients?.includes(c.polId)).sort((a, b) => pollOf(s, b.polId) - pollOf(s, a.polId))[0];
      add('risque', 15);
      if (R.chance(K('risque') / 220)) {
        add('reputation', -25);
        st.clients = st.clients!.filter(() => R.chance(0.5));
        lead(s, pl, `Conflit d'intérêts : ${me.name}, communicant·e de l'ombre, pris·e la main dans le sac`, 'neg', 'scandale');
        return 'La fuite remonte jusqu\'à toi. Scandale : la moitié de tes clients te lâchent.';
      }
      if (victim) {
        nudge(s.pols[victim.polId], { symp: -3, cred: -2 });
        add('honoraires', 0.25);
        return `L'information fuite dans la presse : ${s.pols[victim.polId].name} est en difficulté, ${p.name} en profite.`;
      }
      return 'La fuite ne fait pas grand bruit.';
    }
    // ===== 2B-05 chef·fe syndical·e =====
    case 'sy_manif': {
      const unite = (pl.flags.unite ?? 0) > s.day ? 1.5 : 1;
      const gain = R.range(6, 14) * unite;
      add('mobilisation', gain);
      tension(s, 5 * unite);
      const n = Math.round((K('mobilisation') * 12000 + K('adherents') * 120) * R.range(0.7, 1.3));
      if (R.chance(K('mobilisation') > 70 ? 0.22 : 0.08)) {
        add('credibilite', -6);
        lead(s, pl, `Manifestation : ${n.toLocaleString('fr-FR')} personnes, des débordements en fin de cortège`, 'neg', 'social');
        return `${n.toLocaleString('fr-FR')} manifestants… mais des casseurs volent la vedette. Ta crédibilité en prend un coup.`;
      }
      add('credibilite', 2);
      lead(s, pl, `${st.label} : ${n.toLocaleString('fr-FR')} manifestants dans toute la France`, 'neu', 'social');
      return `${n.toLocaleString('fr-FR')} personnes dans la rue. Le gouvernement est sous pression.`;
    }
    case 'sy_greve': {
      const unite = (pl.flags.unite ?? 0) > s.day ? 1.4 : 1;
      add('mobilisation', R.range(10, 18) * unite);
      tension(s, 10 * unite);
      const g = s.govs['250'];
      if (g?.mods) g.mods.growth -= 0.04;
      add('adherents', R.chance(0.5) ? 8 : -6);
      if (K('mobilisation') > 65 && s.day - (pl.flags.acquisDay ?? -99) > 60 && R.chance(0.35 * unite)) {
        pl.flags.acquisDay = s.day;
        add('acquis', 1);
        add('credibilite', 6);
        add('mobilisation', -15);
        bump(pl, 'acquis');
        lead(s, pl, `Le gouvernement cède face à la grève menée par ${st.label}`, 'neu', 'social');
        return 'Victoire : le gouvernement cède sur vos revendications ! Un acquis de plus.';
      }
      add('credibilite', tensionOf(s) > 75 ? -4 : 1);
      return `La grève paralyse une partie du pays. Les grévistes perdent des journées de salaire ; il faudra que ça paie.`;
    }
    case 'sy_negocier': {
      if (s.day - (pl.flags.negoDay ?? -99) < 28) { pl.creneaux += 1; return 'Le ministre ne te recevra pas avant quelques semaines : la dernière négociation est trop récente.'; }
      pl.flags.negoDay = s.day;
      openNego(s, pl, 'syndicaliste', 'Le gouvernement', 'les salaires et les conditions de travail', undefined, clamp(Math.round(75 - K('mobilisation') / 2 + R.int(-8, 8)), 15, 90));
      return 'Le ministre du Travail te reçoit. Ta négociation t\'attend dans la boîte de réception : plus la mobilisation est haute, plus le gouvernement est prêt à céder.';
    }
    case 'sy_unite': {
      if (R.chance(clamp(0.25 + K('credibilite') / 150, 0.1, 0.85))) {
        pl.flags.unite = s.day + 60;
        lead(s, pl, 'Front syndical uni : les grandes centrales défilent ensemble', 'neu', 'social');
        return 'Les autres syndicats acceptent de marcher avec toi pendant deux mois. Tout pèse plus lourd.';
      }
      return 'Les autres syndicats préfèrent faire bande à part.';
    }
    case 'sy_tenir': {
      add('mobilisation', -3);
      add('credibilite', 4);
      pl.flags.radical = Math.max(0, (pl.flags.radical ?? 0) - 1);
      return 'Assemblées générales, tournée des sections : ta base te suit, sans se radicaliser.';
    }
    // ===== 2B-06 patron·ne de presse =====
    case 'pp_une_scandale': {
      if (!p) return 'Choisis une personnalité.';
      add('audience', R.range(5, 10));
      add('credibilite', -5);
      add('influence', 3);
      nudge(p, { symp: -3, cred: -1.5 });
      grudge(s, pl, p.id, 20, 'ta une');
      lead(s, pl, `« L'affaire ${p.name} » : la une de ${st.label} fait réagir`, 'neg', 'media');
      if (R.chance(0.2)) {
        add('finances', -0.8);
        return `Ta une sur ${p.name} se vend très bien… mais ses avocats attaquent : un procès coûteux en vue.`;
      }
      return `Ta une sur ${p.name} se vend très bien. Les autres médias reprennent.`;
    }
    case 'pp_une_fond': {
      add('audience', R.range(-2, 3));
      add('credibilite', 6);
      add('influence', 2);
      return 'Ta grande enquête de fond est saluée par la profession. L\'audience suit à peine.';
    }
    case 'pp_une_people': {
      add('audience', R.range(7, 12));
      add('credibilite', -8);
      const v = R.pick(Object.values(s.pols).filter((q) => q.alive && q.countryId === '250' && q.notoriete > 60));
      if (v) nudge(v, { symp: -1.5 });
      return `Les photos volées de ${v?.name ?? 'un ministre'} en vacances s'arrachent. Ta rédaction grince des dents.`;
    }
    case 'pp_recruter': {
      if (K('finances') < 1) return 'Tu n\'as pas les moyens de recruter une grande signature.';
      add('finances', -1);
      add('credibilite', 5);
      add('audience', 2);
      return 'Tu débauches une grande plume chez un concurrent. Ta rédaction gagne en prestige.';
    }
    case 'pp_pub': {
      add('finances', R.range(0.8, 1.4));
      add('credibilite', -4);
      return 'Plus de pages de publicité, plus de partenariats. Les comptes respirent, les lecteurs râlent.';
    }
    // ===== 2B-07 lobbyiste =====
    case 'lo_dejeuner': {
      if (!p) return 'Choisis une personnalité.';
      addRel(s, pl, p.id, 6, 'Un déjeuner');
      favor(pl, p.id, -1);
      add('reseau', 4);
      add('discretion', -2);
      add('budget', -0.05);
      return `Déjeuner avec ${p.name} dans un bon restaurant. Tu repars avec une oreille attentive… et un service à rendre.`;
    }
    case 'lo_etude': {
      if (K('budget') < 0.3) return 'Ton client n\'a plus de budget pour une étude.';
      add('budget', -0.3);
      const sec = LOBBY_SECTORS.find((x) => x.id === st.target);
      topic(s, sec?.theme, 8);
      add('reseau', 2);
      return `Ton étude sur ${sec?.name ?? 'ton secteur'} est reprise partout. Le sujet monte dans l'opinion.`;
    }
    case 'lo_pousser':
    case 'lo_bloquer': {
      const law = LAW_BY_ID[target ?? ''];
      if (!law) return 'Choisis une loi.';
      if (act === 'lo_pousser') st.push = law.id;
      else st.block = law.id;
      add('discretion', -3);
      return act === 'lo_pousser' ? `Tu fais le siège des cabinets ministériels pour « ${law.name} ». Si ton réseau est solide, le gouvernement pourrait la mettre à l'agenda.` : `Tu mobilises tes contacts contre « ${law.name} ». Si le gouvernement s'en saisit, tes amis pourraient la faire retirer.`;
    }
    case 'lo_pantoufle': {
      if (K('budget') < 0.5) return 'Pas assez de budget pour recruter un ancien ministre.';
      add('budget', -0.5);
      add('reseau', 15);
      add('discretion', -15);
      if (R.chance(0.3)) lead(s, pl, 'Pantouflage : un ancien ministre rejoint un cabinet de lobbying', 'neg', 'politique');
      return 'Un ancien ministre rejoint ton cabinet : son carnet d\'adresses t\'ouvre toutes les portes. Les journalistes froncent les sourcils.';
    }
    // ===== 2B-08 juge d'instruction =====
    case 'ju_ouvrir': {
      if (!p) return 'Choisis une personnalité.';
      const cs = (st.cases ??= {});
      if (cs[p.id] !== undefined) return `Tu as déjà un dossier sur l'entourage de ${p.name}.`;
      cs[p.id] = 10;
      if (p.notoriete > 60) add('pression', 6);
      lead(s, pl, `Une information judiciaire est ouverte visant l'entourage de ${p.name} (fiction)`, 'neg', 'justice');
      return `Information judiciaire ouverte. Le dossier sur l'entourage de ${p.name} commence. (Tout est fictif.)`;
    }
    case 'ju_perquisition':
    case 'ju_auditionner': {
      if (!p || st.cases?.[p.id] === undefined) return 'Ouvre d\'abord un dossier sur cette personnalité.';
      const other = s.players.find((o) => o.polId === p.id);
      const hasSomething = !!s.aiSecrets?.[p.id] || p.skeletons.some((k) => !k.exposed) || !!other?.secrets?.some((k) => k.stage !== 'clos' && !k.gris);
      const g = act === 'ju_perquisition' ? R.range(15, 30) + (hasSomething ? 12 : 0) : R.range(8, 16) + (hasSomething ? 5 : 0);
      st.cases![p.id] = clamp(st.cases![p.id] + g, 0, 100);
      if (act === 'ju_perquisition') {
        add('pression', 8);
        lead(s, pl, `Perquisition au siège d'un proche de ${p.name}`, 'neg', 'justice');
        if (other) sendMsg(s, other, { kind: 'info', from: other.staff.conseiller, role: 'Ton avocat', subject: 'Perquisition chez un de tes proches', body: `${me.name}, juge d'instruction, fait perquisitionner chez un de tes proches. Prépare-toi.`, read: false });
      }
      return `Le dossier avance : ${Math.round(st.cases![p.id])}/100.${hasSomething ? ' Il y a vraiment quelque chose.' : ' Pour l\'instant, rien de solide.'}`;
    }
    case 'ju_mise_en_examen': {
      if (!p || st.cases?.[p.id] === undefined) return 'Ouvre d\'abord un dossier.';
      const v = st.cases![p.id];
      if (v < 70) {
        add('independance', -8);
        add('pression', 10);
        if (R.chance(0.5)) delete st.cases![p.id];
        lead(s, pl, `Mise en examen contestée : la défense de ${p.name} dénonce un dossier vide`, 'neu', 'justice');
        return 'Ton dossier était trop fragile. La défense le démolit ; ta hiérarchie s\'inquiète.';
      }
      add('mises', 1);
      bump(pl, 'mises');
      delete st.cases![p.id];
      nudge(p, { cred: -6, symp: -4 });
      const other = s.players.find((o) => o.polId === p.id);
      const sec = other?.secrets?.find((k) => k.stage === 'cache' || k.stage === 'article');
      if (sec && other) { sec.stage = 'enquete'; schedule(s, other, 'secret_enquete', 1, { sec: sec.id }); } else if (s.aiSecrets?.[p.id]) breakAiSecret(s, p.id, 'franceinfo');
      const k = candidacyOf(s, p.id);
      if (k) k.momentum -= 0.03;
      lead(s, pl, `${p.name} mis·e en examen (fiction)`, 'neg', 'justice');
      return `Mise en examen de ${p.name}. Le pays entier en parle.`;
    }
    case 'ju_resister': {
      add('pression', -8);
      add('independance', 4);
      return 'Tu fais savoir, par un communiqué sobre, que tu ne lâcheras rien. Le Conseil supérieur de la magistrature te soutient.';
    }
    // ===== 2B-11 maire de grande ville ou président·e de région =====
    case 'el_transport': {
      if (K('budget') < 25) return 'Pas assez de budget pour ce chantier.';
      add('budget', -25);
      add('transports', 4);
      add('satisfaction', -2);
      pl.flags.trams = (pl.flags.trams ?? 0) + 1;
      schedule(s, pl, 'r2_tram__elu_local', 240, {});
      return 'Les travaux du nouveau tramway commencent. Pendant des mois, ce sera le chaos… puis l\'inauguration.';
    }
    case 'el_projet': {
      if (K('budget') < 15) return 'Pas assez de budget.';
      add('budget', -15);
      add('satisfaction', R.range(2, 6));
      const what = R.pick(['une école', 'une piscine', 'un éco-quartier', 'une médiathèque', 'un parc']);
      return `Tu lances ${what}. Les habitants aiment voir les choses bouger.`;
    }
    case 'el_impots': {
      add('budget', 30);
      add('satisfaction', -6);
      return 'Les impôts locaux augmentent. Le budget respire ; l\'opposition municipale crie au matraquage.';
    }
    case 'el_securite': {
      add('budget', -5);
      add('satisfaction', R.chance(0.6) ? 3 : -1);
      add('relEtat', 2);
      return 'Plus de policiers municipaux et de caméras. Certains habitants sont rassurés, d\'autres inquiets.';
    }
    case 'el_etat': {
      if (R.chance(clamp(0.2 + K('relEtat') / 140, 0.1, 0.85))) {
        add('budget', 20);
        add('relEtat', -4);
        lead(s, pl, `${st.label} obtient une rallonge de l'État`, 'pos', 'politique');
        return 'Paris cède : une rallonge de 20 M€ pour ton territoire.';
      }
      add('relEtat', -10);
      add('satisfaction', 2);
      return 'Le gouvernement refuse. Tu dénonces « le mépris de Paris » : les habitants apprécient, le préfet beaucoup moins.';
    }
    // ===== 2B-12 leader d'un mouvement citoyen =====
    case 'mv_rassemblement': {
      add('elan', R.range(6, 12));
      add('membres', R.range(2, 6));
      tension(s, 3);
      if (R.chance(0.15)) {
        add('image', -8);
        lead(s, pl, `Rassemblement de « ${st.label} » : des heurts avec la police`, 'neg', 'social');
        return 'Le rassemblement est massif… mais des heurts éclatent. Les images tournent en boucle.';
      }
      add('image', 2);
      lead(s, pl, `« ${st.label} » : des milliers de personnes réunies place de la République`, 'neu', 'social');
      return 'Énorme rassemblement : le mouvement grossit.';
    }
    case 'mv_reseaux': {
      if (R.chance(0.3 + me.stats.charisme / 300)) {
        add('elan', 15);
        add('membres', 4);
        me.notoriete = clamp(me.notoriete + 3, 0, 100);
        return 'Ta vidéo devient virale : des millions de vues en une nuit !';
      }
      add('elan', 3);
      return 'Ta campagne sur les réseaux tourne bien, sans exploser.';
    }
    case 'mv_structurer': {
      add('organisation', R.range(9, 14));
      add('elan', -3);
      return 'Coordinateurs locaux, cotisations, une charte : le mouvement devient solide, mais moins spontané.';
    }
    case 'mv_porte_parole': {
      if (R.chance(0.2 + (50 - me.stats.eloquence) / 200)) {
        add('image', -6);
        return 'Ton passage télé tourne mal : une phrase maladroite est reprise partout.';
      }
      add('image', 5);
      me.notoriete = clamp(me.notoriete + 2, 0, 100);
      return 'Tu passes bien à la télé : calme, clair, convaincant.';
    }
    case 'mv_parti': {
      if (K('organisation') < 60 || K('membres') < 30) return `Pas encore : il faut 60 d'organisation (tu as ${Math.round(K('organisation'))}) et 30 000 membres (tu en as ${Math.round(K('membres'))} 000).`;
      return movementToParty(s, pl);
    }
    // ===== 2B-13 préfet·e =====
    case 'pf_elus': add('confElus', 6); add('confParis', -1); return 'Les maires du département se sentent enfin écoutés.';
    case 'pf_securite': add('ordre', 8); add('confElus', -3); return 'Renforts de gendarmes et de CRS : l\'ordre revient, certains élus tiquent.';
    case 'pf_appliquer': add('confParis', 6); add('confElus', -5); return 'Tu appliques les consignes du ministère à la lettre. Paris est content, les élus beaucoup moins.';
    case 'pf_adapter': add('confElus', 6); add('confParis', -4); return 'Tu adaptes les consignes au terrain. Les élus apprécient ; le ministère surveille.';
    case 'pf_terrain': add('ordre', 3); add('confElus', 2); return 'Tu vas au contact : agriculteurs, commerçants, pompiers. Ta présence rassure.';
    // ===== 2B-14 Commission européenne =====
    case 'ce_directive': {
      if (s.day - (pl.flags.directiveDay ?? -99) < 30) { pl.creneaux += 1; return 'Le Parlement européen examine encore ta dernière directive. Attends un peu.'; }
      pl.flags.directiveDay = s.day;
      const ok = R.chance(clamp(0.15 + K('parlement') / 120, 0.1, 0.9));
      if (ok) {
        add('directives', 1);
        add('popularite', 3);
        add('parlement', -2);
        lead(s, pl, `Le Parlement européen adopte la directive sur ${themeName(target).toLowerCase()}`, 'neu', 'international');
        return `Ta directive sur « ${themeName(target)} » est adoptée par le Parlement européen. Elle s'appliquera dans les 27 pays.`;
      }
      add('parlement', -5);
      return `Le Parlement européen rejette ta directive sur « ${themeName(target)} ». Les eurodéputés se sentent mal consultés.`;
    }
    case 'ce_negocier': {
      if (s.day - (pl.flags.negoDay ?? -99) < 21) { pl.creneaux += 1; return 'Le prochain sommet européen n\'est pas encore convoqué.'; }
      pl.flags.negoDay = s.day;
      const issue = R.pick(['le budget européen', 'l\'énergie', 'la défense commune', 'les migrations', 'les normes agricoles']);
      openNego(s, pl, 'commission', 'Les 27 États membres', issue, undefined, clamp(Math.round(70 - K('etats') / 3 + R.int(-8, 8)), 15, 90));
      return `Sommet européen sur ${issue}. Ta négociation t'attend dans la boîte de réception.`;
    }
    case 'ce_discours': add('parlement', 4); add('popularite', 2); return 'Ton discours sur l\'état de l\'Union est salué. Les eurodéputés t\'applaudissent… presque tous.';
    case 'ce_crise': {
      if (s.day - (pl.flags.criseDay ?? -99) < 14) { pl.creneaux += 1; return 'Pas de nouvelle crise à traiter cette semaine.'; }
      pl.flags.criseDay = s.day;
      if (R.chance(clamp(0.25 + K('etats') / 130, 0.15, 0.9))) {
        add('crises', 1);
        add('popularite', 4);
        return 'Tu arraches un accord d\'urgence à 27 : la crise est contenue.';
      }
      add('etats', -4);
      return 'Les pays se divisent : ta réponse à la crise arrive trop tard.';
    }
  }
  return '';
}

// ---------- négociations propres aux rôles ----------
NEGO_OUTCOMES.syndicaliste = (x, offer) => {
  if (offer < 0) { addKpi(x.pl, 'mobilisation', 8); addKpi(x.pl, 'credibilite', -3); return 'Échec : ta base réclame la grève.'; }
  const gain = (100 - offer) / 100;
  addKpi(x.pl, 'acquis', 1);
  addKpi(x.pl, 'credibilite', 2 + gain * 10);
  addKpi(x.pl, 'mobilisation', -10);
  bump(x.pl, 'acquis');
  return gain > 0.4 ? 'Gros acquis pour les salariés : ta base exulte.' : 'Un acquis modeste : ta base est mitigée.';
};
NEGO_OUTCOMES.commission = (x, offer) => {
  if (offer < 0) { addKpi(x.pl, 'etats', -6); return 'Le sommet échoue. L\'Europe affiche ses divisions.'; }
  const gain = (100 - offer) / 100;
  addKpi(x.pl, 'etats', 2 + gain * 8);
  addKpi(x.pl, 'crises', 1);
  addKpi(x.pl, 'popularite', 2);
  return 'Accord à 27 au petit matin : les capitales saluent ton travail.';
};

/** 2B-12 : le mouvement devient un parti, et son leader un·e politique. */
function movementToParty(s: GameState, pl: Player): string {
  const st = pl.roleState!;
  const me = s.pols[pl.polId];
  const c = s.countries['250'];
  const id = `250_mouv_${pl.id}`;
  const np: Party = {
    id, countryId: '250', name: st.label ?? 'Le Mouvement', short: (st.label ?? 'MVT').split(/\s+/).map((w) => w[0]).join('').toUpperCase().slice(0, 4), color: '#f97316', ideo: { ...me.ideo },
    members: Math.round(kpi(pl, 'membres') * 1000), treasury: 0.4, elus: 2, family: 'joueur', created: true, slogan: 'La colère devient un projet', program: [], cohesion: 75, leaderId: me.id,
  } as Party;
  s.parties[id] = np;
  if (!c.parties.includes(id)) c.parties.push(id);
  me.partyId = id;
  pl.partyId = id;
  me.role = `Président·e de ${np.short}`;
  me.notoriete = clamp(me.notoriete + 10, 0, 100);
  pl.role = 'politique';
  pl.flags.ancienMouvement = 1;
  unlock(s, pl, 'mouvement_parti');
  addNews(s, '250', `« ${np.name} » devient un parti politique`, 'politique', 'Le Monde', 'neu');
  return `« ${np.name} » est maintenant un parti ! Te voilà politique, avec ${np.members.toLocaleString('fr-FR')} adhérents. Tu peux te présenter aux élections.`;
}

// ---------- chaque jour ----------
export function roles2Daily(s: GameState) {
  for (const pl of s.players) {
    if (pl.gameOver || !isNewRole(pl) || !pl.roleState) continue;
    const st = pl.roleState;
    const monday = s.day % 7 === 1;
    const K = (k: string) => kpi(pl, k);
    const add = (k: string, d: number) => addKpi(pl, k, d);
    switch (st.id) {
      case 'directeur': {
        const cp = s.pols[st.target ?? ''];
        const cand = cp ? candidacyOf(s, cp.id) : undefined;
        if (cp) st.k.poll = Math.round(pollOf(s, cp.id) * 10) / 10;
        const P = s.fr.pres;
        if (P.winner && !pl.flags.dirFin) {
          pl.flags.dirFin = 1;
          const won = P.winner === cp?.id;
          if (won) { pl.score += 500; unlock(s, pl, 'directeur_victoire'); }
          sendMsg(s, pl, { kind: 'report', from: 'Pouvoir', role: 'Fin de campagne', subject: won ? `🎉 ${cp?.name} est élu·e : tu as gagné !` : `${cp?.name ?? 'Ton candidat'} a perdu`, body: won ? 'Ta campagne entre dans l\'histoire. Le nouveau chef de l\'État te garde comme conseiller·ère de l\'ombre.' : 'La défaite est rude. Tu te reconvertis comme conseiller·ère de l\'ombre : les clients ne manquent pas.', read: false });
          makeRole(s, pl, 'conseiller_ombre');
          if (won && cp) (pl.roleState!.clients ??= []).push(cp.id);
          break;
        }
        if (!cand || cand.status === 'retire') {
          if (!pl.flags.dirFin) {
            pl.flags.dirFin = 1;
            sendMsg(s, pl, { kind: 'report', from: 'Pouvoir', role: 'Fin de campagne', subject: 'Ton candidat abandonne', body: 'Ton candidat se retire de la course. Tu deviens conseiller·ère de l\'ombre.', read: false });
            makeRole(s, pl, 'conseiller_ombre');
          }
          break;
        }
        if (monday) {
          add('budget', -0.08);
          if (K('budget') <= 0) cand.momentum -= 0.01;
          add('confiance', K('poll') > (pl.flags.lastPoll ?? 0) ? 1 : -0.5);
          pl.flags.lastPoll = K('poll');
          if (K('confiance') < 15 && R.chance(0.3)) {
            sendMsg(s, pl, { kind: 'report', from: cp.name, role: 'Ton candidat', subject: 'Tu es viré·e', body: `${cp.name} ne te fait plus confiance et te remercie. Tu deviens conseiller·ère de l'ombre.`, read: false });
            pl.flags.dirFin = 1;
            makeRole(s, pl, 'conseiller_ombre');
            break;
          }
        }
        pl.score = Math.round(K('poll') * 12 + K('confiance') + (pl.achievements?.directeur_victoire !== undefined ? 500 : 0));
        break;
      }
      case 'conseiller_ombre': {
        if (monday) {
          const cl = st.clients ?? [];
          add('honoraires', cl.length * 0.04);
          const parties = new Set(cl.map((id) => s.pols[id]?.partyId));
          add('risque', parties.size > 1 ? parties.size : -1);
          if (K('risque') >= 80 && R.chance(0.25)) schedule(s, pl, 'r2_conflit__conseiller_ombre', 0, {});
        }
        pl.score = Math.round(K('honoraires') * 20 + K('reputation') + (st.clients?.length ?? 0) * 10);
        break;
      }
      case 'syndicaliste': {
        if (monday) {
          add('mobilisation', -2);
          add('adherents', Math.round((K('mobilisation') - 40) / 8));
          if (K('mobilisation') > 80) pl.flags.radical = (pl.flags.radical ?? 0) + 1;
          if ((pl.flags.radical ?? 0) >= 3 && R.chance(0.4)) { pl.flags.radical = 0; schedule(s, pl, 'r2_sauvage__syndicaliste', 0, {}); }
        }
        pl.score = Math.round(K('acquis') * 40 + K('credibilite') + K('adherents') / 10);
        break;
      }
      case 'patron_presse': {
        if (monday) {
          add('finances', (K('audience') - 45) / 40 - 0.2);
          add('audience', -1);
          if (K('finances') <= 0 && !pl.flags.faillite) { pl.flags.faillite = 1; schedule(s, pl, 'r2_rachat__patron_presse', 0, {}); }
          if (K('finances') > 1) pl.flags.faillite = 0;
        }
        pl.score = Math.round(K('audience') + K('credibilite') + K('influence') + K('finances') * 3);
        break;
      }
      case 'lobbyiste': {
        if (monday) {
          add('discretion', 1);
          add('budget', 0.05);
          if (K('discretion') < 25 && R.chance(0.3)) schedule(s, pl, 'r2_registre__lobbyiste', 0, {});
        }
        pl.score = Math.round(K('victoires') * 50 + K('reseau') + K('discretion') / 2);
        break;
      }
      case 'juge': {
        if (monday) {
          add('pression', -1);
          if (K('pression') > 60 && R.chance(0.35)) schedule(s, pl, 'r2_dessaisir__juge', 0, {});
        }
        pl.score = Math.round(K('mises') * 40 + K('independance') - K('pression') / 2);
        break;
      }
      case 'elu_local': {
        if (monday) {
          add('budget', 2.5);
          add('satisfaction', (K('transports') / 2 + 25 - K('satisfaction')) / 30);
          if (K('budget') < 0) add('satisfaction', -2);
        }
        pl.score = Math.round(K('satisfaction') + K('transports') / 2 + K('relEtat') / 2 + K('budget') / 10);
        break;
      }
      case 'mouvement': {
        if (monday) {
          add('elan', -2.5 + K('organisation') / 40);
          add('membres', K('elan') / 25);
          if (K('elan') <= 3 && !pl.gameOver) {
            pl.gameOver = { reason: `Le mouvement « ${st.label} » s'est essoufflé.`, day: s.day };
            sendMsg(s, pl, { kind: 'report', from: 'Pouvoir', role: 'Fin du mouvement', subject: 'Ton mouvement s\'éteint', body: 'Plus personne ne vient aux rassemblements. Il fallait structurer le mouvement à temps.', read: false });
          }
        }
        pl.score = Math.round(K('elan') + K('membres') + K('organisation') + K('image') / 2);
        break;
      }
      case 'prefet': {
        if (monday) {
          add('ordre', -(tensionOf(s) - 40) / 40);
          if (R.chance(0.25)) schedule(s, pl, R.pick(['r2_crise__prefet', 'r2_ordre__prefet']), 0, {});
          if (K('confParis') < 15 && !pl.flags.mute) {
            pl.flags.mute = 1;
            sendMsg(s, pl, { kind: 'report', from: 'Ministère de l\'Intérieur', role: 'Conseil des ministres', subject: 'Tu es muté·e', body: 'Le gouvernement te retire ton poste et te nomme dans un autre département, plus calme. Il faudra regagner la confiance de Paris.', read: false });
            const d = R.pick(DEPTS);
            st.target = d.code;
            st.label = d.name;
            st.k.confParis = 40;
            st.k.confElus = 45;
            s.pols[pl.polId].role = TITLE.prefet(d.name, s.pols[pl.polId].gender === 'F');
          }
          if (K('confParis') >= 20) pl.flags.mute = 0;
        }
        pl.score = Math.round(K('crises') * 20 + K('ordre') + K('confParis') / 2 + K('confElus') / 2);
        break;
      }
      case 'commission': {
        if (monday) {
          add('parlement', -0.5);
          if (K('parlement') < 25 && R.chance(0.3)) schedule(s, pl, 'r2_censure__commission', 0, {});
        }
        pl.score = Math.round(K('directives') * 30 + K('crises') * 20 + K('etats') + K('parlement') + K('popularite'));
        break;
      }
    }
  }
}

/** Le lobbyiste pèse sur le gouvernement géré par l'ordinateur (appelé avant qu'il choisisse sa loi du mois). */
export function lobbyPick(s: GameState, pool: { id: string }[]): { pick?: string; removed: Set<string> } {
  const removed = new Set<string>();
  let pick: string | undefined;
  for (const pl of s.players) {
    const st = pl.roleState;
    if (pl.role !== 'lobbyiste' || !st || pl.gameOver) continue;
    if (st.block && R.chance(0.3 + kpi(pl, 'reseau') / 150)) removed.add(st.block);
    if (st.push && pool.some((l) => l.id === st.push) && R.chance(0.2 + kpi(pl, 'reseau') / 180)) pick = st.push;
  }
  return { pick, removed };
}
/** Une loi adoptée par le gouvernement : victoire ou défaite pour les lobbyistes. */
export function lobbyOnLaw(s: GameState, lawId: string, adopted: boolean) {
  for (const pl of s.players) {
    const st = pl.roleState;
    if (pl.role !== 'lobbyiste' || !st) continue;
    if (st.push === lawId && adopted) {
      addKpi(pl, 'victoires', 1);
      bump(pl, 'victoires');
      st.push = undefined;
      sendMsg(s, pl, { kind: 'info', from: 'Ton client', role: LOBBY_SECTORS.find((x) => x.id === st.target)?.name ?? 'Ton client', subject: `Victoire : « ${LAW_BY_ID[lawId]?.name} » est adoptée`, body: 'Ton client est ravi. Personne ne saura jamais à quel point tu y es pour quelque chose.', read: false });
    }
    if (st.block === lawId && adopted) {
      addKpi(pl, 'reseau', -6);
      sendMsg(s, pl, { kind: 'info', from: 'Ton client', role: 'Déception', subject: `« ${LAW_BY_ID[lawId]?.name} » est passée malgré toi`, body: 'Ton client se demande à quoi tu sers.', read: false });
    }
  }
}
/** Une loi que le lobbyiste a fait retirer compte comme une victoire. */
export function lobbyBlocked(s: GameState, lawId: string) {
  for (const pl of s.players) {
    if (pl.role !== 'lobbyiste' || pl.roleState?.block !== lawId) continue;
    addKpi(pl, 'victoires', 1);
    pl.roleState.block = undefined;
    sendMsg(s, pl, { kind: 'info', from: 'Ton client', role: 'Victoire discrète', subject: `« ${LAW_BY_ID[lawId]?.name} » est rangée dans un tiroir`, body: 'Le gouvernement voulait la présenter ; tes contacts l\'en ont dissuadé.', read: false });
  }
}
export { LAWS };
LOBBY_HOOK.pick = lobbyPick;
LOBBY_HOOK.on = lobbyOnLaw;
LOBBY_HOOK.blocked = lobbyBlocked;

// ---------- événements propres à certains métiers, écrits en code (les autres sont dans events-roles.json) ----------
const chx = (id: string, label: string, tag?: string, cost?: number) => ({ id, label, tag, cost });
const K2 = (x: Ctx, k: string) => kpi(x.pl, k);
export const ROLES2_TEMPLATES: Tpl[] = [
  {
    id: 'r2_tram__elu_local', who: 'any', w: 0, cd: 0, followup: true,
    make: (x) => ({ from: 'Services techniques', role: x.pl.roleState?.label ?? 'Ta ville', subject: '🚋 Inauguration du nouveau tramway', body: 'Après des mois de travaux, le tramway est prêt. Les habitants découvrent leur nouvelle ligne.', choices: [chx('fete', 'Grande fête populaire', 'Image'), chx('sobre', 'Inauguration sobre')] }),
    res: {
      fete: (x) => { addKpi(x.pl, 'satisfaction', 10); addKpi(x.pl, 'transports', 8); addKpi(x.pl, 'budget', -2); return 'Une fête réussie : toute la ville est là.'; },
      sobre: (x) => { addKpi(x.pl, 'satisfaction', 7); addKpi(x.pl, 'transports', 8); return 'Une inauguration simple. Les habitants sont contents de leur tram.'; },
    },
  },
  {
    id: 'r2_conflit__conseiller_ombre', who: 'any', w: 0, cd: 0, followup: true,
    make: (x) => ({ from: 'Mediapart', role: 'Enquête', subject: 'Un journaliste enquête sur tes clients', body: 'Un article se prépare : tu conseillerais en même temps des personnalités de camps opposés. Il sort dans deux jours.', choices: [chx('transparence', 'Publier la liste de tes clients', 'Transparence'), chx('lacher', 'Lâcher les clients les plus gênants', 'Prudence'), chx('nier', 'Tout nier', 'Risque')] }),
    res: {
      transparence: (x) => { addKpi(x.pl, 'risque', -40); addKpi(x.pl, 'reputation', -5); return 'Ta transparence désamorce l\'affaire. Quelques clients partent.'; },
      lacher: (x) => { const cl = x.pl.roleState!.clients ?? []; x.pl.roleState!.clients = cl.slice(0, 1); addKpi(x.pl, 'risque', -50); return 'Tu ne gardes qu\'un client. L\'article tombe à plat.'; },
      nier: (x) => { if (R.chance(0.5)) { addKpi(x.pl, 'reputation', -30); addKpi(x.pl, 'risque', -30); x.pl.roleState!.clients = []; return 'L\'article sort, preuves à l\'appui. Tous tes clients te lâchent.'; } return 'L\'article ne prouve rien. Ouf.'; },
    },
  },
  {
    id: 'r2_sauvage__syndicaliste', who: 'any', w: 0, cd: 0, followup: true,
    make: (x) => ({ from: 'Une section locale', role: x.pl.roleState?.label ?? 'Ton syndicat', subject: 'Ta base se radicalise : une grève sauvage éclate', body: 'Sans ton accord, des sections bloquent des dépôts de carburant. Les médias te demandent si tu condamnes.', choices: [chx('soutenir', 'Soutenir la base', 'Rue'), chx('condamner', 'Condamner les blocages', 'Responsabilité'), chx('mediation', 'Aller sur place calmer le jeu', 'Terrain', 1)] }),
    res: {
      soutenir: (x) => { addKpi(x.pl, 'mobilisation', 10); addKpi(x.pl, 'credibilite', -8); tension(x.s, 8); return 'Ta base t\'acclame, l\'opinion se retourne contre les blocages.'; },
      condamner: (x) => { addKpi(x.pl, 'credibilite', 6); addKpi(x.pl, 'adherents', -15); return 'L\'opinion salue ta responsabilité ; une partie de ta base déchire sa carte.'; },
      mediation: (x) => { addKpi(x.pl, 'credibilite', 4); addKpi(x.pl, 'mobilisation', 2); return 'Ta présence calme le jeu : les blocages sont levés sans perdre la face.'; },
    },
  },
  {
    id: 'r2_rachat__patron_presse', who: 'any', w: 0, cd: 0, followup: true,
    make: (x) => ({ from: 'Un industriel', role: 'Offre de rachat', subject: 'Ton média est au bord de la faillite : un milliardaire veut le racheter', body: 'Un grand patron (fictif) propose de renflouer ton média. En échange, il veut « avoir son mot à dire » sur la ligne éditoriale.', choices: [chx('accepter', 'Accepter l\'argent', 'Finances'), chx('lecteurs', 'Lancer un appel aux lecteurs', 'Indépendance'), chx('plan', 'Plan social dans la rédaction', 'Rigueur')] }),
    res: {
      accepter: (x) => { addKpi(x.pl, 'finances', 12); addKpi(x.pl, 'credibilite', -15); return 'Ton média est sauvé. La rédaction vote une motion de défiance.'; },
      lecteurs: (x) => { const g = R.range(2, 6); addKpi(x.pl, 'finances', g); addKpi(x.pl, 'credibilite', 5); return `Les lecteurs répondent présent : ${g.toFixed(1).replace('.', ',')} M€ récoltés.`; },
      plan: (x) => { addKpi(x.pl, 'finances', 4); addKpi(x.pl, 'audience', -6); addKpi(x.pl, 'credibilite', -4); return 'Trente postes supprimés. Le journal survit, plus maigre.'; },
    },
  },
  {
    id: 'r2_registre__lobbyiste', who: 'any', w: 0, cd: 0, followup: true,
    make: () => ({ from: 'Haute Autorité pour la transparence', role: 'Contrôle', subject: 'Contrôle de tes déclarations au registre des lobbyistes', body: 'La Haute Autorité épluche tes déclarations : déjeuners, cadeaux, rendez-vous. Il manque des lignes.', choices: [chx('tout', 'Tout déclarer', 'Transparence'), chx('minimum', 'Le strict minimum', 'Risque')] }),
    res: {
      tout: (x) => { addKpi(x.pl, 'discretion', 10); addKpi(x.pl, 'reseau', -8); return 'Tout est en règle. Quelques élus, gênés, prennent leurs distances.'; },
      minimum: (x) => { if (R.chance(0.4)) { addKpi(x.pl, 'reseau', -15); addKpi(x.pl, 'budget', -1); addNews(x.s, '250', 'Lobbying : un cabinet épinglé pour des déclarations incomplètes', 'politique', 'Le Monde', 'neg'); return 'Amende et article dans la presse. Ton réseau se fait discret.'; } addKpi(x.pl, 'discretion', 5); return 'Le contrôle se termine sans suite.'; },
    },
  },
  {
    id: 'r2_dessaisir__juge', who: 'any', w: 0, cd: 0, followup: true,
    make: () => ({ from: 'Ta hiérarchie', role: 'Parquet', subject: 'On veut te dessaisir du dossier', body: 'Des voix au ministère suggèrent de confier ton dossier le plus sensible à un collègue « plus serein ». La presse commence à en parler.', choices: [chx('public', 'Alerter la presse', 'Courage'), chx('csm', 'Saisir le Conseil supérieur de la magistrature', 'Droit', 1), chx('ceder', 'Lâcher le dossier', 'Prudence')] }),
    res: {
      public: (x) => { addKpi(x.pl, 'independance', 8); addKpi(x.pl, 'pression', 10); return 'Le scandale du dessaisissement fait la une : personne n\'ose plus y toucher.'; },
      csm: (x) => { addKpi(x.pl, 'pression', -15); addKpi(x.pl, 'independance', 4); return 'Le CSM te soutient. Le dossier reste entre tes mains.'; },
      ceder: (x) => { const cs = x.pl.roleState!.cases ?? {}; const k = Object.keys(cs).sort((a, b) => cs[b] - cs[a])[0]; if (k) delete cs[k]; addKpi(x.pl, 'pression', -25); addKpi(x.pl, 'independance', -15); return 'Tu lâches le dossier. La pression retombe… ta conscience un peu moins.'; },
    },
  },
  {
    id: 'r2_crise__prefet', who: 'any', w: 0, cd: 0, followup: true,
    make: (x) => {
      const c = R.pick([['des inondations', 'Les rivières débordent, des villages sont coupés du monde.'], ['un grand incendie de forêt', 'Le feu progresse vers des habitations.'], ['une fête sauvage', 'Des milliers de personnes convergent vers un champ pour une fête non déclarée.'], ['une tempête', 'Des milliers de foyers sont privés d\'électricité.']]);
      return { from: 'Centre opérationnel', role: x.pl.roleState?.label ?? 'Ta préfecture', subject: `Crise dans le département : ${c[0]}`, body: c[1], choices: [chx('tout', 'Tous les moyens sur place', 'Action', 1), chx('elus', 'Coordonner avec les maires', 'Concertation'), chx('attendre', 'Attendre les consignes de Paris', 'Prudence')], p: { quoi: c[0] } };
    },
    res: {
      tout: (x) => { addKpi(x.pl, 'crises', 1); addKpi(x.pl, 'ordre', 6); addKpi(x.pl, 'confElus', 3); return 'Ta réaction rapide est saluée par tous.'; },
      elus: (x) => { addKpi(x.pl, 'crises', 1); addKpi(x.pl, 'confElus', 6); addKpi(x.pl, 'ordre', 2); return 'Avec les maires, tu gères la crise au plus près du terrain.'; },
      attendre: (x) => { addKpi(x.pl, 'confParis', 2); addKpi(x.pl, 'confElus', -8); addKpi(x.pl, 'ordre', -6); return 'Les consignes arrivent trop tard. Les élus sont furieux.'; },
    },
  },
  {
    id: 'r2_ordre__prefet', who: 'any', w: 0, cd: 0, followup: true,
    make: (x) => {
      const o = R.pick(['interdire toutes les manifestations du week-end', 'fermer tous les marchés de plein air', 'faire évacuer un campement en pleine nuit', 'compter les sapins de Noël des communes']);
      return { from: 'Ministère de l\'Intérieur', role: 'Instruction ministérielle', subject: 'Un ordre absurde de Paris', body: `Le ministère te demande de ${o}. Sur le terrain, ça n'a aucun sens.`, choices: [chx('appliquer', 'Appliquer quand même', 'Loyauté'), chx('negocier', 'Expliquer au ministère pourquoi c\'est une mauvaise idée', 'Diplomatie'), chx('ignorer', 'Faire semblant de l\'appliquer', 'Risque')], p: { o } };
    },
    res: {
      appliquer: (x) => { addKpi(x.pl, 'confParis', 5); addKpi(x.pl, 'confElus', -7); addKpi(x.pl, 'ordre', -2); return 'Tu appliques. Paris note ta loyauté ; le département gronde.'; },
      negocier: (x) => { if (R.chance(0.5)) { addKpi(x.pl, 'confParis', 2); addKpi(x.pl, 'confElus', 3); return 'Le ministère t\'écoute et adoucit sa consigne.'; } addKpi(x.pl, 'confParis', -5); return 'Le ministère n\'apprécie pas qu\'on discute ses ordres.'; },
      ignorer: (x) => { if (R.chance(0.35)) { addKpi(x.pl, 'confParis', -15); return 'Paris découvre la supercherie. Ta carrière vacille.'; } addKpi(x.pl, 'confElus', 4); return 'Personne ne s\'en rend compte. Les élus te remercient en privé.'; },
    },
  },
  {
    id: 'r2_censure__commission', who: 'any', w: 0, cd: 0, followup: true,
    make: () => ({ from: 'Parlement européen', role: 'Strasbourg', subject: 'Une motion de censure contre ta Commission', body: 'Des eurodéputés déposent une motion de censure. Il faut deux tiers des voix pour te renverser.', choices: [chx('discours', 'Un grand discours devant les eurodéputés', 'Éloquence', 1), chx('concessions', 'Faire des concessions aux groupes', 'Compromis'), chx('ignorer', 'Laisser passer l\'orage')] }),
    res: {
      discours: (x) => { addKpi(x.pl, 'parlement', 12); return 'Ton discours retourne l\'hémicycle. La motion est largement rejetée.'; },
      concessions: (x) => { addKpi(x.pl, 'parlement', 8); addKpi(x.pl, 'etats', -4); return 'Tu cèdes sur plusieurs dossiers. La motion échoue.'; },
      ignorer: (x) => {
        if (K2(x, 'parlement') < 15 && R.chance(0.5)) {
          x.pl.gameOver = { reason: 'Ta Commission a été renversée par le Parlement européen.', day: x.s.day };
          return 'La motion est adoptée : ta Commission est renversée. Une première dans l\'histoire.';
        }
        addKpi(x.pl, 'parlement', -3);
        return 'La motion échoue de peu. Tu es affaibli·e.';
      },
    },
  },
];
void schedule;
