# POUVOIR — simulation politique

Jeu de stratégie politique, solo ou à deux (Mac + iPad). La partie commence le **29 novembre 2026**, avec la vraie situation politique de ce jour-là.

Aucune IA ne tourne dans le jeu : tout est calculé par le code. Une fois installé, le jeu ne coûte rien et ne consomme pas ton forfait Claude.

## Jouer tout de suite

**https://paolomtjn.github.io/pouvoir/**

Sur l'iPad : ouvre ce lien dans Safari → bouton Partager → « Sur l'écran d'accueil ». Ouvre-le une fois avec du réseau : ensuite le jeu marche **entièrement hors ligne** (mode avion compris).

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
- **À deux** : téléphone rouge (chat), alliances, financement secret, opérations de déstabilisation, objectifs secrets.

## Mettre à jour le site

Après une modification :

```bash
npm run deploy
```

## Modifier les données

Tout est dans `src/data/` et peut être modifié à la main :
- `france.ts` : partis, politiques, sondages, Assemblée, Sénat, gouvernement, médias, dates
- `world.ts` : pays, dirigeants, partis étrangers
- `themes.ts` : thèmes d'interview et positions
- `laws.ts` : lois
- `backgrounds.ts` : métiers, traits, casseroles, mesures de programme

Les événements aléatoires sont dans `src/engine/events.ts`.

## Sources des données (au 29/11/2026)

Wikipédia (présidentielle 2027, gouvernement Lecornu II, Assemblée, Sénat, municipales 2026, dirigeants mondiaux, élections 2026-2027, conflits en cours), moyennes de sondages publiées fin novembre 2026 (L'Hémicycle, OpinionWay, Ifop, Odoxa), presse internationale (Burnham, midterms US, Lula, Israël, Ukraine, Ormuz). À vérifier : le nom exact du groupe « UNT » au Sénat.
