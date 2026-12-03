// La transition : les 11 jours entre la victoire et la passation (soirée de victoire, lendemain et appels
// du monde, 6 créneaux de transition, dossier noir), puis la campagne des législatives menée depuis l'Élysée.
// Le contenu est dans src/data/json/elysee-plus.json.
import type { GameState, Player, Transition } from './types';
import { clamp } from './rng';
import { R, addNews, sendMsg, fmtDay, uid, nudge } from './core';
import { ctxOf } from './events';
import { addRel } from './rel';
import { applyEl, isPresidentElu, pmProfiles, presidentPlayer, EL_HOOKS, elyseeOn, type Fx } from './elysee';
import { EXTRA_RDV, RDV_HOOKS, sendScene, rdvDef, type RdvDef } from './calendrier';
import { startCrise } from './crises';
import PJ from '../data/json/elysee-plus.json';

export const PLUS = PJ as any;
const TR = PLUS.transition;
export const TRANS_ACTIONS = TR.actions as { id: string; ico: string; nom: string; desc: string }[];
export const SECRETAIRES = TR.secretaires as { id: string; nom: string; desc: string; comp: number; loy: number; disc: number; risque: number }[];
export const DOSSIERS = TR.dossiers as { id: string; texte: string; reveler: { fx: Fx; texte: string }; garder: { fx: Fx; texte: string; crise?: string } }[];
export const TRANS_SLOTS = 6;

let registered = false;
/** Les scènes de ce module (et des autres modules d'Élysée 3) rejoignent le moteur des scènes. */
export function registerScenes() {
  if (registered) return;
  registered = true;
  for (const d of [TR.victoire, TR.appels, PLUS.legcamp, ...Object.values(PLUS.scenes)] as RdvDef[]) EXTRA_RDV[d.id] = d;
  RDV_HOOKS.victoire = ({ s, pl, chosen, lines }) => {
    const T = (pl.transition ??= { capital: 0, grace: 0, prep: 0 });
    if (chosen[1] === 'rassembler') { T.grace += 10; lines.push('   État de grâce prolongé de 10 jours.'); }
    if (chosen[1] === 'assumer') { T.capital += 5; lines.push('   Capital politique +5 à l\'investiture.'); }
    const rival = rivalOf(s, pl);
    if (rival) {
      if (chosen[2] === 'appeler') {
        addRel(s, pl, rival, 20, 'ton appel le soir de la victoire');
        lines.push(`   ${s.pols[rival].name} salue ton geste : la relation passe au respect.`);
      } else {
        addRel(s, pl, rival, -20, 'ton silence le soir de la victoire');
        addNews(s, '250', `Le soir de sa victoire, ${s.pols[pl.polId].name} n'a pas appelé ${s.pols[rival].name}`, 'politique', 'Le Monde', 'neg');
      }
    }
    pl.flags.victoireDay = s.day;
  };
  RDV_HOOKS.appels = ({ s, pl, lines, apply }) => {
    const me = s.pols[pl.polId];
    const eco = me.ideo.eco ?? 0;
    const k = eco < -30 ? 'hausse' : eco > 25 ? 'baisse' : 'stable';
    apply({ deficit: k === 'hausse' ? 0.05 : k === 'baisse' ? -0.03 : 0 });
    lines.unshift(`📈 ${TR.marches[k]}`);
    addNews(s, '250', TR.marches[k], 'eco', 'Les Échos', k === 'hausse' ? 'neg' : 'neu');
    pl.flags.appelsDay = s.day;
  };
  RDV_HOOKS.legcamp = ({ s, pl, objs, lines }) => {
    let bonus = 0;
    let allies = false;
    for (const o of objs) for (const c of Array.isArray(o) ? o : o ? [o] : []) { bonus += c.leg ?? 0; if (c.allies) allies = true; }
    const me = s.pols[pl.polId];
    const lb: Record<string, number> = {};
    if (me.partyId) lb[me.partyId] = bonus * (allies ? 0.7 : 1);
    if (allies) for (const pid of s.countries['250'].parties) if (pid !== me.partyId && s.parties[pid] && distLite(s.parties[pid].ideo, s.parties[me.partyId ?? pid]?.ideo ?? me.ideo) < 0.2) lb[pid] = bonus * 0.6;
    s.fr.legBonus = lb;
    lines.push(`Ta campagne donne un coup de pouce à ton camp pour le vote (+${Math.round(bonus * 100)} points de dynamique).`);
  };
}
function distLite(a: any, b: any) {
  let d = 0;
  for (const k of ['eco', 'auth', 'souv', 'soc', 'env']) d += Math.abs((a?.[k] ?? 0) - (b?.[k] ?? 0));
  return d / 1000;
}

/** Le ou la candidate battu·e au second tour. */
function rivalOf(s: GameState, pl: Player): string | undefined {
  for (let i = s.elections.length - 1; i >= 0; i--) {
    const el = s.elections[i];
    if (el.type === 'presidentielle' && el.round === 2 && el.winner === pl.polId) return el.results.find((r) => r.id !== pl.polId)?.id;
  }
  return undefined;
}

/** Chaque jour pendant la transition : la soirée de victoire, puis le lendemain, puis les jours de préparation. */
export function transitionDaily(s: GameState) {
  registerScenes();
  for (const pl of s.players) {
    if (!isPresidentElu(s, pl)) continue;
    const T = (pl.transition ??= { capital: 0, grace: 0, prep: 0 });
    const left = (s.fr.pres.passation ?? s.day) - s.day;
    const open = (tpl: string) => pl.inbox.some((m) => !m.resolved && m.ref?.tpl === '_rdv' && m.ref.p.id === tpl);
    if (!pl.flags.victoireSent) {
      pl.flags.victoireSent = s.day;
      sendScene(s, pl, rdvDef('victoire')!);
      continue;
    }
    if (!pl.flags.appelsSent && !open('victoire') && (s.day > (pl.flags.victoireDay ?? pl.flags.victoireSent) || left <= 2)) {
      pl.flags.appelsSent = s.day;
      sendScene(s, pl, rdvDef('appels')!);
      continue;
    }
    if (pl.flags.appelsSent && !pl.flags.transSent && !open('appels') && (s.day > (pl.flags.appelsDay ?? pl.flags.appelsSent) || left <= 1)) {
      pl.flags.transSent = s.day;
      sendTransition(s, pl, T);
    }
  }
  // les surprises du dossier noir gardées pour soi éclatent un jour
  for (const pl of s.players) {
    const T = pl.transition;
    if (!T?.dossiers?.length || !pl.elysee) continue;
    for (const d of T.dossiers.filter((x) => x.garder && s.day >= x.day)) {
      const def = DOSSIERS.find((x) => x.id === d.id);
      d.garder = false;
      if (!def) continue;
      const x = ctxOf(s, pl);
      applyEl(x, def.garder.fx);
      if (def.garder.fx.moral && pl.elysee.defense) pl.elysee.defense.moral = clamp(pl.elysee.defense.moral + def.garder.fx.moral, 0, 100);
      addNews(s, '250', def.garder.texte, 'politique', 'Le Canard enchaîné', 'neg');
      sendMsg(s, pl, { kind: 'info', from: 'Le dossier noir', role: 'Une surprise héritée', subject: 'La surprise que tu avais gardée pour toi éclate', body: `${def.texte}\n\n${def.garder.texte} C'est désormais ta faute.`, read: false });
      if (def.garder.crise && !pl.elysee.crise) startCrise(s, pl, def.garder.crise);
    }
    T.dossiers = T.dossiers.filter((x) => x.garder);
  }
}

function sendTransition(s: GameState, pl: Player, T: Transition) {
  const n = R.int(1, 3);
  const dossiers = R.shuffle(DOSSIERS.map((d) => d.id)).slice(0, n);
  const consult = pmProfiles(s, pl).filter((c) => c.profil !== 'surprise').slice(0, 4).map((c) => c.polId);
  sendMsg(s, pl, {
    kind: 'elysee', urgent: true, from: 'Ton équipe de transition', role: 'Les jours de transition', subject: 'Préparer la passation : tes jours de transition',
    body: `D'ici la passation, tu as ${TRANS_SLOTS} créneaux pour préparer ton arrivée : le cabinet, Matignon, les groupes de l'Assemblée, le dossier noir, ton discours, du repos, les partenaires européens. Il faudra choisir.`,
    ref: { tpl: '_transition', p: { dossiers, consult } },
  });
  void T;
}

/** Les choix des jours de transition. */
export function transitionResolve(s: GameState, pl: Player, msgId: string, d: { acts?: string[]; sg?: string; dossiers?: Record<string, string>; consult?: string[] }): { ok: boolean; text: string; data?: any } {
  const m = pl.inbox.find((x) => x.id === msgId);
  if (!m || m.resolved || m.ref?.tpl !== '_transition') return { ok: false, text: 'C\'est déjà fait.' };
  const T = (pl.transition ??= { capital: 0, grace: 0, prep: 0 });
  const acts = [...new Set((d.acts ?? TRANS_ACTIONS.filter((t) => t.id !== 'dossier').map((t) => t.id)).filter((a) => TRANS_ACTIONS.some((t) => t.id === a)))].slice(0, TRANS_SLOTS);
  const x = ctxOf(s, pl);
  const lines: string[] = [];
  const p = m.ref.p as { dossiers: string[]; consult: string[] };
  for (const a of acts) {
    if (a === 'cabinet') {
      T.sg = SECRETAIRES.find((x2) => x2.id === d.sg)?.id ?? SECRETAIRES[0].id;
      const nm = SECRETAIRES.find((x2) => x2.id === T.sg)!.nom;
      lines.push(`👔 Ton cabinet est prêt. Secrétaire général : ${nm.charAt(0).toLowerCase() + nm.slice(1)}.`);
    }
    if (a === 'consultations') {
      const ids = (d.consult?.length ? d.consult : p.consult).slice(0, 2);
      T.consult = ids;
      for (const id of ids) pl.knowledge[id] = Math.max(pl.knowledge[id] ?? 0, 95);
      lines.push(`🤫 Consultations secrètes : ${ids.map((id) => `${s.pols[id]?.name} (ambition ${s.pols[id]?.stats.ambition}, loyauté ${s.pols[id]?.stats.loyaute})`).join(' ; ')}.`);
    }
    if (a === 'groupes') {
      T.groupes = true;
      lines.push('🏛️ Les groupes de ton camp sont sondés et ménagés : ils démarrent de meilleure humeur, et tu connais leurs voix au plus près.');
    }
    if (a === 'dossier') {
      const dd = (T.dossiers ??= []);
      for (const id of p.dossiers) {
        const def = DOSSIERS.find((x2) => x2.id === id);
        if (!def) continue;
        if ((d.dossiers?.[id] ?? 'reveler') === 'garder') {
          dd.push({ id, garder: true, day: s.day + R.int(60, 180) });
          lines.push(`🗂️ « ${def.texte} » Tu gardes ça pour toi.`);
        } else {
          applyEl(x, def.reveler.fx);
          const sortant = s.countries['250'].leaderId;
          if (def.reveler.fx.rel_sortant && sortant) addRel(s, pl, sortant, def.reveler.fx.rel_sortant, 'l\'héritage que tu lui reproches');
          if (def.reveler.fx.moral) T.prep += 0; // le moral de l'armée part un peu plus bas
          lines.push(`🗂️ « ${def.texte} » ${def.reveler.texte}`);
          addNews(s, '250', `L'héritage : ${def.texte.replace(/\.$/, '')}`, 'politique', 'Le Monde', 'neg');
        }
      }
    }
    if (a === 'discours') { T.prep = 0.2; lines.push('✍️ Ton discours d\'investiture est prêt : il portera davantage.'); }
    if (a === 'repos') { T.repos = true; T.grace += 7; lines.push('🛌 Tu arrives reposé·e : l\'usure du pouvoir attendra un peu.'); }
    if (a === 'partenaires') {
      applyEl(x, { rel: { '276': 10 }, deficit: -0.03, poids: 1 });
      lines.push('🇪🇺 Berlin et Bruxelles sont rassurés. Les marchés se calment.');
    }
  }
  if (!acts.includes('repos')) lines.push('Tu n\'as pas pris de repos : tu commences le mandat fatigué·e (usure +5).');
  T.done = true;
  m.resolved = 'ok';
  m.read = true;
  m.outcome = lines.join('\n');
  nudge(x.me, { cred: 0.5 });
  return { ok: true, text: lines.join('\n'), data: { lines } };
}

/** À l'entrée à l'Élysée : ce que la transition a préparé. */
function onEnter(s: GameState, pl: Player) {
  const e = pl.elysee!;
  const T = pl.transition;
  const g = s.govs['250'];
  if (T) {
    e.capital = clamp(e.capital + T.capital, 0, 100);
    if (g && T.grace) g.graceUntil = (g.graceUntil ?? s.day + 100) + T.grace;
    e.usure = T.repos || !T.done ? 0 : 5;
  }
  // le cabinet de l'Élysée
  const sg = SECRETAIRES.find((x) => x.id === T?.sg) ?? (T?.done ? SECRETAIRES[1] : { ...SECRETAIRES[R.int(0, 2)], comp: 55 });
  const g2 = () => (R.chance(0.5) ? 'F' : 'H');
  const name = () => {
    const gg = g2();
    return (gg === 'F' ? R.pick(['Claire', 'Sophie', 'Anne', 'Hélène', 'Nadia', 'Camille', 'Julie', 'Inès']) : R.pick(['Thomas', 'Pierre', 'Karim', 'Julien', 'Marc', 'Antoine', 'Hugo', 'Louis'])) + ' ' + R.pick(['Lefèvre', 'Martin', 'Durand', 'Benali', 'Moreau', 'Girard', 'Roux', 'Fontaine', 'Mercier', 'Perrin']);
  };
  e.cabinet = [
    { role: 'Secrétaire général', name: pl.staff.secretaire || name(), comp: sg.comp, loy: sg.loy, disc: sg.disc, risque: sg.risque },
    { role: 'Directeur de cabinet', name: name(), comp: R.int(55, 85), loy: R.int(55, 90), disc: R.int(50, 85), risque: R.int(10, 40) },
    { role: 'Conseiller spécial', name: pl.staff.conseiller || name(), comp: R.int(50, 85), loy: R.int(60, 95), disc: R.int(40, 80), risque: R.int(15, 50) },
    { role: 'Chef d\'état-major particulier', name: 'Général ' + name().split(' ')[1], comp: R.int(65, 90), loy: R.int(60, 90), disc: R.int(70, 95), risque: R.int(5, 20) },
    { role: 'Porte-parole de l\'Élysée', name: pl.staff.dircom || name(), comp: R.int(45, 85), loy: R.int(55, 90), disc: R.int(30, 75), risque: R.int(15, 45) },
  ];
}

/** Le discours d'investiture préparé porte davantage. */
export function transitionPrep(pl: Player) {
  return pl.transition?.prep ?? 0;
}

/** La campagne des législatives, jouée depuis l'Élysée après une dissolution. */
export function legcampDaily(s: GameState, pl: Player) {
  const c = s.countries['250'];
  if (!elyseeOn(s, pl) || c.electionType !== 'Législatives' || !c.nextElection) return;
  const key = Date.parse(c.nextElection);
  if (pl.flags.legcampFor === key % 100000) return;
  pl.flags.legcampFor = key % 100000;
  registerScenes();
  sendScene(s, pl, rdvDef('legcamp')!);
}

let hooked = false;
export function transitionHooks() {
  if (hooked) return;
  hooked = true;
  registerScenes();
  EL_HOOKS.enter = onEnter;
}
export { presidentPlayer, uid, fmtDay };
