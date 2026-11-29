// DÉPARTEMENTS (B-02, B-03, U-09) — position approximative, nombre de circonscriptions, tendance politique.
// Tendance : multiplicateurs par famille politique (1 = moyenne nationale) :
// rn = extrême droite et souverainistes · gr = gauche radicale · g = gauche et écologistes · c = centre · d = droite
// Ordres de grandeur inspirés des derniers scrutins, à ajuster librement.

export type Family = 'rn' | 'gr' | 'g' | 'c' | 'd';
export interface Dept {
  code: string;
  name: string;
  region: string;
  lat: number;
  lon: number;
  circos: number;
  lean: Record<Family, number>;
}

const REG: Record<string, [number, number, number, number, number]> = {
  HDF: [1.35, 1.0, 0.85, 0.85, 0.9],
  GE: [1.3, 0.75, 0.8, 0.95, 1.05],
  NOR: [1.15, 0.95, 1.0, 1.0, 0.95],
  BRE: [0.75, 0.95, 1.25, 1.25, 0.9],
  PDL: [0.85, 0.85, 1.1, 1.25, 1.05],
  CVL: [1.15, 0.9, 0.95, 1.0, 1.05],
  BFC: [1.2, 0.9, 0.95, 1.0, 1.0],
  ARA: [1.0, 0.95, 1.05, 1.05, 1.1],
  NAQ: [1.0, 1.05, 1.15, 1.0, 0.9],
  OCC: [1.15, 1.15, 1.1, 0.85, 0.85],
  PACA: [1.35, 0.85, 0.75, 0.9, 1.2],
  COR: [1.1, 0.7, 0.7, 0.8, 1.2],
  IDF: [0.65, 1.25, 1.15, 1.2, 1.0],
};
export const REGION_NAMES: Record<string, string> = {
  HDF: 'Hauts-de-France', GE: 'Grand Est', NOR: 'Normandie', BRE: 'Bretagne', PDL: 'Pays de la Loire', CVL: 'Centre-Val de Loire', BFC: 'Bourgogne-Franche-Comté',
  ARA: 'Auvergne-Rhône-Alpes', NAQ: 'Nouvelle-Aquitaine', OCC: 'Occitanie', PACA: 'Provence-Alpes-Côte d\'Azur', COR: 'Corse', IDF: 'Île-de-France',
};

// [code, nom, région, lat, lon, circonscriptions, surcharge de tendance optionnelle "rn,gr,g,c,d"]
const RAW: [string, string, string, number, number, number, string?][] = [
  ['01', 'Ain', 'ARA', 46.1, 5.35, 5], ['02', 'Aisne', 'HDF', 49.55, 3.6, 5, '1.6,0.85,0.75,0.75,0.85'], ['03', 'Allier', 'ARA', 46.4, 3.2, 3], ['04', 'Alpes-de-Haute-Provence', 'PACA', 44.1, 6.2, 2],
  ['05', 'Hautes-Alpes', 'PACA', 44.65, 6.3, 2], ['06', 'Alpes-Maritimes', 'PACA', 43.95, 7.15, 9, '1.3,0.7,0.65,0.95,1.35'], ['07', 'Ardèche', 'ARA', 44.75, 4.4, 3], ['08', 'Ardennes', 'GE', 49.6, 4.65, 3, '1.5,0.8,0.8,0.8,0.9'],
  ['09', 'Ariège', 'OCC', 42.95, 1.5, 2], ['10', 'Aube', 'GE', 48.3, 4.15, 3], ['11', 'Aude', 'OCC', 43.1, 2.4, 3, '1.45,1.05,1.0,0.75,0.75'], ['12', 'Aveyron', 'OCC', 44.3, 2.6, 3],
  ['13', 'Bouches-du-Rhône', 'PACA', 43.5, 5.1, 16, '1.25,1.2,0.85,0.85,1.0'], ['14', 'Calvados', 'NOR', 49.1, -0.35, 6], ['15', 'Cantal', 'ARA', 45.05, 2.65, 2], ['16', 'Charente', 'NAQ', 45.7, 0.2, 3],
  ['17', 'Charente-Maritime', 'NAQ', 45.75, -0.7, 5], ['18', 'Cher', 'CVL', 47.05, 2.5, 3], ['19', 'Corrèze', 'NAQ', 45.35, 1.85, 2], ['2A', 'Corse-du-Sud', 'COR', 41.85, 8.95, 2],
  ['2B', 'Haute-Corse', 'COR', 42.4, 9.2, 2], ['21', 'Côte-d\'Or', 'BFC', 47.4, 4.75, 5], ['22', 'Côtes-d\'Armor', 'BRE', 48.45, -2.85, 5], ['23', 'Creuse', 'NAQ', 46.1, 2.0, 1],
  ['24', 'Dordogne', 'NAQ', 45.1, 0.75, 4], ['25', 'Doubs', 'BFC', 47.15, 6.35, 5], ['26', 'Drôme', 'ARA', 44.7, 5.15, 4], ['27', 'Eure', 'NOR', 49.1, 1.0, 5, '1.35,0.9,0.85,0.95,0.9'],
  ['28', 'Eure-et-Loir', 'CVL', 48.4, 1.35, 4], ['29', 'Finistère', 'BRE', 48.25, -4.05, 8], ['30', 'Gard', 'OCC', 43.95, 4.2, 6, '1.4,1.1,0.95,0.8,0.8'], ['31', 'Haute-Garonne', 'OCC', 43.35, 1.2, 10, '0.75,1.35,1.3,1.1,0.8'],
  ['32', 'Gers', 'OCC', 43.7, 0.45, 2], ['33', 'Gironde', 'NAQ', 44.85, -0.55, 12, '0.85,1.15,1.25,1.15,0.85'], ['34', 'Hérault', 'OCC', 43.6, 3.4, 9, '1.15,1.25,1.1,0.9,0.8'], ['35', 'Ille-et-Vilaine', 'BRE', 48.15, -1.65, 8, '0.6,1.05,1.4,1.35,0.85'],
  ['36', 'Indre', 'CVL', 46.8, 1.6, 2], ['37', 'Indre-et-Loire', 'CVL', 47.25, 0.7, 5], ['38', 'Isère', 'ARA', 45.25, 5.55, 10, '0.85,1.05,1.2,1.1,1.0'], ['39', 'Jura', 'BFC', 46.75, 5.7, 3],
  ['40', 'Landes', 'NAQ', 43.95, -0.75, 3], ['41', 'Loir-et-Cher', 'CVL', 47.6, 1.4, 3], ['42', 'Loire', 'ARA', 45.75, 4.15, 6], ['43', 'Haute-Loire', 'ARA', 45.1, 3.85, 2],
  ['44', 'Loire-Atlantique', 'PDL', 47.35, -1.7, 10, '0.65,1.0,1.35,1.3,0.95'], ['45', 'Loiret', 'CVL', 47.9, 2.3, 6], ['46', 'Lot', 'OCC', 44.6, 1.6, 2], ['47', 'Lot-et-Garonne', 'NAQ', 44.35, 0.45, 3, '1.35,0.9,0.9,0.85,0.9'],
  ['48', 'Lozère', 'OCC', 44.5, 3.5, 1], ['49', 'Maine-et-Loire', 'PDL', 47.4, -0.55, 7], ['50', 'Manche', 'NOR', 49.1, -1.3, 4], ['51', 'Marne', 'GE', 48.95, 4.25, 5],
  ['52', 'Haute-Marne', 'GE', 48.1, 5.2, 2, '1.6,0.7,0.7,0.8,0.95'], ['53', 'Mayenne', 'PDL', 48.15, -0.65, 3], ['54', 'Meurthe-et-Moselle', 'GE', 48.8, 6.15, 6], ['55', 'Meuse', 'GE', 48.95, 5.4, 2, '1.55,0.7,0.75,0.85,0.95'],
  ['56', 'Morbihan', 'BRE', 47.85, -2.85, 6], ['57', 'Moselle', 'GE', 49.05, 6.6, 9, '1.4,0.8,0.75,0.9,1.0'], ['58', 'Nièvre', 'BFC', 47.1, 3.5, 2], ['59', 'Nord', 'HDF', 50.45, 3.2, 21, '1.25,1.25,0.9,0.85,0.85'],
  ['60', 'Oise', 'HDF', 49.4, 2.45, 7, '1.45,0.9,0.75,0.9,0.95'], ['61', 'Orne', 'NOR', 48.6, 0.1, 3], ['62', 'Pas-de-Calais', 'HDF', 50.5, 2.3, 12, '1.55,1.0,0.85,0.75,0.8'], ['63', 'Puy-de-Dôme', 'ARA', 45.7, 3.15, 5, '0.9,1.1,1.25,1.0,0.9'],
  ['64', 'Pyrénées-Atlantiques', 'NAQ', 43.25, -0.75, 6, '0.75,0.95,1.15,1.3,0.95'], ['65', 'Hautes-Pyrénées', 'OCC', 43.05, 0.15, 2], ['66', 'Pyrénées-Orientales', 'OCC', 42.6, 2.5, 4, '1.55,0.95,0.85,0.75,0.85'], ['67', 'Bas-Rhin', 'GE', 48.65, 7.55, 9, '1.05,0.75,0.95,1.2,1.15'],
  ['68', 'Haut-Rhin', 'GE', 47.85, 7.25, 6], ['69', 'Rhône', 'ARA', 45.85, 4.65, 14, '0.8,1.15,1.2,1.2,1.0'], ['70', 'Haute-Saône', 'BFC', 47.65, 6.1, 2, '1.5,0.8,0.8,0.85,0.9'], ['71', 'Saône-et-Loire', 'BFC', 46.65, 4.55, 5],
  ['72', 'Sarthe', 'PDL', 48.0, 0.2, 5], ['73', 'Savoie', 'ARA', 45.5, 6.4, 4], ['74', 'Haute-Savoie', 'ARA', 46.0, 6.4, 6, '0.85,0.8,0.95,1.25,1.2'], ['75', 'Paris', 'IDF', 48.86, 2.35, 18, '0.35,1.25,1.45,1.5,1.1'],
  ['76', 'Seine-Maritime', 'NOR', 49.65, 1.0, 10], ['77', 'Seine-et-Marne', 'IDF', 48.6, 2.95, 11, '1.05,1.1,0.95,1.0,1.0'], ['78', 'Yvelines', 'IDF', 48.8, 1.85, 12, '0.6,0.95,1.05,1.45,1.3'], ['79', 'Deux-Sèvres', 'NAQ', 46.55, -0.35, 3],
  ['80', 'Somme', 'HDF', 49.95, 2.3, 5], ['81', 'Tarn', 'OCC', 43.8, 2.15, 3], ['82', 'Tarn-et-Garonne', 'OCC', 44.05, 1.3, 2, '1.4,0.95,0.95,0.8,0.85'], ['83', 'Var', 'PACA', 43.45, 6.2, 8, '1.45,0.7,0.65,0.9,1.3'],
  ['84', 'Vaucluse', 'PACA', 44.0, 5.15, 5, '1.45,0.85,0.75,0.85,1.05'], ['85', 'Vendée', 'PDL', 46.65, -1.3, 5, '0.85,0.7,0.85,1.25,1.25'], ['86', 'Vienne', 'NAQ', 46.55, 0.45, 4], ['87', 'Haute-Vienne', 'NAQ', 45.9, 1.25, 3, '0.85,1.25,1.3,0.9,0.75'],
  ['88', 'Vosges', 'GE', 48.2, 6.4, 4], ['89', 'Yonne', 'BFC', 47.8, 3.55, 3], ['90', 'Territoire de Belfort', 'BFC', 47.65, 6.9, 2], ['91', 'Essonne', 'IDF', 48.5, 2.25, 10, '0.8,1.3,1.1,1.1,0.95'],
  ['92', 'Hauts-de-Seine', 'IDF', 48.85, 2.22, 13, '0.45,0.9,1.2,1.6,1.35'], ['93', 'Seine-Saint-Denis', 'IDF', 48.92, 2.48, 12, '0.6,2.1,0.9,0.6,0.5'], ['94', 'Val-de-Marne', 'IDF', 48.78, 2.47, 11, '0.6,1.6,1.1,1.05,0.9'], ['95', 'Val-d\'Oise', 'IDF', 49.08, 2.15, 10, '0.85,1.45,1.0,1.0,0.9'],
];

export const DEPTS: Dept[] = RAW.map(([code, name, region, lat, lon, circos, ov]) => {
  const r = REG[region];
  const v = ov ? ov.split(',').map(Number) : r;
  return { code, name, region, lat, lon, circos, lean: { rn: v[0], gr: v[1], g: v[2], c: v[3], d: v[4] } };
});

/** Circonscriptions hors carte : outre-mer et Français de l'étranger. */
export const EXTRA_CIRCOS: { name: string; circos: number; lean: Record<Family, number> }[] = [
  { name: 'Outre-mer', circos: 27, lean: { rn: 0.9, gr: 1.5, g: 1.2, c: 0.8, d: 0.7 } },
  { name: 'Français de l\'étranger', circos: 11, lean: { rn: 0.45, gr: 0.8, g: 1.1, c: 1.8, d: 1.1 } },
];

export function familyOfParty(partyId: string, ideo?: { eco: number; auth: number; souv: number }): Family {
  const fixed: Record<string, Family> = {
    fr_rn: 'rn', fr_rec: 'rn', fr_udr: 'rn', fr_dlf: 'rn', fr_pat: 'rn',
    fr_lfi: 'gr', fr_pcf: 'gr', fr_lo: 'gr',
    fr_ps: 'g', fr_pp: 'g', fr_eco: 'g',
    fr_re: 'c', fr_modem: 'c', fr_hor: 'c', fr_fh: 'c',
    fr_lr: 'd', fr_ne: 'd',
  };
  if (fixed[partyId]) return fixed[partyId];
  if (!ideo) return 'c';
  const nat = (ideo.souv + ideo.auth) / 2;
  if (nat > 45) return 'rn';
  if (ideo.eco < -50) return 'gr';
  if (ideo.eco < -12) return 'g';
  if (ideo.eco > 35) return 'd';
  return 'c';
}

/** Ville → département (pour la carte des déplacements, 2A-37). */
export const CITY_DEPT: Record<string, string> = { Paris: '75', Marseille: '13', Lyon: '69', Toulouse: '31', Nice: '06', Nantes: '44', Montpellier: '34', Strasbourg: '67', Bordeaux: '33', Lille: '59', Rennes: '35', Reims: '51', 'Le Havre': '76', 'Saint-Étienne': '42', Toulon: '83', Grenoble: '38', Dijon: '21', Angers: '49', Nîmes: '30', 'Clermont-Ferrand': '63', Brest: '29', Limoges: '87', Perpignan: '66', Metz: '57', Besançon: '25', Orléans: '45', Rouen: '76', Mulhouse: '68', Caen: '14', Nancy: '54', Amiens: '80', Roubaix: '59', 'Saint-Denis': '93', Calais: '62', Ajaccio: '2A' };
/** Nom de région (tel qu'affiché dans l'agenda) → code de région. */
export const REGION_CODE: Record<string, string> = { 'Hauts-de-France': 'HDF', 'Grand Est': 'GES', Normandie: 'NOR', Bretagne: 'BRE', 'Pays de la Loire': 'PDL', 'Centre-Val de Loire': 'CVL', 'Bourgogne-Franche-Comté': 'BFC', 'Auvergne-Rhône-Alpes': 'ARA', 'Nouvelle-Aquitaine': 'NAQ', Occitanie: 'OCC', "Provence-Alpes-Côte d'Azur": 'PAC', Corse: 'COR', 'Île-de-France': 'IDF' };
