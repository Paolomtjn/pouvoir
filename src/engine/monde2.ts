// Le monde et l'Europe : la négociation en mini-jeu (2F-04), le Conseil européen (Q-03) et sa nuit de sommet (2F-05),
// les alliances entre pays (2H-07), la PAC (2H-06), le commissaire européen (2H-01), les guerres qui évoluent (Q-25).
import type { GameState, Player, Choice } from './types';
import type { Ctx, Tpl } from './events';
import { schedule, ctxOf } from './events';
import { clamp } from './rng';
import { R, addNews, nudge, sendMsg, isHeadOfState, dateOf } from './core';
import { addLobby } from './societe';

const ch = (id: string, label: string, tag?: string, cost?: number): Choice => ({ id, label, tag, cost });

// ---------- 2F-04 · La négociation ----------
export interface Nego { topic: string; who: string; issue: string; red: number; patience: number; last: number; theirs: number; rounds: number; stake?: string }
export const NEGO_TACTICS = [
  { id: 'compromis', label: 'Chercher le compromis', desc: 'Fait un peu baisser leur ligne rouge.' },
  { id: 'menace', label: 'Menacer', desc: 'Peut faire beaucoup reculer leur ligne… ou tout faire capoter.' },
  { id: 'bluff', label: 'Bluffer (« c\'est ma dernière offre »)', desc: 'Si ça passe, ils acceptent moins. Si c\'est éventé, ils se braquent.' },
  { id: 'ecoute', label: 'Écouter leurs raisons', desc: 'Leur patience remonte.' },
];
/** Ouvre une négociation : c'est un message spécial joué dans la boîte de réception. */
export function openNego(s: GameState, pl: Player, topic: string, who: string, issue: string, stake?: string, red = R.int(35, 75)) {
  const n: Nego = { topic, who, issue, red, patience: R.int(3, 5), last: 0, theirs: Math.min(100, red + R.int(15, 30)), rounds: 0, stake };
  sendMsg(s, pl, { kind: 'nego', urgent: true, from: who, role: 'Négociation', subject: `Négociation : ${issue}`, body: `${who} attend ton offre. Le curseur va de 0 (tu ne cèdes rien) à 100 (tu leur donnes tout). Ils ont une ligne rouge cachée : en dessous, ils refusent. Plus tu cèdes, moins tu gagnes. Leur patience : ${n.patience} tours.`, ref: { tpl: '_nego', p: n as any }, expires: s.day + 5 });
}
export function negoStep(s: GameState, pl: Player, msgId: string, offer: number, tactic: string): { status: 'counter' | 'deal' | 'fail'; text: string; theirs?: number } {
  const m = pl.inbox.find((x) => x.id === msgId);
  if (!m || m.resolved || m.kind !== 'nego') return { status: 'fail', text: 'Cette négociation est terminée.' };
  const n = m.ref!.p as Nego;
  const me = s.pols[pl.polId];
  n.rounds++;
  let txt = '';
  if (tactic === 'compromis') n.red -= R.int(2, 6);
  if (tactic === 'ecoute') n.patience += 1;
  if (tactic === 'menace') {
    if (R.chance(0.35 + me.stats.charisme / 300)) { n.red -= R.int(8, 15); txt = 'Ta menace porte : ils reculent. '; } else { n.patience -= 2; txt = 'Ta menace les braque. '; }
  }
  if (tactic === 'bluff' && offer < n.red) {
    if (R.chance(0.3 + me.stats.eloquence / 300)) { n.red = offer; txt = 'Ton bluff passe ! '; } else { n.patience -= 1; n.red += 5; txt = 'Ton bluff est éventé. '; }
  }
  n.red = clamp(n.red, 5, 95);
  if (offer >= n.red) return finish(s, pl, m, n, offer, `${txt}Accord trouvé à ${offer}/100.`);
  n.patience -= 1;
  if (n.patience <= 0) return finish(s, pl, m, n, -1, `${txt}Ils claquent la porte. Pas d'accord.`);
  n.theirs = Math.round(Math.max(n.red, n.theirs - (n.theirs - n.red) * R.range(0.25, 0.5)));
  n.last = offer;
  return { status: 'counter', text: `${txt}Ils refusent ${offer}/100 et proposent ${n.theirs}/100. Patience restante : ${n.patience}.`, theirs: n.theirs };
}
function finish(s: GameState, pl: Player, m: any, n: Nego, offer: number, text: string): { status: 'deal' | 'fail'; text: string } {
  m.resolved = offer >= 0 ? 'accord' : 'echec';
  m.read = true;
  const x = ctxOf(s, pl);
  const out = (NEGO_OUTCOMES[n.topic] ?? NEGO_OUTCOMES.default)(x, offer, n);
  m.outcome = `${text} ${out}`;
  return { status: offer >= 0 ? 'deal' : 'fail', text: `${text} ${out}` };
}
/** Une négociation laissée sans réponse échoue. */
export function expireNegos(s: GameState) {
  for (const pl of s.players) for (const m of pl.inbox) {
    if (m.kind === 'nego' && !m.resolved && m.expires !== undefined && m.expires <= s.day) finish(s, pl, m, m.ref!.p as Nego, -1, 'Personne n\'a fait d\'offre à temps.');
    if (m.kind === 'hours' && !m.resolved && m.expires !== undefined && m.expires <= s.day) { m.resolved = 'fini'; m.read = true; m.outcome = 'La journée est passée.'; }
  }
}
/** Ce que rapporte l'accord : gain = 100 − ce que tu as cédé. */
export const NEGO_OUTCOMES: Record<string, (x: Ctx, offer: number, n: Nego) => string> = {
  syndicats: (x, offer) => {
    if (offer < 0) { if (x.gov?.mods) x.gov.mods.tension = clamp(x.gov.mods.tension + 10, 0, 100); return 'Les syndicats appellent à la grève.'; }
    if (x.gov?.mods) { x.gov.mods.tension = clamp(x.gov.mods.tension - 8 - offer / 8, 0, 100); x.gov.mods.deficit += offer / 600; }
    addLobby(x.s, x.pl, 'cgt', offer / 6 - 3);
    addLobby(x.s, x.pl, 'cfdt', 6);
    return offer > 70 ? 'Accord généreux : la paix sociale coûte cher.' : 'Accord serré : tu as su tenir.';
  },
  conseil_ue: (x, offer, n) => {
    if (offer < 0) { nudge(x.me, { cred: -2 }); x.c.stability = clamp(x.c.stability - 1, 0, 100); addNews(x.s, x.c.id, `Conseil européen : échec des négociations sur ${n.issue}`, 'international', 'Le Monde', 'neg'); return 'Le sommet se termine sans accord. La France est isolée.'; }
    const gain = (100 - offer) / 100;
    nudge(x.me, { cred: 1 + gain * 4 });
    if (n.stake === 'pac') { nudge(x.me, { seg: { agriculteurs: gain * 4 } }); addLobby(x.s, x.pl, 'fnsea', gain * 15); }
    if (n.stake === 'budget' && x.gov?.mods) x.gov.mods.deficit -= gain * 0.15;
    if (n.stake === 'commissaire') nudge(x.me, { cred: gain * 3 });
    if (n.stake === 'migrations') nudge(x.me, { seg: { retraites: gain * 2 } });
    addNews(x.s, x.c.id, `Conseil européen : accord ${gain > 0.5 ? 'favorable à la France' : 'arraché de justesse'} sur ${n.issue}`, 'international', 'Le Monde', gain > 0.5 ? 'pos' : 'neu');
    return gain > 0.5 ? 'La France sort gagnante du sommet.' : 'Un compromis à l\'européenne, sans grand gain.';
  },
  alliance: (x, offer, n) => {
    if (offer < 0) return 'Pas d\'alliance cette fois.';
    if (x.party && n.stake) x.pl.ally = n.stake;
    return `Alliance conclue. Tu as cédé ${offer} % des circonscriptions disputées.`;
  },
  default: (x, offer) => (offer < 0 ? 'Échec.' : `Accord à ${offer}/100.`),
};

// ---------- Q-25 · Les guerres qui évoluent ----------
function warsInit(s: GameState) {
  if (s.wars) return;
  s.wars = [];
  for (const c of Object.values(s.countries)) for (const b of c.atWar) if (c.id < b) s.wars.push({ a: c.id, b, intensity: 60, phase: 'guerre', since: 0 });
}
function warsMonthly(s: GameState) {
  warsInit(s);
  for (const w of s.wars!) {
    const A = s.countries[w.a];
    const B = s.countries[w.b];
    if (!A || !B) continue;
    w.intensity = clamp(w.intensity + R.normal(-1, 8) + (s.world.tension - 50) / 20, 0, 100);
    if (w.phase === 'guerre' && w.intensity < 25 && R.chance(0.3)) {
      w.phase = 'treve';
      w.since = s.day;
      addNews(s, w.a, `Trêve entre ${A.name} et ${B.name}`, 'monde', 'Reuters', 'pos');
    } else if (w.phase === 'treve' && w.intensity > 55 && R.chance(0.35)) {
      w.phase = 'guerre';
      w.since = s.day;
      addNews(s, w.a, `La trêve est rompue : les combats reprennent entre ${A.name} et ${B.name}`, 'monde', 'Reuters', 'neg');
    } else if (w.phase === 'treve' && s.day - w.since > 240 && R.chance(0.15)) {
      w.phase = 'paix';
      A.atWar = A.atWar.filter((x) => x !== w.b);
      B.atWar = B.atWar.filter((x) => x !== w.a);
      addNews(s, w.a, `Accord de paix entre ${A.name} et ${B.name}`, 'monde', 'Reuters', 'pos');
    } else if (w.phase === 'guerre' && w.intensity > 85 && R.chance(0.3)) addNews(s, w.a, `Escalade : ${A.name} et ${B.name} franchissent un nouveau seuil`, 'monde', 'Reuters', 'neg');
  }
  s.wars = s.wars!.filter((w) => w.phase !== 'paix' || s.day - w.since < 60);
  s.world.tension = clamp(s.world.tension + (s.wars.filter((w) => w.phase === 'guerre').reduce((a, w) => a + w.intensity, 0) / 100 - 1.5) * 0.3, 10, 100);
}

const EU_TOPICS = [
  { stake: 'pac', issue: 'le budget de la politique agricole commune', who: 'Les 27 dirigeants européens' },
  { stake: 'budget', issue: 'le budget européen sur sept ans', who: 'Les pays « frugaux » du Nord' },
  { stake: 'migrations', issue: 'la répartition des demandeurs d\'asile', who: 'Les pays de l\'Est' },
  { stake: 'commissaire', issue: 'le portefeuille du commissaire français', who: 'La présidence de la Commission' },
  { stake: 'defense', issue: 'l\'Europe de la défense et l\'aide à l\'Ukraine', who: 'L\'Allemagne et la Pologne' },
];

export function mondeDaily(s: GameState) {
  expireNegos(s);
  if (s.day % 30 === 21) warsMonthly(s);
  const d = dateOf(s, s.day);
  // Q-03 : un Conseil européen par trimestre (mars, juin, octobre, décembre)
  const euMonth = [2, 5, 9, 11].includes(d.getUTCMonth()) && d.getUTCDate() === 20;
  for (const pl of s.players) {
    if (pl.gameOver || !isHeadOfState(s, pl)) continue;
    const c = s.countries[pl.countryId];
    if (euMonth && c.region === 'Europe' && ['250', '276', '380', '724', '616', '528', '056'].includes(c.id)) schedule(s, pl, 'conseil_ue', 0, {});
    // Q-25 : quand une guerre bascule, la France doit se positionner
    const w = s.wars?.find((k) => k.phase === 'guerre' && k.intensity > 75 && s.day - k.since > 30);
    if (w && s.day % 30 === 22 && R.chance(0.3)) schedule(s, pl, 'guerre_choix', 0, { a: w.a, b: w.b });
  }
}

export const MONDE_TEMPLATES: Tpl[] = [
  {
    id: 'conseil_ue', who: 'chef', w: 0, cd: 0, followup: true,
    make: (x) => {
      const t = R.pick(EU_TOPICS);
      return { from: 'conseiller', role: 'Sherpa européen', subject: `Conseil européen : ${t.issue}`, body: `Sommet à Bruxelles. Au menu : ${t.issue}. Avant d'entrer en salle, avec qui fais-tu alliance ? (2H-07)`, choices: [ch('allemagne', 'Le couple franco-allemand', 'Moteur'), ch('sud', 'Les pays du Sud (Italie, Espagne)', 'Solidarité'), ch('est', 'Les pays de l\'Est', 'Sécurité'), ch('seul', 'Jouer seul·e', 'Souveraineté')], p: t };
    },
    res: Object.fromEntries(['allemagne', 'sud', 'est', 'seul'].map((k) => [k, (x: Ctx, p: any) => {
      const bonus = k === 'allemagne' ? (p.stake === 'budget' || p.stake === 'defense' ? -12 : -5) : k === 'sud' ? (p.stake === 'migrations' || p.stake === 'pac' ? -12 : -4) : k === 'est' ? (p.stake === 'defense' ? -14 : -3) : 6;
      openNego(x.s, x.pl, 'conseil_ue', p.who, p.issue, p.stake, clamp(R.int(40, 70) + bonus, 15, 90));
      return k === 'seul' ? 'Tu entres seul·e dans la salle. Ce sera dur. La négociation t\'attend dans la boîte de réception.' : 'Ton alliance est nouée. La négociation de la nuit t\'attend dans la boîte de réception.';
    }])),
  },
  {
    id: 'guerre_choix', who: 'chef', w: 0, cd: 0, followup: true,
    make: (x, p) => {
      const A = x.s.countries[p.a];
      const B = x.s.countries[p.b];
      if (!A || !B) return null;
      return { from: 'conseiller', role: 'Chef d\'état-major', subject: `Escalade entre ${A.name} et ${B.name}`, body: `La guerre entre ${A.name} et ${B.name} s'intensifie. Les alliés attendent la position de la France.`, choices: [ch('mediation', 'Proposer une médiation', 'Diplomatie', 1), ch('soutien', `Soutenir ${A.name} (armes, argent)`, 'Engagement'), ch('neutre', 'Rester neutre', 'Prudence')], p };
    },
    res: {
      mediation: (x, p) => { const w = x.s.wars?.find((k) => k.a === p.a && k.b === p.b); if (w && R.chance(0.35 + x.me.stats.reseau / 300)) { w.intensity -= 30; nudge(x.me, { cred: 4, noto: 3 }); addNews(x.s, x.c.id, `Médiation française : ${x.s.countries[p.a].name} et ${x.s.countries[p.b].name} acceptent de discuter`, 'international', 'Reuters', 'pos'); return 'Ta médiation fait baisser la tension. La France retrouve son rang.'; } nudge(x.me, { cred: -1 }); return 'Ta médiation est poliment ignorée.'; },
      soutien: (x, p) => { const w = x.s.wars?.find((k) => k.a === p.a && k.b === p.b); if (w) w.intensity += 5; if (x.gov?.mods) x.gov.mods.deficit += 0.05; nudge(x.me, { cred: 1 }); return 'La France s\'engage. Les alliés saluent, l\'autre camp menace.'; },
      neutre: (x) => { nudge(x.me, { cred: -0.5 }); return 'La France reste en retrait.'; },
    },
  },
];
export { openNego as startNegotiation };
