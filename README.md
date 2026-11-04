# 🃏 Carte – premier essai

Petit jeu de cartes dans le navigateur : chaque joueur pose une carte, la plus forte gagne la manche.
Les cartes portent des noms (de vrais gens, de préférence 😄), une image au hasard et un effet.

## Jouer
- **Solo** : contre un robot, pour tester.
- **En ligne** : « Créer une partie en ligne » donne un lien à envoyer à l'adversaire (connexion directe entre les deux navigateurs via [PeerJS](https://peerjs.com), sans serveur à installer).
- **Cartes** : « Créer / modifier les cartes » pour ajouter des noms, choisir l'effet, la force, changer l'image.

## Règles
- 5 cartes en main, on en repioche une après chaque manche.
- Premier à 5 points gagne (ou meilleur score quand une main est vide).
- Effets : Renvoi ↩️, Boost ⚡, Malédiction 💀, Bouclier 🛡️, Inversion 🔄, Voleur 🦝, Pioche 🎴, Miroir 🪞, Double ✨, Costaud 💪.

## Mettre en ligne (GitHub Pages)
Sur GitHub : **Settings → Pages → Build and deployment → Source : « Deploy from a branch »**, branche `main`, dossier `/ (root)`, puis **Save**.
Après une minute, le jeu est disponible sur `https://fabgeo.github.io/Carte/`.

## Fichiers
- `index.html`, `style.css` – la page
- `js/data.js` – effets et cartes par défaut
- `js/engine.js` – règles du jeu
- `js/app.js` – interface, mode solo et en ligne
