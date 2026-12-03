// La majorité au quotidien : l'humeur et les frondeurs de chaque groupe, le petit-déjeuner du mardi et ses
// promesses, les questions au gouvernement et le porte-parole, la force de l'opposition et les motions de
// censure, l'usure du gouvernement et le grand remaniement, l'ombre du Premier ministre, les arbitrages perdus.
import type { GameState, Player } from './types';
import { clamp } from './rng';
import { R, addNews, sendMsg, uid, weekday, nudge } from './core';
import { ctxOf, SPECIAL_HOOKS } from './events';
import { dist } from './ideology';
import { genName } from './names';
import { addRel } from './rel';
import { VOTE_HOOKS, majorityParties } from './politics';
import { DOMAINE_RESERVE } from './v3';
import { applyEl, campParties, censureSurvival, elyseeOn, EL_HOOKS, ministerOf, recomputeAmbiance, sendVoteScene, type Dilemme } from './elysee';
import { sendPmChoix } from './cohabitation';
import { PLUS } from './transition';

const DEMANDES = PLUS.majorite.demandes as { id: string; texte: string; accepter: { fx: any }; humeur: number }[];
const QAG = PLUS.majorite.qag as string[];
const SUJETS = PLUS.majorite.sujets as string[];
const PP = PLUS.majorite.porte_parole as string[];

export interface GroupeMaj { pid: string; nom: string; short: string; color: string; seats: number; humeur: number; frondeurs: number; mine: boolean }
/** Les groupes de ta majorité, avec leur humeur et leurs frondeurs. */
export function groupesMaj(s: GameState, pl: Player): GroupeMaj[] {
  const e = pl.elysee;
  if (!e || e.cohab) return [];
  const me = s.pols[pl.polId];
  const g0 = s.govs['250'];
  // les groupes qui soutiennent le gouvernement : ton camp, plus les partis du Premier ministre et des ministres
  const camp = new Set([...campParties(s, pl), ...(g0 ? [...majorityParties(s, g0)] : [])].filter((pid) => !e.groupes?.[pid]?.quitte));
  const ch = s.countries['250'].chambers[0];
  const out: GroupeMaj[] = [];
  for (const pid of camp) {
    const p = s.parties[pid];
    const seats = ch?.groups.filter((g) => g.partyIds.includes(pid)).reduce((a, g) => a + g.seats, 0) ?? 0;
    if (!p || !seats) continue;
    const h = humeurOf(pl, pid);
    out.push({ pid, nom: p.name, short: p.short, color: p.color, seats, humeur: Math.round(h), frondeurs: Math.round(seats * (h < 20 ? 0.35 : h < 40 ? 0.2 : h < 60 ? 0.08 : 0.03)), mine: pid === me.partyId });
  }
  return out.sort((a, b) => b.seats - a.seats);
}
function humeurOf(pl: Player, pid: string) {
  const e = pl.elysee!;
  const gr = (e.groupes ??= {});
  if (!gr[pid]) gr[pid] = { humeur: pl.transition?.groupes ? 70 : 60 };
  return gr[pid].humeur;
}
function addHumeur(pl: Player, pid: string, d: number) {
  humeurOf(pl, pid);
  const g = pl.elysee!.groupes![pid];
  g.humeur = clamp(g.humeur + d, 0, 100);
}
/** La majorité en voix : sièges du camp moins les frondeurs. */
export function majoriteVoix(s: GameState, pl: Player) {
  const gs = groupesMaj(s, pl);
  const seats = gs.reduce((a, g) => a + g.seats, 0);
  const frond = gs.reduce((a, g) => a + g.frondeurs, 0);
  return { seats, frondeurs: frond, voix: seats - frond };
}
/** Le risque de censure du gouvernement (0 à 100). */
export function risqueCensure(s: GameState, pl: Player) {
  const g = s.govs['250'];
  if (!g?.pmId) return 0;
  return clamp(100 - censureSurvival(s, pl, g.pmId).survie + (pl.elysee?.oppositionUnie ? 10 : 0), 0, 100);
}

/** L'équilibre du gouvernement : parité, alliés servis, régions, poids lourds. */
export function equilibreGouv(s: GameState, pl: Player) {
  const g = s.govs['250'];
  const ids = [g?.pmId, ...(g?.ministers.map((m) => m.polId) ?? [])].filter((x): x is string => !!x && !!s.pols[x]);
  const f = ids.filter((id) => s.pols[id].gender === 'F').length;
  const me = s.pols[pl.polId];
  const allies = groupesMaj(s, pl).filter((g2) => !g2.mine).map((g2) => g2.pid);
  const servis = ids.filter((id) => s.pols[id].partyId && allies.includes(s.pols[id].partyId!)).length;
  const promis = allies.length * 2;
  const regions = new Set(ids.map((id) => [...id].reduce((a, ch) => a + ch.charCodeAt(0), 0) % 13)).size;
  const poids = ids.filter((id) => s.pols[id].notoriete >= 45).length;
  return { f, h: ids.length - f, pariteOk: Math.abs(f - (ids.length - f)) <= 2, servis, promis, alliesOk: servis * 2 >= promis, regions, poids };
}

export function majoriteDaily(s: GameState, pl: Player) {
  const e = pl.elysee;
  if (!e || e.stage !== 'ok' || !elyseeOn(s, pl)) return;
  hooks();
  const g = s.govs['250'];
  const c = s.countries['250'];
  const me = s.pols[pl.polId];
  const wd = weekday(s);
  // la première composition du gouvernement : ses déséquilibres se paient
  if (!pl.flags.equilibre && s.day >= e.since + 2) {
    pl.flags.equilibre = 1;
    const eq = equilibreGouv(s, pl);
    if (!eq.pariteOk) {
      applyEl(ctxOf(s, pl), { approval: -0.5 });
      addNews(s, '250', `Gouvernement : ${eq.f} femmes pour ${eq.h} hommes, la parité n'est pas respectée`, 'gouvernement', 'Libération', 'neg');
    }
    if (!eq.alliesOk) for (const gr of groupesMaj(s, pl).filter((x) => !x.mine)) addHumeur(pl, gr.pid, -15);
  }
  if (!e.cohab) {
    // chaque mois, la majorité s'use ; un groupe à bout peut partir
    if (s.day % 30 === 3) {
      for (const gr of groupesMaj(s, pl)) {
        // la majorité s'use (−2 par mois), mais une bonne popularité ou un capital solide la ressoudent
        addHumeur(pl, gr.pid, -2 + (c.approval >= 45 ? 3 : c.approval >= 35 ? 1 : 0) + (e.capital >= 50 ? 2 : 0) + (gr.humeur < 30 ? 1 : 0));
        if (!gr.mine && gr.humeur < 20 && R.chance(0.3)) {
          e.groupes![gr.pid].quitte = true;
          // ses ministres quittent le gouvernement
          if (g) for (const m of g.ministers.filter((mm) => s.pols[mm.polId]?.partyId === gr.pid)) {
            const nw = Object.values(s.pols).find((p) => p.countryId === '250' && p.alive && !p.playerId && p.partyId === me.partyId && !g.ministers.some((x) => x.polId === p.id) && p.id !== g.pmId && p.id !== me.id);
            s.pols[m.polId].role = 'Ancien·ne ministre';
            if (nw) { m.polId = nw.id; nw.role = `Ministre (${m.portfolio})`; }
          }
          if (g) g.ministers = g.ministers.filter((mm) => s.pols[mm.polId]?.partyId !== gr.pid || s.pols[mm.polId]?.role?.startsWith('Ministre'));
          addNews(s, '250', `Coup de tonnerre : le groupe ${gr.short} quitte la majorité présidentielle`, 'politique', 'Le Monde', 'neg');
          e.dates.push({ day: s.day, text: `Le groupe ${gr.short} quitte la majorité` });
          e.capital = clamp(e.capital - 8, 0, 100);
        }
      }
    }
    // le mardi : le petit-déjeuner de la majorité, puis les questions au gouvernement
    if (wd === 2 && s.day > e.since + 3) {
      petitDejeuner(s, pl);
      const pf = R.pick(g?.ministers ?? []);
      const min = pf ? s.pols[pf.polId] : undefined;
      if (min) {
        const txt = R.pick(QAG).replace('{ministre}', `${min.name} (${pf!.portfolio})`).replace('{sujet}', R.pick(SUJETS));
        (pl.sms ??= []).unshift({ id: uid(s, 'sm'), day: s.day, from: 'Questions au gouvernement', text: txt, tone: /difficulté|quitté/.test(txt) ? 'neg' : /brillamment/.test(txt) ? 'pos' : 'neu' });
      }
    }
    // les promesses du petit-déjeuner reviennent
    for (const pr of (e.promesses ?? []).filter((x) => s.day - x.day >= 60)) {
      const d = DEMANDES.find((x) => x.id === pr.id);
      const p = s.parties[pr.gid];
      if (d && p && !e.groupes?.[pr.gid]?.quitte) sendMsg(s, pl, {
        kind: 'event', urgent: false, from: `Le président du groupe ${p.short}`, role: 'Une promesse du petit-déjeuner', subject: `Le groupe ${p.short} réclame ta promesse`,
        body: `Il y a deux mois, tu avais promis : « ${d.texte} » Le groupe ${p.short} attend toujours.`, expires: s.day + 4,
        choices: [{ id: 'tenir', label: 'Tenir la promesse', tag: 'Parole' }, { id: 'renier', label: 'Renier la promesse', tag: 'Économie' }],
        ref: { tpl: '_promesse', p: { gid: pr.gid, id: pr.id } },
      });
    }
    e.promesses = (e.promesses ?? []).filter((x) => s.day - x.day < 60);
  }
  // le mercredi midi : le compte rendu du porte-parole
  if (wd === 3 && s.day > e.since + 3) {
    const pp = ministerOf(s, 'Porte-parole');
    const comp = pp?.stats.competence ?? 55;
    const k = comp < 45 && R.chance(0.35) ? R.int(1, 2) : 0;
    (pl.sms ??= []).unshift({ id: uid(s, 'sm'), day: s.day, from: pp ? `${pp.name}, porte-parole` : 'Le porte-parole', text: PP[k], tone: k ? 'neg' : 'neu' });
    if (k) addNews(s, '250', `Le porte-parole du gouvernement crée la polémique après le Conseil`, 'gouvernement', 'BFMTV', 'neg');
  }
  // chaque mois : l'opposition, unie ou divisée, et peut-être une motion de censure
  if (s.day % 30 === 18 && g?.pmId && !e.cohab) {
    e.oppositionUnie = R.chance(c.approval < 35 ? 0.6 : 0.3);
    const risque = risqueCensure(s, pl);
    if (risque > 50 && e.oppositionUnie && s.day - (e.lastMotion ?? -999) > 120 && R.chance(0.4)) motion(s, pl, 'L\'opposition dépose une motion de censure');
  }
  // l'usure du gouvernement
  e.usureGouv = clamp((e.usureGouv ?? 0) + 1 / 12, 0, 100);
  if (e.usureGouv > 70 && wd === 0) {
    addNews(s, '250', 'Un gouvernement à bout de souffle : la presse réclame un remaniement', 'gouvernement', 'Le Figaro', 'neg');
    applyEl(ctxOf(s, pl), { approval: -0.3 });
  }
  // l'effet nouveauté d'un nouveau Premier ministre ou d'un grand remaniement
  if ((e.nouveaute ?? 0) > s.day) c.approval = clamp(c.approval + 0.1, 2, 95);
  // l'ombre du Premier ministre
  const pm = g?.pmId ? s.pols[g.pmId] : undefined;
  if (pm && !e.cohab && !pm.playerId) {
    e.ombre = pm.sympathie > me.sympathie + 5 ? (e.ombre ?? 0) + 1 : Math.max(0, (e.ombre ?? 0) - 1);
    if (e.ombre >= 60 && s.day - (pl.flags.ombreAsk ?? -999) > 180) {
      pl.flags.ombreAsk = s.day;
      sendMsg(s, pl, {
        kind: 'event', urgent: true, from: pm.name, role: 'Premier ministre', subject: '« Le vrai patron, c\'est Matignon »',
        body: `Depuis deux mois, ${pm.name} est plus populaire que toi. La presse titre : « Le vrai patron, c'est Matignon ». Au tête-à-tête, ton Premier ministre te demande plus d'autonomie.`,
        choices: [
          { id: 'accepter', label: 'Lui laisser plus d\'autonomie', desc: 'Confiance +10, mais son ombre grandit.', tag: 'Confiance' },
          { id: 'refuser', label: 'Refuser : « C\'est l\'Élysée qui fixe le cap »', desc: 'Confiance −15.', tag: 'Autorité' },
          { id: 'remplacer', label: 'Le remplacer à Matignon', desc: 'Capital politique −20, effet nouveauté.', tag: 'Fusible' },
        ],
        ref: { tpl: '_ombre', p: { pm: pm.id } },
      });
    }
  }
}

function petitDejeuner(s: GameState, pl: Player) {
  const gs = groupesMaj(s, pl);
  if (!gs.length) return;
  const gr = R.chance(0.6) ? gs.slice().sort((a, b) => a.humeur - b.humeur)[0] : R.pick(gs);
  const used = new Set((pl.elysee!.promesses ?? []).map((x) => x.id));
  const d = R.pick(DEMANDES.filter((x) => !used.has(x.id)));
  if (!d) return;
  sendMsg(s, pl, {
    kind: 'event', urgent: false, from: `Le président du groupe ${gr.short}`, role: 'Petit-déjeuner de la majorité', subject: `Petit-déjeuner : le groupe ${gr.short} réclame`,
    body: `Autour des croissants, le groupe ${gr.nom} (${gr.seats} députés, humeur ${gr.humeur}/100, ${gr.frondeurs} frondeurs) vient avec une demande :\n\n« ${d.texte} »`,
    expires: s.day + 3,
    choices: [
      { id: 'accepter', label: 'Accepter', desc: `Humeur du groupe +${d.humeur}. Ça a un coût.`, tag: 'Accord' },
      { id: 'promettre', label: 'Promettre, pour plus tard', desc: 'Aucun coût maintenant, mais il faudra tenir dans deux mois.', tag: 'Promesse' },
      { id: 'refuser', label: 'Refuser', desc: 'Humeur du groupe −10.', tag: 'Fermeté' },
    ],
    ref: { tpl: '_petitdej', p: { gid: gr.pid, id: d.id } },
  });
}

/** Une motion de censure, votée en direct dans l'hémicycle. */
export function motion(s: GameState, pl: Player, titre: string, bonusOpp = 0) {
  const e = pl.elysee!;
  const g = s.govs['250'];
  if (!g?.pmId) return { passed: false, pour: 0 };
  e.lastMotion = s.day;
  const sv = censureSurvival(s, pl, g.pmId);
  const frond = Math.round(majoriteVoix(s, pl).frondeurs * 0.4);
  const pour = clamp(Math.round(sv.votes + frond + bonusOpp + R.normal(0, 18)), 0, 577);
  const passed = pour >= 289;
  const pm = s.pols[g.pmId];
  if (passed) {
    addNews(s, '250', `La motion de censure est adoptée : le gouvernement ${pm.name.split(' ').slice(-1)[0]} tombe`, 'institutions', 'franceinfo', 'neg');
    e.dates.push({ day: s.day, text: 'Le gouvernement est renversé par une motion de censure' });
    e.capital = clamp(e.capital - 10, 0, 100);
    sendPmChoix(s, pl, 'censure');
  } else {
    e.censures = (e.censures ?? 0) + 1;
    addNews(s, '250', `La motion de censure échoue (${pour} voix, il en fallait 289)`, 'institutions', 'Le Monde');
  }
  sendVoteScene(s, pl, { titre, kind: 'censure', pour, contre: 577 - pour, needed: 289, passed, texte: passed ? `${pour} députés ont voté la censure. Il en fallait 289. Le gouvernement doit démissionner.` : `${pour} voix seulement pour la censure. Il en fallait 289. Le gouvernement survit.` });
  return { passed, pour };
}

/** Le grand remaniement : cinq ministres changent, un nouveau souffle. */
export function remaniementLarge(s: GameState, pl: Player): { ok: boolean; text: string } {
  const e = pl.elysee!;
  const g = s.govs['250'];
  if (!g) return { ok: false, text: '' };
  if (e.cohab) return { ok: false, text: 'Cohabitation : le gouvernement est celui de Matignon.' };
  if (e.capital < 10) return { ok: false, text: `Un grand remaniement coûte 10 de capital politique. Tu n'en as que ${Math.round(e.capital)}.` };
  const me = s.pols[pl.polId];
  const camp = campParties(s, pl);
  const outs = g.ministers.filter((m) => s.pols[m.polId]).sort((a, b) => s.pols[a.polId].stats.loyaute + s.pols[a.polId].stats.competence - (s.pols[b.polId].stats.loyaute + s.pols[b.polId].stats.competence)).slice(0, 5);
  const pool = Object.values(s.pols).filter((p) => p.countryId === '250' && p.alive && !p.playerId && p.id !== me.id && p.id !== g.pmId && p.partyId && camp.has(p.partyId) && !g.ministers.some((m) => m.polId === p.id)).sort((a, b) => b.stats.competence + b.notoriete / 3 - (a.stats.competence + a.notoriete / 3));
  const names: string[] = [];
  for (const m of outs) {
    const old = s.pols[m.polId];
    let nw = pool.shift();
    if (!nw) {
      const gg = R.chance(0.5) ? 'F' : 'H';
      nw = { ...old, id: uid(s, 'min'), name: genName(R, gg, 'France'), gender: gg, notoriete: R.int(10, 30), stats: { ...old.stats, loyaute: R.int(60, 90), competence: R.int(50, 85) }, playerId: undefined } as any;
      s.pols[nw!.id] = nw!;
    }
    old.role = 'Ancien·ne ministre';
    addRel(s, pl, old.id, -10, 'le remaniement');
    if (old.partyId && e.groupes?.[old.partyId]) addHumeur(pl, old.partyId, -5);
    m.polId = nw!.id;
    nw!.role = `Ministre (${m.portfolio})`;
    nw!.stats.loyaute = clamp(nw!.stats.loyaute + 10, 0, 99);
    names.push(`${m.portfolio} : ${nw!.name}`);
  }
  e.capital = clamp(e.capital - 10, 0, 100);
  e.usure = clamp(e.usure - 5, 0, 100);
  e.usureGouv = 10;
  e.nouveaute = s.day + 28;
  e.remaniements = (e.remaniements ?? 0) + 1;
  recomputeAmbiance(s, pl);
  e.dates.push({ day: s.day, text: 'Grand remaniement' });
  addNews(s, '250', `Grand remaniement : cinq nouveaux ministres entrent au gouvernement`, 'gouvernement', 'AFP');
  return { ok: true, text: `Grand remaniement. ${names.join(' · ')}.\nCapital politique −10, usure −5, et un effet nouveauté pendant quatre semaines. Les ministres renvoyés ne t'oublieront pas.` };
}

let hooked = false;
function hooks() {
  if (hooked) return;
  hooked = true;
  // l'humeur des groupes pèse sur leurs votes ; « Occupez-vous du Parlement » ajoute des voix
  VOTE_HOOKS.push((s, _gid, partyIds) => {
    const pl = s.players.find((p) => elyseeOn(s, p));
    const e = pl?.elysee;
    if (!pl || !e?.groupes || e.cohab) return 0;
    let b = 0;
    for (const pid of partyIds) {
      const gr = e.groupes[pid];
      if (!gr) continue;
      b += gr.humeur < 25 ? -0.3 : gr.humeur < 40 ? -0.15 : gr.humeur < 60 ? -0.05 : 0;
      if ((e.parlementBonus ?? 0) > s.day) b += 0.06;
    }
    return b;
  });
  EL_HOOKS.conseilDone = (s, pl, d: Dilemme, pickId) => {
    const e = pl.elysee!;
    const st = (e.streak ??= {});
    const gg = (e.gagnes ??= {});
    const win = pickId === 'A' ? d.a : pickId === 'B' ? d.b : undefined;
    const lose = pickId === 'A' ? d.b : pickId === 'B' ? d.a : undefined;
    if (win) { st[win] = 0; gg[win] = (gg[win] ?? 0) + 1; }
    if (lose) {
      st[lose] = (st[lose] ?? 0) + 1;
      if (st[lose] >= 3) {
        st[lose] = 0;
        const m = ministerOf(s, lose);
        if (m) {
          m.stats.loyaute = clamp(m.stats.loyaute - 5, 0, 99);
          sendMsg(s, pl, { kind: 'info', from: m.name, role: `Ministre (${lose})`, subject: `${m.name} menace de démissionner`, body: `« Trois arbitrages perdus d'affilée. Si je n'ai plus ta confiance, dis-le. » ${m.name} envisage de partir.`, read: false });
        }
      }
    }
  };
  SPECIAL_HOOKS._petitdej = (s, pl, choiceId, p) => {
    const e = pl.elysee;
    const d = DEMANDES.find((x) => x.id === p.id);
    if (!e || !d) return '';
    if (choiceId === 'accepter') {
      applyEl(ctxOf(s, pl), d.accepter.fx);
      addHumeur(pl, p.gid, d.humeur);
      return `Le groupe repart satisfait (humeur +${d.humeur}).`;
    }
    if (choiceId === 'promettre') {
      (e.promesses ??= []).push({ gid: p.gid, id: p.id, day: s.day });
      addHumeur(pl, p.gid, 4);
      return 'Le groupe prend note. Il reviendra dans deux mois.';
    }
    addHumeur(pl, p.gid, -10);
    return 'Le groupe repart fâché (humeur −10).';
  };
  SPECIAL_HOOKS._promesse = (s, pl, choiceId, p) => {
    const d = DEMANDES.find((x) => x.id === p.id);
    if (!pl.elysee || !d) return '';
    if (choiceId === 'tenir') {
      applyEl(ctxOf(s, pl), d.accepter.fx);
      addHumeur(pl, p.gid, d.humeur);
      return 'Promesse tenue. Le groupe te fait confiance.';
    }
    addHumeur(pl, p.gid, -15);
    nudge(s.pols[pl.polId], { cred: -1 });
    return 'Promesse reniée : le groupe ne l\'oubliera pas (humeur −15).';
  };
  SPECIAL_HOOKS._ombre = (s, pl, choiceId, p) => {
    const e = pl.elysee;
    const pm = s.pols[p.pm];
    if (!e) return '';
    if (choiceId === 'accepter') {
      e.pmTrust = clamp(e.pmTrust + 10, 0, 100);
      if (pm) nudge(pm, { noto: 3, symp: 2 });
      return 'Matignon gagne en autonomie. La confiance revient… et son ombre grandit.';
    }
    if (choiceId === 'refuser') {
      e.pmTrust = clamp(e.pmTrust - 15, 0, 100);
      return 'Tu refuses. La relation avec Matignon se tend.';
    }
    if (e.capital < 20) return 'Changer de Premier ministre coûte 20 de capital politique : tu n\'en as pas assez.';
    e.capital = clamp(e.capital - 20, 0, 100);
    sendPmChoix(s, pl, 'censure');
    return 'Tu décides de changer de Premier ministre. Choisis son successeur.';
  };
}
export function majoriteHooks() { hooks(); }
export { DOMAINE_RESERVE, dist };
