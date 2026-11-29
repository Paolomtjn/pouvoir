// La vie quotidienne et la mémoire de la partie : prix (2L-01), huit Français (2M-01), micro-trottoir (2M-02),
// courrier (2M-03), moral par génération (2M-07), courbes (T-05), succès (W-13), statistiques de carrière (2K-06),
// « Précédemment dans Pouvoir… » (2K-03), encyclopédie (2K-01) et manuel d'histoire (2K-09).
import type { GameState, Player, Choice } from './types';
import type { Tpl } from './events';
import { clamp, hashStr, Rng } from './rng';
import { R, candidacyOf, isHeadOfState, pollOf, sendMsg, fmtDay, presShares, dateOf } from './core';
import { genName } from './names';
import { SEGMENTS } from '../data/france';
import { pickCommune } from './communes';
import personasJson from '../data/json/personas.json';
import achJson from '../data/json/achievements.json';

const ch = (id: string, label: string, tag?: string, cost?: number): Choice => ({ id, label, tag, cost });
export const PERSONAS = (personasJson as any).personas as { id: string; name: string; age: number; job: string; place: string; seg: string; gen: string; loves: string[]; pos: string[]; neg: string[]; neu: string[] }[];
export const ACHIEVEMENTS = (achJson as any).achievements as { id: string; name: string; desc: string }[];

// ---------- 2L-01 · Les prix du quotidien ----------
export function prices(s: GameState) {
  const k = s.priceIdx ?? 1;
  const oil = s.world.oil;
  return [
    { id: 'baguette', name: 'La baguette', v: 1.15 * k, unit: '€' },
    { id: 'plein', name: 'Un plein de 50 litres', v: (50 * (1.35 + oil / 160)) * Math.sqrt(k), unit: '€' },
    { id: 'metro', name: 'Le ticket de métro', v: 2.15 * k, unit: '€' },
    { id: 'loyer', name: 'Loyer moyen d\'un deux-pièces', v: 780 * Math.pow(k, 1.2), unit: '€' },
    { id: 'panier', name: 'Le panier de courses de la semaine', v: 98 * k, unit: '€' },
    { id: 'electricite', name: 'La facture d\'électricité (mois)', v: 92 * k * (1 + (oil - 85) / 400), unit: '€' },
  ];
}
export function pricesMonthly(s: GameState) {
  const fr = s.countries['250'];
  s.priceIdx = Math.round((s.priceIdx ?? 1) * (1 + (fr?.inflation ?? 2) / 1200) * 10000) / 10000;
}

// ---------- 2M-01 · Huit Français qui te suivent ----------
export function personaMood(s: GameState, pl: Player, seg: string): number {
  const me = s.pols[pl.polId];
  const c = s.countries[pl.countryId];
  const img = (me.segImage[seg] ?? 0) / 45;
  const eco = ((c.growth - 1) * 0.15 - (c.inflation - 2) * 0.1) ;
  const base = isHeadOfState(s, pl) ? (c.approval - 40) / 40 : me.sympathie / 120;
  return clamp(base * 0.5 + img * 0.4 + eco, -1, 1);
}
export function personaQuote(s: GameState, pl: Player, p: (typeof PERSONAS)[number]): { mood: number; text: string } {
  const mood = personaMood(s, pl, p.seg);
  const rng = new Rng(hashStr(`${p.id}|${Math.floor(s.day / 7)}|${pl.id}`));
  const list = mood > 0.15 ? p.pos : mood < -0.15 ? p.neg : p.neu;
  return { mood, text: rng.pick(list) };
}

// ---------- 2M-02 · Le micro-trottoir ----------
export function microTrottoir(s: GameState, pl: Player, about: string, seg: Record<string, number>) {
  const fr = s.countries[pl.countryId].id === '250';
  const picks = SEGMENTS.slice().sort(() => R.next() - 0.5).slice(0, 4);
  const lines = picks.map((sg) => {
    const v = (seg[sg.id] ?? 0) + R.normal(0, 1.2);
    const g = R.chance(0.5) ? 'F' : 'H';
    const who = `${genName(R, g, fr ? 'France' : s.countries[pl.countryId].region).split(' ')[0]}, ${R.int(19, 82)} ans, ${sg.name.toLowerCase().replace(/s$/, '').replace('étudiants et jeune', 'étudiant·e').replace('chômeurs et précaire', 'sans emploi')}${fr ? `, ${pickCommune(R).nom}` : ''}`;
    const txt = v > 0.8 ? R.pick(['C\'est une bonne chose, enfin.', 'Je suis plutôt pour, ça va aider.', 'Pour une fois, je dis bravo.', 'Il était temps !']) : v < -0.8 ? R.pick(['N\'importe quoi. Ils ne vivent pas comme nous.', 'Encore une mauvaise nouvelle pour nous.', 'Je suis contre, et je ne suis pas la seule.', 'Ça me met en colère.']) : R.pick(['Je ne sais pas trop, on verra.', 'Bof, ça ne changera pas grand-chose.', 'J\'attends de voir.', 'Je n\'ai pas suivi, désolé.']);
    return `🎤 ${who} : « ${txt} »`;
  });
  sendMsg(s, pl, { kind: 'info', from: 'franceinfo', role: 'Micro-trottoir', subject: `Micro-trottoir : ${about}`, body: `Nos reporters ont tendu le micro aux passants.\n\n${lines.join('\n')}`, read: false });
}

// ---------- 2M-07 · Le moral par génération ----------
export function moralByGen(s: GameState, pl: Player) {
  const m = (segs: string[]) => Math.round(50 + segs.reduce((a, sg) => a + personaMood(s, pl, sg), 0) / segs.length * 40);
  return { jeunes: m(['jeunes']), actifs: m(['ouvriers', 'employes', 'intermediaires', 'cadres', 'artisans']), retraites: m(['retraites']) };
}

// ---------- T-05 · Les courbes / 2K-06 · stats de carrière ----------
export function snapshotHist(s: GameState, pl: Player) {
  const me = s.pols[pl.polId];
  const c = s.countries[pl.countryId];
  const poll = c.id === '250' && candidacyOf(s, me.id) ? pollOf(s, me.id) : undefined;
  (pl.hist ??= []).push({ day: s.day, noto: Math.round(me.notoriete), symp: Math.round(me.sympathie), cred: Math.round(me.credibilite), poll, approval: isHeadOfState(s, pl) ? Math.round(c.approval) : undefined });
  if (pl.hist.length > 600) pl.hist.splice(0, pl.hist.length - 600);
}
export function bump(pl: Player, k: string, n = 1) {
  (pl.stats2 ??= {})[k] = (pl.stats2[k] ?? 0) + n;
}

// ---------- W-13 · Les succès ----------
export function unlock(s: GameState, pl: Player, id: string) {
  if (pl.achievements?.[id] !== undefined) return;
  (pl.achievements ??= {})[id] = s.day;
  const a = ACHIEVEMENTS.find((x) => x.id === id);
  if (a) sendMsg(s, pl, { kind: 'info', from: 'Pouvoir', role: 'Succès débloqué', subject: `🏆 Succès : ${a.name}`, body: a.desc, read: false });
}
export function checkAchievements(s: GameState, pl: Player) {
  const me = s.pols[pl.polId];
  const c = s.countries[pl.countryId];
  const chef = isHeadOfState(s, pl);
  if (chef && c.leaderId === me.id) unlock(s, pl, 'president');
  const g = s.govs[c.id];
  if (chef && g) {
    if (s.day - g.since > 365 && !g.laws.some((l) => l.via493)) unlock(s, pl, 'sans_493');
    if (g.laws.filter((l) => l.status === 'adoptee').length >= 5) unlock(s, pl, 'cinq_lois');
    if (c.approval > 60) unlock(s, pl, 'popularite_60');
    if (c.democracy < 30) unlock(s, pl, 'dictateur');
    if (s.day - g.since > 730 && c.democracy > 85) unlock(s, pl, 'democrate');
    if (c.leaderId === me.id && (pl.stats2?.mandatLocal ?? 0) > 0) unlock(s, pl, 'echelons');
  }
  if ((pl.stats2?.censures ?? 0) >= 10) unlock(s, pl, 'dix_censures');
  if (s.day > 730 && !(pl.secrets ?? []).length) unlock(s, pl, 'propre');
  const friends = Object.values(pl.rel ?? {}).filter((v) => v >= 60).length;
  const enemies = Object.values(pl.rel ?? {}).filter((v) => v <= -60).length;
  if (friends >= 5) unlock(s, pl, 'reseau');
  if (enemies >= 5) unlock(s, pl, 'ennemis');
  if (me.mandates.some((m) => m.startsWith('maire:'))) unlock(s, pl, 'maire');
  const cand = candidacyOf(s, me.id);
  if (cand?.validated) unlock(s, pl, 'parrainages');
  if ((pl.journalist?.scoops ?? 0) >= 5) unlock(s, pl, 'scoop');
}

// ---------- 2K-03 · « Précédemment dans Pouvoir… » ----------
export function previously(s: GameState, pl: Player): string[] {
  const ls = pl.lastSeen;
  const me = s.pols[pl.polId];
  const c = s.countries[pl.countryId];
  const out: string[] = [];
  const since = ls?.day ?? Math.max(0, s.day - 30);
  out.push(`Nous sommes le ${fmtDay(s, s.day, true)}. ${me.name}, ${isHeadOfState(s, pl) ? c.leaderTitle.toLowerCase() : me.role.toLowerCase()}.`);
  const log = pl.log.filter((l) => l.day > since).slice(0, 6);
  if (log.length) out.push('La dernière fois : ' + log.map((l) => l.text).join(' · '));
  const el = s.elections.filter((e) => e.day > since && e.countryId === c.id).slice(-2);
  for (const e of el) out.push(`${e.title} : ${e.results.slice(0, 2).map((r) => `${r.name} ${r.pct.toFixed(1)} %`).join(', ')}.`);
  if (ls) {
    const poll = c.id === '250' && candidacyOf(s, me.id) ? pollOf(s, me.id) : 0;
    if (poll && ls.poll) out.push(`Dans les sondages, tu es passé·e de ${ls.poll} % à ${poll} %.`);
    if (isHeadOfState(s, pl)) out.push(`Ta popularité : ${Math.round(ls.approval)} % → ${Math.round(c.approval)} %.`);
  }
  const hot = (pl.secrets ?? []).filter((k) => k.stage === 'article' || k.stage === 'enquete');
  if (hot.length) out.push(`⚠️ Une affaire te menace : ${hot[0].label}.`);
  const waiting = pl.inbox.filter((m) => m.choices && !m.resolved).length;
  if (waiting) out.push(`${waiting} décision(s) t'attendent.`);
  return out;
}
export function markSeen(s: GameState, pl: Player) {
  const me = s.pols[pl.polId];
  const c = s.countries[pl.countryId];
  pl.lastSeen = { day: s.day, poll: c.id === '250' && candidacyOf(s, me.id) ? pollOf(s, me.id) : 0, approval: c.approval, noto: me.notoriete, symp: me.sympathie };
}

// ---------- 2K-01 · Ta page d'encyclopédie / 2K-09 · manuel d'histoire ----------
export function encyclopedia(s: GameState, pl: Player) {
  const me = s.pols[pl.polId];
  const c = s.countries[pl.countryId];
  const party = me.partyId ? s.parties[me.partyId] : null;
  const born = dateOf(s, 0).getUTCFullYear() - me.age;
  const mand = me.mandates.map((m) => (m === 'depute' ? 'député·e' : m.replace(':', ' de ').replace('maire', 'maire').replace('conseiller_departemental', 'conseiller·e départemental·e').replace('conseiller_regional', 'conseiller·e régional·e')));
  const elections = s.elections.filter((e) => e.results.some((r) => r.id === me.id || r.id === me.partyId));
  const laws = (s.govs[c.id]?.laws ?? []).filter((l) => l.status === 'adoptee');
  const exposed = [...me.skeletons.filter((k) => k.exposed).map((k) => k.label), ...(pl.secrets ?? []).filter((k) => k.stage !== 'cache').map((k) => k.label)];
  const quotes = (pl.quotes ?? []).slice(0, 5);
  const intro = `${me.name}, né·e en ${born}, est ${me.gender === 'F' ? 'une femme politique' : 'un homme politique'} ${c.name === 'France' ? 'français' : `de ${c.name}`}${party ? `, membre de ${party.name} (${party.short})` : ''}. ${isHeadOfState(s, pl) ? `Depuis ${fmtDay(s, s.govs[c.id]?.since ?? 0, true)}, ${me.gender === 'F' ? 'elle' : 'il'} est ${c.leaderTitle.toLowerCase()}.` : `${me.gender === 'F' ? 'Elle' : 'Il'} est actuellement ${me.role.toLowerCase()}.`}`;
  const sections: { t: string; lines: string[] }[] = [
    { t: 'Parcours', lines: [`Avant la politique : ${me.background}.`, mand.length ? `Mandats : ${mand.join(', ')}.` : 'Aucun mandat local à ce jour.', ...pl.log.filter((l) => /élu|nommé|candidat|président|ministre|mairie|maire/i.test(l.text)).slice(0, 6).map((l) => `${fmtDay(s, l.day)} : ${l.text}`)] },
    { t: 'Élections', lines: elections.length ? elections.slice(-6).map((e) => `${e.title} : ${e.results.find((r) => r.id === me.id || r.id === me.partyId)?.pct.toFixed(1) ?? '?'} %${e.winner === me.id || e.winner === me.partyId ? ' (victoire)' : ''}`) : ['Pas encore d\'élection disputée.'] },
    { t: 'Action au pouvoir', lines: laws.length ? laws.slice(-8).map((l) => `Loi : ${l.id.replace(/_/g, ' ')}${l.via493 ? ' (49.3)' : ''}`) : ['—'] },
    { t: 'Controverses', lines: exposed.length ? exposed.slice(0, 6) : ['Aucune affaire publique connue.'] },
    { t: 'Citations', lines: quotes.length ? quotes.map((q) => `« ${q.text} »`) : ['—'] },
  ];
  return { title: me.name, intro, sections, history: historyParagraph(s, pl) };
}
export function historyParagraph(s: GameState, pl: Player): string {
  const me = s.pols[pl.polId];
  const c = s.countries[pl.countryId];
  const chef = isHeadOfState(s, pl);
  const g = s.govs[c.id];
  if (!chef) return `${me.name} restera comme ${me.notoriete > 70 ? 'une figure majeure' : 'une figure'} de la vie politique de son époque, ${me.sympathie > 20 ? 'appréciée de beaucoup' : me.sympathie < -20 ? 'très contestée' : 'qui divisait'}, sans jamais accéder au pouvoir suprême… pour l'instant.`;
  const laws = (g?.laws ?? []).filter((l) => l.status === 'adoptee').length;
  const demo = c.democracy >= 80 ? 'dans le respect des institutions' : c.democracy >= 50 ? 'en malmenant parfois les contre-pouvoirs' : 'en faisant basculer le pays vers un régime autoritaire';
  const eco = c.growth > 1.5 ? 'une période de croissance' : c.growth < 0.3 ? 'des années économiques difficiles' : 'une croissance modeste';
  const lieux = c.approval > 55 && c.democracy > 60 ? ` Des écoles, des rues et une gare portent aujourd'hui son nom.` : c.approval > 40 ? ' Une rue de sa ville natale porte son nom.' : '';
  return `Arrivé·e au pouvoir en ${dateOf(s, g?.since ?? 0).getUTCFullYear()}, ${me.name} a gouverné ${demo}.${lieux} Son passage reste associé à ${eco}, à ${laws} loi(s) adoptée(s) et à une popularité ${c.approval > 50 ? 'élevée' : c.approval > 30 ? 'moyenne' : 'au plus bas'}. Les manuels de 2060 retiendront ${me.sympathie > 20 ? 'une présidence plutôt aimée' : me.sympathie < -20 ? 'une présidence très contestée' : 'une présidence qui a divisé le pays'}.`;
}

// ---------- 2M-03 · Le courrier des Français ----------
export const VIE_TEMPLATES: Tpl[] = [
  {
    id: 'courrier', who: 'any', w: 0.9, cd: 30,
    make: (x) => {
      const p = R.pick(PERSONAS);
      const kind = R.pick(['aide', 'colere', 'merci']);
      const nm = genName(R, R.chance(0.5) ? 'F' : 'H', 'France');
      const body = kind === 'aide' ? `« Je m'appelle ${nm.split(' ')[0]}, ${p.job} à ${p.place}. Je n'arrive plus à payer mon loyer depuis que ${R.pick(['mon mari est malade', 'j\'ai perdu mon emploi', 'les prix ont explosé'])}. Pouvez-vous m'aider ? »` : kind === 'colere' ? `« Je vous écris en colère. ${R.pick(p.neg)} Est-ce que quelqu'un va enfin nous écouter ? »` : `« Je voulais simplement vous dire merci. ${R.pick(p.pos)} »`;
      return { from: nm, role: 'Courrier des Français', subject: kind === 'aide' ? 'Une lettre qui demande de l\'aide' : kind === 'colere' ? 'Une lettre en colère' : 'Une lettre de remerciement', body, choices: [ch('repondre', 'Répondre personnellement', 'Proximité'), ch('publier', 'Publier la lettre et ta réponse', 'Communication'), ch('rien', 'Classer')], p: { kind, seg: p.seg } };
    },
    res: {
      repondre: (x, p) => {
        x.me.sympathie = clamp(x.me.sympathie + 0.5, -100, 100);
        return 'Ta lettre manuscrite touche son destinataire. Il ou elle la montre à tout son quartier.';
      },
      publier: (x, p) => {
        if (R.chance(0.7)) {
          x.me.sympathie = clamp(x.me.sympathie + 1.5, -100, 100);
          x.me.segImage[p.seg] = clamp((x.me.segImage[p.seg] ?? 0) + 1, -45, 45);
          return 'Le moment est beau : la lettre et ta réponse font le tour des réseaux.';
        }
        x.me.sympathie = clamp(x.me.sympathie - 1.5, -100, 100);
        return 'On t\'accuse d\'exploiter la détresse d\'un citoyen. Polémique.';
      },
      rien: () => 'La lettre rejoint la pile.',
    },
  },
  {
    id: 'prix_question', who: 'any', w: 0.6, cd: 160,
    cond: (x) => x.c.id === '250' && x.me.notoriete > 40,
    make: (x) => {
      const pr = prices(x.s);
      const item = R.pick(pr.filter((p) => ['baguette', 'metro', 'plein'].includes(p.id)));
      const good = Math.round(item.v * 100) / 100;
      const opts = [good, Math.round(good * R.range(0.45, 0.7) * 100) / 100, Math.round(good * R.range(1.4, 1.9) * 100) / 100].sort(() => R.next() - 0.5);
      return { from: R.pick(['BFMTV', 'France 2', 'TF1', 'RMC']), role: 'Question piège en direct', subject: `« Combien coûte ${item.name.toLowerCase()} ? »`, body: `En direct, le journaliste te pose LA question piège : « Combien coûte ${item.name.toLowerCase()} aujourd'hui ? »`, choices: opts.map((v, i) => ch('o' + i, `${v.toFixed(2).replace('.', ',')} €`)), p: { good, opts }, urgent: true };
    },
    res: Object.fromEntries([0, 1, 2].map((i) => ['o' + i, (x: any, p: any) => {
      if (p.opts[i] === p.good) {
        x.me.credibilite = clamp(x.me.credibilite + 2, 0, 100);
        return 'Bonne réponse ! Tu prouves que tu fais tes courses.';
      }
      x.me.sympathie = clamp(x.me.sympathie - 3, -100, 100);
      x.me.credibilite = clamp(x.me.credibilite - 2, 0, 100);
      return `Raté : c'était ${p.good.toFixed(2).replace('.', ',')} €. La séquence tourne en boucle : « déconnecté·e ».`;
    }])),
  },
];
export { presShares };

/** Statistiques après une élection (2K-06). */
export function afterElection(s: GameState, winnerId: string) {
  for (const pl of s.players) {
    bump(pl, 'elections');
    if (pl.polId === winnerId || pl.partyId === winnerId) bump(pl, 'victoires');
    if (pl.polId === winnerId && s.fr.pres.r1?.[winnerId] !== undefined && s.fr.pres.r1[winnerId] > 50) unlock(s, pl, 'premier_tour');
  }
}
