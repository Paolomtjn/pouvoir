# POUVOIR — simulation politique

Jeu de stratégie politique, solo ou à deux (Mac + iPad). La partie commence le **29 novembre 2026**, avec la vraie situation politique de ce jour-là.

Aucune IA ne tourne dans le jeu : tout est calculé par le code. Une fois installé, le jeu ne coûte rien et ne consomme pas ton forfait Claude.

## Jouer tout de suite

**https://paolomtjn.github.io/pouvoir/**

Sur l'iPad : ouvre ce lien dans Safari → bouton Partager → « Sur l'écran d'accueil ». Ouvre-le une fois avec du réseau : ensuite le jeu marche **entièrement hors ligne** (mode avion compris).

## L'application pour Mac

```bash
npm run mac
```

Construit `Pouvoir.app` (le jeu complet, hors ligne, avec un mini serveur local intégré) et l'installe dans Applications. Les sauvegardes restent sur le Mac. Pour l'imprimer en PDF, le « livre de ta vie » s'ouvre avec la fenêtre d'impression du Mac.

## Lancer le jeu sur le Mac (version de développement)

```bash
npm run dev
```

- Sur le Mac : http://localhost:5173
- Sur l'iPad (même Wi-Fi) : `http://<adresse-du-mac>:5173` (l'adresse s'affiche dans le terminal, ligne « Network »)

## Jouer à deux

**Sans aucune connexion** : « Créer une partie à deux » → « Sur le même appareil ». Chacun crée son perso, puis vous vous passez l'iPad (ou le Mac) : un écran « Passe l'appareil à… » cache le jeu de l'autre. Le temps avance quand vous avez joué tous les deux.


**Chacun chez soi (internet)** : un joueur fait « Créer une partie à deux » → « Chacun chez soi », puis donne le code à 5 lettres. L'autre fait « Rejoindre une partie » et tape le code. Les deux appareils se parlent en direct (WebRTC) et échangent très peu de données.

**Côte à côte, sans internet** : sur le Mac, lance :

```bash
npm run local
```

Le terminal affiche une adresse du style `http://192.168.x.x:8787`. Ouvre-la sur l'iPad **et** sur le Mac (`http://localhost:8787`). Les deux appareils doivent être sur le même Wi-Fi ou sur le même partage de connexion d'un téléphone. Le trafic reste local : ça ne consomme pas de data.

> Le Bluetooth pur est impossible depuis Safari sur iPad. Pour ça, il faudrait une app native, à réinstaller tous les 7 jours sans compte développeur Apple à 99 €/an.

## Ce qu'il y a dans le jeu

- **Deux modes** : Carrière politique (arriver au pouvoir) ou Chef d'État (diriger un pays).
- **Persos** : ~55 vraies personnalités françaises, ou ton perso (métier d'avant, traits, idées sur 5 axes, avatar 3D low-poly).
- **Parti** : créer le sien ou rejoindre un parti existant ; programme, adhérents, trésorerie, cohésion, frondes, débauchages.
- **Présidentielle 2027** : sondages réalistes (calibrés sur ceux de fin novembre 2026), 500 parrainages, débats télévisés, 1er et 2nd tour, soirée électorale à 20 h, passation, dissolution, législatives.
- **Médias** : 24 médias français avec leur orientation et leur public. Interviews générées selon l'actu, ton passé et tes casseroles, avec des réponses triées de gauche à droite. Réseaux sociaux (X, TikTok, Insta, YouTube, Facebook) avec viralité et bad buzz.
- **Événements aléatoires** : ~55 modèles combinés avec des acteurs, lieux, médias et chiffres tirés au hasard, des choix, des suites à retardement (casseroles, trahisons, épidémies, putschs…).
- **Gouverner** : ministres (compétence, loyauté, ambition, imprévisibilité à découvrir), lois votées siège par siège dans un hémicycle 3D, Sénat, Conseil constitutionnel, 49.3, budget, crises.
- **Curseur démocratie ↔ dictature** : mesures d'exception, pleins pouvoirs, élections truquées ou reportées… et leurs conséquences (manifestations, sanctions de l'UE, coup d'État).
- **Monde** : globe 3D, ~180 pays avec leurs dirigeants au 29/11/2026, élections, coups d'État, conflits en cours.
- **À deux** : téléphone rouge (chat), pacte écrit (le jeu repère les trahisons), cohabitation, débat entre les deux joueurs, financement secret, opérations de déstabilisation, objectifs secrets.

### Nouveautés de la V4.2 (les personnages en 3D)

- **Les personnalités réelles ressemblent à leurs modèles** : coiffure, couleur des cheveux et des yeux, lunettes, barbe, forme du visage, sourire, tempes grises et tenue habituelle, réglés d'après leurs photos récentes (`json/looks.json`). Ce sont des portraits stylisés.
- **Les dirigeants étrangers aussi** : les 21 dirigeants des grands pays européens et les 22 des grandes puissances (États-Unis, Chine, Russie, Inde, Japon, Brésil, Turquie, Israël, Iran, Arabie saoudite, Ukraine, Canada, Australie, Corée du Sud, Mexique, Argentine, Afrique du Sud, Égypte, Nigéria), avec leur vrai sexe, leur âge et leurs coiffes (turban, keffieh, toque).
- **Un nouveau modèle 3D** : cheveux et barbes qui épousent la tête (plus de cheveux qui flottent), cheveux longs qui tombent derrière les épaules, costume dessiné sur le buste (plus de « bavoir »), cravate qui passe sous la veste.
- **Ton personnage** : nez, yeux, lèvres, expression, joues, menton, oreilles, sourcils, tempes grises, volume des cheveux, couleur de chemise, motif de cravate, pochette, bijou, et de nouvelles tenues (pull sur chemise, chemise seule, robe, chemisier).
- **La roue crantée** en haut à droite (ou Échap) : sauvegarder, options, retour à l'accueil, quitter le jeu.

### Nouveautés de la V4.1 (les 16 dernières idées du tome 2 : 419 sur 419)

- **10 nouveaux métiers** (« Un autre métier » à la création, ou en cours de carrière) : directeur·rice de campagne, conseiller·ère de l'ombre, chef·fe syndical·e, patron·ne de presse, lobbyiste, juge d'instruction, maire de grande ville ou président·e de région, leader d'un mouvement citoyen, préfet·e, président·e de la Commission européenne. Chacun a ses jauges, ses actions dans l'Agenda et ses événements (`json/roles.json`, `json/events-roles.json`).
- **Le prologue** : une année dans ton ancien métier avant d'entrer en politique, avec des choix qui façonnent ton personnage (`json/prologues.json`).
- **Le style d'époque** : interface « Années 80 » ou « Années 2000 » (onglet Partie › Confort).
- **La simulation dans un fil séparé** : l'avance rapide tourne dans un web worker, l'écran reste fluide.
- **Les vraies communes** : les 5 564 communes de plus de 2 000 habitants (faits divers, partielles, meetings partout en France).
- **Anglais et espagnol** : menus et écrans traduits (`json/i18n.json`) ; les événements restent en français pour l'instant.
- **Des sauvegardes plus légères** : compactage et compression (environ 8 fois moins de place), et en multi l'hôte n'envoie que ce qui a changé.

### Nouveautés de la V4 (le tome 2 des idées : 403 sur 419, et 30 du tome 1)

- **Ton réseau** : relations, rancunes, faveurs, SMS des personnalités, ripostes des IA, parrain de carrière.
- **Groupes d'intérêt et la rue** : 16 groupes avec leurs revendications, mouvements sociaux, convergence des luttes.
- **Les Français du quotidien** : huit personnages, prix du quotidien, micro-trottoir, courrier.
- **Mini-jeux** : négociation, discours, conférence de presse, journées heure par heure, cellule de crise, marché du dimanche, garde à vue et procès.
- **Rôles** : journaliste politique (et duel contre un candidat), dauphin, rédemption, mémoires.
- **Parlement et partis** : députés un par un, questions au gouvernement, budget à voter à temps, censure, courants, congrès, primaires, européennes 2029, municipales 2032.
- **Contenu** : 230 nouveaux événements en données, 10 crises en épisodes, 30 lois, 5 thèmes, zone grise.
- **Ton histoire** : encyclopédie, journal, courbes, succès, livre de ta vie, documentaire.
- **Outils** : `npm run check:data` vérifie les fichiers de données ; `npm run test:sim` teste aussi les sauvegardes des V1 à V3 et écrit `docs/rapport-equilibrage.md`.

### Nouveautés de la V3 (tout le top 40 des idées)

- **Législatives à 577 circonscriptions** (triangulaires, désistements, front républicain), investitures et accords entre partis.
- **Carte de France** qui s'allume à 20 h, département par département (et dans l'onglet Parlement).
- **Ton équipe** (onglet Mon équipe) : 7 postes, des conseillers avec talent, loyauté, discrétion et réseau, un marché qui change chaque lundi.
- **Stratégie de campagne** façon tactique de foot, **meeting en mini-jeu** (phrases et timing), **grand duel d'entre-deux-tours** sur un plateau 3D.
- **Lois à la carte** (âge de la retraite, hausse du SMIC, montants…), **négociation** groupe par groupe, **vrais impôts** (TVA, IR, IS, CSG, foncière, succession), **effets à retardement**.
- Sujets du moment qui bougent, relation avec chaque média, petite phrase, mandats locaux et partielles, soutiens négociés des éliminés, personnalité des candidats IA, grève en 4 épisodes.
- Bouton **« Pourquoi ça bouge ? »** et **packs d'actualité** à importer (modèle : `docs/pack-exemple.json`).

## Mettre à jour le site

Après une modification :

```bash
npm run deploy
```

## Modifier les données

Tout est dans `src/data/` et peut être modifié à la main :
- `json/laws.json` : lois (avec leurs réglages « à la carte »)
- `json/balance.json` : les chiffres d'équilibrage
- `json/ai-profiles.json` : la personnalité de campagne des candidats gérés par l'ordinateur
- `json/events.json`, `json/events-tome2.json`, `json/events-roles.json` : des événements écrits en données (format décrit dans le fichier) ; on en ajoute sans toucher au code
- `json/roles.json` : les métiers jouables (jauges et actions) ; `json/prologues.json` : le prologue ; `json/i18n.json` : les traductions ; `json/communes.json` : les communes
- `departements.ts` : les 96 départements, leurs circonscriptions et leur couleur politique
- `france.ts` : partis, politiques, sondages, Assemblée, Sénat, gouvernement, médias, dates
- `world.ts` : pays, dirigeants, partis étrangers
- `themes.ts` : thèmes d'interview et positions
- `backgrounds.ts` : métiers, traits, casseroles, mesures de programme

Les autres événements aléatoires sont dans `src/engine/events.ts`, `tentations.ts` et `v3.ts`. Après une modification, `npm run test:sim` simule des dizaines de parties pour vérifier que tout reste crédible.

## Sources des données (au 29/11/2026)

Wikipédia (présidentielle 2027, gouvernement Lecornu II, Assemblée, Sénat, municipales 2026, dirigeants mondiaux, élections 2026-2027, conflits en cours), moyennes de sondages publiées fin novembre 2026 (L'Hémicycle, OpinionWay, Ifop, Odoxa), presse internationale (Burnham, midterms US, Lula, Israël, Ukraine, Ormuz). À vérifier : le nom exact du groupe « UNT » au Sénat.

Liste des communes (2R-06) : API Découpage administratif (geo.api.gouv.fr), données INSEE, licence ouverte Etalab 2.0 — les 5 564 communes de plus de 2 000 habitants, dans `src/data/json/communes.json`.
