// ÉQUILIBRAGE (idée X-04) — les chiffres importants des nouvelles mécaniques, réunis au même endroit.
// Change une valeur ici pour régler le jeu sans fouiller le code.

export const BALANCE = {
  // Opinion
  voteUtile: 0.45, // force du vote utile dans les 90 derniers jours avant le 1er tour (B-14)
  voteUtileDays: 90,
  front: 0.55, // force initiale du front républicain au 2nd tour (B-15)
  frontDecayPerYear: 0.08,
  enthusiasmWeight: 0.3, // effet de l'enthousiasme de la base sur le vote (A-12)
  statureWeight2: 0.012, // effet de la stature au 2nd tour (A-01)

  // Campagne (K-01, K-03, G-28)
  parrainagesDeptsMin: 30,
  plafond1: 16.851, // plafond des dépenses du 1er tour (M€)
  plafond2: 22.509, // plafond pour un finaliste (M€)
  rembourseSeuil: 5, // % pour être remboursé à 47,5 %
  rembourseHaut: 0.475,
  rembourseBas: 0.0475,
  coutMeeting: 0.35,
  coutTournee: 0.06,
  arcomInterview: 12, // minutes comptées par interview
  arcomLong: 30,
  arcomTolerance: 1.45, // au-delà de 1,45× la moyenne, les chaînes ne peuvent plus t'inviter

  // Gouvernement (A-54, L-06)
  graceDays: 100,
  graceVoteBonus: 0.28,

  // Parti (A-51)
  confianceStart: 62,
  confiancePutsch: 25,

  // Tentations (Y)
  secretLeakBase: [0, 0.01, 0.018, 0.028, 0.04, 0.055], // probabilité de fuite par mois selon le niveau 1-5
  secretInvestigation: 0.6, // chance qu'une fuite déclenche une enquête
  trapChance: 0.18, // part des offres qui sont des pièges
};
