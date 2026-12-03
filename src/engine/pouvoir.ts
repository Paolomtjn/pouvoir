// Le pouvoir présidentiel au quotidien : la défense (opérations extérieures, Conseil de défense, moral de
// l'armée, loi de programmation), le téléphone des dirigeants, les affaires de l'entourage, la parole
// présidentielle (exposition), la vie privée, et les nouvelles actions de l'Agenda du président.
import type { GameState, Player } from './types';
import { clamp } from './rng';
import { R, addNews, sendMsg, uid, weekday, nudge, computeShares } from './core';
import { ctxOf, SPECIAL_HOOKS } from './events';
import { addRel } from './rel';
import { addLobby } from './societe';
import { LAW_BY_ID } from '../data/laws';
import { applyLaw } from './politics';
import { applyEl, campParties, elyseeOn, fxLabels, ministerOf, recomputeAmbiance, type Fx } from './elysee';
import { rdvDef, sendScene } from './calendrier';
import { remaniementLarge } from './majorite';
import { PLUS, registerScenes } from './transition';
import { destitutionCheck, referendumPerdu } from './histoire';

type Opex = { id: string; nom: string; texte: string; chance: number; cout: number; pertes: number; duree: number; succes: { fx: Fx; texte: string }; echec: { fx: Fx; texte: string }; attendre: { fx: Fx; texte: string } };
const OPEX = PLUS.defense.opex as Opex[];
const APPELS = PLUS.appels as { id: string; qui: string; pays: string; texte: string; choix: { id: string; label: string; fx: Fx }[] }[];
const AFFAIRES = PLUS.affaires as { id: string; gravite: number; cible: string; texte: string }[];
const FAMILLE = PLUS.famille as { id: string; texte: string; choix: { id: string; label: string; fx: Fx }[] }[];

/** Le secrétaire général : plus il est compétent, plus les effets annoncés sont fiables. */
export function sgPrecision(pl: Player) {
  return pl.elysee?.cabinet?.[0]?.comp ?? 70;
}

function defenseOf(pl: Player) {
  return (pl.elysee!.defense ??= { moral: 60, menace: 30, conseils: [], succes: 0 });
}

export function pouvoirDaily(s: GameState, pl: Player) {
  const e = pl.elysee;
  if (!e || e.stage !== 'ok' || !elyseeOn(s, pl)) return;
  hooks();
  const c = s.countries['250'];
  const x = () => ctxOf(s, pl);
  const wd = weekday(s);
  // ---- la parole présidentielle : l'exposition redescend chaque jour
  e.expo = clamp((e.expo ?? 30) - 5 / 7, 0, 100);
  if (e.crise && (e.expo ?? 30) < 15) {
    c.approval = clamp(c.approval - 2 / 7, 2, 95);
    if (wd === 0) addNews(s, '250', '« Où est le président ? » : en pleine crise, le silence de l\'Élysée interroge', 'institutions', 'Libération', 'neg');
  }
  if ((e.expo ?? 30) > 70 && wd === 0) addNews(s, '250', '« Le président qui parlait trop » : l\'hyperprésidence lasse', 'media', 'Le Monde', 'neg');
  // ---- la défense
  const d = defenseOf(pl);
  d.menace = clamp(d.menace + 0.25, 0, 85);
  const target = 55 + (d.lpm ? 15 : 0) - (c.deficit > 6 ? 8 : 0);
  d.moral = clamp(d.moral + (target - d.moral) * 0.01, 0, 100);
  if (!d.lpm && s.govs['250']?.laws.some((l) => l.id === 'defense' && l.status === 'adoptee' && l.day >= e.since)) {
    d.lpm = true;
    d.moral = clamp(d.moral + 15, 0, 100);
    addNews(s, '250', 'Loi de programmation militaire : le moral des armées remonte', 'defense', 'Le Figaro', 'pos');
  }
  if (d.moral < 25 && !d.cemDemission) {
    d.cemDemission = true;
    d.moral = 40;
    applyEl(x(), { approval: -2 });
    addNews(s, '250', 'Le chef d\'état-major des armées démissionne avec fracas : « Je ne peux plus garantir la sécurité du pays avec ces moyens »', 'defense', 'Le Monde', 'neg');
    e.dates.push({ day: s.day, text: 'Démission du chef d\'état-major des armées' });
  }
  if (d.opex && s.day >= d.opex.end) finOpex(s, pl);
  const pendingDef = pl.inbox.some((m) => !m.resolved && m.ref?.tpl === '_defense');
  if (!d.opex && !pendingDef && s.day - (pl.flags.lastOpex ?? e.since) > 70 && R.chance(1 / 90)) demandeOpex(s, pl);
  // ---- le téléphone : un ou deux appels par semaine
  if ((wd === 2 || wd === 4) && R.chance(0.45) && !pl.inbox.some((m) => !m.resolved && m.ref?.tpl === '_appel')) {
    const recent = (pl.flags.appelsRecents ?? 0) as number;
    void recent;
    const pool = APPELS.filter((a) => s.day - (pl.flags['appel_' + a.id] ?? -999) > 120 && !(a.id === 'matignon' && e.cohab) && !(a.id === 'parti' && !pl.partyId));
    const a = pool.length ? R.pick(pool) : undefined;
    if (a) {
      pl.flags['appel_' + a.id] = s.day;
      sendMsg(s, pl, {
        kind: 'event', urgent: false, from: a.qui, role: 'Le téléphone', subject: `📞 ${a.qui} au téléphone`, body: a.texte, expires: s.day + 3,
        choices: a.choix.map((ch) => ({ id: ch.id, label: ch.label, desc: fxLabels(ch.fx).map((l) => l.t).join(' · ') })),
        ref: { tpl: '_appel', p: { id: a.id } },
      });
    }
  }
  // ---- les affaires de l'entourage
  const af = e.affaire;
  if (af) {
    if (af.defendu && s.day === af.defendu + 14) aggravation(s, pl);
    if (!af.defendu && !pl.inbox.some((m) => !m.resolved && m.ref?.tpl === '_affaire')) {
      // « attendre » : la pression monte chaque semaine, et au bout de trois semaines il faut trancher
      if (wd === 1) { applyEl(x(), { approval: -0.5 }); addNews(s, '250', `Affaire ${af.nom} : la pression monte sur l'Élysée`, 'justice', 'Mediapart', 'neg'); }
      if (s.day - af.start >= 21) affaireMsg(s, pl, true);
    }
  } else if (s.day % 30 === 10 && s.day > e.since + 45) {
    const g = s.govs['250'];
    const risks = [...(g?.ministers ?? []).map((m) => 100 - (s.pols[m.polId]?.stats.integrite ?? 60)), ...(e.cabinet ?? []).map((m) => m.risque)];
    const avg = risks.length ? risks.reduce((a2, b) => a2 + b, 0) / risks.length / 100 : 0.3;
    if (R.chance(0.05 + avg * 0.15)) nouvelleAffaire(s, pl);
  }
  // ---- la vie privée
  if (s.day % 90 === 45 && R.chance(0.5)) {
    const f = R.pick(FAMILLE.filter((y) => s.day - (pl.flags['fam_' + y.id] ?? -999) > 365));
    if (f) {
      pl.flags['fam_' + f.id] = s.day;
      sendMsg(s, pl, { kind: 'event', urgent: false, from: 'Ta famille', role: 'La vie privée', subject: 'Ta vie privée s\'invite à la une', body: f.texte, expires: s.day + 3, choices: f.choix.map((ch) => ({ id: ch.id, label: ch.label })), ref: { tpl: '_famille', p: { id: f.id } } });
    }
  }
}

// ---------------------------------------------------------------- la défense
export function demandeOpex(s: GameState, pl: Player) {
  const done = (id: string) => s.day - (pl.flags['opex_' + id] ?? -999) < 400;
  const o = R.pick(OPEX.filter((y) => !done(y.id)));
  if (!o) return;
  pl.flags['opex_' + o.id] = s.day;
  pl.flags.lastOpex = s.day;
  const d = defenseOf(pl);
  const ch = Math.round(clamp(o.chance + (d.moral - 50) / 250, 0.2, 0.95) * 100);
  sendMsg(s, pl, {
    kind: 'event', urgent: true, from: 'Le chef d\'état-major des armées', role: 'Conseil de défense · secret', subject: `🎖️ Conseil de défense : ${o.nom.toLowerCase()}`,
    body: `Réunion à huis clos, dans le PC Jupiter, sous l'Élysée.\n\n${o.texte}\n\nLe chef d'état-major attend ta décision. Tu es le chef des armées : personne ne décidera à ta place.`,
    choices: [
      { id: 'lancer', label: 'Lancer l\'opération', desc: `Chances de succès : ${ch} %. Coût : ${Math.round(o.cout * 1000) / 10} pt de déficit. Risque de pertes : ${Math.round(o.pertes * 100)} %.`, tag: 'Action' },
      { id: 'attendre', label: 'Attendre', desc: o.attendre.texte, tag: 'Prudence' },
    ],
    ref: { tpl: '_defense', p: { id: o.id } },
  });
}
function finOpex(s: GameState, pl: Player) {
  const d = defenseOf(pl);
  const o = OPEX.find((y) => y.id === d.opex!.id);
  d.opex = undefined;
  if (!o) return;
  const e = pl.elysee!;
  const ok = R.chance(clamp(o.chance + (d.moral - 50) / 250, 0.2, 0.95));
  const r = ok ? o.succes : o.echec;
  applyEl(ctxOf(s, pl), r.fx);
  const pertes = R.chance(o.pertes);
  if (ok) { d.succes++; d.moral = clamp(d.moral + 5, 0, 100); }
  else d.moral = clamp(d.moral - 5, 0, 100);
  const lines = [r.texte];
  if (pertes) {
    d.moral = clamp(d.moral - 4, 0, 100);
    applyEl(ctxOf(s, pl), { approval: -1 });
    e.hommage = s.day + 3;
    lines.push('Des soldats français sont tombés. Un hommage national aura lieu aux Invalides.');
  }
  addNews(s, '250', `${o.nom} : ${ok ? 'succès de l\'opération' : 'l\'opération échoue'}${pertes ? ', des soldats français tués' : ''}`, 'defense', 'franceinfo', ok && !pertes ? 'pos' : 'neg');
  e.dates.push({ day: s.day, text: `${o.nom} : ${ok ? 'réussie' : 'échec'}` });
  sendMsg(s, pl, { kind: 'info', from: 'Le chef d\'état-major des armées', role: 'Compte rendu d\'opération', subject: `${o.nom} : ${ok ? 'mission accomplie' : 'échec'}`, body: lines.join('\n\n'), read: false });
}
/** Le Conseil de défense sur la menace : la menace baisse, mais en abuser donne une image d'opacité. */
function conseilDefense(s: GameState, pl: Player) {
  const d = defenseOf(pl);
  d.conseils = [...d.conseils.filter((x) => s.day - x < 90), s.day];
  d.menace = clamp(d.menace - 12, 0, 100);
  let txt = 'Conseil de défense à huis clos : les services sont mobilisés, la menace recule.';
  if (d.conseils.length > 3) {
    applyEl(ctxOf(s, pl), { democracy: -1, symp: -0.5 });
    addNews(s, '250', '« Gouverner en Conseil de défense » : l\'opposition dénonce l\'opacité de l\'Élysée', 'institutions', 'Le Monde', 'neg');
    txt += ' Mais c\'est le quatrième en trois mois : on t\'accuse de gouverner dans le secret.';
  }
  if (pl.inbox.some((m) => !m.resolved && m.ref?.tpl === '_defense')) txt += ' Une décision militaire t\'attend dans le Parapheur.';
  return txt;
}

// ---------------------------------------------------------------- les affaires
export function nouvelleAffaire(s: GameState, pl: Player) {
  const e = pl.elysee!;
  const g = s.govs['250'];
  const a = R.pick(AFFAIRES.filter((y) => !(e.affaires ?? []).some((z) => z.id === y.id) && (y.cible !== 'cabinet' || (e.cabinet?.length ?? 0) > 1) && (y.cible !== 'parti' || pl.partyId)));
  if (!a) return;
  let nom = '';
  let polId: string | undefined;
  let pf: string | undefined;
  if (a.cible === 'ministre' && g?.ministers.length) {
    const m = R.pickW(g.ministers.filter((mm) => s.pols[mm.polId]), (mm) => 110 - (s.pols[mm.polId].stats.integrite ?? 60));
    nom = s.pols[m.polId].name;
    polId = m.polId;
    pf = m.portfolio;
  } else if (a.cible === 'cabinet') {
    const m = R.pickW(e.cabinet!.slice(1), (mm) => mm.risque + 5);
    nom = m.name;
    pf = m.role;
  } else nom = s.parties[pl.partyId!]?.short ?? 'ton parti';
  e.affaire = { id: a.id, nom, polId, pf, start: s.day, grav: a.gravite };
  e.usureGouv = clamp((e.usureGouv ?? 0) + 10, 0, 100);
  addNews(s, '250', a.texte.replace('{nom}', nom).replace(/il·elle/g, 'il'), 'justice', 'Mediapart', 'neg');
  affaireMsg(s, pl, false);
}
function affaireMsg(s: GameState, pl: Player, force: boolean) {
  const e = pl.elysee!;
  const af = e.affaire!;
  const a = AFFAIRES.find((y) => y.id === af.id)!;
  const irr = !!pl.flags.irreprochable;
  sendMsg(s, pl, {
    kind: 'event', urgent: true, from: 'Le directeur de cabinet', role: 'Les Dossiers · une affaire', subject: force ? `Affaire ${af.nom} : il faut trancher` : `Une affaire touche ton entourage : ${af.nom}`,
    body: `${a.texte.replace('{nom}', af.nom).replace(/il·elle/g, 'il')}\n\nGravité : ${'●'.repeat(af.grav)}${'○'.repeat(3 - af.grav)}.${irr ? '\nTu as promis une « République irréprochable » : toute affaire compte double.' : ''}${force ? '\n\nTrois semaines ont passé. La presse et l\'opposition exigent une réponse.' : ''}`,
    choices: [
      { id: 'defendre', label: '« Je fais confiance à la justice et à mon équipe »', desc: 'Ton camp apprécie (cohésion +5). Mais si l\'affaire s\'aggrave, elle te touchera directement.', tag: 'Défendre' },
      { id: 'lacher', label: 'Demander sa démission', desc: 'Popularité préservée, mais ton entourage s\'inquiète (loyauté −3), et le renvoyé peut parler.', tag: 'Lâcher' },
      ...(force ? [] : [{ id: 'attendre', label: 'Attendre de voir', desc: 'La pression montera chaque semaine. Au bout de trois semaines, il faudra trancher.', tag: 'Attendre' }]),
    ],
    ref: { tpl: '_affaire', p: { id: af.id } },
  });
}
function aggravation(s: GameState, pl: Player) {
  const e = pl.elysee!;
  const af = e.affaire!;
  const k = pl.flags.irreprochable ? 2 : 1;
  if (R.chance(af.grav * 0.22)) {
    applyEl(ctxOf(s, pl), { approval: -5 * k, cred: -8 * k });
    addNews(s, '250', `Affaire ${af.nom} : de nouvelles révélations éclaboussent l'Élysée`, 'justice', 'Le Canard enchaîné', 'neg');
    e.dates.push({ day: s.day, text: `L'affaire ${af.nom} éclabousse l'Élysée` });
    (e.affaires ??= []).push({ id: af.id, day: s.day, choix: 'defendre-aggravee' });
    if (af.grav >= 3) destitutionCheck(s, pl, `l'affaire ${af.nom}`);
  } else {
    addNews(s, '250', `Affaire ${af.nom} : le soufflé retombe`, 'justice', 'Le Monde');
    (e.affaires ??= []).push({ id: af.id, day: s.day, choix: 'defendre' });
  }
  e.affaire = undefined;
}
function lacher(s: GameState, pl: Player) {
  const e = pl.elysee!;
  const af = e.affaire!;
  const g = s.govs['250'];
  if (af.polId && g) {
    const m = g.ministers.find((mm) => mm.polId === af.polId);
    const camp = campParties(s, pl);
    const nw = Object.values(s.pols).filter((p) => p.countryId === '250' && p.alive && !p.playerId && p.partyId && camp.has(p.partyId) && !g.ministers.some((mm) => mm.polId === p.id) && p.id !== g.pmId && p.id !== pl.polId).sort((a, b) => b.stats.integrite - a.stats.integrite)[0];
    const old = s.pols[af.polId];
    if (old) { old.role = 'Ancien·ne ministre'; addRel(s, pl, old.id, -20, 'sa démission forcée'); }
    if (m && nw) { m.polId = nw.id; nw.role = `Ministre (${m.portfolio})`; }
    else if (m) g.ministers = g.ministers.filter((mm) => mm !== m);
    for (const mm of g.ministers) { const q = s.pols[mm.polId]; if (q) q.stats.loyaute = clamp(q.stats.loyaute - 3, 0, 99); }
    recomputeAmbiance(s, pl);
    if (R.chance(0.4)) addNews(s, '250', `${old?.name ?? 'L\'ancien ministre'} règle ses comptes : « On m'a sacrifié »`, 'politique', 'Le Parisien', 'neg');
  } else if (af.pf && e.cabinet) {
    e.cabinet = e.cabinet.map((m) => (m.name === af.nom ? { ...m, name: R.pick(['Laura Petit', 'Yanis Haddad', 'Emma Rousseau', 'Paul Garnier']), risque: R.int(5, 25), loy: R.int(60, 85) } : m));
  } else applyEl(ctxOf(s, pl), { cohesion: -5 });
  (e.affaires ??= []).push({ id: af.id, day: s.day, choix: 'lacher' });
  e.affaire = undefined;
}

// ---------------------------------------------------------------- les nouvelles actions de l'Agenda
export const EL_ACT_DEFS = [
  { id: 'conference_pres', label: 'Conférence de presse présidentielle', cost: 1, who: 'chef', el: true, desc: 'Trois cents journalistes, deux heures de questions imprévisibles. Exposition +25.' },
  { id: 'tribune', label: 'Tribune dans la presse régionale', cost: 1, who: 'chef', el: true, target: 'theme', desc: 'Un texte signé de ta main, lu dans toute la France. Petit effet, image sérieuse. Exposition +5.' },
  { id: 'discours_solennel', label: 'Discours solennel (Congrès, Sorbonne, Panthéon)', cost: 1, who: 'chef', el: true, desc: 'Lancer une grande idée. Capital politique −5, stature, exposition +20.' },
  { id: 'bain_foule', label: 'Bain de foule', cost: 1, who: 'chef', el: true, desc: 'Popularité +1 à +3. Un risque d\'incident, et parfois une vidéo virale.' },
  { id: 'visite_site', label: 'Visite d\'une usine ou d\'un hôpital', cost: 1, who: 'chef', el: true, target: 'lobby', desc: 'Le groupe concerné apprécie. Risque d\'être interpellé·e (20 %).' },
  { id: 'outremer', label: 'Déplacement en Outre-mer', cost: 2, who: 'chef', el: true, desc: 'Deux jours loin de Paris. Les Ultramarins attendent des actes.' },
  { id: 'recevoir_groupe', label: 'Recevoir un groupe de la majorité', cost: 1, who: 'chef', el: true, target: 'party', desc: 'Capital politique −3, humeur du groupe +15.' },
  { id: 'recevoir_corps', label: 'Recevoir les patrons, les maires ou une profession', cost: 1, who: 'chef', el: true, target: 'lobby', desc: 'Relation avec ce groupe +10.' },
  { id: 'recevoir_dirigeant', label: 'Recevoir un dirigeant étranger', cost: 1, who: 'chef', el: true, target: 'country', desc: 'Dîner d\'État à l\'Élysée. Relation +10.' },
  { id: 'appeler_dirigeant', label: 'Appeler un dirigeant', cost: 0, who: 'chef', el: true, target: 'country', desc: 'Un coup de fil : relation +5. Un par semaine.' },
  { id: 'conseil_defense', label: 'Réunir le Conseil de défense', cost: 0, who: 'chef', el: true, desc: 'À huis clos : la menace recule. Mais en abuser donne une image d\'opacité.' },
  { id: 'remaniement_large', label: 'Grand remaniement', cost: 1, who: 'chef', el: true, desc: 'Cinq ministres changent. Capital −10, usure −5, effet nouveauté, mais des rancunes.' },
  { id: 'repos_week', label: 'Se reposer un week-end à la Lanterne', cost: 1, who: 'chef', el: true, desc: 'Loin des caméras. Usure −1.' },
  { id: 'referendum_mandat', label: 'Référendum en mettant ton mandat en jeu', cost: 2, who: 'chef', el: true, target: 'law', desc: 'Quitte ou double, à la de Gaulle : si le oui gagne, ta légitimité est immense ; si le non gagne, il faudra choisir entre partir et rester.' },
];
type ActRes = { ok: boolean; text: string; data?: any };
export const EL_ACTS: Record<string, (s: GameState, pl: Player, target?: string, extra?: any) => ActRes> = {
  conference_pres: (s, pl) => { registerScenes(); bumpExpo(pl, 25); sendScene(s, pl, rdvDef('conference')!); return { ok: true, text: 'La salle de presse se remplit. Ouvre la scène pour répondre aux questions.' }; },
  tribune: (s, pl, target) => { bumpExpo(pl, 5); applyEl(ctxOf(s, pl), { cred: 1, noto: 0.5, topic: { [target ?? 'pouvoir_achat']: 5 } }); addNews(s, '250', `Le président signe une tribune dans la presse régionale`, 'media', 'Ouest-France'); return { ok: true, text: 'Ta tribune paraît dans tous les journaux régionaux. Image sérieuse, effet modeste.' }; },
  discours_solennel: (s, pl) => {
    const e = pl.elysee!;
    if (e.capital < 5) return { ok: false, text: 'Un discours solennel demande 5 de capital politique.' };
    e.capital = clamp(e.capital - 5, 0, 100);
    registerScenes(); bumpExpo(pl, 20); sendScene(s, pl, rdvDef('discours_solennel')!);
    return { ok: true, text: 'Les parlementaires sont convoqués à Versailles. Ouvre la scène pour prononcer ton discours.' };
  },
  bain_foule: (s, pl) => {
    bumpExpo(pl, 5);
    const x = ctxOf(s, pl);
    if (R.chance(0.1)) { applyEl(x, { approval: -1 }); addNews(s, '250', 'Bain de foule tendu : le président pris à partie', 'societe', 'BFMTV', 'neg'); return { ok: true, text: 'Un homme t\'interpelle violemment. L\'image tourne en boucle.' }; }
    const v = R.range(1, 3);
    applyEl(x, { approval: v, symp: 1 });
    if (R.chance(0.15)) { nudge(x.me, { noto: 2 }); return { ok: true, text: `Un bain de foule chaleureux, et une vidéo virale. Popularité +${Math.round(v)}.` }; }
    return { ok: true, text: `Un bain de foule chaleureux. Popularité +${Math.round(v)}.` };
  },
  visite_site: (s, pl, target) => {
    const x = ctxOf(s, pl);
    addLobby(s, pl, target ?? 'medecins', 6);
    if (R.chance(0.2)) {
      const bien = R.chance(0.5);
      applyEl(x, { symp: bien ? 1 : -1 });
      return { ok: true, text: bien ? 'Un salarié t\'interpelle : tu prends le temps de lui répondre. La scène est saluée.' : 'Un salarié t\'interpelle : ta réponse agacée fait le buzz.' };
    }
    applyEl(x, { approval: 0.5 });
    return { ok: true, text: 'Une visite bien accueillie.' };
  },
  outremer: (s, pl) => { registerScenes(); sendScene(s, pl, rdvDef('outremer')!); return { ok: true, text: 'Direction les Antilles et la Guyane. Ouvre la scène.' }; },
  recevoir_groupe: (s, pl, target) => {
    const e = pl.elysee!;
    if (!target || !campParties(s, pl).has(target)) return { ok: false, text: 'Choisis un groupe de ta majorité.' };
    if (e.capital < 3) return { ok: false, text: 'Il faut 3 de capital politique.' };
    e.capital = clamp(e.capital - 3, 0, 100);
    const gr = ((e.groupes ??= {})[target] ??= { humeur: 60 });
    gr.humeur = clamp(gr.humeur + 15, 0, 100);
    return { ok: true, text: `Le groupe ${s.parties[target]?.short} sort de l'Élysée ravi (humeur +15).` };
  },
  recevoir_corps: (s, pl, target) => { addLobby(s, pl, target ?? 'medef', 10); return { ok: true, text: 'Une rencontre utile : la relation s\'améliore nettement.' }; },
  recevoir_dirigeant: (s, pl, target) => { if (target) applyEl(ctxOf(s, pl), { rel: { [target]: 10 } }); return { ok: true, text: `Dîner d'État à l'Élysée avec ${s.countries[target ?? '']?.name ?? 'ton invité'}. Relation +10.` }; },
  appeler_dirigeant: (s, pl, target) => {
    const w = Math.floor(s.day / 7);
    if (pl.flags.appelWeek === w) return { ok: false, text: 'Tu as déjà passé ton coup de fil diplomatique cette semaine.' };
    pl.flags.appelWeek = w;
    if (target) applyEl(ctxOf(s, pl), { rel: { [target]: 5 } });
    return { ok: true, text: `Un appel cordial avec ${s.countries[target ?? '']?.name ?? 'ce pays'}. Relation +5.` };
  },
  conseil_defense: (s, pl) => ({ ok: true, text: conseilDefense(s, pl) }),
  remaniement_large: (s, pl) => remaniementLarge(s, pl),
  repos_week: (s, pl) => { const e = pl.elysee!; e.usure = clamp(e.usure - 1, 0, 100); return { ok: true, text: 'Un week-end loin de tout, à la Lanterne. Usure −1.' }; },
  referendum_mandat: (s, pl, target) => {
    const law = LAW_BY_ID[target ?? ''];
    const c = s.countries['250'];
    const g = s.govs['250'];
    const me = s.pols[pl.polId];
    if (!law || !g) return { ok: false, text: 'Choisis une loi à soumettre au peuple.' };
    const opts = [
      { id: 'oui', ideo: { ...me.ideo, ...law.ideo } as any, bias: (c.approval - 45) / 25 + 0.05 },
      { id: 'non', ideo: { eco: 0, auth: 0, souv: 0, soc: 0, env: 0, ...Object.fromEntries(Object.entries(law.ideo).map(([k, v]) => [k, -(v as number) * 0.3])) } as any, bias: 0 },
    ];
    const { shares } = computeShares(s, opts, 0.1);
    const yes = Math.round(shares.oui * 10) / 10;
    s.elections.push({ day: s.day, countryId: '250', type: 'referendum', title: `Référendum : ${law.name}`, results: [{ id: 'oui', name: 'Oui', color: '#2e7d32', pct: yes }, { id: 'non', name: 'Non', color: '#c62828', pct: 100 - yes }], turnout: R.int(55, 80), winner: yes > 50 ? 'oui' : 'non' } as any);
    if (yes > 50) {
      g.laws.push({ id: law.id, uid: uid(s, 'ref'), status: 'adoptee', day: s.day });
      applyLaw(s, c, g, law);
      const e = pl.elysee!;
      e.capital = clamp(e.capital + 15, 0, 100);
      e.usure = clamp(e.usure - 8, 0, 100);
      (e.histBonus ??= {}).institutions = (e.histBonus.institutions ?? 0) + 1;
      e.dates.push({ day: s.day, text: `Référendum gagné : ${law.name}` });
      return { ok: true, text: `Le OUI l'emporte (${yes} %). Tu avais mis ton mandat en jeu : ta légitimité sort renforcée (capital +15, usure −8).` };
    }
    referendumPerdu(s, pl, law.name, yes);
    return { ok: true, text: `Le NON l'emporte (${(100 - yes).toFixed(1)} %). Tu avais mis ton mandat en jeu. Une décision t'attend.` };
  },
};

/** Monter l'exposition (la parole présidentielle). */
export function bumpExpo(pl: Player, n: number) {
  const e = pl.elysee;
  if (e) e.expo = clamp((e.expo ?? 30) + n, 0, 100);
}

let hooked = false;
function hooks() {
  if (hooked) return;
  hooked = true;
  SPECIAL_HOOKS._appel = (s, pl, choiceId, p) => {
    const a = APPELS.find((y) => y.id === p.id);
    const c = a?.choix.find((y) => y.id === choiceId);
    if (!a || !c) return '';
    applyEl(ctxOf(s, pl), c.fx);
    return `${a.qui} raccroche. ${fxLabels(c.fx).map((l) => l.t).join(', ')}.`;
  };
  SPECIAL_HOOKS._famille = (s, pl, choiceId, p) => {
    const f = FAMILLE.find((y) => y.id === p.id);
    const c = f?.choix.find((y) => y.id === choiceId);
    if (!c) return '';
    applyEl(ctxOf(s, pl), c.fx);
    return c.label + '.';
  };
  SPECIAL_HOOKS._defense = (s, pl, choiceId, p) => {
    const o = OPEX.find((y) => y.id === p.id);
    if (!o || !pl.elysee) return '';
    if (choiceId === 'lancer') {
      defenseOf(pl).opex = { id: o.id, start: s.day, end: s.day + o.duree };
      applyEl(ctxOf(s, pl), { deficit: o.cout });
      addNews(s, '250', `La France lance une opération militaire : ${o.nom.toLowerCase()}`, 'defense', 'AFP');
      return `L'opération est lancée. Résultat attendu dans ${o.duree} jours.`;
    }
    applyEl(ctxOf(s, pl), o.attendre.fx);
    return o.attendre.texte;
  };
  SPECIAL_HOOKS._affaire = (s, pl, choiceId) => {
    const e = pl.elysee;
    if (!e?.affaire) return 'L\'affaire est retombée.';
    if (choiceId === 'defendre') {
      applyEl(ctxOf(s, pl), { cohesion: 5 });
      e.affaire.defendu = s.day;
      return 'Tu fais bloc. Ton camp apprécie… en espérant que l\'affaire ne s\'aggrave pas.';
    }
    if (choiceId === 'lacher') { lacher(s, pl); return 'Démission demandée et obtenue. L\'affaire s\'éteint, mais ton entourage a compris le message.'; }
    return 'Tu attends. La pression va monter.';
  };
}
export function pouvoirHooks() { hooks(); }
export { ministerOf };
