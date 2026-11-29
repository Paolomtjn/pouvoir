// Tests automatiques (idée X-05) : des parties accélérées pour vérifier que la simulation reste crédible.
// Lancer : npm run test:sim
import { createGame } from '../src/engine/world';
import { advanceDay, applyAction, ACTS } from '../src/engine/sim';
import { migrate, indicators } from '../src/engine/v2';
import { isHeadOfState, fmtDay } from '../src/engine/core';
import { buildInterview } from '../src/engine/media';
import { THEMES } from '../src/data/themes';
import { LAWS } from '../src/data/laws';

let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const pick = <T,>(a: T[]) => a[Math.floor(rnd() * a.length)];
const fails: string[] = [];
const check = (ok: boolean, msg: string) => {
  if (!ok) fails.push(msg);
};

function play(s: any, days: number, stats: { errors: number }) {
  for (let d = 0; d < days; d++) {
    for (const pl of s.players) {
      try {
        for (const m of pl.inbox) {
          if (!m.resolved && m.choices) applyAction(s, pl.id, { t: 'choose', msgId: m.id, choice: pick(m.choices as any[]).id });
          if (!m.read) applyAction(s, pl.id, { t: 'read', msgId: m.id });
          if (m.kind === 'debate' && !m.resolved) applyAction(s, pl.id, { t: 'debate', rivalId: m.ref.p.rivals.join(','), picks: [0, 1, 2].map(() => ({ stance: pick(THEMES).stances[0].id, tactic: pick(['attaque', 'chiffres', 'emotion', 'projet']) })), themes: [] });
        }
        if (rnd() < 0.5) {
          const chef = isHeadOfState(s, pl);
          const pool = ACTS.filter((a) => (a.who === 'any' || (a.who === 'chef') === chef) && !['dissoudre', 'pleins_pouvoirs', 'referendum'].includes(a.id));
          const a = pick(pool);
          const target = a.target === 'pol' ? pick(Object.values(s.pols).filter((p: any) => p.countryId === pl.countryId && p.id !== pl.polId) as any[]).id : a.target === 'country' ? pick(Object.keys(s.countries)) : a.target === 'theme' || a.target === 'stance' ? pick(THEMES).id : a.target === 'city' ? 'Lyon' : a.target === 'region' ? 'Bretagne' : undefined;
          applyAction(s, pl.id, { t: 'act', act: a.id, target, extra: a.target === 'stance' ? undefined : undefined });
          if (chef && rnd() < 0.2) applyAction(s, pl.id, { t: 'law', lawId: pick(LAWS).id, use493: rnd() < 0.2 });
          if (!chef && rnd() < 0.3) {
            const mid = pick(s.countries[pl.countryId].medias as string[]);
            const iv = buildInterview(s, pl, mid);
            applyAction(s, pl.id, { t: 'interview', mediaId: mid, answers: iv.questions.map((q) => pick(q.answers).id), qids: [] });
          }
          if (rnd() < 0.3) applyAction(s, pl.id, { t: 'social', platform: pick(['x', 'tiktok', 'instagram']), theme: pick(THEMES).id, stance: 'x', tone: pick(['clash', 'humour', 'pedago', 'emotion']) });
        }
      } catch (e) {
        stats.errors++;
        if (stats.errors < 4) console.error('ERREUR action', (e as Error).stack?.split('\n').slice(0, 3).join(' | '));
      }
    }
    try {
      advanceDay(s);
    } catch (e) {
      stats.errors++;
      if (stats.errors < 6) console.error('ERREUR jour', s.day, (e as Error).stack?.split('\n').slice(0, 4).join(' | '));
    }
  }
}

const N = Number(process.env.N ?? 40);
const winners: Record<string, number> = {};
const duels: string[] = [];
const r1max: number[] = [];
let secrets = 0;
let errorsTot = 0;
const t0 = Date.now();
for (let i = 0; i < N; i++) {
  const s = migrate(createGame(1000 + i, [{ pseudo: 'A', mode: 'carriere', countryId: '250', custom: { name: 'Léa Test', gender: 'F', age: 35, background: pick(['influenceur', 'avocat', 'ouvrier', 'sportif', 'enarque']), traits: ['tribun'], ideo: { eco: -20, auth: 10, souv: 30, soc: -10, env: 40 }, avatar: { skin: 1, hair: 4, hairColor: 1, face: 0, glasses: false, beard: false, suit: 1, outfit: pick(['costume', 'streetwear', 'terrain']) } }, newParty: { name: 'Demain', short: 'DMN', color: '#14b8a6', slogan: 'x' } }]));
  const st = { errors: 0 };
  play(s, 170, st);
  errorsTot += st.errors;
  const e1 = s.elections.find((e: any) => e.type === 'presidentielle' && e.round === 1);
  const e2 = s.elections.find((e: any) => e.type === 'presidentielle' && e.round === 2);
  check(!!e1, `partie ${i} : pas de premier tour`);
  if (e1) {
    r1max.push(e1.results[0].pct);
    check(e1.results[0].pct < 55, `partie ${i} : ${e1.results[0].name} fait ${e1.results[0].pct} % au 1er tour (trop)`);
    check(e1.results[1].pct > 8, `partie ${i} : le 2e du 1er tour ne fait que ${e1.results[1].pct} %`);
  }
  if (e2) {
    winners[e2.results[0].name] = (winners[e2.results[0].name] ?? 0) + 1;
    duels.push(`${e2.results[0].name.split(' ').pop()} ${Math.round(e2.results[0].pct)}-${Math.round(e2.results[1].pct)} ${e2.results[1].name.split(' ').pop()}`);
    check(e2.results[0].pct < 88, `partie ${i} : 2nd tour ${e2.results[0].name} ${e2.results[0].pct} % contre ${e2.results[1].name}`);
  }
  secrets += s.players[0].secrets?.length ?? 0;
  const ind = indicators(s, s.players[0]);
  check(ind.rejet >= 0 && ind.rejet <= 100 && ind.stature >= 0 && ind.stature <= 100, `partie ${i} : jauges hors limites`);
}
// Une partie longue : le cycle infini doit relancer une présidentielle en 2032
const long = migrate(createGame(4242, [{ pseudo: 'B', mode: 'nation', countryId: '276', realLeader: true }]));
const stL = { errors: 0 };
play(long, 365 * 6, stL);
errorsTot += stL.errors;
const pres = long.elections.filter((e: any) => e.type === 'presidentielle' && e.round === 1).map((e: any) => fmtDay(long, e.day));
check(pres.length >= 2, `cycle infini : seulement ${pres.length} présidentielle(s) en 6 ans (${pres.join(', ')})`);
check(errorsTot === 0, `${errorsTot} erreurs pendant les simulations`);

const avg = r1max.reduce((a, b) => a + b, 0) / Math.max(1, r1max.length);
console.log(`\n${N} parties + 1 partie de 6 ans en ${((Date.now() - t0) / 1000).toFixed(1)} s`);
console.log('Vainqueurs de la présidentielle 2027 :', Object.entries(winners).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(', '));
console.log('Seconds tours :', duels.join(' · '));
console.log(`Score moyen du 1er au 1er tour : ${avg.toFixed(1)} % (min ${Math.min(...r1max).toFixed(1)}, max ${Math.max(...r1max).toFixed(1)})`);
console.log(`Secrets accumulés par le joueur test : ${(secrets / N).toFixed(1)} par partie`);
console.log(`Présidentielles dans la partie longue : ${pres.join(', ')}`);
if (fails.length) {
  console.log(`\n❌ ${fails.length} problème(s) :\n- ` + fails.slice(0, 15).join('\n- '));
  process.exit(1);
}
console.log('\n✅ Tous les tests passent.');
