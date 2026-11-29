// Les idées ★★ et ★ du tome 2 qui restaient : grands chantiers (2L-04), grands patrons (2L-02), garde à vue (2A-12) et procès (2A-13)
// jouables, rédemption (2A-14), petite phrase détournée (2A-43), journaliste qui change de rédaction (2A-44), IA qui apprennent (2A-46),
// motion de censure (2B-09), Premier ministre d'un président IA (2B-10), présenter deux personnes (2D-14), héritage (2K-14 à 2K-16),
// poids des événements dans le temps (2O-104), style qui vieillit (2A-06), objectifs des IA (2J-06), électeurs croisés (B-01).
import type { GameState, Player, Choice } from './types';
import type { Ctx, Tpl } from './events';
import { schedule, DELIVER_HOOKS, registerTemplates } from './events';
import { clamp } from './rng';
import { R, addNews, nudge, sendMsg, isHeadOfState, candidacyOf, pollOf, presShares, uid, dateOf } from './core';
import { genName } from './names';
import { normAvatar } from './style';
import { SEGMENTS } from '../data/france';
import { addRel, favor, relOf, grudge } from './rel';
import { majorityParties, formGovernment, mods } from './politics';
import { AI_PROFILES } from '../data/ai';
import patronsJson from '../data/json/patrons.json';
import chantiersJson from '../data/json/chantiers.json';

const ch = (id: string, label: string, tag?: string, cost?: number): Choice => ({ id, label, tag, cost });
export const PATRONS = (patronsJson as any).patrons as { id: string; name: string; company: string; style: string; ideo: Record<string, number> }[];
export const CHANTIERS = (chantiersJson as any).chantiers as { id: string; name: string; years: number; cost: number; gain: { growth?: number; approval?: number } }[];

// ---------- 2L-04 · Les grands chantiers qui dérapent ----------
export function launchProject(s: GameState, pl: Player, id: string): string {
  const c = CHANTIERS.find((x) => x.id === id);
  if (!c) return 'Chantier inconnu.';
  (s.projects ??= []).push({ id: uid(s, 'ch'), name: c.name, start: s.day, end: s.day + c.years * 365, cost: c.cost, budget: c.cost, owner: s.pols[pl.polId].name, countryId: pl.countryId });
  const g = s.govs[pl.countryId];
  if (g) mods(g).deficit += c.cost / 120;
  addNews(s, pl.countryId, `${s.pols[pl.polId].name} lance un grand chantier : ${c.name.toLowerCase()} (${c.cost} milliards, ${c.years} ans)`, 'eco');
  return `Chantier lancé : ${c.name}. Livraison prévue en ${dateOf(s, s.day + c.years * 365).getUTCFullYear()}… si tout va bien.`;
}
function projectsMonthly(s: GameState) {
  for (const p of s.projects ?? []) {
    if (p.done) continue;
    const pl = s.players.find((x) => x.countryId === p.countryId && isHeadOfState(s, x));
    if (R.chance(0.04)) {
      const extra = Math.round(p.budget * R.range(0.08, 0.25) * 10) / 10;
      p.cost = Math.round((p.cost + extra) * 10) / 10;
      p.end += R.int(90, 400);
      addNews(s, p.countryId, `${p.name} : le chantier dérape (+${extra} milliards, du retard)`, 'eco', 'Le Canard enchaîné', 'neg');
      const g = s.govs[p.countryId];
      if (g) mods(g).deficit += extra / 150;
    }
    if (s.day >= p.end) {
      p.done = true;
      const def = CHANTIERS.find((c) => c.name === p.name);
      const g = s.govs[p.countryId];
      if (g && def?.gain.growth) mods(g).growth += def.gain.growth;
      if (pl) schedule(s, pl, 'inauguration', 0, { name: p.name, owner: p.owner, cost: p.cost, budget: p.budget });
      else addNews(s, p.countryId, `Inauguration : ${p.name}, lancé par ${p.owner}`, 'eco');
    }
  }
}

// ---------- 2O-104 · un buzz s'oublie vite, une catastrophe marque ----------
import { BUZZ as FADE } from './dataev';
DELIVER_HOOKS.push((s, pl, id) => {
  // 2A-12 / 2A-13 : la garde à vue et le procès deviennent jouables
  if (id === 'secret_enquete' && R.chance(0.6)) schedule(s, pl, 'garde_a_vue', R.int(3, 10), {});
  if (id === 'secret_proces') schedule(s, pl, 'proces_defense', 1, {});
});

export function extrasDaily(s: GameState) {
  if (s.day % 30 === 27) projectsMonthly(s);
  for (const pl of s.players) {
    if (pl.gameOver) continue;
    const me = s.pols[pl.polId];
    // 2A-06 : le style « jeune » passe moins bien avec l'âge
    if (s.day % 30 === 6 && me.age > 52 && ['streetwear', 'sport'].includes(normAvatar(me.avatar, me.gender).outfit ?? '')) nudge(me, { cred: -0.4 });
    // 2A-43 : la petite phrase détournée en mème
    if (pl.pp && s.day - pl.pp.day === 2 && !pl.flags['remix_' + pl.pp.day] && R.chance(0.3)) {
      pl.flags['remix_' + pl.pp.day] = 1;
      schedule(s, pl, 'pp_remix', 0, { quote: pl.pp.quote });
    }
    // 2A-44 : un intervieweur change de rédaction et emporte sa relation avec toi
    if (s.day % 90 === 44 && R.chance(0.4)) {
      const rels = Object.keys(pl.flags).filter((k) => k.startsWith('rel_'));
      const medias = s.countries[pl.countryId].medias;
      if (rels.length && medias.length > 1) {
        const from = R.pick(rels).slice(4);
        const to = R.pick(medias.filter((m) => m !== from));
        const v = pl.flags['rel_' + from] ?? 0;
        pl.flags['rel_' + to] = (pl.flags['rel_' + to] ?? 0) + v / 2;
        pl.flags['rel_' + from] = v / 2;
        if (s.medias[from] && s.medias[to]) addNews(s, pl.countryId, `Mercato des médias : un intervieweur vedette quitte ${s.medias[from].name} pour ${s.medias[to].name}`, 'media');
      }
    }
    // 2A-46 : si tu gagnes toujours de la même façon, les IA s'adaptent
    if (s.day % 60 === 29) {
      const acts = Object.entries(pl.stats2 ?? {}).filter(([k]) => k.startsWith('act_'));
      const tot = acts.reduce((a, [, v]) => a + v, 0);
      const top = acts.sort((a, b) => b[1] - a[1])[0];
      if (top && tot > 15 && top[1] / tot > 0.4 && pl.flags.adapted !== top[0].length) {
        pl.flags['adapt_' + top[0].slice(4)] = 1;
        sendMsg(s, pl, { kind: 'info', from: pl.staff.conseiller, role: 'Conseiller·e', subject: 'Tes adversaires ont compris ta méthode', body: `Tu utilises beaucoup trop la même action (${top[0].slice(4)}). Les autres candidats se préparent contre elle : elle rapportera un peu moins. Varie tes armes.`, read: false });
      }
    }
    // 2B-10 : le président IA peut sacrifier son Premier ministre joueur
    if (pl.flags.pmIA && s.day % 30 === 12) {
      const g = s.govs[pl.countryId];
      const c = s.countries[pl.countryId];
      if (!g || g.pmId !== me.id) pl.flags.pmIA = 0;
      else if (c.approval < 30 && R.chance(0.25)) {
        pl.flags.pmIA = 0;
        g.pmId = undefined;
        me.role = 'Ancien Premier ministre';
        formGovernment(s, c, g, g.headId);
        addNews(s, c.id, `Le président sacrifie son Premier ministre ${me.name}`, 'institutions', 'Le Monde', 'neg');
        sendMsg(s, pl, { kind: 'info', from: 'L\'Élysée', role: 'Remaniement', subject: 'Tu es sacrifié·e', body: 'Le président te remercie. Tu étais le fusible idéal.', read: false });
      }
    }
  }
  // les buzz s'estompent
  for (let i = FADE.length - 1; i >= 0; i--) {
    if (FADE[i].day > s.day) continue;
    const pl = s.players.find((p) => p.id === FADE[i].pid);
    if (pl) nudge(s.pols[pl.polId], { symp: -FADE[i].symp * 0.5, noto: -FADE[i].noto * 0.3 });
    FADE.splice(i, 1);
  }
}

/** 2B-09 : une motion de censure déposée par le chef de l'opposition. */
export function motionCensure(s: GameState, pl: Player): string {
  const c = s.countries[pl.countryId];
  const g = s.govs[c.id];
  const ch0 = c.chambers[0];
  if (!g || !ch0 || isHeadOfState(s, pl)) return 'Il n\'y a pas de gouvernement à censurer.';
  const maj = majorityParties(s, g);
  const mine = ch0.groups.filter((gr) => pl.partyId && gr.partyIds.includes(pl.partyId)).reduce((a, gr) => a + gr.seats, 0);
  if (mine < 58) return 'Il faut au moins 58 députés pour déposer une motion de censure.';
  let votes = 0;
  const head = s.pols[g.headId];
  for (const gr of ch0.groups) if (gr.id !== 'vac' && !gr.partyIds.some((p) => maj.has(p))) votes += head && Math.abs((gr.ideo.eco ?? 0) - (head.ideo.eco ?? 0)) > 25 ? gr.seats * R.range(0.7, 1) : gr.seats * R.range(0, 0.4);
  votes = Math.round(votes);
  nudge(s.pols[pl.polId], { noto: 2 });
  if (votes >= 289) {
    addNews(s, c.id, `La motion de censure de ${s.pols[pl.polId].name} est adoptée (${votes} voix) : le gouvernement tombe`, 'institutions', 'franceinfo');
    formGovernment(s, c, g, g.headId);
    return `Ta motion est adoptée avec ${votes} voix. Le gouvernement tombe ! Tu t'imposes comme chef·fe de l'opposition.`;
  }
  addNews(s, c.id, `La motion de censure de ${s.pols[pl.polId].name} échoue (${votes} voix sur 289)`, 'institutions');
  return `Ta motion recueille ${votes} voix sur les 289 nécessaires. Échec, mais tu as rassemblé l'opposition.`;
}

/** 2D-14 : présenter deux personnes de ton réseau. */
export function introduce(s: GameState, pl: Player, a: string): string {
  const others = Object.entries(pl.rel ?? {}).filter(([id, v]) => v >= 25 && id !== a && s.pols[id]?.alive);
  if (!s.pols[a] || !others.length) return 'Il te faut deux allié·es pour faire les présentations.';
  const [b] = R.pick(others);
  addRel(s, pl, a, 5, `Tu l'as présenté·e à ${s.pols[b].name}`);
  addRel(s, pl, b, 5, `Tu l'as présenté·e à ${s.pols[a].name}`);
  favor(pl, a, 1);
  return `Tu présentes ${s.pols[a].name} à ${s.pols[b].name}. Une alliance qui te sert : ils te doivent un service.`;
}

/** 2K-14 : un enfant qui se lance en politique (proposé comme héritier). */
export function childHeir(s: GameState, pl: Player): string {
  const me = s.pols[pl.polId];
  const g = R.chance(0.5) ? 'F' : 'H';
  const first = genName(R, g, 'France').split(' ')[0];
  const last = me.name.split(' ').slice(1).join(' ') || me.name;
  const id = uid(s, 'kid');
  s.pols[id] = { ...me, id, name: `${first} ${last}`, gender: g, age: R.int(28, 36), role: me.mandates.length ? 'Conseiller·e municipal·e' : 'Militant·e', notoriete: Math.round(me.notoriete * 0.4), sympathie: Math.round(me.sympathie * 0.5), credibilite: 40, skeletons: [], mandates: [], playerId: undefined, segImage: {}, fatigue: 0, stats: { ...me.stats, competence: R.int(40, 70), reseau: Math.round(me.stats.reseau * 0.7) } } as any;
  return id;
}

/** 2K-16 : transmettre ton fief à un proche. */
export function passFief(s: GameState, pl: Player): string {
  const me = s.pols[pl.polId];
  const m = me.mandates.find((x) => x.startsWith('maire:'));
  if (!m) return 'Tu n\'as pas de mairie à transmettre.';
  me.mandates = me.mandates.filter((x) => x !== m);
  if (R.chance(0.45)) {
    nudge(me, { cred: -3, symp: -2 });
    addNews(s, me.countryId, `Népotisme ? ${me.name} transmet sa mairie à un proche`, 'polemique', 'Le Canard enchaîné', 'neg');
    return 'Ta mairie passe à un proche… et la presse crie au népotisme.';
  }
  return 'Ta mairie passe à ton dauphin local. Ton fief reste dans la famille politique.';
}

/** B-01 · les électeurs croisés : catégorie × territoire et catégorie × âge. */
export const TERRITOIRES: { id: string; name: string; w: Record<string, number> }[] = [
  { id: 'metropoles', name: 'Grandes villes', w: { cadres: 2, intermediaires: 1.4, jeunes: 1.8, precaires: 1, employes: 0.9, ouvriers: 0.5, artisans: 0.8, agriculteurs: 0.05, retraites: 0.7 } },
  { id: 'banlieues', name: 'Banlieues', w: { employes: 1.5, precaires: 1.8, jeunes: 1.4, ouvriers: 1.2, intermediaires: 1, cadres: 0.6, artisans: 0.8, agriculteurs: 0, retraites: 0.7 } },
  { id: 'moyennes', name: 'Villes moyennes', w: { employes: 1.3, ouvriers: 1.2, retraites: 1.2, intermediaires: 1, artisans: 1.1, cadres: 0.7, jeunes: 0.8, precaires: 1, agriculteurs: 0.4 } },
  { id: 'rural', name: 'Rural', w: { agriculteurs: 4, retraites: 1.5, ouvriers: 1.4, artisans: 1.3, employes: 0.9, intermediaires: 0.8, cadres: 0.4, jeunes: 0.5, precaires: 0.8 } },
];
export const AGES: { id: string; name: string; w: Record<string, number> }[] = [
  { id: '18-34', name: '18-34 ans', w: { jeunes: 4, precaires: 1.3, employes: 1, ouvriers: 1, cadres: 0.8, intermediaires: 0.9, retraites: 0, artisans: 0.5, agriculteurs: 0.4 } },
  { id: '35-49', name: '35-49 ans', w: { cadres: 1.4, intermediaires: 1.3, employes: 1.2, ouvriers: 1.2, artisans: 1.2, precaires: 1, agriculteurs: 1, jeunes: 0.1, retraites: 0 } },
  { id: '50-64', name: '50-64 ans', w: { artisans: 1.3, agriculteurs: 1.3, ouvriers: 1.1, employes: 1.1, cadres: 1, intermediaires: 1, precaires: 0.9, retraites: 0.4, jeunes: 0 } },
  { id: '65+', name: '65 ans et plus', w: { retraites: 4, agriculteurs: 0.5, artisans: 0.3, cadres: 0.1, employes: 0.1, ouvriers: 0.1, intermediaires: 0.1, precaires: 0.1, jeunes: 0 } },
];
export function crossedVote(s: GameState, polId: string) {
  const { bySeg } = presShares(s);
  const row = (w: Record<string, number>) => {
    let tot = 0;
    let v = 0;
    for (const sg of SEGMENTS) {
      const k = sg.share * (w[sg.id] ?? 1);
      tot += k;
      v += k * (bySeg[sg.id]?.[polId] ?? 0);
    }
    return tot ? v / tot : 0;
  };
  return { territoires: TERRITOIRES.map((t) => ({ name: t.name, v: row(t.w) })), ages: AGES.map((a) => ({ name: a.name, v: row(a.w) })) };
}

/** 2J-06 : l'objectif de chaque grande figure gérée par l'ordinateur. */
export function aiGoal(s: GameState, polId: string): string {
  const p = s.pols[polId];
  if (!p) return '';
  const poll = pollOf(s, polId);
  if (poll >= 15) return 'Gagner la présidentielle 2027';
  if (p.age < 48 && p.stats.ambition > 60) return 'Préparer 2032';
  if (s.parties[p.partyId ?? '']?.leaderId !== p.id && p.stats.ambition > 70) return 'Prendre la tête de son parti';
  return AI_PROFILES[polId] ? 'Peser dans le débat et négocier sa place' : 'Garder ses mandats';
}

export const EXTRAS_TEMPLATES: Tpl[] = [
  {
    id: 'inauguration', who: 'any', w: 0, cd: 0, followup: true,
    make: (x, p) => {
      const mine = p.owner === x.me.name;
      const over = Math.round(((p.cost - p.budget) / p.budget) * 100);
      if (x.chef) x.c.approval = clamp(x.c.approval + (mine ? 3 : 1), 1, 97);
      addNews(x.s, x.c.id, `Inauguration : ${p.name}${over > 0 ? ` (+${over} % de dépassement)` : ''}`, 'eco', 'TF1', 'pos');
      return { from: 'secretaire', role: 'Protocole', subject: `Inauguration : ${p.name}`, body: mine ? `Le chantier que tu as lancé est enfin terminé${over > 0 ? `, avec ${over} % de dépassement` : ''}. Coupe du ruban devant les caméras.` : `Le chantier lancé par ${p.owner} est terminé. C'est toi qui coupes le ruban.`, choices: [ch('discours', 'Un grand discours', 'Fierté'), ch('modeste', 'Saluer les ouvriers du chantier', 'Humilité')] };
    },
    res: {
      discours: (x) => { nudge(x.me, { noto: 2, cred: 1 }); return 'Belles images, beau discours.'; },
      modeste: (x) => { nudge(x.me, { symp: 2 }); return 'Ton hommage aux ouvriers touche.'; },
    },
  },
  {
    id: 'garde_a_vue', who: 'any', w: 0, cd: 0, followup: true,
    make: (x) => {
      const sec = (x.pl.secrets ?? []).find((k) => k.stage === 'enquete' && !k.gris);
      if (!sec) return null;
      return { from: 'Ton avocat·e', role: 'Garde à vue', subject: 'Convoqué·e en garde à vue', body: `Les enquêteurs t'interrogent sur : ${sec.label.toLowerCase()}. 24 heures de questions. Ta stratégie ?`, choices: [ch('taire', 'Garder le silence', 'Droit'), ch('repondre', 'Répondre à toutes les questions', 'Transparence'), ch('mentir', 'Mentir sur les points gênants', 'Risque')], urgent: true, p: { sec: sec.id } };
    },
    res: {
      taire: (x) => { nudge(x.me, { symp: -1 }); return 'Tu gardes le silence. L\'enquête avance plus lentement, mais on te soupçonne de cacher quelque chose.'; },
      repondre: (x, p) => { const sec = x.pl.secrets?.find((k) => k.id === p.sec); if (sec && R.chance(0.5)) sec.level = Math.max(1, sec.level - 1); nudge(x.me, { cred: 1 }); return 'Tu réponds à tout. Les enquêteurs notent ta coopération.'; },
      mentir: (x, p) => { const sec = x.pl.secrets?.find((k) => k.id === p.sec); if (sec) { if (R.chance(0.45)) { sec.level = Math.min(5, sec.level + 1); return 'Tes mensonges sont démontés par les écoutes. L\'affaire s\'aggrave.'; } sec.level = Math.max(1, sec.level - 1); } return 'Ton récit tient… pour l\'instant.'; },
    },
  },
  {
    id: 'proces_defense', who: 'any', w: 0, cd: 0, followup: true,
    make: (x) => {
      const sec = (x.pl.secrets ?? []).find((k) => k.stage === 'proces' || k.stage === 'enquete');
      if (!sec) return null;
      return { from: 'Ton avocat·e', role: 'Le procès', subject: 'Préparer ta défense au procès', body: `Le procès sur « ${sec.label} » approche. Quelle ligne de défense ?`, choices: [ch('nier', 'Plaider non coupable', 'Combat'), ch('reconnaitre', 'Reconnaître une partie des faits', 'Sincérité'), ch('temoins', 'Faire venir des témoins de moralité', 'Témoins', 1), ch('medias', 'Faire le procès des juges dans les médias', 'Contre-attaque')], urgent: true, p: { sec: sec.id } };
    },
    res: {
      nier: (x, p) => { const sec = x.pl.secrets?.find((k) => k.id === p.sec); if (sec && R.chance(0.35)) { sec.level = Math.max(1, sec.level - 2); return 'Ta défense sème le doute chez les juges.'; } if (sec) sec.level = Math.min(5, sec.level + 1); return 'Les preuves sont accablantes : nier t\'enfonce.'; },
      reconnaitre: (x, p) => { const sec = x.pl.secrets?.find((k) => k.id === p.sec); if (sec) sec.level = Math.max(1, sec.level - 1); nudge(x.me, { symp: -1, cred: 1 }); return 'Les juges apprécient ta sincérité. La peine devrait être plus légère.'; },
      temoins: (x, p) => { const sec = x.pl.secrets?.find((k) => k.id === p.sec); if (sec && R.chance(0.6)) sec.level = Math.max(1, sec.level - 1); return 'Tes témoins font forte impression.'; },
      medias: (x) => { x.c.democracy = clamp(x.c.democracy - 1, 0, 100); nudge(x.me, { seg: { ouvriers: 1 }, cred: -2 }); return 'Ta base se mobilise. Les juges, eux, n\'apprécient pas.'; },
    },
  },
  {
    id: 'pp_remix', who: 'any', w: 0, cd: 0, followup: true,
    make: (x, p) => {
      const good = R.chance(0.5);
      nudge(x.me, { noto: 2, symp: good ? 1 : -1.5 });
      addNews(x.s, x.c.id, `« ${p.quote} » remixée en son viral sur TikTok`, 'media', 'HugoDécrypte');
      return { from: 'dircom', role: 'Directeur·rice de la com', subject: 'Ta petite phrase devient un mème', body: `« ${p.quote} » a été remixée en son viral. ${good ? 'Les jeunes l\'adorent.' : 'On se moque surtout de toi.'}`, choices: [ch('reprendre', 'Reprendre le mème toi-même', 'Humour'), ch('ignorer', 'Ignorer')], p: { good } };
    },
    res: {
      reprendre: (x, p) => { nudge(x.me, { noto: 1, symp: p.good ? 2 : 1, seg: { jeunes: 1 } }); return 'Tu reprends le mème : bien joué.'; },
      ignorer: () => 'Le mème vit sa vie.',
    },
  },
  {
    id: 'patron', who: 'any', w: 0.7, cd: 120,
    cond: (x) => x.me.notoriete > 45,
    make: (x) => {
      const p = R.pick(PATRONS);
      const kind = R.pick(x.chef ? ['investit', 'menace', 'critique'] : ['finance', 'critique', 'invite']);
      const body = kind === 'investit' ? `${p.name}, patron·ne d'${p.company} (${p.style}), veut annoncer 2 000 emplois en France… si tu viens à l'inauguration.` : kind === 'menace' ? `${p.name} (${p.company}) menace de délocaliser si tu ne baisses pas les impôts de production.` : kind === 'critique' ? `${p.name} (${p.company}) te critique durement dans une interview au Figaro.` : kind === 'finance' ? `${p.name} (${p.company}) propose de financer légalement ta campagne et de t'ouvrir son carnet d'adresses.` : `${p.name} (${p.company}) t'invite à dîner avec quelques patrons.`;
      return { from: p.name, role: `Patron·ne (personnage inventé)`, subject: `${p.name} et toi`, body, choices: kind === 'menace' ? [ch('ceder', 'Lui promettre un geste fiscal', 'Patronat'), ch('tenir', 'Refuser le chantage', 'Fermeté')] : kind === 'critique' ? [ch('repondre', 'Répondre', 'Riposte'), ch('rien', 'Ignorer')] : [ch('oui', 'Accepter', 'Réseau'), ch('non', 'Décliner', 'Distance')], p: { kind, id: p.id } };
    },
    res: {
      oui: (x, p) => { if (p.kind === 'investit') { if (x.gov?.mods) x.gov.mods.unemployment -= 0.03; nudge(x.me, { cred: 1 }); return 'Belle annonce d\'emplois à tes côtés.'; } if (p.kind === 'finance' && x.party) x.party.treasury += 0.1; x.me.stats.reseau = clamp(x.me.stats.reseau + 2, 0, 99); nudge(x.me, { seg: { artisans: 0.5, ouvriers: -0.5 } }); return 'Le carnet d\'adresses s\'épaissit. Certains électeurs tiquent.'; },
      non: (x) => { nudge(x.me, { seg: { ouvriers: 0.5 } }); return 'Tu gardes tes distances avec les grands patrons.'; },
      ceder: (x) => { if (x.gov?.mods) x.gov.mods.deficit += 0.05; nudge(x.me, { seg: { artisans: 1, ouvriers: -1 } }); return 'L\'usine reste. Le geste fiscal coûte cher.'; },
      tenir: (x) => { if (R.chance(0.4)) { if (x.gov?.mods) x.gov.mods.unemployment += 0.03; return 'Le groupe délocalise une partie de sa production.'; } nudge(x.me, { cred: 1.5 }); return 'C\'était du bluff : le groupe reste.'; },
      repondre: (x) => { nudge(x.me, { noto: 1, seg: { ouvriers: 0.8, artisans: -0.5 } }); return 'Ta réponse au patron plaît à gauche.'; },
      rien: () => 'Tu laisses dire.',
    },
  },
  {
    id: 'pm_ia_offre', who: 'any', w: 0, cd: 0, followup: true,
    make: (x) => ({ from: x.s.pols[x.s.govs[x.c.id]?.headId ?? '']?.name ?? 'L\'Élysée', role: 'Proposition', subject: 'Le président te propose Matignon', body: 'Le président t\'appelle : « Je te veux comme Premier ministre. » Tu gouvernerais au quotidien (lois, budget, ministres)… mais il pourra te sacrifier à tout moment si sa popularité s\'effondre.', choices: [ch('oui', 'Accepter Matignon', 'Pouvoir'), ch('non', 'Refuser', 'Prudence')] }),
    res: {
      oui: (x) => {
        const g = x.s.govs[x.c.id]!;
        if (g.pmId && x.s.pols[g.pmId]) x.s.pols[g.pmId].role = 'Ancien Premier ministre';
        g.pmId = x.me.id;
        x.c.hog = x.me.id;
        x.me.role = 'Premier ministre';
        x.pl.flags.pmIA = 1;
        x.pl.minister = undefined;
        g.ministers = g.ministers.filter((m) => m.polId !== x.me.id);
        nudge(x.me, { noto: 8, cred: 4 });
        addNews(x.s, x.c.id, `${x.me.name} nommé·e Premier ministre`, 'institutions', 'TF1');
        return 'Te voilà à Matignon. L\'onglet Gouvernement est à toi.';
      },
      non: (x) => { nudge(x.me, { cred: 1 }); return 'Tu refuses. Ta liberté reste intacte.'; },
    },
  },
  {
    id: 'memoires', who: 'any', w: 0, cd: 0, followup: true,
    make: () => ({ from: 'Un grand éditeur', role: 'Édition', subject: 'Écrire tes mémoires', body: 'Un éditeur te propose d\'écrire tes mémoires. Que racontes-tu ?', choices: [ch('comptes', 'Régler tes comptes', 'Vengeance'), ch('secrets', 'Révéler les secrets des autres', 'Scandale'), ch('digne', 'Rester digne', 'Hauteur')] }),
    res: {
      comptes: (x) => { for (const [id] of Object.entries(x.pl.grudges ?? {}).slice(0, 3)) nudge(x.s.pols[id], { symp: -3 }); x.pl.score += 10; return 'Le livre est un best-seller. Tes anciens rivaux en prennent pour leur grade.'; },
      secrets: (x) => { for (const id of Object.keys(x.s.aiSecrets ?? {}).slice(0, 2)) nudge(x.s.pols[id], { cred: -4 }); x.pl.score += 15; return 'Tes révélations font scandale. Plusieurs carrières vacillent.'; },
      digne: (x) => { x.pl.score += 5; nudge(x.me, { symp: 3 }); return 'Un livre digne, salué par la critique.'; },
    },
  },
];
registerTemplates(EXTRAS_TEMPLATES);

export { candidacyOf, relOf, grudge };
