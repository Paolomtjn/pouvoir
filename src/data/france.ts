// FRANCE — état du monde au 29 novembre 2026.
// Sources : Wikipédia (présidentielle 2027, gouvernement Lecornu II, Assemblée, Sénat, municipales 2026),
// moyennes de sondages publiées fin novembre 2026 (L'Hémicycle, OpinionWay/CNews, Ifop, Odoxa).
// Fichier fait pour être modifié à la main : change un chiffre, il change dans le jeu.

import type { Ideo } from '../engine/types';
import { I } from '../engine/ideology';

export const START_DATE = '2026-11-29';

export const FR_DATES = {
  round1: '2027-04-18',
  round2: '2027-05-02',
  parrOpen: '2027-02-05',
  parrClose: '2027-03-12',
  listDay: '2027-03-16',
  campagneOfficielle: '2027-04-05',
  passation: '2027-05-14',
  debats: ['2027-01-21', '2027-03-25'],
  debatT2: '2027-04-28',
  salonAgri: '2027-02-27',
};

/** Les catégories d'électeurs. share = % du corps électoral, turnout = participation habituelle. */
export const SEGMENTS: { id: string; name: string; share: number; turnout: number; ideo: Ideo }[] = [
  { id: 'ouvriers', name: 'Ouvriers', share: 12, turnout: 0.62, ideo: I(-30, 40, 50, 20, -20) },
  { id: 'employes', name: 'Employés', share: 16, turnout: 0.66, ideo: I(-30, 25, 30, 5, 0) },
  { id: 'intermediaires', name: 'Professions intermédiaires', share: 14, turnout: 0.76, ideo: I(-12, 0, -5, -15, 20) },
  { id: 'cadres', name: 'Cadres', share: 11, turnout: 0.84, ideo: I(18, -8, -40, -30, 18) },
  { id: 'artisans', name: 'Artisans, commerçants, patrons', share: 6, turnout: 0.8, ideo: I(50, 35, 15, 20, -20) },
  { id: 'agriculteurs', name: 'Agriculteurs', share: 1.5, turnout: 0.84, ideo: I(10, 30, 35, 40, -35) },
  { id: 'retraites', name: 'Retraités', share: 27, turnout: 0.88, ideo: I(10, 35, 0, 35, -5) },
  { id: 'jeunes', name: 'Étudiants et jeunes', share: 8, turnout: 0.55, ideo: I(-35, -40, -20, -55, 55) },
  { id: 'precaires', name: 'Chômeurs et précaires', share: 4.5, turnout: 0.46, ideo: I(-55, 10, 30, 0, 0) },
];

type PartyDef = { id: string; name: string; short: string; color: string; ideo: Ideo; members: number; treasury: number; elus: number; family: string; leader?: string; cohesion?: number };

export const FR_PARTIES: PartyDef[] = [
  { id: 'fr_lo', name: 'Lutte ouvrière', short: 'LO', color: '#8b0000', ideo: I(-100, -10, 10, -30, 10), members: 8000, treasury: 1.5, elus: 600, family: 'extreme_gauche', leader: 'arthaud' },
  { id: 'fr_pcf', name: 'Parti communiste français', short: 'PCF', color: '#dd0000', ideo: I(-80, 5, 20, -20, -5), members: 42000, treasury: 6, elus: 3000, family: 'gauche_radicale', leader: 'roussel' },
  { id: 'fr_lfi', name: 'La France insoumise', short: 'LFI', color: '#cc2443', ideo: I(-75, -25, 20, -65, 50), members: 120000, treasury: 9, elus: 1000, family: 'gauche_radicale', leader: 'bompard' },
  { id: 'fr_eco', name: 'Les Écologistes', short: 'LÉ', color: '#2fa84f', ideo: I(-40, -35, -45, -60, 90), members: 15000, treasury: 4, elus: 3200, family: 'ecologie', leader: 'tondelier' },
  { id: 'fr_ps', name: 'Parti socialiste', short: 'PS', color: '#ed6b8c', ideo: I(-35, -5, -40, -45, 35), members: 40000, treasury: 10, elus: 8000, family: 'gauche', leader: 'faure' },
  { id: 'fr_pp', name: 'Place publique', short: 'PP', color: '#e8476b', ideo: I(-20, -10, -70, -50, 45), members: 9000, treasury: 2, elus: 300, family: 'gauche', leader: 'glucksmann' },
  { id: 'fr_re', name: 'Renaissance', short: 'RE', color: '#ffb400', ideo: I(35, 15, -65, -20, 10), members: 35000, treasury: 14, elus: 6000, family: 'centre', leader: 'attal' },
  { id: 'fr_modem', name: 'Mouvement démocrate', short: 'MoDem', color: '#ff8c1a', ideo: I(20, 5, -60, -15, 15), members: 20000, treasury: 5, elus: 1500, family: 'centre', leader: 'bayrou' },
  { id: 'fr_hor', name: 'Horizons', short: 'HOR', color: '#2b9fd9', ideo: I(45, 30, -50, -5, 0), members: 30000, treasury: 7, elus: 4000, family: 'centre_droit', leader: 'philippe' },
  { id: 'fr_fh', name: 'La France humaniste', short: 'LFH', color: '#7b5ea7', ideo: I(0, 10, 25, -10, 20), members: 5000, treasury: 1, elus: 300, family: 'divers', leader: 'villepin' },
  { id: 'fr_lr', name: 'Les Républicains', short: 'LR', color: '#0066cc', ideo: I(55, 60, 15, 40, -15), members: 120000, treasury: 8, elus: 12000, family: 'droite', leader: 'retailleau' },
  { id: 'fr_ne', name: 'Nouvelle Énergie', short: 'NE', color: '#3d7dd8', ideo: I(72, 40, -5, 25, -10), members: 18000, treasury: 3, elus: 3000, family: 'droite', leader: 'lisnard' },
  { id: 'fr_udr', name: 'Union des droites pour la République', short: 'UDR', color: '#24406f', ideo: I(40, 70, 60, 50, -30), members: 10000, treasury: 2, elus: 400, family: 'droite_nationale', leader: 'ciotti' },
  { id: 'fr_dlf', name: 'Debout la France', short: 'DLF', color: '#0b3d91', ideo: I(0, 55, 85, 40, -10), members: 8000, treasury: 1, elus: 400, family: 'souverainiste', leader: 'dupont' },
  { id: 'fr_pat', name: 'Les Patriotes', short: 'LP', color: '#1a2b6b', ideo: I(-10, 50, 100, 35, -20), members: 6000, treasury: 1, elus: 150, family: 'souverainiste', leader: 'philippot' },
  { id: 'fr_rn', name: 'Rassemblement national', short: 'RN', color: '#1c2f8a', ideo: I(-5, 70, 75, 45, -30), members: 100000, treasury: 12, elus: 900, family: 'extreme_droite', leader: 'bardella' },
  { id: 'fr_rec', name: 'Reconquête', short: 'REC', color: '#101a52', ideo: I(45, 85, 80, 75, -40), members: 60000, treasury: 4, elus: 300, family: 'extreme_droite', leader: 'zemmour' },
];

// [charisme, éloquence, compétence, intégrité, ambition, loyauté, imprévisibilité, réseau]
type S8 = [number, number, number, number, number, number, number, number];
type PolDef = {
  id: string; name: string; g: 'H' | 'F'; age: number; party: string | null; role: string; bg: string;
  ideo?: Ideo; d?: Partial<Ideo>; s: S8; noto: number; symp: number; cred: number; traits?: string[]; mandates?: string[];
};

export const FR_POLS: PolDef[] = [
  { id: 'macron', name: 'Emmanuel Macron', g: 'H', age: 48, party: 'fr_re', role: 'Président de la République', bg: 'enarque', s: [72, 82, 76, 60, 92, 40, 45, 88], noto: 100, symp: -48, cred: 52, traits: ['techno', 'mediatique'], mandates: ['president'] },
  { id: 'lecornu', name: 'Sébastien Lecornu', g: 'H', age: 40, party: 'fr_re', role: 'Premier ministre', bg: 'militant', s: [55, 66, 74, 68, 75, 78, 20, 75], noto: 82, symp: -18, cred: 58, traits: ['negociateur', 'calme'], mandates: ['pm'] },
  { id: 'lepen', name: 'Marine Le Pen', g: 'F', age: 58, party: 'fr_rn', role: 'Présidente du groupe RN, candidate', bg: 'avocat', ideo: I(-12, 68, 75, 38, -30), s: [76, 72, 62, 52, 86, 62, 30, 72], noto: 99, symp: -8, cred: 62, traits: ['clivant', 'mediatique'], mandates: ['depute'] },
  { id: 'bardella', name: 'Jordan Bardella', g: 'H', age: 31, party: 'fr_rn', role: 'Président du RN', bg: 'militant', ideo: I(5, 72, 74, 45, -32), s: [80, 74, 55, 60, 88, 68, 22, 62], noto: 96, symp: 2, cred: 55, traits: ['mediatique', 'calme'], mandates: ['depute_europeen'] },
  { id: 'chenu', name: 'Sébastien Chenu', g: 'H', age: 53, party: 'fr_rn', role: 'Vice-président de l\'Assemblée', bg: 'militant', s: [58, 66, 55, 58, 65, 75, 30, 55], noto: 55, symp: -15, cred: 45, mandates: ['depute'] },
  { id: 'tanguy', name: 'Jean-Philippe Tanguy', g: 'H', age: 40, party: 'fr_rn', role: 'Député RN', bg: 'militant', s: [55, 70, 62, 60, 70, 70, 40, 45], noto: 45, symp: -12, cred: 45, mandates: ['depute'] },
  { id: 'aliot', name: 'Louis Aliot', g: 'H', age: 57, party: 'fr_rn', role: 'Maire de Perpignan', bg: 'avocat', s: [58, 60, 62, 58, 65, 72, 25, 60], noto: 50, symp: -10, cred: 50, mandates: ['maire:Perpignan'] },
  { id: 'melenchon', name: 'Jean-Luc Mélenchon', g: 'H', age: 75, party: 'fr_lfi', role: 'Fondateur de LFI, candidat', bg: 'enseignant', ideo: I(-78, -18, 22, -60, 55), s: [82, 93, 70, 62, 90, 40, 62, 70], noto: 99, symp: -38, cred: 45, traits: ['tribun', 'clivant'] },
  { id: 'bompard', name: 'Manuel Bompard', g: 'H', age: 40, party: 'fr_lfi', role: 'Coordinateur de LFI', bg: 'ingenieur', s: [52, 64, 66, 64, 65, 85, 25, 58], noto: 50, symp: -20, cred: 42, mandates: ['depute'] },
  { id: 'panot', name: 'Mathilde Panot', g: 'F', age: 37, party: 'fr_lfi', role: 'Présidente du groupe LFI', bg: 'associatif', s: [58, 70, 55, 62, 70, 82, 45, 48], noto: 58, symp: -28, cred: 38, mandates: ['depute'] },
  { id: 'guette', name: 'Clémence Guetté', g: 'F', age: 35, party: 'fr_lfi', role: 'Vice-présidente de l\'Assemblée', bg: 'militant', s: [55, 66, 64, 66, 62, 80, 25, 45], noto: 35, symp: -12, cred: 42, mandates: ['depute'] },
  { id: 'glucksmann', name: 'Raphaël Glucksmann', g: 'H', age: 47, party: 'fr_pp', role: 'Candidat PS-Place publique', bg: 'journaliste', ideo: I(-22, -8, -72, -48, 45), s: [68, 76, 66, 74, 78, 60, 25, 55], noto: 80, symp: 4, cred: 56, traits: ['mediatique'], mandates: ['depute_europeen'] },
  { id: 'faure', name: 'Olivier Faure', g: 'H', age: 58, party: 'fr_ps', role: 'Premier secrétaire du PS', bg: 'militant', s: [48, 60, 62, 62, 66, 60, 30, 70], noto: 66, symp: -22, cred: 42, mandates: ['depute'] },
  { id: 'vallaud', name: 'Boris Vallaud', g: 'H', age: 51, party: 'fr_ps', role: 'Président du groupe socialiste', bg: 'enarque', s: [52, 66, 72, 68, 68, 66, 20, 62], noto: 38, symp: -5, cred: 52, mandates: ['depute'] },
  { id: 'hollande', name: 'François Hollande', g: 'H', age: 72, party: 'fr_ps', role: 'Ancien président, député', bg: 'enarque', s: [58, 68, 70, 64, 72, 50, 25, 80], noto: 98, symp: -25, cred: 55, mandates: ['depute'] },
  { id: 'gregoire', name: 'Emmanuel Grégoire', g: 'H', age: 49, party: 'fr_ps', role: 'Maire de Paris', bg: 'militant', s: [55, 62, 66, 66, 70, 62, 25, 60], noto: 52, symp: -5, cred: 50, mandates: ['maire:Paris'] },
  { id: 'delga', name: 'Carole Delga', g: 'F', age: 55, party: 'fr_ps', role: 'Présidente de la région Occitanie', bg: 'enarque', s: [58, 62, 72, 68, 72, 55, 20, 68], noto: 40, symp: 5, cred: 55, mandates: ['region:Occitanie'] },
  { id: 'tondelier', name: 'Marine Tondelier', g: 'F', age: 39, party: 'fr_eco', role: 'Secrétaire nationale, candidate', bg: 'associatif', s: [66, 70, 56, 74, 72, 66, 35, 50], noto: 62, symp: -10, cred: 40, traits: ['mediatique'] },
  { id: 'chatelain', name: 'Cyrielle Chatelain', g: 'F', age: 38, party: 'fr_eco', role: 'Présidente du groupe écologiste', bg: 'militant', s: [52, 60, 62, 70, 60, 72, 25, 45], noto: 25, symp: -5, cred: 42, mandates: ['depute'] },
  { id: 'roussel', name: 'Fabien Roussel', g: 'H', age: 57, party: 'fr_pcf', role: 'Secrétaire national du PCF, candidat', bg: 'journaliste', s: [72, 72, 56, 70, 70, 66, 35, 52], noto: 70, symp: 6, cred: 42, traits: ['populiste'] },
  { id: 'peu', name: 'Stéphane Peu', g: 'H', age: 62, party: 'fr_pcf', role: 'Président du groupe GDR', bg: 'militant', s: [48, 58, 62, 68, 50, 78, 20, 55], noto: 18, symp: 0, cred: 42, mandates: ['depute'] },
  { id: 'arthaud', name: 'Nathalie Arthaud', g: 'F', age: 56, party: 'fr_lo', role: 'Porte-parole de LO, candidate', bg: 'enseignant', s: [52, 66, 50, 80, 40, 90, 15, 30], noto: 55, symp: -8, cred: 25 },
  { id: 'attal', name: 'Gabriel Attal', g: 'H', age: 37, party: 'fr_re', role: 'Secrétaire général de Renaissance, candidat', bg: 'militant', ideo: I(32, 22, -62, -28, 10), s: [72, 80, 70, 64, 94, 45, 30, 70], noto: 92, symp: -6, cred: 54, traits: ['mediatique', 'stratege'], mandates: ['depute'] },
  { id: 'braunpivet', name: 'Yaël Braun-Pivet', g: 'F', age: 56, party: 'fr_re', role: 'Présidente de l\'Assemblée nationale', bg: 'avocat', s: [52, 62, 68, 66, 66, 62, 20, 62], noto: 60, symp: -10, cred: 55, mandates: ['depute'] },
  { id: 'borne', name: 'Élisabeth Borne', g: 'F', age: 65, party: 'fr_re', role: 'Ancienne Première ministre', bg: 'enarque', s: [42, 52, 76, 70, 55, 70, 15, 65], noto: 80, symp: -30, cred: 55, mandates: ['depute'] },
  { id: 'berge', name: 'Aurore Bergé', g: 'F', age: 40, party: 'fr_re', role: 'Ministre déléguée à l\'Égalité', bg: 'militant', s: [55, 64, 58, 60, 72, 70, 35, 55], noto: 55, symp: -22, cred: 42, mandates: ['ministre'] },
  { id: 'bregeon', name: 'Maud Bregeon', g: 'F', age: 35, party: 'fr_re', role: 'Porte-parole du gouvernement (congé maternité)', bg: 'ingenieur', s: [56, 66, 62, 66, 66, 76, 20, 48], noto: 45, symp: -8, cred: 48, mandates: ['ministre'] },
  { id: 'lescure', name: 'Roland Lescure', g: 'H', age: 59, party: 'fr_re', role: 'Ministre de l\'Économie', bg: 'enarque', s: [48, 58, 74, 68, 58, 72, 18, 60], noto: 40, symp: -12, cred: 55, mandates: ['ministre'] },
  { id: 'nunez', name: 'Laurent Nuñez', g: 'H', age: 62, party: 'fr_re', role: 'Ministre de l\'Intérieur', bg: 'policier', s: [44, 52, 78, 70, 50, 80, 15, 62], noto: 45, symp: -5, cred: 62, traits: ['calme'], mandates: ['ministre'] },
  { id: 'vautrin', name: 'Catherine Vautrin', g: 'F', age: 66, party: 'fr_re', role: 'Ministre des Armées', bg: 'militant', s: [48, 56, 70, 66, 60, 72, 18, 66], noto: 45, symp: -10, cred: 55, mandates: ['ministre'] },
  { id: 'amiel', name: 'David Amiel', g: 'H', age: 34, party: 'fr_re', role: 'Ministre de l\'Action et des Comptes publics', bg: 'enarque', s: [50, 60, 72, 68, 70, 70, 20, 50], noto: 20, symp: 0, cred: 50, mandates: ['ministre'] },
  { id: 'rist', name: 'Stéphanie Rist', g: 'F', age: 53, party: 'fr_re', role: 'Ministre de la Santé', bg: 'medecin', s: [46, 54, 70, 70, 55, 74, 18, 50], noto: 25, symp: 0, cred: 55, mandates: ['ministre'] },
  { id: 'darmanin', name: 'Gérald Darmanin', g: 'H', age: 44, party: null, role: 'Garde des Sceaux (divers droite)', bg: 'militant', ideo: I(30, 70, 10, 25, -10), s: [66, 72, 70, 55, 95, 35, 40, 75], noto: 88, symp: -20, cred: 55, traits: ['opportuniste'], mandates: ['ministre'] },
  { id: 'barrot', name: 'Jean-Noël Barrot', g: 'H', age: 43, party: 'fr_modem', role: 'Ministre des Affaires étrangères', bg: 'ingenieur', s: [45, 56, 74, 70, 58, 72, 18, 58], noto: 35, symp: -5, cred: 55, mandates: ['ministre'] },
  { id: 'bayrou', name: 'François Bayrou', g: 'H', age: 75, party: 'fr_modem', role: 'Président du MoDem, maire de Pau', bg: 'enseignant', s: [55, 62, 62, 64, 80, 45, 35, 72], noto: 95, symp: -35, cred: 45, mandates: ['maire:Pau'] },
  { id: 'fesneau', name: 'Marc Fesneau', g: 'H', age: 55, party: 'fr_modem', role: 'Président du groupe MoDem', bg: 'agriculteur', s: [46, 56, 66, 68, 55, 72, 18, 60], noto: 30, symp: -5, cred: 50, mandates: ['depute'] },
  { id: 'philippe', name: 'Édouard Philippe', g: 'H', age: 56, party: 'fr_hor', role: 'Président d\'Horizons, maire du Havre', bg: 'enarque', ideo: I(48, 32, -48, -2, 0), s: [70, 74, 80, 70, 82, 52, 20, 80], noto: 96, symp: 8, cred: 72, traits: ['calme', 'techno'], mandates: ['maire:Le Havre'] },
  { id: 'moutchou', name: 'Naïma Moutchou', g: 'F', age: 46, party: 'fr_hor', role: 'Ministre des Outre-mer', bg: 'avocat', s: [50, 60, 64, 66, 64, 70, 20, 48], noto: 25, symp: -2, cred: 48, mandates: ['ministre'] },
  { id: 'retailleau', name: 'Bruno Retailleau', g: 'H', age: 66, party: 'fr_lr', role: 'Président des Républicains, candidat', bg: 'entrepreneur', ideo: I(55, 75, 20, 55, -18), s: [55, 66, 70, 72, 78, 60, 22, 76], noto: 84, symp: -12, cred: 58 },
  { id: 'wauquiez', name: 'Laurent Wauquiez', g: 'H', age: 51, party: 'fr_lr', role: 'Président du groupe Droite républicaine', bg: 'enarque', s: [56, 66, 72, 58, 90, 40, 30, 74], noto: 78, symp: -30, cred: 52, traits: ['opportuniste'], mandates: ['depute'] },
  { id: 'bertrand', name: 'Xavier Bertrand', g: 'H', age: 61, party: 'fr_lr', role: 'Président des Hauts-de-France', bg: 'militant', s: [58, 62, 68, 64, 85, 40, 25, 70], noto: 80, symp: -5, cred: 58, mandates: ['region:Hauts-de-France'] },
  { id: 'pecresse', name: 'Valérie Pécresse', g: 'F', age: 59, party: 'fr_lr', role: 'Présidente d\'Île-de-France', bg: 'enarque', s: [48, 54, 72, 64, 72, 55, 20, 70], noto: 82, symp: -25, cred: 48, mandates: ['region:Île-de-France'] },
  { id: 'larcher', name: 'Gérard Larcher', g: 'H', age: 77, party: 'fr_lr', role: 'Président du Sénat', bg: 'medecin', s: [55, 62, 70, 66, 60, 60, 15, 90], noto: 60, symp: -5, cred: 65, mandates: ['senateur'] },
  { id: 'dati', name: 'Rachida Dati', g: 'F', age: 61, party: 'fr_lr', role: 'Conseillère de Paris', bg: 'avocat', s: [70, 70, 58, 45, 85, 35, 55, 65], noto: 92, symp: -20, cred: 40, traits: ['clivant', 'impulsif'] },
  { id: 'genevard', name: 'Annie Genevard', g: 'F', age: 70, party: 'fr_lr', role: 'Ministre de l\'Agriculture', bg: 'enseignant', s: [44, 52, 64, 68, 50, 66, 15, 58], noto: 30, symp: -5, cred: 50, mandates: ['ministre'] },
  { id: 'lisnard', name: 'David Lisnard', g: 'H', age: 57, party: 'fr_ne', role: 'Maire de Cannes, candidat', bg: 'entrepreneur', ideo: I(72, 45, -5, 28, -10), s: [66, 74, 72, 68, 82, 50, 30, 74], noto: 60, symp: 2, cred: 56, traits: ['tribun'], mandates: ['maire:Cannes'] },
  { id: 'ciotti', name: 'Éric Ciotti', g: 'H', age: 61, party: 'fr_udr', role: 'Président de l\'UDR, maire de Nice', bg: 'militant', s: [48, 58, 62, 55, 80, 35, 40, 60], noto: 82, symp: -30, cred: 40, traits: ['opportuniste'], mandates: ['maire:Nice'] },
  { id: 'zemmour', name: 'Éric Zemmour', g: 'H', age: 68, party: 'fr_rec', role: 'Président de Reconquête, candidat', bg: 'journaliste', s: [58, 80, 52, 58, 82, 50, 55, 40], noto: 97, symp: -50, cred: 32, traits: ['clivant'] },
  { id: 'knafo', name: 'Sarah Knafo', g: 'F', age: 33, party: 'fr_rec', role: 'Eurodéputée Reconquête', bg: 'enarque', s: [62, 72, 66, 60, 82, 70, 30, 45], noto: 45, symp: -25, cred: 38, mandates: ['depute_europeen'] },
  { id: 'marechal', name: 'Marion Maréchal', g: 'F', age: 37, party: 'fr_udr', role: 'Eurodéputée, alliée de l\'UDR', bg: 'heritier', s: [66, 70, 60, 62, 78, 45, 30, 50], noto: 78, symp: -28, cred: 40, mandates: ['depute_europeen'] },
  { id: 'dupont', name: 'Nicolas Dupont-Aignan', g: 'H', age: 65, party: 'fr_dlf', role: 'Président de DLF, candidat', bg: 'enarque', s: [50, 60, 58, 62, 70, 60, 35, 40], noto: 75, symp: -25, cred: 30 },
  { id: 'philippot', name: 'Florian Philippot', g: 'H', age: 45, party: 'fr_pat', role: 'Président des Patriotes, candidat', bg: 'enarque', s: [50, 66, 58, 55, 75, 50, 45, 30], noto: 65, symp: -35, cred: 22 },
  { id: 'villepin', name: 'Dominique de Villepin', g: 'H', age: 73, party: 'fr_fh', role: 'Fondateur de La France humaniste, candidat', bg: 'enarque', ideo: I(5, 15, 30, -5, 20), s: [72, 86, 76, 68, 72, 40, 45, 62], noto: 88, symp: 12, cred: 60, traits: ['tribun'] },
  { id: 'ruffin', name: 'François Ruffin', g: 'H', age: 51, party: null, role: 'Député, a retiré sa candidature', bg: 'journaliste', ideo: I(-65, -10, 30, -30, 40), s: [72, 76, 60, 74, 70, 45, 45, 45], noto: 70, symp: 5, cred: 42, mandates: ['depute'] },
  { id: 'payan', name: 'Benoît Payan', g: 'H', age: 48, party: 'fr_ps', role: 'Maire de Marseille', bg: 'militant', s: [58, 62, 64, 64, 66, 60, 25, 55], noto: 35, symp: 5, cred: 48, mandates: ['maire:Marseille'] },
];

/** Candidats à la présidentielle 2027 et sondages de départ (moyenne fin novembre 2026). */
export const FR_CANDIDATES: { pol: string; party: string; status: 'declare' | 'pressenti'; poll: number; promesses: number }[] = [
  { pol: 'lepen', party: 'fr_rn', status: 'declare', poll: 30, promesses: 300 },
  { pol: 'melenchon', party: 'fr_lfi', status: 'declare', poll: 18, promesses: 380 },
  { pol: 'philippe', party: 'fr_hor', status: 'pressenti', poll: 12.5, promesses: 150 },
  { pol: 'glucksmann', party: 'fr_ps', status: 'declare', poll: 11, promesses: 120 },
  { pol: 'lisnard', party: 'fr_ne', status: 'declare', poll: 10, promesses: 220 },
  { pol: 'retailleau', party: 'fr_lr', status: 'declare', poll: 5, promesses: 100 },
  { pol: 'zemmour', party: 'fr_rec', status: 'declare', poll: 4, promesses: 520 },
  { pol: 'attal', party: 'fr_re', status: 'declare', poll: 2.5, promesses: 150 },
  { pol: 'villepin', party: 'fr_fh', status: 'declare', poll: 2, promesses: 430 },
  { pol: 'tondelier', party: 'fr_eco', status: 'declare', poll: 2, promesses: 150 },
  { pol: 'roussel', party: 'fr_pcf', status: 'declare', poll: 1.5, promesses: 150 },
  { pol: 'dupont', party: 'fr_dlf', status: 'declare', poll: 0.5, promesses: 450 },
  { pol: 'arthaud', party: 'fr_lo', status: 'declare', poll: 0.5, promesses: 520 },
  { pol: 'philippot', party: 'fr_pat', status: 'declare', poll: 0.5, promesses: 260 },
];

/** Assemblée nationale (XVIIe législature), composition fin 2026. 3 sièges vacants. */
export const FR_AN: { id: string; name: string; short: string; color: string; seats: number; parties: string[]; pres?: string }[] = [
  { id: 'lfi', name: 'La France insoumise - NFP', short: 'LFI', color: '#cc2443', seats: 70, parties: ['fr_lfi'], pres: 'panot' },
  { id: 'gdr', name: 'Gauche démocrate et républicaine', short: 'GDR', color: '#dd0000', seats: 17, parties: ['fr_pcf'], pres: 'peu' },
  { id: 'ecos', name: 'Écologiste et social', short: 'EcoS', color: '#2fa84f', seats: 39, parties: ['fr_eco'], pres: 'chatelain' },
  { id: 'soc', name: 'Socialistes et apparentés', short: 'SOC', color: '#ed6b8c', seats: 67, parties: ['fr_ps', 'fr_pp'], pres: 'vallaud' },
  { id: 'liot', name: 'Libertés, indépendants, outre-mer et territoires', short: 'LIOT', color: '#d4a017', seats: 23, parties: [] },
  { id: 'dem', name: 'Les Démocrates', short: 'DEM', color: '#ff8c1a', seats: 37, parties: ['fr_modem'], pres: 'fesneau' },
  { id: 'epr', name: 'Ensemble pour la République', short: 'EPR', color: '#ffb400', seats: 90, parties: ['fr_re'], pres: 'attal' },
  { id: 'hor', name: 'Horizons et indépendants', short: 'HOR', color: '#2b9fd9', seats: 35, parties: ['fr_hor'] },
  { id: 'dr', name: 'Droite républicaine', short: 'DR', color: '#0066cc', seats: 46, parties: ['fr_lr'], pres: 'wauquiez' },
  { id: 'udr', name: 'Union des droites pour la République', short: 'UDR', color: '#24406f', seats: 17, parties: ['fr_udr'] },
  { id: 'rn', name: 'Rassemblement national', short: 'RN', color: '#1c2f8a', seats: 121, parties: ['fr_rn'], pres: 'lepen' },
  { id: 'ni', name: 'Non-inscrits', short: 'NI', color: '#8a8f98', seats: 12, parties: [] },
  { id: 'vac', name: 'Sièges vacants', short: 'Vac.', color: '#3a3f48', seats: 3, parties: [] },
];

/** Sénat après le renouvellement de septembre 2026 (groupe « UNT » : à vérifier). */
export const FR_SENAT: { id: string; name: string; short: string; color: string; seats: number; parties: string[] }[] = [
  { id: 'crce', name: 'Communiste, républicain, citoyen et écologiste - Kanaky', short: 'CRCE-K', color: '#dd0000', seats: 18, parties: ['fr_pcf'] },
  { id: 'gest', name: 'Écologiste - Solidarité et territoires', short: 'GEST', color: '#2fa84f', seats: 15, parties: ['fr_eco'] },
  { id: 'ser', name: 'Socialiste, écologiste et républicain', short: 'SER', color: '#ed6b8c', seats: 62, parties: ['fr_ps'] },
  { id: 'rdse', name: 'Rassemblement démocratique et social européen', short: 'RDSE', color: '#d4a017', seats: 18, parties: [] },
  { id: 'rdpi', name: 'Rassemblement des démocrates, progressistes et indépendants', short: 'RDPI', color: '#ffb400', seats: 16, parties: ['fr_re'] },
  { id: 'uc', name: 'Union centriste', short: 'UC', color: '#00a3e0', seats: 63, parties: ['fr_modem'] },
  { id: 'lirt', name: 'Les Indépendants - République et territoires', short: 'LIRT', color: '#2b9fd9', seats: 14, parties: ['fr_hor'] },
  { id: 'lr', name: 'Les Républicains', short: 'LR', color: '#0066cc', seats: 124, parties: ['fr_lr'] },
  { id: 'unt', name: 'Groupe UNT', short: 'UNT', color: '#1c2f8a', seats: 15, parties: ['fr_rn'] },
  { id: 'ni', name: 'Non-inscrits', short: 'NI', color: '#8a8f98', seats: 3, parties: [] },
];

/** Gouvernement Lecornu II (formé le 12 octobre 2025), composition au 29/11/2026. */
export const FR_GOV: { portfolio: string; pol: string }[] = [
  { portfolio: 'Premier ministre', pol: 'lecornu' },
  { portfolio: 'Intérieur', pol: 'nunez' },
  { portfolio: 'Économie et Finances', pol: 'lescure' },
  { portfolio: 'Justice', pol: 'darmanin' },
  { portfolio: 'Armées', pol: 'vautrin' },
  { portfolio: 'Affaires étrangères', pol: 'barrot' },
  { portfolio: 'Santé', pol: 'rist' },
  { portfolio: 'Comptes publics', pol: 'amiel' },
  { portfolio: 'Agriculture', pol: 'genevard' },
  { portfolio: 'Outre-mer', pol: 'moutchou' },
  { portfolio: 'Porte-parole', pol: 'bregeon' },
  { portfolio: 'Égalité femmes-hommes', pol: 'berge' },
];

export const PORTFOLIOS = [
  'Premier ministre', 'Intérieur', 'Économie et Finances', 'Justice', 'Armées', 'Affaires étrangères',
  'Santé', 'Éducation', 'Travail', 'Écologie', 'Comptes publics', 'Agriculture', 'Culture', 'Outre-mer', 'Porte-parole', 'Égalité femmes-hommes',
];

type MediaDef = { id: string; name: string; kind: 'tv' | 'radio' | 'presse' | 'web'; ideo: Partial<Ideo>; reach: number; aud: Record<string, number>; owner?: string; cred: number; tone: 'serieux' | 'populaire' | 'divertissement' | 'investigation' | 'jeune'; shows?: string[] };

export const FR_MEDIAS: MediaDef[] = [
  { id: 'tf1', name: 'TF1', kind: 'tv', ideo: { eco: 15, auth: 15 }, reach: 92, aud: { retraites: 1.3, employes: 1.2, ouvriers: 1.1 }, owner: 'Groupe Bouygues', cred: 65, tone: 'populaire', shows: ['le 20h', 'une interview spéciale'] },
  { id: 'fr2', name: 'France 2', kind: 'tv', ideo: { eco: -10, soc: -15 }, reach: 82, aud: { retraites: 1.4, intermediaires: 1.1 }, owner: 'France Télévisions', cred: 70, tone: 'serieux', shows: ['L\'Événement', 'Quelle époque !'] },
  { id: 'bfm', name: 'BFMTV', kind: 'tv', ideo: { eco: 20 }, reach: 72, aud: { cadres: 1.1, retraites: 1.2, artisans: 1.1 }, owner: 'CMA Media', cred: 55, tone: 'populaire', shows: ['BFM Politique', 'Face à Face'] },
  { id: 'cnews', name: 'CNews', kind: 'tv', ideo: { auth: 65, souv: 55, soc: 65, eco: 30 }, reach: 58, aud: { retraites: 1.6, artisans: 1.3, agriculteurs: 1.2, jeunes: 0.4 }, owner: 'Groupe Bolloré', cred: 35, tone: 'populaire', shows: ['L\'Heure des pros', 'Face à l\'info'] },
  { id: 'lci', name: 'LCI', kind: 'tv', ideo: { eco: 25, souv: -20 }, reach: 50, aud: { retraites: 1.4, cadres: 1.2 }, owner: 'Groupe TF1', cred: 60, tone: 'serieux', shows: ['LCI Soir'] },
  { id: 'franceinfo', name: 'franceinfo', kind: 'tv', ideo: { eco: -10, soc: -20 }, reach: 60, aud: { cadres: 1.3, intermediaires: 1.2 }, owner: 'Radio France / FTV', cred: 72, tone: 'serieux', shows: ['les Informés'] },
  { id: 'inter', name: 'France Inter', kind: 'radio', ideo: { eco: -20, soc: -40, env: 30, souv: -30 }, reach: 72, aud: { cadres: 1.6, intermediaires: 1.4, ouvriers: 0.5 }, owner: 'Radio France', cred: 70, tone: 'serieux', shows: ['la matinale', 'l\'interview de 8h20'] },
  { id: 'rtl', name: 'RTL', kind: 'radio', ideo: { eco: 15, auth: 20 }, reach: 60, aud: { retraites: 1.3, employes: 1.2 }, owner: 'M6', cred: 62, tone: 'populaire', shows: ['l\'invité de 7h50'] },
  { id: 'europe1', name: 'Europe 1', kind: 'radio', ideo: { auth: 55, soc: 55, souv: 40 }, reach: 38, aud: { retraites: 1.5, artisans: 1.3 }, owner: 'Groupe Bolloré', cred: 42, tone: 'populaire', shows: ['la grande interview'] },
  { id: 'rmc', name: 'RMC', kind: 'radio', ideo: { eco: 20, auth: 25 }, reach: 52, aud: { ouvriers: 1.4, artisans: 1.4, employes: 1.2 }, owner: 'CMA Media', cred: 55, tone: 'populaire', shows: ['Apolline Matin', 'les Grandes Gueules'] },
  { id: 'monde', name: 'Le Monde', kind: 'presse', ideo: { eco: -5, soc: -30, souv: -45 }, reach: 62, aud: { cadres: 1.8, intermediaires: 1.3, jeunes: 1.1 }, cred: 80, tone: 'serieux' },
  { id: 'figaro', name: 'Le Figaro', kind: 'presse', ideo: { eco: 55, auth: 45, soc: 40 }, reach: 58, aud: { cadres: 1.4, retraites: 1.5, artisans: 1.3 }, owner: 'Groupe Dassault', cred: 72, tone: 'serieux' },
  { id: 'libe', name: 'Libération', kind: 'presse', ideo: { eco: -40, soc: -60, auth: -40 }, reach: 38, aud: { cadres: 1.4, jeunes: 1.3, intermediaires: 1.2 }, cred: 65, tone: 'serieux' },
  { id: 'parisien', name: 'Le Parisien', kind: 'presse', ideo: { eco: 10 }, reach: 55, aud: { employes: 1.2, retraites: 1.2 }, owner: 'LVMH', cred: 65, tone: 'populaire' },
  { id: 'echos', name: 'Les Échos', kind: 'presse', ideo: { eco: 65, souv: -40 }, reach: 30, aud: { cadres: 2, artisans: 1.5 }, owner: 'LVMH', cred: 75, tone: 'serieux' },
  { id: 'mediapart', name: 'Mediapart', kind: 'web', ideo: { eco: -50, soc: -50 }, reach: 35, aud: { cadres: 1.3, intermediaires: 1.3, jeunes: 1.2 }, cred: 75, tone: 'investigation' },
  { id: 'canard', name: 'Le Canard enchaîné', kind: 'presse', ideo: { auth: -30 }, reach: 35, aud: { retraites: 1.3, cadres: 1.2 }, cred: 78, tone: 'investigation' },
  { id: 'jdd', name: 'Le JDD', kind: 'presse', ideo: { auth: 65, soc: 65, souv: 50 }, reach: 28, aud: { retraites: 1.6, artisans: 1.3 }, owner: 'Groupe Bolloré', cred: 38, tone: 'populaire' },
  { id: 'point', name: 'Le Point', kind: 'presse', ideo: { eco: 50, auth: 30 }, reach: 32, aud: { cadres: 1.5, retraites: 1.3 }, cred: 65, tone: 'serieux' },
  { id: 'marianne', name: 'Marianne', kind: 'presse', ideo: { souv: 50, eco: -15 }, reach: 22, aud: { intermediaires: 1.2, retraites: 1.2 }, cred: 58, tone: 'serieux' },
  { id: 'huma', name: 'L\'Humanité', kind: 'presse', ideo: { eco: -85 }, reach: 14, aud: { ouvriers: 1.4, employes: 1.2 }, cred: 55, tone: 'serieux' },
  { id: 'hugo', name: 'HugoDécrypte', kind: 'web', ideo: { soc: -15, env: 25 }, reach: 66, aud: { jeunes: 3.5, cadres: 1.1, retraites: 0.15 }, cred: 68, tone: 'jeune', shows: ['une interview longue sur YouTube'] },
  { id: 'brut', name: 'Brut', kind: 'web', ideo: { soc: -35, env: 35 }, reach: 52, aud: { jeunes: 3, retraites: 0.2 }, cred: 55, tone: 'jeune', shows: ['un entretien face caméra'] },
  { id: 'quotidien', name: 'Quotidien (TMC)', kind: 'tv', ideo: { soc: -45, auth: -30 }, reach: 42, aud: { jeunes: 1.8, cadres: 1.3, retraites: 0.6 }, owner: 'Groupe TF1', cred: 48, tone: 'divertissement', shows: ['le plateau de Yann Barthès'] },
];

export const FR_CITIES = ['Paris', 'Marseille', 'Lyon', 'Toulouse', 'Nice', 'Nantes', 'Montpellier', 'Strasbourg', 'Bordeaux', 'Lille', 'Rennes', 'Reims', 'Le Havre', 'Saint-Étienne', 'Toulon', 'Grenoble', 'Dijon', 'Angers', 'Nîmes', 'Clermont-Ferrand', 'Brest', 'Limoges', 'Perpignan', 'Metz', 'Besançon', 'Orléans', 'Rouen', 'Mulhouse', 'Caen', 'Nancy', 'Amiens', 'Roubaix', 'Saint-Denis', 'Calais', 'Ajaccio', 'Pointe-à-Pitre', 'Nouméa'];
export const FR_REGIONS = ['Hauts-de-France', 'Grand Est', 'Normandie', 'Bretagne', 'Pays de la Loire', 'Centre-Val de Loire', 'Bourgogne-Franche-Comté', 'Auvergne-Rhône-Alpes', 'Nouvelle-Aquitaine', 'Occitanie', 'Provence-Alpes-Côte d\'Azur', 'Corse', 'Île-de-France', 'Outre-mer'];

/** Contexte de départ, résumé pour le briefing d'ouverture. */
export const FR_CONTEXT = [
  'Gouvernement Lecornu II depuis le 12 octobre 2025 : pas de majorité, sept motions de censure rejetées.',
  'Loi de fin de gestion 2026 adoptée le 24 novembre sans 49.3. Déficit public attendu à 5,4 % du PIB. Le budget 2027 est en discussion au Sénat.',
  'Présidentielle les 18 avril et 2 mai 2027. Emmanuel Macron ne peut pas se représenter.',
  'Marine Le Pen éligible depuis l\'arrêt d\'appel du 7 juillet 2026 (elle s\'est pourvue en cassation). Elle est la candidate du RN.',
  'Raphaël Glucksmann a gagné la primaire du PS le 11 octobre avec 66 %. François Ruffin a retiré sa candidature le 21 novembre. Dominique de Villepin est entré en campagne le 20 novembre.',
  'David Lisnard (Nouvelle Énergie) monte dans les sondages. Édouard Philippe baisse.',
  'Mouvement lycéen et étudiant depuis septembre, colère contre la vie chère, manifestations le 17 octobre.',
  'Monde : guerre en Ukraine (les pourparlers d\'Abu Dhabi n\'ont rien donné), blocage du détroit d\'Ormuz après la guerre d\'Iran, Israël sans majorité après les élections du 27 octobre, Démocrates majoritaires au Congrès américain.',
];
