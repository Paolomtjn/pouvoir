// Les partis de l'intérieur (E-01 courants, E-02 congrès, E-03 primaires) et deux nouvelles élections :
// les européennes de 2029 (K-18) et les municipales de 2032 (K-17).
import type { GameState, Player, Choice, Party, Ideo } from './types';
import type { Ctx, Tpl } from './events';
import { schedule } from './events';
import { clamp, hashStr, Rng } from './rng';
import { dist } from './ideology';
import { R, addNews, nudge, candidacyOf, dayOf, dateOf, computeShares, pollOf, isHeadOfState } from './core';
import { partyOptions, deptMap } from './legislatives';
import { DEPTS, familyOfParty } from '../data/departements';
import { bump, unlock } from './vie';
import { addRel, grudge } from './rel';
import { openHours } from './hours';

const ch = (id: string, label: string, tag?: string, cost?: number): Choice => ({ id, label, tag, cost });
const last = (n: string) => n.split(' ').slice(-1)[0];

// ---------- E-01 · Les courants internes ----------
export function ensureCurrents(s: GameState, party: Party) {
  if (party.currents || party.members < 800) return;
  const rng = new Rng(hashStr('cur' + party.id));
  const left = party.ideo.eco < -20;
  const right = party.ideo.eco > 20;
  const names = left ? ['Aile gauche', 'Réformistes', 'Légitimistes', 'Écolos du parti'] : right ? ['Aile libérale', 'Aile conservatrice', 'Légitimistes', 'Aile sociale'] : ['Légitimistes', 'Aile sociale', 'Aile libérale', 'Souverainistes du parti'];
  const n = party.members > 20000 ? rng.int(3, 4) : 2;
  const members = Object.values(s.pols).filter((p) => p.partyId === party.id && p.alive && !p.playerId).sort((a, b) => b.notoriete - a.notoriete);
  const shifts: Partial<Ideo>[] = [{ eco: -18 }, { eco: 18 }, {}, { env: 25, souv: -10 }];
  let rest = 100;
  party.currents = names.slice(0, n).map((name, i) => {
    const w = i === n - 1 ? rest : rng.int(15, Math.max(16, Math.round(rest / (n - i)) + 10));
    rest -= w;
    const sh = shifts[i] ?? {};
    const ideo: Partial<Ideo> = {};
    for (const k of ['eco', 'auth', 'souv', 'soc', 'env'] as const) ideo[k] = clamp((party.ideo[k] ?? 0) + ((sh as any)[k] ?? 0), -100, 100);
    return { id: party.id + '_c' + i, name, leaderId: members[i + 1]?.id ?? members[0]?.id, weight: Math.max(5, w), mood: 60, ideo };
  });
}
/** Une prise de position ou une loi fait plaisir à certains courants et fâche les autres. */
export function currentsReact(s: GameState, pl: Player, ideo: Partial<Ideo>, w = 1) {
  const party = pl.partyId ? s.parties[pl.partyId] : null;
  if (!party) return;
  ensureCurrents(s, party);
  for (const c of party.currents ?? []) c.mood = clamp(c.mood + (0.5 - dist(c.ideo as Ideo, ideo)) * 8 * w, 0, 100);
}
function currentsMonthly(s: GameState, pl: Player) {
  const party = pl.partyId ? s.parties[pl.partyId] : null;
  if (!party) return;
  ensureCurrents(s, party);
  const cur = party.currents ?? [];
  if (!cur.length) return;
  const avg = cur.reduce((a, c) => a + c.mood * c.weight, 0) / cur.reduce((a, c) => a + c.weight, 0);
  party.cohesion = clamp(party.cohesion + (avg - party.cohesion) * 0.1, 0, 100);
  for (const c of cur) c.mood = clamp(c.mood + (60 - c.mood) * 0.05, 0, 100);
  const angry = cur.find((c) => c.mood < 25);
  if (angry && R.chance(0.35)) schedule(s, pl, 'courant_fronde', 0, { cur: angry.id });
}

// ---------- K-18 / K-17 · dates ----------
const EURO = [2029, 2034, 2039];
const MUNI = [2032, 2038];

function europeennes(s: GameState) {
  const fr = s.countries['250'];
  const opts = partyOptions(s);
  const head = fr.leaderId ? s.pols[fr.leaderId] : undefined;
  // vote sanction : le parti au pouvoir est puni, les partis contestataires profitent
  for (const o of opts) {
    if (head?.partyId === o.id) o.bias -= 0.35;
    if (Math.abs(o.ideo.souv ?? 0) > 40) o.bias += 0.15;
    const pl = s.players.find((p) => p.partyId === o.id);
    if (pl?.flags.teteListe) o.bias += pl.flags.teteListe === 1 ? 0.1 : pl.flags.teteListe === 2 ? 0.25 : 0.05;
  }
  const { shares, turnout } = computeShares(s, opts, 0.07);
  const sorted = Object.entries(shares).sort((a, b) => b[1] - a[1]);
  const elig = sorted.filter(([, v]) => v >= 5);
  const tot = elig.reduce((a, [, v]) => a + v, 0);
  const seats: Record<string, number> = {};
  let left = 81;
  for (const [id, v] of elig) {
    seats[id] = Math.floor((v / tot) * 81);
    left -= seats[id];
  }
  for (const [id] of elig.slice(0, left)) seats[id]++;
  const year = dateOf(s, s.day).getUTCFullYear();
  s.elections.push({
    day: s.day, countryId: '250', type: 'europeennes', title: `Européennes ${year} — 81 sièges`, round: 1,
    results: sorted.slice(0, 10).map(([id, v]) => ({ id, name: s.parties[id]?.name ?? id, color: s.parties[id]?.color ?? '#888', pct: Math.round(v * 100) / 100, seats: seats[id] ?? 0 })),
    turnout: Math.round(turnout * 0.68 * 10) / 10, winner: sorted[0][0],
    map: deptMap(s, Object.fromEntries(sorted.slice(0, 6)), (id) => id, (id) => s.parties[id]?.color ?? '#888'),
  } as any);
  const groupes = ['le PPE (droite)', 'les sociaux-démocrates', 'les libéraux', 'les patriotes', 'les Verts'];
  addNews(s, '250', `Parlement européen : ${R.pick(groupes)} reste le premier groupe ; la présidence de la Commission se négocie`, 'international', 'Le Monde');
  addNews(s, '250', `Européennes : ${s.parties[sorted[0][0]]?.short} en tête (${sorted[0][1].toFixed(1)} %)${head?.partyId && head.partyId !== sorted[0][0] ? ', lourde défaite pour le pouvoir' : ''}`, 'election', 'France 2');
  for (const pl of s.players) {
    if (!pl.partyId) continue;
    const v = shares[pl.partyId] ?? 0;
    bump(pl, 'elections');
    if (sorted[0][0] === pl.partyId) bump(pl, 'victoires');
    nudge(s.pols[pl.polId], { noto: 2, cred: v > 15 ? 2 : v < 5 ? -3 : 0 });
    const party = s.parties[pl.partyId];
    party.treasury = Math.round((party.treasury + (seats[pl.partyId] ?? 0) * 0.05) * 1000) / 1000;
    delete pl.flags.teteListe;
  }
  (s as any).lastEuroIdx = s.elections.length - 1;
}

// ---------- K-17 · les municipales : les grandes villes comme trophées ----------
export const BIG_CITIES: { name: string; dept: string; size: number }[] = [
  { name: 'Paris', dept: '75', size: 5 }, { name: 'Marseille', dept: '13', size: 4 }, { name: 'Lyon', dept: '69', size: 4 }, { name: 'Toulouse', dept: '31', size: 3 },
  { name: 'Nice', dept: '06', size: 3 }, { name: 'Nantes', dept: '44', size: 3 }, { name: 'Montpellier', dept: '34', size: 3 }, { name: 'Strasbourg', dept: '67', size: 3 },
  { name: 'Bordeaux', dept: '33', size: 3 }, { name: 'Lille', dept: '59', size: 3 }, { name: 'Rennes', dept: '35', size: 2 }, { name: 'Perpignan', dept: '66', size: 2 },
];
function cityScore(s: GameState, partyId: string, dept: string): number {
  const d = DEPTS.find((x) => x.code === dept);
  const p = s.parties[partyId];
  if (!d || !p) return 0;
  const fam = familyOfParty(partyId, p.ideo);
  return d.lean[fam] * (0.6 + Math.log(p.elus / 1500 + 1.2) * 0.4);
}
function municipalesNational(s: GameState) {
  const fr = s.countries['250'];
  const parties = fr.parties.map((id) => s.parties[id]).filter((p) => p && p.members > 2000);
  const won: string[] = [];
  for (const c of BIG_CITIES) {
    if (s.players.some((pl) => pl.flags['muniCity'] === hashStr(c.name))) continue;
    const best = parties.map((p) => [p, cityScore(s, p.id, c.dept) * (0.8 + R.next() * 0.5)] as const).sort((a, b) => b[1] - a[1])[0];
    if (best) won.push(`${c.name} → ${best[0].short}`);
  }
  addNews(s, '250', `Municipales : ${won.slice(0, 6).join(', ')}`, 'election', 'France 3');
}

// ---------- E-03 · la primaire ----------
function primaryRival(s: GameState, pl: Player) {
  const me = s.pols[pl.polId];
  return Object.values(s.pols).filter((p) => p.partyId === me.partyId && p.id !== me.id && p.alive && !p.playerId && p.notoriete > 50 && p.stats.ambition > 65).sort((a, b) => b.notoriete - a.notoriete)[0];
}

export function partisDaily(s: GameState) {
  const d = dateOf(s, s.day);
  const y = d.getUTCFullYear();
  const md = `${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
  // européennes : début juin
  if (EURO.includes(y) && md === '04-10') for (const pl of s.players) if (pl.partyId && pl.countryId === '250') schedule(s, pl, 'tete_liste', 0, {});
  if (EURO.includes(y) && md === '06-09') europeennes(s);
  // municipales : mars
  if (MUNI.includes(y) && md === '01-10') for (const pl of s.players) if (pl.partyId && pl.countryId === '250' && !isHeadOfState(s, pl)) schedule(s, pl, 'muni_choix', 0, {});
  if (MUNI.includes(y) && md === '03-15') municipalesNational(s);
  for (const pl of s.players) {
    if (pl.gameOver || !pl.partyId || (pl.role ?? 'politique') !== 'politique') continue;
    const party = s.parties[pl.partyId];
    if (s.day % 30 === 13) currentsMonthly(s, pl);
    // E-02 : un congrès tous les deux ans et demi environ
    party.congressDay ??= s.day + 200 + (hashStr(party.id) % 400);
    if (s.day === party.congressDay) {
      party.congressDay = s.day + 900;
      if (party.members > 800) schedule(s, pl, 'congres', 0, {});
    }
    // E-03 : la primaire, huit mois avant le premier tour
    const P = s.fr.pres;
    if (pl.countryId === '250' && s.day === P.round1 - 240 && candidacyOf(s, pl.polId) && primaryRival(s, pl)) schedule(s, pl, 'primaire', 0, {});
  }
}

export const PARTIS_TEMPLATES: Tpl[] = [
  {
    id: 'courant_fronde', who: 'any', w: 0, cd: 0, followup: true,
    make: (x, p) => {
      const c = x.party?.currents?.find((k) => k.id === p.cur);
      if (!c) return null;
      const l = c.leaderId ? x.s.pols[c.leaderId] : undefined;
      return { from: l?.name ?? c.name, role: `Chef de file : ${c.name}`, subject: `${c.name} menace de faire sécession`, body: `${l ? last(l.name) : 'Le courant'} (${c.name}, ${c.weight} % du parti) estime que tu trahis la ligne. « Soit tu nous entends, soit on part. »`, choices: [ch('concession', 'Leur faire une concession', 'Unité'), ch('exclure', 'Exclure les meneurs', 'Autorité'), ch('ignorer', 'Ignorer')], p };
    },
    res: {
      concession: (x, p) => { const c = x.party!.currents!.find((k) => k.id === p.cur)!; c.mood += 25; nudge(x.me, { cred: -1 }); return 'Le courant rentre dans le rang.'; },
      exclure: (x, p) => {
        const c = x.party!.currents!.find((k) => k.id === p.cur)!;
        x.party!.members = Math.round(x.party!.members * (1 - c.weight / 300));
        x.party!.currents = x.party!.currents!.filter((k) => k.id !== c.id);
        if (c.leaderId) grudge(x.s, x.pl, c.leaderId, 40, 'son exclusion');
        addNews(x.s, x.c.id, `${x.party!.short} : les meneurs du courant « ${c.name} » exclus`, 'politique', undefined, 'neg');
        return 'Les meneurs sont exclus. Le parti est plus uni… et plus petit.';
      },
      ignorer: (x) => { x.party!.cohesion = clamp(x.party!.cohesion - 6, 0, 100); return 'La fronde continue en coulisses.'; },
    },
  },
  {
    id: 'congres', who: 'any', w: 0, cd: 0, followup: true,
    make: (x) => {
      ensureCurrents(x.s, x.party!);
      const cur = x.party!.currents ?? [];
      return { from: 'secretaire', role: `Congrès de ${x.party!.short}`, subject: 'Le congrès du parti approche', body: `Tous les militants votent pour élire la direction et la ligne. Les courants : ${cur.map((c) => `${c.name} (${c.weight} %, humeur ${Math.round(c.mood)})`).join(', ')}. Avec qui t'allies-tu pour ta motion ?`, choices: [...cur.map((c) => ch('al_' + c.id, `Alliance avec : ${c.name}`, `${c.weight} %`)), ch('seul', 'Motion seule, sur ton nom', 'Solo')], p: {} };
    },
    res: new Proxy({}, { get: (_t, key: string) => (typeof key === 'string' && (key.startsWith('al_') || key === 'seul') ? (x: Ctx) => {
      const cur = x.party!.currents ?? [];
      const ally = cur.find((c) => 'al_' + c.id === key);
      const base = 22 + x.me.notoriete / 5 + x.me.sympathie / 10 + (x.pl.partyConfidence ?? 60) / 6;
      const score = clamp(base + (ally ? ally.weight * (ally.mood / 70) : 0) + R.normal(0, 6), 5, 85);
      bump(x.pl, 'congres');
      if (ally) ally.mood = clamp(ally.mood + 15, 0, 100);
      for (const c of cur) if (c !== ally) c.mood = clamp(c.mood - 5, 0, 100);
      if (score >= 50) {
        x.party!.leaderId = x.me.id;
        x.party!.cohesion = clamp(x.party!.cohesion + 8, 0, 100);
        x.pl.partyConfidence = clamp((x.pl.partyConfidence ?? 60) + 10, 0, 100);
        addNews(x.s, x.c.id, `Congrès : ${x.me.name} l'emporte avec ${score.toFixed(0)} % des voix`, 'politique');
        return `Ta motion obtient ${score.toFixed(0)} %. Tu tiens le parti. Discours triomphal devant les militants.`;
      }
      const winner = cur.slice().sort((a, b) => b.weight - a.weight)[0];
      if (winner?.leaderId && x.party!.leaderId === x.me.id) x.party!.leaderId = winner.leaderId;
      x.pl.partyConfidence = clamp((x.pl.partyConfidence ?? 60) - 15, 0, 100);
      nudge(x.me, { cred: -3 });
      addNews(x.s, x.c.id, `Congrès : camouflet pour ${x.me.name} (${score.toFixed(0)} %)`, 'politique', undefined, 'neg');
      return `Ta motion n'obtient que ${score.toFixed(0)} %. Tu perds la main sur l'appareil.`;
    } : undefined) }) as any,
  },
  {
    id: 'primaire', who: 'any', w: 0, cd: 0, followup: true,
    make: (x) => {
      const r = primaryRival(x.s, x.pl);
      if (!r) return null;
      return { from: 'secretaire', role: `Direction de ${x.party?.short}`, subject: `Une primaire contre ${r.name} ?`, body: `${r.name} veut lui aussi porter les couleurs du parti à la présidentielle. Le bureau propose une primaire. Quel format ?`, choices: [ch('adherents', 'Primaire des adhérents', 'Militants'), ch('ouverte', 'Primaire ouverte à tous', 'Ouverture', 1), ch('refuser', 'Refuser la primaire', 'Passage en force')], p: { r: r.id } };
    },
    res: Object.fromEntries(['adherents', 'ouverte', 'refuser'].map((k) => [k, (x: Ctx, p: any) => {
      const r = x.s.pols[p.r];
      const me = x.me;
      if (k === 'refuser') {
        grudge(x.s, x.pl, r.id, 30, 'ton refus de primaire');
        x.pl.partyConfidence = clamp((x.pl.partyConfidence ?? 60) - 10, 0, 100);
        if (R.chance(0.4)) {
          if (!x.s.fr.pres.candidates.find((c) => c.polId === r.id)) x.s.fr.pres.candidates.push({ polId: r.id, partyId: r.partyId!, status: 'declare', bias: -0.8, momentum: 0, parrainages: 0, promesses: 300, validated: false });
          addNews(x.s, x.c.id, `${r.name} claque la porte et se présente en dissident`, 'politique', undefined, 'neg');
          return `${r.name} se présente contre toi. Ton camp est divisé.`;
        }
        return 'Tu imposes ta candidature. Le parti grince.';
      }
      const my = me.notoriete * 0.4 + me.sympathie * 0.3 + (x.pl.partyConfidence ?? 60) * 0.5 + (k === 'ouverte' ? pollOf(x.s, me.id) * 1.2 : 0);
      const his = r.notoriete * 0.4 + r.sympathie * 0.3 + r.stats.reseau * 0.5 + (k === 'ouverte' ? pollOf(x.s, r.id) * 1.2 : 0);
      const pct = clamp(50 + (my - his) / 2 + R.normal(0, 8), 15, 85);
      bump(x.pl, 'elections');
      if (pct >= 50) {
        bump(x.pl, 'victoires');
        nudge(me, { noto: 4, cred: 2 });
        const c = candidacyOf(x.s, me.id);
        if (c) c.momentum += 0.03;
        if (R.chance(0.7)) { addRel(x.s, x.pl, r.id, 10, 'Il/elle s\'est rallié·e après la primaire'); return `Tu gagnes la primaire avec ${pct.toFixed(0)} %. ${r.name} se rallie loyalement.`; }
        grudge(x.s, x.pl, r.id, 40, 'sa défaite en primaire');
        return `Tu gagnes avec ${pct.toFixed(0)} %, mais ${r.name} boude et ses fidèles traînent des pieds.`;
      }
      const c = candidacyOf(x.s, me.id);
      if (c) c.status = 'retire';
      if (!x.s.fr.pres.candidates.find((k2) => k2.polId === r.id)) x.s.fr.pres.candidates.push({ polId: r.id, partyId: r.partyId!, status: 'declare', bias: c?.bias ?? -0.5, momentum: 0, parrainages: 0, promesses: c?.promesses ?? 400, validated: false });
      addNews(x.s, x.c.id, `Primaire : ${r.name} bat ${me.name} (${(100 - pct).toFixed(0)} %)`, 'election', undefined, 'neg');
      return `Tu perds la primaire (${pct.toFixed(0)} %). ${r.name} sera le candidat ou la candidate. Tu peux rester loyal·e… ou préparer la suite.`;
    }])),
  },
  {
    id: 'tete_liste', who: 'any', w: 0, cd: 0, followup: true,
    make: (x) => ({ from: 'secretaire', role: `Direction de ${x.party?.short}`, subject: 'Les européennes : qui mène la liste ?', body: 'Les élections européennes ont lieu dans deux mois : proportionnelle nationale, 81 sièges, il faut 5 % pour avoir des élus. C\'est souvent un vote sanction contre le pouvoir. Qui sera tête de liste ?', choices: [ch('moi', 'Toi-même', 'Leader'), ch('star', 'Une personnalité de la société civile', 'Ouverture', 1), ch('jeune', 'Un·e jeune espoir du parti', 'Renouveau')] }),
    res: {
      moi: (x) => { x.pl.flags.teteListe = 1; x.me.fatigue = clamp(x.me.fatigue + 10, 0, 100); return 'Tu mènes la liste. Victoire ou défaite, ce sera la tienne.'; },
      star: (x) => { x.pl.flags.teteListe = 2; if (x.party) x.party.treasury = Math.max(0, x.party.treasury - 0.2); return 'Une personnalité connue mène ta liste. Coup médiatique réussi.'; },
      jeune: (x) => { x.pl.flags.teteListe = 3; nudge(x.me, { seg: { jeunes: 1 } }); return 'Un visage neuf mène ta liste.'; },
    },
  },
  {
    id: 'muni_choix', who: 'any', w: 0, cd: 0, followup: true,
    make: (x) => {
      const home = DEPTS.find((d) => d.code === x.pl.home);
      const opts = [...BIG_CITIES.slice(0, 4), ...(home ? [{ name: `la préfecture de ${home.name}`, dept: home.code, size: 1 }] : [])];
      return { from: 'secretaire', role: 'Fédération du parti', subject: 'Municipales : où te présentes-tu ?', body: 'Les municipales ont lieu en mars. Les grandes villes sont des trophées, mais une défaite coûte cher. Tu te présentes où ?', choices: [...opts.map((c, i) => ch('v' + i, c.name, c.size >= 4 ? 'Trophée' : c.size === 1 ? 'Terre d\'élection' : undefined, 2)), ch('non', 'Ne pas te présenter')], p: { opts } };
    },
    res: Object.fromEntries([...[0, 1, 2, 3, 4].map((i) => ['v' + i, (x: Ctx, p: any) => {
      const c = p.opts[i];
      x.pl.flags['muniCity'] = hashStr(c.name);
      schedule(x.s, x.pl, 'muni_t1', Math.max(1, dayOf(x.s, `${dateOf(x.s, x.s.day).getUTCFullYear()}-03-15`) - x.s.day), { city: c.name, dept: c.dept, size: c.size });
      return `Tu mènes la liste à ${c.name}. Premier tour le 15 mars.`;
    }]), ['non', () => 'Tu ne te présentes pas cette fois.']]),
  },
  {
    id: 'muni_t1', who: 'any', w: 0, cd: 0, followup: true,
    make: (x, p) => {
      const sc = (x.party ? cityScore(x.s, x.party.id, p.dept) : 0.8) * (0.55 + x.me.notoriete / 160 + x.me.sympathie / 300) - p.size * 0.04;
      const pct = clamp(sc * 30 + R.normal(0, 5), 4, 58);
      bump(x.pl, 'elections');
      if (pct >= 50) {
        x.me.mandates.push(`maire:${p.city}`);
        bump(x.pl, 'victoires');
        bump(x.pl, 'mandatLocal');
        unlock(x.s, x.pl, 'maire');
        nudge(x.me, { noto: 4, cred: 3 });
        addNews(x.s, '250', `Municipales : ${x.me.name} élu·e dès le premier tour à ${p.city} (${pct.toFixed(1)} %)`, 'election', 'France 3', 'pos');
        return { from: 'secretaire', role: 'Soirée électorale', subject: `Élu·e maire de ${p.city} dès le 1er tour !`, body: `${pct.toFixed(1)} % : c'est un triomphe.` };
      }
      if (pct < 10) {
        nudge(x.me, { cred: -3 });
        addNews(x.s, '250', `Municipales : déroute de ${x.me.name} à ${p.city} (${pct.toFixed(1)} %)`, 'election', 'France 3', 'neg');
        return { from: 'secretaire', role: 'Soirée électorale', subject: `Éliminé·e à ${p.city}`, body: `${pct.toFixed(1)} % : sous les 10 %, tu ne peux pas te maintenir. Dure soirée.` };
      }
      return { from: 'secretaire', role: 'Soirée électorale', subject: `1er tour à ${p.city} : ${pct.toFixed(1)} %`, body: `Tu es qualifié·e pour le second tour avec ${pct.toFixed(1)} %. Une liste alliée a fait ${(R.range(6, 14)).toFixed(1)} %. Fusionner ?`, choices: [ch('fusion', 'Fusionner avec la liste alliée', 'Alliance'), ch('seul', 'Se maintenir seul·e', 'Fierté')], p: { ...p, pct } };
    },
    res: {
      fusion: (x, p) => { schedule(x.s, x.pl, 'muni_t2', 7, { ...p, bonus: 9 }); return 'Les listes fusionnent. Il faudra partager les postes d\'adjoints.'; },
      seul: (x, p) => { schedule(x.s, x.pl, 'muni_t2', 7, { ...p, bonus: 3 }); return 'Tu pars seul·e au second tour.'; },
    },
  },
  {
    id: 'muni_t2', who: 'any', w: 0, cd: 0, followup: true,
    make: (x, p) => {
      const pct = clamp(p.pct + p.bonus + R.normal(4, 6), 20, 70);
      openHours(x.s, x.pl, 'depouillement', { b1: (pct + R.normal(0, 6)).toFixed(1).replace('.', ','), b2: (pct + R.normal(0, 3)).toFixed(1).replace('.', ','), score: pct.toFixed(1).replace('.', ',') });
      if (pct >= 50) {
        x.me.mandates.push(`maire:${p.city}`);
        bump(x.pl, 'victoires');
        bump(x.pl, 'mandatLocal');
        unlock(x.s, x.pl, 'maire');
        nudge(x.me, { noto: 4, cred: 3 });
        addNews(x.s, '250', `Municipales : ${x.me.name} conquiert ${p.city} (${pct.toFixed(1)} %)`, 'election', 'France 3', 'pos');
        if (x.me.mandates.includes('depute')) schedule(x.s, x.pl, 'cumul_choix', 0, {});
        return { from: 'secretaire', role: 'Soirée électorale', subject: `Tu es maire de ${p.city} !`, body: `${pct.toFixed(1)} % au second tour. La ville est à toi.` };
      }
      nudge(x.me, { cred: -2 });
      return { from: 'secretaire', role: 'Soirée électorale', subject: `Battu·e à ${p.city}`, body: `${pct.toFixed(1)} % au second tour. Le sortant garde la ville.` };
    },
  },
];
