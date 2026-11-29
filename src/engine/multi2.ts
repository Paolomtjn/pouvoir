// Jouer à deux, saison 2 : la sélection de départ (2P-01), le traître caché (2P-02), la coopération (2P-03),
// la bataille de la petite phrase (2P-04), le handicap (2P-08), la cérémonie de fin (2P-10), le débat surprise (2P-11),
// le soutien d'une IA contre l'autre joueur (2P-12).
import type { GameState, Player, Choice } from './types';
import type { Ctx, Tpl } from './events';
import { schedule } from './events';
import { Rng, clamp, hashStr } from './rng';
import { R, addNews, nudge, sendMsg, candidacyOf } from './core';
import { mkStaff } from './v3';
import { addRel, favor } from './rel';
import { DEPTS, REGION_NAMES } from '../data/departements';

const ch = (id: string, label: string, tag?: string, cost?: number): Choice => ({ id, label, tag, cost });

/** 2P-01 : prépare la sélection de départ (les deux joueurs choisissent à tour de rôle). */
export function startDraft(s: GameState) {
  if (s.players.length < 2 || s.draft) return;
  const rng = new Rng(hashStr('draft' + s.seed));
  const staff = Array.from({ length: 6 }, (_, i) => mkStaff(rng, ['directeur', 'dircom', 'plume', 'tresorier', 'numerique', 'conseiller'][i], 'France', 66));
  const allies = Object.values(s.pols).filter((p) => p.countryId === '250' && p.alive && !p.playerId && p.notoriete > 45).sort((a, b) => b.notoriete - a.notoriete).slice(4, 10);
  const regions = Object.keys(REGION_NAMES).sort(() => rng.next() - 0.5).slice(0, 6);
  s.draft = {
    pool: [
      ...staff.map((m) => ({ kind: 'staff' as const, id: m.id, label: `${m.name} — ${m.role} (talent ${m.talent})`, data: m })),
      ...allies.map((p) => ({ kind: 'allie' as const, id: p.id, label: `${p.name} (${p.partyId ? s.parties[p.partyId]?.short : 'SE'}) comme allié·e` })),
      ...regions.map((r) => ({ kind: 'region' as const, id: r, label: `Région forte : ${REGION_NAMES[r]}` })),
    ],
    picks: { p1: [], p2: [] },
    turn: 'p1',
    round: 0,
  };
}
export function draftPick(s: GameState, pl: Player, id: string): string {
  const d = s.draft;
  if (!d || d.done) return 'La sélection est terminée.';
  if (d.turn !== pl.id) return 'Ce n\'est pas ton tour.';
  const item = d.pool.find((x) => x.id === id);
  if (!item) return 'Déjà pris.';
  d.pool = d.pool.filter((x) => x.id !== id);
  d.picks[pl.id].push(item.label);
  if (item.kind === 'staff') {
    (pl.staffV3 ??= []).push(item.data);
    pl.staffV3 = pl.staffV3.filter((m, i, a) => a.findIndex((z) => z.role === m.role) === i || m === item.data);
  }
  if (item.kind === 'allie') {
    addRel(s, pl, id, 45, 'Allié·e choisi·e au départ');
    favor(pl, id, 1);
  }
  if (item.kind === 'region') {
    pl.flags['region_' + id] = 1;
    for (const dp of DEPTS.filter((x) => x.region === id)) (pl.visits ??= {})[dp.code] = (pl.visits[dp.code] ?? 0) + 3;
  }
  d.round++;
  d.turn = d.turn === 'p1' ? 'p2' : 'p1';
  if (d.round >= 6) {
    d.done = true;
    for (const p of s.players) sendMsg(s, p, { kind: 'info', from: 'Pouvoir', role: 'Sélection de départ', subject: 'La sélection est terminée', body: 'Vos équipes, vos alliés et vos régions fortes sont en place. Que la meilleure gagne !', read: false });
  }
  return `Tu choisis : ${item.label}.`;
}

/** 2P-02 : le traître caché. */
export function setupTraitor(s: GameState) {
  if (s.players.length < 2 || s.traitor) return;
  const t = R.pick(s.players);
  const from = s.day + R.int(90, 150);
  s.traitor = { playerId: t.id, from, to: from + R.int(40, 70) };
  t.objectives.push({ id: 'traitre', label: 'Objectif secret : trahir l\'autre joueur pendant la fenêtre indiquée', done: false });
  sendMsg(s, t, { kind: 'event', urgent: true, from: 'Une voix dans l\'ombre', role: 'Objectif secret', subject: 'Tu es le traître', body: `Objectif secret : trahir l'autre joueur (rompre un pacte, l'attaquer, le dénoncer ou le déstabiliser) entre le jour ${from} et le jour ${s.traitor.to} de la partie. Réussite : +50 points. Mais il peut te démasquer avant…`, choices: [{ id: 'ok', label: 'Compris' }], ref: { tpl: '_ok', p: {} } });
  const other = s.players.find((p) => p.id !== t.id);
  for (const p of s.players) if (p !== t) sendMsg(s, p, { kind: 'info', from: 'Une voix dans l\'ombre', role: 'Méfiance', subject: 'L\'un de vous est peut-être un traître', body: 'Un des deux joueurs a peut-être reçu l\'ordre secret de trahir l\'autre. Tu peux l\'accuser une fois (action « Accuser de trahison »). Si tu as raison, il perd des points. Si tu te trompes, c\'est toi qui en perds.', read: false });
  void other;
}
/** Appelé à chaque coup bas contre l'autre joueur. */
export function traitorCheck(s: GameState, pl: Player) {
  const t = s.traitor;
  if (!t || t.done || t.playerId !== pl.id) return;
  if (s.day >= t.from && s.day <= t.to) {
    t.done = true;
    pl.score += 50;
    const o = pl.objectives.find((x) => x.id === 'traitre');
    if (o) o.done = true;
    for (const p of s.players) sendMsg(s, p, { kind: 'info', from: 'Une voix dans l\'ombre', role: 'Trahison', subject: p === pl ? 'Trahison accomplie (+50 points)' : 'Tu as été trahi·e !', body: p === pl ? 'Mission accomplie.' : `${s.pols[pl.polId].name} était le traître. Trop tard pour l'accuser.`, read: false });
  }
}
export function accuse(s: GameState, pl: Player): string {
  const t = s.traitor;
  if (!t) return 'Il n\'y a pas de traître dans cette partie.';
  if (t.accused) return 'Tu as déjà accusé.';
  t.accused = pl.id;
  const other = s.players.find((p) => p.id !== pl.id)!;
  if (t.playerId === other.id && !t.done) {
    t.done = true;
    pl.score += 30;
    other.score -= 30;
    sendMsg(s, other, { kind: 'info', from: 'Une voix dans l\'ombre', role: 'Démasqué·e', subject: 'Tu as été démasqué·e', body: `${s.pols[pl.polId].name} t'a démasqué·e avant ta trahison (−30 points).`, read: false });
    return 'Bien vu ! L\'autre joueur était le traître (+30 points).';
  }
  pl.score -= 20;
  return 'Raté : l\'autre joueur n\'était pas (ou plus) le traître (−20 points).';
}

/** 2P-08 : le handicap pour équilibrer. */
export function applyHandicap(s: GameState, pid: string) {
  const pl = s.players.find((p) => p.id === pid);
  if (!pl) return;
  const me = s.pols[pl.polId];
  nudge(me, { noto: 10, cred: 5 });
  if (pl.partyId) s.parties[pl.partyId].treasury += 0.5;
  (pl.staffV3 ??= []).push(mkStaff(new Rng(hashStr('hc' + pid)), 'porteparole', 'France', 70));
  pl.creneauxMax += 1;
}

/** 2P-04 : le même jour, deux petites phrases : la presse n'en retient qu'une. */
export function multi2Daily(s: GameState) {
  if (s.players.length < 2) return;
  const [a, b] = s.players;
  if (a.pp && b.pp && a.pp.day === s.day && b.pp.day === s.day) {
    const sa = s.pols[a.polId].notoriete + s.pols[a.polId].credibilite + R.normal(0, 15);
    const sb = s.pols[b.polId].notoriete + s.pols[b.polId].credibilite + R.normal(0, 15);
    const [win, lose] = sa >= sb ? [a, b] : [b, a];
    addNews(s, '250', `Bataille de petites phrases : la presse retient « ${win.pp!.quote} » de ${s.pols[win.polId].name}`, 'media');
    lose.pp = undefined;
    nudge(s.pols[win.polId], { noto: 2 });
  }
}

/** 2P-10 : la cérémonie de fin d'une partie à deux. */
export function ceremony(s: GameState): { prix: string; gagnant: string; detail: string }[] {
  if (s.players.length < 2) return [];
  const name = (p: Player) => `${p.pseudo} (${s.pols[p.polId].name})`;
  const [a, b] = s.players;
  const out: { prix: string; gagnant: string; detail: string }[] = [];
  const qa = (a.quotes ?? []).length;
  const qb = (b.quotes ?? []).length;
  out.push({ prix: 'La meilleure petite phrase', gagnant: name(qa >= qb ? a : b), detail: ((qa >= qb ? a : b).quotes ?? [])[0]?.text ? `« ${((qa >= qb ? a : b).quotes ?? [])[0].text} »` : '—' });
  const tr = (s.pacts ?? []).filter((p) => p.status === 'trahi');
  out.push({ prix: 'La pire trahison', gagnant: tr.length ? name(s.players.find((p) => p.id === tr[0].breaker)!) : 'Personne', detail: tr.length ? `${tr.length} pacte(s) trahi(s)` : 'Des joueurs loyaux' });
  const gain = (p: Player) => { const h = p.hist ?? []; return h.length > 1 ? Math.max(...h.map((x) => x.symp)) - Math.min(...h.map((x) => x.symp)) : 0; };
  out.push({ prix: 'Le plus beau retournement', gagnant: name(gain(a) >= gain(b) ? a : b), detail: `${Math.round(Math.max(gain(a), gain(b)))} points d'opinion entre le plus bas et le plus haut` });
  out.push({ prix: 'Le plus de succès débloqués', gagnant: name(Object.keys(a.achievements ?? {}).length >= Object.keys(b.achievements ?? {}).length ? a : b), detail: `${Math.max(Object.keys(a.achievements ?? {}).length, Object.keys(b.achievements ?? {}).length)} succès` });
  out.push({ prix: 'Le score final', gagnant: name(a.score >= b.score ? a : b), detail: `${Math.max(a.score, b.score)} points contre ${Math.min(a.score, b.score)}` });
  return out;
}

export const MULTI2_TEMPLATES: Tpl[] = [
  {
    id: 'defi_debat', who: 'any', w: 0, cd: 0, followup: true,
    make: (x, p) => {
      const from = x.s.players.find((q) => q.id === p.from);
      if (!from) return null;
      return { from: x.s.pols[from.polId].name, role: 'Défi', subject: `${x.s.pols[from.polId].name} te défie en débat télévisé`, body: 'L\'autre joueur te lance un défi : un face-à-face en direct. Refuser, c\'est passer pour un·e lâche.', choices: [ch('oui', 'Accepter le débat', 'Courage'), ch('non', 'Refuser', 'Prudence')], urgent: true, p };
    },
    res: {
      oui: (x, p) => {
        const from = x.s.players.find((q) => q.id === p.from)!;
        for (const [a, b] of [[x.pl, from], [from, x.pl]] as const) sendMsg(x.s, a, { kind: 'debate', urgent: true, from: 'TF1', role: 'Débat surprise', subject: 'Le débat surprise, c\'est ce soir', body: `Face-à-face en direct contre ${x.s.pols[b.polId].name}. Ouvre l'onglet Débat pour le jouer.`, ref: { tpl: '_debate', p: { rivals: [b.polId], big: true } } });
        addNews(x.s, '250', `Débat surprise ce soir entre ${x.s.pols[from.polId].name} et ${x.me.name}`, 'campagne', 'TF1');
        return 'Défi accepté. Le débat a lieu ce soir.';
      },
      non: (x, p) => {
        nudge(x.me, { symp: -2, cred: -2 });
        const from = x.s.players.find((q) => q.id === p.from)!;
        nudge(x.s.pols[from.polId], { noto: 2 });
        addNews(x.s, '250', `${x.me.name} se dérobe au débat proposé par ${x.s.pols[from.polId].name}`, 'campagne', undefined, 'neg');
        return 'Tu refuses. La presse parle de dérobade.';
      },
    },
  },
];

/** 2P-12 : convaincre une IA d'attaquer l'autre joueur. */
export function aiAgainstOther(s: GameState, pl: Player, aiId: string): string {
  const other = s.players.find((p) => p.id !== pl.id);
  const ai = s.pols[aiId];
  if (!other || !ai) return 'Impossible.';
  const party = pl.partyId ? s.parties[pl.partyId] : null;
  if (party) party.treasury = Math.max(0, party.treasury - 0.1);
  if (R.chance(0.6)) {
    nudge(s.pols[other.polId], { symp: -3, cred: -1 });
    const c = candidacyOf(s, other.polId);
    if (c) c.momentum -= 0.02;
    addNews(s, '250', `${ai.name} s'en prend violemment à ${s.pols[other.polId].name}`, 'campagne');
    return `${ai.name} attaque l'autre joueur comme convenu.`;
  }
  sendMsg(s, other, { kind: 'info', from: ai.name, role: 'Confidence', subject: 'On m\'a demandé de t\'attaquer', body: `${ai.name} te révèle que ${s.pols[pl.polId].name} lui a demandé de t'attaquer.`, read: false });
  return `${ai.name} refuse… et prévient l'autre joueur.`;
}
export { clamp };
