// Tests automatiques (idée X-05) : des parties accélérées pour vérifier que la simulation reste crédible.
// Lancer : npm run test:sim
import { createGame } from '../src/engine/world';
import { advanceDay, applyAction, ACTS } from '../src/engine/sim';
import { migrate, indicators } from '../src/engine/v2';
import { isHeadOfState, fmtDay } from '../src/engine/core';
import { buildInterview, buildDebate } from '../src/engine/media';
import { sendMsg } from '../src/engine/core';
import { THEMES } from '../src/data/themes';
import { LAWS } from '../src/data/laws';

import { staffMarket } from '../src/engine/v3';
import packExample from '../docs/pack-exemple.json';

// les erreurs attrapées par la boucle de jeu comptent aussi
let engineErrors = 0;
const origErr = console.error;
console.error = (...a: any[]) => {
  engineErrors++;
  if (engineErrors < 6) origErr(...a);
};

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
          const pool = ACTS.filter((a) => a.who !== 'journaliste' && (a.who === 'any' || (a.who === 'chef') === chef) && !['dissoudre', 'pleins_pouvoirs', 'referendum', 'retirer'].includes(a.id));
          const a = pick(pool);
          const target = a.target === 'pol' ? pick(Object.values(s.pols).filter((p: any) => p.countryId === pl.countryId && p.id !== pl.polId) as any[]).id : a.target === 'country' ? pick(Object.keys(s.countries)) : a.target === 'theme' || a.target === 'stance' ? pick(THEMES).id : a.target === 'city' ? 'Lyon' : a.target === 'region' ? 'Bretagne' : undefined;
          applyAction(s, pl.id, { t: 'act', act: a.id, target, extra: a.target === 'stance' ? undefined : undefined });
          if (chef && rnd() < 0.2) {
            const law = pick(LAWS);
            const deals = rnd() < 0.5 ? Object.fromEntries(s.countries[pl.countryId].chambers[0]?.groups.slice(0, 2).map((g: any) => [g.id, pick(['amendement', 'poste', 'enveloppe', 'circo'])]) ?? []) : undefined;
            applyAction(s, pl.id, { t: 'law', lawId: law.id, use493: rnd() < 0.2, param: law.param ? law.param.min + Math.round(rnd() * (law.param.max - law.param.min)) : undefined, deals });
          }
          if (chef && rnd() < 0.05) applyAction(s, pl.id, { t: 'budget', budget: { taxes: { tva: 19 + rnd() * 3, ir: 0, is: 25, csg: 9.2, fonciere: 0, succession: 10 } } });
          if (rnd() < 0.03) applyAction(s, pl.id, { t: 'strategy', strategy: { ligne: pick(['rassembler', 'cliver', 'cibler']), ton: pick(['offensif', 'apaise']), cible: pick(['ouvriers', 'retraites', 'jeunes']) } });
          if (rnd() < 0.03) {
            const m = staffMarket(s, pl);
            if (m.length) applyAction(s, pl.id, { t: 'staff', hire: pick(m).id });
          }
          if (s.players.length > 1 && rnd() < 0.02) applyAction(s, pl.id, { t: 'pacte', clauses: [pick(['noattack', 'lois', 'desist', 'finance', 'pm'])], days: 90 });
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
  if (process.env.DEBUG) for (const k of s.players[0].secrets ?? []) (globalThis as any).__kinds = { ...((globalThis as any).__kinds ?? {}), [k.kind]: (((globalThis as any).__kinds ?? {})[k.kind] ?? 0) + 1 };
  const ind = indicators(s, s.players[0]);
  check(ind.rejet >= 0 && ind.rejet <= 100 && ind.stature >= 0 && ind.stature <= 100, `partie ${i} : jauges hors limites`);
}
// Une partie à deux joueurs réels (pactes, débat entre joueurs, cohabitation possible)
const duo = migrate(createGame(777, [{ pseudo: 'A', mode: 'carriere', countryId: '250', realPolId: 'lepen' }, { pseudo: 'B', mode: 'carriere', countryId: '250', realPolId: 'melenchon' }] as any));
applyAction(duo, duo.players[0].id, { t: 'pack', pack: packExample });
const stD = { errors: 0 };
play(duo, 420, stD);
errorsTot += stD.errors;
const pvpDone = Object.values(duo.pvp ?? {}).filter((x: any) => x.results).length;
const duoR = duo.elections.filter((e: any) => e.type === 'presidentielle').map((e: any) => `T${e.round} ` + e.results.slice(0, 3).map((r: any) => `${r.name.split(' ').pop()} ${r.pct.toFixed(1)}`).join(' / '));
console.log('Partie à deux, présidentielle :', duoR.join(' · '));
if (process.env.DEBUG) {
  console.log(duo.fr.pres.candidates.map((c: any) => `${duo.pols[c.polId].name}:${c.status}:${(c.momentum ?? 0).toFixed(2)}:${Math.round(c.enthusiasm ?? 0)}`).join(' | '));
  for (const pl of duo.players) console.log(pl.pseudo, duo.pols[pl.polId].name, 'noto', Math.round(duo.pols[pl.polId].notoriete), 'symp', Math.round(duo.pols[pl.polId].sympathie), 'cred', Math.round(duo.pols[pl.polId].credibilite), pl.gameOver ?? '', JSON.stringify(pl.flags).slice(0, 300));
}
void pvpDone;
console.log(`Partie à deux : ${duo.pacts?.length ?? 0} pacte(s) proposés (${(duo.pacts ?? []).filter((p: any) => p.status === 'trahi').length} trahis), packs : ${(duo.packs ?? []).join(', ')}`);

// Face-à-face entre les deux joueurs (S-02) : le premier attend, le second déclenche le résultat pour les deux
{
  const g = migrate(createGame(99, [{ pseudo: 'A', mode: 'carriere', countryId: '250', realPolId: 'lepen' }, { pseudo: 'B', mode: 'carriere', countryId: '250', realPolId: 'melenchon' }] as any));
  const [A, B] = g.players;
  for (const [me, other] of [[A, B], [B, A]]) sendMsg(g, me, { kind: 'debate', urgent: true, subject: 'Duel', body: 'x', ref: { tpl: '_debate', p: { rivals: [other.polId], big: true, final: true } } });
  const plan = buildDebate(g, A, [B.polId], true);
  const picks = plan.themes.map((t) => ({ stance: THEMES.find((x) => x.id === t)!.stances[0].id, tactic: pick(['attaque', 'chiffres', 'emotion', 'projet']) }));
  const r1 = applyAction(g, A.id, { t: 'debate', rivalId: B.polId, picks, themes: plan.themes, opening: 'vision', closing: 'espoir' });
  check(!!r1.data?.pending, 'débat entre joueurs : le premier joueur devrait attendre');
  check(buildDebate(g, B, [A.polId], true).themes.join() === plan.themes.join(), 'débat entre joueurs : thèmes différents chez les deux joueurs');
  const r2 = applyAction(g, B.id, { t: 'debate', rivalId: A.polId, picks, themes: plan.themes, opening: 'attaque', closing: 'peur' });
  const slot: any = Object.values(g.pvp ?? {})[0];
  check(!!slot?.results?.[A.id] && !!slot?.results?.[B.id] && plan.themes.length === 5, 'débat entre joueurs : résultat manquant ou pas 5 thèmes');
  check(slot?.results?.[A.id].rounds[0].win === (slot?.results?.[B.id].rounds[0].win === null ? null : !slot?.results?.[B.id].rounds[0].win), 'débat entre joueurs : résultats incohérents');
  console.log('Duel entre joueurs :', r2.text);
}

// Une partie longue : le cycle infini doit relancer une présidentielle en 2032
const long = migrate(createGame(4242, [{ pseudo: 'B', mode: 'nation', countryId: '276', realLeader: true }]));
const stL = { errors: 0 };
play(long, 365 * 6, stL);
errorsTot += stL.errors;
const pres = long.elections.filter((e: any) => e.type === 'presidentielle' && e.round === 1).map((e: any) => fmtDay(long, e.day));
check(pres.length >= 2, `cycle infini : seulement ${pres.length} présidentielle(s) en 6 ans (${pres.join(', ')})`);
check(errorsTot === 0, `${errorsTot} erreurs pendant les simulations`);
check(engineErrors === 0, `${engineErrors} erreurs attrapées par la boucle de jeu`);

const avg = r1max.reduce((a, b) => a + b, 0) / Math.max(1, r1max.length);
console.log(`\n${N} parties + 1 partie de 6 ans en ${((Date.now() - t0) / 1000).toFixed(1)} s`);
console.log('Vainqueurs de la présidentielle 2027 :', Object.entries(winners).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(', '));
console.log('Seconds tours :', duels.join(' · '));
console.log(`Score moyen du 1er au 1er tour : ${avg.toFixed(1)} % (min ${Math.min(...r1max).toFixed(1)}, max ${Math.max(...r1max).toFixed(1)})`);
if (process.env.DEBUG) console.log((globalThis as any).__kinds);
console.log(`Secrets accumulés par le joueur test : ${(secrets / N).toFixed(1)} par partie`);
console.log(`Présidentielles dans la partie longue : ${pres.join(', ')}`);
if (fails.length) {
  console.log(`\n❌ ${fails.length} problème(s) :\n- ` + fails.slice(0, 15).join('\n- '));
  process.exit(1);
}
console.log('\n✅ Tous les tests passent.');
