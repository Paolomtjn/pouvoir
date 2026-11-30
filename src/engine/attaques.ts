// Les attaques directes des candidats sur les réseaux sociaux : un rival poste contre toi (tes anciennes
// déclarations, le coût de ton programme, ton parti qui se divise, tes sondages…), et tu choisis ta riposte.
import type { GameState, Choice } from './types';
import type { Tpl } from './events';
import { schedule } from './events';
import { R, addNews, addPost, nudge, candidacyOf, pollOf, fmtDay } from './core';
import { clamp } from './rng';
import { grudge } from './rel';
import { THEME_BY_ID } from '../data/themes';
import { PROGRAM_MEASURES } from '../data/backgrounds';
import QP from '../data/json/questions-plus.json';

const ch = (id: string, label: string, tag?: string): Choice => ({ id, label, tag });
const PLAT: Record<string, string> = { x: 'X', tiktok: 'TikTok', instagram: 'Instagram' };
const A = (QP as any).attaques as Record<string, string[]>;
const RIP = (QP as any).ripostes as Record<string, string>;

/** Ce que coûte ton programme, en milliards (les mesures qui rapportent comptent en moins). */
function programCost(s: GameState, partyId?: string | null) {
  const p = partyId ? s.parties[partyId] : undefined;
  return (p?.program ?? []).reduce((a, id) => a + (PROGRAM_MEASURES.find((m) => m.id === id)?.cost ?? 0), 0);
}

export function attaquesDaily(s: GameState) {
  const P = s.fr.pres;
  if (P.phase === 'fini') return;
  for (const pl of s.players) {
    if (pl.countryId !== '250' || (pl.role ?? 'politique') !== 'politique' || pl.gameOver) continue;
    const me = s.pols[pl.polId];
    const c = candidacyOf(s, me.id);
    if (!c || c.status === 'retire') continue;
    if ((pl.flags.lastAttaque ?? -99) > s.day - 6) continue;
    // plus l'élection approche, et plus tu montes, plus on t'attaque
    const p = 0.03 + (P.round1 - s.day < 90 ? 0.03 : 0) + Math.min(0.04, pollOf(s, me.id) / 400);
    if (!R.chance(p)) continue;
    const rivals = P.candidates.filter((k) => k.status !== 'retire' && k.polId !== me.id && !s.players.some((x) => x.polId === k.polId));
    if (!rivals.length) continue;
    rivals.sort((a, b) => Math.abs(pollOf(s, a.polId) - pollOf(s, me.id)) - Math.abs(pollOf(s, b.polId) - pollOf(s, me.id)));
    const r = s.pols[R.pick(rivals.slice(0, 3)).polId];
    // l'angle d'attaque : ce qu'on peut te reprocher
    const party = me.partyId ? s.parties[me.partyId] : undefined;
    const cost = programCost(s, me.partyId);
    const positions = Object.entries(pl.positions ?? {}).filter(([t]) => THEME_BY_ID[t]);
    const kinds: string[] = ['perso'];
    if (positions.length) kinds.push('girouette', 'girouette');
    if (cost > 15) kinds.push('programme');
    if (party && party.cohesion < 65) kinds.push('parti');
    if (pollOf(s, me.id) < pollOf(s, r.id)) kinds.push('sondage');
    const kind = R.pick(kinds);
    let text = R.pick(A[kind]);
    const last = (n: string) => n.split(' ').slice(-1)[0];
    if (kind === 'girouette') {
      const [tid, pos] = R.pick(positions);
      const st = THEME_BY_ID[tid].stances.find((x) => x.id === pos.stance);
      text = text.replace('{quote}', st?.quote ?? '…').replace('{date}', fmtDay(s, pos.day));
    }
    text = text.replace('{moi}', last(me.name)).replace('{cout}', String(Math.round(cost))).replace('{poll}', String(pollOf(s, me.id))).replace('{nom_parti}', party?.short ?? 'son parti');
    const plat = R.pick(['x', 'x', 'tiktok', 'instagram']);
    const rp = r.partyId ? s.parties[r.partyId] : undefined;
    addPost(s, r.name, '@' + last(r.name).toLowerCase().replace(/[^a-z]/g, ''), plat, text, 4000 + r.notoriete * 900, rp?.color);
    addNews(s, '250', `Clash sur ${PLAT[plat]} : ${r.name} s'en prend à ${me.name}`, 'politique');
    pl.flags.lastAttaque = s.day;
    schedule(s, pl, 'attaque_reseaux', 0, { r: r.id, kind, text, plat });
  }
}

export const ATTAQUES_TEMPLATES: Tpl[] = [
  {
    id: 'attaque_reseaux', who: 'any', w: 0, cd: 0, followup: true,
    make: (x, p) => {
      const r = x.s.pols[p.r];
      if (!r) return null;
      return {
        from: r.name, role: `Sur ${PLAT[p.plat] ?? 'les réseaux'}`, subject: `${r.name} t'attaque sur ${PLAT[p.plat] ?? 'les réseaux'}`,
        body: `« ${p.text} »\n\nLe post tourne déjà : des milliers de partages en une heure. Tu réponds ?`,
        choices: [ch('humour', 'Riposter avec humour', 'Humour'), ch('sec', 'Riposter sèchement', 'Attaque'), ch('faits', 'Répondre par les faits', 'Fact-check'), ch('ignorer', 'Ne pas répondre', 'Hauteur')],
        p,
      };
    },
    res: {
      humour: (x, p) => {
        const r = x.s.pols[p.r];
        const ok = R.chance(clamp(0.35 + x.me.stats.charisme / 200 + (x.me.traits.includes('mediatique') ? 0.1 : 0), 0.1, 0.9));
        addPost(x.s, x.me.name, '@moi', p.plat, ok ? `Merci ${r.name.split(' ').slice(-1)[0]} pour cette pub gratuite 😉 On se voit dans les urnes.` : `Haha… bon. 😅`, ok ? 30000 : 800, undefined, true);
        nudge(x.me, ok ? { noto: 2, symp: 2 } : { symp: -2 });
        const rc = candidacyOf(x.s, p.r);
        if (ok && rc) rc.momentum -= 0.01;
        return ok ? RIP.humour_ok : RIP.humour_ko;
      },
      sec: (x, p) => {
        const r = x.s.pols[p.r];
        addPost(x.s, x.me.name, '@moi', p.plat, `${r.name}, au lieu de m'insulter, présentez donc un programme sérieux.`, 15000, undefined, true);
        nudge(x.me, { noto: 1.5, symp: -1.5 });
        const rc = candidacyOf(x.s, p.r);
        if (rc) rc.momentum -= 0.005;
        grudge(x.s, x.pl, p.r, 10, 'un clash sur les réseaux');
        return RIP.sec;
      },
      faits: (x, p) => {
        // tes propres volte-face peuvent te trahir si l'attaque porte sur tes déclarations
        const flips = x.pl.flags.flipflops ?? 0;
        const ok = p.kind === 'girouette' ? flips === 0 && R.chance(0.75) : R.chance(clamp(0.3 + x.me.stats.competence / 120, 0.2, 0.9));
        addPost(x.s, x.me.name, '@moi', p.plat, ok ? 'Les faits, rien que les faits : voici les chiffres et mes déclarations exactes. 🧵' : 'Je rétablis la vérité… (le fil est contesté dans les réponses)', ok ? 12000 : 2000, undefined, true);
        nudge(x.me, ok ? { cred: 3 } : { cred: -2 });
        if (ok) nudge(x.s.pols[p.r], { cred: -1 });
        return ok ? RIP.faits : RIP.faits_ko;
      },
      ignorer: (x, p) => {
        const rc = candidacyOf(x.s, p.r);
        if (rc) rc.momentum += 0.01;
        return RIP.ignorer;
      },
    },
  },
];
