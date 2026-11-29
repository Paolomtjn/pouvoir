import type { AxisKey, Ideo } from '../engine/types';
import themes2 from './json/themes-tome2.json';

export interface Stance {
  id: string;
  label: string; // étiquette courte (affichée comme tag)
  text: string; // ce que tu réponds
  quote: string; // la phrase qui fera le titre
  ideo: Partial<Ideo>;
}

export interface Theme {
  id: string;
  name: string;
  axis: AxisKey[];
  questions: string[];
  stances: Stance[];
  mediaBias?: string[]; // médias qui adorent ce sujet
}

export const THEMES: Theme[] = [
  {
    id: 'pouvoir_achat', name: 'Pouvoir d\'achat', axis: ['eco'],
    questions: ['Les Français n\'arrivent plus à boucler les fins de mois. Qu\'est-ce que vous faites, concrètement, dès le premier jour ?', 'Le plein d\'essence dépasse les 100 euros avec la crise d\'Ormuz. Votre solution ?', 'Les manifestations contre la vie chère continuent. Vous êtes du côté des manifestants ?'],
    stances: [
      { id: 'blocage', label: 'Blocage des prix', text: 'Je bloque les prix de l\'énergie et de 100 produits de première nécessité. Tout de suite.', quote: 'Je bloquerai les prix dès le premier jour', ideo: { eco: -75 } },
      { id: 'smic', label: 'Hausse des salaires', text: 'Il faut augmenter le SMIC et indexer les salaires sur l\'inflation.', quote: 'Le travail doit payer, le SMIC doit augmenter', ideo: { eco: -55 } },
      { id: 'charges', label: 'Baisse des charges', text: 'On baisse les cotisations pour que le salaire net augmente sans tuer les entreprises.', quote: 'Moins de charges, plus de salaire net', ideo: { eco: 60 } },
      { id: 'tva_carbu', label: 'Taxes carburant', text: 'Je baisse la TVA sur l\'essence et les factures. L\'État se gave sur le dos des Français.', quote: 'L\'État se gave sur l\'essence', ideo: { eco: -15, env: -60, souv: 20 } },
    ],
  },
  {
    id: 'dette', name: 'Dette et déficit', axis: ['eco'],
    questions: ['3 400 milliards de dette, un déficit à 5,4 %. Vous allez couper où ?', 'Les agences de notation menacent la France. Faut-il un plan de rigueur ?'],
    mediaBias: ['echos', 'figaro', 'point', 'bfm'],
    stances: [
      { id: 'rigueur', label: 'Rigueur', text: 'On réduit la dépense publique : moins de fonctionnaires, moins de normes, moins de gaspillage.', quote: 'Il faut baisser la dépense publique, point', ideo: { eco: 75 } },
      { id: 'riches', label: 'Taxer les plus riches', text: 'On va chercher l\'argent là où il est : les superprofits et les très grandes fortunes.', quote: 'Les milliardaires doivent payer', ideo: { eco: -75 } },
      { id: 'croissance', label: 'Miser sur la croissance', text: 'La dette se rembourse avec de la croissance, pas avec de l\'austérité.', quote: 'La croissance, pas l\'austérité', ideo: { eco: 20 } },
      { id: 'europe_dette', label: 'Dette européenne', text: 'L\'Europe doit s\'endetter en commun pour investir, comme pendant le Covid.', quote: 'Une dette européenne pour investir', ideo: { souv: -70, eco: -20 } },
    ],
  },
  {
    id: 'retraites', name: 'Retraites', axis: ['eco'],
    questions: ['La réforme des retraites est suspendue. Vous revenez à 62, 64, ou vous allez plus loin ?', 'Le système de retraites est-il viable ?'],
    stances: [
      { id: 'r60', label: 'Retour à 60 ans', text: 'Retraite à 60 ans pour ceux qui ont commencé tôt. C\'est une question de justice.', quote: 'La retraite à 60 ans, c\'est possible', ideo: { eco: -80 } },
      { id: 'r62', label: 'Abroger la réforme', text: 'J\'abroge la réforme de 2023 et je reviens à 62 ans.', quote: 'J\'abrogerai la réforme des retraites', ideo: { eco: -45, souv: 15 } },
      { id: 'r64', label: 'Garder 64 ans', text: 'On ne touche plus à rien, il faut de la stabilité.', quote: 'Stop au yo-yo sur les retraites', ideo: { eco: 30 } },
      { id: 'r65', label: '65 ans et capitalisation', text: 'Il faudra aller à 65 ans et introduire une part de capitalisation.', quote: 'Il faudra travailler plus longtemps', ideo: { eco: 80 } },
    ],
  },
  {
    id: 'immigration', name: 'Immigration', axis: ['souv', 'auth', 'soc'],
    questions: ['Faut-il un référendum sur l\'immigration ?', 'Les arrivées par la Manche ont encore augmenté. Votre réponse ?', 'Vous êtes pour ou contre la suppression du droit du sol ?'],
    mediaBias: ['cnews', 'europe1', 'jdd', 'figaro', 'rmc'],
    stances: [
      { id: 'referendum', label: 'Référendum, immigration zéro', text: 'Un référendum, la fin du regroupement familial, la priorité nationale. Les Français décideront.', quote: 'Je donnerai la parole au peuple sur l\'immigration', ideo: { auth: 70, souv: 90, soc: 65 } },
      { id: 'fermete', label: 'Fermeté républicaine', text: 'Appliquer les OQTF, contrôler nos frontières, mais rester un État de droit.', quote: 'Fermeté, mais dans le respect du droit', ideo: { auth: 55, souv: 35, soc: 20 } },
      { id: 'integration', label: 'Intégration', text: 'Le sujet, c\'est l\'intégration : la langue, le travail, l\'école. Pas les fantasmes.', quote: 'Le vrai sujet, c\'est l\'intégration', ideo: { souv: -25, soc: -30, auth: 10 } },
      { id: 'accueil', label: 'Accueil et régularisation', text: 'Les travailleurs sans papiers font tourner nos hôpitaux et nos chantiers. On les régularise.', quote: 'Régularisons ceux qui travaillent', ideo: { souv: -65, soc: -60, auth: -40 } },
    ],
  },
  {
    id: 'securite', name: 'Sécurité', axis: ['auth'],
    questions: ['Encore une attaque au couteau ce week-end. Qu\'est-ce que vous changez ?', 'Le narcotrafic gangrène des villes entières. Faut-il l\'armée dans les quartiers ?'],
    mediaBias: ['cnews', 'europe1', 'rmc', 'tf1', 'jdd'],
    stances: [
      { id: 'tolerance0', label: 'Tolérance zéro', text: 'Peines planchers, majorité pénale à 16 ans, l\'armée contre le narcotrafic s\'il le faut.', quote: 'Tolérance zéro, l\'impunité c\'est fini', ideo: { auth: 90, soc: 40 } },
      { id: 'justice_rapide', label: 'Justice rapide', text: 'Des comparutions immédiates, des prisons construites, des peines exécutées.', quote: 'Une peine prononcée doit être exécutée', ideo: { auth: 65 } },
      { id: 'proximite', label: 'Police de proximité', text: 'Remettre des policiers dans les quartiers, au contact, et des éducateurs à côté.', quote: 'Remettons la police au contact', ideo: { auth: 25, eco: -25 } },
      { id: 'prevention', label: 'Prévention', text: 'La répression seule a échoué. Prévention, éducation, services publics.', quote: 'La répression seule a échoué', ideo: { auth: -45, eco: -30 } },
    ],
  },
  {
    id: 'ecologie', name: 'Écologie et énergie', axis: ['env'],
    questions: ['L\'été 2026 a encore battu des records de chaleur. Vous faites quoi pour le climat ?', 'Nucléaire ou renouvelables ?'],
    mediaBias: ['inter', 'libe', 'hugo', 'brut', 'monde'],
    stances: [
      { id: 'urgence', label: 'Urgence climatique', text: 'Planification écologique, 100 milliards d\'investissement, fin des vols intérieurs courts.', quote: 'L\'urgence climatique n\'attend pas', ideo: { env: 90, eco: -45 } },
      { id: 'nucleaire', label: 'Nucléaire', text: 'Le nucléaire, c\'est notre souveraineté et notre électricité décarbonée. 14 réacteurs.', quote: 'Le nucléaire est notre atout', ideo: { env: -10, souv: 35, eco: 10 } },
      { id: 'innovation', label: 'Écologie de l\'innovation', text: 'L\'écologie par la technologie et l\'industrie, pas par la décroissance.', quote: 'L\'écologie sans la décroissance', ideo: { env: 30, eco: 45 } },
      { id: 'anti_punitive', label: 'Contre l\'écologie punitive', text: 'Les ZFE, les interdictions, ça suffit. On arrête d\'emmerder les Français qui roulent au diesel.', quote: 'Stop à l\'écologie punitive', ideo: { env: -70, auth: 10 } },
    ],
  },
  {
    id: 'europe', name: 'Europe', axis: ['souv'],
    questions: ['Faut-il plus ou moins d\'Europe ?', 'Vous signeriez le traité avec le Mercosur ?'],
    stances: [
      { id: 'federal', label: 'Plus d\'Europe', text: 'Défense commune, dette commune, industrie commune. Seuls, nous ne pesons rien face à Trump et Xi.', quote: 'Seuls, nous ne pesons rien', ideo: { souv: -85 } },
      { id: 'reforme', label: 'Réformer l\'UE', text: 'Garder l\'Europe, mais protéger nos agriculteurs et nos industries. Non au Mercosur.', quote: 'Une Europe qui protège', ideo: { souv: 15, eco: -10 } },
      { id: 'nations', label: 'Europe des nations', text: 'La primauté du droit français, la fin de la Commission toute-puissante.', quote: 'La France d\'abord, l\'Europe ensuite', ideo: { souv: 65, auth: 50, soc: 40 } },
      { id: 'frexit', label: 'Frexit', text: 'Les Français doivent pouvoir voter pour sortir de l\'Union européenne.', quote: 'Un référendum sur le Frexit', ideo: { souv: 100, auth: 30, eco: -20 } },
    ],
  },
  {
    id: 'ukraine', name: 'Guerre en Ukraine', axis: ['souv', 'auth'],
    questions: ['Les négociations d\'Abu Dhabi n\'ont rien donné. La France doit-elle envoyer des troupes ?', 'Faut-il continuer à armer l\'Ukraine ?'],
    stances: [
      { id: 'soutien', label: 'Soutien total', text: 'Armes, argent, garanties de sécurité. Si l\'Ukraine tombe, nous sommes les suivants.', quote: 'Si l\'Ukraine tombe, nous sommes les suivants', ideo: { souv: -65, auth: 30 } },
      { id: 'troupes', label: 'Troupes européennes', text: 'Je suis prêt à déployer des soldats français pour garantir un cessez-le-feu.', quote: 'Prêt à envoyer des soldats', ideo: { souv: -60, auth: 55 } },
      { id: 'negocier', label: 'Négocier', text: 'Il faut parler avec Moscou et obtenir un cessez-le-feu, la guerre ruine l\'Europe.', quote: 'Il faut négocier avec Moscou', ideo: { souv: 45 } },
      { id: 'neutre', label: 'Pas notre guerre', text: 'Ce n\'est pas notre guerre. Chaque euro doit aller aux Français.', quote: 'Ce n\'est pas notre guerre', ideo: { souv: 80, eco: -10 } },
    ],
  },
  {
    id: 'moyen_orient', name: 'Moyen-Orient (Gaza, Iran, Ormuz)', axis: ['souv', 'soc'],
    questions: ['Le détroit d\'Ormuz est quasiment fermé. La France doit-elle participer à une opération navale ?', 'Gaza, Liban, Iran : quelle position pour la France ?'],
    stances: [
      { id: 'paix', label: 'Cessez-le-feu partout', text: 'Cessez-le-feu immédiat, reconnaissance de la Palestine, la France doit parler à tout le monde.', quote: 'La France doit être la voix de la paix', ideo: { soc: -40, souv: 10, auth: -20 } },
      { id: 'occident', label: 'Bloc occidental', text: 'Aux côtés de nos alliés face au régime iranien. La liberté de navigation n\'est pas négociable.', quote: 'Fermeté face au régime iranien', ideo: { auth: 50, souv: -30, soc: 20 } },
      { id: 'gaulliste', label: 'Voie gaulliste', text: 'Une diplomatie indépendante, ni alignée sur Washington, ni naïve face à Téhéran.', quote: 'Une France indépendante', ideo: { souv: 55, auth: 10 } },
      { id: 'energie', label: 'Priorité énergie', text: 'Ma priorité : sécuriser notre énergie et protéger les Français de la flambée des prix.', quote: 'Protéger les Français de la flambée', ideo: { eco: 10, souv: 30, env: -30 } },
    ],
  },
  {
    id: 'ecole', name: 'École et jeunesse', axis: ['soc', 'auth'],
    questions: ['Le niveau scolaire s\'effondre et les lycéens manifestent depuis septembre. Que proposez-vous ?', 'Faut-il interdire les réseaux sociaux aux moins de 15 ans ?'],
    mediaBias: ['hugo', 'brut', 'inter'],
    stances: [
      { id: 'autorite', label: 'Autorité et uniforme', text: 'Uniforme, respect des profs, retour aux fondamentaux. L\'école n\'est pas un lieu de débat.', quote: 'Remettons de l\'autorité à l\'école', ideo: { auth: 65, soc: 55 } },
      { id: 'moyens', label: 'Des moyens', text: 'Des classes à 20, des profs mieux payés. On écoute la jeunesse qui manifeste.', quote: 'J\'entends la jeunesse', ideo: { eco: -55, auth: -20 } },
      { id: 'ecrans', label: 'Interdire les écrans', text: 'Interdiction des réseaux sociaux avant 15 ans, vraiment appliquée.', quote: 'Pas de réseaux sociaux avant 15 ans', ideo: { auth: 45, soc: 20 } },
      { id: 'liberte', label: 'Autonomie et innovation', text: 'Plus d\'autonomie aux établissements, l\'IA au service des élèves.', quote: 'Libérons l\'école', ideo: { eco: 40, soc: -20 } },
    ],
  },
  {
    id: 'sante', name: 'Santé et hôpital', axis: ['eco'],
    questions: ['Des urgences ferment tout l\'été. Vous faites quoi pour l\'hôpital ?', '8 millions de Français vivent dans un désert médical. Faut-il obliger les médecins à s\'installer ?'],
    stances: [
      { id: 'hopital', label: 'Plan hôpital', text: '20 milliards pour l\'hôpital, recrutement massif d\'infirmiers.', quote: '20 milliards pour l\'hôpital', ideo: { eco: -55 } },
      { id: 'obligation', label: 'Obliger les médecins', text: 'Les jeunes médecins devront commencer par les déserts médicaux.', quote: 'Fin de la liberté d\'installation totale', ideo: { eco: -40, auth: 30 } },
      { id: 'liberal', label: 'Libérer les soignants', text: 'Moins de paperasse, plus de délégation de tâches, libérer les soignants.', quote: 'Libérons les soignants', ideo: { eco: 45 } },
      { id: 'prevention_s', label: 'Prévention', text: 'La santé commence par la prévention : alimentation, sport, santé mentale.', quote: 'Prévenir plutôt que guérir', ideo: { env: 25, eco: -10 } },
    ],
  },
  {
    id: 'institutions', name: 'Institutions', axis: ['auth'],
    questions: ['Le pays est ingouvernable depuis 2024. Faut-il changer les institutions ?', 'Que pensez-vous du 49.3 ?'],
    stances: [
      { id: 'vie_rep', label: 'VIe République', text: 'Une constituante, la fin de la monarchie présidentielle.', quote: 'Il faut une VIe République', ideo: { auth: -60, eco: -30 } },
      { id: 'proportionnelle', label: 'Proportionnelle', text: 'La proportionnelle pour que chaque voix compte, et des coalitions comme partout en Europe.', quote: 'La proportionnelle, enfin', ideo: { auth: -30, souv: -10 } },
      { id: 'referendums', label: 'Référendums', text: 'Rendre la parole au peuple par des référendums réguliers.', quote: 'Rendons la parole au peuple', ideo: { auth: 10, souv: 45 } },
      { id: 'autorite_etat', label: 'Un État qui décide', text: 'Les institutions sont bonnes, il manque un chef qui décide.', quote: 'Il manque un chef qui décide', ideo: { auth: 60 } },
    ],
  },
  {
    id: 'societe', name: 'Société et laïcité', axis: ['soc'],
    questions: ['Le débat sur la fin de vie revient au Parlement. Votre position ?', 'Faut-il interdire le voile dans les compétitions sportives ?'],
    mediaBias: ['cnews', 'quotidien', 'libe', 'figaro'],
    stances: [
      { id: 'progres', label: 'Progressiste', text: 'Aide à mourir, égalité, droits nouveaux : la France doit avancer.', quote: 'La France doit avancer sur les droits', ideo: { soc: -70, auth: -30 } },
      { id: 'laicite', label: 'Laïcité stricte', text: 'La laïcité, rien que la laïcité, partout, sans accommodement.', quote: 'La laïcité n\'est pas négociable', ideo: { soc: 30, auth: 45 } },
      { id: 'tradition', label: 'Valeurs traditionnelles', text: 'La famille, nos racines chrétiennes, la civilisation française.', quote: 'Défendre notre civilisation', ideo: { soc: 85, souv: 40 } },
      { id: 'liberte_s', label: 'Liberté individuelle', text: 'Ce n\'est pas à l\'État de dire comment vivre ou mourir.', quote: 'L\'État n\'a pas à décider de nos vies', ideo: { auth: -45, eco: 25, soc: -25 } },
    ],
  },
  {
    id: 'tech', name: 'IA et numérique', axis: ['eco', 'souv'],
    questions: ['L\'IA va-t-elle détruire des millions d\'emplois ?', 'Faut-il une IA souveraine française ?'],
    mediaBias: ['hugo', 'echos', 'brut'],
    stances: [
      { id: 'champions', label: 'Champions français', text: '30 milliards pour faire de la France le leader européen de l\'IA.', quote: 'La France doit gagner la bataille de l\'IA', ideo: { eco: 50, souv: 20 } },
      { id: 'regulation', label: 'Réguler', text: 'Réguler les géants du numérique et taxer les robots.', quote: 'Taxons les robots', ideo: { eco: -45, souv: -10 } },
      { id: 'souverain', label: 'Souveraineté numérique', text: 'Sortir de la dépendance aux GAFAM américains et aux plateformes chinoises.', quote: 'Sortons de la dépendance aux GAFAM', ideo: { souv: 65 } },
      { id: 'protection_emploi', label: 'Protéger l\'emploi', text: 'Aucun emploi ne doit être sacrifié sans reconversion financée.', quote: 'Pas un emploi sacrifié', ideo: { eco: -40, souv: 30 } },
    ],
  },
  {
    id: 'agriculture', name: 'Agriculture et ruralité', axis: ['env', 'souv'],
    questions: ['Les agriculteurs bloquent encore les routes. Que leur dites-vous ?', 'Faut-il moins de normes environnementales pour les agriculteurs ?'],
    stances: [
      { id: 'normes', label: 'Moins de normes', text: 'Fin des surtranspositions, des contrôles humiliants, des normes absurdes.', quote: 'Laissez nos agriculteurs travailler', ideo: { env: -60, eco: 30 } },
      { id: 'protection_agri', label: 'Protectionnisme', text: 'Non au Mercosur, des prix planchers, la préférence nationale dans les cantines.', quote: 'Non au Mercosur', ideo: { souv: 70, eco: -25 } },
      { id: 'transition_agri', label: 'Transition agricole', text: 'Accompagner la sortie des pesticides avec de vrais revenus.', quote: 'Une agriculture qui paie et qui protège', ideo: { env: 65, eco: -30 } },
      { id: 'marche', label: 'Compétitivité', text: 'Rendre nos fermes compétitives : innovation, export, robots.', quote: 'Une agriculture qui gagne à l\'export', ideo: { eco: 55, souv: -20 } },
    ],
  },
  {
    id: 'logement', name: 'Logement', axis: ['eco'],
    questions: ['Les loyers explosent et les jeunes ne trouvent plus à se loger. Votre plan ?', 'Faut-il réquisitionner les logements vides ?'],
    mediaBias: ['parisien', 'hugo', 'brut', 'libe'],
    stances: [
      { id: 'requisition', label: 'Réquisitions', text: 'Pas un logement vide tant qu\'il y a des gens à la rue : on réquisitionne.', quote: 'Pas un logement vide tant qu\'il y a des gens à la rue', ideo: { eco: -75, auth: 20 } },
      { id: 'social', label: 'Logement social', text: '150 000 logements sociaux par an, financés par l\'État.', quote: '150 000 logements sociaux par an', ideo: { eco: -45 } },
      { id: 'offre', label: 'Choc de l\'offre', text: 'On libère la construction : moins de normes, plus de permis, plus vite.', quote: 'Libérons la construction', ideo: { eco: 45, env: -20 } },
      { id: 'proprietaires', label: 'Propriétaires d\'abord', text: 'On protège les propriétaires contre les squats et les impayés.', quote: 'Protégeons les propriétaires contre les squats', ideo: { eco: 55, auth: 50, soc: 30 } },
    ],
  },
  {
    id: 'travail', name: 'Travail et chômage', axis: ['eco'],
    questions: ['Le chômage remonte. Que faites-vous pour l\'emploi ?', 'Faut-il durcir l\'assurance chômage ?'],
    mediaBias: ['rmc', 'tf1', 'echos'],
    stances: [
      { id: 'semaine32', label: 'Semaine de 32 heures', text: 'Travailler moins pour travailler tous : semaine de 32 heures.', quote: 'Travailler moins pour travailler tous', ideo: { eco: -75 } },
      { id: 'garantie', label: 'Garantie d\'emploi', text: 'Un emploi pour chaque chômeur de longue durée, financé par l\'État.', quote: 'Un emploi pour chaque chômeur de longue durée', ideo: { eco: -45 } },
      { id: 'formation', label: 'Formation', text: 'Former plutôt qu\'indemniser : un compte formation massif.', quote: 'Former plutôt qu\'indemniser', ideo: { eco: 15 } },
      { id: 'durcir', label: 'Durcir le chômage', text: 'Le travail doit toujours payer plus que l\'assistance : on durcit l\'assurance chômage.', quote: 'Le travail doit toujours payer plus que l\'assistance', ideo: { eco: 70, soc: 20 } },
    ],
  },
  {
    id: 'fiscalite', name: 'Fiscalité', axis: ['eco'],
    questions: ['Les Français paient-ils trop d\'impôts ?', 'Faut-il taxer davantage les héritages ?'],
    mediaBias: ['echos', 'figaro', 'point'],
    stances: [
      { id: 'progressif', label: 'Impôt très progressif', text: '14 tranches d\'impôt sur le revenu : les plus riches paieront vraiment.', quote: '14 tranches d\'impôt sur le revenu', ideo: { eco: -80 } },
      { id: 'justice', label: 'Justice fiscale', text: 'On taxe les superprofits et on traque l\'évasion fiscale.', quote: 'Taxons les superprofits', ideo: { eco: -45 } },
      { id: 'stabilite', label: 'Stabilité', text: 'Pas de hausse d\'impôts : les Français ont assez donné.', quote: 'Pas de hausse d\'impôts', ideo: { eco: 30 } },
      { id: 'choc', label: 'Choc fiscal', text: 'On supprime les droits de succession pour les classes moyennes.', quote: 'Supprimons les droits de succession pour les classes moyennes', ideo: { eco: 75, soc: 25 } },
    ],
  },
  {
    id: 'drogues', name: 'Drogues et narcotrafic', axis: ['auth', 'soc'],
    questions: ['Marseille compte encore des morts liés au trafic. Que faites-vous ?', 'Faut-il légaliser le cannabis ?'],
    mediaBias: ['cnews', 'bfm', 'rmc', 'europe1'],
    stances: [
      { id: 'legaliser', label: 'Légaliser', text: 'Légalisons le cannabis pour casser les trafics et financer la prévention.', quote: 'Légalisons le cannabis pour casser les trafics', ideo: { auth: -65, soc: -55 } },
      { id: 'sante', label: 'Prévention', text: 'La drogue est d\'abord un problème de santé publique.', quote: 'La drogue est un problème de santé', ideo: { auth: -35, eco: -20 } },
      { id: 'tetes', label: 'Frapper les têtes de réseau', text: 'On remonte l\'argent sale et on frappe les têtes de réseau.', quote: 'Remontons l\'argent sale', ideo: { auth: 40 } },
      { id: 'guerre', label: 'Guerre totale', text: 'Je ferai la guerre au narcotrafic : armée, prisons de haute sécurité, peines maximales.', quote: 'Je ferai la guerre au narcotrafic', ideo: { auth: 90, soc: 40 } },
    ],
  },
];

// Thèmes ajoutés par le tome 2, rangés dans un fichier de données
THEMES.push(...((themes2 as any).themes as Theme[]).filter((t) => !THEMES.some((x) => x.id === t.id)));
export const THEME_BY_ID: Record<string, Theme> = Object.fromEntries(THEMES.map((t) => [t.id, t]));

/** Tactiques d'esquive et d'attaque disponibles pendant une interview. */
export const TACTICS = [
  { id: 'esquive', label: 'Esquiver', text: 'Ce n\'est pas le sujet. Ce qui intéresse les Français, c\'est {theme2}.', tag: 'Esquive' },
  { id: 'attaque_media', label: 'Attaquer le média', text: 'Votre question est un éditorial. Votre chaîne a choisi son camp depuis longtemps.', tag: 'Contre-attaque' },
  { id: 'attaque_rival', label: 'Taper sur un rival', text: 'Posez plutôt la question à {rival}, qui a voté tout et son contraire.', tag: 'Attaque' },
];

/** Tons possibles pour un post sur les réseaux. */
export const TONES = [
  { id: 'pedago', label: 'Pédagogique', viral: 0.7, risk: 0.02, cred: 1.2, desc: 'Fil explicatif, chiffres, sources.' },
  { id: 'punchline', label: 'Punchline', viral: 1.3, risk: 0.08, cred: 0.8, desc: 'Une phrase choc qui claque.' },
  { id: 'emotion', label: 'Émotion', viral: 1.1, risk: 0.04, cred: 0.9, desc: 'Une histoire vraie, un témoignage.' },
  { id: 'clash', label: 'Clash', viral: 1.7, risk: 0.18, cred: 0.6, desc: 'Tu cites un adversaire et tu l\'allumes.' },
  { id: 'humour', label: 'Humour / trend', viral: 1.6, risk: 0.14, cred: 0.6, desc: 'Tu reprends une trend, un mème.' },
  { id: 'coulisses', label: 'Coulisses', viral: 0.9, risk: 0.03, cred: 1, desc: 'Vlog de terrain, dans les coulisses de ta campagne.' },
];

export const PLATFORMS = [
  { id: 'x', name: 'X', aud: { cadres: 1.4, retraites: 0.8, jeunes: 1, artisans: 1 }, reach: 0.9, desc: 'Le réseau des journalistes et des polémiques.' },
  { id: 'tiktok', name: 'TikTok', aud: { jeunes: 3.5, employes: 1.2, retraites: 0.15 }, reach: 1.4, desc: 'Énorme chez les moins de 30 ans.' },
  { id: 'instagram', name: 'Instagram', aud: { jeunes: 2, cadres: 1.2, intermediaires: 1.2, retraites: 0.3 }, reach: 1.1, desc: 'L\'image, les stories, les coulisses.' },
  { id: 'youtube', name: 'YouTube', aud: { jeunes: 1.8, ouvriers: 1.2, employes: 1.2 }, reach: 1, desc: 'Formats longs, lives, interviews.' },
  { id: 'facebook', name: 'Facebook', aud: { retraites: 2, employes: 1.2, agriculteurs: 1.5, jeunes: 0.3 }, reach: 0.8, desc: 'Les plus de 50 ans et la France rurale.' },
];
