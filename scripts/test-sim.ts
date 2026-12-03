import { resolveInterview } from '../src/engine/media';
import { THEME_BY_ID } from '../src/data/themes';
import { interContacts } from '../src/engine/international';
import { primaireOf } from '../src/engine/primaire';
import { buildPresInterview } from '../src/engine/entretien';
import { combatSetup, newCombat, exchange, applyExchange, applyCut, interruptResult, runCombat } from '../src/engine/debatCombat';
// Tests automatiques (idée X-05) : des parties accélérées pour vérifier que la simulation reste crédible.
// Lancer : npm run test:sim
import { createGame } from '../src/engine/world';
import { advanceDay, applyAction, ACTS, blockers } from '../src/engine/sim';
import { migrate, indicators } from '../src/engine/v2';
import { isHeadOfState, fmtDay } from '../src/engine/core';
import { buildInterview, buildDebate } from '../src/engine/media';
import { sendMsg } from '../src/engine/core';
import { THEMES } from '../src/data/themes';
import { LAWS } from '../src/data/laws';

import { staffMarket } from '../src/engine/v3';
import { DELIVER_HOOKS, TPL_BY_ID } from '../src/engine/events';
import { ROLES, ROLE_BY_ID } from '../src/engine/roles2';
import { applySetupOptions } from '../src/engine/v4';
import { compactState } from '../src/engine/compact';
import { diffState, snapOf, applyDelta } from '../src/saveCodec';
import { prologueScenes } from '../src/engine/prologue';
const roleActs: Record<string, Set<string>> = {};

// 2R-02 : on compte les événements envoyés pour le rapport d'équilibrage
const evCount: Record<string, number> = {};
DELIVER_HOOKS.push((_s, _pl, id) => { evCount[id] = (evCount[id] ?? 0) + 1; });
const r1All: Record<string, number[]> = {};
let pmChanges = 0;
import packExample from '../docs/pack-exemple.json';
import saveV1 from '../tests/fixtures/save-v1.json';
import saveV2 from '../tests/fixtures/save-v2.json';
import saveV3 from '../tests/fixtures/save-v3.json';
import { ensureElysee, isPresidentElu, elyseeOn, pmProfiles, morningNote, prioProgress, CREN_ELYSEE } from '../src/engine/elysee';
import { REF_BY_ID, reformRole } from '../src/engine/reformes';
import { startCrise } from '../src/engine/crises';
import { pmChoixCards } from '../src/engine/cohabitation';
import { cohabPM } from '../src/engine/core';
import { motion, remaniementLarge, groupesMaj } from '../src/engine/majorite';
import { demandeOpex, nouvelleAffaire } from '../src/engine/pouvoir';
import { placeHistoire, demission } from '../src/engine/histoire';
import { sendPmChoix } from '../src/engine/cohabitation';
import { sommetDeuxPresidents } from '../src/engine/duo';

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
        // 2B : un métier joue ses propres actions
        if (pl.roleState && pl.role !== 'politique' && pl.role !== 'journaliste') {
          for (const m of pl.inbox) if (m.kind === 'nego' && !m.resolved) applyAction(s, pl.id, { t: 'nego', msgId: m.id, offer: Math.round(30 + rnd() * 60), tactic: pick(['compromis', 'ecoute', 'menace', 'bluff']) });
          const rd = ROLE_BY_ID[pl.role];
          for (let k = 0; k < 2 && rd; k++) {
            const a = pick(rd.acts);
            const cands = s.fr.pres.candidates.filter((c: any) => c.status !== 'retire').map((c: any) => c.polId);
            const target = a.target === 'pol' ? (pl.roleState.clients?.length && rnd() < 0.6 ? pick(pl.roleState.clients) : Object.keys(pl.roleState.cases ?? {}).length && rnd() < 0.6 ? pick(Object.keys(pl.roleState.cases)) : pick(cands)) : a.target === 'theme' ? pick(THEMES).id : a.target === 'law' ? pick(LAWS).id : undefined;
            const r = applyAction(s, pl.id, { t: 'role', act: a.id, target });
            if (r.ok) (roleActs[pl.role] ??= new Set()).add(a.id);
          }
          continue;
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
  if (e1) for (const r of e1.results) (r1All[r.name] ??= []).push(r.pct);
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

// 2B-03 à 2B-14 : chaque nouveau métier joue 300 jours sans erreur, avec des jauges dans les limites
{
  const out: string[] = [];
  for (const r of ROLES) {
    const setups: any[] = [{ pseudo: 'R', mode: 'carriere', countryId: '250', custom: { name: 'Camille Essai', gender: 'F', age: 41, background: 'avocat', traits: ['tribun'], ideo: { eco: 0, auth: 0, souv: 0, soc: 0, env: 20 }, avatar: { skin: 1, hair: 2, hairColor: 1, face: 0, glasses: false, beard: false, suit: 1 } }, role: r.id, roleTarget: r.id === 'elu_local' ? 'ville:Nantes' : r.id === 'prefet' ? '33' : undefined }];
    const g = migrate(createGame(5000 + out.length, setups));
    applySetupOptions(g, setups);
    const pl = g.players[0];
    check(pl.role === r.id && !!pl.roleState, `métier ${r.id} : pas initialisé`);
    const st = { errors: 0 };
    const before = engineErrors;
    play(g, 300, st);
    errorsTot += st.errors;
    check(st.errors === 0 && engineErrors === before, `métier ${r.id} : ${st.errors + engineErrors - before} erreur(s)`);
    const k = g.players[0].roleState?.k ?? {};
    for (const [kk, v] of Object.entries(k)) check(typeof v === 'number' && Number.isFinite(v) && v >= 0, `métier ${r.id} : jauge ${kk} invalide (${v})`);
    const played = roleActs[r.id]?.size ?? 0;
    out.push(`${r.emoji} ${r.id} → ${g.players[0].role} · score ${g.players[0].score} · ${played}/${r.acts.length} actions jouées · ${Object.entries(k).map(([a, b]) => `${a} ${Math.round(b as number)}`).join(', ')}`);
  }
  console.log('Les nouveaux métiers (300 jours chacun) :\n  ' + out.join('\n  '));
}

// 2B-16 : le prologue se joue jusqu'au bout et modifie le personnage
{
  const setups: any[] = [{ pseudo: 'P', mode: 'carriere', countryId: '250', custom: { name: 'Sacha Prologue', gender: 'H', age: 33, background: 'agriculteur', traits: ['integre'], ideo: { eco: 0, auth: 0, souv: 0, soc: 0, env: 0 }, avatar: { skin: 1, hair: 2, hairColor: 1, face: 0, glasses: false, beard: false, suit: 1 } }, newParty: { name: 'Terre', short: 'TER', color: '#16a34a', slogan: 'x' }, prologue: true }];
  const g = migrate(createGame(6100, setups));
  applySetupOptions(g, setups);
  const pl = g.players[0];
  const before = JSON.stringify(g.pols[pl.polId].stats) + g.pols[pl.polId].notoriete;
  const n = prologueScenes(g, pl).length;
  for (let i = 0; i < n; i++) applyAction(g, pl.id, { t: 'prologue', choice: prologueScenes(g, pl)[pl.prologue!.step].choices[i % 2].id });
  check(!!pl.prologue?.done && pl.prologue.log.length === n, 'prologue : pas terminé');
  check(JSON.stringify(g.pols[pl.polId].stats) + g.pols[pl.polId].notoriete !== before, 'prologue : aucun effet sur le personnage');
  check(g.day === 0, 'prologue : le temps ne doit pas avancer');
  console.log(`Prologue : ${n} scènes jouées (${pl.prologue!.log[0]}…).`);
}

// 2R-09 : envois partiels en multijoueur et compactage des sauvegardes
{
  const host = migrate(createGame(6200, [{ pseudo: 'A', mode: 'carriere', countryId: '250', realPolId: 'bardella' }, { pseudo: 'B', mode: 'carriere', countryId: '250', realPolId: 'attal' }] as any));
  let client = JSON.parse(JSON.stringify(host));
  const snap = snapOf(host);
  let fullBytes = 0;
  let deltaBytes = 0;
  const stC = { errors: 0 };
  for (let k = 0; k < 30; k++) {
    play(host, 3, stC);
    const d = diffState(host, snap);
    deltaBytes += JSON.stringify(d).length;
    fullBytes += JSON.stringify(host).length;
    client = applyDelta(client, JSON.parse(JSON.stringify(d)));
  }
  check(JSON.stringify(client) === JSON.stringify(host), 'multijoueur : l\'état reconstruit par les envois partiels diffère de celui de l\'hôte');
  play(host, 400, stC);
  const sizeBefore = JSON.stringify(host).length;
  compactState(host);
  const sizeAfter = JSON.stringify(host).length;
  const stK = { errors: 0 };
  play(host, 60, stK);
  errorsTot += stC.errors + stK.errors;
  check(stK.errors === 0, 'compactage : erreurs après compactage');
  console.log(`Envois partiels : ${Math.round((1 - deltaBytes / fullBytes) * 100)} % de données en moins qu'un état complet à chaque fois. Compactage après 490 jours : ${Math.round(sizeBefore / 1024)} Ko → ${Math.round(sizeAfter / 1024)} Ko.`);
}

// 2R-03 : les sauvegardes des anciennes versions (V1, V2, V3) se chargent et continuent sans erreur
for (const [name, raw] of [['V1', saveV1], ['V2', saveV2], ['V3', saveV3]] as const) {
  const old = migrate(JSON.parse(JSON.stringify(raw)) as any);
  const st = { errors: 0 };
  const before = engineErrors;
  play(old, 90, st);
  errorsTot += st.errors;
  check(st.errors === 0 && engineErrors === before, `sauvegarde ${name} : ${st.errors + engineErrors - before} erreur(s) après chargement`);
  check(!!old.fr.topics && !!old.players[0].staffV3 && old.players[0].role === 'politique', `sauvegarde ${name} : migration incomplète`);
}
console.log('Anciennes sauvegardes V1, V2, V3 : chargées et jouées 90 jours.');

// Une partie longue : le cycle infini doit relancer une présidentielle en 2032
const long = migrate(createGame(4242, [{ pseudo: 'B', mode: 'nation', countryId: '276', realLeader: true }]));
const stL = { errors: 0 };
for (let y = 0; y < 12; y++) {
  play(long, 365 / 2, stL);
  compactState(long); // comme à chaque sauvegarde (2R-09)
}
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
// le rapport lisible (docs/rapport-equilibrage.md)
{
  const avg = (a: number[]) => a.reduce((x, y) => x + y, 0) / Math.max(1, a.length);
  const top = Object.entries(r1All).filter(([, v]) => v.length >= Math.max(2, N / 4)).map(([k, v]) => [k, avg(v)] as const).sort((a, b) => b[1] - a[1]).slice(0, 12);
  const ev = Object.entries(evCount).sort((a, b) => b[1] - a[1]);
  const never = Object.values(TPL_BY_ID).filter((t) => t.w > 0 && !t.followup && !evCount[t.id]).map((t) => t.id);
  const g = long.govs[long.countries['276'] ? '276' : '250'];
  const lines = [
    '# Rapport d\'équilibrage automatique',
    '',
    `Généré par \`npm run test:sim\` sur ${N} parties de 170 jours, une partie à deux et une partie de 6 ans.`,
    '',
    '## Score moyen au 1er tour de la présidentielle 2027',
    '',
    ...top.map(([k, v]) => `- ${k} : ${v.toFixed(1)} %`),
    '',
    '## Vainqueurs',
    '',
    ...Object.entries(winners).sort((a, b) => b[1] - a[1]).map(([k, v]) => `- ${k} : ${v} victoire(s) sur ${N}`),
    '',
    '## Les événements les plus fréquents',
    '',
    ...ev.slice(0, 15).map(([k, v]) => `- ${k} : ${v} fois`),
    '',
    `## Événements jamais vus pendant ces simulations (${never.length})`,
    '',
    never.slice(0, 60).join(', ') || 'Aucun.',
    '',
    `## Partie longue : ${g?.laws.filter((l: any) => l.status === 'adoptee').length ?? 0} lois adoptées, ${pres.length} présidentielles.`,
  ];
  const fs = (process as any).getBuiltinModule?.('node:fs');
  if (fs) fs.writeFileSync('docs/rapport-equilibrage.md', lines.join('\n') + '\n');
  console.log(`Rapport d'équilibrage écrit dans docs/rapport-equilibrage.md (${ev.length} événements différents vus, ${never.length} jamais vus).`);
  void pmChanges;
}
// La primaire de la droite et du centre : lancement, négociations (pas de oui automatique), vote, vainqueur
{
  const g = migrate(createGame(4242, [{ pseudo: 'P', mode: 'carriere', countryId: '250', realPolId: 'retailleau' } as any]));
  const P1 = g.players[0];
  for (const m of P1.inbox) m.resolved = 'auto';
  const r0 = applyAction(g, P1.id, { t: 'primaire', op: 'lancer', format: 'ouverte' } as any);
  check(r0.ok, 'primaire : lancement refusé (' + r0.text + ')');
  const pr = primaireOf(g)!;
  check(!!pr && Object.keys(pr.people).length >= 5, 'primaire : trop peu de personnalités invitables');
  check(Object.values(pr.people).every((p) => p.interest < 72), 'primaire : quelqu\'un dit oui sans négocier');
  const args = ['rassemblement', 'regles', 'projet', 'ministere', 'mesure', 'amitie'];
  for (let d = 0; d < 80 && !['finie', 'annulee'].includes(pr.status); d++) {
    if (pr.status === 'invitations') for (const [id, pe] of Object.entries(pr.people)) {
      if (pe.st === 'condition') applyAction(g, P1.id, { t: 'primaire', op: 'condition', polId: id, accept: true } as any);
      else if (!['oui', 'non', 'soutien'].includes(pe.st)) applyAction(g, P1.id, { t: 'primaire', op: 'parler', polId: id, arg: args[(pe.talks + d) % args.length] } as any);
    }
    for (const m of P1.inbox) m.resolved = 'auto';
    advanceDay(g);
  }
  const vals = Object.values(pr.people).map((p) => p.st);
  check(vals.includes('non'), 'primaire : personne ne refuse, c\'est trop facile');
  check(pr.status === 'annulee' || (!!pr.winner && !!pr.r1), 'primaire : pas de résultat (' + pr.status + ')');
}

// Les alliés à l'étranger : un vrai dirigeant refuse de financer (c'est illégal), les offres laissent des secrets
{
  const g = migrate(createGame(4243, [{ pseudo: 'I', mode: 'carriere', countryId: '250', realPolId: 'retailleau' } as any]));
  const P1 = g.players[0];
  const cs = interContacts(g);
  check(cs.length >= 10, 'international : trop peu de personnalités étrangères (' + cs.length + ')');
  const t0 = g.parties[g.pols[P1.polId].partyId!].treasury;
  const ra = applyAction(g, P1.id, { t: 'inter', op: 'argent', polId: cs[0].id } as any);
  check(ra.ok && /interdit/.test(ra.text), 'international : un dirigeant étranger devrait refuser de financer');
  check(g.parties[g.pols[P1.polId].partyId!].treasury === t0, 'international : de l\'argent étranger est arrivé sans offre');
  const ro = applyAction(g, P1.id, { t: 'inter', op: 'offre', id: 'pretenoms' } as any);
  check(ro.ok && (P1.secrets ?? []).some((x) => x.kind === 'inter_pretenoms'), 'international : l\'offre illégale ne laisse pas de secret');
}

// Les journalistes se servent de ce que tu as fait : anciennes déclarations, coût du programme, ton parti
{
  const g = migrate(createGame(5151, [{ pseudo: 'Q', mode: 'carriere', countryId: '250', realPolId: 'retailleau' } as any]));
  const P1 = g.players[0];
  const me = g.pols[P1.polId];
  g.parties[me.partyId!].program = ['baisse_impots', 'police', 'fonctionnaires'];
  for (let d = 0; d < 10; d++) advanceDay(g);
  P1.positions = { securite: { stance: THEME_BY_ID['securite'].stances[1].id, day: 1 } };
  const kinds = new Set<string>();
  const medias = Object.keys(g.medias).filter((m) => g.countries['250'].medias.includes(m));
  for (let i = 0; i < 25; i++) {
    P1.flags.interviews = i;
    // une déclaration passée, d'il y a plus de cinq jours
    P1.positions = { securite: { stance: THEME_BY_ID['securite'].stances[1].id, day: 1 } };
    P1.askedQ = [];
    const iv = buildInterview(g, P1, medias[i % medias.length], true);
    for (const q of iv.questions) kinds.add(q.key?.startsWith('rappel') ? 'rappel' : q.kind);
    resolveInterview(g, P1, iv.mediaId, iv.questions.map((q) => q.answers[0].id), true, iv.questions.map(() => 0.6));
  }
  for (const k of ['rappel', 'financement', 'parti']) check(kinds.has(k), `interviews : jamais de question « ${k} »`);
}

// partie à deux : on voit où est l'autre joueur et sa dernière activité
{
  const g = migrate(createGame(4242, [{ pseudo: 'A', mode: 'carriere', countryId: '250', realPolId: 'lepen' }, { pseudo: 'B', mode: 'carriere', countryId: '250', realPolId: 'melenchon' }] as any));
  const [a, b] = g.players;
  applyAction(g, b.id, { t: 'where', label: 'Agenda et actions' });
  check(b.where?.label === 'Agenda et actions', 'partie à deux : l\'écran de l\'autre joueur n\'est pas enregistré');
  const r = applyAction(g, a.id, { t: 'act', act: 'meeting' } as any);
  check(!r.ok || a.lastAct?.id === 'meeting', 'partie à deux : la dernière activité n\'est pas enregistrée');
  applyAction(g, a.id, { t: 'chat', text: '[ping] 👋' });
  check(g.chat.some((m) => m.text === '[ping] 👋'), 'partie à deux : le petit signe n\'est pas passé');
}

// plus de débats : le calendrier, un défi, et le grand entretien présidentiel
{
  const g = migrate(createGame(5150, [{ pseudo: 'A', mode: 'carriere', countryId: '250', realLeader: true }] as any));
  const P1 = g.players[0];
  check((g.fr.pres.debatsPlus ?? []).length >= 5, 'débats : le calendrier des débats en plus est vide');
  for (let d = 0; d < 90; d++) advanceDay(g);
  const iv = buildPresInterview(g, P1);
  check(iv.questions.length >= 10 && iv.questions.length <= 15, `entretien présidentiel : ${iv.questions.length} questions (il en faut 10 à 15)`);
  check(iv.questions.every((q) => q.answers.length >= 2 && q.text.length > 10), 'entretien présidentiel : une question sans réponses');
  P1.creneaux = 5;
  const before = g.countries['250'].approval;
  const r = applyAction(g, P1.id, { t: 'act', act: 'entretien_pres', extra: { items: iv.questions.map((q) => ({ kind: q.kind, ans: q.answers[0].id, ctx: q.ctx, ref: q.ref })), perf: iv.questions.map(() => 0.9) } } as any);
  check(r.ok && g.countries['250'].approval !== before, 'entretien présidentiel : sans effet');
  const again = applyAction(g, P1.id, { t: 'act', act: 'entretien_pres', extra: { items: [], perf: [] } } as any);
  check(!again.ok, 'entretien présidentiel : on peut le refaire le jour même');
}
{
  const g = migrate(createGame(5151, [{ pseudo: 'A', mode: 'carriere', countryId: '250', realPolId: 'lepen' }] as any));
  const P1 = g.players[0];
  const c = g.fr.pres.candidates.find((x) => x.polId === P1.polId);
  if (c) c.status = 'declare';
  const rival = g.fr.pres.candidates.find((x) => x.polId !== P1.polId && x.status !== 'retire');
  if (rival) {
    const r = applyAction(g, P1.id, { t: 'act', act: 'defier_cand', target: rival.polId } as any);
    check(r.ok, 'défi en débat : refusé à tort (' + r.text + ')');
    const twice = applyAction(g, P1.id, { t: 'act', act: 'defier_cand', target: rival.polId } as any);
    check(!twice.ok, 'défi en débat : on peut défier deux fois de suite le même candidat');
  }
}

// ouvrir le message d'un débat ne doit pas l'annuler
{
  const g = migrate(createGame(5152, [{ pseudo: 'A', mode: 'carriere', countryId: '250', realPolId: 'lepen' }] as any));
  const P1 = g.players[0];
  sendMsg(g, P1, { kind: 'debate', urgent: true, from: 'x', role: 'x', subject: 'Débat test', body: '', ref: { tpl: '_debate', p: { rivals: ['melenchon'], big: true } } });
  const dm = P1.inbox.find((m) => m.kind === 'debate')!;
  applyAction(g, P1.id, { t: 'read', msgId: dm.id });
  check(!dm.resolved, 'débat : ouvrir le message annule le débat');
  check(blockers(g, P1).some((m) => m.id === dm.id), 'débat : un débat pas encore joué ne bloque pas la journée');
  applyAction(g, P1.id, { t: 'debate_skip' } as any);
  check(dm.resolved === 'absent', 'débat : « ne pas y aller » ne marche pas');
}

// le débat-combat : l'écran (manche par manche) et le moteur calculent le même combat
{
  const g = migrate(createGame(5153, [{ pseudo: 'A', mode: 'carriere', countryId: '250', realPolId: 'bardella' }] as any));
  const P1 = g.players[0];
  const setup = combatSetup(g, P1, ['melenchon'], false, 'eco_t2');
  const picks = setup.themes.map((t, i) => ({ stance: THEME_BY_ID[t].stances[i % 4].id, tactic: ['attaque', 'chiffres', 'emotion', 'projet'][i % 4] }));
  const perf = picks.map((_, i) => [0.9, 0.4, 0.7, 0.95][i % 4]);
  let st = newCombat(setup);
  const cutsChosen: string[] = [];
  for (let i = 0; i < setup.themes.length && !st.ko; i++) {
    st = applyExchange(st, exchange(g, P1, setup, i, picks[i], perf[i], false));
    if (!st.ko && setup.interrupts.includes(i)) { cutsChosen.push('ironie'); st = applyCut(st, setup.moves[i].rv, interruptResult(g, P1, setup, i, 'ironie')); }
  }
  const full = runCombat(g, P1, setup, { picks, perf, interrupts: cutsChosen });
  check(full.hpMe === st.hpMe && JSON.stringify(full.hpRv) === JSON.stringify(st.hpRv), 'débat-combat : l\'écran et le moteur ne donnent pas le même résultat');
  sendMsg(g, P1, { kind: 'debate', urgent: true, from: 'x', role: 'x', subject: 'Débat test', body: '', ref: { tpl: '_debate', p: { rivals: ['melenchon'], big: true, format: 'eco_t2' } } });
  const r = applyAction(g, P1.id, { t: 'debate', rivalId: 'melenchon', picks, themes: setup.themes, perf, interrupts: cutsChosen } as any);
  check(r.ok && r.data?.hp?.me === st.hpMe, 'débat-combat : le résultat officiel ne correspond pas au combat joué');
}

// le mode Élysée : président élu → passation → cérémonie → Conseil des ministres → bilan des 100 jours
{
  const g = migrate(createGame(5154, [{ pseudo: 'A', mode: 'carriere', countryId: '250', realPolId: 'bardella' }] as any));
  const P1 = g.players[0];
  const P = g.fr.pres;
  // on fait comme si la présidentielle venait d'être gagnée
  P.winner = P1.polId;
  P.phase = 'fini';
  P.passation = g.day + 3;
  g.elections.push({ day: g.day, countryId: '250', type: 'presidentielle', title: 'test', round: 2, results: [{ id: P1.polId, name: 'A', color: '#000', pct: 55 }], turnout: 70, winner: P1.polId } as any);
  ensureElysee(g);
  const ask = P1.inbox.find((m) => m.ref?.tpl === '_passation');
  check(!!ask && isPresidentElu(g, P1), 'Élysée : le président élu n\'est pas appelé pour la passation');
  applyAction(g, P1.id, { t: 'choose', msgId: ask!.id, choice: 'vite' });
  check(P.passation === g.day + 1, 'Élysée : « dès demain » n\'avance pas la passation');
  const clear = () => {
    for (const b of blockers(g, P1)) {
      if (b.kind === 'elysee') continue;
      if (b.kind === 'debate') applyAction(g, P1.id, { t: 'debate_skip' } as any);
      else if (b.choices?.length) applyAction(g, P1.id, { t: 'choose', msgId: b.id, choice: b.choices[b.choices.length - 1].id });
      else applyAction(g, P1.id, { t: 'read', msgId: b.id });
      if (b.kind === 'nego' || b.kind === 'hours') b.resolved = 'x';
    }
  };
  for (let i = 0; i < 3 && P1.elysee?.stage !== 'investiture'; i++) { clear(); advanceDay(g); }
  check(P1.elysee?.stage === 'investiture' && P1.creneauxMax === CREN_ELYSEE, 'Élysée : la passation ne lance pas la cérémonie');
  const inv = P1.inbox.find((m) => m.ref?.tpl === '_ceremonie')!;
  check(!P1.inbox.some((m) => m.ref?.tpl === '_dissolution' && !m.resolved), 'Élysée : la question de la dissolution n\'attend pas la fin de la cérémonie');
  const cards = pmProfiles(g, P1);
  check(cards.length >= 4 && cards.every((c) => c.survie >= 5 && c.survie <= 97), 'Élysée : les profils de Premier ministre sont incomplets');
  const pmPick = cards[cards.length > 2 ? 2 : 0];
  const r = applyAction(g, P1.id, { t: 'elysee', step: 'investiture', msgId: inv.id, data: { question: 'conseil', depart: 'raccompagner', blocs: ['reconcilier', 'action', 'rang'], finale: 'perso', perf: 0.8, champs: 'fermee', geste: 'berlin', pm: pmPick.polId, decrets: ['salaires', 'audit', 'conference_sociale'], priorites: ['pouvoir_achat', 'securite', 'travail'] } });
  check(r.ok && P1.elysee!.stage === 'ok' && elyseeOn(g, P1), 'Élysée : la cérémonie ne fait pas basculer la partie');
  check(g.govs['250'].pmId === pmPick.polId, 'Élysée : le Premier ministre choisi n\'est pas nommé');
  check(P1.inbox.some((m) => m.ref?.tpl === '_dissolution' && !m.resolved), 'Élysée : la question de la dissolution ne revient pas après la cérémonie');
  let conseils = 0;
  let errs = 0;
  for (let d = 0; d < 110; d++) {
    clear();
    for (const b of blockers(g, P1)) {
      if (b.ref?.tpl === '_conseil') {
        const rr = applyAction(g, P1.id, { t: 'elysee', step: conseils % 3 === 2 ? 'renvoi' : 'conseil', msgId: b.id, data: { pick: conseils % 4 === 1 ? 'D' : 'A', nom: 'moi' } });
        if (rr.ok) conseils++;
      } else if (b.kind === 'elysee') applyAction(g, P1.id, { t: 'elysee', step: 'lu', msgId: b.id });
    }
    try { advanceDay(g); } catch { errs++; }
  }
  const e = P1.elysee!;
  check(errs === 0, 'Élysée : erreurs pendant 110 jours de mandat');
  check(conseils >= 12, `Élysée : trop peu de Conseils des ministres (${conseils})`);
  check(!!e.bilan100 && e.dates.some((x) => x.text.startsWith('Les 100 jours')), 'Élysée : pas de bilan des 100 jours');
  check(e.capital >= 0 && e.capital <= 100 && e.ambiance >= 1 && e.ambiance <= 5 && e.usure >= 0, 'Élysée : jauges hors limites');
  check(morningNote(g, P1).length >= 2, 'Élysée : la note du matin est vide');
  check(prioProgress(P1).length === 3, 'Élysée : la feuille de route n\'a pas trois priorités');
}

// Élysée 2 : les grandes réformes, le calendrier, les crises, la cohabitation (avec un personnage, puis entre deux joueurs)
function elyseeGame(seed: number, players: any[]) {
  const g = migrate(createGame(seed, players));
  const P1 = g.players[0];
  const P = g.fr.pres;
  P.winner = P1.polId;
  P.phase = 'fini';
  P.passation = g.day + 1;
  g.elections.push({ day: g.day, countryId: '250', type: 'presidentielle', title: 'test', round: 2, results: [{ id: P1.polId, name: 'A', color: '#000', pct: 56 }], turnout: 70, winner: P1.polId } as any);
  ensureElysee(g);
  return g;
}
/** Répondre à tout ce qui bloque, pour chaque joueur (les scènes sont jouées avec leurs choix par défaut). */
function answerAll(g: any, onReforme?: (b: any) => string) {
  for (const pl of g.players) {
    for (let k = 0; k < 6; k++) {
      const bl = blockers(g, pl);
      if (!bl.length) break;
      for (const b of bl) {
        const tpl = b.ref?.tpl;
        if (tpl === '_ceremonie') {
          const cards = pmProfiles(g, pl);
          applyAction(g, pl.id, { t: 'elysee', step: 'investiture', msgId: b.id, data: { pm: cards[0]?.polId, priorites: ['pouvoir_achat', 'securite', 'travail'] } });
        } else if (tpl === '_conseil') applyAction(g, pl.id, pl.elysee ? { t: 'elysee', step: 'conseil', msgId: b.id, data: { pick: 'A', nom: 'ministre' } } : { t: 'matignon', step: 'conseil', msgId: b.id, data: { pick: 'B', nom: 'ministre' } });
        else if (b.kind === 'elysee') applyAction(g, pl.id, { t: 'elysee', step: 'lu', msgId: b.id });
        else if (b.kind === 'debate') applyAction(g, pl.id, { t: 'debate_skip' } as any);
        else if (b.choices?.length) applyAction(g, pl.id, { t: 'choose', msgId: b.id, choice: tpl === '_reforme' && onReforme ? onReforme(b) : tpl === '_dissolution' ? 'garder' : b.choices[b.choices.length - 1].id });
        else applyAction(g, pl.id, { t: 'read', msgId: b.id });
        if (b.kind === 'nego' || b.kind === 'hours') b.resolved = 'x';
      }
    }
  }
}
{
  const g = elyseeGame(5251, [{ pseudo: 'A', mode: 'carriere', countryId: '250', realPolId: 'attal' }]);
  const P1 = g.players[0];
  let errs = 0;
  for (let i = 0; i < 4 && P1.elysee?.stage !== 'ok'; i++) { answerAll(g); advanceDay(g); }
  answerAll(g);
  check(elyseeOn(g, P1) && reformRole(g, P1) === 'president', 'Élysée 2 : le président ne peut pas réformer');
  const lr = applyAction(g, P1.id, { t: 'reforme', id: 'hopital', conc: 2 });
  check(lr.ok && (g.reformes ?? []).some((r) => r.id === 'hopital' && r.status === 'encours'), 'Élysée 2 : la réforme ne se lance pas');
  const ql = applyAction(g, P1.id, { t: 'law', lawId: 'hopital' });
  check(!ql.ok, 'Élysée 2 : une grande loi passe encore en un clic au lieu de suivre son chemin');
  let votes = 0;
  for (let d = 0; d < 400; d++) {
    answerAll(g, (b) => { votes++; return b.ref.p.kind === 'vote' ? 'nego' : b.choices[b.choices.length - 1].id; });
    try { advanceDay(g); } catch (e) { errs++; if (errs < 3) console.log(e); }
  }
  const r = g.reformes!.find((x) => x.id === 'hopital')!;
  const e = P1.elysee!;
  check(errs === 0, 'Élysée 2 : erreurs pendant 400 jours de mandat');
  check(r.status !== 'encours' && r.log.length >= 5, `Élysée 2 : la réforme n'a pas fini son chemin (étape ${r.etape}, ${r.status})`);
  check(votes >= 1, 'Élysée 2 : aucune décision demandée pendant la réforme');
  check(Object.keys(e.rdv ?? {}).length >= 8, `Élysée 2 : trop peu de rendez-vous du calendrier (${Object.keys(e.rdv ?? {}).length})`);
  check(P1.inbox.filter((m) => m.ref?.tpl === '_rdv' && !m.resolved).length === 0, 'Élysée 2 : des rendez-vous restent en suspens');
  check(!!e.etiquette, 'Élysée 2 : pas de « mot qui colle » au bout d\'un an');
  // une crise jouée jusqu'au bout
  e.crise = undefined;
  check(startCrise(g, P1, 'emeutes'), 'Élysée 2 : la crise ne démarre pas');
  for (let d = 0; d < 8; d++) { answerAll(g); advanceDay(g); }
  answerAll(g);
  const last = (e.crises ?? []).find((c) => c.id === 'emeutes');
  check(!!last && 'ABCDE'.includes(last.note) && !e.crise, 'Élysée 2 : la crise n\'est pas notée de A à E');
  check(e.capital >= 0 && e.capital <= 100 && (e.poids ?? 50) >= 0 && (e.poids ?? 50) <= 100, 'Élysée 2 : jauges hors limites');
  // des législatives perdues : la cohabitation avec un personnage du jeu
  const ch = g.countries['250'].chambers[0];
  const me = g.pols[P1.polId];
  const far = ch.groups.filter((x) => x.partyIds[0] && g.parties[x.partyIds[0]]).sort((a, b) => Math.abs(g.parties[b.partyIds[0]].ideo.eco - me.ideo.eco) - Math.abs(g.parties[a.partyIds[0]].ideo.eco - me.ideo.eco))[0];
  for (const x of ch.groups) x.seats = x === far ? 330 : Math.round(x.seats * 0.4);
  g.fr.lastLeg = g.day;
  advanceDay(g);
  const pc = P1.inbox.find((m) => m.ref?.tpl === '_pmchoix' && !m.resolved);
  const cards = pmChoixCards(g, P1);
  check(!!pc && !!cards.cohab, 'Élysée 2 : pas de choix du Premier ministre (ni de cohabitation) après les législatives');
  if (pc && cards.cohab) {
    applyAction(g, P1.id, { t: 'elysee', step: 'pmchoix', msgId: pc.id, data: { pm: 'cohab' } });
    check(!!e.cohab && g.govs['250'].pmId === cards.cohab.polId, 'Élysée 2 : la cohabitation ne commence pas');
    check(!applyAction(g, P1.id, { t: 'law', lawId: 'smic' }).ok && !reformRole(g, P1), 'Élysée 2 : en cohabitation, le président fait encore les lois');
    for (let d = 0; d < 8; d++) { advanceDay(g); answerAll(g); }
    check(P1.inbox.some((m) => m.ref?.tpl === '_cohabconseil'), 'Élysée 2 : pas de Conseil des ministres de cohabitation');
  }
}
{
  // la cohabitation entre les deux joueurs
  const g = elyseeGame(5252, [{ pseudo: 'A', mode: 'carriere', countryId: '250', realPolId: 'attal' }, { pseudo: 'B', mode: 'carriere', countryId: '250', realPolId: 'melenchon' }]);
  const [P1, P2] = g.players;
  for (let i = 0; i < 4 && P1.elysee?.stage !== 'ok'; i++) { answerAll(g); advanceDay(g); }
  answerAll(g);
  const ch = g.countries['250'].chambers[0];
  const grp = ch.groups.find((x) => x.partyIds.includes(P2.partyId!));
  check(!!grp, 'Élysée 2 : le parti de l\'autre joueur n\'a pas de groupe');
  if (grp) {
    for (const x of ch.groups) x.seats = x === grp ? 320 : Math.round(x.seats * 0.4);
    g.fr.lastLeg = g.day;
    advanceDay(g);
    const pc = P1.inbox.find((m) => m.ref?.tpl === '_pmchoix' && !m.resolved);
    const cards = pmChoixCards(g, P1);
    check(!!pc && cards.cohab?.player === P2.id, 'Élysée 2 : l\'autre joueur n\'est pas proposé pour Matignon');
    if (pc) applyAction(g, P1.id, { t: 'elysee', step: 'pmchoix', msgId: pc.id, data: { pm: 'cohab' } });
    check(cohabPM(g, '250')?.id === P2.id && !!P2.matignon && reformRole(g, P2) === 'pm', 'Élysée 2 : l\'autre joueur n\'est pas Premier ministre de cohabitation');
    P2.creneaux = 3;
    check(applyAction(g, P2.id, { t: 'reforme', id: 'smic', conc: 2 }).ok, 'Élysée 2 : le Premier ministre joueur ne peut pas lancer de réforme');
    let pmConseil = false;
    for (let d = 0; d < 9; d++) {
      advanceDay(g);
      const m = P2.inbox.find((x) => x.ref?.tpl === '_conseil' && !x.resolved);
      if (m) pmConseil = applyAction(g, P2.id, { t: 'matignon', step: 'conseil', msgId: m.id, data: { pick: 'A', nom: 'ministre' } }).ok || pmConseil;
      answerAll(g);
    }
    check(pmConseil, 'Élysée 2 : le Premier ministre joueur ne prépare pas le Conseil des ministres');
    check(P1.inbox.some((m) => m.ref?.tpl === '_cohabconseil'), 'Élysée 2 : le président ne reçoit pas le Conseil de Matignon');
  }
}

// Élysée 3 : la transition, la majorité, la défense, les affaires, le mois, l'Histoire, la fin du mandat, le jeu à deux
{
  const g = elyseeGame(5353, [{ pseudo: 'A', mode: 'carriere', countryId: '250', realPolId: 'attal' }]);
  const P1 = g.players[0];
  g.fr.pres.passation = g.day + 4;
  let errs = 0;
  for (let i = 0; i < 8 && P1.elysee?.stage !== 'ok'; i++) { answerAll(g); try { advanceDay(g); } catch (e) { errs++; console.log(e); } }
  answerAll(g);
  const e = P1.elysee!;
  check(!!P1.transition?.done && P1.inbox.some((m) => m.ref?.p?.id === 'victoire') && P1.inbox.some((m) => m.ref?.p?.id === 'appels'), 'Élysée 3 : la transition (soirée de victoire, appels, jours de transition) ne se joue pas');
  check(e.cabinet?.length === 5, 'Élysée 3 : pas de cabinet de l\'Élysée');
  for (let d = 0; d < 70; d++) { answerAll(g); try { advanceDay(g); } catch (x) { errs++; console.log(x); } }
  check(errs === 0, 'Élysée 3 : erreurs pendant le mandat');
  check(groupesMaj(g, P1).length >= 1 && Object.keys(e.groupes ?? {}).length >= 1, 'Élysée 3 : pas de groupes de la majorité');
  check(P1.inbox.some((m) => m.ref?.tpl === '_petitdej'), 'Élysée 3 : pas de petit-déjeuner de la majorité');
  check(P1.inbox.some((m) => m.ref?.tpl === '_barometre'), 'Élysée 3 : pas de baromètre du mois');
  const mo = motion(g, P1, 'Motion test');
  check(typeof mo.pour === 'number' && P1.inbox.some((m) => m.ref?.tpl === '_vote'), 'Élysée 3 : la motion de censure ne se vote pas');
  answerAll(g);
  e.capital = 50;
  check(remaniementLarge(g, P1).ok && (e.remaniements ?? 0) >= 1, 'Élysée 3 : le grand remaniement ne marche pas');
  demandeOpex(g, P1);
  const op = P1.inbox.find((m) => m.ref?.tpl === '_defense' && !m.resolved);
  check(!!op, 'Élysée 3 : pas de Conseil de défense');
  if (op) applyAction(g, P1.id, { t: 'choose', msgId: op.id, choice: 'lancer' });
  check(!!e.defense?.opex, 'Élysée 3 : l\'opération militaire ne se lance pas');
  for (let d = 0; d < 95; d++) { answerAll(g); advanceDay(g); }
  check(!e.defense?.opex, 'Élysée 3 : l\'opération militaire ne se termine pas');
  e.affaire = undefined;
  nouvelleAffaire(g, P1);
  const af = P1.inbox.find((m) => m.ref?.tpl === '_affaire' && !m.resolved);
  check(!!af && !!e.affaire, 'Élysée 3 : pas d\'affaire de l\'entourage');
  if (af) applyAction(g, P1.id, { t: 'choose', msgId: af.id, choice: 'lacher' });
  check(!e.affaire, 'Élysée 3 : lâcher un proche ne règle pas l\'affaire');
  check(applyAction(g, P1.id, { t: 'act', act: 'bain_foule' }).ok || P1.creneaux === 0, 'Élysée 3 : les nouvelles actions de l\'Agenda ne marchent pas');
  const pi = placeHistoire(g, P1);
  check(!!pi && Object.values(pi.ax).every((v) => v >= 1 && v <= 5) && pi.titre.length > 3, 'Élysée 3 : la place dans l\'Histoire est mal calculée');
  // l'An IV : se représenter, un dauphin, ou partir
  e.since -= 3 * 365 + 40;
  advanceDay(g);
  const an4 = P1.inbox.find((m) => m.ref?.tpl === '_an4' && !m.resolved);
  check(!!an4, 'Élysée 3 : pas de question de l\'An IV');
  if (an4) applyAction(g, P1.id, { t: 'choose', msgId: an4.id, choice: 'dauphin' });
  const dch = P1.inbox.find((m) => m.ref?.tpl === '_dauphinchoix' && !m.resolved);
  if (dch) applyAction(g, P1.id, { t: 'choose', msgId: dch.id, choice: dch.choices![0].id });
  check(e.reelection === 'dauphin' && (!dch || !!e.dauphin), 'Élysée 3 : le dauphin n\'est pas désigné');
  // la démission : l'intérim et une présidentielle anticipée
  const r = demission(g, P1);
  check(r.ok && g.countries['250'].leaderId !== P1.polId && g.fr.pres.round1 > g.day && g.fr.pres.round1 < g.day + 45, 'Élysée 3 : la démission ne déclenche pas une présidentielle anticipée');
  check(P1.inbox.some((m) => m.ref?.p?.id === 'epilogue'), 'Élysée 3 : pas d\'épilogue après la démission');
  for (let d = 0; d < 5; d++) { answerAll(g); advanceDay(g); }
}
{
  // le duo : l'autre joueur, du même camp, à Matignon
  const g = elyseeGame(5354, [{ pseudo: 'A', mode: 'carriere', countryId: '250', realPolId: 'attal' }, { pseudo: 'B', mode: 'carriere', countryId: '250', realPolId: 'philippe' }]);
  const [P1, P2] = g.players;
  for (let i = 0; i < 6 && P1.elysee?.stage !== 'ok'; i++) { answerAll(g); advanceDay(g); }
  answerAll(g);
  sendPmChoix(g, P1, 'censure');
  const pc = P1.inbox.find((m) => m.ref?.tpl === '_pmchoix' && !m.resolved);
  const cards = pmChoixCards(g, P1);
  if (pc && cards.duo) {
    applyAction(g, P1.id, { t: 'elysee', step: 'pmchoix', msgId: pc.id, data: { pm: 'duo' } });
    check(!!P2.matignon?.duo && g.govs['250'].pmId === P2.polId && !cohabPM(g, '250') && !P1.elysee!.cohab, 'Élysée 3 : le duo ne se met pas en place');
    let consigne = false;
    for (let d = 0; d < 8; d++) {
      advanceDay(g);
      const t = P1.inbox.find((m) => m.ref?.tpl === '_pmtete' && !m.resolved);
      if (t) applyAction(g, P1.id, { t: 'choose', msgId: t.id, choice: t.choices![t.choices!.length - 1].id });
      consigne = consigne || P2.inbox.some((m) => m.ref?.tpl === '_consigne');
      answerAll(g);
    }
    check(consigne, 'Élysée 3 : la consigne du vendredi n\'arrive pas au Premier ministre joueur');
  } else check(!!pc, 'Élysée 3 : pas de choix du Premier ministre pour le duo');
}
{
  // président contre chef de l'opposition : les questions au gouvernement du mardi, la motion de censure
  const g = elyseeGame(5355, [{ pseudo: 'A', mode: 'carriere', countryId: '250', realPolId: 'attal' }, { pseudo: 'B', mode: 'carriere', countryId: '250', realPolId: 'melenchon' }]);
  const [P1, P2] = g.players;
  for (let i = 0; i < 6 && P1.elysee?.stage !== 'ok'; i++) { answerAll(g); advanceDay(g); }
  answerAll(g);
  let qag = false;
  for (let d = 0; d < 9; d++) {
    advanceDay(g);
    qag = qag || (P2.inbox.some((m) => m.ref?.tpl === '_qag') && P1.inbox.some((m) => m.ref?.tpl === '_qagrep'));
    answerAll(g);
  }
  check(qag && !!g.qag?.done, 'Élysée 3 : les questions au gouvernement entre les deux joueurs ne se jouent pas');
  P2.creneaux = 3;
  const mo = applyAction(g, P2.id, { t: 'elysee', step: 'motion', msgId: '' });
  check(mo.ok, 'Élysée 3 : le chef de l\'opposition ne peut pas déposer de motion de censure');
  const cb = applyAction(g, P2.id, { t: 'elysee', step: 'contre_budget', msgId: '' });
  check(cb.ok, 'Élysée 3 : pas de contre-budget');
  // deux présidents de deux pays : le choix secret au sommet
  P2.countryId = '276';
  g.countries['276'].leaderId = P2.polId;
  sommetDeuxPresidents(g, P1, 'g7');
  const sm = P2.inbox.find((m) => m.ref?.tpl === '_sommet2' && !m.resolved);
  if (sm) applyAction(g, P2.id, { t: 'choose', msgId: sm.id, choice: 'soutenir' });
  check(!!sm && g.sommet2?.choix === 'soutenir', 'Élysée 3 : l\'autre président ne joue pas au sommet');
}

if (fails.length) {
  console.log(`\n❌ ${fails.length} problème(s) :\n- ` + fails.slice(0, 15).join('\n- '));
  process.exit(1);
}
console.log('\n✅ Tous les tests passent.');
