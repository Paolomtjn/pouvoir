// Création d'une partie : le monde au 29/11/2026 + les joueurs.
import countriesLib from 'i18n-iso-countries';
import frLocale from 'i18n-iso-countries/langs/fr.json';
import type { Avatar, Chamber, Country, GameState, Government, Ideo, Media, Party, Player, Politician, RoleId, Stats } from './types';
import { Rng, clamp, hashStr } from './rng';
import { I } from './ideology';
import { R, calibrate, dayOf, saveRng, sendMsg, useRng, uid, publishPoll } from './core';
import { genName } from './names';
import { lookOf, withLook } from './looks';
import { BACKGROUNDS, TRAITS, SKELETON_POOL } from '../data/backgrounds';
import { FR_AN, FR_CANDIDATES, FR_CONTEXT, FR_DATES, FR_GOV, FR_MEDIAS, FR_PARTIES, FR_POLS, FR_SENAT, SEGMENTS, START_DATE } from '../data/france';
import { EXTRA, INTERNATIONAL_MEDIAS, WORLD, WORLD_MEDIAS, WORLD_PARTIES } from '../data/world';

countriesLib.registerLocale(frLocale as any);

export interface CustomChar {
  name: string;
  gender: 'H' | 'F';
  age: number;
  background: string;
  traits: string[];
  ideo: Ideo;
  avatar: Avatar;
}
export interface NewParty {
  name: string;
  short: string;
  color: string;
  slogan: string;
}
export interface PlayerSetup {
  pseudo: string;
  mode: 'carriere' | 'nation';
  countryId: string;
  realPolId?: string; // incarner quelqu'un qui existe
  realLeader?: boolean; // incarner le dirigeant actuel du pays
  custom?: CustomChar; // ou créer son perso
  joinParty?: string; // rejoindre un parti existant
  newParty?: NewParty; // ou créer son parti
  program?: string[];
  role?: RoleId; // 2B-01, 2B-03 à 2B-14
  roleTarget?: string; // candidat, syndicat, média, secteur, territoire, département…
  prologue?: boolean; // 2B-16 : jouer d'abord une année dans ton ancien métier
  media?: string; // pour un·e journaliste
  options?: GameState['gameOptions']; // W-15, W-16, 2P-01, 2P-02, 2P-03, 2P-08
}

const ECON: Record<string, [number, number, number, number, number]> = {
  // croissance, chômage, inflation, dette, déficit
  '250': [0.8, 7.6, 1.3, 116, 5.4],
  '276': [0.4, 6.3, 2.1, 64, 2.5],
  '826': [1.0, 4.9, 3.0, 96, 4.5],
  '380': [0.6, 6.2, 1.6, 136, 3.3],
  '724': [2.3, 10.5, 2.4, 101, 2.8],
  '840': [1.7, 4.5, 3.0, 124, 6.2],
  '156': [4.4, 5.2, 0.3, 90, 7],
  '643': [0.6, 2.3, 7.5, 21, 2.5],
  '804': [2.0, 12, 11, 100, 18],
  '364': [-4, 11, 45, 40, 6],
  '376': [1.5, 3.2, 3.2, 70, 6],
  '392': [0.6, 2.5, 2.5, 235, 3],
  '356': [6.3, 7.5, 3.5, 82, 5],
  '076': [2.0, 6.0, 4.8, 88, 7],
  '682': [3.5, 4.5, 2.0, 30, 3],
};

const WARS: [string, string, string][] = [
  ['643', '804', 'Guerre russo-ukrainienne'],
  ['376', '275', 'Guerre de Gaza'],
  ['376', '422', 'Guerre du Liban'],
  ['376', '364', 'Guerre d\'Iran (cessez-le-feu fragile)'],
  ['840', '364', 'Blocus d\'Ormuz'],
  ['586', '004', 'Guerre afghano-pakistanaise'],
  ['231', '232', 'Incursion érythréenne en Éthiopie'],
  ['180', '646', 'Guerre du M23 (RDC-Rwanda)'],
];
const CIVIL = ['729', '104', '887', '332', '466', '854', '562', '706', '728', '434', '760'];

function a2Of(id: string) {
  try {
    return countriesLib.numericToAlpha2(id) ?? '';
  } catch {
    return '';
  }
}
function frName(id: string, fallback: string) {
  const a2 = a2Of(id);
  const n = a2 ? countriesLib.getName(a2, 'fr', { select: 'official' }) : undefined;
  const short = a2 ? (countriesLib.getName(a2, 'fr') as string | undefined) : undefined;
  return short ?? n ?? fallback;
}

export function randomAvatar(rng: Rng, g: 'H' | 'F'): Avatar {
  const hairH = ['court', 'court', 'raie', 'raie', 'degrade', 'rase', 'degarni', 'chauve', 'boucles'];
  const hairF = ['carre', 'mi_long', 'long', 'chignon', 'queue', 'court', 'boucles', 'carre'];
  const outfitH = ['costume', 'costume', 'costume', 'costume_ouvert', 'costume_ouvert', 'col_roule', 'veste_jean'];
  const outfitF = ['tailleur', 'tailleur', 'costume_ouvert', 'col_roule', 'veste_jean', 'tailleur'];
  const outfit = rng.pick(g === 'F' ? outfitF : outfitH);
  const beard = g === 'H' && rng.chance(0.25) ? rng.pick(['courte', 'courte', 'moustache', 'bouc', 'longue']) : 'aucune';
  return {
    skin: rng.int(0, 5),
    hair: g === 'F' ? rng.int(3, 6) : rng.int(0, 3),
    hairColor: rng.int(0, 5),
    face: rng.int(0, 2),
    glasses: false,
    beard: beard !== 'aucune',
    suit: rng.int(0, 5),
    hairStyle: rng.pick(g === 'F' ? hairF : hairH),
    glassesStyle: rng.chance(0.28) ? rng.pick(['fines', 'fines', 'rondes', 'epaisses']) : 'aucune',
    beardStyle: beard,
    outfit,
    tie: outfit === 'costume' ? rng.int(0, 7) : -1,
    pin: rng.chance(0.15) ? rng.pick(['drapeau', 'europe', 'parti']) : 'aucun',
    watch: 'classique',
  };
}

function statsFrom(arr: number[]): Stats {
  const [charisme, eloquence, competence, integrite, ambition, loyaute, imprevisibilite, reseau] = arr;
  return { charisme, eloquence, competence, integrite, ambition, loyaute, imprevisibilite, reseau };
}

function genStats(rng: Rng, base = 50): Stats {
  const r = () => clamp(Math.round(rng.normal(base, 12)), 15, 92);
  return { charisme: r(), eloquence: r(), competence: r(), integrite: r(), ambition: r(), loyaute: r(), imprevisibilite: clamp(Math.round(rng.normal(30, 15)), 5, 90), reseau: r() };
}

function makePol(s: GameState, o: Partial<Politician> & { id: string; name: string; countryId: string }): Politician {
  const g = o.gender ?? 'H';
  const p: Politician = {
    gender: g,
    age: 50,
    partyId: null,
    role: '',
    background: 'militant',
    traits: [],
    ideo: I(0, 0, 0, 0, 0),
    stats: genStats(R),
    notoriete: 30,
    sympathie: 0,
    credibilite: 50,
    segImage: {},
    skeletons: [],
    real: false,
    alive: true,
    avatar: randomAvatar(new Rng(hashStr(o.id)), g),
    mandates: [],
    fatigue: 10,
    ...o,
  };
  // V4.2 : les personnalités réelles ont un portrait qui leur ressemble (data/json/looks.json)
  const look = p.real ? lookOf(p.id, p.name) : undefined;
  if (look) {
    const meta = look as { gender?: 'H' | 'F'; age?: number };
    if (meta.gender) p.gender = meta.gender;
    if (meta.age) p.age = meta.age;
    p.avatar = withLook(p.avatar, look, p.age);
  }
  p.avatar = { ...p.avatar, age: p.age };
  s.pols[p.id] = p;
  return p;
}

function genericParties(s: GameState, c: Country) {
  const ids: string[] = [];
  const mk = (name: string, short: string, color: string, ideo: Ideo, pct: number) => {
    const id = `${c.id}_${short.toLowerCase().replace(/[^a-z0-9]/g, '')}`;
    s.parties[id] = { id, countryId: c.id, name, short, color, ideo, members: Math.round(c.pop * 2000 * pct), treasury: Math.max(0.2, c.gdp * 0.002 * pct), elus: Math.round(pct * 50), family: 'generique', cohesion: 70 };
    ids.push(id);
    return { id, pct };
  };
  let list: { id: string; pct: number }[] = [];
  if (c.regime === 'parti_unique') list = [mk('Parti au pouvoir', 'PAP', '#c62828', I(-30, 90, 80, 50, -10), 100)];
  else if (['monarchie_absolue', 'junte', 'theocratie'].includes(c.regime)) list = [mk('Pouvoir en place', 'POUV', '#6d4c41', I(0, 90, 80, 70, -20), 90), mk('Opposition en exil', 'OPP', '#9e9e9e', I(0, -40, 0, -30, 20), 10)];
  else
    list = [
      mk('Parti social-démocrate', 'PSD', '#e53935', I(-40, -10, -20, -30, 30), 30),
      mk('Parti conservateur', 'PC', '#1e88e5', I(45, 45, 20, 45, -20), 32),
      mk('Parti libéral', 'PL', '#fdd835', I(55, 0, -40, -20, 10), 18),
      mk('Mouvement national', 'MN', '#283593', I(0, 70, 80, 60, -30), 13),
      mk('Les Verts', 'VER', '#43a047', I(-30, -30, -40, -50, 90), 7),
    ];
  c.parties = ids;
  const seats = clamp(Math.round(80 + c.pop * 2.2), 60, 600);
  c.chambers = [{ id: 'parl', name: 'Parlement', seats, groups: list.map((l) => ({ id: l.id, name: s.parties[l.id].name, short: s.parties[l.id].short, color: s.parties[l.id].color, seats: Math.round((seats * l.pct) / 100), ideo: s.parties[l.id].ideo, partyIds: [l.id] })) }];
}

function fixSeats(ch: Chamber) {
  const tot = ch.groups.reduce((a, g) => a + g.seats, 0);
  if (ch.groups.length) ch.groups[0].seats += ch.seats - tot;
}

function nextElectionFromNotes(notes?: string): string | undefined {
  if (!notes) return undefined;
  const re = /(Législatives|Présidentielle|Élections générales|élections prévues|Élections prévues)([^.]*?)le (\d{2})\/(\d{2})\/(20\d{2})/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(notes))) {
    if (/indirecte/i.test(m[0])) continue;
    const iso = `${m[5]}-${m[4]}-${m[3]}`;
    if (iso > START_DATE) return iso;
  }
  return undefined;
}

export function buildWorld(s: GameState) {
  const all: [string, string, any][] = Object.entries(WORLD).map(([id, row]) => [id, '', row]);
  for (const [k, v] of Object.entries(EXTRA)) all.push([k, v.name, v.row]);
  for (const [id, fname, row] of all) {
    const [pop, gdp, regime, democracy, leader, title, region, bloc, military, tech, oil, notes] = row;
    const ec = ECON[id];
    const baseGrowth = region === 'Afrique' ? 3.5 : region === 'Asie' ? 3.8 : region === 'Amérique' ? 2 : region === 'Moyen-Orient' ? 2.6 : 1.1;
    const c: Country = {
      id,
      a2: a2Of(id),
      name: fname || frName(id, id),
      region,
      pop,
      gdp,
      growth: ec ? ec[0] : Math.round((baseGrowth + R.normal(0, 1)) * 10) / 10,
      unemployment: ec ? ec[1] : Math.round(clamp(R.normal(7, 3), 2, 25) * 10) / 10,
      inflation: ec ? ec[2] : Math.round(clamp(R.normal(4, 3), 0, 30) * 10) / 10,
      debt: ec ? ec[3] : Math.round(clamp(R.normal(60, 25), 10, 200)),
      deficit: ec ? ec[4] : Math.round(clamp(R.normal(3, 2), -5, 12) * 10) / 10,
      regime,
      democracy,
      stability: clamp(Math.round(democracy * 0.5 + 35 + R.normal(0, 8)), 5, 95),
      approval: clamp(Math.round(R.normal(42, 10)), 15, 75),
      leader,
      leaderTitle: title,
      parties: [],
      medias: [],
      chambers: [],
      nextElection: nextElectionFromNotes(notes),
      detailed: id === '250' || !!WORLD_PARTIES[id],
      atWar: [],
      military,
      tech,
      oil,
      bloc,
      notes,
    };
    if (CIVIL.includes(id)) c.stability = Math.min(c.stability, 18);
    s.countries[id] = c;
  }
  for (const [a, b] of WARS) {
    s.countries[a]?.atWar.push(b);
    s.countries[b]?.atWar.push(a);
    s.rel[a < b ? `${a}|${b}` : `${b}|${a}`] = -90;
  }
  s.countries['250'].approval = 20; // popularité d'E. Macron fin 2026
  s.countries['840'].approval = 38;

  // ---------- France ----------
  const fr = s.countries['250'];
  for (const p of FR_PARTIES) {
    s.parties[p.id] = { id: p.id, countryId: '250', name: p.name, short: p.short, color: p.color, ideo: p.ideo, members: p.members, treasury: p.treasury, elus: p.elus, family: p.family, leaderId: p.leader, cohesion: p.cohesion ?? 72 };
    fr.parties.push(p.id);
  }
  for (const d of FR_POLS) {
    const partyIdeo = d.party ? s.parties[d.party].ideo : I(20, 50, 10, 20, -10);
    const ideo = d.ideo ?? { ...partyIdeo };
    makePol(s, {
      id: d.id, name: d.name, gender: d.g, age: d.age, countryId: '250', partyId: d.party, role: d.role, background: d.bg,
      ideo: { ...ideo }, stats: statsFrom(d.s), notoriete: d.noto, sympathie: d.symp, credibilite: d.cred, traits: d.traits ?? [], real: true, mandates: d.mandates ?? [],
      avatar: randomAvatar(new Rng(hashStr(d.id + 'av')), d.g),
    });
  }
  fr.leaderId = 'macron';
  fr.hog = 'lecornu';
  fr.medias = FR_MEDIAS.map((m) => m.id);
  for (const m of FR_MEDIAS) s.medias[m.id] = { id: m.id, countryId: '250', name: m.name, kind: m.kind, ideo: m.ideo, reach: m.reach, audience: m.aud, owner: m.owner, credibility: m.cred, tone: m.tone, shows: m.shows };
  const groupIdeo = (parties: string[], fallback: Ideo) => (parties.length ? { ...s.parties[parties[0]].ideo } : fallback);
  fr.chambers = [
    { id: 'an', name: 'Assemblée nationale', seats: 577, groups: FR_AN.map((g) => ({ id: g.id, name: g.name, short: g.short, color: g.color, seats: g.seats, partyIds: g.parties, pres: g.pres, ideo: groupIdeo(g.parties, g.id === 'liot' ? I(10, 10, 0, 5, 10) : I(0, 20, 20, 10, 0)) })) },
    { id: 'senat', name: 'Sénat', seats: 348, groups: FR_SENAT.map((g) => ({ id: g.id, name: g.name, short: g.short, color: g.color, seats: g.seats, partyIds: g.parties, ideo: groupIdeo(g.parties, g.id === 'rdse' ? I(10, 10, -20, -5, 10) : I(0, 20, 20, 10, 0)) })) },
  ];
  fr.nextElection = FR_DATES.round1;
  fr.electionType = 'Présidentielle';

  // ---------- Autres pays ----------
  for (const c of Object.values(s.countries)) {
    if (c.id === '250') continue;
    const wp = WORLD_PARTIES[c.id];
    if (wp) {
      const groups: Chamber['groups'] = [];
      const seats = c.id === '840' ? 535 : clamp(Math.round(100 + c.pop * 2), 100, 650);
      for (const [name, short, color, ideoArr, pct, leaderName] of wp) {
        const id = `${c.id}_${short.toLowerCase().replace(/[^a-z0-9]/g, '')}`;
        const ideo = I(ideoArr[0], ideoArr[1], ideoArr[2], ideoArr[3], ideoArr[4]);
        s.parties[id] = { id, countryId: c.id, name, short, color, ideo, members: Math.round(c.pop * 3000 * (pct / 100)), treasury: Math.max(0.5, c.gdp * 0.003 * (pct / 100)), elus: Math.round(pct * 60), family: 'reel', cohesion: 70 };
        c.parties.push(id);
        groups.push({ id, name, short, color, seats: Math.round((seats * pct) / 100), ideo, partyIds: [id] });
        if (leaderName) {
          const lid = `${id}_chef`;
          const isLeader = c.leader.includes(leaderName.split(' ').slice(-1)[0]);
          makePol(s, { id: lid, name: leaderName, gender: 'H', age: 60, countryId: c.id, partyId: id, role: isLeader ? c.leaderTitle : `Chef du parti ${short}`, ideo: { ...ideo }, notoriete: 85, sympathie: -10, credibilite: 60, real: true, stats: genStats(new Rng(hashStr(lid)), 62) });
          s.parties[id].leaderId = lid;
          if (isLeader) c.leaderId = lid;
        }
      }
      c.chambers = [{ id: 'parl', name: c.id === '840' ? 'Congrès' : 'Parlement', seats, groups }];
      fixSeats(c.chambers[0]);
    } else {
      genericParties(s, c);
    }
    if (!c.leaderId) {
      const lid = `ldr_${c.id}`;
      const ruling = c.parties[c.id === '840' ? 1 : 0];
      makePol(s, { id: lid, name: c.leader, gender: /Présidente|Première|Reine|gouverneure/i.test(c.leaderTitle) ? 'F' : 'H', age: 60, countryId: c.id, partyId: ruling ?? null, role: c.leaderTitle, ideo: ruling ? { ...s.parties[ruling].ideo } : I(0, 40, 40, 30, 0), notoriete: 80, sympathie: -5, credibilite: 55, real: true, stats: genStats(new Rng(hashStr(lid)), 60) });
      c.leaderId = lid;
    }
    if (c.id === '840') {
      const gop = s.parties['840_gop'];
      if (gop?.leaderId) c.leaderId = gop.leaderId;
    }
    const wm = WORLD_MEDIAS[c.id];
    const medias: [string, number[], number][] = wm ?? [
      ['Télévision nationale', c.democracy > 50 ? [0, 10, 20, 10, 0] : [0, 80, 70, 50, 0], 80],
      ['Presse indépendante', [0, -30, 0, -20, 10], c.democracy > 50 ? 45 : 10],
    ];
    medias.forEach(([name, io, reach], i) => {
      const id = `${c.id}_m${i}`;
      s.medias[id] = { id, countryId: c.id, name, kind: i === 0 ? 'tv' : 'presse', ideo: { eco: io[0], auth: io[1], souv: io[2], soc: io[3], env: io[4] }, reach, audience: {}, credibility: c.democracy > 50 ? 65 : 30, tone: 'serieux' } as Media;
      c.medias.push(id);
    });
    if (!c.nextElection && c.democracy >= 45) {
      const d = new Date(Date.parse(START_DATE) + R.int(120, 1400) * 86400000);
      c.nextElection = d.toISOString().slice(0, 10);
    }
    if (c.nextElection) c.electionType = c.regime === 'presidentiel' || c.regime === 'semi_presidentiel' ? 'Présidentielle' : 'Législatives';
  }
  INTERNATIONAL_MEDIAS.forEach(([name, io, reach], i) => {
    s.medias[`int_${i}`] = { id: `int_${i}`, countryId: 'int', name, kind: 'tv', ideo: { eco: io[0], auth: io[1], souv: io[2], soc: io[3], env: io[4] }, reach, audience: {}, credibility: 70, tone: 'serieux' };
  });
}

function frenchGov(s: GameState): Government {
  return {
    countryId: '250',
    headId: 'macron',
    pmId: 'lecornu',
    ministers: FR_GOV.filter((m) => m.portfolio !== 'Premier ministre').map((m) => ({ portfolio: m.portfolio, polId: m.pol })),
    laws: [],
    budget: { impots: 0, social: 0, education: 0, sante: 0, defense: 0, securite: 0, ecologie: 0 },
    since: -410,
    termEnd: dayOf(s, FR_DATES.passation),
    history: [],
  };
}

export function genericGov(s: GameState, c: Country, headId: string): Government {
  const portfolios = ['Premier ministre', 'Intérieur', 'Économie et Finances', 'Affaires étrangères', 'Armées', 'Justice', 'Santé', 'Éducation', 'Travail', 'Écologie'];
  const ministers = portfolios.slice(1).map((pf, i) => {
    const g = R.chance(0.45) ? 'F' : 'H';
    const p = makePol(s, { id: uid(s, 'min'), name: genName(R, g, c.region), gender: g, age: R.int(38, 68), countryId: c.id, partyId: s.pols[headId]?.partyId ?? c.parties[0] ?? null, role: `Ministre (${pf})`, ideo: { ...(s.pols[headId]?.ideo ?? I(0, 30, 20, 20, 0)) }, notoriete: R.int(15, 45), stats: genStats(R) });
    return { portfolio: pf, polId: p.id };
  });
  let pmId: string | undefined;
  if (c.regime !== 'presidentiel') {
    const g = R.chance(0.4) ? 'F' : 'H';
    const pm = makePol(s, { id: uid(s, 'pm'), name: genName(R, g, c.region), gender: g, age: R.int(45, 65), countryId: c.id, partyId: s.pols[headId]?.partyId ?? null, role: 'Chef du gouvernement', ideo: { ...(s.pols[headId]?.ideo ?? I(0, 0, 0, 0, 0)) }, notoriete: 50, stats: genStats(R, 58) });
    pmId = pm.id;
  }
  return { countryId: c.id, headId, pmId, ministers, laws: [], budget: { impots: 0, social: 0, education: 0, sante: 0, defense: 0, securite: 0, ecologie: 0 }, since: 0, history: [] };
}

const OBJ_CARRIERE = [
  ['qualif', 'Être qualifié·e au second tour de la présidentielle'],
  ['gagner', 'Devenir chef·fe de l\'État'],
  ['quinze', 'Dépasser 15 % au premier tour'],
  ['parr', 'Obtenir tes 500 parrainages'],
  ['noto', 'Atteindre 85 de notoriété'],
  ['parti', 'Avoir un parti de plus de 100 000 adhérents'],
  ['debauche', 'Débaucher 3 élus d\'autres partis'],
];
const OBJ_NATION = [
  ['popu', 'Avoir plus de 50 % de popularité'],
  ['croissance', 'Atteindre 2 % de croissance'],
  ['chomage', 'Faire baisser le chômage de 1 point'],
  ['lois', 'Faire adopter 5 lois'],
  ['duree', 'Rester au pouvoir 3 ans'],
  ['deficit', 'Ramener le déficit sous 3 %'],
];

function makeObjectives(pl: Player, s?: GameState) {
  const party = s && pl.partyId ? s.parties[pl.partyId] : null;
  const me = s ? s.pols[pl.polId] : null;
  const pool = (pl.mode === 'nation' ? OBJ_NATION : OBJ_CARRIERE).filter(([id]) => !(id === 'parti' && party && party.members > 60000) && !(id === 'noto' && me && me.notoriete > 75));
  const picks = R.shuffle([...pool]).slice(0, 3);
  pl.objectives = picks.map(([id, label]) => ({ id, label, done: false }));
  pl.objectives.push({ id: 'rival', label: 'Finir la partie avec plus de points que l\'autre joueur (ou que ton meilleur rival)', done: false });
}

function setupPlayer(s: GameState, ps: PlayerSetup, pid: 'p1' | 'p2'): Player {
  const c = s.countries[ps.countryId];
  let polId: string;
  let partyId: string | null = null;
  if (ps.realLeader && c.leaderId) ps = { ...ps, realPolId: c.leaderId };
  if (ps.realPolId && s.pols[ps.realPolId]) {
    polId = ps.realPolId;
    partyId = s.pols[polId].partyId;
  } else {
    const cc = ps.custom!;
    const bg = BACKGROUNDS.find((b) => b.id === cc.background) ?? BACKGROUNDS[0];
    const stats = genStats(R, 52);
    for (const [k, v] of Object.entries(bg.stats)) (stats as any)[k] = clamp((stats as any)[k] + (v as number), 10, 95);
    for (const tid of cc.traits) {
      const t = TRAITS.find((x) => x.id === tid);
      if (t) for (const [k, v] of Object.entries(t.stats)) (stats as any)[k] = clamp((stats as any)[k] + (v as number), 5, 98);
    }
    const skeletons = (bg.skeleton ?? []).map((sk) => ({ id: uid(s, 'sk'), ...sk, exposed: false }));
    if (!cc.traits.includes('integre') && R.chance(0.6)) {
      const sk = R.pick(SKELETON_POOL);
      skeletons.push({ id: uid(s, 'sk'), ...sk, exposed: false });
    }
    const p = makePol(s, {
      id: uid(s, 'joueur'), name: cc.name, gender: cc.gender, age: cc.age, countryId: c.id, partyId: null, role: 'Fondateur·rice', background: bg.id,
      traits: cc.traits, ideo: { ...cc.ideo }, stats, notoriete: bg.noto, sympathie: 5, credibilite: bg.cred, segImage: { ...bg.seg }, skeletons, avatar: cc.avatar, real: false,
    });
    polId = p.id;
    if (ps.joinParty && s.parties[ps.joinParty]) {
      partyId = ps.joinParty;
      p.role = `Membre de ${s.parties[partyId].short}`;
    } else if (ps.newParty) {
      partyId = `${c.id}_joueur_${pid}`;
      const np: Party = {
        id: partyId, countryId: c.id, name: ps.newParty.name, short: ps.newParty.short, color: ps.newParty.color, ideo: { ...cc.ideo },
        members: 300, treasury: bg.money + 0.05, elus: 6, family: 'joueur', created: true, slogan: ps.newParty.slogan, program: ps.program ?? [], cohesion: 90, leaderId: polId,
      };
      s.parties[partyId] = np;
      c.parties.push(partyId);
      p.role = `Président·e de ${np.short}`;
    }
    p.partyId = partyId;
    if (ps.mode === 'nation') {
      // le joueur prend la tête du pays
      const old = s.pols[c.leaderId!];
      if (old) {
        old.role = 'Ancien dirigeant';
        if (c.hog === old.id) c.hog = undefined;
      }
      c.leaderId = p.id;
      c.leader = p.name;
      p.role = c.leaderTitle;
      p.notoriete = Math.max(p.notoriete, 75);
      if (!partyId) {
        p.partyId = c.parties[0] ?? null;
        partyId = p.partyId;
      }
    }
  }
  const me = s.pols[polId];
  me.playerId = pid;
  if (ps.mode === 'nation' && c.leaderId !== polId) {
    // un vrai politicien choisi en mode Nation devient chef de l'État
    const prev = s.pols[c.leaderId!];
    if (prev && prev.id !== polId) prev.role = 'Ancien dirigeant';
    c.leaderId = polId;
    c.leader = me.name;
    me.role = c.leaderTitle;
  }
  if (partyId && s.parties[partyId] && ps.program) s.parties[partyId].program = ps.program;
  const isTrait = (t: string) => me.traits.includes(t);
  const pl: Player = {
    id: pid,
    pseudo: ps.pseudo || (pid === 'p1' ? 'Joueur 1' : 'Joueur 2'),
    mode: ps.mode,
    countryId: c.id,
    polId,
    partyId,
    creneaux: 7,
    creneauxMax: isTrait('bosseur') ? 9 : 7,
    inbox: [],
    knowledge: {},
    objectives: [],
    flags: {},
    ready: false,
    staff: {
      dircom: genName(R, R.chance(0.5) ? 'F' : 'H', c.id === '250' ? 'France' : c.region),
      secretaire: genName(R, R.chance(0.6) ? 'F' : 'H', c.id === '250' ? 'France' : c.region),
      tresorier: genName(R, R.chance(0.4) ? 'F' : 'H', c.id === '250' ? 'France' : c.region),
      conseiller: genName(R, R.chance(0.5) ? 'F' : 'H', c.id === '250' ? 'France' : c.region),
    },
    log: [],
    score: 0,
  };
  makeObjectives(pl, s);
  const HOME: Record<string, string> = { lepen: '62', bardella: '93', melenchon: '13', philippe: '76', attal: '92', retailleau: '85', glucksmann: '75', lisnard: '06', zemmour: '75', tondelier: '62', roussel: '59', ciotti: '06', villepin: '75', dupont: '91', arthaud: '93', macron: '80', lecornu: '27', darmanin: '59', bayrou: '64', wauquiez: '43', bertrand: '02', ruffin: '80', faure: '77', hollande: '19', aliot: '66', payan: '13', gregoire: '75', delga: '31', panot: '94', bompard: '13' };
  if (c.id === '250') pl.home = HOME[polId] ?? R.pick(['75', '13', '69', '31', '33', '59', '44', '35', '67', '06', '34', '62', '76', '92', '93']);
  // Gouvernement si le joueur dirige un pays
  if (c.leaderId === polId) {
    if (c.id === '250') {
      s.govs['250'].headId = polId;
    } else {
      s.govs[c.id] = genericGov(s, c, polId);
    }
    pl.creneauxMax += 1;
  }
  // Si le joueur crée un candidat en France, il entre dans la course (avec un handicap réaliste)
  return pl;
}

export function welcome(s: GameState, pl: Player) {
  const me = s.pols[pl.polId];
  const c = s.countries[pl.countryId];
  const p = pl.partyId ? s.parties[pl.partyId] : null;
  const lines = c.id === '250' ? FR_CONTEXT.map((l) => '• ' + l).join('\n') : `• ${c.leaderTitle} : ${c.leader}\n• Régime : ${c.regime.replace('_', ' ')} · Démocratie ${c.democracy}/100\n${c.notes ? '• ' + c.notes : ''}`;
  sendMsg(s, pl, {
    from: pl.staff.conseiller, role: 'Conseiller·e spécial·e', kind: 'report',
    subject: `Bienvenue, ${me.name}`,
    body: `Nous sommes le dimanche 29 novembre 2026.\n\nVoici la situation :\n${lines}\n\n${pl.mode === 'nation' ? `Tu diriges ${c.name}. Ton gouvernement, ton Parlement, ta popularité : tout passe par toi. Attention au curseur démocratie.` : `Ton objectif : prendre le pouvoir${p ? ` avec ${p.name}` : ''}. Gère tes médias, tes réseaux, ton parti, tes parrainages… et tes casseroles.`}\n\nChaque semaine tu as ${pl.creneauxMax} créneaux d'agenda. Appuie sur « Continuer » pour faire avancer le temps : le jeu s'arrête dès qu'une décision t'attend.`,
  });
  sendMsg(s, pl, {
    from: pl.staff.secretaire, role: 'Secrétariat', kind: 'info',
    subject: 'Tes objectifs secrets',
    body: pl.objectives.map((o) => '☐ ' + o.label).join('\n') + '\n\nL\'autre joueur ne les voit pas.',
  });
}

export function createGame(seed: number, setups: PlayerSetup[]): GameState {
  const s: GameState = {
    v: 1, seed, rng: seed, day: 0, start: START_DATE, players: [], countries: {}, parties: {}, pols: {}, medias: {}, news: [], feed: [], scheduled: [], cooldowns: {},
    fr: { pres: { round1: 0, round2: 0, parrOpen: 0, parrClose: 0, listDay: 0, candidates: [], phase: 'precampagne' }, salience: I(1.25, 1.05, 1, 0.75, 0.7), mood: -25, debtCrisis: 0 },
    polls: [], govs: {}, elections: [], world: { oil: 118, growth: 2.6, tension: 70, hormuz: 85 }, chat: [], rel: {}, idc: 0, running: false,
  };
  useRng(s);
  buildWorld(s);
  const P = s.fr.pres;
  P.round1 = dayOf(s, FR_DATES.round1);
  P.round2 = dayOf(s, FR_DATES.round2);
  P.parrOpen = dayOf(s, FR_DATES.parrOpen);
  P.parrClose = dayOf(s, FR_DATES.parrClose);
  P.listDay = dayOf(s, FR_DATES.listDay);
  P.candidates = FR_CANDIDATES.map((c) => ({ polId: c.pol, partyId: c.party, status: c.status, bias: 0, momentum: 0, parrainages: 0, promesses: c.promesses, validated: false }));
  const targets = Object.fromEntries(FR_CANDIDATES.map((c) => [c.pol, c.poll]));
  calibrate(s, P.candidates, targets);
  s.govs['250'] = frenchGov(s);

  setups.forEach((ps, i) => addPlayer(s, ps, i === 0 ? 'p1' : 'p2'));

  // Sondages déjà publiés avant le début de la partie
  for (const d of [-21, -14, -7, -3]) {
    s.day = d;
    publishPoll(s);
  }
  s.day = 0;
  saveRng(s);
  return s;
}

/** Ajoute un joueur (utilisé aussi quand le 2e joueur rejoint une partie en cours de création). */
export function addPlayer(s: GameState, ps: PlayerSetup, pid: 'p1' | 'p2') {
  useRng(s);
  const pl = setupPlayer(s, ps, pid);
  s.players.push(pl);
  const me = s.pols[pl.polId];
  // un perso créé en France en mode carrière devient un candidat potentiel (non déclaré)
  if (pl.countryId === '250' && !s.fr.pres.candidates.find((c) => c.polId === me.id)) {
    const small = s.fr.pres.candidates.filter((c) => ['philippot', 'dupont', 'arthaud'].includes(c.polId));
    const bias = small.length ? small.reduce((a, c) => a + c.bias, 0) / small.length - 0.6 : -2;
    s.fr.pres.candidates.push({ polId: me.id, partyId: pl.partyId ?? '', status: 'retire', bias, momentum: 0, parrainages: 0, promesses: 0, validated: false });
    if (me.real) {
      const c = s.fr.pres.candidates.find((x) => x.polId === me.id)!;
      c.bias = -1.2;
    }
  }
  welcome(s, pl);
  saveRng(s);
  return pl;
}

export const segmentName = (id: string) => SEGMENTS.find((x) => x.id === id)?.name ?? id;
