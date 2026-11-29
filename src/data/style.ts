// STYLE ET APPARENCE — chaque choix vestimentaire a un effet sur ton image (idée U-14 + demande du joueur).
// Fichier de données : ajoute ou modifie des tenues ici, le jeu les prend en compte tout seul.

export interface Outfit {
  id: string;
  name: string;
  desc: string;
  tie: boolean; // peut porter une cravate
  seg: Record<string, number>; // image auprès des catégories d'électeurs
  cred: number; // crédibilité
  stature: number; // stature présidentielle
  words: string[]; // mots que les Français associent à ce style
  fits: string[]; // situations où la tenue est un atout
  clash: string[]; // situations où elle est un handicap
  colors: string[]; // couleurs possibles
}

export const SITUATIONS: Record<string, string> = {
  tv: 'plateau télé',
  sommet: 'sommet international',
  gala: 'soirée de gala',
  hemicycle: 'hémicycle',
  meeting: 'meeting',
  terrain: 'déplacement de terrain',
  agri: 'Salon de l\'Agriculture',
  usine: 'visite d\'usine',
  jeunes: 'public jeune',
  crise: 'gestion de crise',
  stade: 'stade',
};

export const OUTFITS: Outfit[] = [
  { id: 'costume', name: 'Costume-cravate', desc: 'Le classique. Sérieux, présidentiel, un peu raide.', tie: true, seg: { retraites: 3, cadres: 2, artisans: 1, jeunes: -2, ouvriers: -1 }, cred: 4, stature: 7, words: ['sérieux', 'classique'], fits: ['tv', 'sommet', 'gala', 'hemicycle', 'crise'], clash: ['agri', 'usine', 'stade'], colors: ['#1e2a44', '#2b2f36', '#3a3f4a', '#1f3a5f', '#4a3b2a', '#111318', '#2f56a6'] },
  { id: 'costume_ouvert', name: 'Costume sans cravate', desc: 'Moderne et détendu, le look « nouvelle génération ».', tie: false, seg: { cadres: 3, intermediaires: 2, jeunes: 1, retraites: -1 }, cred: 2, stature: 4, words: ['moderne'], fits: ['tv', 'meeting', 'gala'], clash: [], colors: ['#1e2a44', '#2b2f36', '#3a3f4a', '#1f3a5f', '#5b6472', '#2d4a3e'] },
  { id: 'tailleur', name: 'Tailleur ajusté', desc: 'Élégance stricte, très « femme ou homme d\'État ».', tie: false, seg: { cadres: 2, retraites: 2, intermediaires: 1, ouvriers: -1 }, cred: 3, stature: 6, words: ['élégant'], fits: ['tv', 'sommet', 'gala', 'hemicycle'], clash: ['usine', 'agri'], colors: ['#1e2a44', '#7a1f2b', '#f2efe9', '#2b2f36', '#3b4f7a', '#5c4033', '#111318', '#e8c4cf', '#b07a45', '#b3262e', '#6b7280', '#2d6a4f', '#2f56a6', '#5b2a6e'] },
  { id: 'veste_jean', name: 'Veste et jean', desc: 'Décontracté, proche des gens. Pas toujours pris au sérieux.', tie: false, seg: { jeunes: 3, employes: 2, intermediaires: 1, retraites: -2 }, cred: -1, stature: -2, words: ['décontracté', 'proche des gens'], fits: ['meeting', 'terrain', 'jeunes', 'stade'], clash: ['sommet', 'gala'], colors: ['#1f3a5f', '#4a3b2a', '#2b2f36', '#5b4a36', '#3c4a5c', '#6b2d2d'] },
  { id: 'col_roule', name: 'Col roulé', desc: 'Le look intello, prof de philo ou patron de la tech.', tie: false, seg: { intermediaires: 2, cadres: 2, jeunes: 1, ouvriers: -1 }, cred: 1, stature: 1, words: ['intello'], fits: ['tv', 'jeunes'], clash: ['agri'], colors: ['#111318', '#2b2f36', '#4a3b2a', '#1f3a5f', '#7a1f2b', '#e8e2d6'] },
  { id: 'terrain', name: 'Tenue de terrain', desc: 'Parka, chemise retroussée, chaussures de marche. On te voit sur le terrain.', tie: false, seg: { agriculteurs: 3, ouvriers: 2, artisans: 1, cadres: -1 }, cred: 0, stature: -1, words: ['proche du terrain'], fits: ['agri', 'usine', 'terrain', 'crise', 'stade'], clash: ['gala', 'sommet'], colors: ['#3e4a2f', '#5a4a32', '#2f3e4a', '#6b5a3e', '#29343f', '#4a2f2f'] },
  { id: 'bleu_travail', name: 'Bleu de travail', desc: 'L\'uniforme ouvrier. Très fort à l\'usine… ou démago ?', tie: false, seg: { ouvriers: 4, employes: 1, precaires: 1, cadres: -3, retraites: -1 }, cred: -2, stature: -4, words: ['populaire', 'démago'], fits: ['usine', 'terrain'], clash: ['tv', 'sommet', 'gala', 'hemicycle'], colors: ['#2a4f8f', '#1f3a6b', '#3a5f9f', '#2d4a3e', '#5a5f6b', '#8a3b1f'] },
  { id: 'streetwear', name: 'Sweat et baskets', desc: 'Le style des jeunes. Adoré sur TikTok, détesté à l\'Assemblée.', tie: false, seg: { jeunes: 5, precaires: 1, retraites: -4, cadres: -2, artisans: -1 }, cred: -5, stature: -7, words: ['jeune', 'pas sérieux'], fits: ['jeunes', 'stade'], clash: ['sommet', 'gala', 'tv', 'hemicycle', 'crise'], colors: ['#111318', '#5b6472', '#7a1f2b', '#2a4f8f', '#e8e2d6', '#3e4a2f'] },
  { id: 'doudoune', name: 'Doudoune sans manches', desc: 'Le look « start-up nation ». Les patrons adorent, les ouvriers beaucoup moins.', tie: false, seg: { cadres: 2, artisans: 2, ouvriers: -2, precaires: -2 }, cred: 1, stature: 0, words: ['start-up nation', 'déconnecté'], fits: ['meeting', 'terrain'], clash: ['usine', 'gala'], colors: ['#111318', '#1e2a44', '#5b6472', '#3e4a2f', '#7a1f2b', '#c9a227'] },
  { id: 'col_mao', name: 'Veste col Mao', desc: 'Veste fermée à col droit, sans cravate. Sobre, un peu à part.', tie: false, seg: { intermediaires: 1, ouvriers: 1, cadres: 1, retraites: -1 }, cred: 2, stature: 3, words: ['singulier', 'sobre'], fits: ['tv', 'meeting', 'sommet'], clash: ['stade'], colors: ['#1b1f27', '#2b2f36', '#1e2a44', '#3a3f4a', '#4a3b2a', '#d9cfbd'] },
  { id: 'pull_chemise', name: 'Pull sur chemise', desc: 'Un pull fin sur une chemise (avec ou sans cravate). Sérieux mais proche.', tie: true, seg: { intermediaires: 2, employes: 1, cadres: 1, retraites: 1 }, cred: 2, stature: 2, words: ['gendre idéal', 'sérieux'], fits: ['tv', 'meeting', 'terrain', 'jeunes'], clash: ['gala'], colors: ['#1e2a44', '#2b2f36', '#4a3b2a', '#5b6472', '#7a1f2b', '#2d4a3e'] },
  { id: 'chemise', name: 'Chemise sans veste', desc: 'Manches de chemise, col ouvert : on retrousse ses manches.', tie: false, seg: { ouvriers: 2, employes: 2, jeunes: 1, retraites: -1 }, cred: 0, stature: -2, words: ['proche des gens', 'au travail'], fits: ['meeting', 'terrain', 'usine', 'agri'], clash: ['sommet', 'gala'], colors: ['#f2f4f7', '#cfe0f5', '#1e2a44', '#dcdcdc', '#2b2f36', '#e9e2d0'] },
  { id: 'robe', name: 'Robe', desc: 'Une robe sobre et élégante.', tie: false, seg: { cadres: 1, retraites: 1, intermediaires: 1 }, cred: 2, stature: 4, words: ['élégant'], fits: ['tv', 'gala', 'sommet'], clash: ['usine', 'agri'], colors: ['#1e2a44', '#111318', '#7a1f2b', '#2d4a3e', '#3b4f7a', '#5c4033'] },
  { id: 'blouse', name: 'Chemisier', desc: 'Un chemisier sans veste, simple et lumineux.', tie: false, seg: { employes: 1, intermediaires: 1, jeunes: 1 }, cred: 1, stature: 1, words: ['simple'], fits: ['meeting', 'terrain', 'tv'], clash: ['sommet'], colors: ['#f2f4f7', '#e8a3b5', '#cfe0f5', '#e9e2d0', '#d94f6a', '#2b2f36'] },
  { id: 'martial', name: 'Veste martiale', desc: 'Coupe militaire, épaulettes. Ordre et autorité, mais ça inquiète.', tie: false, seg: { retraites: 2, artisans: 1, jeunes: -3, cadres: -1 }, cred: 1, stature: 3, words: ['martial', 'autoritaire'], fits: ['crise', 'sommet'], clash: ['gala', 'jeunes'], colors: ['#3e4a2f', '#2f3a2a', '#1e2a44', '#4a4a3a', '#2b2f36', '#5a4a32'] },
];

export const OUTFIT_BY_ID: Record<string, Outfit> = Object.fromEntries(OUTFITS.map((o) => [o.id, o]));

export const HAIR_STYLES: { id: string; name: string; long?: boolean }[] = [
  { id: 'court', name: 'Court classique' },
  { id: 'raie', name: 'Raie sur le côté' },
  { id: 'degrade', name: 'Dégradé' },
  { id: 'rase', name: 'Rasé' },
  { id: 'chauve', name: 'Chauve' },
  { id: 'degarni', name: 'Dégarni' },
  { id: 'brosse', name: 'En brosse' },
  { id: 'arriere', name: 'Plaqués en arrière' },
  { id: 'boucles', name: 'Bouclé' },
  { id: 'afro', name: 'Afro' },
  { id: 'pixie', name: 'Court effilé' },
  { id: 'carre', name: 'Carré', long: true },
  { id: 'frange', name: 'Carré à frange', long: true },
  { id: 'mi_long', name: 'Mi-long', long: true },
  { id: 'long', name: 'Long', long: true },
  { id: 'ondule', name: 'Long ondulé', long: true },
  { id: 'tresses', name: 'Tresses', long: true },
  { id: 'chignon', name: 'Chignon', long: true },
  { id: 'queue', name: 'Queue de cheval', long: true },
];

export const GLASSES: { id: string; name: string; words?: string[]; cred?: number }[] = [
  { id: 'aucune', name: 'Aucune' },
  { id: 'fines', name: 'Fines en métal', words: ['sérieux'], cred: 1 },
  { id: 'rondes', name: 'Rondes', words: ['intello'] },
  { id: 'epaisses', name: 'Épaisses noires', words: ['affirmé'], cred: 1 },
  { id: 'rondes_epaisses', name: 'Rondes épaisses', words: ['intello', 'affirmé'], cred: 1 },
  { id: 'solaires', name: 'Lunettes de soleil', words: ['frimeur'], cred: -2 },
];

export const BEARDS: { id: string; name: string }[] = [
  { id: 'aucune', name: 'Rasé de près' },
  { id: 'trois_jours', name: 'Barbe de trois jours' },
  { id: 'courte', name: 'Barbe courte' },
  { id: 'longue', name: 'Barbe longue' },
  { id: 'moustache', name: 'Moustache' },
  { id: 'bouc', name: 'Bouc' },
  { id: 'collier', name: 'Collier' },
];

export const TIE_COLORS = ['#7a1f2b', '#1f3a6b', '#c9a227', '#2d6a4f', '#6b2d5c', '#111318', '#8fb3d9', '#d94f4f', '#d98aa0', '#6b7280'];

export const PINS: { id: string; name: string; seg?: Record<string, number>; words?: string[] }[] = [
  { id: 'aucun', name: 'Aucun' },
  { id: 'drapeau', name: 'Drapeau français', seg: { retraites: 1, artisans: 1 }, words: ['patriote'] },
  { id: 'europe', name: 'Drapeau européen', seg: { cadres: 1, ouvriers: -1 }, words: ['européen'] },
  { id: 'cocarde', name: 'Cocarde tricolore', seg: { retraites: 1 } },
  { id: 'parti', name: 'Logo du parti', words: ['militant'] },
];

export const WATCHES: { id: string; name: string; seg?: Record<string, number>; words?: string[] }[] = [
  { id: 'aucune', name: 'Pas de montre' },
  { id: 'classique', name: 'Montre classique' },
  { id: 'luxe', name: 'Montre de luxe', seg: { artisans: 1, ouvriers: -2, precaires: -2 }, words: ['bling-bling'] },
];

export const SKIN_TONES = ['#f6d7c3', '#eec1a0', '#d9a27c', '#b97c56', '#8d5a3b', '#5e3b26'];
// les 6 premières couleurs ne bougent pas (anciennes sauvegardes) ; les suivantes s'ajoutent à la fin
export const HAIR_COLORS = ['#1b1b1b', '#4a3222', '#8a5a2b', '#c99a58', '#d8d2c8', '#8c8c8c', '#e2c27d', '#9c4a24', '#f1ede4', '#6f6a64', '#6a4630'];
export const SHIRT_COLORS = ['#f2f4f7', '#cfe0f5', '#f3d9e0', '#dcdcdc', '#1b1d22', '#2b3a55'];
export const TIE_PATTERNS = [{ id: 'uni', name: 'Unie' }, { id: 'rayures', name: 'Rayures' }, { id: 'pois', name: 'Petits motifs' }];
export const BIJOUX = [{ id: 'aucun', name: 'Aucun' }, { id: 'chaine', name: 'Chaîne fine' }, { id: 'perles', name: 'Collier de perles' }];
export const EYE_COLORS = ['#2b1d14', '#4a3020', '#6b5a2e', '#4f6b4a', '#4a6f99', '#6b7a86'];
export const FACE_SHAPES = [{ id: '0', name: 'Ovale' }, { id: '1', name: 'Carré' }, { id: '2', name: 'Fin' }, { id: '3', name: 'Rond' }];
