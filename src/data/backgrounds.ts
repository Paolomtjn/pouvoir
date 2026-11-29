import type { Stats } from '../engine/types';

export interface Background {
  id: string;
  name: string;
  desc: string;
  stats: Partial<Stats>;
  seg: Record<string, number>; // image de départ par segment
  noto: number;
  cred: number;
  money: number; // apport perso en M€
  attack: { q: string; a: string[] }[]; // questions de légitimité que les journalistes te poseront
  skeleton?: { kind: string; label: string; severity: number }[];
}

export const BACKGROUNDS: Background[] = [
  {
    id: 'avocat', name: 'Avocat·e', desc: 'Tu sais plaider et tu connais le droit. On te reprochera d\'avoir défendu des clients douteux.',
    stats: { eloquence: 12, competence: 6 }, seg: { cadres: 4, retraites: 2 }, noto: 8, cred: 55, money: 0.3,
    attack: [{ q: 'Vous avez défendu {client}. Comment les Français peuvent-ils vous faire confiance ?', a: ['Tout le monde a droit à une défense, c\'est l\'État de droit.', 'C\'était mon métier, ça n\'engage pas mes convictions.', 'Je ne regrette rien et je ne m\'excuserai pas.'] }],
    skeleton: [{ kind: 'client', label: 'A défendu un patron condamné pour fraude fiscale', severity: 2 }],
  },
  {
    id: 'ouvrier', name: 'Ouvrier·e', desc: 'Tu viens de l\'usine, tu parles vrai. Les élites te prennent de haut.',
    stats: { charisme: 8, competence: -4 }, seg: { ouvriers: 14, employes: 8, precaires: 6, cadres: -4 }, noto: 3, cred: 38, money: 0.02,
    attack: [{ q: 'Vous n\'avez jamais géré un budget de plus de quelques milliers d\'euros. Comment gérer celui de l\'État ?', a: ['Moi au moins je sais ce que c\'est, finir le mois.', 'Je m\'entourerai des meilleurs, mais je décide.', 'Les experts nous ont menés à 3 400 milliards de dette.'] }],
  },
  {
    id: 'militaire', name: 'Militaire', desc: 'Officier, sens de l\'ordre et du commandement. On te soupçonnera d\'autoritarisme.',
    stats: { competence: 6, loyaute: 10, charisme: 4, eloquence: -4 }, seg: { retraites: 8, artisans: 4, agriculteurs: 4, jeunes: -6 }, noto: 6, cred: 58, money: 0.1,
    attack: [{ q: 'Un militaire à l\'Élysée, ce n\'est pas un danger pour la démocratie ?', a: ['J\'ai servi la République, je la servirai encore.', 'L\'ordre n\'est pas l\'ennemi de la liberté.', 'De Gaulle aussi était militaire.'] }],
  },
  {
    id: 'influenceur', name: 'Influenceur·se', desc: 'Des millions d\'abonnés, une notoriété énorme chez les jeunes. Zéro crédibilité au départ.',
    stats: { charisme: 12, eloquence: 6, competence: -10, reseau: -6 }, seg: { jeunes: 18, employes: 4, retraites: -12, cadres: -6 }, noto: 35, cred: 18, money: 1.2,
    attack: [
      { q: 'Monsieur/Madame, il y a encore trois ans vous faisiez des placements de produits. Quelle légitimité avez-vous pour vous présenter à la tête de l\'État ?', a: ['La même que vous : je parle aux Français tous les jours.', 'J\'ai bossé, j\'ai appris, mon programme est chiffré.', 'Les politiques de carrière ont échoué, c\'est ça ma légitimité.'] },
      { q: 'Vos anciennes vidéos ressortent. Vous les assumez ?', a: ['J\'ai changé, comme tout le monde.', 'C\'était de l\'humour, faut se détendre.', 'Je préfère parler du prix de l\'essence.'] },
    ],
    skeleton: [{ kind: 'video', label: 'Vieilles vidéos gênantes et placements de produits douteux', severity: 2 }],
  },
  {
    id: 'enseignant', name: 'Enseignant·e', desc: 'Prof, pédagogue, proche des familles. On te dira que tu n\'as jamais quitté l\'école.',
    stats: { eloquence: 8, integrite: 6 }, seg: { intermediaires: 8, jeunes: 4, artisans: -3 }, noto: 3, cred: 45, money: 0.03,
    attack: [{ q: 'Vous n\'avez connu que l\'Éducation nationale. Que savez-vous de l\'entreprise ?', a: ['Je connais les enfants de tous les Français.', 'J\'ai des chefs d\'entreprise dans mon équipe.', 'L\'entreprise n\'est pas l\'alpha et l\'oméga d\'un pays.'] }],
  },
  {
    id: 'medecin', name: 'Médecin', desc: 'Respecté·e, crédible sur la santé. Les déserts médicaux, tu connais.',
    stats: { competence: 10, integrite: 6 }, seg: { retraites: 8, intermediaires: 4 }, noto: 5, cred: 60, money: 0.4,
    attack: [{ q: 'Soigner des patients, ce n\'est pas diriger un pays. Pourquoi vous ?', a: ['Je diagnostique, je soigne. La France est malade.', 'J\'ai dirigé un service hospitalier en pleine crise.', 'Parce que personne d\'autre n\'a réglé les déserts médicaux.'] }],
  },
  {
    id: 'entrepreneur', name: 'Chef·fe d\'entreprise', desc: 'Tu as créé une boîte, tu as de l\'argent et un réseau. On te traitera de patron des patrons.',
    stats: { competence: 8, reseau: 10, integrite: -4 }, seg: { artisans: 14, cadres: 8, ouvriers: -6, precaires: -8 }, noto: 8, cred: 52, money: 4,
    attack: [{ q: 'Votre entreprise a supprimé {n} emplois en 2023. Vous voulez faire pareil avec la France ?', a: ['J\'en ai créé dix fois plus depuis.', 'Sauver une entreprise, c\'est parfois des choix durs.', 'Je refuse ce procès, parlons de votre salaire.'] }],
    skeleton: [{ kind: 'licenciement', label: 'Plan social et optimisation fiscale de ton entreprise', severity: 3 }],
  },
  {
    id: 'enarque', name: 'Haut fonctionnaire (énarque)', desc: 'Tu connais l\'État par cœur. Technocrate déconnecté, diront-ils.',
    stats: { competence: 14, reseau: 10, charisme: -8 }, seg: { cadres: 8, retraites: 4, ouvriers: -8, precaires: -6 }, noto: 5, cred: 65, money: 0.3,
    attack: [{ q: 'Encore un énarque. En quoi êtes-vous différent de ceux qui ont échoué ?', a: ['Je connais les rouages, c\'est pour ça que je peux les changer.', 'Je viens d\'un milieu modeste, l\'ENA n\'efface pas ça.', 'Je supprimerai les privilèges de la haute fonction publique.'] }],
  },
  {
    id: 'agriculteur', name: 'Agriculteur·rice', desc: 'Les mains dans la terre, très populaire dans la France rurale.',
    stats: { charisme: 6, integrite: 6, competence: -2 }, seg: { agriculteurs: 25, retraites: 4, artisans: 4, cadres: -4 }, noto: 3, cred: 40, money: 0.2,
    attack: [{ q: 'Vous défendez les pesticides ou l\'environnement ?', a: ['Je défends ceux qui nous nourrissent.', 'On peut faire les deux si on nous en donne les moyens.', 'L\'écologie punitive, c\'est fini.'] }],
  },
  {
    id: 'journaliste', name: 'Journaliste', desc: 'Tu connais les médias de l\'intérieur. Tes anciens confrères ne te feront aucun cadeau.',
    stats: { eloquence: 10, reseau: 6 }, seg: { cadres: 6, intermediaires: 4 }, noto: 14, cred: 42, money: 0.2,
    attack: [{ q: 'Vous avez passé votre carrière à commenter. Pourquoi agir maintenant ?', a: ['J\'ai vu de près l\'impuissance publique.', 'Commenter ne suffit plus, il faut décider.', 'Je connais vos méthodes, vous ne m\'aurez pas.'] }],
  },
  {
    id: 'syndicaliste', name: 'Syndicaliste', desc: 'Leader des luttes sociales. Adoré·e à gauche, détesté·e du patronat.',
    stats: { charisme: 10, eloquence: 8, reseau: 6 }, seg: { ouvriers: 12, employes: 10, intermediaires: 6, artisans: -10 }, noto: 10, cred: 40, money: 0.05,
    attack: [{ q: 'Vous avez bloqué le pays pendant des semaines. Vous voulez le diriger maintenant ?', a: ['J\'ai défendu ceux qui travaillent.', 'Bloquer, c\'était le seul moyen d\'être entendu.', 'C\'est le gouvernement qui a bloqué le dialogue.'] }],
  },
  {
    id: 'sportif', name: 'Sportif·ve de haut niveau', desc: 'Champion·ne olympique, aimé·e de tous. On doutera de tes compétences.',
    stats: { charisme: 14, competence: -8, integrite: 4 }, seg: { jeunes: 10, employes: 6, ouvriers: 6 }, noto: 55, cred: 25, money: 2,
    attack: [{ q: 'Une médaille d\'or ne fait pas un programme. Que connaissez-vous de la dette publique ?', a: ['Le sport m\'a appris le travail et l\'humilité.', 'J\'ai un programme chiffré, lisez-le.', 'Les Français en ont marre des experts.'] }],
  },
  {
    id: 'artiste', name: 'Artiste', desc: 'Chanteur·se ou acteur·rice connu·e. Une voix, une image, mais pris·e pour un·e saltimbanque.',
    stats: { charisme: 12, eloquence: 8, competence: -8 }, seg: { jeunes: 8, cadres: 4, retraites: -4 }, noto: 40, cred: 22, money: 1.5,
    attack: [{ q: 'Vous étiez sur scène hier. La politique, c\'est un nouveau rôle ?', a: ['Je ne joue pas, je m\'engage.', 'La culture, c\'est aussi la politique.', 'Les vrais comédiens sont à l\'Assemblée.'] }],
  },
  {
    id: 'policier', name: 'Policier·ère', desc: 'Commissaire de terrain, crédible sur la sécurité.',
    stats: { competence: 4, loyaute: 6, integrite: 4 }, seg: { retraites: 8, artisans: 6, jeunes: -8 }, noto: 4, cred: 48, money: 0.05,
    attack: [{ q: 'On vous accuse de couvrir les violences policières. Vous répondez quoi ?', a: ['Je ne couvre personne, je défends la loi.', 'Les policiers sont les premières victimes.', 'Toute faute doit être sanctionnée.'] }],
  },
  {
    id: 'ingenieur', name: 'Ingénieur·e', desc: 'Profil tech, IA, industrie. Rationnel·le, parfois froid·e.',
    stats: { competence: 12, charisme: -6 }, seg: { cadres: 10, intermediaires: 6 }, noto: 4, cred: 55, money: 0.5,
    attack: [{ q: 'Vous parlez comme un tableur Excel. Où est l\'humain dans votre projet ?', a: ['Les chiffres, ce sont des vies.', 'L\'humain, c\'est un emploi industriel qui paie bien.', 'Je préfère être précis que démago.'] }],
  },
  {
    id: 'associatif', name: 'Militant·e associatif·ve', desc: 'Engagé·e sur le terrain (logement, climat, quartiers).',
    stats: { integrite: 10, charisme: 6, competence: -4 }, seg: { jeunes: 10, precaires: 8, intermediaires: 4, retraites: -4 }, noto: 5, cred: 35, money: 0.02,
    attack: [{ q: 'Une association, ce n\'est pas un ministère. Vous êtes prêt·e à gouverner ?', a: ['Le terrain, c\'est là que la politique a disparu.', 'Je me suis formé·e, mon équipe aussi.', 'Les ministères ont échoué là où nous avons réussi.'] }],
  },
  {
    id: 'heritier', name: 'Héritier·e politique', desc: 'Fils ou fille d\'une figure connue. Réseau immédiat, mais accusé·e de népotisme.',
    stats: { reseau: 16, integrite: -6 }, seg: { retraites: 4 }, noto: 25, cred: 45, money: 1,
    attack: [{ q: 'Sans votre nom, vous seriez où aujourd\'hui ?', a: ['Mon nom m\'oblige, il ne me protège pas.', 'Jugez-moi sur mon travail.', 'On ne choisit pas sa famille, on choisit son combat.'] }],
    skeleton: [{ kind: 'nepotisme', label: 'Emploi familial dans l\'entourage politique', severity: 3 }],
  },
  {
    id: 'militant', name: 'Militant·e de parti', desc: 'Tu as tout fait dans le parti : tracts, réunions, permanences. Que de la politique.',
    stats: { reseau: 8, loyaute: 6 }, seg: {}, noto: 4, cred: 40, money: 0.02,
    attack: [{ q: 'Vous n\'avez jamais travaillé hors de la politique. C\'est un problème ?', a: ['La politique est un engagement, pas une carrière.', 'J\'ai appris auprès des Français sur le terrain.', 'Ceux qui me posent cette question n\'ont jamais été élus.'] }],
  },
];

export interface Trait {
  id: string;
  name: string;
  desc: string;
  stats: Partial<Stats>;
}

export const TRAITS: Trait[] = [
  { id: 'tribun', name: 'Tribun', desc: 'Électrise les meetings. +éloquence, +charisme.', stats: { eloquence: 8, charisme: 6 } },
  { id: 'techno', name: 'Technocrate', desc: 'Maîtrise les dossiers, ennuie les foules.', stats: { competence: 10, charisme: -6 } },
  { id: 'bosseur', name: 'Bosseur', desc: 'Plus de créneaux dans l\'agenda, mais fatigue plus vite.', stats: { competence: 4 } },
  { id: 'parano', name: 'Paranoïaque', desc: 'Sent les trahisons venir… et en voit partout.', stats: { loyaute: -4 } },
  { id: 'impulsif', name: 'Impulsif', desc: 'Réagit à chaud. Coups d\'éclat et gaffes.', stats: { imprevisibilite: 20, charisme: 4 } },
  { id: 'integre', name: 'Intègre', desc: 'Pas de casserole facile, refuse les petits arrangements.', stats: { integrite: 18, reseau: -4 } },
  { id: 'opportuniste', name: 'Opportuniste', desc: 'Change de pied quand ça arrange. Débauchages plus faciles.', stats: { integrite: -8, reseau: 6, loyaute: -8 } },
  { id: 'rassembleur', name: 'Rassembleur', desc: 'Les alliances et coalitions sont plus faciles.', stats: { reseau: 8, charisme: 4 } },
  { id: 'clivant', name: 'Clivant', desc: 'Adoré·e ou détesté·e, jamais entre les deux.', stats: { charisme: 6, imprevisibilite: 6 } },
  { id: 'mediatique', name: 'Bête de médias', desc: 'Les interviews réussissent plus souvent.', stats: { eloquence: 6 } },
  { id: 'gaffeur', name: 'Gaffeur', desc: 'Risque de bad buzz doublé. Mais on parle de toi.', stats: { eloquence: -6, imprevisibilite: 10 } },
  { id: 'stratege', name: 'Stratège', desc: 'Voit loin : les sondages internes sont plus précis.', stats: { competence: 6 } },
  { id: 'negociateur', name: 'Négociateur', desc: 'Fait passer les lois plus facilement.', stats: { reseau: 6, competence: 4 } },
  { id: 'populiste', name: 'Populiste', desc: 'Parle au peuple contre les élites. Fort chez les classes populaires.', stats: { charisme: 6, integrite: -2 } },
  { id: 'calme', name: 'Sang-froid', desc: 'Gère mieux les crises, ne craque pas en débat.', stats: { imprevisibilite: -12, competence: 4 } },
];

export const SKELETON_POOL = [
  { kind: 'fiscal', label: 'Compte à l\'étranger non déclaré il y a 15 ans', severity: 4 },
  { kind: 'tweet', label: 'Vieux tweets très limites', severity: 2 },
  { kind: 'emploi', label: 'Emploi fictif d\'un proche', severity: 3 },
  { kind: 'conflit', label: 'Conflit d\'intérêts avec un groupe industriel', severity: 3 },
  { kind: 'vie', label: 'Liaison cachée avec un·e collaborateur·rice', severity: 2 },
  { kind: 'diplome', label: 'Diplôme gonflé sur ton CV', severity: 2 },
  { kind: 'amis', label: 'Photos avec un homme d\'affaires sulfureux', severity: 2 },
  { kind: 'frais', label: 'Notes de frais exorbitantes à la mairie', severity: 3 },
];

export const PROGRAM_MEASURES: { id: string; label: string; ideo: Partial<Record<'eco' | 'auth' | 'souv' | 'soc' | 'env', number>>; cost: number }[] = [
  { id: 'smic', label: 'SMIC à 1 600 € net', ideo: { eco: -70 }, cost: 20 },
  { id: 'retraite60', label: 'Retraite à 60 ans', ideo: { eco: -80 }, cost: 30 },
  { id: 'retraite65', label: 'Retraite à 65 ans', ideo: { eco: 70 }, cost: -15 },
  { id: 'baisse_impots', label: 'Baisse massive des impôts', ideo: { eco: 80 }, cost: 30 },
  { id: 'isf', label: 'Rétablir l\'ISF', ideo: { eco: -70, soc: -20 }, cost: -5 },
  { id: 'taxe_zucman', label: 'Taxe sur les très hauts patrimoines', ideo: { eco: -60 }, cost: -15 },
  { id: 'fonctionnaires', label: 'Supprimer 150 000 postes de fonctionnaires', ideo: { eco: 85 }, cost: -10 },
  { id: 'immigration_stop', label: 'Référendum sur l\'immigration', ideo: { auth: 60, souv: 80, soc: 50 }, cost: 0 },
  { id: 'regularisation', label: 'Régulariser les travailleurs sans papiers', ideo: { souv: -60, soc: -50 }, cost: 0 },
  { id: 'police', label: '+20 000 policiers et gendarmes', ideo: { auth: 70 }, cost: 6 },
  { id: 'peines_planchers', label: 'Peines planchers', ideo: { auth: 80, soc: 30 }, cost: 2 },
  { id: 'cannabis', label: 'Légaliser le cannabis', ideo: { auth: -70, soc: -60 }, cost: -2 },
  { id: 'frexit', label: 'Référendum sur la sortie de l\'UE', ideo: { souv: 100 }, cost: 0 },
  { id: 'defense_europe', label: 'Défense européenne commune', ideo: { souv: -80 }, cost: 10 },
  { id: 'nucleaire', label: '14 nouveaux réacteurs nucléaires', ideo: { env: -30, souv: 20 }, cost: 15 },
  { id: 'sortie_nucleaire', label: 'Sortie progressive du nucléaire', ideo: { env: 70 }, cost: 20 },
  { id: 'planif_eco', label: 'Planification écologique (100 Md€)', ideo: { env: 90, eco: -50 }, cost: 25 },
  { id: 'carburant', label: 'Baisse de la TVA sur l\'essence', ideo: { env: -60, eco: -20 }, cost: 12 },
  { id: 'proportionnelle', label: 'Proportionnelle intégrale', ideo: { auth: -30 }, cost: 0 },
  { id: 'ric', label: 'Référendum d\'initiative citoyenne (RIC)', ideo: { auth: -40, souv: 30 }, cost: 0 },
  { id: '6e_rep', label: 'Passer à la VIe République', ideo: { auth: -50, eco: -30 }, cost: 1 },
  { id: 'uniforme', label: 'Uniforme à l\'école', ideo: { auth: 50, soc: 50 }, cost: 2 },
  { id: 'service_militaire', label: 'Service militaire obligatoire', ideo: { auth: 60, souv: 40, soc: 30 }, cost: 6 },
  { id: 'fin_vie', label: 'Aide active à mourir', ideo: { soc: -60 }, cost: 0 },
  { id: 'medecins', label: 'Obligation d\'installation des médecins', ideo: { eco: -40 }, cost: 2 },
  { id: 'protection', label: 'Protectionnisme : taxes aux frontières de l\'UE', ideo: { souv: 50, eco: -20 }, cost: -4 },
  { id: 'ia', label: 'Plan IA et tech (30 Md€)', ideo: { eco: 30, env: -10 }, cost: 6 },
  { id: 'logement', label: 'Encadrement des loyers partout', ideo: { eco: -60 }, cost: 1 },
];
