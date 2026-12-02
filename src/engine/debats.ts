// Plus de débats : des débats à thème avant le 1er tour, deux face-à-face en plus entre les deux tours,
// et la possibilité de défier n'importe quel candidat (le favori refuse plus souvent).
import type { GameState, Player } from './types';
import type { ActResult } from './sim';
import { R, addNews, sendMsg, playerOfPol, pollOf, candidacyOf, shortName, logPl, nudge } from './core';
import { clamp } from './rng';
import D from '../data/json/debats.json';

export interface DebateFormat { nom: string; media: string; audience: string; themes: number; poids: number; pool: string[] }
export const DEBATE_FORMATS = (D as any).formats as Record<string, DebateFormat>;
const CAL = (D as any).calendrier as { campagne: { jours: number; format: string }[]; entre2: { jours: number; format: string }[] };
const ANN = (D as any).annonces as Record<string, string>;
const DEFI = (D as any).defi as Record<string, any>;

export type PlannedDebate = { day: number; format: string; kind: 'multi' | 'duel'; a?: string; b?: string };

/** Le calendrier des débats en plus, à partir du jour du 1er tour. */
export function planDebats(r1: number): PlannedDebate[] {
  return [
    ...CAL.campagne.map((x) => ({ day: r1 + x.jours, format: x.format, kind: 'multi' as const })),
    ...CAL.entre2.map((x) => ({ day: r1 + x.jours, format: x.format, kind: 'duel' as const })),
  ];
}

const fill = (t: string, o: Record<string, string>) => t.replace(/\{(\w+)\}/g, (_, k) => o[k] ?? '');

/** Un débat à plusieurs, avec un format (thèmes, média, audience). */
function multi(s: GameState, f: string) {
  const P = s.fr.pres;
  const F = DEBATE_FORMATS[f];
  const cands = P.candidates.filter((c) => c.status !== 'retire').sort((a, b) => pollOf(s, b.polId) - pollOf(s, a.polId));
  if (cands.length < 2) return;
  const invited = cands.filter((c, i) => i < 6 || pollOf(s, c.polId) >= 5);
  addNews(s, '250', `${F.nom} sur ${F.media} : ${invited.map((c) => shortName(s.pols[c.polId].name)).join(', ')}`, 'campagne', F.media);
  for (const c of invited) {
    const pl = playerOfPol(s, c.polId);
    if (pl) {
      const rivals = invited.filter((x) => x.polId !== c.polId).slice(0, 4).map((x) => x.polId);
      sendMsg(s, pl, { kind: 'debate', urgent: true, from: pl.staff.dircom, role: 'Directeur·rice de la com', subject: `Ce soir : ${F.nom.charAt(0).toLowerCase() + F.nom.slice(1)}`, body: fill(ANN.multi, { nom: F.nom, media: F.media, audience: F.audience, rivaux: rivals.map((r) => s.pols[r].name).join(', ') }), ref: { tpl: '_debate', p: { rivals, big: true, format: f } } });
    } else {
      c.momentum += ((s.pols[c.polId].stats.eloquence - 60) / 100) * 0.08 * F.poids + R.normal(0, 0.04);
    }
  }
}

/** Un face-à-face (entre-deux-tours ou défi accepté). */
function duel(s: GameState, f: string, a: string, b: string) {
  const F = DEBATE_FORMATS[f];
  addNews(s, '250', `${F.nom} sur ${F.media} : ${s.pols[a].name} face à ${s.pols[b].name}`, 'campagne', F.media);
  for (const id of [a, b]) {
    const pl = playerOfPol(s, id);
    const other = id === a ? b : a;
    if (pl) sendMsg(s, pl, { kind: 'debate', urgent: true, from: pl.staff.dircom, role: 'Directeur·rice de la com', subject: `Ce soir : ${F.nom.charAt(0).toLowerCase() + F.nom.slice(1)}`, body: fill(ANN.duel, { nom: F.nom, media: F.media, audience: F.audience, rival: s.pols[other].name }), ref: { tpl: '_debate', p: { rivals: [other], big: true, format: f } } });
  }
  if (!playerOfPol(s, a) && !playerOfPol(s, b)) {
    const ea = s.pols[a].stats.eloquence + R.normal(0, 12);
    const eb = s.pols[b].stats.eloquence + R.normal(0, 12);
    const ca = candidacyOf(s, a);
    const cb = candidacyOf(s, b);
    if (ca) ca.momentum += ((ea - eb) / 600) * F.poids;
    if (cb) cb.momentum += ((eb - ea) / 600) * F.poids;
  }
}

/** Chaque jour : les débats prévus ce jour-là. */
export function debatsDaily(s: GameState) {
  const P = s.fr.pres;
  // un débat jamais joué (vieille partie, ou passé sans y aller) : il est manqué
  for (const pl of s.players) for (const m of pl.inbox) if (m.kind === 'debate' && !m.resolved && m.day < s.day - 1) {
    m.resolved = 'absent';
    m.read = true;
    m.outcome = 'Débat manqué.';
  }
  for (const d of P.debatsPlus ?? []) {
    if (d.day !== s.day || !DEBATE_FORMATS[d.format]) continue;
    if (d.kind === 'multi' && (P.phase === 'campagne' || P.phase === 'parrainages' || P.phase === 'precampagne') && s.day < P.round1) multi(s, d.format);
    if (d.kind === 'duel') {
      const pair = d.a && d.b ? [d.a, d.b] : P.phase === 'entre2' ? P.finalists : undefined;
      // un défi accepté avant le 1er tour n'a plus lieu si l'un des deux s'est retiré
      if (pair && pair.every((id) => candidacyOf(s, id)?.status !== 'retire')) duel(s, d.format, pair[0], pair[1]);
    }
  }
}

/** Défier un candidat en débat. Le favori refuse plus souvent ; refuser fait une « chaise vide ». */
export function defierCandidat(s: GameState, pl: Player, target: string): ActResult {
  const P = s.fr.pres;
  const me = s.pols[pl.polId];
  const rv = s.pols[target];
  const mine = candidacyOf(s, me.id);
  const theirs = candidacyOf(s, target);
  if (!mine || mine.status === 'retire' || !rv || !theirs || theirs.status === 'retire') return { ok: false, text: DEFI.pas_candidat };
  if (P.phase === 'entre2' && !(P.finalists?.includes(me.id) && P.finalists?.includes(target))) return { ok: false, text: DEFI.entre2 };
  if ((pl.flags['defi_' + target] ?? -99) > s.day - 10) return { ok: false, text: DEFI.deja };
  pl.flags['defi_' + target] = s.day;
  const lead = pollOf(s, target) - pollOf(s, me.id);
  // le favori n'a rien à gagner à débattre ; l'outsider accepte presque toujours
  const p = clamp(lead > 0 ? 0.45 - lead / 50 : 0.8, 0.12, 0.85);
  const o = { rival: rv.name, moi: me.name };
  if (R.chance(p)) {
    (P.debatsPlus ??= []).push({ day: s.day + 2, format: 'defi', kind: 'duel', a: me.id, b: target });
    addNews(s, '250', fill(DEFI.news_accepte, o), 'campagne', 'LCI');
    logPl(s, pl, `${rv.name} accepte ton défi : débat dans deux jours.`);
    nudge(me, { noto: 1 });
    return { ok: true, text: `${rv.name} : ${R.pick(DEFI.accepte)} Le débat aura lieu dans deux jours sur LCI.` };
  }
  addNews(s, '250', fill(DEFI.news_refuse, o), 'campagne', 'LCI');
  theirs.momentum -= 0.006;
  nudge(me, { noto: 1.5, cred: 0.5 });
  nudge(rv, { cred: -0.5 });
  return { ok: true, text: `${rv.name} : ${R.pick(DEFI.refuse)} Refuser lui coûte un peu : on parle de la chaise vide, et toi tu gagnes en visibilité.` };
}
