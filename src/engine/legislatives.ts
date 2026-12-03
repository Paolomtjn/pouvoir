// Législatives françaises sur 577 circonscriptions (K-16, B-03, E-05) et carte des départements (U-09).
import type { Chamber, GameState, Ideo, Player } from './types';
import { clamp } from './rng';
import { dist, I } from './ideology';
import { R, addNews, computeShares, candidacyOf, playerOfPol, sendMsg, type Option } from './core';
import { DEPTS, EXTRA_CIRCOS, familyOfParty, type Family } from '../data/departements';

export interface CircoResult {
  dept: string;
  n: number;
  winner: string; // partyId
  r1: Record<string, number>;
  tri: boolean;
}

/** Couleur gagnante par département à partir de parts nationales par parti ou par candidat. */
export function deptMap(s: GameState, shares: Record<string, number>, partyOf: (id: string) => string, colorOf: (id: string) => string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const d of DEPTS) {
    let best = '';
    let bv = -1;
    for (const [id, v] of Object.entries(shares)) {
      const pid = partyOf(id);
      const fam = familyOfParty(pid, s.parties[pid]?.ideo);
      const local = v * d.lean[fam] * (1 + R.normal(0, 0.06));
      if (local > bv) {
        bv = local;
        best = id;
      }
    }
    out[d.code] = colorOf(best);
  }
  return out;
}

export function partyOptions(s: GameState): Option[] {
  const fr = s.countries['250'];
  const ch = fr.chambers[0];
  return fr.parties
    .map((pid) => s.parties[pid])
    .filter((p) => p && p.members > 50)
    .map((p) => {
      const members = Object.values(s.pols).filter((q) => q.partyId === p.id && q.alive);
      const candMember = members.find((q) => candidacyOf(s, q.id));
      const leader = candMember ?? (p.leaderId ? s.pols[p.leaderId] : undefined) ?? members.sort((a, b) => b.notoriete - a.notoriete)[0];
      const curSeats = ch.groups.filter((g) => g.partyIds.includes(p.id)).reduce((a, g) => a + g.seats, 0);
      const head = fr.leaderId ? s.pols[fr.leaderId] : undefined;
      const base = Math.log((curSeats + 6) / 577) * 0.9 + Math.log(p.elus / 2000 + 0.3) * 0.25 + Math.log(p.members / 50000 + 0.2) * 0.2;
      return { id: p.id, ideo: p.ideo, bias: base + (head?.partyId === p.id ? 0.4 : 0) + (s.fr.legBonus?.[p.id] ?? 0), pol: leader };
    });
}

/** Simule les 577 circonscriptions. Remplace la chambre basse et retourne un résumé. */
export function legislatives577(s: GameState): { summary: string; seats: Record<string, number>; map: Record<string, string>; circos: CircoResult[] } {
  const fr = s.countries['250'];
  const opts = partyOptions(s);
  const { shares, turnout } = computeShares(s, opts, 0.06);
  const tour = clamp(turnout / 100, 0.45, 0.85);
  const ideoOf: Record<string, Ideo> = Object.fromEntries(opts.map((o) => [o.id, o.ideo]));
  const famOf: Record<string, Family> = Object.fromEntries(opts.map((o) => [o.id, familyOfParty(o.id, o.ideo)]));
  const prev = (s as any).circos as Record<string, string> | undefined;
  // stratégies des partis de joueurs (E-05, K-32)
  const strat: Record<string, { mult: number; dissent: number; ally?: string }> = {};
  for (const pl of s.players) {
    if (!pl.partyId) continue;
    const inv = pl.flags.investiture ?? 0;
    strat[pl.partyId] = { mult: inv === 2 ? 1.08 : inv === 3 ? 0.93 : 1, dissent: inv === 1 ? 0.02 : inv === 2 ? 0.05 : inv === 3 ? 0.08 : 0.04, ally: pl.ally };
  }
  const seats: Record<string, number> = {};
  const circos: CircoResult[] = [];
  const front = s.front ?? 0.5;
  const units: { code: string; name: string; circos: number; lean: Record<Family, number> }[] = [...DEPTS, ...EXTRA_CIRCOS.map((e) => ({ code: e.name, name: e.name, circos: e.circos, lean: e.lean }))];
  for (const u of units) {
    for (let n = 1; n <= u.circos; n++) {
      const key = `${u.code}-${n}`;
      const inc = prev?.[key];
      const local: Record<string, number> = {};
      for (const [pid, v] of Object.entries(shares)) {
        if (v < 0.8) continue;
        const st = strat[pid];
        let x = v * u.lean[famOf[pid]] * Math.exp(R.normal(0, 0.2)) * (inc === pid ? 1.18 : 1) * (st?.mult ?? 1);
        if (st && R.chance(st.dissent)) x *= 0.7; // un dissident divise le camp
        local[pid] = x;
      }
      // accords de désistement au 1er tour : le plus faible des deux alliés se retire
      for (const pid of Object.keys(strat)) {
        const ally = strat[pid].ally;
        if (ally && local[pid] && local[ally]) {
          const [weak, strong] = local[pid] < local[ally] ? [pid, ally] : [ally, pid];
          local[strong] += local[weak] * 0.75;
          delete local[weak];
        }
      }
      const tot = Object.values(local).reduce((a, b) => a + b, 0);
      for (const k in local) local[k] = (local[k] / tot) * 100;
      const sorted = Object.entries(local).sort((a, b) => b[1] - a[1]);
      let winner = '';
      let tri = false;
      if (sorted[0][1] > 50 && sorted[0][1] * tour >= 25) winner = sorted[0][0];
      else {
        let qual = sorted.filter(([, v]) => v * tour >= 12.5).map(([k]) => k);
        if (qual.length < 2) qual = sorted.slice(0, 2).map(([k]) => k);
        // désistement républicain dans les triangulaires face à l'extrême droite
        if (qual.length >= 3 && qual.some((k) => famOf[k] === 'rn')) {
          const third = qual[2];
          if (famOf[third] !== 'rn' && R.chance(0.35 + front * 0.6)) qual = qual.filter((k) => k !== third);
        }
        tri = qual.length >= 3;
        const votes: Record<string, number> = Object.fromEntries(qual.map((k) => [k, local[k]]));
        for (const [k, v] of sorted) {
          if (qual.includes(k)) continue;
          const w = qual.map((q) => Math.exp(-4.2 * dist(ideoOf[k], ideoOf[q]) - (famOf[q] === 'rn' && famOf[k] !== 'rn' ? front * 1.4 : 0)));
          const abst = 0.5;
          const sw = w.reduce((a, b) => a + b, 0) + abst;
          qual.forEach((q, i) => (votes[q] += (v * w[i]) / sw));
        }
        winner = Object.entries(votes).sort((a, b) => b[1] - a[1])[0][0];
      }
      seats[winner] = (seats[winner] ?? 0) + 1;
      circos.push({ dept: u.code, n, winner, r1: Object.fromEntries(sorted.slice(0, 4).map(([k, v]) => [k, Math.round(v * 10) / 10])), tri });
    }
  }
  (s as any).circos = Object.fromEntries(circos.map((c) => [`${c.dept}-${c.n}`, c.winner]));
  // nouvelle Assemblée
  const ch: Chamber = fr.chambers[0];
  const groups: Chamber['groups'] = Object.entries(seats)
    .map(([pid, n]) => {
      const p = s.parties[pid];
      return { id: pid, name: p.name, short: p.short, color: p.color, seats: n, ideo: { ...p.ideo }, partyIds: [pid] };
    })
    .sort((a, b) => a.ideo.eco + a.ideo.souv * 0.5 - (b.ideo.eco + b.ideo.souv * 0.5));
  ch.groups = groups;
  // carte : parti en tête en sièges dans chaque département
  const map: Record<string, string> = {};
  for (const d of DEPTS) {
    const cnt: Record<string, number> = {};
    for (const c of circos) if (c.dept === d.code) cnt[c.winner] = (cnt[c.winner] ?? 0) + 1;
    const top = Object.entries(cnt).sort((a, b) => b[1] - a[1])[0]?.[0];
    if (top) map[d.code] = s.parties[top]?.color ?? '#555';
  }
  const sortedSeats = Object.entries(seats).sort((a, b) => b[1] - a[1]);
  const maj = 289;
  const triCount = circos.filter((c) => c.tri).length;
  s.elections.push({
    day: s.day, countryId: '250', type: 'legislatives', title: 'Législatives — 577 circonscriptions',
    results: Object.entries(shares).sort((a, b) => b[1] - a[1]).map(([id, v]) => ({ id, name: s.parties[id].name, color: s.parties[id].color, pct: Math.round(v * 10) / 10, seats: seats[id] ?? 0 })),
    turnout: Math.round(tour * 100), winner: sortedSeats[0][0], map,
  } as any);
  addNews(s, '250', `Législatives : ${s.parties[sortedSeats[0][0]].short} en tête avec ${sortedSeats[0][1]} sièges${sortedSeats[0][1] >= maj ? ' (majorité absolue)' : ', pas de majorité absolue'} · ${triCount} triangulaires`, 'election');
  // la circonscription des joueurs
  for (const pl of s.players) playerCirco(s, pl, circos);
  const summary = `${sortedSeats.map(([pid, n]) => `• ${s.parties[pid].name} : ${n} sièges`).join('\n')}\n\nMajorité absolue : 289 sièges. Triangulaires : ${triCount}.`;
  return { summary, seats, map, circos };
}

function playerCirco(s: GameState, pl: Player, circos: CircoResult[]) {
  if (pl.countryId !== '250' || !pl.partyId) return;
  const me = s.pols[pl.polId];
  if (s.countries['250'].leaderId === me.id) return;
  const dept = pl.home ?? '75';
  const c = circos.find((x) => x.dept === dept) ?? circos[0];
  const myShare = (c.r1[pl.partyId] ?? 2) * (0.6 + me.notoriete / 100 + me.sympathie / 200) + (me.segImage.ouvriers ?? 0) * 0.1;
  const best = Math.max(...Object.entries(c.r1).filter(([k]) => k !== pl.partyId).map(([, v]) => v), 0);
  const won = myShare > best * (0.9 + R.next() * 0.25);
  me.mandates = me.mandates.filter((m) => m !== 'depute');
  if (won) {
    me.mandates.push('depute');
    if (me.mandates.some((m) => m.startsWith('maire:'))) {
      sendMsg(s, pl, { kind: 'event', urgent: true, from: pl.staff.conseiller, role: 'Conseiller·e', subject: 'Le cumul est interdit', body: 'Tu es élu·e député·e, mais un député ne peut pas être maire. Il faut choisir.', choices: [{ id: 'depute', label: 'Garder le siège de député·e' }, { id: 'maire', label: 'Rester maire' }], ref: { tpl: '_cumul', p: {} } });
    }
  }
  const dn = DEPTS.find((d) => d.code === dept)?.name ?? dept;
  sendMsg(s, pl, { kind: 'report', from: pl.staff.conseiller, role: 'Conseiller·e', subject: won ? `Tu es élu·e député·e (${dn})` : `Battu·e dans ta circonscription (${dn})`, body: won ? `Tu remportes la circonscription de ${dn}. Tu siégeras à l'Assemblée nationale : réseau, visibilité et un parrainage de plus.` : `Tu perds dans ta circonscription de ${dn}. Ce sera pour la prochaine fois.` });
}

/** Message d'investitures envoyé aux chefs de parti joueurs avant les législatives (E-05, K-32). */
export function investitureMessage(s: GameState, pl: Player) {
  const party = pl.partyId ? s.parties[pl.partyId] : null;
  if (!party || (party.leaderId !== pl.polId && !party.created)) return;
  const near = s.countries['250'].parties.map((p) => s.parties[p]).filter((p) => p && p.id !== party.id && p.members > 5000 && dist(p.ideo, party.ideo) < 0.25).slice(0, 2);
  sendMsg(s, pl, {
    kind: 'event', urgent: true, from: pl.staff.conseiller, role: 'Bureau politique', subject: 'Les investitures aux législatives',
    body: `Il faut choisir qui ${party.short} présente dans les 577 circonscriptions.\n\n• Des fidèles : le parti reste uni, mais ils sont moins connus localement.\n• Des stars locales : plus fortes sur le terrain, mais ça coûte (0,5 M€) et les déçus peuvent partir en dissidence.\n• Des parachutés : pas cher, mais mal implantés.${near.length ? `\n\nTu peux aussi passer un accord de désistement avec ${near.map((p) => p.short).join(' ou ')} : le moins bien placé des deux se retire dans chaque circonscription.` : ''}`,
    choices: [
      { id: 'fideles', label: 'Investir des fidèles', tag: 'Unité' },
      { id: 'stars', label: 'Miser sur des stars locales', tag: 'Terrain', money: 0.5 },
      { id: 'parachutes', label: 'Parachuter des candidats', tag: 'Économie' },
      ...near.map((p) => ({ id: 'ally_' + p.id, label: `Fidèles + accord de désistement avec ${p.short}`, tag: 'Alliance' })),
    ],
    ref: { tpl: '_investiture', p: {} },
  });
}

export { I };
