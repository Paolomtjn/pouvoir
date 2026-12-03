// Le mois du président : le baromètre du 1er du mois et « le mois en une » (la meilleure et la pire décision),
// les chiffres officiels à date fixe (inflation, chômage, croissance), et les élections intermédiaires
// (européennes, municipales, régionales, sénatoriales) qui servent de test pour le pouvoir.
import type { GameState, Player } from './types';
import { clamp } from './rng';
import { R, addNews, sendMsg, dateOf, dayOf, uid } from './core';
import { ctxOf } from './events';
import { SEGMENTS } from '../data/france';
import { applyEl, elyseeOn, mandateDay } from './elysee';
import { RDV_HOOKS, rdvDef, sendScene } from './calendrier';
import { registerScenes } from './transition';

const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

/** La confiance dans le président, catégorie par catégorie. */
export function barometreNow(s: GameState, pl: Player) {
  const me = s.pols[pl.polId];
  const conf = Math.round(s.countries['250'].approval);
  const seg = Object.fromEntries(SEGMENTS.map((g) => [g.id, clamp(Math.round(conf + (me.segImage[g.id] ?? 0) * 0.35), 3, 95)]));
  return { conf, seg };
}

/** Les chiffres officiels : l'inflation le 15 de chaque mois, le chômage et la croissance chaque trimestre. */
export function chiffresDuJour(s: GameState, day: number): { id: string; label: string }[] {
  const dt = dateOf(s, day);
  const m = dt.getUTCMonth() + 1;
  const d = dt.getUTCDate();
  const out: { id: string; label: string }[] = [];
  if (d === 15) out.push({ id: 'inflation', label: '📊 Chiffres de l\'inflation' });
  if (d === 14 && [2, 5, 8, 11].includes(m)) out.push({ id: 'chomage', label: '📊 Chiffres du chômage' });
  if (d === 29 && [1, 4, 7, 10].includes(m)) out.push({ id: 'croissance', label: '📊 Chiffres de la croissance' });
  return out;
}

/** Les élections intermédiaires que le jeu ajoute (les européennes et les municipales existent déjà). */
function testsAVenir(s: GameState) {
  const y0 = dateOf(s, s.day).getUTCFullYear();
  const out: { id: string; nom: string; day: number }[] = [];
  for (let y = y0; y <= y0 + 1; y++) {
    if ((y - 2028) % 6 === 0) out.push({ id: `regionales_${y}`, nom: `Régionales et départementales ${y}`, day: dayOf(s, `${y}-03-19`) });
    if ((y - 2029) % 3 === 0) out.push({ id: `senatoriales_${y}`, nom: `Sénatoriales ${y}`, day: dayOf(s, `${y}-09-24`) });
  }
  return out;
}

export function moisDaily(s: GameState, pl: Player) {
  const e = pl.elysee;
  if (!e || e.stage !== 'ok' || !elyseeOn(s, pl)) return;
  hooks();
  const c = s.countries['250'];
  const dt = dateOf(s, s.day);
  // ---- le 1er du mois : le baromètre, et le mois écoulé en une
  if (dt.getUTCDate() === 1 && mandateDay(s, pl) > 20) {
    const b = barometreNow(s, pl);
    const prev = e.barometre?.[e.barometre.length - 1];
    (e.barometre ??= []).push({ day: s.day, ...b });
    if (e.barometre.length > 70) e.barometre.splice(0, e.barometre.length - 70);
    const mois = MOIS[(dt.getUTCMonth() + 11) % 12];
    const log = (e.moisLog ?? []).filter((x) => s.day - x.day <= 31);
    const best = log.slice().sort((a, b2) => b2.score - a.score)[0];
    const worst = log.slice().sort((a, b2) => a.score - b2.score)[0];
    const une = s.news.filter((n) => n.countryId === '250' && s.day - n.day <= 31).slice(0, 3).map((n) => n.title);
    sendMsg(s, pl, {
      kind: 'elysee', urgent: true, from: 'L\'institut de sondage', role: 'Le baromètre du mois', subject: `Le baromètre de ${MOIS[dt.getUTCMonth()]} et le mois de ${mois} en une`,
      body: `Confiance dans le président : ${b.conf} %${prev ? ` (${b.conf - prev.conf >= 0 ? '+' : '−'}${Math.abs(b.conf - prev.conf)})` : ''}.`,
      ref: { tpl: '_barometre', p: { conf: b.conf, seg: b.seg, prev: prev ?? null, mois, best: best && best.score > 0 ? best.text : null, worst: worst && worst.score < 0 ? worst.text : null, une } },
    });
    e.moisLog = (e.moisLog ?? []).filter((x) => s.day - x.day <= 31);
  }
  // ---- les chiffres officiels
  for (const ch of chiffresDuJour(s, s.day)) {
    const v = ch.id === 'inflation' ? c.inflation : ch.id === 'chomage' ? c.unemployment : c.growth;
    const key = 'chiffre_' + ch.id;
    const prev = (pl.flags[key] ?? v * 100) / 100;
    pl.flags[key] = Math.round(v * 100);
    const better = ch.id === 'croissance' ? v >= prev : v <= prev;
    const txt = `${ch.id === 'inflation' ? 'Inflation' : ch.id === 'chomage' ? 'Chômage' : 'Croissance'} : ${v.toFixed(1).replace('.', ',')} %${Math.abs(v - prev) >= 0.05 ? ` (${v > prev ? '+' : '−'}${Math.abs(v - prev).toFixed(1).replace('.', ',')})` : ''}`;
    addNews(s, '250', `${txt} selon l'Insee`, 'eco', 'Insee', better ? 'pos' : 'neg');
    (pl.sms ??= []).unshift({ id: uid(s, 'sm'), day: s.day, from: 'Les chiffres officiels', text: txt, tone: better ? 'pos' : 'neg' });
  }
  // ---- les élections intermédiaires : un test pour le pouvoir
  for (const t of testsAVenir(s)) {
    if (!(s.testElections ??= []).some((x) => x.id === t.id) && t.day - s.day === 10 && t.day > e.since) {
      s.testElections.push({ id: t.id, day: t.day, nom: t.nom });
      registerScenes();
      sendScene(s, pl, { ...rdvDef('test_electoral')!, nom: t.nom }, { test: t.id });
    }
  }
  for (const t of (s.testElections ?? []).filter((x) => x.day === s.day)) jugerTest(s, pl, t.id, t.nom, t.engage ?? 0);
  for (const el of s.elections) {
    if (el.day < e.since || el.countryId !== '250' || !['europeennes', 'municipales'].includes(el.type)) continue;
    const id = `${el.type}_${el.day}`;
    if ((e.tests ??= []).includes(id)) continue;
    e.tests.push(id);
    const me = s.pols[pl.polId];
    const mine = el.results.find((r) => r.id === me.partyId);
    const rank = el.results.findIndex((r) => r.id === me.partyId);
    verdict(s, pl, el.title, rank === 0 || (mine?.pct ?? 0) >= 20, mine ? `${mine.pct.toFixed(1)} % pour ton parti` : 'ton parti absent', 1);
  }
}

function jugerTest(s: GameState, pl: Player, id: string, nom: string, engage: number) {
  const e = pl.elysee!;
  if ((e.tests ??= []).includes(id)) return;
  e.tests.push(id);
  const score = s.countries['250'].approval + R.normal(0, 6) + (engage ? 3 : 0);
  const win = score >= 42;
  if (id.startsWith('senatoriales')) e.senat = clamp((e.senat ?? 50) + (win ? 8 : -8), 0, 100);
  verdict(s, pl, nom, win, win ? 'ton camp progresse' : 'ton camp recule', engage ? 2 : 1);
}

function verdict(s: GameState, pl: Player, nom: string, win: boolean, detail: string, k: number) {
  const e = pl.elysee!;
  applyEl(ctxOf(s, pl), win ? { usure: -5 * k, capital: 5 * k } : { usure: 5 * k, capital: -5 * k });
  addNews(s, '250', `${nom} : ${win ? 'le pouvoir résiste' : 'sévère défaite pour le pouvoir'} (${detail})`, 'election', 'France 2', win ? 'pos' : 'neg');
  e.dates.push({ day: s.day, text: `${nom} : ${win ? 'test réussi' : 'test raté'}` });
  sendMsg(s, pl, { kind: 'info', from: 'Le secrétaire général', role: 'Élections intermédiaires', subject: `${nom} : ${win ? 'un test réussi' : 'un test raté'}`, body: `${detail.charAt(0).toUpperCase() + detail.slice(1)}. ${win ? 'Usure −' + 5 * k + ', capital politique +' + 5 * k + '.' : 'Usure +' + 5 * k + ', capital politique −' + 5 * k + '. La presse parle d\'un désaveu.'}`, read: false });
  // le jeu à deux : l'élection est aussi un match entre les deux joueurs
  const other = s.players.find((o) => o.id !== pl.id && o.countryId === '250' && o.partyId);
  if (other) sendMsg(s, other, { kind: 'info', from: 'Ton équipe', role: 'Élections intermédiaires', subject: `${nom} : ${win ? 'le président résiste' : 'le président est sanctionné'}`, body: win ? 'Le pouvoir tient bon : ton camp n\'a pas réussi à transformer l\'essai.' : 'Le pouvoir est sanctionné : un bon point pour toi.', read: false });
}

let hooked = false;
function hooks() {
  if (hooked) return;
  hooked = true;
  RDV_HOOKS.test_electoral = ({ s, m, objs }) => {
    const id = m.ref?.p?.test as string;
    const t = (s.testElections ?? []).find((x) => x.id === id);
    const c = objs[0] as any;
    if (t && c) t.engage = c.test ?? 0;
  };
}
export { R };
