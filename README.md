# Turbo Quiz Kart

Jeu de kart multijoueur dans le navigateur : 12 pilotes, vol de karts, bots, questions de culture G.

## Lancer
- **Double-clique sur `index.html`** (Chrome, Edge ou Firefox). Aucune installation, pas de serveur.
- Il faut internet (pour charger Three.js / PeerJS et relier les joueurs). Sans internet : partie solo contre les bots.

## Jouer entre amis
1. Une personne clique **Créer le salon** → un code à 5 caractères s'affiche.
2. Les amis ouvrent le même jeu (envoie-leur le dossier, ou héberge-le gratuitement sur GitHub Pages / Netlify Drop) et tapent le code dans **Rejoindre**.
3. L'hôte choisit cylindrée, circuit, tours, niveau des bots, puis **Lancer la course**. Les places libres (jusqu'à 12) sont prises par des bots.

La partie tourne dans le navigateur de l'hôte (connexion pair-à-pair WebRTC). Si l'hôte ferme la page, la partie s'arrête.

## Avant chaque course : choisis ton pilote
Quand l'hôte lance la course, chacun a 30 s pour choisir (la course part dès que tout le monde est « Prêt ! ») :
- **12 personnages** : Rox le Renard, Pipa la Pingouine, Zaza la Grenouille, Coco le Singe (légers) · Bolt le Robot, Luna l'Astronaute, Kenji le Panda, Nova la Pilote, Ruby la Licorne (moyens) · Mamie Turbo, Brutus le Taureau, Gédéon le Dragon (lourds).
  Léger = accélère et tourne mieux ; lourd = plus rapide et pousse les autres.
- **4 karts** (Standard, Plume, Bolide, Titan), **4 roues** (Standard, Gros pneus, Slicks, Néon), **4 planeurs** (déco).
- Les barres de stats montrent la combinaison. Les bots prennent les personnages restants.
- Voler un kart prend la carrosserie **et** les roues ; ton personnage reste le même.

## Commandes
| Clavier | Manette | Action |
|---|---|---|
| Z/W ou ↑ | A ou RT | Accélérer |
| S ou ↓ | B ou LT | Freiner / reculer |
| Q/A, D ou ← → | Stick gauche ou croix | Tourner |
| Maj | RB | Petit saut + drift. Pendant le drift, tourner vers l'intérieur serre la courbe, vers l'extérieur l'élargit. Étincelles bleues → orange → violettes = turbo de plus en plus long au relâchement |
| Maj en l'air | RB en l'air | Figure sur un tremplin orange = turbo à l'atterrissage |
| Espace | LB ou X | Utiliser l'objet |
| E | Y | Voler le kart d'un adversaire à moins de 5 m |
| R | Select | Se replacer |
| 1 2 3 4 | A B X Y | Répondre au quiz |
| | Start | Lancer la course / revenir au salon (hôte) |

La manette vibre (si le navigateur le permet) quand tu es touché, que tu atterris ou que tu déclenches un turbo.

## Circuits
Chaque course commence par une **intro cinématique** (plans coupés : vue aérienne, travelling, virage, grille de départ) ; n'importe quelle touche ou bouton la passe.
Les virages sont **relevés** (route inclinée, le kart suit le dévers). En Grand Prix, **Entrée** / **Start** lance la course suivante.
Musique : chaque morceau a une intro filtrée, un thème, un passage dans un autre rythme, un pont étouffé, une montée (sirène + roulement) et un **drop** ; la réverbération dépend de la zone.

16 circuits répartis en **4 coupes** de 4 courses (mode Grand Prix : points 15, 12, 10… et classement cumulé après chaque course), ou en **course libre** :
- 🍃 **Coupe Feuille** : Prairie Joyeuse, Plage Tropicale, Circuit des Nuages, Autoroute du Désert
- ⭐ **Coupe Étoile** : Forêt Mousse, Lagon Corail, Canyon Rouge, Pic Enneigé
- ⚡ **Coupe Éclair** : Ville Néon, Château des Nuages, Glacier Bleu, Cratère Volcanique
- 👑 **Coupe Couronne** : Jardin des Fleurs, Métropole Turbo, Route du Crépuscule, Fournaise

Véhicules : 4 karts au départ ; **quads et motos** se débloquent au fil des courses terminées (Quad Dune : 2, Moto Éclair : 4, Quad Tonnerre : 6, Moto Néon : 9).
Les tracés générés viennent de `node tools/gen-tracks.cjs`.

Quelques circuits marquants :
- **Circuit des Nuages** : un 8 suspendu dans le ciel, avec un pont où la route passe au-dessus d'elle-même, des arcs-en-ciel et des montgolfières.
- **Cratère Volcanique** : montée en spirale autour du volcan (coulées de lave), sortie en pont au-dessus du premier tour, saut au-dessus de la lave.
- **Autoroute du Désert** : lignes droites avec camions (un choc = tête-à-queue), dunes, pyramides, oasis, canyon.
- **Plage Tropicale** : route côtière, falaise du phare, cabanes, ponton, bras de mer à survoler.
- **Pic Enneigé** : lacets jusqu'au sommet, télésiège, chalets, lac gelé, crevasse.
Sur les 3 derniers, sortir de la route (sable, neige) ralentit ; on ne tombe que dans les trous (canyon, chenal, crevasse).
Chaque circuit a sa musique (jouée en direct par le jeu) et son ambiance sonore (vent, vagues, lave…) ; volumes dans les Réglages.
`node tools/check-tracks.cjs` vérifie les tracés (virages, pentes, chevauchements, ponts, trous).
- **Pièces** : +1,2 % de vitesse max par pièce (10 max). Tu en perds 3 si tu es touché ou si tu tombes.
- **Tremplins bleus** : déploient le **planeur** pour survoler les trous (passe dans les anneaux dorés). Si tu arrives trop lentement, tu tombes → question.
- **Tremplins orange** : saut, fais une figure pour un turbo.
- **Flèches jaunes** au sol : turbo.
- Option **Graphismes Élevés/Bas** sur l'écran d'accueil (Bas = sans ombres, moins de particules, pour les PC modestes).

## Règles
- **Tomber dans le vide** (portions sans murs) ou **prendre un obus** → question de culture G.
  Bonne réponse : tu repars sur place avec un turbo. Mauvaise réponse ou temps écoulé : tu recules.
- La **cylindrée** règle la vitesse, la difficulté des questions, le temps de réponse, le recul et le niveau des bots (en mode « Auto ») :

| | Questions | Temps | Recul | Bots (auto) |
|---|---|---|---|---|
| 50cc | Faciles | 15 s | 45 m | surtout Faciles |
| 100cc | Moyennes | 14 s | 65 m | surtout Moyens |
| 150cc | Difficiles | 13 s | 85 m | Difficiles / Experts |
| 200cc | Expert | 12 s | 115 m | surtout Experts |

- Une **Comète Dorée** (le meilleur kart) est donnée à un bot au départ : à toi de la voler !

## Ajouter des questions
Dans `js/questions.js` : `['Question', 'Bonne réponse', 'Faux 1', 'Faux 2', 'Faux 3']` dans le niveau voulu.

## Réglages (Échap, F1 ou Start sur la manette)
- **Pause** automatique quand tu joues seul (en multijoueur la course continue).
- Qualité graphique, **résolution de rendu** (50 à 100 %, ou *Auto* : baisse seulement si ça améliore vraiment la fluidité),
  **limite d'images** (30 / 60 / 120 / illimitée), champ de vision, particules, volume des effets, vibrations.
- **F2** : overlay de performances (FPS, 1 % et 0,1 % les plus bas, temps de calcul, appels de rendu, triangles, résolution).
- Les manettes PlayStation affichent ✕ ○ □ △ (quiz, aides à l'écran).
- Idées inspirées du projet MKW-THWOMP (menu de réglages, overlay de perfs, mise à l'échelle), recodées pour ce jeu.

## Graphismes des pilotes
- Matériaux réalistes (qualité Élevée) : peinture laquée avec vernis, chrome, caoutchouc, peau/fourrure douce,
  éclairés par le ciel de chaque circuit (reflets du ciel et du soleil).
- Formes lisses de près, versions légères au-delà de 35 m (aucune perte de fluidité).
- Grands yeux brillants avec iris colorés, sourires ; la tête tourne dans les virages et le pilote se penche.

## Plugin « Sculpt » (js/sculpt.js)
Modélisation façon pâte à modeler : chaque forme (sphère, capsule, cône, cylindre, tore, boîte arrondie)
devient un champ de distance, les formes sont fondues entre elles (union douce) puis converties en
maillage lisse (« surface nets », normales calculées sur le champ). Utilisé pour les personnages
(museaux, oreilles, bras fondus dans le corps) et la coque des karts (garde-boue, pontons).
Les modèles sont préparés en tâche de fond dans les menus, jamais pendant la course.

Utilisation : `Sculpt.mesh(parts, { cell: 0.03, blend: 0.06 })` où `parts = [[géométrie, matrice, couleur], …]`.

## Conduite
- Drift plus doux et plus contrôlable : la courbe va de presque droite (braquer vers l'extérieur) à serrée
  (vers l'intérieur), avec une transition progressive.
- Caméra qui suit un cap lissé, angle de dérapage visuel adouci : image plus fluide.
