# Pouvoir — idées pour la suite, tome 2 (419 nouvelles propositions)

> Fichier destiné à Claude Code. Il accompagne le PDF « Pouvoir — le livre des idées, tome 2 ». Les numéros du tome 2 commencent par « 2 » (2A-01…). Les numéros du tome 1 (A-01…, dans docs/idees.md) restent valables. Aucune idée de ce fichier ne répète le tome 1.

## Comment utiliser ce fichier (pour Claude Code)

- Le jeu : **Pouvoir**, simulation politique façon Football Manager (paolomtjn.github.io/pouvoir). Le livre du jeu (V3) décrit l'existant ; la V3 a réalisé 97 idées du tome 1, dont son top 40.
- **Règles à respecter :**
  1. Zéro IA dans le jeu : tout est calculé par du code, hors ligne, sans serveur payant.
  2. Le jeu doit continuer à marcher hors ligne sur iPad et en multi (en ligne, Wi-Fi local, même appareil).
  3. Les sauvegardes existantes ne doivent pas casser.
  4. Le contenu va dans les fichiers de données (src/data/json/…), pas en dur dans le code.
  5. Textes du jeu en français simple, tutoiement.
  6. Les événements impliquant des personnes réelles restent clairement fictifs ; les personnages inventés (patrons, Français types, nouvelles figures) ne doivent jamais correspondre à une vraie personne.
- Ordre conseillé : d'abord **le prochain lot du tome 1** (en sautant ce qui est déjà coché dans docs/idees.md), puis l'étape 1 du tome 2, puis des lots de 3 à 5 idées liées.
- Pour chaque idée : lire le code concerné, proposer un plan court, coder, lancer les tests de parties simulées, cocher `[x]` ici et mettre à jour le livre du jeu.
- Les chiffres d'effets proposés (lois, etc.) sont des points de départ à équilibrer.
- Légende : ★★★ indispensable · ★★ très bien · ★ bonus · un jour peut-être. Taille : petit (quelques heures) · moyen (un ou plusieurs jours) · gros (plusieurs semaines).

## Le prochain lot du tome 1 (30 idées)

Idées du tome 1 (docs/idees.md) à faire avant le tome 2. Si une idée est déjà cochée, passer à la suivante.

- [x] **K-17 · Les municipales (2032)** — Choisir une ville, constituer une liste, faire campagne, fusionner des listes entre les deux tours. Les grandes villes comme trophées.
- [x] **K-18 · Les européennes (2029)** — Scrutin à la proportionnelle nationale avec seuil de 5 %. Choisir sa tête de liste, souvent un vote sanction.
- [x] **L-02 · Les amendements** — Les groupes déposent des amendements. Les accepter peut acheter leurs voix, mais change le texte.
- [x] **L-13 · Les députés un par un** — Chaque député a un nom, une circonscription, un caractère. Certains votent contre leur groupe.
- [x] **L-17 · Les questions au gouvernement** — Mini-jeu du mardi et du mercredi : répondre aux attaques de l'opposition en 2 minutes.
- [x] **L-18 · Le budget voté à temps ou pas** — Si le budget n'est pas voté avant la fin de l'année, une loi spéciale ou des ordonnances. Une vraie crise possible.
- [x] **M-05 · Le gouvernement qui tombe** — Après une censure, il faut un nouveau PM qui ne sera pas censuré. Des négociations comme en 2024-2025.
- [x] **M-11 · Le budget de chaque ministère** — Répartir l'argent ministère par ministère. Un ministre mal doté se plaint.
- [x] **M-12 · La dette et ses intérêts** — La charge de la dette augmente avec les taux. Au-delà d'un certain niveau, elle mange tout le budget.
- [x] **E-01 · Les courants internes** — Chaque parti a 2 à 4 courants (aile gauche, aile droite, légitimistes…) avec leurs chefs. Il faut les ménager pour garder la cohésion.
- [x] **E-02 · Le congrès du parti** — Tous les 2 ou 3 ans, un congrès élit la direction et vote la ligne. Motions, alliances entre courants, discours devant les militants.
- [x] **E-03 · Les primaires internes jouables** — Débats internes, vote des adhérents ou primaire ouverte avec bureaux de vote. Le perdant peut rester loyal… ou partir.
- [x] **B-01 · Croiser métier, âge et territoire** — Garder les 9 catégories, mais les croiser avec 4 tranches d'âge et 4 types de territoire (grandes villes, banlieues, villes moyennes, rural). Ça donne des électeurs du type « retraité rural » ou « jeune de banlieue », bien plus réalistes.
- [x] **C-12 · Député·e : la vie à l'Assemblée** — Questions au gouvernement le mardi et le mercredi, amendements, rapports, commissions d'enquête, coups d'éclat.
- [x] **C-13 · Ministre : un portefeuille à gérer** — Quand tu es ministre, tu as des objectifs fixés par le président, un budget, des crises de ton ministère. Tu peux briller… ou être viré·e.
- [x] **G-01 · Des journalistes avec un nom** — Chaque média a ses intervieweurs vedettes (fictifs ou réels), avec leur style : dur, complaisant, technique, provocateur.
- [x] **G-29 · Le fact-checking** — Les Décodeurs, CheckNews, AFP Factuel vérifient tes chiffres. Un chiffre faux te coûte de la crédibilité.
- [x] **I-01 · Questions de relance** — Le journaliste relance si tu esquives : esquiver deux fois de suite fait un moment gênant.
- [x] **I-11 · Les attaques préparées** — Préparer des attaques à l'avance (un chiffre, une contradiction, une citation de l'adversaire).
- [x] **I-14 · La courbe en direct** — Une courbe des réactions du public qui monte et descend pendant le débat, comme sur certaines chaînes.
- [x] **T-01 · Un vrai tutoriel** — Une première partie guidée sur 2 semaines de jeu, avec un conseiller qui explique chaque écran.
- [x] **T-04 · Le journal de bord** — Une chronologie de ta carrière : élections, lois, scandales, grandes décisions.
- [x] **T-05 · Les graphiques d'évolution** — Toutes les jauges en courbes sur la durée, avec les événements marqués sur la courbe.
- [x] **W-13 · Les succès** — « Élu·e au premier tour », « Survivre à 10 motions de censure », « Président·e sans 49.3 », « De conseiller municipal à l'Élysée ».
- [x] **W-15 · Le niveau de difficulté** — Facile, normal, difficile, réaliste : sondages plus volatils, médias plus durs, adversaires plus malins.
- [x] **W-16 · L'aléatoire au départ** — Option pour mélanger la situation de départ (sondages, personnalités, crises) et ne jamais rejouer la même partie.
- [x] **Q-03 · Le Conseil européen** — Les sommets européens deviennent des mini-jeux de négociation avec les autres dirigeants.
- [x] **Q-25 · Les guerres qui évoluent** — Les conflits avancent selon les décisions des grandes puissances et des joueurs : trêves, escalades, négociations.
- [x] **U-10 · Les unes de journaux générées** — Des unes qui ressemblent à de vrais journaux (sans copier les vrais logos), avec ta photo et un titre.
- [x] **A-29 · Taux d'emprunt de l'État** — Le coût pour emprunter (taux à 10 ans)

## Feuille de route du tome 2

### Étape 1 — Vite fait, gros effet

2D-04 La rancune qui dure, 2E-08 L'avance rapide intelligente, 2K-03 « Précédemment dans Pouvoir… », 2L-01 Le tableau des prix du quotidien, 2M-02 Le micro-trottoir, 2N-01 L'achat de voix, 2N-06 Le fichier d'électeurs volé, 2N-10 L'épidémie cachée, 2N-21 La promesse intenable, 2Q-01 Les premiers pas par écran, 2Q-03 Les décisions en attente bien visibles, 2R-03 Des tests sur les vieilles sauvegardes, 2R-10 Le validateur de contenu

### Étape 2 — La V4

2A-07 Le donateur qui revient, 2A-08 Les tentations de tes ministres, 2A-09 Les adversaires ont aussi des secrets, 2A-16 La réunion d'équipe du lundi, 2A-19 La promotion de ton équipe, 2A-22 Le rapport d'observation, 2A-29 Des réglages sur toutes les lois, 2A-30 Le simulateur de gagnants et perdants, 2A-31 La feuille d'impôt des Français types, 2A-37 Les couches de la carte de France, 2A-48 La courbe qui se souvient, 2C-01 Une fiche pour chaque groupe d'intérêt, 2C-02 Leur cahier de revendications, 2C-18 Les contourner ou les écouter, 2D-02 Les faveurs, monnaie de la politique, 2D-10 La messagerie des personnalités, 2E-01 Le metteur en scène, 2E-02 Les saisons politiques, 2F-01 Écrire son discours, 2F-02 La conférence de presse, 2F-04 La négociation, 2G-02 La convergence des luttes, 2J-04 Les IA ripostent, 2K-01 Ta page d'encyclopédie, 2K-02 Le livre de ta vie, 2L-04 Les grands chantiers qui dérapent, 2M-01 Huit Français qui te suivent toute la partie, 2N-19 Le principe de la zone grise, 2O-103 Les événements déclenchés par tes choix, 2P-01 La sélection de départ, 2P-02 Le traître caché, 2R-02 Le rapport d'équilibrage automatique

### Étape 3 — Le très grand jeu

2A-47 Dix nouvelles crises en épisodes, 2B-01 Journaliste politique, 2B-02 Le duel candidat contre journaliste, 2D-01 Le graphe de tes relations, 2E-03 Les grands jours heure par heure, 2F-03 La cellule de crise en direct, 2J-01 Les présidents IA gouvernent pour de vrai, 2K-13 Continuer avec ton dauphin

Ensuite : les idées ★★ puis ★.

## Le top 40 du tome 2

1. **2A-07** — Le donateur qui revient
2. **2A-08** — Les tentations de tes ministres
3. **2A-09** — Les adversaires ont aussi des secrets
4. **2A-16** — La réunion d'équipe du lundi
5. **2A-19** — La promotion de ton équipe
6. **2A-22** — Le rapport d'observation
7. **2A-30** — Le simulateur de gagnants et perdants
8. **2A-31** — La feuille d'impôt des Français types
9. **2A-29** — Des réglages sur toutes les lois
10. **2A-47** — Dix nouvelles crises en épisodes
11. **2A-48** — La courbe qui se souvient
12. **2B-01** — Journaliste politique
13. **2B-02** — Le duel candidat contre journaliste
14. **2C-01** — Une fiche pour chaque groupe d'intérêt
15. **2C-18** — Les contourner ou les écouter
16. **2D-01** — Le graphe de tes relations
17. **2D-02** — Les faveurs, monnaie de la politique
18. **2D-10** — La messagerie des personnalités
19. **2E-01** — Le metteur en scène
20. **2E-03** — Les grands jours heure par heure
21. **2F-01** — Écrire son discours
22. **2F-03** — La cellule de crise en direct
23. **2F-04** — La négociation
24. **2G-02** — La convergence des luttes
25. **2J-01** — Les présidents IA gouvernent pour de vrai
26. **2J-04** — Les IA ripostent
27. **2K-01** — Ta page d'encyclopédie
28. **2K-03** — « Précédemment dans Pouvoir… »
29. **2K-13** — Continuer avec ton dauphin
30. **2L-01** — Le tableau des prix du quotidien
31. **2M-01** — Huit Français qui te suivent toute la partie
32. **2M-02** — Le micro-trottoir
33. **2N-19** — Le principe de la zone grise
34. **2N-21** — La promesse intenable
35. **2P-01** — La sélection de départ
36. **2P-02** — Le traître caché
37. **2Q-01** — Les premiers pas par écran
38. **2Q-03** — Les décisions en attente bien visibles
39. **2R-02** — Le rapport d'équilibrage automatique
40. **2R-10** — Le validateur de contenu

## 2A — Aller plus loin avec ce que la V3 vient d'ajouter

La V2 et la V3 ont posé de grosses briques : le style, les tentations, l'équipe, la tactique, le meeting, les lois à la carte, les impôts, la cohabitation, la carte de France. Voici comment pousser chacune encore plus loin.

### Le style et l'apparence

- [x] **2A-01 · Les adversaires ont aussi un style** — ★★ très bien · taille petit
  - Les candidats gérés par l'ordinateur ont leur tenue, qui change selon la situation, et la presse commente leurs looks comme le tien.
- [x] **2A-02 · La tenue du grand débat** — ★★ très bien · taille petit
  - Avant un débat, choisir sa tenue et la couleur de sa cravate ou de sa veste. Les commentateurs en parlent le lendemain.
- [x] **2A-03 · L'écharpe tricolore** — ★ bonus · taille petit
  - Les élus la portent aux mariages, aux commémorations et en manifestation. Bien portée, elle donne de la stature ; mal utilisée, elle fait polémique.
- [x] **2A-04 · La météo et la tenue** — ★ bonus · taille petit
  - Un costume léger sous la pluie, pas de manteau en plein hiver au marché : les photos font jaser.
- [x] **2A-05 · Les fautes de goût dans la presse people** — ★ bonus · taille petit
  - Les magazines classent les tenues des politiques. Une tenue moquée peut devenir un mème.
- [x] **2A-06 · Le style qui vieillit avec toi** — un jour peut-être · taille petit
  - Les styles « jeune » passent moins bien avec l'âge, et le jeu le fait sentir.

### Les tentations et les affaires

- [x] **2A-07 · Le donateur qui revient** — ★★★ indispensable · taille moyen
  - Celui qui t'a donné une valise revient des mois plus tard pour réclamer son « retour sur investissement » : une nomination, une loi, un marché.
- [x] **2A-08 · Les tentations de tes ministres** — ★★★ indispensable · taille moyen
  - Tes ministres et tes conseillers peuvent accepter des offres dans ton dos. Quand ça éclate, c'est ton gouvernement qui trinque.
- [x] **2A-09 · Les adversaires ont aussi des secrets** — ★★★ indispensable · taille moyen
  - Les candidats gérés par l'ordinateur acceptent eux aussi des offres. Leurs affaires peuvent éclater en pleine campagne et rebattre les cartes.
- [x] **2A-10 · Dénoncer un rival** — ★★ très bien · taille petit
  - Si tu découvres le secret d'un rival (ou de l'autre joueur), tu peux le refiler discrètement à un journaliste. Risque : qu'on remonte jusqu'à toi.
- [x] **2A-11 · L'avocat pénaliste** — ★★ très bien · taille petit
  - Un nouveau poste dans ton équipe : un bon avocat fait baisser les peines et traîner les procédures.
- [x] **2A-12 · La garde à vue en mini-jeu** — ★★ très bien · taille moyen
  - Les enquêteurs posent des questions : te taire, répondre, mentir. Chaque réponse change la suite de l'enquête.
- [x] **2A-13 · Le procès en mini-jeu** — ★★ très bien · taille moyen
  - Choisir sa défense, ses témoins, sa ligne face aux juges et aux caméras. Le verdict tombe à la fin.
- [x] **2A-14 · La rédemption** — ★ bonus · taille moyen
  - Après une condamnation, une longue remontée possible : excuses, travail de terrain, livre, retour des années plus tard.
- [x] **2A-15 · Les affaires qui touchent ton parti entier** — ★★ très bien · taille petit
  - Une enquête sur le financement du parti touche tous ses élus, pas seulement toi.

### Ton équipe de campagne

- [x] **2A-16 · La réunion d'équipe du lundi** — ★★★ indispensable · taille moyen
  - Chaque lundi, tes conseillers proposent chacun une action pour la semaine. Tu choisis, et tu vexes ceux que tu n'écoutes pas.
- [x] **2A-17 · La chimie entre conseillers** — ★★ très bien · taille petit
  - Certains duos marchent très bien ensemble, d'autres se détestent et se sabotent.
- [x] **2A-18 · Les rivaux qui débauchent ton équipe** — ★★ très bien · taille petit
  - Les candidats gérés par l'ordinateur peuvent te voler tes meilleurs conseillers avec un meilleur salaire.
- [x] **2A-19 · La promotion de ton équipe** — ★★★ indispensable · taille moyen
  - Une fois élu·e, tes conseillers deviennent ministres, secrétaire général de l'Élysée ou chef de cabinet. Leurs stats comptent alors au gouvernement.
- [x] **2A-20 · Le conseiller qui veut sa place** — ★ bonus · taille petit
  - Un conseiller très ambitieux finit par vouloir se présenter lui-même, contre toi s'il le faut.
- [x] **2A-21 · Les stagiaires et les bénévoles** — ★ bonus · taille petit
  - De jeunes recrues pas chères qui progressent vite, ou qui font une bourde sur les réseaux.

### La tactique et le meeting

- [x] **2A-22 · Le rapport d'observation** — ★★★ indispensable · taille moyen
  - Comme pour un adversaire dans FM : commander un rapport sur un rival pour connaître sa tactique, ses forces et ses failles.
- [x] **2A-23 · Tactique contre tactique** — ★★ très bien · taille moyen
  - Certaines tactiques battent les autres (cliver bat apaisé auprès des jeunes, rassembler bat cliver au 2nd tour). Lire celle de l'adversaire devient payant.
- [x] **2A-24 · Changer de tactique à mi-campagne** — ★ bonus · taille petit
  - Possible, mais avec un coût : on te reproche de changer de pied.
- [x] **2A-25 · Le meeting adapté à la ville** — ★★ très bien · taille moyen
  - Parler pêche à Boulogne, vin à Bordeaux, industrie à Belfort : bonus si les phrases collent au lieu.
- [x] **2A-26 · Les invités sur scène** — ★★ très bien · taille petit
  - Faire monter un soutien sur scène (une star, un ancien ministre, un ouvrier) pour faire grimper l'ambiance.
- [x] **2A-27 · Les perturbateurs pendant le mini-jeu** — ★★ très bien · taille petit
  - Un militant monte sur scène ou crie dans la salle : il faut réagir vite, avec humour ou fermeté.
- [x] **2A-28 · Le meeting dans plusieurs villes à la fois** — ★ bonus · taille petit
  - Un meeting retransmis sur écrans géants dans plusieurs villes : très cher, effet spectaculaire.

### Les lois, les impôts et le budget

- [x] **2A-29 · Des réglages sur toutes les lois** — ★★★ indispensable · taille moyen
  - Étendre les lois à la carte à toutes les lois où ça a du sens (nombre de policiers, montant du plan hôpital, âge de la majorité numérique).
- [x] **2A-30 · Le simulateur de gagnants et perdants** — ★★★ indispensable · taille moyen
  - Avant le vote, un graphique montre qui gagne et qui perd avec la loi, catégorie par catégorie.
- [x] **2A-31 · La feuille d'impôt des Français types** — ★★★ indispensable · taille moyen
  - Après un changement d'impôt, le jeu montre l'effet sur 6 foyers types : « Nadia, infirmière à Lille : +34 € par an ».
- [x] **2A-32 · Les niches fiscales** — ★★ très bien · taille moyen
  - Crédits d'impôt et réductions (emploi à domicile, dons, investissement locatif) : les supprimer rapporte gros mais fâche ceux qui en profitent.
- [x] **2A-33 · Lutter contre la fraude fiscale** — ★★ très bien · taille petit
  - Embaucher des contrôleurs du fisc coûte de l'argent, mais rapporte plus quelques mois plus tard.
- [x] **2A-34 · Les amendements qui modifient les réglages** — ★★ très bien · taille moyen
  - Les groupes ne votent pas juste pour ou contre : ils demandent de bouger le curseur pour donner leur accord.

### La cohabitation, le pacte et la carte

- [x] **2A-35 · De nouvelles clauses de pacte** — ★★ très bien · taille petit
  - Partage des circonscriptions, référendum commun, soutien au 2nd tour, partage d'un ministère, interdiction de débaucher.
- [x] **2A-36 · Pacte public ou pacte secret** — ★★ très bien · taille petit
  - Un pacte annoncé aux médias rapporte en crédibilité ; un pacte secret évite les critiques, mais s'il fuite, c'est un scandale.
- [x] **2A-37 · Les couches de la carte de France** — ★★★ indispensable · taille moyen
  - Afficher sur la carte l'abstention, la progression depuis la dernière élection, le vote d'une catégorie ou les déplacements que tu as faits.
- [x] **2A-38 · La carte des circonscriptions zoomable** — ★★ très bien · taille moyen
  - Zoomer sur une région pour voir chaque circonscription et son ou sa député·e.
- [x] **2A-39 · La carte qui raconte l'élection** — ★ bonus · taille petit
  - Une animation qui montre comment le pays a basculé entre deux élections.

### Les mandats locaux, la petite phrase et les candidats IA

- [x] **2A-40 · Le conseil municipal** — ★★ très bien · taille moyen
  - Si tu es maire : voter le budget, affronter l'opposition municipale, gérer les adjoints.
- [x] **2A-41 · Ta ville qui change** — ★ bonus · taille moyen
  - Les projets que tu lances se voient : tramway construit, nouvelle école, rue piétonne, population qui augmente.
- [x] **2A-42 · Le musée des petites phrases** — ★★ très bien · taille petit
  - Une galerie de toutes les petites phrases de la partie, les tiennes et celles des autres, avec leur effet.
- [x] **2A-43 · La petite phrase détournée** — ★ bonus · taille petit
  - Une phrase peut être remixée en son viral ou en mème, et vivre une seconde vie.
- [x] **2A-44 · Le journaliste qui change de rédaction** — ★ bonus · taille petit
  - Un intervieweur qui passe d'un média à un autre emporte sa relation avec toi.
- [x] **2A-45 · Des rivalités entre les candidats IA** — ★★ très bien · taille moyen
  - Les candidats gérés par l'ordinateur se détestent ou s'apprécient entre eux, et ça change leurs attaques et leurs ralliements.
- [x] **2A-46 · Des candidats IA qui apprennent** — ★★ très bien · taille moyen
  - Si tu gagnes toujours de la même façon, les candidats IA finissent par se préparer contre ta méthode.

### Les chaînes d'événements et les explications

- [x] **2A-47 · Dix nouvelles crises en épisodes** — ★★★ indispensable · taille gros
  - Sur le modèle de la grève en 4 épisodes : la colère agricole, les ronds-points, les émeutes, la crise de l'hôpital, la crise de la dette, la Nouvelle-Calédonie, l'épidémie, la crise migratoire, le bras de fer avec Bruxelles, la prise d'otages.
- [x] **2A-48 · La courbe qui se souvient** — ★★★ indispensable · taille moyen
  - Sur chaque courbe, toucher un point affiche ce qui s'est passé ce jour-là (« ta petite phrase sur BFMTV »).
- [x] **2A-49 · Et si j'avais choisi l'autre option ?** — ★ bonus · taille moyen
  - Après une décision, le conseiller donne une estimation de ce qui se serait passé avec un autre choix.
- [x] **2A-50 · Des packs d'actualité thématiques** — ★★ très bien · taille petit
  - Des packs prêts à l'emploi (« Crise de l'hiver 2027 », « Affaire au gouvernement »), et un vérificateur qui signale les erreurs dans un pack.


## 2B — De nouveaux rôles à jouer

Aujourd'hui, on joue un politique ou un chef d'État. Et si on pouvait jouer d'autres métiers du monde politique ? Chacun voit la même partie sous un autre angle.

- [x] **2B-01 · Journaliste politique** — ★★★ indispensable · taille gros
  - Tu enquêtes, tu décroches des interviews, tu sors des scoops. Ton score : l'audience, la confiance du public, et pourquoi pas un grand prix de journalisme.
- [x] **2B-02 · Le duel candidat contre journaliste** — ★★★ indispensable · taille gros
  - À deux : un joueur fait campagne, l'autre est journaliste et enquête sur ses secrets. Le candidat doit cacher, le journaliste doit trouver.
- [x] **2B-03 · Directeur·rice de campagne** — ★★ très bien · taille gros
  - Tu ne te présentes pas : tu fais élire un candidat géré par l'ordinateur, qui n'écoute pas toujours tes conseils.
- [x] **2B-04 · Conseiller·ère de l'ombre** — ★★ très bien · taille moyen
  - Un communicant qui travaille pour plusieurs clients en même temps, parfois rivaux. Gare aux conflits d'intérêts.
- [x] **2B-05 · Chef·fe syndical·e** — ★★ très bien · taille gros
  - Mobiliser, négocier, tenir ses troupes, choisir entre la rue et la table des négociations.
- [x] **2B-06 · Patron·ne de presse** — ★★ très bien · taille gros
  - Diriger un média : choisir la ligne, les unes, les journalistes, l'équilibre entre audience et crédibilité.
- [x] **2B-07 · Lobbyiste** — ★ bonus · taille moyen
  - Défendre un secteur (l'énergie, l'agriculture, la tech) en influençant les lois sans jamais être élu·e.
- [x] **2B-08 · Juge d'instruction** — ★ bonus · taille moyen
  - Enquêter sur les puissants malgré les pressions : perquisitions, mises en examen, fuites.
- [x] **2B-09 · Chef·fe de l'opposition** — ★★ très bien · taille moyen
  - Un mode taillé pour l'opposition : faire tomber le gouvernement, préparer l'alternance, garder son camp uni.
- [x] **2B-10 · Premier ministre sous un président IA** — ★★ très bien · taille moyen
  - Gouverner au quotidien pour un président géré par l'ordinateur, qui peut te sacrifier à tout moment.
- [x] **2B-11 · Président·e de grande région ou maire de grande ville** — ★ bonus · taille gros
  - Un mode complet à l'échelle locale : budget, transports, élections, rivalité avec l'État.
- [x] **2B-12 · Leader d'un mouvement citoyen** — ★★ très bien · taille moyen
  - Partir d'un mouvement de colère sur les réseaux et tenter de le transformer en parti avant qu'il s'essouffle.
- [x] **2B-13 · Préfet·e** — un jour peut-être · taille moyen
  - Gérer les crises d'un département, appliquer les ordres de Paris même quand ils sont mauvais.
- [x] **2B-14 · Président·e de la Commission européenne** — un jour peut-être · taille gros
  - Négocier avec 27 pays, gérer les crises européennes, survivre au Parlement européen.
- [x] **2B-15 · Changer de rôle en cours de carrière** — ★★ très bien · taille gros
  - Un·e journaliste qui se lance en politique, un·e politique battu·e qui devient chroniqueur·se : continuer la même partie dans un autre rôle.
- [x] **2B-16 · Le métier d'avant devient jouable** — ★ bonus · taille gros
  - Un prologue d'un an où tu joues ton métier d'avant (syndicaliste, chef d'entreprise, influenceur) avant d'entrer en politique.


## 2C — Les lobbies et les corps intermédiaires

La politique, ce n'est pas qu'électeurs et partis. Des dizaines de groupes organisés pèsent sur chaque décision : ils ont de l'argent, des militants et une mémoire.

- [x] **2C-01 · Une fiche pour chaque groupe d'intérêt** — ★★★ indispensable · taille moyen
  - Puissance, argent, capacité à mobiliser la rue, revendications du moment, relation avec toi. Visible dans un nouvel onglet.
- [x] **2C-02 · Leur cahier de revendications** — ★★★ indispensable · taille moyen
  - Chaque groupe a 3 demandes. Les satisfaire te rapporte leur soutien, les ignorer te vaut leur colère.
- [x] **2C-03 · Les grands rendez-vous annuels** — ★★ très bien · taille petit
  - Le congrès de la FNSEA, l'université d'été du MEDEF, le congrès des maires, le congrès de la CGT : y aller, s'y faire siffler ou applaudir.
- [x] **2C-04 · Les syndicats entre eux** — ★★ très bien · taille moyen
  - La CFDT et la CGT ne réagissent pas pareil : signer avec l'une peut fâcher l'autre. L'unité syndicale rend tout plus dur.
- [x] **2C-05 · Les élections professionnelles** — ★ bonus · taille petit
  - Le poids de chaque syndicat change selon leurs élections internes, ce qui change à qui il faut parler.
- [x] **2C-06 · Les professions qui bloquent tout** — ★★ très bien · taille moyen
  - Taxis, routiers, agriculteurs, pharmaciens, notaires, médecins : quelques jours de blocage suffisent à faire reculer un gouvernement.
- [x] **2C-07 · Les buralistes, chasseurs, pêcheurs, viticulteurs** — ★ bonus · taille petit
  - Des petits groupes très bien organisés, très présents dans les campagnes.
- [x] **2C-08 · Les restaurateurs et commerçants** — ★ bonus · taille petit
  - Ils pèsent sur les normes, la TVA, les terrasses et les jours fériés.
- [x] **2C-09 · Les ordres professionnels** — ★ bonus · taille petit
  - Ordre des médecins, des avocats, des pharmaciens : ils défendent leurs règles face à tes réformes.
- [x] **2C-10 · Les lobbies industriels** — ★★ très bien · taille moyen
  - Nucléaire, automobile, pharmacie, tech, agroalimentaire, armement : ils financent des études, emploient des anciens ministres, menacent de délocaliser.
- [x] **2C-11 · Les associations de victimes** — ★ bonus · taille petit
  - Après un drame, elles deviennent des voix très fortes et très écoutées.
- [x] **2C-12 · Les associations familiales et de parents d'élèves** — ★ bonus · taille petit
  - Elles réagissent à chaque réforme de l'école et de la famille.
- [x] **2C-13 · Les associations de défense des droits** — ★ bonus · taille petit
  - Antiracisme, droits des femmes, droits LGBT, droits des étrangers : elles mobilisent et font des recours en justice.
- [x] **2C-14 · Les anciens combattants et les rapatriés** — un jour peut-être · taille petit
  - Très présents dans les commémorations et sensibles aux questions de mémoire.
- [x] **2C-15 · Les représentants des cultes** — ★ bonus · taille petit
  - Les vœux aux autorités religieuses et les grands dîners communautaires sont des passages obligés, avec leurs pièges.
- [x] **2C-16 · Les think tanks** — ★ bonus · taille petit
  - Des centres de réflexion de gauche, de droite et libéraux publient des notes qui te donnent des idées et de la crédibilité.
- [x] **2C-17 · Les économistes vedettes** — ★★ très bien · taille petit
  - Des économistes fictifs qui passent à la télé et notent ton programme. Un soutien d'un prix Nobel vaut de l'or.
- [x] **2C-18 · Les contourner ou les écouter** — ★★★ indispensable · taille moyen
  - Gouverner sans les corps intermédiaires va plus vite, mais quand ça explose, personne ne t'aide à calmer la rue.
- [x] **2C-19 · Les tribunes collectives** — ★ bonus · taille petit
  - Un groupe publie une tribune signée par des centaines de membres pour ou contre ta réforme.
- [x] **2C-20 · La guerre des lobbies** — ★★ très bien · taille moyen
  - Deux groupes défendent des intérêts opposés (agriculteurs contre écologistes, taxis contre VTC) : tu ne peux pas plaire aux deux.
- [x] **2C-21 · Le pantouflage** — ★ bonus · taille petit
  - Tes anciens ministres partent travailler pour des lobbies : polémique, mais aussi des alliés bien placés.
- [x] **2C-22 · Le registre des rendez-vous** — ★ bonus · taille petit
  - Comme en vrai, tes rencontres avec les lobbies sont publiques. Trop de rendez-vous avec un secteur, et la presse te soupçonne.


## 2D — Ton réseau de relations

Le livre du jeu parlait d'un « graphe des amis, ennemis et obligés ». Le voici détaillé : la politique se joue aussi au carnet d'adresses et aux services rendus.

- [x] **2D-01 · Le graphe de tes relations** — ★★★ indispensable · taille gros
  - Un écran qui montre tes liens avec toutes les personnalités : amis, alliés, rivaux, ennemis, mentors, protégés. Les liens bougent au fil de la partie.
- [x] **2D-02 · Les faveurs, monnaie de la politique** — ★★★ indispensable · taille moyen
  - Chaque service rendu crée une dette. Tu peux « encaisser » une faveur au bon moment (un vote, un soutien, un silence).
- [x] **2D-03 · Les obligés qui réclament leur dû** — ★★ très bien · taille moyen
  - Ceux à qui tu dois quelque chose viennent le réclamer, souvent au pire moment. Refuser crée un ennemi.
- [x] **2D-04 · La rancune qui dure** — ★★★ indispensable · taille petit
  - Une humiliation ou une trahison laisse une trace pendant des années de jeu. Ton ennemi attendra son heure.
- [x] **2D-05 · Les amitiés au-delà des partis** — ★★ très bien · taille petit
  - Des amitiés avec des adversaires politiques : utiles pour négocier, suspectes aux yeux de ton camp.
- [x] **2D-06 · La familiarité** — ★ bonus · taille petit
  - Vouvoiement, tutoiement, intimité : plus tu connais quelqu'un, plus tes déjeuners et tes appels sont efficaces.
- [x] **2D-07 · Les clans et les écuries** — ★★ très bien · taille moyen
  - Autour de chaque grande figure, un clan de fidèles. En rejoindre un apporte une protection, mais t'enferme.
- [x] **2D-08 · Les clubs et dîners d'influence** — ★ bonus · taille petit
  - Des cercles discrets où se croisent patrons, politiques et journalistes. Y entrer ouvre des portes et attire les soupçons.
- [x] **2D-09 · Ta promotion d'école** — ★ bonus · taille petit
  - Les anciens de ta promo (Sciences Po, ENA, grande école) sont partout : un réseau immédiat dans l'administration et les entreprises.
- [x] **2D-10 · La messagerie des personnalités** — ★★★ indispensable · taille moyen
  - Les personnalités t'envoient des SMS : une félicitation, une menace, une proposition, un message vexé après une attaque.
- [x] **2D-11 · La réconciliation** — ★ bonus · taille petit
  - Se réconcilier avec un ennemi par un geste public (un hommage, un ministère, une poignée de main) : rare et puissant.
- [x] **2D-12 · Le baiser de Judas** — ★★ très bien · taille petit
  - Un allié de toujours te trahit au moment décisif : un événement rare, très marquant.
- [x] **2D-13 · Les parrains de carrière** — ★★ très bien · taille petit
  - Une grande figure te prend sous son aile. Son soutien te fait monter, sa chute t'entraîne.
- [x] **2D-14 · Présenter deux personnes** — ★ bonus · taille petit
  - Mettre en relation deux personnalités de ton réseau pour créer une alliance qui te sert.
- [x] **2D-15 · La fiche relation détaillée** — ★★ très bien · taille moyen
  - Pour chaque personnalité : ce qu'elle pense de toi, pourquoi, et l'historique de vos échanges.
- [x] **2D-16 · Les témoins gênants** — un jour peut-être · taille petit
  - Quelqu'un qui t'a connu à tes débuts raconte des anecdotes. Mieux vaut entretenir la relation.


## 2E — Le temps, le rythme et le « metteur en scène »

Un bon jeu de gestion sait doser les moments calmes et les moments de tension. Ces idées travaillent le rythme de la partie, pour qu'aucune semaine ne ressemble à une autre.

- [x] **2E-01 · Le metteur en scène** — ★★★ indispensable · taille moyen
  - Un système qui surveille la partie et dose les événements : après trois semaines calmes, une crise ; après une grosse crise, un peu de répit. Tout reste calculé par du code.
- [x] **2E-02 · Les saisons politiques** — ★★★ indispensable · taille moyen
  - La rentrée de septembre, la trêve des confiseurs, le mois d'août vide, le printemps social, la session budgétaire de l'automne : chaque période a son ambiance et ses événements.
- [x] **2E-03 · Les grands jours heure par heure** — ★★★ indispensable · taille gros
  - Les soirs d'élection, les jours de débat ou de crise grave, le temps avance heure par heure, avec plusieurs décisions dans la journée.
- [x] **2E-04 · Le cycle de l'info dans la journée** — ★★ très bien · taille moyen
  - La matinale fixe le sujet, le midi le confirme, le 20 h l'installe, la nuit les réseaux s'enflamment. Une annonce n'a pas le même effet selon l'heure.
- [x] **2E-05 · Enterrer une mauvaise nouvelle** — ★★ très bien · taille petit
  - Annoncer une décision impopulaire un vendredi soir d'été, ou le jour d'un grand match, pour qu'on en parle moins.
- [x] **2E-06 · Les bilans à date fixe** — ★★ très bien · taille petit
  - Les 100 jours, un an de mandat, la mi-mandat : les médias font ton bilan et les sondages le notent.
- [x] **2E-07 · Les jours fériés et les ponts** — ★ bonus · taille petit
  - Le 1er mai, le 8 mai, le 11 novembre, les ponts de mai : des commémorations à présider et un pays au ralenti.
- [x] **2E-08 · L'avance rapide intelligente** — ★★★ indispensable · taille petit
  - Sauter jusqu'au prochain moment important avec un résumé de ce qui s'est passé entretemps.
- [x] **2E-09 · Le temps réel en option** — un jour peut-être · taille petit
  - Un mode où le temps avance tout seul (une journée toutes les X secondes), pour les joueurs qui aiment la pression.
- [x] **2E-10 · Les nouveaux visages** — ★★ très bien · taille moyen
  - Chaque année, de nouvelles figures politiques apparaissent (jeunes députés, maires remarqués), avec des noms et des parcours crédibles.
- [x] **2E-11 · Le retrait des anciens** — ★ bonus · taille petit
  - Les personnalités les plus âgées se retirent peu à peu de la vie politique au fil des années de jeu.
- [x] **2E-12 · Les semaines spéciales** — ★ bonus · taille petit
  - Une semaine sans crise devient une « semaine de terrain » : l'occasion de placer tes sujets.
- [x] **2E-13 · Le compte à rebours visible** — ★★ très bien · taille petit
  - Sur l'accueil, les prochaines échéances : prochain débat, prochain sondage, prochaine élection, prochain chiffre officiel.
- [x] **2E-14 · Le rythme qui s'adapte au joueur** — ★★ très bien · taille petit
  - Option « je veux plus de décisions » ou « je veux souffler » pour régler la fréquence des événements.


## 2F — De nouveaux mini-jeux

Le meeting en mini-jeu et le duel d'entre-deux-tours marchent bien. Voici d'autres moments à transformer en petites scènes jouables.

- [x] **2F-01 · Écrire son discours** — ★★★ indispensable · taille moyen
  - Assembler son discours par blocs : l'ouverture, trois thèmes, une anecdote, la phrase choc, la conclusion. Une bonne plume propose de meilleurs blocs.
- [x] **2F-02 · La conférence de presse** — ★★★ indispensable · taille moyen
  - Des journalistes lèvent la main : choisir à qui donner la parole (le média ami, le média hostile) et répondre sous pression.
- [x] **2F-03 · La cellule de crise en direct** — ★★★ indispensable · taille gros
  - Pendant une crise grave, une scène où les informations arrivent heure par heure dans la salle de crise : décider vite, avec des infos incomplètes et parfois fausses.
- [x] **2F-04 · La négociation** — ★★★ indispensable · taille moyen
  - Un mini-jeu commun pour négocier avec un syndicat, un parti ou un pays : offres, contre-offres, et une « ligne rouge » cachée de l'autre côté.
- [x] **2F-05 · La nuit du sommet européen** — ★★ très bien · taille moyen
  - À 4 h du matin, les 27 dirigeants négocient encore : alliances de dernière minute, fatigue, compromis.
- [x] **2F-06 · Le remaniement puzzle** — ★★ très bien · taille moyen
  - Composer un gouvernement qui équilibre les partis alliés, les régions, la parité, les poids lourds et les fidèles. Chaque oubli fâche quelqu'un.
- [x] **2F-07 · Le marché du dimanche** — ★ bonus · taille petit
  - Un petit jeu rapide : serrer des mains, éviter les râleurs, repérer la caméra, ne pas rater la photo.
- [x] **2F-08 · La manifestation** — ★★ très bien · taille moyen
  - Côté organisateur : choisir le parcours, gérer le service d'ordre, éviter les débordements. Côté pouvoir : le maintien de l'ordre.
- [x] **2F-09 · La soirée de dépouillement** — ★★ très bien · taille moyen
  - Suivre les résultats bureau par bureau dans ta circonscription ou ta ville, jusqu'au dernier bulletin.
- [x] **2F-10 · La signature au stylet** — ★ bonus · taille petit
  - Sur iPad, signer tes décrets et tes lois avec le doigt ou l'Apple Pencil, comme une vraie promulgation.
- [x] **2F-11 · La photo officielle** — ★ bonus · taille petit
  - Choisir la pose, le décor, les objets sur le bureau, le cadrage : ta photo officielle dit qui tu es.
- [x] **2F-12 · Le talk-show** — ★ bonus · taille moyen
  - Sur un plateau de divertissement, choisir entre l'humour, l'autodérision et le sérieux face à un animateur qui cherche le buzz.
- [x] **2F-13 · La réunion de crise du parti** — ★ bonus · taille moyen
  - Après une défaite, tous les cadres parlent en même temps : calmer, trancher, ou te faire déborder.
- [x] **2F-14 · L'interview face à un enfant** — un jour peut-être · taille petit
  - Une émission où des enfants posent des questions simples et très déstabilisantes.
- [x] **2F-15 · Le jeu des alliances de second tour** — ★★ très bien · taille moyen
  - Le soir du 1er tour, appeler les éliminés un par un en quelques heures, avant qu'ils annoncent leur consigne à la télé.


## 2G — La rue et les mouvements sociaux

La grève en 4 épisodes ouvre la voie. Ici, la rue devient un vrai acteur, avec ses formes, ses chefs, ses débordements.

- [x] **2G-01 · Les formes de mobilisation** — ★★ très bien · taille moyen
  - Grève, manifestation, blocage, occupation, pétition, rond-point, boycott : chacune a ses effets et sa durée.
- [x] **2G-02 · La convergence des luttes** — ★★★ indispensable · taille moyen
  - Plusieurs mouvements séparés peuvent fusionner (étudiants, cheminots, agriculteurs). Le danger maximal pour un gouvernement.
- [x] **2G-03 · Les figures surgies de la rue** — ★★ très bien · taille moyen
  - Un mouvement fait émerger des porte-parole improvisés : les recevoir, les rallier, ou attendre qu'ils se déchirent entre eux.
- [x] **2G-04 · Les blocages ciblés** — ★★ très bien · taille moyen
  - Raffineries, dépôts de bus, universités, ports : chaque blocage coupe quelque chose de précis (essence, cours, importations).
- [x] **2G-05 · Les débordements** — ★★ très bien · taille petit
  - Casseurs en marge des manifestations : les condamner, en parler peu, ou en faire un argument contre le mouvement.
- [x] **2G-06 · Les enquêtes sur les violences policières** — ★ bonus · taille petit
  - Une vidéo d'intervention violente déclenche une enquête interne, puis parfois un procès qui ravive les tensions.
- [x] **2G-07 · Le préfet de police** — ★ bonus · taille petit
  - Un personnage avec ses stats (fermeté, sang-froid, loyauté), qui peut calmer une manifestation ou la faire dégénérer.
- [x] **2G-08 · Les cagnottes de soutien** — ★ bonus · taille petit
  - Une cagnotte en ligne finance une grève qui dure plus longtemps.
- [x] **2G-09 · Les contre-manifestations** — ★ bonus · taille petit
  - Un camp en face défile aussi : le rapport de force se joue dans la rue et à la télé.
- [x] **2G-10 · Les occupations de territoire** — ★ bonus · taille petit
  - Des militants occupent durablement un site contre un grand projet : évacuer (images violentes) ou attendre (le projet bloqué).
- [x] **2G-11 · La grève générale** — ★ bonus · taille moyen
  - Rare, mais possible si la tension sociale atteint le maximum : le pays s'arrête.
- [x] **2G-12 · Le mouvement qui devient un parti** — ★★ très bien · taille moyen
  - Si un mouvement dure, il peut présenter des listes aux élections suivantes et te voler des voix.


## 2H — L'Europe en vrai

Bruxelles décide d'une grande partie des règles. Voici l'Union européenne comme un vrai terrain de jeu, avec ses institutions et ses bras de fer.

- [x] **2H-01 · Nommer le ou la commissaire européen·ne** — ★★ très bien · taille moyen
  - Tu proposes un nom, puis tu négocies son portefeuille avec la présidence de la Commission. Un gros portefeuille vaut de l'or.
- [x] **2H-02 · Le Parlement européen** — ★★ très bien · taille moyen
  - Ses groupes politiques et les eurodéputés de ton parti votent des textes qui s'imposeront à la France.
- [x] **2H-03 · Les votes au Conseil de l'UE** — ★★ très bien · taille moyen
  - Certains sujets se votent à la majorité, d'autres à l'unanimité : former une minorité de blocage ou isoler un pays.
- [x] **2H-04 · Les directives à appliquer** — ★ bonus · taille petit
  - Bruxelles adopte une règle : tu dois la traduire dans la loi française, ou payer une amende si tu traînes.
- [x] **2H-05 · La Cour de justice de l'UE** — ★ bonus · taille petit
  - Elle peut condamner la France ou annuler une de tes lois.
- [x] **2H-06 · Le budget européen et la PAC** — ★★ très bien · taille moyen
  - Négocier le budget européen sur sept ans : l'argent de la politique agricole commune est vital pour les agriculteurs français.
- [x] **2H-07 · Les alliances entre pays** — ★★ très bien · taille moyen
  - Le couple avec l'Allemagne, les pays du Sud, les pays du Nord plus économes, l'Est inquiet de la Russie : des alliances différentes selon les sujets.
- [x] **2H-08 · L'élargissement** — ★ bonus · taille petit
  - Faire entrer l'Ukraine, la Moldavie ou les Balkans dans l'UE : enjeu géopolitique, colère possible des agriculteurs.
- [x] **2H-09 · Les élections européennes en vrai** — ★ bonus · taille moyen
  - Les listes des autres pays existent aussi : le résultat change le Parlement européen et la présidence de la Commission.
- [x] **2H-10 · Le référendum européen** — ★ bonus · taille petit
  - Soumettre un traité européen au peuple, avec le souvenir de 2005 en arrière-plan.


## 2I — Les coulisses de l'Élysée

Être président·e, c'est aussi un décor, un protocole, des habitudes. De petites touches qui donnent l'impression d'y être vraiment.

- [x] **2I-01 · Le premier Conseil des ministres** — ★★ très bien · taille petit
  - Une scène particulière : photo sur le perron, premières consignes, premières fuites.
- [x] **2I-02 · Le portrait officiel** — ★★ très bien · taille petit
  - Choisir le décor, les objets, la pose, le style : il sera accroché dans toutes les mairies et commenté par la presse.
- [x] **2I-03 · Le dîner d'État** — ★ bonus · taille petit
  - Recevoir un dirigeant étranger : choisir le menu, les vins, les invités. Un plan de table raté peut créer un incident.
- [x] **2I-04 · L'avion présidentiel et les cortèges** — ★ bonus · taille petit
  - Les voyages ont un coût et une image : avion pour un trajet court, cortège qui bloque une ville.
- [x] **2I-05 · Les vacances au fort de Brégançon** — ★ bonus · taille petit
  - La résidence d'été du président : repos, mais photos et polémiques si une crise éclate.
- [x] **2I-06 · La garden-party du 14 Juillet** — un jour peut-être · taille petit
  - Supprimée, rétablie, réservée aux héros du quotidien ? Une petite décision très symbolique.
- [x] **2I-07 · Les cadeaux diplomatiques** — un jour peut-être · taille petit
  - Offrir et recevoir des cadeaux, tous inscrits dans un registre. Un cadeau trop cher fait scandale.
- [x] **2I-08 · Le budget de l'Élysée** — ★ bonus · taille petit
  - La Cour des comptes épluche les dépenses : vaisselle, fleurs, voyages. Faire des économies est populaire.
- [x] **2I-09 · Matignon contre l'Élysée** — ★★ très bien · taille moyen
  - Les équipes du président et celles du Premier ministre se disputent l'influence : fuites, notes contradictoires, arbitrages.
- [x] **2I-10 · L'agenda public et l'agenda caché** — ★ bonus · taille petit
  - Certains rendez-vous sont publics, d'autres secrets. Un rendez-vous secret découvert fait les gros titres.
- [x] **2I-11 · Le domaine réservé** — ★ bonus · taille petit
  - Défense et affaires étrangères comme terrain du président : des décisions sans passer par le Parlement, mais tout le poids repose sur toi.
- [x] **2I-12 · Les Journées du patrimoine** — un jour peut-être · taille petit
  - L'Élysée ouvre ses portes au public : un moment de proximité, avec des rencontres imprévues.


## 2J — Des adversaires plus vivants

Les candidats IA ont maintenant une personnalité. L'étape suivante : qu'ils jouent vraiment, gouvernent vraiment et réagissent à toi comme des rivaux humains.

- [x] **2J-01 · Les présidents IA gouvernent pour de vrai** — ★★★ indispensable · taille gros
  - Si un candidat géré par l'ordinateur gagne, il applique son programme, loi par loi, avec ses réglages, ses ministres et ses 49.3. Tu le combats depuis l'opposition.
- [x] **2J-02 · Les gouvernements IA ont leurs crises** — ★★ très bien · taille moyen
  - Le gouvernement IA traverse grèves, affaires et censures comme toi, et tu peux en profiter.
- [x] **2J-03 · La vie des partis adverses** — ★★ très bien · taille moyen
  - Les autres partis changent de chef, se déchirent, fusionnent ou s'allient entre eux sans toi.
- [x] **2J-04 · Les IA ripostent** — ★★★ indispensable · taille moyen
  - Attaquer un rival déclenche une réponse dans les jours qui suivent : un communiqué, une attaque sur ton point faible, parfois une affaire qui sort.
- [x] **2J-05 · Les IA débauchent tes élus** — ★★ très bien · taille petit
  - Les candidats gérés par l'ordinateur tentent eux aussi de te voler des députés et des maires.
- [x] **2J-06 · Les IA ont des objectifs** — ★★ très bien · taille moyen
  - Chaque grande figure IA a un but (gagner en 2027, préparer 2032, prendre la tête de son parti) qui explique ses choix.
- [x] **2J-07 · Les dauphins** — ★★ très bien · taille petit
  - Chaque leader a un ou une héritière désignée, qui prend la relève quand il ou elle se retire ou chute.
- [x] **2J-08 · Les IA passent dans les mêmes médias que toi** — ★★ très bien · taille moyen
  - Le fil d'actualité montre leurs interviews et leurs petites phrases, avec les mêmes règles que les tiennes.
- [x] **2J-09 · L'opposition IA qui harcèle** — ★★ très bien · taille moyen
  - Quand tu gouvernes, l'opposition dépose des motions, saisit le Conseil constitutionnel, lance des commissions d'enquête.
- [x] **2J-10 · Des IA qui se trompent** — ★ bonus · taille petit
  - Les candidats IA font aussi des gaffes, des mauvais choix et des erreurs de stratégie. Le jeu paraît moins mécanique.
- [x] **2J-11 · Le niveau des IA** — ★★ très bien · taille moyen
  - En difficile, les IA lisent mieux les sondages et frappent au bon moment ; en facile, elles hésitent et se dispersent.
- [x] **2J-12 · Les alliances entre IA contre toi** — ★★ très bien · taille moyen
  - Si tu domines trop, les autres peuvent s'unir pour te faire barrage.
- [x] **2J-13 · La fiche de rival** — ★★ très bien · taille moyen
  - Une page par adversaire : sa tactique actuelle, ses sujets, ses forces, ses failles connues, ses relations avec toi.


## 2K — Le récit, la mémoire et l'héritage

Ce qui rend une partie inoubliable, c'est l'histoire qu'elle raconte. Ces idées gardent une trace de tout ce que tu as vécu, et permettent de continuer après toi.

- [x] **2K-01 · Ta page d'encyclopédie** — ★★★ indispensable · taille moyen
  - Une page façon encyclopédie en ligne sur ton personnage, écrite automatiquement par le jeu et mise à jour au fil de ta carrière : parcours, mandats, affaires, citations.
- [x] **2K-02 · Le livre de ta vie** — ★★★ indispensable · taille moyen
  - À la fin d'une partie, exporter une biographie illustrée de ta carrière en PDF, avec tes unes, tes chiffres et tes grands moments.
- [x] **2K-03 · « Précédemment dans Pouvoir… »** — ★★★ indispensable · taille petit
  - Au lancement, un résumé de deux minutes de ce qui s'est passé à la dernière session, comme au début d'un épisode de série.
- [x] **2K-04 · L'album des unes** — ★★ très bien · taille petit
  - Toutes les unes où tu apparais, rangées comme un album à feuilleter.
- [x] **2K-05 · Le carnet de campagne** — ★ bonus · taille moyen
  - Un journal intime de ton personnage, écrit par le jeu, qui raconte ses doutes et ses joies après chaque grand moment.
- [x] **2K-06 · Tes statistiques de carrière** — ★★ très bien · taille petit
  - Comme les stats d'un entraîneur dans FM : élections disputées et gagnées, lois votées, motions survécues, débats gagnés, scandales encaissés.
- [x] **2K-07 · Les citations célèbres** — ★ bonus · taille petit
  - Le jeu retient tes phrases les plus marquantes et les ressort dans tes bilans et ta biographie.
- [x] **2K-08 · Le musée de la partie** — un jour peut-être · taille petit
  - Des objets souvenirs débloqués : le stylo de ta première loi, la cravate du grand débat, l'affiche de ta première campagne.
- [x] **2K-09 · Ta place dans les manuels d'histoire** — ★★ très bien · taille petit
  - À la fin, un court paragraphe « tel qu'on l'apprendra en 2060 » qui résume ton passage au pouvoir.
- [x] **2K-10 · Les lieux qui porteront ton nom** — un jour peut-être · taille petit
  - Après ta carrière, des rues, des écoles ou des gares peuvent porter ton nom selon ton bilan.
- [x] **2K-11 · Les mémoires** — ★ bonus · taille moyen
  - Choisir ce que tu racontes dans tes mémoires : régler des comptes, révéler des secrets, ou rester digne. Ça change la fin de partie de tes anciens rivaux.
- [x] **2K-12 · Le documentaire de fin** — ★ bonus · taille moyen
  - Une séquence qui retrace ta carrière en images et en titres, avec une musique.
- [x] **2K-13 · Continuer avec ton dauphin** — ★★★ indispensable · taille gros
  - Quand ton personnage se retire, continuer la partie avec ton héritier ou ton héritière politique, comme un nouvel entraîneur reprend le club dans FM.
- [x] **2K-14 · Les enfants en politique** — ★ bonus · taille moyen
  - Ton fils ou ta fille peut se lancer à son tour, avec ton nom comme atout et comme poids.
- [x] **2K-15 · Le parti après toi** — ★★ très bien · taille moyen
  - Choisir de préparer ta succession ou de tout garder jusqu'au bout : le parti survit ou s'effondre après ton départ.
- [x] **2K-16 · La transmission d'un fief** — ★ bonus · taille petit
  - Passer ta mairie ou ta circonscription à un proche, au risque d'être accusé·e de népotisme.


## 2L — Une économie plus vivante

Le budget a ses vrais impôts. Maintenant, l'économie peut devenir un monde avec ses acteurs, ses chantiers et ses petits chiffres que tout le monde voit.

- [x] **2L-01 · Le tableau des prix du quotidien** — ★★★ indispensable · taille petit
  - La baguette, le plein d'essence, le ticket de métro, le loyer moyen, le panier de courses : des prix visibles qui bougent et que les journalistes te demandent.
- [x] **2L-02 · Les grands patrons comme personnages** — ★★ très bien · taille moyen
  - Des patrons fictifs avec un caractère et une relation avec toi : ils investissent, menacent de partir, financent ou critiquent.
- [x] **2L-03 · Le taux du Livret A** — ★★ très bien · taille petit
  - Comme en vrai, le gouvernement fixe le taux du Livret A : le baisser aide le logement social, le monter fait plaisir aux épargnants.
- [x] **2L-04 · Les grands chantiers qui dérapent** — ★★★ indispensable · taille moyen
  - Lancer une ligne de TGV, un métro, une centrale : des années de travaux, des coûts qui explosent, une inauguration parfois par ton successeur.
- [x] **2L-05 · Accueillir un grand événement** — ★ bonus · taille moyen
  - Candidater pour une exposition universelle, une Coupe du monde, des Jeux : fierté nationale, coût énorme, chantiers en retard.
- [x] **2L-06 · Les aides aux entreprises avec conditions** — ★★ très bien · taille petit
  - Donner de l'argent à une entreprise contre des promesses d'emplois. Si elle licencie quand même, scandale.
- [x] **2L-07 · Les fermetures en cascade** — ★★ très bien · taille moyen
  - Une usine qui ferme fait tomber ses sous-traitants : toute une région peut basculer.
- [x] **2L-08 · Les start-up et la tech** — ★ bonus · taille petit
  - Un écosystème qui grandit ou s'effondre selon tes impôts et tes lois, avec des réussites à saluer.
- [x] **2L-09 · L'apprentissage et l'emploi des jeunes** — ★ bonus · taille petit
  - Des aides à l'embauche des jeunes qui coûtent cher mais font baisser le chômage des moins de 25 ans.
- [x] **2L-10 · Le tourisme saison par saison** — ★ bonus · taille petit
  - L'été et les vacances de ski rapportent gros : une grève ou une canicule au mauvais moment coûte cher.
- [x] **2L-11 · Les entreprises publiques** — ★★ très bien · taille moyen
  - EDF, SNCF, La Poste : des patrons à nommer, des grèves à gérer, des tarifs à fixer.
- [x] **2L-12 · La dette des Français** — un jour peut-être · taille petit
  - Le surendettement et le crédit cher touchent certaines catégories et nourrissent la colère.


## 2M — Les Français du quotidien

Les catégories d'électeurs sont des chiffres. Ici, on leur donne des visages, pour sentir les effets de ses décisions.

- [x] **2M-01 · Huit Français qui te suivent toute la partie** — ★★★ indispensable · taille moyen
  - Huit personnages fictifs (une infirmière à Lille, un retraité en Corrèze, une étudiante à Lyon, un artisan en Bretagne, un chômeur à Marseille…) qui réagissent à tes décisions avec leurs mots.
- [x] **2M-02 · Le micro-trottoir** — ★★★ indispensable · taille petit
  - Après une grande annonce, quatre passants donnent leur avis dans la rue. Plus parlant qu'un sondage.
- [x] **2M-03 · Le courrier des Français** — ★★ très bien · taille moyen
  - Chaque mois, quelques lettres de citoyens : une demande d'aide, une colère, un remerciement. Répondre peut créer un beau moment… ou une polémique.
- [x] **2M-04 · Les cahiers de doléances** — ★ bonus · taille petit
  - En période de crise, ouvrir des cahiers dans les mairies : tu découvres ce qui fâche vraiment, région par région.
- [x] **2M-05 · Les tendances de société** — ★ bonus · taille moyen
  - Télétravail, vélo en ville, baisse de la natalité, vieillissement : des tendances lentes qui changent les attentes des électeurs.
- [x] **2M-06 · La grande cause nationale** — ★ bonus · taille petit
  - Chaque année, choisir une grande cause (santé mentale, handicap, violences faites aux femmes) avec des effets sur l'image et les budgets.
- [x] **2M-07 · Le moral par génération** — ★ bonus · taille petit
  - Les jeunes, les actifs et les retraités ne vivent pas la même France : un indicateur par génération.
- [x] **2M-08 · Les Français qui déménagent** — ★ bonus · taille moyen
  - Des grandes villes vers les villes moyennes, du nord vers le sud et l'ouest : la carte électorale bouge doucement.
- [x] **2M-09 · Le témoin du 20 h** — ★ bonus · taille petit
  - Un Français ordinaire raconte sa vie au JT, et toute la France en parle le lendemain.
- [x] **2M-10 · Les célébrations populaires** — un jour peut-être · taille petit
  - La Fête de la musique, la Coupe du monde, le Tour : des moments où le pays est de bonne humeur.


## 2N — Nouvelles tentations et zone grise

Le chapitre des tentations a été réalisé. Voici de nouvelles offres, et surtout une nouvelle famille : ce qui n'est pas illégal, mais qui peut te coûter cher si ça se sait.

### De nouvelles offres illégales

- [x] **2N-01 · L'achat de voix** — ★★★ indispensable · taille petit
  - Pendant une élection locale, un intermédiaire propose de « s'occuper » de quelques centaines d'électeurs. Très efficace dans une élection serrée, très risqué.
- [x] **2N-02 · Les procurations trafiquées** — ★★ très bien · taille petit
  - Faire voter des personnes âgées ou absentes à leur insu grâce à de fausses procurations.
- [x] **2N-03 · Le permis de construire arrangé** — ★★ très bien · taille petit
  - Maire : accorder un permis à un promoteur ami contre un « geste » pour ta campagne.
- [x] **2N-04 · Les logements sociaux pour les amis** — ★★ très bien · taille petit
  - Attribuer des logements sociaux à des proches ou à des soutiens.
- [x] **2N-05 · La subvention à l'association d'un proche** — ★★ très bien · taille petit
  - De l'argent public versé à une association amie qui travaille en fait pour toi.
- [x] **2N-06 · Le fichier d'électeurs volé** — ★★★ indispensable · taille petit
  - Une entreprise propose des millions de données personnelles pour cibler tes messages. Efficace, illégal, explosif.
- [x] **2N-07 · L'enregistrement volé** — ★★ très bien · taille petit
  - Quelqu'un a enregistré un rival en privé et te propose l'audio.
- [x] **2N-08 · Faire fuiter un rapport secret** — ★★ très bien · taille petit
  - Faire sortir dans la presse un rapport secret qui gêne un adversaire.
- [x] **2N-09 · Le diplôme arrangé** — ★ bonus · taille petit
  - Une université peu regardante propose un diplôme ou un mémoire écrit par un autre. Utile pour ta crédibilité… jusqu'à la vérification.
- [x] **2N-10 · L'épidémie cachée** — ★★★ indispensable · taille petit
  - Avant une élection, ton ministre propose de retarder l'annonce d'une épidémie pour ne pas affoler le pays.
- [x] **2N-11 · Le voyage offert** — ★ bonus · taille petit
  - Un pays étranger t'offre des vacances de luxe avec ta famille.
- [x] **2N-12 · Les cryptomonnaies anonymes** — ★ bonus · taille petit
  - Un financement en cryptomonnaie impossible à tracer… en théorie.
- [x] **2N-13 · La pression sur un sondeur** — ★ bonus · taille petit
  - Faire comprendre à un institut que ses contrats publics dépendent de ses résultats.
- [x] **2N-14 · Le préfet aux ordres** — ★ bonus · taille petit
  - Demander aux préfets de favoriser les villes de ton camp dans les subventions.
- [x] **2N-15 · L'appel d'offres des grands travaux** — ★★ très bien · taille petit
  - Un consortium propose de truquer l'appel d'offres d'un grand chantier contre un financement.
- [x] **2N-16 · L'abus de bien social** — ★ bonus · taille petit
  - Faire payer des dépenses personnelles par ton ancienne entreprise ou celle d'un ami.
- [x] **2N-17 · L'écoute d'un ministre** — ★★ très bien · taille petit
  - Faire surveiller un ministre de ton propre gouvernement que tu soupçonnes de trahison.
- [x] **2N-18 · Le visa pour un proche** — ★ bonus · taille petit
  - Intervenir pour qu'un ami ou un donateur obtienne un visa, une naturalisation ou une décoration.

### La zone grise

- [x] **2N-19 · Le principe de la zone grise** — ★★★ indispensable · taille moyen
  - Des choix légaux mais moralement douteux : pas de procès, mais une sanction d'image si ça sort. Un nouveau niveau dans « Mes secrets » : « Pas illégal, mais… ».
- [x] **2N-20 · Le conflit d'intérêts légal** — ★★ très bien · taille petit
  - Faire voter une loi qui profite à un secteur où travaille ton conjoint ou ta conjointe.
- [x] **2N-21 · La promesse intenable** — ★★★ indispensable · taille petit
  - Promettre en sachant que tu ne pourras pas tenir : gain immédiat, compteur des promesses qui explose plus tard.
- [x] **2N-22 · Le chiffre faux en débat** — ★★ très bien · taille petit
  - Lancer un chiffre faux mais percutant : effet sur le moment, fact-checking le lendemain.
- [x] **2N-23 · La récupération d'un drame** — ★★ très bien · taille petit
  - Utiliser un fait divers pour faire passer ton message : efficace auprès de ta base, choquant pour les autres.
- [x] **2N-24 · Le reniement** — ★ bonus · taille petit
  - Abandonner discrètement une promesse phare : personne ne s'en rend compte… sauf si un journaliste fait le compte.
- [x] **2N-25 · Les vacances payées par un ami** — ★ bonus · taille petit
  - Séjourner chez un ami milliardaire : rien d'illégal, mais une photo suffit.
- [x] **2N-26 · Le pantouflage annoncé** — ★ bonus · taille petit
  - Préparer ta reconversion dans une entreprise que tu as aidée quand tu étais au pouvoir.
- [x] **2N-27 · Le cumul des indemnités** — ★ bonus · taille petit
  - Toucher plusieurs indemnités ou retraites d'élu en même temps, dans les règles mais mal vu.
- [x] **2N-28 · L'instrumentalisation d'un sondage** — un jour peut-être · taille petit
  - Ne publier que les sondages qui t'arrangent et cacher les autres.


## 2O — 100 nouveaux événements

Le jeu en compte 82. Le tome 1 en proposait 150. En voici 100 autres, tous nouveaux, pour viser 300 modèles. Chacun tient en une ligne : le principe, puis à Claude Code d'écrire les choix et les effets.

### Campagne et vie politique

- [x] **2O-001 · Le sosie** — ★ bonus · taille petit
  - Un sosie de toi fait le buzz sur TikTok en se moquant de tes tics.
- [x] **2O-002 · Le meeting annulé** — ★★ très bien · taille petit
  - La préfecture interdit ton meeting pour raisons de sécurité : obéir ou maintenir.
- [x] **2O-003 · La salle qui se désiste** — ★ bonus · taille petit
  - Le propriétaire de la salle annule ton meeting sous la pression : trouver un plan B en 48 heures.
- [x] **2O-004 · La fuite de ton programme** — ★★ très bien · taille petit
  - Ton programme complet sort dans la presse avant ta présentation officielle.
- [x] **2O-005 · Le soutien embarrassant** — ★★ très bien · taille petit
  - Une personnalité très controversée annonce qu'elle votera pour toi.
- [x] **2O-006 · Le ralliement d'un ancien rival** — ★ bonus · taille petit
  - Un ex-adversaire de primaire te rejoint, mais ses fidèles grincent.
- [x] **2O-007 · L'appel des 100 maires** — ★ bonus · taille petit
  - Cent maires ruraux publient une lettre ouverte et attendent ta réponse.
- [x] **2O-008 · La photo truquée** — ★★ très bien · taille petit
  - Une photo retouchée te montre dans une situation gênante. Démentir lui donne de l'écho.
- [x] **2O-009 · Le parrainage surprise** — un jour peut-être · taille petit
  - Un maire d'un tout autre bord te parraine « pour la démocratie ».
- [x] **2O-010 · Le candidat homonyme** — ★ bonus · taille petit
  - Un inconnu portant presque le même nom que toi se présente pour semer la confusion.
- [x] **2O-011 · La boulette d'un porte-parole** — ★★ très bien · taille petit
  - Ton porte-parole contredit ton programme en direct.
- [x] **2O-012 · Le livre de ton ex** — ★ bonus · taille petit
  - Ton ex-conjoint·e publie un livre sur votre vie commune.
- [x] **2O-013 · L'interview volée** — ★★ très bien · taille petit
  - Un journaliste se fait passer pour un militant et filme tes propos en privé.
- [x] **2O-014 · La rumeur de retrait** — ★ bonus · taille petit
  - Une rumeur affirme que tu vas abandonner : démentir vite ou laisser planer.
- [x] **2O-015 · Le meeting concurrent** — ★★ très bien · taille petit
  - Un rival organise son meeting le même jour, dans la même ville, à 500 mètres du tien.
- [x] **2O-016 · Le grand oral raté** — ★ bonus · taille petit
  - Tu bafouilles devant un parterre de patrons ou de maires.
- [x] **2O-017 · La question de l'enfant** — ★ bonus · taille petit
  - Un enfant te pose une question naïve et terrible devant les caméras.
- [x] **2O-018 · Les vieux votes à l'Assemblée** — ★★ très bien · taille petit
  - Un journaliste ressort tes votes passés qui contredisent ton programme.
- [x] **2O-019 · La pétition des militants** — ★ bonus · taille petit
  - Tes propres militants signent une pétition contre une de tes positions.
- [x] **2O-020 · La vidéo de ta jeunesse en manif** — ★ bonus · taille petit
  - Une vidéo te montre il y a vingt ans dans un cortège très radical.
- [x] **2O-021 · Le militant qui s'enchaîne à ton QG** — un jour peut-être · taille petit
  - Un militant écologiste s'enchaîne devant ton siège de campagne avec les caméras.
- [x] **2O-022 · Le grand-père qui pleure** — un jour peut-être · taille petit
  - Un retraité ému aux larmes devant toi : la vidéo émeut ou on t'accuse de mise en scène.
- [x] **2O-023 · La chanson contre toi** — ★ bonus · taille petit
  - Un rappeur sort un morceau qui te vise et qui cartonne.
- [x] **2O-024 · Le faux compte officiel** — ★ bonus · taille petit
  - Un faux compte à ton nom publie des annonces bidon reprises par des médias.
- [x] **2O-025 · Le bus de campagne en panne** — un jour peut-être · taille petit
  - Ta tournée s'arrête sur une aire d'autoroute : catastrophe ou moment sympathique ?

### Société et faits divers

- [x] **2O-026 · La vague de froid** — ★★ très bien · taille petit
  - Des SDF meurent dans la rue, les associations t'interpellent.
- [x] **2O-027 · La chute d'un pont** — ★★ très bien · taille petit
  - Un pont s'effondre : l'entretien des infrastructures devient l'affaire de tous.
- [x] **2O-028 · L'accident ferroviaire** — ★ bonus · taille petit
  - Un train déraille : enquête, colère contre le manque d'investissement.
- [x] **2O-029 · L'incendie d'un monument** — ★ bonus · taille petit
  - Un monument historique brûle : souscription nationale, promesse de reconstruction.
- [x] **2O-030 · La découverte archéologique** — un jour peut-être · taille petit
  - Une découverte majeure sur un chantier : bloquer le projet ou continuer.
- [x] **2O-031 · La pollution d'une rivière** — ★ bonus · taille petit
  - Une usine pollue un cours d'eau : poissons morts, colère des riverains.
- [x] **2O-032 · Le village sans médecin** — ★ bonus · taille petit
  - Le dernier médecin d'un village part à la retraite : la presse locale en fait sa une.
- [x] **2O-033 · La fermeture d'une maternité** — ★ bonus · taille petit
  - Une petite maternité ferme, les habitants manifestent.
- [x] **2O-034 · L'enfant disparu** — ★ bonus · taille petit
  - Une disparition mobilise tout le pays pendant des jours.
- [x] **2O-035 · Le harcèlement scolaire** — ★ bonus · taille petit
  - Le suicide d'un collégien harcelé bouleverse la France et appelle une réponse.
- [x] **2O-036 · Le scandale du lait infantile** — ★ bonus · taille petit
  - Des produits pour bébés contaminés : les parents paniquent.
- [x] **2O-037 · Le bug des impôts** — ★ bonus · taille petit
  - Un bug informatique envoie de mauvais avis d'imposition à des millions de foyers.
- [x] **2O-038 · La pénurie de profs** — ★★ très bien · taille petit
  - Des milliers de classes sans professeur à la rentrée.
- [x] **2O-039 · Les cambriolages en série** — un jour peut-être · taille petit
  - Une vague de cambriolages dans une région inquiète les habitants.
- [x] **2O-040 · La grève des urgences** — ★★ très bien · taille petit
  - Les services d'urgence ferment la nuit dans plusieurs villes.
- [x] **2O-041 · La sécheresse et les restrictions d'eau** — ★ bonus · taille petit
  - Interdiction d'arroser, agriculteurs à bout, conflits d'usage.
- [x] **2O-042 · La marée noire** — ★ bonus · taille petit
  - Un pétrolier s'échoue sur les côtes bretonnes.
- [x] **2O-043 · Les rats à Paris** — un jour peut-être · taille petit
  - Une polémique très médiatisée qui déborde sur la politique nationale.
- [x] **2O-044 · La fusillade dans une ville moyenne** — ★ bonus · taille petit
  - Le trafic de drogue touche une ville jusque-là calme.
- [x] **2O-045 · La panne du 112** — ★ bonus · taille petit
  - Les numéros d'urgence ne répondent plus pendant une nuit entière.
- [x] **2O-046 · Les inondations dans une banlieue** — ★ bonus · taille petit
  - Un quartier populaire sous l'eau : la question des inégalités face aux catastrophes.
- [x] **2O-047 · La fête qui tourne mal** — un jour peut-être · taille petit
  - Un mouvement de foule pendant une fête de village ou un festival.
- [x] **2O-048 · Le prof menacé pour un cours** — ★ bonus · taille petit
  - Un enseignant menacé après un cours sur la laïcité ou l'histoire.
- [x] **2O-049 · La mort d'un pompier** — ★ bonus · taille petit
  - Un pompier meurt en intervention : hommage national, débat sur les moyens.

### Économie et social

- [x] **2O-050 · La pénurie de logements étudiants** — ★ bonus · taille petit
  - Des étudiants dorment dans leur voiture à la rentrée.
- [x] **2O-051 · Le prix du beurre** — un jour peut-être · taille petit
  - Une flambée du prix d'un produit symbolique fait les gros titres.
- [x] **2O-052 · Le géant du web qui ne paie pas d'impôts** — ★ bonus · taille petit
  - Une enquête révèle le montage fiscal d'une grande entreprise du numérique.
- [x] **2O-053 · La grève des livreurs** — ★ bonus · taille petit
  - Les livreurs à vélo bloquent les grandes villes pour un salaire minimum.
- [x] **2O-054 · L'usine rachetée par la Chine** — ★★ très bien · taille petit
  - Une usine stratégique passe sous contrôle étranger.
- [x] **2O-055 · Le PDG au salaire record** — ★ bonus · taille petit
  - Le salaire d'un grand patron provoque l'indignation.
- [x] **2O-056 · Le plan de départs volontaires** — ★ bonus · taille petit
  - Une banque supprime des milliers de postes malgré des profits records.
- [x] **2O-057 · La faillite d'une compagnie aérienne** — ★ bonus · taille petit
  - Des milliers de passagers bloqués, des emplois menacés.
- [x] **2O-058 · L'agriculteur qui se suicide** — ★ bonus · taille petit
  - Le mal-être agricole revient au premier plan.
- [x] **2O-059 · Les familles qui ne se chauffent plus** — ★★ très bien · taille petit
  - En plein hiver, des reportages montrent des familles qui coupent le chauffage pour payer le loyer.
- [x] **2O-060 · La hausse des péages** — un jour peut-être · taille petit
  - Les autoroutes augmentent leurs tarifs au 1er février.
- [x] **2O-061 · Le casse du siècle** — un jour peut-être · taille petit
  - Un vol spectaculaire dans un musée fait le tour du monde.
- [x] **2O-062 · La retraite d'un champion** — un jour peut-être · taille petit
  - Un sportif adoré prend sa retraite : tout le monde veut être sur la photo.
- [x] **2O-063 · Le Black Friday des polémiques** — un jour peut-être · taille petit
  - Une grande enseigne est accusée de pratiques douteuses.
- [x] **2O-064 · Le crash d'une start-up star** — ★ bonus · taille petit
  - La start-up que tu as citée en exemple fait faillite.

### Monde et géopolitique

- [x] **2O-065 · Le chef d'État en visite qui dérape** — ★★ très bien · taille petit
  - Un dirigeant étranger reçu à Paris fait une déclaration choquante.
- [x] **2O-066 · Le journaliste français emprisonné** — ★★ très bien · taille petit
  - Un reporter français est arrêté dans un pays autoritaire.
- [x] **2O-067 · Le sportif étranger qui demande l'asile** — ★ bonus · taille petit
  - Un athlète refuse de rentrer dans son pays après une compétition en France.
- [x] **2O-068 · La base militaire fermée** — ★ bonus · taille petit
  - Un pays africain demande le départ des soldats français.
- [x] **2O-069 · La vente de Rafale annulée** — ★ bonus · taille petit
  - Un gros contrat d'armement tombe à l'eau.
- [x] **2O-070 · La catastrophe dans un pays ami** — ★ bonus · taille petit
  - Un séisme meurtrier chez un allié : envoyer des secours, de l'argent, te rendre sur place ?
- [x] **2O-071 · La guerre des subventions avec les États-Unis** — ★ bonus · taille petit
  - Washington subventionne massivement ses industries, les usines européennes partent.
- [x] **2O-072 · Le blocage d'un détroit** — ★ bonus · taille petit
  - Une crise navale menace les livraisons de gaz.
- [x] **2O-073 · L'ambassade attaquée** — ★ bonus · taille petit
  - L'ambassade de France est prise d'assaut par des manifestants à l'étranger.
- [x] **2O-074 · La fuite de documents diplomatiques** — ★ bonus · taille petit
  - Des télégrammes secrets publiés en ligne mettent la France dans l'embarras.
- [x] **2O-075 · Le vote serré à l'ONU** — ★ bonus · taille petit
  - La France doit choisir son camp lors d'un vote très suivi.
- [x] **2O-076 · L'accord historique** — ★ bonus · taille petit
  - Une négociation que tu as lancée aboutit enfin : une signature à mettre en scène.
- [x] **2O-077 · Le dirigeant étranger malade** — un jour peut-être · taille petit
  - Un allié clé disparaît de la scène, l'incertitude s'installe.
- [x] **2O-078 · Le soldat français tué** — ★ bonus · taille petit
  - Un soldat meurt en opération à l'étranger : hommage, et débat sur la présence de la France.
- [x] **2O-079 · Le pays qui expulse nos diplomates** — ★ bonus · taille petit
  - Une crise éclate avec un pays qui renvoie l'ambassadeur de France.
- [x] **2O-080 · Le hacker d'État** — ★★ très bien · taille petit
  - Une cyberattaque vole des données de millions de Français.

### Au pouvoir

- [x] **2O-081 · Le ministre qui veut ta place** — ★★ très bien · taille petit
  - Un ministre lance un « club de réflexion » qui ressemble à une écurie présidentielle.
- [x] **2O-082 · La fronde des députés de ta majorité** — ★★ très bien · taille petit
  - Une cinquantaine de députés de ton camp menacent de voter contre ta prochaine loi.
- [x] **2O-083 · L'erreur de l'administration** — ★ bonus · taille petit
  - Une circulaire absurde fait le tour des réseaux et te ridiculise.
- [x] **2O-084 · Le haut fonctionnaire qui démissionne** — ★ bonus · taille petit
  - Un directeur d'administration démissionne avec une lettre accablante.
- [x] **2O-085 · Le rapport enterré** — ★ bonus · taille petit
  - Un rapport que tu as caché ressort dans la presse.
- [x] **2O-086 · La perquisition dans un ministère** — ★★ très bien · taille petit
  - Des enquêteurs fouillent les bureaux d'un ministre.
- [x] **2O-087 · La loi votée par erreur** — ★★ très bien · taille petit
  - Un amendement de l'opposition passe à cause de l'absence de tes députés.
- [x] **2O-088 · Le Sénat qui bloque** — ★ bonus · taille petit
  - Le Sénat rejette coup sur coup trois de tes textes.
- [x] **2O-089 · Le Conseil d'État qui annule** — ★ bonus · taille petit
  - Une de tes mesures phares est annulée par le juge.
- [x] **2O-090 · Le budget rectificatif** — ★★ très bien · taille petit
  - Les recettes manquent : il faut un nouveau budget en cours d'année.
- [x] **2O-091 · L'anniversaire de ton élection** — ★ bonus · taille petit
  - Bilan d'un an : sondages, éditos, unes.
- [x] **2O-092 · La sortie de livre d'un ancien ministre** — ★★ très bien · taille petit
  - Ton ancien ministre règle ses comptes dans un livre.
- [x] **2O-093 · Le dîner qui fuite** — ★ bonus · taille petit
  - Le menu d'un dîner officiel très coûteux est publié pendant une crise sociale.
- [x] **2O-094 · La gaffe d'un conseiller en off** — ★ bonus · taille petit
  - Un conseiller insulte les électeurs d'une région devant un journaliste.
- [x] **2O-095 · L'hommage oublié** — un jour peut-être · taille petit
  - Tu oublies de saluer la mort d'une personnalité populaire.
- [x] **2O-096 · La vague de démissions de maires** — ★ bonus · taille petit
  - Des centaines de maires jettent l'éponge, épuisés.
- [x] **2O-097 · Le conflit avec le chef d'état-major** — ★ bonus · taille petit
  - Le chef des armées conteste publiquement tes choix budgétaires.
- [x] **2O-098 · La découverte d'un gisement** — ★ bonus · taille petit
  - Un gisement de lithium ou d'hydrogène naturel est découvert en France.
- [x] **2O-099 · Le record de chaleur** — ★ bonus · taille petit
  - Plus de 45 °C dans plusieurs villes : plan canicule et débat sur le climat.
- [x] **2O-100 · La victoire inattendue d'un petit pays** — un jour peut-être · taille petit
  - Un petit pays bat la France en finale : déprime nationale ou fair-play.

### Mécaniques des événements

- [x] **2O-101 · Les événements qui dépendent de ta région** — ★★ très bien · taille moyen
  - Les événements locaux tombent plus souvent là où tu as un mandat ou une forte implantation.
- [x] **2O-102 · Les événements qui reviennent chaque année** — ★★ très bien · taille petit
  - Rentrée scolaire, chiffres de la délinquance, classements, fêtes : des rendez-vous fixes avec des variantes.
- [x] **2O-103 · Les événements déclenchés par tes choix** — ★★★ indispensable · taille moyen
  - Certains choix débloquent des événements particuliers des mois plus tard (une promesse non tenue, un ennemi créé).
- [x] **2O-104 · Le poids des événements dans le temps** — ★★ très bien · taille petit
  - Un événement oublié vite (un buzz) et un événement qui marque pour toujours (une catastrophe mal gérée).
- [x] **2O-105 · Les variantes de ton** — ★ bonus · taille petit
  - Chaque événement a des textes différents selon le ton de la presse (sérieux, populaire, ironique).


## 2P — Jouer à deux, saison 2

Le duel candidat contre journaliste est dans les nouveaux rôles. Voici d'autres idées pour que vos parties à deux soient encore plus tendues.

- [x] **2P-01 · La sélection de départ** — ★★★ indispensable · taille moyen
  - Avant la partie, les deux joueurs choisissent à tour de rôle leurs conseillers, leurs alliés et leurs régions fortes, comme une sélection d'équipe.
- [x] **2P-02 · Le traître caché** — ★★★ indispensable · taille moyen
  - Option : un des deux joueurs reçoit en secret l'objectif de trahir l'autre à un moment précis. L'autre doit le deviner.
- [x] **2P-03 · La coopération contre l'ordinateur** — ★★ très bien · taille moyen
  - Un mode où les deux joueurs sont dans le même camp et doivent battre les candidats IA ensemble, avec des objectifs communs.
- [x] **2P-04 · La bataille de la petite phrase** — ★★ très bien · taille petit
  - Le même jour, chaque joueur lance une phrase : la presse n'en retient qu'une.
- [x] **2P-05 · La guerre des médias** — ★★ très bien · taille moyen
  - Chaque joueur peut gagner des médias à sa cause (exclusivités, relations), et la presse se divise en deux camps.
- [x] **2P-06 · Le sommet entre deux pays joueurs** — ★★ très bien · taille moyen
  - Si vous dirigez deux pays, un mini-jeu de négociation face à face, avec des points à gagner des deux côtés.
- [x] **2P-07 · Les sanctions entre joueurs** — ★ bonus · taille petit
  - Droits de douane, expulsions de diplomates, gel d'accords entre vos deux pays.
- [x] **2P-08 · Le handicap pour équilibrer** — ★★ très bien · taille petit
  - Donner un avantage de départ au joueur moins expérimenté (notoriété, argent, conseiller en plus).
- [x] **2P-09 · Le carnet partagé de la partie** — ★ bonus · taille petit
  - Un journal commun de vos grandes confrontations, avec les unes de chaque épisode.
- [x] **2P-10 · La cérémonie de fin** — ★★ très bien · taille petit
  - À la fin d'une partie à deux, une remise de prix : meilleure petite phrase, pire trahison, plus beau retournement.
- [x] **2P-11 · Le débat surprise** — ★★ très bien · taille petit
  - Un joueur peut défier l'autre en débat télévisé ; refuser coûte en image.
- [x] **2P-12 · Le soutien d'une IA contre l'autre joueur** — ★ bonus · taille petit
  - Négocier avec un candidat géré par l'ordinateur pour qu'il attaque l'autre joueur.


## 2Q — Confort sur iPad et sur Mac

Des petites améliorations qui rendent les longues parties plus agréables, surtout sur l'iPad.

- [x] **2Q-01 · Les premiers pas par écran** — ★★★ indispensable · taille petit
  - La première fois que tu ouvres un onglet (Budget, Mon équipe, Mes secrets), une explication courte et simple apparaît.
- [x] **2Q-02 · Le mode session courte** — ★★ très bien · taille petit
  - Pour jouer 10 minutes : le jeu propose de jouer une semaine complète, puis fait un résumé et sauvegarde.
- [x] **2Q-03 · Les décisions en attente bien visibles** — ★★★ indispensable · taille petit
  - Un compteur des décisions qui attendent, triées par urgence, avec leur date limite.
- [x] **2Q-04 · Partager une image** — ★★ très bien · taille petit
  - Exporter une une, une soirée électorale ou une carte de France en image pour l'envoyer à quelqu'un.
- [x] **2Q-05 · Le mode lecture de la revue de presse** — ★ bonus · taille petit
  - La revue de presse en pleine page, à lire comme un journal, en portrait sur l'iPad.
- [x] **2Q-06 · Annuler la dernière décision** — ★ bonus · taille petit
  - En mode facile seulement : revenir sur un choix fait par erreur.
- [x] **2Q-07 · Les points de retour** — ★★ très bien · taille petit
  - Le jeu garde des sauvegardes automatiques des dernières semaines pour revenir en arrière après une catastrophe.
- [x] **2Q-08 · Le style d'époque** — un jour peut-être · taille moyen
  - Pour les futurs scénarios historiques, une interface aux couleurs de l'époque (années 80, années 2000).
- [x] **2Q-09 · La vitesse des animations** — ★ bonus · taille petit
  - Accélérer ou couper les animations quand on veut aller vite.
- [x] **2Q-10 · La nouvelle version disponible** — ★★ très bien · taille petit
  - Un message clair quand une mise à jour du jeu est prête, avec la liste des nouveautés.
- [x] **2Q-11 · Le mode concentration** — ★ bonus · taille petit
  - Cacher tout ce qui n'est pas urgent pour ne voir que l'essentiel de la semaine.


## 2R — Côté technique, saison 2

Des chantiers invisibles qui rendent le jeu plus solide, plus rapide et plus facile à enrichir.

- [x] **2R-01 · La simulation dans un fil séparé** — ★★ très bien · taille moyen
  - Faire tourner les calculs de la simulation à part pour que l'écran reste fluide quand le temps avance vite.
- [x] **2R-02 · Le rapport d'équilibrage automatique** — ★★★ indispensable · taille moyen
  - Après les tests de parties simulées, un rapport lisible : scores moyens de chaque parti, durée moyenne des gouvernements, événements trop fréquents.
- [x] **2R-03 · Des tests sur les vieilles sauvegardes** — ★★★ indispensable · taille petit
  - Garder une collection de sauvegardes anciennes et vérifier à chaque mise à jour qu'elles se chargent toujours.
- [x] **2R-04 · Des statistiques de jeu qui restent sur l'appareil** — ★ bonus · taille petit
  - Le jeu compte localement les choix les plus faits, sans rien envoyer, pour repérer les options que personne ne prend.
- [x] **2R-05 · Une console de test** — ★★ très bien · taille petit
  - Dans le mode débogage, taper une commande pour déclencher un événement, changer une jauge, sauter à une date.
- [x] **2R-06 · La liste réelle des communes** — ★★ très bien · taille moyen
  - Utiliser la liste officielle des communes pour générer des maires, des déplacements et des faits divers dans de vrais lieux.
- [x] **2R-07 · Des noms crédibles** — ★★ très bien · taille petit
  - Un générateur de noms et de parcours pour les nouvelles figures politiques, sans jamais tomber sur une vraie personne par hasard.
- [x] **2R-08 · Le jeu en anglais et en espagnol** — ★ bonus · taille gros
  - Préparer les textes pour qu'on puisse traduire le jeu, puis proposer une version anglaise et espagnole.
- [x] **2R-09 · Des sauvegardes plus légères** — ★ bonus · taille moyen
  - Ne garder que ce qui a changé pour que les sauvegardes et le multi restent rapides en fin de longue partie.
- [x] **2R-10 · Le validateur de contenu** — ★★★ indispensable · taille petit
  - Un outil qui vérifie les fichiers de données (événements, lois, packs) et signale les erreurs avant de lancer le jeu.


## 2S — Nouveaux contenus : 30 lois et 5 thèmes

Du contenu prêt à entrer dans les fichiers de données, en plus de ce que le tome 1 proposait.

### Nouvelles lois (30)

- [x] **2S-01 · Plafonnement des loyers commerciaux** — ★ bonus · taille petit
  - Orientation : CENTRE-GAUCHE · Ministère : Économie · Effets proposés : commerçants +5, propriétaires -3
- [x] **2S-02 · Taux du Livret A garanti au-dessus de l'inflation** — ★ bonus · taille petit
  - Orientation : CENTRE · Ministère : Économie · Effets proposés : retraités +4, logement social -
- [x] **2S-03 · Prime de partage de la valeur obligatoire** — ★ bonus · taille petit
  - Orientation : CENTRE · Ministère : Travail · Effets proposés : employés +5, patrons -3
- [x] **2S-04 · Semaine de quatre jours dans la fonction publique** — ★ bonus · taille petit
  - Orientation : CENTRE-GAUCHE · Ministère : Fonction publique · Effets proposés : fonctionnaires +6, usagers -
- [x] **2S-05 · Retraite progressive dès 60 ans** — ★ bonus · taille petit
  - Orientation : CENTRE · Ministère : Travail · Effets proposés : seniors +4, déficit +0.2
- [x] **2S-06 · Prise en compte de la pénibilité** — ★ bonus · taille petit
  - Orientation : CENTRE-GAUCHE · Ministère : Travail · Effets proposés : ouvriers +6, déficit +0.2
- [x] **2S-07 · Cinquième branche dépendance financée** — ★★ très bien · taille petit
  - Orientation : CENTRE · Ministère : Santé · Effets proposés : retraités +6, déficit +0.3
- [x] **2S-08 · Fin des franchises médicales** — ★ bonus · taille petit
  - Orientation : GAUCHE · Ministère : Santé · Effets proposés : précaires +5, déficit +0.2
- [x] **2S-09 · Quatrième année de médecine générale en zones sous-dotées** — ★ bonus · taille petit
  - Orientation : CENTRE · Ministère : Santé · Effets proposés : ruraux +4, étudiants en médecine -6
- [x] **2S-10 · Repas à 1 € pour tous les étudiants** — ★ bonus · taille petit
  - Orientation : GAUCHE · Ministère : Éducation · Effets proposés : jeunes +6, déficit +0.1
- [x] **2S-11 · Salaire des enseignants +20 %** — ★★ très bien · taille petit
  - Orientation : CENTRE-GAUCHE · Ministère : Éducation · Effets proposés : professions intermédiaires +6, déficit +0.4
- [x] **2S-12 · Groupes de niveau au collège** — ★ bonus · taille petit
  - Orientation : CENTRE-DROIT · Ministère : Éducation · Effets proposés : retraités +3, professions intermédiaires -4
- [x] **2S-13 · Allocation d'autonomie pour les jeunes** — ★ bonus · taille petit
  - Orientation : GAUCHE · Ministère : Social · Effets proposés : jeunes +8, déficit +0.5
- [x] **2S-14 · Plafond des frais bancaires** — un jour peut-être · taille petit
  - Orientation : CENTRE-GAUCHE · Ministère : Économie · Effets proposés : précaires +4
- [x] **2S-15 · Interdiction des jets privés sur les courtes distances** — ★ bonus · taille petit
  - Orientation : GAUCHE · Ministère : Écologie · Effets proposés : jeunes +4, patrons -2
- [x] **2S-16 · Leasing social de voitures électriques** — ★ bonus · taille petit
  - Orientation : CENTRE-GAUCHE · Ministère : Écologie · Effets proposés : ruraux +3, déficit +0.2
- [x] **2S-17 · Moratoire sur l'éolien** — ★ bonus · taille petit
  - Orientation : DROITE · Ministère : Écologie · Effets proposés : ruraux +4, CO2 +
- [x] **2S-18 · Accélération des énergies renouvelables** — ★ bonus · taille petit
  - Orientation : CENTRE · Ministère : Écologie · Effets proposés : croissance +0.1, ruraux -2
- [x] **2S-19 · Interdiction des pesticides près des habitations** — un jour peut-être · taille petit
  - Orientation : CENTRE-GAUCHE · Ministère : Agriculture · Effets proposés : agriculteurs -5, riverains +
- [x] **2S-20 · Statut de l'élu local revalorisé** — ★ bonus · taille petit
  - Orientation : CENTRE · Ministère : Collectivités · Effets proposés : maires +8, déficit +0.05
- [x] **2S-21 · Compétence logement aux maires** — un jour peut-être · taille petit
  - Orientation : CENTRE · Ministère : Collectivités · Effets proposés : maires +4
- [x] **2S-22 · Police municipale armée partout** — ★ bonus · taille petit
  - Orientation : CENTRE-DROIT · Ministère : Intérieur · Effets proposés : retraités +3, démocratie -1
- [x] **2S-23 · Fichier national des délinquants sexuels renforcé** — un jour peut-être · taille petit
  - Orientation : CENTRE-DROIT · Ministère : Justice · Effets proposés : retraités +3
- [x] **2S-24 · Interdiction de l'écriture inclusive dans l'administration** — un jour peut-être · taille petit
  - Orientation : DROITE · Ministère : Société · Effets proposés : retraités +3, jeunes -2
- [x] **2S-25 · Congé menstruel** — un jour peut-être · taille petit
  - Orientation : CENTRE-GAUCHE · Ministère : Travail · Effets proposés : jeunes +4, patrons -2
- [x] **2S-26 · Droit à la déconnexion renforcé** — un jour peut-être · taille petit
  - Orientation : CENTRE-GAUCHE · Ministère : Travail · Effets proposés : cadres +4
- [x] **2S-27 · Loi sur la haine en ligne** — ★ bonus · taille petit
  - Orientation : CENTRE · Ministère : Numérique · Effets proposés : retraités +3, démocratie -1, jeunes -2
- [x] **2S-28 · Identité numérique obligatoire sur les réseaux** — ★ bonus · taille petit
  - Orientation : CENTRE-DROIT · Ministère : Numérique · Effets proposés : retraités +4, jeunes -6, démocratie -2
- [x] **2S-29 · Création d'un parquet national contre le narcotrafic** — ★ bonus · taille petit
  - Orientation : CENTRE-DROIT · Ministère : Justice · Effets proposés : délinquance -3, déficit +0.05
- [x] **2S-30 · Réserve citoyenne d'urgence climatique** — un jour peut-être · taille petit
  - Orientation : CENTRE · Ministère : Écologie · Effets proposés : jeunes +3, cohésion +

### Nouveaux thèmes (5)

- [x] **2S-31 · Grand âge et dépendance** — ★★ très bien · taille petit
  - GAUCHE Service public de l'autonomie « Un EHPAD public dans chaque canton »
  - CENTRE-GAUCHE Aidants « Un vrai statut pour les aidants »
  - CENTRE Maintien à domicile « Vieillir chez soi, c'est possible »
  - DROITE Liberté et famille « Les familles doivent pouvoir choisir »
- [x] **2S-32 · Égalité femmes-hommes** — ★ bonus · taille petit
  - GAUCHE Parité imposée « Égalité de salaire ou sanctions »
  - CENTRE-GAUCHE Lutte contre les violences « Un milliard contre les violences faites aux femmes »
  - CENTRE Égalité des chances « Plus de femmes dans la tech et les directions »
  - DROITE Contre les quotas « Le mérite, pas les quotas »
- [x] **2S-33 · Mémoire et histoire** — ★ bonus · taille petit
  - GAUCHE Reconnaissance « Regardons notre passé colonial en face »
  - CENTRE-GAUCHE Réconciliation « Travailler avec les historiens des deux rives »
  - CENTRE Apaisement « Ni repentance ni oubli »
  - DROITE Fierté « Assez de repentance »
- [x] **2S-34 · Banlieues et politique de la ville** — ★★ très bien · taille petit
  - GAUCHE Plan massif « 10 milliards pour les quartiers »
  - CENTRE-GAUCHE Égalité des chances « Les mêmes services publics partout »
  - CENTRE Emploi d'abord « L'entreprise dans les quartiers »
  - DROITE Reconquête « Reprendre les quartiers aux trafiquants »
- [x] **2S-35 · Liberté d'expression et réseaux** — ★ bonus · taille petit
  - GAUCHE Contre les milliardaires du web « Les réseaux ne doivent pas appartenir à trois milliardaires »
  - CENTRE-GAUCHE Réguler « Les plateformes doivent répondre de la haine »
  - CENTRE Équilibre « Protéger sans censurer »
  - DROITE Liberté totale « Non à la police de la pensée »
