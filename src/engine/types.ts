// Toutes les données d'une partie. Tout est du JSON pur : on peut le sauvegarder et l'envoyer à l'autre joueur.

export type AxisKey = 'eco' | 'auth' | 'souv' | 'soc' | 'env';
/** -100..100 sur chaque axe.
 * eco : -100 = étatisme / redistribution, +100 = libéralisme
 * auth : -100 = libertaire, +100 = autorité / ordre
 * souv : -100 = européiste / mondialiste, +100 = souverainiste / nationaliste
 * soc : -100 = progressiste, +100 = conservateur
 * env : -100 = productiviste, +100 = écologiste */
export type Ideo = Record<AxisKey, number>;

export type Regime =
  | 'presidentiel'
  | 'semi_presidentiel'
  | 'parlementaire'
  | 'monarchie_parlementaire'
  | 'monarchie_absolue'
  | 'parti_unique'
  | 'junte'
  | 'theocratie'
  | 'collegial';

export interface Stats {
  charisme: number;
  eloquence: number;
  competence: number;
  integrite: number;
  ambition: number;
  loyaute: number;
  imprevisibilite: number;
  reseau: number;
}

export interface Skeleton {
  id: string;
  kind: string;
  label: string;
  severity: number; // 1..5
  exposed: boolean;
}

export interface Avatar {
  skin: number;
  hair: number;
  hairColor: number;
  face: number;
  glasses: boolean;
  beard: boolean;
  suit: number;
  // V2 : apparence détaillée et style vestimentaire
  hairStyle?: string;
  glassesStyle?: string;
  beardStyle?: string;
  outfit?: string;
  tie?: number; // -1 = pas de cravate
  pin?: string;
  watch?: string;
  outfitSince?: number; // jour du dernier changement de tenue
  // V4.2 : visage plus détaillé (3D et portraits)
  age?: number; // pour les rides et le cou
  eyeColor?: number; // EYE_COLORS
  brows?: number; // 0 fins, 1 normaux, 2 épais
  build?: number; // 0 mince, 1 moyenne, 2 forte
  look?: number; // version de l'apparence réelle appliquée (personnalités réelles)
  // traits du visage (0 petit / 1 normal / 2 grand)
  nose?: number; // 0 petit, 1 normal, 2 long, 3 large
  eyeSize?: number;
  lips?: number;
  smile?: number; // 0 neutre, 1 léger, 2 grand sourire
  cheeks?: number; // 0 creuses, 1 normales, 2 pleines
  chin?: number;
  ears?: number;
  browArch?: number; // 0 droits, 1 arqués, 2 froncés
  temples?: number; // tempes grises (0 à 1)
  hairVolume?: number; // 0 plaqués, 1 normal, 2 volumineux
  // détails de la tenue
  shirt?: number; // SHIRT_COLORS
  tiePattern?: string; // uni, rayures, pois
  pocket?: boolean; // pochette
  bijou?: string; // aucun, chaine, perles
  headwear?: string; // turban, keffieh, toque (dirigeants étrangers)
}

export interface Politician {
  id: string;
  name: string;
  gender: 'H' | 'F';
  age: number;
  countryId: string;
  partyId: string | null;
  role: string;
  background: string;
  traits: string[];
  ideo: Ideo;
  stats: Stats;
  notoriete: number; // 0..100
  sympathie: number; // -100..100 (solde de bonnes opinions)
  credibilite: number; // 0..100 (stature)
  segImage: Record<string, number>; // bonus/malus par catégorie d'électeurs
  skeletons: Skeleton[];
  real: boolean;
  alive: boolean;
  avatar: Avatar;
  mandates: string[];
  playerId?: string;
  fatigue: number; // 0..100
}

export interface Party {
  currents?: { id: string; name: string; leaderId?: string; weight: number; mood: number; ideo: Partial<Ideo> }[]; // E-01
  congressDay?: number; // E-02
  id: string;
  countryId: string;
  name: string;
  short: string;
  color: string;
  leaderId?: string;
  ideo: Ideo;
  members: number;
  treasury: number; // millions d'euros
  elus: number; // réseau d'élus (signatures possibles, relais locaux)
  family: string;
  created?: boolean;
  slogan?: string;
  program?: string[]; // ids de mesures
  cohesion: number; // 0..100 (unité interne)
}

export interface ChamberGroup {
  id: string;
  name: string;
  short: string;
  color: string;
  seats: number;
  ideo: Ideo;
  partyIds: string[];
  pres?: string;
}

export interface Chamber {
  id: string;
  name: string;
  seats: number;
  groups: ChamberGroup[];
}

export interface Country {
  id: string; // code ISO numérique (comme world-atlas)
  a2: string;
  name: string;
  region: string;
  pop: number; // millions
  gdp: number; // milliards $
  growth: number; // %
  unemployment: number; // %
  inflation: number; // %
  debt: number; // % PIB
  deficit: number; // % PIB
  regime: Regime;
  democracy: number; // 0..100
  stability: number; // 0..100
  approval: number; // 0..100 popularité du dirigeant
  leader: string;
  leaderTitle: string;
  leaderId?: string;
  hog?: string; // chef du gouvernement
  parties: string[];
  medias: string[];
  chambers: Chamber[];
  nextElection?: string;
  electionType?: string;
  detailed: boolean;
  atWar: string[];
  military: number; // 0..100
  tech: number; // 0..100
  oil: number; // 0..100 (poids pétrolier)
  bloc: string; // UE, OTAN, BRICS...
  notes?: string;
}

export interface Media {
  id: string;
  countryId: string;
  name: string;
  kind: 'tv' | 'radio' | 'presse' | 'web';
  ideo: Partial<Ideo>;
  reach: number; // 0..100
  audience: Record<string, number>; // poids par segment
  owner?: string;
  credibility: number; // 0..100
  tone: 'serieux' | 'populaire' | 'divertissement' | 'investigation' | 'jeune';
  shows?: string[];
}

export interface Choice {
  id: string;
  label: string;
  desc?: string;
  tag?: string; // étiquette idéologique / style
  cost?: number; // créneaux d'agenda
  money?: number; // M€
  color?: string;
}

export interface Message {
  id: string;
  day: number;
  from: string;
  role: string;
  subject: string;
  body: string;
  kind: 'event' | 'info' | 'poll' | 'interview' | 'debate' | 'election' | 'social' | 'chat' | 'report' | 'law' | 'nego' | 'hours' | 'elysee';
  choices?: Choice[];
  resolved?: string; // id du choix ou 'auto'
  outcome?: string;
  urgent?: boolean;
  read?: boolean;
  expires?: number; // jour
  ref?: { tpl: string; p: Record<string, any> };
}

export interface NewsItem {
  id: string;
  day: number;
  countryId: string;
  media?: string;
  title: string;
  cat: string;
  tone?: 'pos' | 'neg' | 'neu';
}

export interface SocialPost {
  id: string;
  day: number;
  author: string;
  handle: string;
  platform: string;
  text: string;
  likes: number;
  color?: string;
  mine?: boolean;
}

export interface Scheduled {
  day: number;
  tpl: string;
  p: Record<string, any>;
  playerId?: string;
}

export interface Candidacy {
  polId: string;
  partyId: string;
  status: 'declare' | 'pressenti' | 'retire';
  bias: number;
  momentum: number;
  parrainages: number;
  promesses: number;
  validated: boolean;
  ideoShift?: Ideo;
  depts?: number; // départements couverts par les parrainages (règle des 30)
  spent?: number; // dépenses de campagne déclarées (M€)
  hidden?: number; // dépenses cachées (factures arrangées)
  arcom?: number; // minutes de temps de parole depuis la liste officielle
  enthusiasm?: number; // 0..100 enthousiasme de la base
}

export interface PollEntry {
  day: number;
  institute: string;
  kind: 'T1' | 'T2';
  scores: Record<string, number>; // polId -> %
  n: number;
}

export interface ElectionResult {
  day: number;
  countryId: string;
  type: string;
  title: string;
  round?: number;
  results: { id: string; name: string; color: string; pct: number; seats?: number }[];
  turnout: number;
  winner: string;
  map?: Record<string, string>; // département -> couleur du gagnant
}

export interface Minister {
  portfolio: string;
  polId: string;
}

export interface LawState {
  id: string; // modèle
  uid: string;
  status: 'projet' | 'adoptee' | 'rejetee' | 'censuree' | 'retiree';
  day: number;
  param?: number;
  votes?: { pour: number; contre: number; abst: number; byGroup: Record<string, 'pour' | 'contre' | 'abst'> };
  via493?: boolean;
}

export interface Taxes {
  tva: number; // taux normal (%)
  ir: number; // variation du barème de l'impôt sur le revenu (%)
  is: number; // impôt sur les sociétés (%)
  csg: number; // CSG (%)
  fonciere: number; // variation de la taxe foncière (%)
  succession: number; // variation des droits de succession (%)
}

export interface Budget {
  taxes?: Taxes;
  niches?: Record<string, boolean>; // niches fiscales supprimées (2A-32)
  fraude?: number; // contrôleurs du fisc en plus, 0 à 3 (2A-33)
  livretA?: number; // taux du Livret A (2L-03)
  impots: number; // -10..10 (variation de pression fiscale)
  social: number;
  education: number;
  sante: number;
  defense: number;
  securite: number;
  ecologie: number;
}

export interface Government {
  countryId: string;
  headId: string;
  pmId?: string;
  ministers: Minister[];
  laws: LawState[];
  budget: Budget;
  since: number;
  termEnd?: number;
  usedArt16?: boolean;
  history: { day: number; approval: number; democracy: number }[];
  mods?: { growth: number; unemployment: number; deficit: number; tension: number };
  lastDissolution?: number;
  graceUntil?: number; // état de grâce
  used493Session?: number; // session parlementaire où le 49.3 hors budget a servi
}

export interface Objective {
  id: string;
  label: string;
  done: boolean;
  failed?: boolean;
}

export interface Player {
  id: 'p1' | 'p2';
  pseudo: string;
  mode: 'carriere' | 'nation';
  countryId: string;
  polId: string;
  partyId: string | null;
  creneaux: number;
  creneauxMax: number;
  inbox: Message[];
  knowledge: Record<string, number>;
  objectives: Objective[];
  flags: Record<string, number>;
  ready: boolean;
  gameOver?: { reason: string; day: number };
  staff: { dircom: string; secretaire: string; tresorier: string; conseiller: string };
  log: { day: number; text: string }[];
  lastAct?: { day: number; id: string }; // sa dernière activité d'agenda (l'autre joueur voit les activités publiques)
  where?: { label: string; t: number }; // l'écran où il est en ce moment (partie à deux sur deux appareils)
  score: number;
  secrets?: Secret[];
  followers?: Record<string, number>;
  partyConfidence?: number;
  /** daily : une activité par jour et une pause chaque matin pour la choisir (par défaut : oui en solo) */
  alerts?: { polls: boolean; infos: boolean; unes: boolean; daily?: boolean };
  hackUntil?: number;
  home?: string; // département d'attache (circonscription)
  ally?: string; // parti allié pour les désistements
  staffV3?: StaffMember[];
  strategy?: { ligne: string; ton: string; cible: string };
  mandatsLocaux?: string[];
  pp?: { quote: string; day: number; good: boolean };
  snap?: { day: number; seg: Record<string, number>; total: number; approval: number };
  // ---------- V4 (tome 2) ----------
  role?: RoleId;
  /** 2B-03 à 2B-14 : l'état du métier (jauges, clients, dossiers, loi poussée…) */
  roleState?: { id: RoleId; target?: string; label?: string; k: Record<string, number>; since: number; clients?: string[]; cases?: Record<string, number>; push?: string; block?: string };
  mentorId?: string; // parrain de carrière (2D-13)
  rel?: Record<string, number>; // relation avec chaque personnalité, de −100 à +100 (2D-01)
  relLog?: { day: number; polId: string; d: number; why: string }[];
  grudges?: Record<string, { v: number; why: string; day: number }>; // rancunes (2D-04)
  favors?: Record<string, number>; // > 0 : on te doit un service ; < 0 : tu dois un service (2D-02)
  sms?: { id: string; day: number; from: string; text: string; read?: boolean; tone?: 'pos' | 'neg' | 'neu' }[]; // 2D-10
  hist?: { day: number; noto: number; symp: number; cred: number; poll?: number; approval?: number }[]; // T-05
  achievements?: Record<string, number>; // W-13
  lobbies?: Record<string, number>; // relation avec les groupes d'intérêt (2C-01)
  visits?: Record<string, number>; // départements visités (2A-37)
  minister?: { portfolio: string; since: number; goal: string; score: number }; // C-13
  journalist?: { media: string; audience: number; trust: number; scoops: number; leads: Record<string, number>; prize?: number }; // 2B-01
  lastSeen?: { day: number; poll: number; approval: number; noto: number; symp: number };
  meetingWeek?: number; // réunion d'équipe du lundi (2A-16)
  quotes?: { day: number; text: string; by: string }[]; // musée des petites phrases (2A-42)
  stats2?: Record<string, number>; // statistiques de carrière (2K-06)
  prologue?: { step: number; log: string[]; done?: boolean }; // 2B-16
  positions?: Record<string, { stance: string; day: number }>; // ce que tu as déjà dit sur chaque thème (ton profil se construit ainsi)
  askedQ?: string[]; // questions d'interview déjà posées (pour ne pas les répéter)
  elysee?: Elysee; // le mode Élysée, quand on est président·e de la République
  matignon?: { since: number; presId: string; conseils: number; duo?: boolean }; // Premier ministre joueur (cohabitation, ou même camp : duo)
  transition?: Transition; // les 11 jours entre la victoire et la passation
}

/** Le mode Élysée : tout ce qui change quand on devient président·e (voir engine/elysee.ts). */
export interface Elysee {
  stage: 'investiture' | 'feuille' | 'ok' | 'fini';
  since: number; // début du mandat
  capital: number; // capital politique, 0 à 100
  usure: number; // usure du pouvoir, 0 à 100 (abaisse le plafond de popularité)
  ambiance: number; // ambiance autour de la table du Conseil, 1 à 5
  pmTrust: number; // confiance Élysée-Matignon, 0 à 100
  priorities: string[]; // la feuille de route des 100 jours
  done: string[]; // objectifs atteints ('priorité:index')
  decrets: string[];
  acts: Record<string, number>;
  conseilThemes: string[];
  nominations: string[];
  dilemmes: Record<string, number>;
  start: { pa: number; tension: number; cred: number; approval: number; unemp: number; growth: number; deficit: number; seg: Record<string, number>; lobbies: Record<string, number> };
  conseils: number;
  dates: { day: number; text: string }[];
  sortant?: string;
  surpriseId?: string;
  cap?: { theme: string; until: number };
  renvois?: { month: number; n: number };
  pendingDil?: { id: string; day: number };
  lastConseil?: { day: number; lines: string[] };
  held?: Message[];
  bilan100?: boolean;
  finRegne?: boolean;
  ended?: number;
  pmSince?: number;
  // ---------- Élysée 2 : le temps long ----------
  poids?: number; // le poids de la France dans le monde, 0 à 100
  senat?: number; // la relation avec le Sénat, 0 à 100
  capAn?: { theme: string; until: number }; // le thème de l'année (vœux) ou de la rentrée
  vacances?: number; // en vacances jusqu'à ce jour
  rdv?: Record<string, number>; // rendez-vous de l'année déjà tenus (id → jour)
  hommage?: number; // un hommage national aux Invalides est prévu ce jour-là
  etiquette?: { id: string; texte: string; day: number }; // « le mot qui colle » (bilan d'un an)
  crise?: CriseState; // la crise en cours
  crises?: { id: string; day: number; note: string; niveau: number }[]; // les crises passées et leur note
  lastCrisis?: number;
  cohab?: { pmId: string; since: number; player?: string }; // la cohabitation
  lastLeg?: number; // dernières législatives déjà traitées
  renvoisTotal?: number;
  // ---------- Élysée 3 : tout le reste du mode Élysée ----------
  groupes?: Record<string, { humeur: number; quitte?: boolean }>; // l'humeur de chaque groupe de la majorité
  promesses?: { gid: string; id: string; day: number }[]; // promesses faites au petit-déjeuner du mardi
  expo?: number; // l'exposition de la parole présidentielle, 0 à 100
  usureGouv?: number; // l'usure du gouvernement, 0 à 100
  defense?: { moral: number; menace: number; opex?: { id: string; start: number; end: number }; conseils: number[]; succes: number; lpm?: boolean; cemDemission?: boolean };
  affaire?: { id: string; nom: string; polId?: string; pf?: string; start: number; grav: number; defendu?: number };
  affaires?: { id: string; day: number; choix: string }[];
  cabinet?: { role: string; name: string; comp: number; loy: number; disc: number; risque: number }[];
  streak?: Record<string, number>; // arbitrages perdus d'affilée par ministère
  gagnes?: Record<string, number>; // arbitrages gagnés par ministère
  nouveaute?: number; // effet nouveauté d'un nouveau Premier ministre, jusqu'à ce jour
  ombre?: number; // jours où le Premier ministre est plus populaire que toi
  censures?: number; // motions de censure survécues
  sommetsOk?: number; // sommets européens réussis
  remaniements?: number;
  n493?: number;
  last493?: number;
  pmChanges?: number;
  medailles?: Record<string, number>;
  minApproval?: number;
  reelection?: 'representer' | 'dauphin' | 'partir';
  dauphin?: string;
  annonce?: number;
  moisLog?: { day: number; text: string; score: number }[];
  barometre?: { day: number; conf: number; seg: Record<string, number> }[];
  dossierCrise?: { id: string; day: number };
  portrait?: string;
  lastMotion?: number;
  parlementBonus?: number;
  oppositionUnie?: boolean;
  tests?: string[]; // élections intermédiaires déjà jugées
  prioStart?: number; // début de la feuille de route en cours (relance de mi-mandat)
  bas?: number; // jours sous 15 % de popularité avec un capital à zéro
  histBonus?: Record<string, number>;
  finale?: { day: number; why: string };
}

/** La transition entre la victoire et la passation (engine/transition.ts). */
export interface Transition {
  capital: number;
  grace: number;
  prep: number;
  repos?: boolean;
  groupes?: boolean;
  sg?: string;
  consult?: string[];
  dossiers?: { id: string; garder: boolean; day: number }[];
  done?: boolean;
}

/** Une crise en cours (engine/crises.ts). */
export interface CriseState {
  id: string;
  start: number;
  next: number; // la prochaine phase à jouer
  niveau: number;
  rises: number; // combien de fois la crise est montée d'un cran
  pts: Record<string, number>; // r rapidité, p présence, j justesse, s résultat
  log: string[];
  vars?: Record<string, string>;
  wait?: string; // le message en attente
}

/** Une grande réforme sur son chemin de 9 étapes (engine/reformes.ts). */
export interface Reforme {
  uid: string;
  id: string;
  by: string; // le joueur qui la porte, ou 'ia' (le Premier ministre de cohabitation non joueur)
  start: number;
  etape: number;
  until: number; // fin de l'étape en cours
  conc: number; // semaines de concertation
  k: number; // la force du texte (il s'édulcore au fil des étapes)
  cc: number; // risque de censure partielle
  status: 'encours' | 'faite' | 'retiree' | 'rejetee' | 'censuree';
  ordo?: boolean; // par ordonnances
  greve?: boolean;
  senatRej?: boolean;
  saisi?: boolean; // le Conseil constitutionnel est saisi
  reserves?: boolean; // le président (cohabitation) a exprimé des réserves
  wait?: string; // la décision attendue (message)
  reelDay?: number; // jour des effets réels
  reelDone?: boolean;
  votes?: { pour: number; contre: number };
  log: { day: number; text: string }[];
}

/** Les métiers jouables (2B). */
export type RoleId = 'politique' | 'journaliste' | 'directeur' | 'conseiller_ombre' | 'syndicaliste' | 'patron_presse' | 'lobbyiste' | 'juge' | 'elu_local' | 'mouvement' | 'prefet' | 'commission';

export interface Pact {
  id: string;
  from: string; // id du joueur qui propose
  to: string;
  clauses: string[];
  day: number;
  until: number;
  status: 'propose' | 'actif' | 'trahi' | 'expire' | 'refuse';
  secret?: boolean; // 2A-36
  breaker?: string;
}

export interface StaffMember {
  id: string;
  role: string;
  name: string;
  talent: number;
  loyalty: number;
  discretion: number;
  network: number;
  salary: number; // k€ par mois
}

export interface Accomplice {
  name: string;
  role: string;
  loyalty: number;
}

export interface Secret {
  id: string;
  kind: string;
  label: string;
  level: number; // 1 polémique … 5 prison
  day: number;
  accomplices: Accomplice[];
  stage: 'cache' | 'article' | 'enquete' | 'proces' | 'clos';
  next?: number; // jour de la prochaine étape judiciaire
  denied?: boolean;
  outcome?: string;
  /** zone grise : pas illégal, mais coûteux pour l'image si ça sort (2N-19) */
  gris?: boolean;
}

export interface Une {
  media: string;
  title: string;
  about?: string; // politicien concerné
}

export interface ChatMsg {
  day: number;
  from: string;
  text: string;
  t: number;
}

export interface Presidentielle {
  round1: number;
  round2: number;
  parrOpen: number;
  parrClose: number;
  listDay: number;
  candidates: Candidacy[];
  phase: 'precampagne' | 'parrainages' | 'campagne' | 'entre2' | 'fini';
  finalists?: string[];
  winner?: string;
  r1?: Record<string, number>;
  r2?: Record<string, number>;
  year?: number;
  debates?: number[];
  debatT2?: number;
  /** les débats en plus (débats à thème, face-à-face d'entre-deux-tours, défis acceptés) */
  debatsPlus?: { day: number; format: string; kind: 'multi' | 'duel'; a?: string; b?: string }[];
  passation?: number;
}

export interface FranceState {
  pres: Presidentielle;
  salience: Ideo;
  mood: number; // -100..100 humeur du pays
  debtCrisis: number;
  lastLeg?: number; // jour des dernières législatives
  legBonus?: Record<string, number>; // la campagne des législatives menée depuis l'Élysée
  topics?: Record<string, number>; // importance des sujets 0..100 (B-11)
  /** la primaire de la droite et du centre (engine/primaire.ts) */
  primaire?: unknown;
}

export interface GameState {
  v: number;
  /** l'identifiant de la partie dans « Mes parties » (une sauvegarde par partie) */
  saveId?: string;
  /** partie à deux en réseau : le salon à rouvrir quand on la reprend depuis « Mes parties » */
  salon?: { code: string; kind: 'peer' | 'ws' };
  seed: number;
  rng: number;
  day: number; // jour 0 = date de départ
  start: string; // ISO
  players: Player[];
  countries: Record<string, Country>;
  parties: Record<string, Party>;
  pols: Record<string, Politician>;
  medias: Record<string, Media>;
  news: NewsItem[];
  feed: SocialPost[];
  scheduled: Scheduled[];
  cooldowns: Record<string, number>;
  fr: FranceState;
  polls: PollEntry[];
  govs: Record<string, Government>;
  elections: ElectionResult[];
  world: { oil: number; growth: number; tension: number; hormuz: number };
  chat: ChatMsg[];
  rel: Record<string, number>; // relations entre pays 'a|b' -> -100..100
  unes?: { day: number; items: Une[] }[];
  reformes?: Reforme[]; // les grandes réformes du mode Élysée
  qag?: { week: number; angle?: string; rep?: string; done?: boolean }; // questions au gouvernement entre les deux joueurs
  sommet2?: { id: string; day: number; choix?: string }; // le choix de l'autre président à un sommet
  testElections?: { id: string; day: number; nom: string; engage?: number }[];
  delayed?: { day: number; countryId: string; label: string; fx: { growth?: number; unemployment?: number; deficit?: number; approval?: number } }[];
  pacts?: Pact[];
  pvp?: Record<string, Record<string, any>>;
  packEvents?: any[];
  packs?: string[];
  // ---------- V4 (tome 2) ----------
  difficulty?: 'facile' | 'normal' | 'difficile' | 'realiste';
  pace?: number; // 2E-14 : 0.6 souffler … 1.5 plus de décisions
  director?: { lastCrisis: number; crises: number };
  rates?: Record<string, number>; // taux d'emprunt à 10 ans par pays (A-29)
  wars?: { a: string; b: string; intensity: number; phase: 'guerre' | 'treve' | 'paix'; since: number }[]; // Q-25
  movements?: { id: string; name: string; strength: number; since: number }[]; // 2G-02
  aiSecrets?: Record<string, { label: string; level: number; day: number; known?: string[] }>; // 2A-09
  projects?: { id: string; name: string; start: number; end: number; cost: number; budget: number; owner: string; done?: boolean; countryId: string }[]; // 2L-04
  draft?: { pool: { kind: 'staff' | 'allie' | 'region'; id: string; label: string; data?: any }[]; picks: Record<string, string[]>; turn: string; round: number; done?: boolean }; // 2P-01
  traitor?: { playerId: string; from: number; to: number; done?: boolean; accused?: string }; // 2P-02
  aiGovDay?: number; // 2J-01
  elections2?: { euro2029?: boolean; muni2032?: boolean };
  quotesAll?: { day: number; text: string; by: string }[];
  budgetLate?: number;
  priceIdx?: number; // indice des prix depuis le 29/11/2026 (2L-01)
  gameOptions?: { difficulty?: string; random?: boolean; draft?: boolean; traitor?: boolean; handicap?: 'p1' | 'p2' | ''; coop?: boolean; applied?: Record<string, boolean> };
  front?: number; // force du front républicain (s'use avec le temps)
  idc: number;
  running: boolean;
}

export type Action =
  | { t: 'choose'; msgId: string; choice: string }
  | { t: 'read'; msgId: string }
  | { t: 'interview'; mediaId: string; answers: string[]; qids: string[]; perf?: number[] }
  | { t: 'social'; platform: string; theme: string; stance: string; tone: string }
  | { t: 'act'; act: string; target?: string; extra?: any }
  | { t: 'law'; lawId: string; use493?: boolean; param?: number; deals?: Record<string, string> }
  | { t: 'budget'; budget: any }
  | { t: 'appoint'; portfolio: string; polId: string }
  | { t: 'debate'; rivalId: string; picks: { stance: string; tactic: string }[]; themes: string[]; opening?: string; closing?: string; perf?: number[]; punch?: number; interrupts?: string[] }
  | { t: 'ready'; ready: boolean }
  | { t: 'chat'; text: string }
  | { t: 'where'; label: string }
  | { t: 'debate_skip' }
  | { t: 'elysee'; step: 'investiture' | 'feuille' | 'conseil' | 'renvoi' | 'lu' | 'rdv' | 'crise' | 'pmchoix' | 'dissoudre' | 'transition' | 'portrait' | 'remaniement' | 'demission' | 'motion' | 'contre_budget'; msgId: string; data?: any }
  | { t: 'reforme'; id: string; conc: number; ordo?: boolean }
  | { t: 'matignon'; step: 'conseil'; msgId: string; data?: any }
  | { t: 'program'; measure: string; add: boolean }
  | { t: 'style'; avatar: Avatar }
  | { t: 'alerts'; alerts: { polls: boolean; infos: boolean; unes: boolean; daily?: boolean } }
  | { t: 'inter'; op: 'soutien' | 'visite' | 'conseils' | 'alliance' | 'argent' | 'pret_ue' | 'collecte' | 'offre'; polId?: string; id?: string }
  | { t: 'primaire'; op: 'lancer' | 'parler' | 'condition' | 'debat'; format?: 'ouverte' | 'fermee'; polId?: string; arg?: string; accept?: boolean; n?: number; answers?: string[]; perf?: number[] }
  | { t: 'strategy'; strategy: { ligne: string; ton: string; cible: string } }
  | { t: 'pack'; pack: any }
  | { t: 'pacte'; clauses: string[]; days: number; secret?: boolean }
  | { t: 'staff'; hire?: string; fire?: string }
  | { t: 'nego'; msgId: string; offer: number; tactic: string }
  | { t: 'draft'; pick: string }
  | { t: 'dauphin'; polId: string }
  | { t: 'reconversion'; media: string; role?: RoleId; target?: string }
  | { t: 'role'; act: string; target?: string }
  | { t: 'prologue'; choice: string }
  | { t: 'pace'; pace: number }
  | { t: 'seen' }
  | { t: 'hours'; msgId: string; choice: string }
  | { t: 'redemption' }
  | { t: 'memoires'; choice: 'comptes' | 'secrets' | 'digne' };
