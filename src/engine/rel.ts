// 2D · Ton réseau : relations, rancunes, faveurs, SMS des personnalités, ripostes des IA (2J-04).
import type { GameState, Player, Choice } from './types';
import type { Ctx, Tpl } from './events';
import { schedule } from './events';
import { clamp, hashStr } from './rng';
import { dist } from './ideology';
import { R, addNews, candidacyOf, nudge, uid, pollOf } from './core';
import { setRelHooks } from './dataev';

const ch = (id: string, label: string, tag?: string, cost?: number): Choice => ({ id, label, tag, cost });

export function relOf(s: GameState, pl: Player, polId: string): number {
  const v = pl.rel?.[polId];
  if (v !== undefined) return v;
  const me = s.pols[pl.polId];
  const p = s.pols[polId];
  if (!p || !me) return 0;
  const same = !!p.partyId && p.partyId === me.partyId;
  const base = same ? 30 : 35 - dist(me.ideo, p.ideo) * 140;
  return Math.round(clamp(base + ((hashStr(pl.polId + polId) % 21) - 10), -45, 55));
}
export function addRel(s: GameState, pl: Player, polId: string, d: number, why: string) {
  if (!s.pols[polId] || polId === pl.polId || !d) return;
  const before = relOf(s, pl, polId);
  const after = clamp(before + d, -100, 100);
  (pl.rel ??= {})[polId] = Math.round(after * 10) / 10;
  (pl.relLog ??= []).unshift({ day: s.day, polId, d: Math.round(d), why });
  if (pl.relLog.length > 300) pl.relLog.length = 300;
  const p = s.pols[polId];
  if (before > -40 && after <= -40) sms(s, pl, polId, R.pick([`Tu viens de te faire un ennemi. Je n'oublierai pas.`, `Après ce que tu as fait, ne compte plus sur moi.`, `On en reparlera. Crois-moi.`]), 'neg');
  if (before < 50 && after >= 50) sms(s, pl, polId, R.pick([`Merci pour tout. Tu peux compter sur moi.`, `On fait du bon travail ensemble. Déjeuner bientôt ?`, `Je ne l'oublierai pas. Bravo.`]), 'pos');
  void p;
}
export type LinkType = 'ami' | 'allie' | 'neutre' | 'rival' | 'ennemi' | 'mentor' | 'protege';
export function linkOf(s: GameState, pl: Player, polId: string): LinkType {
  if (pl.mentorId === polId) return 'mentor';
  const v = relOf(s, pl, polId);
  if (v >= 60) return 'ami';
  if (v >= 25) return 'allie';
  if (v <= -60) return 'ennemi';
  if (v <= -25) return 'rival';
  return 'neutre';
}
export function grudge(s: GameState, pl: Player, polId: string, v: number, why: string) {
  if (!s.pols[polId] || s.pols[polId].playerId) return;
  const g = ((pl.grudges ??= {})[polId] ??= { v: 0, why, day: s.day });
  g.v = clamp(g.v + v, 0, 100);
  if (v > 0) {
    g.why = why;
    g.day = s.day;
  }
  if (g.v <= 0) delete pl.grudges[polId];
}
export function favor(pl: Player, polId: string, n: number) {
  (pl.favors ??= {})[polId] = (pl.favors[polId] ?? 0) + n;
  if (!pl.favors[polId]) delete pl.favors[polId];
}
export function sms(s: GameState, pl: Player, fromPolId: string, text: string, tone: 'pos' | 'neg' | 'neu' = 'neu') {
  (pl.sms ??= []).unshift({ id: uid(s, 'sms'), day: s.day, from: fromPolId, text, tone });
  if (pl.sms.length > 120) pl.sms.length = 120;
}

// branchement dans les événements en données (effets rel et grudge)
setRelHooks(
  (x, polId, d, why) => addRel(x.s, x.pl, polId, d, why),
  (x, polId, d, why) => grudge(x.s, x.pl, polId, d, why),
);

/** Appelé après une attaque du joueur contre une personnalité. */
export function onAttack(s: GameState, pl: Player, polId: string) {
  addRel(s, pl, polId, -15, 'Tu l\'as attaqué·e');
  grudge(s, pl, polId, 18, 'ton attaque');
  const p = s.pols[polId];
  if (p && !p.playerId) {
    sms(s, pl, polId, R.pick(['Belle attaque. Tu vas le regretter.', 'Tu viens de faire une grosse erreur.', 'Je te réponds demain. Prépare-toi.', 'Tu n\'as vraiment aucune limite.']), 'neg');
    schedule(s, pl, 'riposte', R.int(1, 4), { id: polId });
  }
}
export function onLunch(s: GameState, pl: Player, polId: string) {
  const v = relOf(s, pl, polId);
  // 2D-06 la familiarité : plus vous êtes proches, plus le déjeuner compte
  addRel(s, pl, polId, 6 + Math.max(0, v) / 15, 'Un déjeuner ensemble');
  if (pl.grudges?.[polId]) grudge(s, pl, polId, -8, '');
}
export function onAppoint(s: GameState, pl: Player, polId: string) {
  addRel(s, pl, polId, 20, 'Tu l\'as nommé·e');
  favor(pl, polId, 1);
  sms(s, pl, polId, R.pick(['Merci pour ta confiance. Je ne te décevrai pas.', 'Quel honneur. Je suis à ta disposition.', 'Merci. Je saurai m\'en souvenir.']), 'pos');
}

const last = (n: string) => n.split(' ').slice(-1)[0];

export const REL_TEMPLATES: Tpl[] = [
  {
    id: 'riposte', who: 'any', w: 0, cd: 0, followup: true,
    make: (x, p) => {
      const r = x.s.pols[p.id];
      if (!r || !r.alive) return null;
      const weak = x.me.skeletons.find((k) => !k.exposed);
      const kind = weak && R.chance(0.25) ? 'affaire' : R.chance(0.5) ? 'faille' : 'communique';
      if (kind === 'affaire' && weak) {
        weak.exposed = true;
        nudge(x.me, { symp: -weak.severity * 1.5, cred: -weak.severity });
        addNews(x.s, x.c.id, `${r.name} contre-attaque : il/elle ressort ${weak.label.toLowerCase()}`, 'polemique', undefined, 'neg');
      } else if (kind === 'faille') {
        const worst = Object.entries(x.me.stats).sort((a, b) => a[1] - b[1])[0][0];
        const what: Record<string, string> = { competence: 'ton manque de compétence', integrite: 'tes casseroles', eloquence: 'tes bafouillages', charisme: 'ton manque de charisme', loyaute: 'tes trahisons', reseau: 'ton isolement', ambition: 'ton ambition dévorante', imprevisibilite: 'tes volte-face' };
        nudge(x.me, { cred: -1.5, symp: -1 });
        addNews(x.s, x.c.id, `${r.name} riposte et vise ${what[worst] ?? 'tes contradictions'}`, 'campagne');
      } else {
        nudge(x.me, { symp: -0.5 });
        addNews(x.s, x.c.id, `${r.name} répond à ${x.me.name} : « ${R.pick(['Des attaques indignes', 'Je ne descendrai pas à ce niveau', 'Les Français jugeront', 'Quand on n\'a pas de projet, on attaque'])} »`, 'campagne');
      }
      return {
        from: r.name, role: 'Riposte', subject: `${r.name} te répond`,
        body: kind === 'affaire' ? `${last(r.name)} a ressorti une vieille histoire sur toi. Tes adversaires ont de la mémoire.` : kind === 'faille' ? `${last(r.name)} t'attaque sur ton point faible. Les plateaux reprennent l'angle.` : `${last(r.name)} répond par un communiqué. Rien de grave.`,
        choices: [ch('repondre', 'Répliquer encore', 'Escalade'), ch('calmer', 'Ne pas répondre', 'Hauteur')],
        p,
      };
    },
    res: {
      repondre: (x, p) => {
        nudge(x.me, { noto: 1 });
        addRel(x.s, x.pl, p.id, -8, 'L\'escalade');
        grudge(x.s, x.pl, p.id, 8, 'l\'escalade');
        return 'L\'échange continue sur les plateaux.';
      },
      calmer: (x) => {
        nudge(x.me, { cred: 0.5 });
        return 'Tu prends de la hauteur.';
      },
    },
  },
  {
    id: 'oblige_reclame', who: 'any', w: 0.7, cd: 120,
    cond: (x) => Object.entries(x.pl.favors ?? {}).some(([id, n]) => n < 0 && x.s.pols[id]?.alive),
    make: (x) => {
      const id = Object.entries(x.pl.favors ?? {}).filter(([i, n]) => n < 0 && x.s.pols[i]?.alive)[0][0];
      const p = x.s.pols[id];
      const what = R.pick(x.chef ? ['un ministère pour un de ses proches', 'que tu retires une réforme qui fâche sa région', 'une circonscription en or aux prochaines législatives'] : ['ton soutien public dans sa bataille interne', 'une place en haut de ta liste', 'que tu ne te présentes pas contre son protégé']);
      return {
        from: p.name, role: 'Tu lui dois un service', subject: `${p.name} réclame son dû`,
        body: `Tu te souviens ? ${last(p.name)} t'a aidé·e. Aujourd'hui, il/elle demande ${what}. Refuser, c'est te faire un ennemi.`,
        choices: [ch('payer', 'Rendre le service', 'Loyauté'), ch('refuser', 'Refuser', 'Ingratitude')],
        p: { id },
        urgent: true,
      };
    },
    res: {
      payer: (x, p) => {
        favor(x.pl, p.id, 1);
        addRel(x.s, x.pl, p.id, 10, 'Tu as rendu le service');
        nudge(x.me, { cred: -1 });
        return 'Dette payée. Ça t\'a coûté un peu, mais tu as un allié solide.';
      },
      refuser: (x, p) => {
        favor(x.pl, p.id, 1);
        addRel(x.s, x.pl, p.id, -35, 'Tu as refusé de rendre le service');
        grudge(x.s, x.pl, p.id, 30, 'ton ingratitude');
        return 'Tu refuses. Il/elle s\'en souviendra longtemps.';
      },
    },
  },
  {
    id: 'baiser_judas', who: 'any', w: 0.25, cd: 700,
    cond: (x) => Object.entries(x.pl.rel ?? {}).some(([id, v]) => v >= 45 && x.s.pols[id]?.alive && !x.s.pols[id].playerId) && (!!candidacyOf(x.s, x.me.id) || x.chef),
    make: (x) => {
      const id = Object.entries(x.pl.rel ?? {}).filter(([i, v]) => v >= 45 && x.s.pols[i]?.alive && !x.s.pols[i].playerId).sort((a, b) => b[1] - a[1])[0][0];
      const p = x.s.pols[id];
      const c = candidacyOf(x.s, x.me.id);
      if (c) c.momentum -= 0.05;
      if (x.chef) x.c.approval = clamp(x.c.approval - 3, 1, 97);
      nudge(x.me, { cred: -2 });
      x.pl.rel![id] = -70;
      addNews(x.s, x.c.id, `Coup de théâtre : ${p.name}, fidèle de toujours, lâche ${x.me.name}`, 'politique', 'Le Monde', 'neg');
      return { from: p.name, role: 'Trahison', subject: `${p.name} te trahit`, body: `Au pire moment, ${last(p.name)} — ton allié·e de toujours — annonce qu'il/elle ne te soutient plus et rejoint le camp d'en face. Le choc est immense.`, choices: [ch('digne', 'Rester digne', 'Hauteur'), ch('balancer', 'Tout raconter sur lui/elle', 'Vengeance')], p: { id }, urgent: true };
    },
    res: {
      digne: (x) => {
        nudge(x.me, { symp: 2 });
        return 'Ta dignité est saluée.';
      },
      balancer: (x, p) => {
        nudge(x.s.pols[p.id], { symp: -4, cred: -3 });
        nudge(x.me, { symp: -1 });
        return 'Tu règles tes comptes en public. Le spectacle n\'est pas joli.';
      },
    },
  },
  {
    id: 'parrain_offre', who: 'any', w: 0.5, cd: 600,
    cond: (x) => !x.pl.mentorId && !x.chef && x.me.notoriete < 70 && !!x.party && Object.values(x.s.pols).some((p) => p.partyId === x.party!.id && p.notoriete > 70 && p.id !== x.me.id && !p.playerId && p.alive),
    make: (x) => {
      const m = Object.values(x.s.pols).filter((p) => p.partyId === x.party!.id && p.notoriete > 70 && p.id !== x.me.id && !p.playerId && p.alive).sort((a, b) => b.notoriete - a.notoriete)[0];
      return { from: m.name, role: 'Une grande figure de ton camp', subject: `${m.name} veut te prendre sous son aile`, body: `${last(m.name)} t'a remarqué·e. « Rejoins mon équipe, je t'ouvrirai les portes. » Son soutien te fera monter… et sa chute t'entraînerait.`, choices: [ch('oui', 'Accepter son parrainage', 'Clan'), ch('non', 'Rester indépendant·e', 'Liberté')], p: { id: m.id } };
    },
    res: {
      oui: (x, p) => {
        x.pl.mentorId = p.id;
        addRel(x.s, x.pl, p.id, 30, 'Il/elle est ton parrain');
        nudge(x.me, { noto: 4, cred: 2 });
        return 'Te voilà dans son clan. Les portes s\'ouvrent.';
      },
      non: (x, p) => {
        addRel(x.s, x.pl, p.id, -5, 'Tu as refusé son parrainage');
        return 'Tu restes libre.';
      },
    },
  },
  {
    id: 'club_influence', who: 'any', w: 0.35, cd: 900,
    cond: (x) => x.me.notoriete > 45,
    make: () => ({ from: 'secretaire', role: 'Un cercle très discret', subject: 'Une invitation dans un club d\'influence', body: 'Un cercle discret où se croisent patrons, hauts fonctionnaires, journalistes et politiques t\'invite à le rejoindre. Les dîners ont lieu une fois par mois.', choices: [ch('oui', 'Y entrer', 'Réseau'), ch('non', 'Décliner', 'Prudence')] }),
    res: {
      oui: (x) => {
        x.me.stats.reseau = clamp(x.me.stats.reseau + 6, 0, 99);
        (x.pl.secrets ??= []).push({ id: uid(x.s, 'sec'), kind: 'club', label: 'Membre d\'un club d\'influence très discret', level: 1, day: x.s.day, accomplices: [], stage: 'cache', gris: true });
        return 'Ton carnet d\'adresses s\'épaissit. Si ça se sait, on parlera d\'entre-soi. (Noté dans « Pas illégal, mais… ».)';
      },
      non: () => 'Tu restes à l\'écart.',
    },
  },
];

/** Chaque mois : les rancunes s'estompent lentement, les ennemis frappent, le parrain aide (ou entraîne). */
export function relMonthly(s: GameState, pl: Player) {
  const me = s.pols[pl.polId];
  for (const [id, g] of Object.entries(pl.grudges ?? {})) {
    g.v -= 1.2;
    if (g.v <= 0) delete pl.grudges![id];
    else if (g.v >= 30 && R.chance(g.v / 400) && s.pols[id]?.alive) schedule(s, pl, 'vengeance', 0, { rivalId: id, rival: s.pols[id].name, why: g.why });
  }
  if (pl.mentorId) {
    const m = s.pols[pl.mentorId];
    if (!m?.alive || m.sympathie < -40 || m.skeletons.filter((k) => k.exposed).length >= 2) {
      nudge(me, { cred: -3, noto: -1 });
      pl.mentorId = undefined;
      sms(s, pl, m?.id ?? '', 'Je suis désolé·e. Ma chute va te coûter cher. Bonne chance.', 'neg');
    } else nudge(me, { noto: 0.6, cred: 0.3 });
  }
  // amitiés au-delà des partis (2D-05) : utiles, mais suspectes dans ton camp
  const crossFriends = Object.entries(pl.rel ?? {}).filter(([id, v]) => v >= 60 && s.pols[id]?.partyId && s.pols[id].partyId !== me.partyId).length;
  if (crossFriends) pl.partyConfidence = clamp((pl.partyConfidence ?? 60) - crossFriends * 0.4, 0, 100);
  // les personnalités écrivent de temps en temps
  if (R.chance(0.45)) {
    const known = Object.entries(pl.rel ?? {}).filter(([id]) => s.pols[id]?.alive && !s.pols[id].playerId);
    if (known.length) {
      const [id, v] = R.pick(known);
      if (v >= 25) sms(s, pl, id, R.pick(['On se fait un déjeuner la semaine prochaine ?', 'Bien joué hier soir.', 'Je te soutiens, tiens bon.', 'Tu as vu le dernier sondage ? On peut faire quelque chose ensemble.']), 'pos');
      else if (v <= -25) sms(s, pl, id, R.pick(['Ton petit numéro de la semaine dernière, je l\'ai noté.', 'Tu devrais faire attention à ce que tu dis.', 'On ne joue pas dans la même cour.']), 'neg');
    }
  }
}

/** Quand une élection est gagnée ou perdue, le téléphone vibre. */
export function smsAfterElection(s: GameState, winnerId: string) {
  for (const pl of s.players) {
    const me = s.pols[pl.polId];
    const won = winnerId === me.id;
    const allies = Object.values(s.pols).filter((p) => p.alive && !p.playerId && p.countryId === me.countryId && p.notoriete > 50).sort(() => R.next() - 0.5).slice(0, 4);
    for (const p of allies) {
      const v = relOf(s, pl, p.id);
      if (won) sms(s, pl, p.id, v > 20 ? R.pick(['Félicitations ! Une immense victoire.', 'Bravo. Je suis fier/fière de toi.', 'Quelle soirée ! Félicitations.']) : R.pick(['Félicitations. Je resterai vigilant·e.', 'Bravo. On se retrouvera dans l\'opposition.']), v > 20 ? 'pos' : 'neu');
      else if (v > 20) sms(s, pl, p.id, R.pick(['Courage. Ce n\'est que partie remise.', 'Je suis avec toi ce soir.', 'Tu as fait une belle campagne.']), 'pos');
    }
  }
}
export { pollOf };
