# 🃏 Carte – Grille

Jeu de cartes dans le navigateur, de 2 à 8 joueurs, en ligne ou en solo contre des robots.
Le but : finir chaque manche avec **le moins de points possible**.

**Jouer : https://fabgeo.github.io/Carte/**

## Règles
- **Paquet** : 150 cartes de -2 à 12 (-2 ×5, -1 ×10, 0 ×15, puis 1 à 12 ×10).
- Chaque joueur a **12 cartes face cachée** en grille de 3 lignes × 4 colonnes.
- **Début de manche** : chacun retourne 2 cartes. **La plus petite somme commence.**
- **À son tour**, on peut :
  - prendre la carte de la **défausse** et l'échanger avec une carte de sa grille ;
  - ou **piocher** : on échange la carte piochée avec une carte de sa grille, ou on la défausse et on retourne une de ses cartes cachées.
- **Colonne magique** : 3 cartes visibles identiques dans une colonne disparaissent.
- **Fin de manche** : quand un joueur a retourné toutes ses cartes, les autres jouent un dernier tour. Si celui qui a fini n'a pas strictement le plus petit score, ses points (positifs) sont doublés.
- **Fin de partie** : dès qu'un joueur atteint le score limite (50, 100 ou 150), celui qui a le moins de points gagne.

## Modes
- **Salon en ligne** : l'hôte crée un salon et envoie le lien ou le code ; il peut ajouter des robots. Connexion directe entre navigateurs via [PeerJS](https://peerjs.com). Si un joueur part en cours de partie, un robot le remplace.
- **Solo** : contre 1 à 7 robots, pour tester.

## Fichiers
- `index.html`, `style.css` – la page
- `js/data.js` – paquet et outils
- `js/engine.js` – règles du jeu et robot
- `js/app.js` – interface, salon et réseau
