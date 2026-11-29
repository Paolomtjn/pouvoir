import type { Ideo } from '../engine/types';

export interface LawDef {
  id: string;
  name: string;
  desc: string;
  ideo: Partial<Ideo>;
  portfolio: string;
  fx: {
    growth?: number; // points de croissance / an
    unemployment?: number;
    deficit?: number; // points de PIB
    stability?: number;
    democracy?: number;
    seg?: Record<string, number>; // image auprès des segments
    approval?: number;
    tension?: number; // tension sociale (risque de grève)
  };
  constitutional?: boolean; // exige 3/5 du Congrès ou un référendum
  authoritarian?: boolean;
}

export const LAWS: LawDef[] = [
  { id: 'loi_finances', name: 'Loi de finances (budget de l\'année)', desc: 'Le budget annuel de l\'État. Le 49.3 est utilisable sans limite pour ce texte.', ideo: {}, portfolio: 'Économie et Finances', fx: { stability: 2 } },
  { id: 'smic', name: 'Hausse du SMIC de 10 %', desc: 'SMIC porté à 1 600 € net.', ideo: { eco: -70 }, portfolio: 'Travail', fx: { growth: -0.2, unemployment: 0.3, deficit: 0.2, seg: { ouvriers: 8, employes: 8, precaires: 6, artisans: -8 }, tension: -10 } },
  { id: 'retraites62', name: 'Abrogation de la réforme des retraites', desc: 'Retour de l\'âge légal à 62 ans.', ideo: { eco: -55 }, portfolio: 'Travail', fx: { deficit: 0.6, growth: -0.1, seg: { ouvriers: 10, employes: 8, retraites: 3, cadres: -4 }, tension: -15 } },
  { id: 'retraites65', name: 'Retraite à 65 ans', desc: 'Report de l\'âge légal à 65 ans.', ideo: { eco: 75 }, portfolio: 'Travail', fx: { deficit: -0.5, growth: 0.1, seg: { ouvriers: -12, employes: -10, cadres: 2, artisans: 4 }, tension: 30 } },
  { id: 'baisse_ir', name: 'Baisse de l\'impôt sur le revenu', desc: '-10 % sur les trois premières tranches.', ideo: { eco: 60 }, portfolio: 'Économie et Finances', fx: { deficit: 0.5, growth: 0.2, seg: { intermediaires: 5, cadres: 6, retraites: 3 } } },
  { id: 'taxe_riches', name: 'Taxe sur les très hauts patrimoines', desc: '2 % minimum sur les patrimoines de plus de 100 M€.', ideo: { eco: -70 }, portfolio: 'Économie et Finances', fx: { deficit: -0.3, growth: -0.1, seg: { ouvriers: 4, employes: 4, precaires: 4, artisans: -3, cadres: -2 } } },
  { id: 'rigueur', name: 'Plan d\'économies de 40 milliards', desc: 'Gel des dépenses, non-remplacement de fonctionnaires.', ideo: { eco: 80 }, portfolio: 'Comptes publics', fx: { deficit: -1.2, growth: -0.4, unemployment: 0.3, seg: { intermediaires: -8, employes: -6, artisans: 4, cadres: 3 }, tension: 25 } },
  { id: 'relance', name: 'Plan de relance de 50 milliards', desc: 'Investissement public massif dans l\'industrie et les infrastructures.', ideo: { eco: -50 }, portfolio: 'Économie et Finances', fx: { deficit: 1.4, growth: 0.7, unemployment: -0.5, seg: { ouvriers: 5, employes: 4 } } },
  { id: 'immigration', name: 'Loi immigration très restrictive', desc: 'Fin du regroupement familial, durcissement de l\'asile.', ideo: { auth: 70, souv: 80, soc: 50 }, portfolio: 'Intérieur', fx: { seg: { retraites: 6, ouvriers: 6, artisans: 4, cadres: -6, jeunes: -10 }, stability: -2, tension: 10 } },
  { id: 'regularisation', name: 'Régularisation des travailleurs sans papiers', desc: 'Titre de séjour pour les métiers en tension.', ideo: { souv: -60, soc: -50 }, portfolio: 'Intérieur', fx: { growth: 0.1, seg: { jeunes: 6, cadres: 3, retraites: -8, ouvriers: -6 } } },
  { id: 'police', name: 'Loi de programmation sécurité', desc: '+20 000 policiers et gendarmes, peines planchers.', ideo: { auth: 75 }, portfolio: 'Intérieur', fx: { deficit: 0.2, seg: { retraites: 6, artisans: 4, jeunes: -5 }, stability: 2 } },
  { id: 'nucleaire', name: 'Programme nucléaire : 14 EPR', desc: 'Relance massive du nucléaire civil.', ideo: { env: -20, souv: 30 }, portfolio: 'Écologie', fx: { deficit: 0.3, growth: 0.2, seg: { ouvriers: 3, cadres: 2, jeunes: -3 } } },
  { id: 'planif_eco', name: 'Planification écologique', desc: '100 Md€ sur 5 ans pour la rénovation et les transports.', ideo: { env: 90, eco: -40 }, portfolio: 'Écologie', fx: { deficit: 0.8, growth: 0.3, seg: { jeunes: 10, cadres: 4, agriculteurs: -6, artisans: -3 } } },
  { id: 'carburant', name: 'Baisse des taxes sur le carburant', desc: 'TVA réduite sur l\'essence pendant la crise d\'Ormuz.', ideo: { env: -60, eco: -20 }, portfolio: 'Économie et Finances', fx: { deficit: 0.4, seg: { ouvriers: 8, employes: 6, agriculteurs: 8, retraites: 4, jeunes: -3 }, tension: -12 } },
  { id: 'proportionnelle', name: 'Proportionnelle aux législatives', desc: 'Scrutin proportionnel départemental.', ideo: { auth: -30 }, portfolio: 'Intérieur', fx: { democracy: 3, stability: -3 } },
  { id: 'referendum_ric', name: 'Référendum d\'initiative citoyenne', desc: 'Les citoyens peuvent provoquer un référendum avec 700 000 signatures.', ideo: { auth: -40, souv: 30 }, portfolio: 'Intérieur', fx: { democracy: 4, stability: -2, seg: { ouvriers: 5, employes: 5 } }, constitutional: true },
  { id: 'fin_vie', name: 'Aide active à mourir', desc: 'Légalisation encadrée.', ideo: { soc: -60 }, portfolio: 'Santé', fx: { seg: { cadres: 4, jeunes: 3, retraites: -2 } } },
  { id: 'hopital', name: 'Plan hôpital et déserts médicaux', desc: '20 Md€ et obligation d\'installation des jeunes médecins.', ideo: { eco: -50 }, portfolio: 'Santé', fx: { deficit: 0.5, seg: { retraites: 6, intermediaires: 4, agriculteurs: 4 } } },
  { id: 'ecole', name: 'Réforme de l\'école : autorité et uniforme', desc: 'Uniforme, interdiction des téléphones, examens d\'entrée en 6e.', ideo: { auth: 60, soc: 50 }, portfolio: 'Éducation', fx: { seg: { retraites: 5, artisans: 3, jeunes: -8, intermediaires: -3 } } },
  { id: 'reseaux15', name: 'Interdiction des réseaux sociaux avant 15 ans', desc: 'Vérification d\'âge obligatoire.', ideo: { auth: 40 }, portfolio: 'Éducation', fx: { seg: { retraites: 4, intermediaires: 3, jeunes: -6 } } },
  { id: 'ia', name: 'Plan IA France 2030', desc: '30 Md€ pour les data centers, les start-up et la formation.', ideo: { eco: 40, souv: 20 }, portfolio: 'Économie et Finances', fx: { deficit: 0.3, growth: 0.4, seg: { cadres: 6, jeunes: 3 } } },
  { id: 'defense', name: 'Loi de programmation militaire renforcée', desc: 'Défense à 3,5 % du PIB.', ideo: { auth: 40, souv: -10 }, portfolio: 'Armées', fx: { deficit: 0.6, growth: 0.1, stability: 3, seg: { retraites: 3 } } },
  { id: 'agri', name: 'Loi d\'urgence agricole', desc: 'Prix planchers, moins de normes, refus du Mercosur.', ideo: { souv: 50, env: -40 }, portfolio: 'Agriculture', fx: { deficit: 0.1, seg: { agriculteurs: 18, retraites: 2, jeunes: -2 }, tension: -8 } },
  { id: 'logement', name: 'Encadrement des loyers généralisé', desc: 'Plafonnement des loyers dans toutes les zones tendues.', ideo: { eco: -60 }, portfolio: 'Économie et Finances', fx: { seg: { jeunes: 8, employes: 4, artisans: -4, retraites: -2 } } },
  // Mesures qui font glisser vers l'autoritarisme
  { id: 'etat_urgence', name: 'État d\'urgence permanent', desc: 'Pouvoirs de police élargis sans juge.', ideo: { auth: 90 }, portfolio: 'Intérieur', fx: { democracy: -10, stability: 4, seg: { jeunes: -8, cadres: -5, retraites: 3 } }, authoritarian: true },
  { id: 'controle_media', name: 'Reprise en main de l\'audiovisuel public', desc: 'Nomination directe des dirigeants par l\'exécutif, fin de l\'indépendance éditoriale.', ideo: { auth: 80 }, portfolio: 'Culture', fx: { democracy: -12, seg: { cadres: -8, jeunes: -5 } }, authoritarian: true },
  { id: 'interdiction_manifs', name: 'Interdiction des manifestations', desc: 'Toute manifestation doit être autorisée par le préfet.', ideo: { auth: 90 }, portfolio: 'Intérieur', fx: { democracy: -12, stability: 3, tension: -20, seg: { jeunes: -12, ouvriers: -5 } }, authoritarian: true },
  { id: 'surveillance', name: 'Surveillance algorithmique de masse', desc: 'Caméras à reconnaissance faciale partout.', ideo: { auth: 85 }, portfolio: 'Intérieur', fx: { democracy: -8, stability: 3, seg: { jeunes: -6, retraites: 3 } }, authoritarian: true },
  { id: 'justice_ordres', name: 'Mise au pas de la justice', desc: 'Le parquet devient directement aux ordres du gouvernement.', ideo: { auth: 90 }, portfolio: 'Justice', fx: { democracy: -14, stability: 2 }, authoritarian: true },
  { id: 'mandat_illimite', name: 'Suppression de la limite de mandats', desc: 'Révision constitutionnelle : le président peut se représenter sans limite.', ideo: { auth: 85 }, portfolio: 'Justice', fx: { democracy: -15 }, constitutional: true, authoritarian: true },
  { id: 'report_elections', name: 'Report des élections', desc: 'Les prochaines élections sont reportées « en raison des circonstances ».', ideo: { auth: 100 }, portfolio: 'Intérieur', fx: { democracy: -25, stability: -8, seg: { jeunes: -15, cadres: -10, intermediaires: -8 } }, authoritarian: true },
  { id: 'dissolution_opposition', name: 'Dissolution des partis d\'opposition', desc: 'Les principaux partis d\'opposition sont dissous pour « menace à l\'ordre public ».', ideo: { auth: 100 }, portfolio: 'Intérieur', fx: { democracy: -30, stability: -10 }, authoritarian: true },
  // Retour à la démocratie
  { id: 'independance_justice', name: 'Indépendance totale de la justice', desc: 'Le parquet n\'est plus nommé par le gouvernement.', ideo: { auth: -40 }, portfolio: 'Justice', fx: { democracy: 8, seg: { cadres: 3 } } },
  { id: 'liberte_presse', name: 'Loi sur la liberté de la presse', desc: 'Contre la concentration des médias, protection des sources.', ideo: { auth: -40, eco: -20 }, portfolio: 'Culture', fx: { democracy: 7, seg: { cadres: 3, jeunes: 2 } } },
];

export const LAW_BY_ID: Record<string, LawDef> = Object.fromEntries(LAWS.map((l) => [l.id, l]));
