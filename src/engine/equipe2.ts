// Ton équipe et tes adversaires, saison 2 : réunion du lundi (2A-16), chimie (2A-17), débauchage (2A-18),
// promotion (2A-19), conseiller ambitieux (2A-20), stagiaires (2A-21), avocat (2A-11), rapport d'observation (2A-22),
// tactique contre tactique (2A-23), donateur qui revient (2A-07), tentations des ministres (2A-08),
// secrets des adversaires (2A-09), dénoncer un rival (2A-10), affaires qui touchent le parti (2A-15).
import type { GameState, Player, Choice, StaffMember, Politician } from './types';
import type { Ctx, Tpl } from './events';
import { schedule } from './events';
import { clamp, hashStr, Rng } from './rng';
import { R, addNews, nudge, candidacyOf, isHeadOfState, uid, pollOf, sendMsg } from './core';
import { genName } from './names';
import { STAFF_ROLES, mkStaff } from './v3';
import { AI_PROFILES, DEFAULT_PROFILE } from '../data/ai';
import { THEME_BY_ID } from '../data/themes';
import { addRel, grudge, onAppoint, relOf } from './rel';

const ch = (id: string, label: string, tag?: string, cost?: number): Choice => ({ id, label, tag, cost });
const roleName = (id: string) => STAFF_ROLES.find((r) => r.id === id)?.name ?? id;
const first = (n: string) => n.split(' ')[0];

const PROPOSALS: Record<string, { label: string; fx: (x: Ctx, m: StaffMember) => string }> = {
  directeur: { label: 'une tournée des maires express', fx: (x, m) => { const c = candidacyOf(x.s, x.me.id); if (c) c.promesses += Math.round(m.talent / 2); x.me.fatigue = clamp(x.me.fatigue + 5, 0, 100); return 'Les promesses de parrainages grimpent.'; } },
  dircom: { label: 'une interview au 20 h', fx: (x, m) => { nudge(x.me, { noto: 1 + m.talent / 50, cred: (m.talent - 50) / 40 }); return 'Belle exposition au 20 h.'; } },
  plume: { label: 'un grand discours sur ta vision', fx: (x, m) => { nudge(x.me, { cred: 1 + m.talent / 60 }); return 'Ton discours est cité dans les éditos.'; } },
  tresorier: { label: 'un dîner de donateurs', fx: (x, m) => { if (x.party) x.party.treasury += Math.round((0.05 + m.talent / 1000) * 1000) / 1000; return 'Les caisses se remplissent un peu.'; } },
  conseiller: { label: 'un déjeuner avec une personnalité utile', fx: (x, m) => { const p = Object.values(x.s.pols).filter((q) => q.countryId === x.c.id && q.alive && !q.playerId && q.notoriete > 50 && q.id !== x.me.id); if (p.length) { const q = R.pick(p); addRel(x.s, x.pl, q.id, 6 + m.talent / 15, 'Un déjeuner organisé par ton conseiller'); return `Déjeuner réussi avec ${q.name}.`; } return 'Le déjeuner tombe à l\'eau.'; } },
  numerique: { label: 'une campagne TikTok', fx: (x, m) => { nudge(x.me, { noto: 1, seg: { jeunes: 0.5 + m.talent / 80 } }); return 'Tes vidéos tournent chez les jeunes.'; } },
  porteparole: { label: 'la tournée des matinales', fx: (x, m) => { nudge(x.me, { noto: 1.5 }); return 'Ta parole est partout le matin.'; } },
  avocat: { label: 'un audit de tes risques judiciaires', fx: (x, m) => { for (const s of x.pl.secrets ?? []) for (const a of s.accomplices) a.loyalty = clamp(a.loyalty + m.talent / 20, 0, 100); return 'Tes zones de risque sont mieux protégées.'; } },
  stagiaire: { label: 'une idée de vidéo virale', fx: (x) => { if (R.chance(0.3)) { nudge(x.me, { symp: -2 }); return 'La vidéo du stagiaire tourne… mal.'; } nudge(x.me, { noto: 1.5, seg: { jeunes: 1 } }); return 'Le stagiaire avait raison : ça cartonne.'; } },
};
/** 2A-17 : certains duos s'entendent, d'autres se sabotent (fixé par leurs noms). */
export function chemistry(a: StaffMember, b: StaffMember): number {
  const h = hashStr([a.name, b.name].sort().join('|')) % 10;
  return h <= 1 ? -1 : h >= 8 ? 1 : 0;
}
export function teamChemistry(pl: Player): { a: string; b: string; v: number }[] {
  const t = pl.staffV3 ?? [];
  const out: { a: string; b: string; v: number }[] = [];
  for (let i = 0; i < t.length; i++) for (let j = i + 1; j < t.length; j++) { const v = chemistry(t[i], t[j]); if (v) out.push({ a: t[i].name, b: t[j].name, v }); }
  return out;
}

// ---------- 2A-09 / 2A-08 · les secrets des autres ----------
const AI_SECRET_LABELS = ['Des emplois fictifs au parlement', 'Un financement occulte de sa campagne', 'Un appartement payé par un ami promoteur', 'Des frais de bouche exorbitants', 'Un compte non déclaré à l\'étranger', 'Des factures gonflées d\'agence de com', 'Un conflit d\'intérêts avec une entreprise'];
function aiSecretsMonthly(s: GameState) {
  s.aiSecrets ??= {};
  const P = s.fr.pres;
  const cands = P.candidates.filter((c) => c.status !== 'retire' && !s.players.some((p) => p.polId === c.polId)).map((c) => c.polId);
  for (const id of cands) {
    const p = s.pols[id];
    if (!p) continue;
    if (!s.aiSecrets[id] && R.chance((100 - p.stats.integrite) / 1500)) s.aiSecrets[id] = { label: R.pick(AI_SECRET_LABELS), level: R.int(1, 4), day: s.day };
    const sec = s.aiSecrets[id];
    const nearElection = s.day < P.round1 && P.round1 - s.day < 150;
    if (sec && R.chance(nearElection ? 0.12 : 0.04)) breakAiSecret(s, id, R.pick(['Mediapart', 'Le Canard enchaîné', 'Le Monde']));
  }
}
export function breakAiSecret(s: GameState, polId: string, media: string) {
  const sec = s.aiSecrets?.[polId];
  const p = s.pols[polId];
  if (!sec || !p) return;
  nudge(p, { symp: -sec.level * 2.5, cred: -sec.level * 2 });
  const c = candidacyOf(s, polId);
  if (c) c.momentum -= 0.03 * sec.level;
  addNews(s, p.countryId, `${media} : ${p.name} — ${sec.label.toLowerCase()}`, 'scandale', media, 'neg');
  delete s.aiSecrets![polId];
}
function ministersTempted(s: GameState, pl: Player) {
  const g = s.govs[pl.countryId];
  if (!g || !isHeadOfState(s, pl)) return;
  s.aiSecrets ??= {};
  for (const m of g.ministers) {
    const p = s.pols[m.polId];
    if (!p || p.playerId) continue;
    if (!s.aiSecrets[p.id] && R.chance((100 - p.stats.integrite) / 2500)) s.aiSecrets[p.id] = { label: R.pick(AI_SECRET_LABELS), level: R.int(2, 4), day: s.day };
    else if (s.aiSecrets[p.id] && R.chance(0.07)) schedule(s, pl, 'affaire_ministre', 0, { id: p.id, pf: m.portfolio });
  }
}

export function equipeDaily(s: GameState) {
  if (s.day % 30 === 3) aiSecretsMonthly(s);
  for (const pl of s.players) {
    if (pl.gameOver || (pl.role ?? 'politique') !== 'politique') continue;
    const me = s.pols[pl.polId];
    const chef = isHeadOfState(s, pl);
    // 2A-16 : la réunion d'équipe du lundi
    const wd = (s.day + 0) % 7;
    const week = Math.floor(s.day / 7);
    if ((pl.staffV3?.length ?? 0) >= 3 && pl.meetingWeek !== week && new Date(Date.UTC(2026, 10, 29 + s.day)).getUTCDay() === 1) {
      pl.meetingWeek = week;
      if (week % 2 === 0) schedule(s, pl, 'reunion_lundi', 0, {});
    }
    void wd;
    // 2A-19 : la promotion de l'équipe quand tu arrives au pouvoir
    if (chef && !pl.flags.promoDone && (pl.staffV3?.length ?? 0) >= 2) {
      pl.flags.promoDone = 1;
      schedule(s, pl, 'promotion_equipe', 2, {});
    }
    if (s.day % 30 === 9) {
      ministersTempted(s, pl);
      // 2A-07 : le donateur revient réclamer son dû
      for (const sec of pl.secrets ?? []) {
        if (sec.kind === 'y_liquide' && !pl.flags['ret_' + sec.id] && s.day - sec.day > 100 && R.chance(0.4)) {
          pl.flags['ret_' + sec.id] = 1;
          schedule(s, pl, 'donateur_retour', 0, { qui: sec.accomplices[0]?.name ?? 'Ton donateur', quoi: sec.label });
        }
        // 2A-15 : une enquête sur le financement touche tout le parti
        if ((sec.kind === 'y_liquide' || sec.kind === 'y_factures' || sec.kind === '2n_crypto') && sec.stage === 'enquete' && !pl.flags['partyprobe_' + sec.id]) {
          pl.flags['partyprobe_' + sec.id] = 1;
          if (R.chance(0.5)) schedule(s, pl, 'enquete_parti', 3, {});
        }
        // 2A-11 : l'avocat fait traîner
        const av = pl.staffV3?.find((m) => m.role === 'avocat');
        if (av && (sec.stage === 'enquete' || sec.stage === 'proces') && sec.next && !pl.flags['av_' + sec.id]) {
          pl.flags['av_' + sec.id] = 1;
          sec.next += Math.round(av.talent / 2);
          if (av.talent > 70) sec.level = Math.max(1, sec.level - 1);
        }
      }
      // 2A-18 : un rival débauche ton meilleur conseiller
      const best = (pl.staffV3 ?? []).filter((m) => m.talent > 72).sort((a, b) => b.talent - a.talent)[0];
      if (best && R.chance(0.08)) schedule(s, pl, 'debauche_staff', 0, { id: best.id });
      // 2A-20 : le conseiller qui veut sa place
      const amb = (pl.staffV3 ?? []).find((m) => m.talent > 80 && m.loyalty < 45);
      if (amb && R.chance(0.1)) schedule(s, pl, 'conseiller_ambitieux', 0, { id: amb.id });
    }
    // 2A-23 : tactique contre tactique (chaque lundi)
    if (pl.strategy && s.day % 7 === 1 && me.countryId === '250') {
      const rival = s.fr.pres.candidates.filter((c) => c.status !== 'retire' && c.polId !== me.id).sort((a, b) => pollOf(s, b.polId) - pollOf(s, a.polId))[0];
      if (rival) {
        const t = aiTactic(rival.polId);
        const c = candidacyOf(s, me.id);
        const phase2 = s.fr.pres.phase === 'entre2';
        let d = 0;
        if (pl.strategy.ligne === 'cliver' && t.ton === 'apaise') nudge(me, { seg: { jeunes: 0.6 } });
        if (phase2 && pl.strategy.ligne === 'rassembler' && t.ligne === 'cliver') d += 0.01;
        if (pl.strategy.ton === 'offensif' && t.ligne === 'rassembler') d += 0.004;
        if (c && d) c.momentum += d;
      }
    }
  }
}
export function aiTactic(polId: string): { ligne: string; ton: string } {
  const p = AI_PROFILES[polId] ?? DEFAULT_PROFILE;
  return { ligne: p.polemique + p.attaque > 3 ? 'cliver' : p.prudence > 1 ? 'rassembler' : 'cibler', ton: p.attaque >= 1.5 ? 'offensif' : 'apaise' };
}

/** 2A-22 / 2J-13 : le rapport d'observation sur un rival. */
export function observe(s: GameState, pl: Player, polId: string): string {
  const p = s.pols[polId];
  if (!p) return 'Personne choisie.';
  const prof = AI_PROFILES[polId] ?? DEFAULT_PROFILE;
  const t = aiTactic(polId);
  pl.knowledge[polId] = clamp((pl.knowledge[polId] ?? 20) + 35, 0, 100);
  const st = Object.entries(p.stats).sort((a, b) => b[1] - a[1]);
  const F: Record<string, string> = { charisme: 'charisme', eloquence: 'éloquence', competence: 'compétence', integrite: 'intégrité', ambition: 'ambition', loyaute: 'loyauté', imprevisibilite: 'imprévisibilité', reseau: 'réseau' };
  const sec = s.aiSecrets?.[polId];
  let tip = 'Aucune affaire repérée.';
  if (sec && R.chance(0.45)) {
    sec.known = [...new Set([...(sec.known ?? []), pl.id])];
    tip = `⚠️ Nos sources évoquent : ${sec.label.toLowerCase()}. Tu peux le refiler à un journaliste (action « Dénoncer un rival »).`;
  } else if (p.skeletons.some((k) => !k.exposed)) tip = 'Il y aurait des choses dans son passé, mais rien de solide.';
  const body = [
    `Tactique actuelle : ${t.ligne === 'cliver' ? 'il/elle clive' : t.ligne === 'rassembler' ? 'il/elle rassemble' : 'il/elle cible des catégories'}, ton ${t.ton === 'offensif' ? 'offensif' : 'apaisé'}.`,
    `Style : ${prof.style}.`,
    `Sujets favoris : ${prof.themes.map((k) => THEME_BY_ID[k]?.name ?? k).join(', ') || 'variés'}.`,
    `Forces : ${st.slice(0, 2).map(([k, v]) => `${F[k]} ${v}`).join(', ')}. Failles : ${st.slice(-2).map(([k, v]) => `${F[k]} ${v}`).join(', ')}.`,
    `Relation avec toi : ${Math.round(relOf(s, pl, polId))}/100.`,
    tip,
  ].join('\n');
  sendMsg(s, pl, { kind: 'report', from: pl.staff.conseiller, role: 'Rapport d\'observation', subject: `Rapport sur ${p.name}`, body, read: false });
  return `Le rapport sur ${p.name} est dans ta boîte de réception.`;
}
/** 2A-10 : refiler le secret d'un rival à la presse. */
export function denounce(s: GameState, pl: Player, polId: string): string {
  const sec = s.aiSecrets?.[polId];
  if (!sec || !sec.known?.includes(pl.id)) {
    const other = s.players.find((o) => o.polId === polId);
    const os = other?.secrets?.find((k) => k.stage === 'cache' && (pl.flags['knows_' + k.id] ?? 0) > 0);
    if (other && os) {
      os.stage = 'article';
      schedule(s, other, 'secret_article', 1, { sec: os.id });
      if (R.chance(0.25)) { nudge(s.pols[pl.polId], { cred: -5 }); return 'L\'affaire sort… et on remonte jusqu\'à toi. Scandale.'; }
      return 'L\'affaire de l\'autre joueur sort dans la presse. Personne ne sait que c\'est toi.';
    }
    return 'Tu n\'as rien de solide sur cette personne. Commande d\'abord un rapport d\'observation.';
  }
  breakAiSecret(s, polId, R.pick(['Mediapart', 'Le Canard enchaîné']));
  grudge(s, pl, polId, 25, 'tu as balancé son affaire');
  if (R.chance(0.25)) {
    nudge(s.pols[pl.polId], { cred: -4, symp: -2 });
    addNews(s, s.pols[pl.polId].countryId, `L'affaire visant ${s.pols[polId].name} aurait été transmise par l'équipe de ${s.pols[pl.polId].name}`, 'polemique', 'Le Monde', 'neg');
    return 'L\'affaire sort… mais un journaliste remonte jusqu\'à toi.';
  }
  return 'L\'affaire sort dans la presse. Ton rival est au tapis, et personne ne sait d\'où ça vient.';
}

export const EQUIPE_TEMPLATES: Tpl[] = [
  {
    id: 'reunion_lundi', who: 'any', w: 0, cd: 0, followup: true,
    make: (x) => {
      const team = (x.pl.staffV3 ?? []).filter((m) => PROPOSALS[m.role]).slice(0, 4);
      if (team.length < 2) return null;
      return { from: x.pl.staff.secretaire, role: 'Réunion d\'équipe', subject: 'La réunion d\'équipe du lundi', body: `Autour de la table, chacun propose une action pour la semaine (gratuite, sans créneau). Tu ne peux en retenir qu'une, et ceux que tu n'écoutes pas seront un peu vexés.\n\n${team.map((m) => `• ${m.name} (${roleName(m.role)}, talent ${m.talent}) : ${PROPOSALS[m.role].label}`).join('\n')}`, choices: [...team.map((m) => ch('m_' + m.id, `${first(m.name)} : ${PROPOSALS[m.role].label}`, roleName(m.role).split(' ')[0])), ch('rien', 'Pas de réunion cette semaine')], p: {} };
    },
    res: new Proxy({}, { get: (_t, key: string) => (typeof key !== 'string' ? undefined : key === 'rien' ? () => 'Réunion annulée.' : key.startsWith('m_') ? (x: Ctx) => {
      const team = x.pl.staffV3 ?? [];
      const m = team.find((k) => 'm_' + k.id === key);
      if (!m) return '';
      const txt = PROPOSALS[m.role].fx(x, m);
      m.loyalty = clamp(m.loyalty + 3, 0, 100);
      for (const o of team) if (o !== m) { o.loyalty = clamp(o.loyalty - 1, 0, 100); if (chemistry(m, o) < 0) o.loyalty = clamp(o.loyalty - 2, 0, 100); }
      const duo = team.find((o) => o !== m && chemistry(m, o) > 0);
      return `${txt}${duo ? ` ${first(m.name)} et ${first(duo.name)} forment un bon duo : l'équipe tourne bien.` : ''}`;
    } : undefined) }) as any,
  },
  {
    id: 'promotion_equipe', who: 'chef', w: 0, cd: 0, followup: true,
    make: (x) => {
      const t = (x.pl.staffV3 ?? []).slice().sort((a, b) => b.talent - a.talent);
      if (t.length < 2) return null;
      return { from: 'secretaire', role: 'Passation', subject: 'Que deviennent les membres de ton équipe ?', body: `Tu es au pouvoir. Ton équipe de campagne attend sa récompense.\n\n• ${t[0].name} (talent ${t[0].talent}) pourrait devenir secrétaire général·e de l'Élysée.\n• ${t[1].name} (talent ${t[1].talent}) pourrait entrer au gouvernement comme porte-parole.`, choices: [ch('les_deux', 'Les deux promotions', 'Fidélité'), ch('sg', `Seulement ${first(t[0].name)} à l'Élysée`, 'Prudence'), ch('aucun', 'Garder l\'équipe de campagne à l\'écart', 'Renouveau')], p: { a: t[0].id, b: t[1].id } };
    },
    res: {
      les_deux: (x, p) => { promoteSG(x, p.a); promoteMinister(x, p.b); return 'Ton équipe entre à l\'Élysée et au gouvernement. Leurs stats comptent désormais.'; },
      sg: (x, p) => { promoteSG(x, p.a); return 'Ton bras droit s\'installe à l\'Élysée.'; },
      aucun: (x) => { for (const m of x.pl.staffV3 ?? []) m.loyalty = clamp(m.loyalty - 10, 0, 100); return 'Ton équipe est déçue. Certains pourraient parler un jour…'; },
    },
  },
  {
    id: 'donateur_retour', who: 'any', w: 0, cd: 0, followup: true,
    make: (x, p) => ({ from: p.qui, role: 'Un vieil ami', subject: `${p.qui} réclame son « retour sur investissement »`, body: `Tu te souviens ? (${p.quoi}). ${p.qui} revient et demande ${x.chef ? R.pick(['une nomination à la tête d\'une grande entreprise publique', 'un marché public pour son groupe', 'une loi qui arrange son secteur']) : R.pick(['ton soutien pour un permis de construire', 'une place sur tes listes pour son fils', 'une intervention auprès d\'un ministre'])}. « Sinon, j'ai une mémoire excellente… »`, choices: [ch('ceder', 'Lui donner ce qu\'il veut', 'Engrenage'), ch('refuser', 'Refuser', 'Risque')], urgent: true, p }),
    res: {
      ceder: (x, p) => { const sec = (x.pl.secrets ?? []).find((k) => k.label === p.quoi); if (sec) sec.level = Math.min(5, sec.level + 1); return 'Tu cèdes. L\'engrenage se resserre : l\'affaire est plus grave si elle sort.'; },
      refuser: (x, p) => { const sec = (x.pl.secrets ?? []).find((k) => k.label === p.quoi); if (sec) for (const a of sec.accomplices) a.loyalty = clamp(a.loyalty - 30, 0, 100); return 'Tu refuses. Il repart furieux… et beaucoup moins discret.'; },
    },
  },
  {
    id: 'affaire_ministre', who: 'chef', w: 0, cd: 0, followup: true,
    make: (x, p) => {
      const m = x.s.pols[p.id];
      const sec = x.s.aiSecrets?.[p.id];
      if (!m || !sec) return null;
      delete x.s.aiSecrets![p.id];
      x.c.approval = clamp(x.c.approval - sec.level, 1, 97);
      addNews(x.s, x.c.id, `Affaire au gouvernement : ${m.name} (${p.pf}) — ${sec.label.toLowerCase()}`, 'scandale', R.pick(['Mediapart', 'Le Canard enchaîné']), 'neg');
      return { from: 'conseiller', role: 'Secrétaire général·e', subject: `Ton ministre ${m.name} est rattrapé·e par une affaire`, body: `Dans ton dos, ${m.name} a accepté une offre douteuse : ${sec.label.toLowerCase()}. C'est ton gouvernement qui trinque.`, choices: [ch('limoger', 'Le/la limoger tout de suite', 'Fermeté'), ch('soutenir', 'Le/la soutenir', 'Loyauté'), ch('justice', 'Laisser la justice faire', 'Prudence')], urgent: true, p: { ...p, level: sec.level } };
    },
    res: {
      limoger: (x, p) => { const g = x.gov!; g.ministers = g.ministers.filter((k) => k.polId !== p.id); x.s.pols[p.id].role = 'Ancien·ne ministre'; grudge(x.s, x.pl, p.id, 30, 'son limogeage'); nudge(x.me, { cred: 2 }); return 'Limogeage immédiat. Ta fermeté est saluée.'; },
      soutenir: (x, p) => { x.c.approval = clamp(x.c.approval - p.level, 1, 97); nudge(x.me, { cred: -3 }); addRel(x.s, x.pl, p.id, 25, 'Tu l\'as soutenu·e dans la tempête'); return 'Tu le/la soutiens. L\'affaire t\'éclabousse.'; },
      justice: (x) => { nudge(x.me, { cred: -0.5 }); return 'Tu laisses la justice travailler. La polémique dure.'; },
    },
  },
  {
    id: 'enquete_parti', who: 'any', w: 0, cd: 0, followup: true,
    make: (x) => {
      if (!x.party) return null;
      x.party.cohesion = clamp(x.party.cohesion - 10, 0, 100);
      x.party.members = Math.round(x.party.members * 0.95);
      for (const c of x.s.fr.pres.candidates) if (c.partyId === x.party.id) c.momentum -= 0.02;
      addNews(x.s, x.c.id, `Perquisition au siège de ${x.party.short} : l'enquête sur le financement s'étend à tout le parti`, 'justice', 'franceinfo', 'neg');
      return { from: x.pl.staff.tresorier, role: 'Trésorier·e', subject: 'L\'enquête touche tout le parti', body: 'Les enquêteurs ont perquisitionné le siège. Tous les élus du parti sont soupçonnés. Les militants s\'inquiètent, certains rendent leur carte.', choices: [ch('cooperer', 'Coopérer avec la justice', 'Transparence'), ch('denoncer', 'Dénoncer un acharnement judiciaire', 'Contre-attaque')] };
    },
    res: {
      cooperer: (x) => { nudge(x.me, { cred: 1 }); return 'Ta coopération est notée par les juges.'; },
      denoncer: (x) => { if (x.party) x.party.cohesion = clamp(x.party.cohesion + 5, 0, 100); nudge(x.me, { cred: -2 }); return 'Les militants se resserrent autour de toi. Les autres doutent.'; },
    },
  },
  {
    id: 'debauche_staff', who: 'any', w: 0, cd: 0, followup: true,
    make: (x, p) => {
      const m = x.pl.staffV3?.find((k) => k.id === p.id);
      if (!m) return null;
      const rival = x.s.fr.pres.candidates.filter((c) => c.status !== 'retire' && c.polId !== x.me.id)[0];
      return { from: m.name, role: roleName(m.role), subject: `${m.name} a une offre d'un rival`, body: `${rival ? x.s.pols[rival.polId].name : 'Un rival'} propose à ${first(m.name)} un salaire bien plus élevé pour le rejoindre.`, choices: [ch('augmenter', 'L\'augmenter pour le garder (+4 k€/mois)', 'Contre-offre'), ch('laisser', 'Le laisser partir', 'Fierté')], p };
    },
    res: {
      augmenter: (x, p) => { const m = x.pl.staffV3!.find((k) => k.id === p.id)!; m.salary += 4; m.loyalty = clamp(m.loyalty + 10, 0, 100); return 'Il reste, mieux payé et plus loyal.'; },
      laisser: (x, p) => { x.pl.staffV3 = x.pl.staffV3!.filter((k) => k.id !== p.id); return 'Il part chez ton rival… avec ce qu\'il sait.'; },
    },
  },
  {
    id: 'conseiller_ambitieux', who: 'any', w: 0, cd: 0, followup: true,
    make: (x, p) => {
      const m = x.pl.staffV3?.find((k) => k.id === p.id);
      if (!m) return null;
      return { from: m.name, role: roleName(m.role), subject: `${m.name} veut se présenter lui-même`, body: `${first(m.name)} est très doué·e… et très ambitieux·se. Il/elle annonce vouloir se lancer, contre toi s'il le faut.`, choices: [ch('promouvoir', 'Lui promettre une circonscription', 'Récompense'), ch('virer', 'Le/la congédier', 'Autorité')], p };
    },
    res: {
      promouvoir: (x, p) => { const m = x.pl.staffV3!.find((k) => k.id === p.id)!; m.loyalty = clamp(m.loyalty + 25, 0, 100); return 'Il/elle reste, en attendant son heure.'; },
      virer: (x, p) => { x.pl.staffV3 = x.pl.staffV3!.filter((k) => k.id !== p.id); nudge(x.me, { cred: -1 }); return 'Il/elle part en claquant la porte et règle ses comptes dans la presse.'; },
    },
  },
  {
    id: 'stagiaires', who: 'any', w: 0.5, cd: 200,
    cond: (x) => !x.pl.staffV3?.some((m) => m.role === 'stagiaire'),
    make: () => ({ from: 'secretaire', role: 'Secrétariat', subject: 'Des stagiaires et des bénévoles', body: 'Une vague de jeunes veut s\'engager pour toi. Les prendre ne coûte presque rien. Ils progressent vite… mais peuvent faire une bourde.', choices: [ch('oui', 'Prendre un·e stagiaire dans l\'équipe', 'Jeunesse'), ch('non', 'Non merci')] }),
    res: {
      oui: (x) => { const m = mkStaff(new Rng(hashStr(x.pl.id + x.s.day)), 'stagiaire', 'France', 35); m.salary = 1; (x.pl.staffV3 ??= []).push(m); return `${m.name} rejoint l'équipe comme stagiaire.`; },
      non: () => 'Pas cette fois.',
    },
  },
];

function promoteSG(x: Ctx, id: string) {
  const m = x.pl.staffV3?.find((k) => k.id === id);
  if (!m) return;
  x.pl.flags.sgTalent = m.talent;
  x.pl.staffV3 = x.pl.staffV3!.filter((k) => k.id !== id);
  addNews(x.s, x.c.id, `${m.name} nommé·e secrétaire général·e de l'Élysée`, 'gouvernement');
}
function promoteMinister(x: Ctx, id: string) {
  const m = x.pl.staffV3?.find((k) => k.id === id);
  if (!m || !x.gov) return;
  const g = x.me.gender;
  const pol: Politician = { ...x.me, id: uid(x.s, 'stf'), name: m.name, gender: R.chance(0.5) ? 'F' : 'H', age: R.int(30, 50), role: 'Ministre (Porte-parole)', background: 'communicant', traits: [], stats: { charisme: 50 + m.talent / 4, eloquence: 45 + m.talent / 3, competence: m.talent, integrite: m.discretion, ambition: 60, loyaute: m.loyalty, imprevisibilite: 30, reseau: m.network }, notoriete: 15, sympathie: 0, credibilite: 50, segImage: {}, skeletons: [], real: false, alive: true, mandates: [], fatigue: 0, playerId: undefined } as any;
  void g;
  x.s.pols[pol.id] = pol;
  x.gov.ministers = x.gov.ministers.filter((k) => k.portfolio !== 'Porte-parole');
  x.gov.ministers.push({ portfolio: 'Porte-parole', polId: pol.id });
  x.pl.staffV3 = x.pl.staffV3!.filter((k) => k.id !== id);
  onAppoint(x.s, x.pl, pol.id);
}
export { genName };
