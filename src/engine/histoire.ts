// La fin du mandat et la place dans l'Histoire : les six axes notés en étoiles, le titre et le paragraphe
// « des manuels d'histoire », les médailles du mandat, la question de l'An IV (se représenter, préparer un
// dauphin, partir), la démission, la destitution, le référendum perdu, la passation inverse et l'épilogue.
import type { GameState, Player } from './types';
import { clamp } from './rng';
import { R, addNews, sendMsg, dateOf, uid, logPl } from './core';
import { ctxOf, SPECIAL_HOOKS } from './events';
import { startPresidential } from './politics';
import { applyEl, elyseeOn, fill, mandateDay, prioProgress, sendVoteScene } from './elysee';
import { RDV_HOOKS, rdvDef, sendScene } from './calendrier';
import { PLUS, registerScenes } from './transition';
import { passToHeir } from './roles';

const H = PLUS.histoire;
export const MEDAILLES = PLUS.medailles as { id: string; ico: string; nom: string; desc: string }[];
export const AXES = H.axes as { k: string; nom: string }[];
const GRADE: Record<string, number> = { A: 5, B: 4, C: 3, D: 2, E: 1 };

/** La place dans l'Histoire : six axes notés de 1 à 5 étoiles. */
export function placeHistoire(s: GameState, pl: Player) {
  const e = pl.elysee;
  const c = s.countries['250'];
  if (!e) return null;
  const st = e.start;
  const faites = (s.reformes ?? []).filter((r) => r.by === pl.id && r.status === 'faite');
  const reelles = faites.filter((r) => r.reelDone).length;
  const b = e.histBonus ?? {};
  const star = (v: number) => clamp(Math.round(v), 1, 5);
  const crises = e.crises ?? [];
  const tension = s.govs['250']?.mods?.tension ?? 30;
  const ax: Record<string, number> = {
    reformes: star(1 + faites.length * 0.8 + reelles * 0.3 + (b.reformes ?? 0)),
    economie: star(3 - (c.unemployment - st.unemp) * 1.5 + (c.growth - st.growth) * 0.8 - (c.deficit - st.deficit) * 0.4 + (b.economie ?? 0)),
    crises: crises.length ? star(crises.reduce((a, x) => a + (GRADE[x.note] ?? 3), 0) / crises.length + (b.crises ?? 0)) : 3,
    monde: star((e.poids ?? 50) / 20 + (e.sommetsOk ?? 0) * 0.2 + (e.defense?.succes ?? 0) * 0.2 + (b.monde ?? 0)),
    institutions: star(c.democracy / 20 - (e.n493 ?? 0) * 0.3 + (b.institutions ?? 0)),
    cohesion: star(5 - tension / 22 + (c.approval - 40) / 20 + (b.cohesion ?? 0)),
  };
  const sorted = Object.entries(ax).sort((a, b2) => b2[1] - a[1]);
  const [best] = sorted;
  const worst = sorted[sorted.length - 1];
  const me = s.pols[pl.polId];
  const f = me.gender === 'F';
  const vars = { Le: f ? 'La' : 'Le', President: f ? 'présidente' : 'président', e: f ? 'e' : '', ne: f ? 'ne' : '', eur: f ? 'rice' : 'eur', r: f ? 'se' : 'r' };
  const titre = fill(H.titres[best[0]], vars);
  const sex = (t: string) => t.replace(/Il·Elle/g, f ? 'Elle' : 'Il').replace(/il·elle/g, f ? 'elle' : 'il').replace(/Respectueux·se/g, f ? 'Respectueuse' : 'Respectueux');
  const para = `${me.name}. ${sex(H.paragraphes[best[0]])}${worst[1] <= 2 ? ' ' + sex(H.pire_paragraphes[worst[0]]) : ''}`;
  const pire = worst[1] <= 2 ? fill(H.pires[worst[0]], vars) : null;
  return { ax, titre, pire, para };
}

/** Les médailles du mandat : vérifiées chaque jour. */
function checkMedailles(s: GameState, pl: Player) {
  const e = pl.elysee!;
  const c = s.countries['250'];
  const got = (e.medailles ??= {});
  e.minApproval = Math.min(e.minApproval ?? c.approval, c.approval);
  const prio = prioProgress(pl);
  const tests: Record<string, boolean> = {
    cent_jours: !!e.bilan100 && prio.length === 3 && prio.every((x) => x.n === x.p.objectifs.length),
    sans_493: s.day - e.since >= 365 && !(e.n493 ?? 0),
    roc: (e.censures ?? 0) >= 5,
    pompier: (e.crises ?? []).filter((x) => x.note === 'A').length >= 5,
    europeen: (e.sommetsOk ?? 0) >= 5,
    marathonien: s.day - e.since >= 1800 && !(e.pmChanges ?? 0),
    phenix: (e.minApproval ?? 50) < 25 && c.approval > 50,
    reformateur: (s.reformes ?? []).filter((r) => r.by === pl.id && r.status === 'faite').length >= 5,
    chef_armees: (e.defense?.succes ?? 0) >= 3,
  };
  for (const m of MEDAILLES) {
    if (got[m.id] || !tests[m.id]) continue;
    got[m.id] = s.day;
    (pl.sms ??= []).unshift({ id: uid(s, 'sm'), day: s.day, from: 'Médaille du mandat', text: `${m.ico} ${m.nom} : ${m.desc}`, tone: 'pos' });
    e.dates.push({ day: s.day, text: `Médaille : ${m.nom}` });
  }
}

/** Une élection présidentielle anticipée, 20 à 35 jours après une démission ou une destitution. */
function presidentielleAnticipee(s: GameState) {
  const y = dateOf(s, s.day).getUTCFullYear();
  startPresidential(s, y);
  const P = s.fr.pres;
  let r1 = s.day + 28;
  while (dateOf(s, r1).getUTCDay() !== 0) r1++;
  Object.assign(P, { year: y, round1: r1, round2: r1 + 14, parrOpen: s.day + 1, parrClose: r1 - 10, listDay: r1 - 8, debates: [r1 - 6], debatT2: r1 + 10, passation: r1 + 20, phase: 'precampagne' });
  s.countries['250'].nextElection = dateOf(s, r1).toISOString().slice(0, 10);
  addNews(s, '250', `Présidentielle anticipée : premier tour le ${dateOf(s, r1).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}`, 'campagne', 'Le Monde');
}

/** Quitter l'Élysée avant la fin : le président du Sénat assure l'intérim. */
function quitterElysee(s: GameState, pl: Player, why: string, gameOver = false) {
  const e = pl.elysee!;
  const c = s.countries['250'];
  const me = s.pols[pl.polId];
  e.finale = { day: s.day, why };
  const senat = Object.values(s.pols).find((p) => /Président·?e? du Sénat/i.test(p.role ?? '') && p.alive) ?? Object.values(s.pols).filter((p) => p.countryId === '250' && p.alive && !p.playerId && p.id !== me.id && p.age > 55).sort((a, b) => b.notoriete - a.notoriete)[0];
  if (senat) {
    c.leaderId = senat.id;
    c.leader = senat.name;
    const g = s.govs['250'];
    if (g) g.headId = senat.id;
    senat.role = 'Président·e de la République par intérim';
  }
  me.role = 'Ancien·ne président·e de la République';
  pl.mode = 'carriere';
  pl.creneauxMax = 7;
  presidentielleAnticipee(s);
  logPl(s, pl, why);
  if (gameOver) pl.gameOver = { reason: why, day: s.day };
  else { registerScenes(); sendScene(s, pl, rdvDef('epilogue')!); }
}

export function demission(s: GameState, pl: Player, forcee = false): { ok: boolean; text: string } {
  if (!pl.elysee || !elyseeOn(s, pl)) return { ok: false, text: '' };
  addNews(s, '250', `${s.pols[pl.polId].name} démissionne : une présidentielle anticipée aura lieu dans un mois`, 'institutions', 'TF1', 'neg');
  sendMsg(s, pl, { kind: 'info', from: 'L\'Élysée', role: 'Allocution de démission', subject: 'Ta dernière allocution', body: `« ${PLUS.fins.demission} »\n\n${forcee ? 'Ton camp ne te soutenait plus. ' : ''}Le président du Sénat assure l'intérim. Une présidentielle anticipée aura lieu dans un mois : tu peux encore y jouer un rôle.`, read: false });
  quitterElysee(s, pl, forcee ? 'Démission sous la pression de ton camp' : 'Démission de la présidence de la République');
  return { ok: true, text: 'Tu as démissionné. Le président du Sénat assure l\'intérim, et une présidentielle anticipée est convoquée.' };
}

/** La destitution (article 68) : une faute très grave et un Parlement hostile. */
export function destitutionCheck(s: GameState, pl: Player, motif: string) {
  const e = pl.elysee;
  const c = s.countries['250'];
  const g = s.govs['250'];
  if (!e || !g || c.approval >= 25) return;
  const ch = c.chambers[0];
  const camp = new Set([s.pols[pl.polId].partyId]);
  const opp = ch.groups.filter((x) => !x.partyIds.some((p) => camp.has(p))).reduce((a, x) => a + x.seats, 0);
  if (opp < 385) return;
  const pour = Math.round(opp * R.range(0.82, 1.05));
  const passed = pour >= 385;
  sendVoteScene(s, pl, { titre: 'La procédure de destitution', kind: 'destitution', pour, contre: 577 - pour, needed: 385, passed, texte: passed ? `${PLUS.fins.destitution} Motif : ${motif}. ${pour} voix, il en fallait 385 (les deux tiers).` : `La destitution échoue : ${pour} voix, il en fallait 385. Tu restes en fonction, très affaibli·e.` });
  if (passed) {
    addNews(s, '250', `Destitution : ${s.pols[pl.polId].name} est démis·e de ses fonctions par le Parlement`, 'institutions', 'Le Monde', 'neg');
    quitterElysee(s, pl, 'Destitué·e par le Parlement réuni en Haute Cour (article 68)', true);
  } else {
    e.usure = clamp(e.usure + 15, 0, 100);
    e.capital = clamp(e.capital - 15, 0, 100);
  }
}

/** Le référendum perdu alors que tu avais mis ton mandat en jeu. */
export function referendumPerdu(s: GameState, pl: Player, nom: string, yes: number) {
  sendMsg(s, pl, {
    kind: 'event', urgent: true, from: 'Le secrétaire général', role: 'Le soir du référendum', subject: 'Les Français ont dit non',
    body: `${PLUS.fins.referendum}\n\n« ${nom} » : ${(100 - yes).toFixed(1)} % de non.\n\nPartir, c'est une fin honorable, et l'Histoire te le rendra. Rester, c'est perdre beaucoup de crédit.`,
    choices: [{ id: 'partir', label: 'Partir, comme de Gaulle en 1969', tag: 'Honneur' }, { id: 'rester', label: 'Rester : « Le mandat continue »', tag: 'S\'accrocher' }],
    ref: { tpl: '_refperdu', p: {} },
  });
}

export function histoireDaily(s: GameState, pl: Player) {
  hooks();
  const e = pl.elysee;
  if (!e) return;
  // la fin du mandat (battu·e, ou mandat terminé) : la passation vue de l'autre côté, puis l'épilogue
  if (e.stage === 'fini' && !e.finale && e.ended !== undefined && s.day >= e.ended) {
    e.finale = { day: s.day, why: 'Fin du mandat' };
    registerScenes();
    sendScene(s, pl, rdvDef('passation_inverse')!);
    sendScene(s, pl, rdvDef('epilogue')!);
    return;
  }
  if (e.stage !== 'ok' || !elyseeOn(s, pl)) return;
  const c = s.countries['250'];
  checkMedailles(s, pl);
  const md = mandateDay(s, pl);
  // l'An IV : se représenter, préparer un dauphin, ou partir
  if (md >= 3 * 365 + 30 && !e.reelection && !pl.flags.an4Ask) {
    pl.flags.an4Ask = s.day;
    const me = s.pols[pl.polId];
    const deux = me.mandates.filter((m) => m === 'president').length >= 2;
    sendMsg(s, pl, {
      kind: 'event', urgent: true, from: 'Le secrétaire général', role: 'Note confidentielle · An IV', subject: 'Te représenter ?',
      body: `${PLUS.fins.an4}${deux ? '\n\nC\'est ton deuxième mandat : la Constitution t\'interdit d\'en faire un troisième.' : ''}`,
      choices: [
        ...(deux ? [] : [{ id: 'representer', label: 'Me représenter', desc: 'La campagne revient en An V. Tu gardes ta stature, mais l\'usure pèse.', tag: 'Réélection' }]),
        { id: 'dauphin', label: 'Préparer un dauphin', desc: 'Mettre un héritier en lumière, et jouer sa campagne à la fin.', tag: 'Succession' },
        { id: 'partir', label: 'Partir sans successeur', desc: 'Ton camp devra se débrouiller sans toi.', tag: 'Retrait' },
      ],
      ref: { tpl: '_an4', p: {} },
    });
  }
  // la candidature annoncée : la campagne revient, et la date compte
  const cand = s.fr.pres.candidates.find((k) => k.polId === pl.polId);
  if (e.reelection === 'representer' && cand && cand.status === 'declare' && !e.annonce) {
    e.annonce = s.day;
    pl.creneauxMax = 6;
    const early = s.fr.pres.round1 - s.day > 180;
    cand.momentum += 0.03 - e.usure / 400;
    addNews(s, '250', `${s.pols[pl.polId].name} annonce sa candidature à sa propre succession${early ? ' : « une campagne avec les moyens de l\'État », dénonce l\'opposition' : ''}`, 'campagne', 'Le Monde', early ? 'neg' : 'neu');
    if (early) applyEl(ctxOf(s, pl), { cred: -1.5 });
  }
  // le dauphin mis en lumière, puis le relais
  if (e.reelection === 'dauphin' && e.dauphin && s.pols[e.dauphin]) {
    const h = s.pols[e.dauphin];
    if (s.day % 30 === 12) { h.notoriete = clamp(h.notoriete + 1.5, 0, 100); h.credibilite = clamp(h.credibilite + 1, 0, 100); }
    if (s.fr.pres.round1 - s.day === 150 && !pl.flags.relaisAsk) {
      pl.flags.relaisAsk = s.day;
      sendMsg(s, pl, {
        kind: 'event', urgent: true, from: 'Ton dauphin', role: 'Le moment de passer le relais', subject: `${h.name} est prêt·e`,
        body: `La présidentielle approche. ${h.name} est prêt·e à porter les couleurs de ton camp. Tu peux continuer la partie en jouant sa campagne : tu deviens ${h.name}, et tu laisses l'Élysée finir le mandat sans toi.`,
        choices: [{ id: 'relais', label: `Jouer la campagne de ${h.name}`, tag: 'Relais' }, { id: 'garder', label: 'Rester président·e jusqu\'au bout', tag: 'Fidélité' }],
        ref: { tpl: '_relais', p: { id: h.id } },
      });
    }
  }
  // la démission forcée : moins de 15 % de popularité, plus de capital, pendant trois mois
  e.bas = c.approval < 15 && e.capital < 1 ? (e.bas ?? 0) + 1 : 0;
  if (e.bas >= 90 && !pl.flags.demAsk) {
    pl.flags.demAsk = s.day;
    sendMsg(s, pl, {
      kind: 'event', urgent: true, from: 'Les chefs de ta majorité', role: 'Une délégation à l\'Élysée', subject: 'Ton camp exige ta démission',
      body: 'Trois mois sous 15 % de popularité, plus aucun capital politique. Les chefs de ta majorité viennent te demander de partir.',
      choices: [{ id: 'partir', label: 'Démissionner', tag: 'Partir' }, { id: 'rester', label: 'S\'accrocher', desc: 'Usure +20, cohésion de ton camp −20.', tag: 'Rester' }],
      ref: { tpl: '_demforcee', p: {} },
    });
  }
}

let hooked = false;
function hooks() {
  if (hooked) return;
  hooked = true;
  SPECIAL_HOOKS._an4 = (s, pl, choiceId) => {
    const e = pl.elysee;
    if (!e) return '';
    e.reelection = choiceId as any;
    if (choiceId === 'representer') return 'Tu te représenteras. La campagne reviendra en An V : annonce ta candidature depuis l\'onglet de la présidentielle, au bon moment.';
    if (choiceId === 'dauphin') {
      const g = s.govs['250'];
      const me = s.pols[pl.polId];
      const cands = [g?.pmId, ...(g?.ministers.map((m) => m.polId) ?? []), me.partyId ? s.parties[me.partyId]?.leaderId : undefined]
        .filter((x, i, a): x is string => !!x && a.indexOf(x) === i && !!s.pols[x] && !s.pols[x].playerId && s.pols[x].partyId === me.partyId).slice(0, 4);
      if (!cands.length) { e.reelection = 'partir'; return 'Personne dans ton parti ne peut reprendre le flambeau.'; }
      sendMsg(s, pl, {
        kind: 'event', urgent: true, from: 'Le secrétaire général', role: 'La succession', subject: 'Qui sera ton dauphin ?', body: 'Choisis l\'héritier que tu vas mettre en lumière jusqu\'à la présidentielle.',
        choices: cands.map((id) => ({ id: 'h_' + id, label: `${s.pols[id].name}${s.pols[id].role ? ' · ' + s.pols[id].role : ''}`, desc: `Notoriété ${Math.round(s.pols[id].notoriete)}, compétence ${s.pols[id].stats.competence}` })),
        ref: { tpl: '_dauphinchoix', p: {} },
      });
      return 'Tu prépares ta succession.';
    }
    pl.flags.succession = 0;
    return 'Tu ne te représenteras pas, et tu ne désigneras pas d\'héritier. Ton camp devra se débrouiller.';
  };
  SPECIAL_HOOKS._dauphinchoix = (s, pl, choiceId) => {
    const e = pl.elysee;
    const id = choiceId.slice(2);
    if (!e || !s.pols[id]) return '';
    e.dauphin = id;
    pl.flags.succession = 1;
    addNews(s, '250', `${s.pols[id].name}, le dauphin désigné de l'Élysée`, 'politique', 'Le Figaro');
    return `${s.pols[id].name} sera ton dauphin. Chaque mois, tu le mets en lumière.`;
  };
  SPECIAL_HOOKS._relais = (s, pl, choiceId, p) => {
    if (choiceId !== 'relais') return 'Tu restes à l\'Élysée jusqu\'au bout.';
    const e = pl.elysee;
    if (e) e.finale = { day: s.day, why: 'Relais au dauphin' };
    return passToHeir(s, pl, p.id) + ' Tu joues désormais la campagne de ton dauphin.';
  };
  SPECIAL_HOOKS._demforcee = (s, pl, choiceId) => {
    if (choiceId === 'partir') return demission(s, pl, true).text;
    const e = pl.elysee;
    if (e) e.usure = clamp(e.usure + 20, 0, 100);
    applyEl(ctxOf(s, pl), { cohesion: -20 });
    return 'Tu t\'accroches. Ton camp se déchire.';
  };
  SPECIAL_HOOKS._refperdu = (s, pl, choiceId) => {
    const e = pl.elysee;
    if (!e) return '';
    if (choiceId === 'partir') {
      (e.histBonus ??= {}).institutions = (e.histBonus.institutions ?? 0) + 2;
      return demission(s, pl).text + ' L\'Histoire retiendra ta dignité.';
    }
    e.usure = clamp(e.usure + 30, 0, 100);
    pl.partyConfidence = clamp((pl.partyConfidence ?? 60) - 15, 0, 100);
    applyEl(ctxOf(s, pl), { approval: -5 });
    return 'Tu restes. Mais ta parole ne pèse plus grand-chose (usure +30).';
  };
  RDV_HOOKS.epilogue = ({ s, pl, chosen, lines }) => {
    const e = pl.elysee;
    const pi = placeHistoire(s, pl);
    if (chosen[0] === 'memoires') pl.flags.memoiresEpi = 1;
    if (chosen[0] === 'conseil_constit') pl.flags.membreDeDroit = 1;
    if (pi) lines.push(`Ta place dans l'Histoire : « ${pi.titre} ».`, pi.para);
    if (e) e.dates.push({ day: s.day, text: 'Fin du mandat' });
    // le jeu à deux, même camp : qui gagne le duo ?
    const other = s.players.find((o) => o.id !== pl.id && o.matignon?.duo);
    if (other) lines.push(`Le duo de l'exécutif : ${s.pols[other.polId].sympathie > s.pols[pl.polId].sympathie ? `${other.pseudo} finit plus populaire que toi : le duo est pour lui.` : 'tu finis plus populaire que ton Premier ministre : le duo est pour toi.'}`);
  };
  RDV_HOOKS.passation_inverse = ({ s, pl, chosen, lines }) => {
    addNews(s, '250', `Passation de pouvoir : ${s.pols[pl.polId].name} quitte l'Élysée ${chosen[0] === 'digne' ? 'avec dignité' : 'sans un sourire'}`, 'institutions', 'France 2');
    lines.push('La grille de l\'Élysée se referme derrière toi.');
  };
}
export function histoireHooks() { hooks(); }
export function demissionAction(s: GameState, pl: Player) { return demission(s, pl); }
