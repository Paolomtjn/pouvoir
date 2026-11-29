// 2C · Les groupes d'intérêt et 2G · la rue : revendications, colère, contourner ou écouter,
// mouvements sociaux, formes de mobilisation, convergence des luttes, figures surgies de la rue.
import type { GameState, Player, Choice, Ideo } from './types';
import type { Ctx, Tpl } from './events';
import { schedule } from './events';
import { clamp } from './rng';
import { dist } from './ideology';
import { R, addNews, nudge, isHeadOfState, uid, candidacyOf, sendMsg } from './core';
import { genName } from './names';
import lobbiesJson from '../data/json/lobbies.json';

const ch = (id: string, label: string, tag?: string, cost?: number): Choice => ({ id, label, tag, cost });
export interface Lobby { id: string; name: string; kind: string; power: number; money: number; street: number; ideo: Partial<Ideo>; segs: Record<string, number>; demands: { text: string; type: 'law' | 'against' | 'tax'; ref: string }[]; rival?: string }
export const LOBBIES = (lobbiesJson as any).lobbies as Lobby[];

export function lobbyRel(s: GameState, pl: Player, id: string): number {
  const v = pl.lobbies?.[id];
  if (v !== undefined) return v;
  const l = LOBBIES.find((x) => x.id === id);
  return l ? Math.round(clamp(20 - dist(s.pols[pl.polId].ideo, l.ideo as Ideo) * 80, -40, 30)) : 0;
}
export function addLobby(s: GameState, pl: Player, id: string, d: number) {
  (pl.lobbies ??= {})[id] = clamp(lobbyRel(s, pl, id) + d, -100, 100);
}
/** Une loi adoptée : qui est content, qui est furieux (2C-02, 2C-20). */
export function lobbiesOnLaw(s: GameState, pl: Player, lawId: string) {
  for (const l of LOBBIES) {
    for (const d of l.demands) {
      if (d.ref !== lawId) continue;
      if (d.type === 'law') {
        addLobby(s, pl, l.id, 15);
        if (l.rival) addLobby(s, pl, l.rival, -6);
      }
      if (d.type === 'against') addLobby(s, pl, l.id, -20);
    }
  }
}
export function lobbiesOnTaxes(s: GameState, pl: Player, before: Record<string, number>, after: Record<string, number>) {
  for (const l of LOBBIES) for (const d of l.demands) {
    if (d.type !== 'tax') continue;
    const k = d.ref.slice(0, -1);
    const dir = d.ref.endsWith('+') ? 1 : -1;
    const delta = (after[k] ?? 0) - (before[k] ?? 0);
    if (delta) addLobby(s, pl, l.id, Math.sign(delta) === dir ? 10 : -10);
  }
}
/** 2C-18 : la moyenne des relations avec les corps intermédiaires. */
export function concertation(s: GameState, pl: Player) {
  return LOBBIES.reduce((a, l) => a + lobbyRel(s, pl, l.id) * l.power, 0) / LOBBIES.reduce((a, l) => a + l.power, 0);
}

const MOVES: Record<string, string> = { etudiants: 'Les étudiants', cheminots: 'Les cheminots', agriculteurs: 'Les agriculteurs', soignants: 'Les soignants', climat: 'Les jeunes pour le climat', routiers: 'Les routiers et les taxis', enseignants: 'Les enseignants' };
const FROM_LOBBY: Record<string, string> = { cgt: 'cheminots', fo: 'cheminots', fnsea: 'agriculteurs', ecolos: 'climat', medecins: 'soignants', taxis: 'routiers', parents: 'enseignants', droits: 'etudiants', cfdt: 'soignants' };

export function societeMonthly(s: GameState) {
  s.movements ??= [];
  for (const pl of s.players) {
    if (pl.gameOver || !isHeadOfState(s, pl)) continue;
    const g = s.govs[pl.countryId];
    const tension = g?.mods?.tension ?? 30;
    // les groupes fâchés descendent dans la rue, les groupes contents aident
    for (const l of LOBBIES) {
      const r = lobbyRel(s, pl, l.id);
      if (r < -40 && l.street > 40 && R.chance(0.3)) {
        const mid = FROM_LOBBY[l.id] ?? 'etudiants';
        const m = s.movements.find((x) => x.id === mid);
        if (m) m.strength = clamp(m.strength + 12, 0, 100);
        else s.movements.push({ id: mid, name: MOVES[mid], strength: 25 + l.street / 4, since: s.day });
        addNews(s, pl.countryId, `${l.name} appelle à la mobilisation contre le gouvernement`, 'social', 'franceinfo', 'neg');
      } else if (r > 40 && R.chance(0.15)) {
        if (l.money > 60) addNews(s, pl.countryId, `${l.name} salue la politique du gouvernement`, 'social', 'Les Échos', 'pos');
        if (g?.mods) g.mods.tension = clamp(g.mods.tension - 2, 0, 100);
      }
    }
    // 2C-18 : sans corps intermédiaires, personne n'aide à calmer la rue
    const conc = concertation(s, pl);
    if (g?.mods && tension > 60) g.mods.tension = clamp(g.mods.tension + (conc < -10 ? 3 : conc > 15 ? -3 : 0), 0, 100);
    // l'évolution des mouvements
    for (const m of s.movements) {
      m.strength = clamp(m.strength + (tension - 50) / 12 - 3 + R.normal(0, 3), 0, 100);
      if (m.strength >= 35 && R.chance(0.35)) schedule(s, pl, 'mvt_point', 0, { id: m.id });
      if (m.strength >= 65 && !pl.flags['figure_' + m.id] && R.chance(0.3)) {
        pl.flags['figure_' + m.id] = 1;
        schedule(s, pl, 'mvt_figure', 0, { id: m.id, nom: genName(R, R.chance(0.5) ? 'F' : 'H', 'France') });
      }
    }
    s.movements = s.movements.filter((m) => m.strength > 5);
    const strong = s.movements.filter((m) => m.strength >= 50);
    if (strong.length >= 2 && (pl.flags.convergence ?? -999) < s.day - 90) {
      pl.flags.convergence = s.day;
      schedule(s, pl, 'convergence', 0, { ids: strong.map((m) => m.id) });
    }
  }
}

export const SOCIETE_TEMPLATES: Tpl[] = [
  {
    id: 'mvt_point', who: 'chef', w: 0, cd: 0, followup: true,
    make: (x, p) => {
      const m = x.s.movements?.find((k) => k.id === p.id);
      if (!m) return null;
      const form = R.pick(['grève', 'manifestation', 'blocage', 'occupation', 'pétition']);
      const target = form === 'blocage' ? R.pick(['les raffineries', 'les ports', 'les dépôts de bus', 'les universités']) : '';
      const what = form === 'grève' ? 'une grève reconductible' : form === 'manifestation' ? 'une grande manifestation nationale' : form === 'blocage' ? `le blocage de ${target}` : form === 'occupation' ? 'l\'occupation de plusieurs sites' : 'une pétition qui dépasse le million de signatures';
      return { from: 'conseiller', role: 'Ministre de l\'Intérieur', subject: `${m.name} : ${what}`, body: `${m.name} (force ${Math.round(m.strength)}/100) passent à l'action : ${what}.${form === 'manifestation' ? ' Des casseurs sont annoncés en marge du cortège.' : ''}`, choices: [ch('recevoir', 'Recevoir les représentants', 'Dialogue', 1), ch('ceder', 'Lâcher du lest', 'Concession'), ch('fermete', form === 'manifestation' ? 'Condamner les casseurs et tenir bon' : 'Tenir bon', 'Fermeté')], p: { ...p, form, target } };
    },
    res: {
      recevoir: (x, p) => { const m = x.s.movements!.find((k) => k.id === p.id); if (m) m.strength -= 10; return 'La rencontre fait baisser la pression.'; },
      ceder: (x, p) => { const m = x.s.movements!.find((k) => k.id === p.id); if (m) m.strength -= 25; if (x.gov?.mods) x.gov.mods.deficit += 0.05; nudge(x.me, { cred: -1 }); return 'Tu cèdes en partie : le mouvement recule.'; },
      fermete: (x, p) => {
        const m = x.s.movements!.find((k) => k.id === p.id);
        if (m) m.strength += 8;
        if (p.form === 'blocage' && p.target === 'les raffineries') { x.c.approval = clamp(x.c.approval - 2, 1, 97); return 'Les stations-service sont à sec. Les Français râlent.'; }
        if (p.form === 'blocage' && p.target === 'les ports' && x.gov?.mods) x.gov.mods.growth -= 0.05;
        if (p.form === 'manifestation' && R.chance(0.4)) { x.c.approval = clamp(x.c.approval - 1, 1, 97); return 'Des débordements éclatent. Les images tournent en boucle.'; }
        return 'Tu tiens bon. Le mouvement se durcit.';
      },
    },
  },
  {
    id: 'mvt_figure', who: 'chef', w: 0, cd: 0, followup: true,
    make: (x, p) => ({ from: 'conseiller', role: 'Renseignement', subject: `${p.nom}, la nouvelle figure de la rue`, body: `Le mouvement s'est trouvé un porte-parole improvisé : ${p.nom}, inconnu·e il y a un mois, passe sur toutes les chaînes.`, choices: [ch('recevoir', 'Le/la recevoir à l\'Élysée', 'Dialogue'), ch('rallier', 'Lui proposer une place', 'Récupération'), ch('attendre', 'Attendre que le mouvement se divise', 'Patience')], p }),
    res: {
      recevoir: (x, p) => { const m = x.s.movements!.find((k) => k.id === p.id); if (m) m.strength -= 12; return 'La rencontre est filmée. Le mouvement gagne en légitimité, mais baisse d\'un ton.'; },
      rallier: (x, p) => { const m = x.s.movements!.find((k) => k.id === p.id); if (R.chance(0.45)) { if (m) m.strength -= 30; return `${p.nom} accepte. Une partie du mouvement crie à la trahison, l'autre rentre chez elle.`; } if (m) m.strength += 10; return `${p.nom} refuse publiquement : « On ne nous achète pas. »`; },
      attendre: (x, p) => { const m = x.s.movements!.find((k) => k.id === p.id); if (m) m.strength += R.chance(0.5) ? -15 : 8; return 'Tu attends. Les porte-parole commencent à se déchirer… ou pas.'; },
    },
  },
  {
    id: 'convergence', who: 'chef', w: 0, cd: 0, followup: true,
    make: (x, p) => {
      const names = (p.ids as string[]).map((id) => MOVES[id] ?? id).join(', ');
      x.c.approval = clamp(x.c.approval - 4, 1, 97);
      if (x.gov?.mods) x.gov.mods.tension = clamp(x.gov.mods.tension + 15, 0, 100);
      addNews(x.s, x.c.id, `Convergence des luttes : ${names} défilent ensemble`, 'social', 'Le Monde', 'neg');
      return { from: 'conseiller', role: 'Cellule de crise', subject: 'La convergence des luttes', body: `Le scénario redouté : ${names} se rejoignent dans un mouvement commun. Des millions de personnes dans la rue. C'est le danger maximal pour un gouvernement.`, choices: [ch('tous', 'Des concessions à tout le monde', 'Apaisement'), ch('diviser', 'Négocier avec un seul pour diviser', 'Habileté', 1), ch('repression', 'Interdire les rassemblements', 'Répression')], urgent: true, p };
    },
    res: {
      tous: (x) => { for (const m of x.s.movements ?? []) m.strength -= 25; if (x.gov?.mods) { x.gov.mods.deficit += 0.3; x.gov.mods.tension -= 20; } return 'Les concessions coûtent cher, mais la rue se vide.'; },
      diviser: (x, p) => { const m = x.s.movements?.find((k) => k.id === p.ids[0]); if (m) m.strength -= 40; if (R.chance(0.6)) { for (const k of x.s.movements ?? []) k.strength -= 10; return 'La manœuvre réussit : le front se fissure.'; } return 'La manœuvre est éventée. Les autres se sentent trahis.'; },
      repression: (x) => { x.c.democracy = clamp(x.c.democracy - 5, 0, 100); for (const m of x.s.movements ?? []) m.strength += 5; x.c.approval = clamp(x.c.approval - 3, 1, 97); return 'Les interdictions ne sont pas respectées. Affrontements dans tout le pays.'; },
    },
  },
  {
    id: 'syndicats_choix', who: 'chef', w: 0, cd: 0, followup: true,
    make: () => ({ from: 'conseiller', role: 'Ministre du Travail', subject: 'Avec qui signer ?', body: 'Les syndicats sont reçus. Un accord est possible, mais ils ne veulent pas la même chose : signer avec l\'un peut fâcher l\'autre.', choices: [ch('cfdt', 'Signer avec la CFDT (réformiste)', 'Réforme'), ch('cgt', 'Céder aux demandes de la CGT', 'Social'), ch('tous', 'Chercher l\'unanimité', 'Unité', 1)] }),
    res: {
      cfdt: (x) => { addLobby(x.s, x.pl, 'cfdt', 15); addLobby(x.s, x.pl, 'cgt', -10); if (x.gov?.mods) x.gov.mods.tension -= 5; return 'Accord signé avec la CFDT. La CGT dénonce une trahison.'; },
      cgt: (x) => { addLobby(x.s, x.pl, 'cgt', 15); addLobby(x.s, x.pl, 'medef', -10); if (x.gov?.mods) { x.gov.mods.tension -= 10; x.gov.mods.deficit += 0.1; } return 'La CGT obtient gain de cause. Le patronat fulmine.'; },
      tous: (x) => { if (R.chance(0.4)) { for (const id of ['cgt', 'cfdt', 'fo']) addLobby(x.s, x.pl, id, 8); if (x.gov?.mods) x.gov.mods.tension -= 12; return 'Miracle : tous les syndicats signent.'; } return 'L\'unanimité échoue. Chacun repart fâché.'; },
    },
  },
  {
    id: 'economiste', who: 'candidat', w: 0.6, cd: 120,
    cond: (x) => x.c.id === '250' && !!candidacyOf(x.s, x.me.id),
    make: (x) => {
      const nom = genName(R, R.chance(0.4) ? 'F' : 'H', 'France');
      const nobel = R.chance(0.2);
      const center = Math.abs(x.me.ideo.eco) < 40;
      const good = R.chance(center ? 0.6 : 0.35);
      return { from: nom, role: nobel ? 'Économiste, prix Nobel' : 'Économiste vedette', subject: `${nobel ? 'Un prix Nobel' : 'Un économiste vedette'} ${good ? 'salue' : 'démolit'} ton programme`, body: `Sur les plateaux, ${nom} (personnage fictif) ${good ? 'juge ton programme « sérieux et finançable »' : 'qualifie ton programme d\'« irréaliste, il manque 50 milliards »'}.`, choices: [ch('relayer', good ? 'Relayer partout' : 'Répondre point par point', 'Com'), ch('ignorer', 'Ne pas commenter')], p: { good, nobel } };
    },
    res: {
      relayer: (x, p) => { nudge(x.me, { cred: p.good ? (p.nobel ? 4 : 2) : R.chance(0.5) ? 1 : -2 }); return p.good ? 'Ce soutien vaut de l\'or.' : 'Le débat d\'experts tourne… à moitié en ta faveur.'; },
      ignorer: (x, p) => { nudge(x.me, { cred: p.good ? 1 : -1.5 }); return 'Tu laisses dire.'; },
    },
  },
  {
    id: 'registre_rdv', who: 'any', w: 0, cd: 0, followup: true,
    make: (x, p) => ({ from: 'dircom', role: 'Revue de presse', subject: 'Le registre de tes rendez-vous fait jaser', body: `Le registre public de tes rendez-vous montre que tu as rencontré « ${p.name} » ${p.n} fois en trois mois. La presse parle d'influence.`, choices: [ch('transparence', 'Publier le contenu des rencontres', 'Transparence'), ch('rien', 'Ne rien dire')], p }),
    res: {
      transparence: (x) => { nudge(x.me, { cred: 1 }); return 'Ta transparence désamorce la polémique.'; },
      rien: (x) => { nudge(x.me, { cred: -2, symp: -1 }); return 'Le soupçon s\'installe.'; },
    },
  },
];

/** 2C-18 / 2C-22 : consulter un groupe (action de l'agenda). */
export function consult(s: GameState, pl: Player, id: string): string {
  const l = LOBBIES.find((x) => x.id === id);
  if (!l) return 'Groupe inconnu.';
  addLobby(s, pl, id, 8);
  const k = 'rdv_' + id;
  pl.flags[k] = (pl.flags[k] ?? 0) + 1;
  pl.flags[k + '_d'] ??= s.day;
  if (s.day - pl.flags[k + '_d'] > 90) {
    pl.flags[k] = 1;
    pl.flags[k + '_d'] = s.day;
  }
  if (pl.flags[k] >= 4 && R.chance(0.5)) schedule(s, pl, 'registre_rdv', 1, { name: l.name, n: pl.flags[k] });
  if (l.rival) addLobby(s, pl, l.rival, -3);
  return `Tu reçois ${l.name}. Ils te présentent leurs demandes : ${l.demands.map((d) => d.text.toLowerCase()).join(' ; ')}.`;
}
export { uid, sendMsg };
