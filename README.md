# 🃏 Carte

Jeu de cartes dans le navigateur, de 2 à 8 joueurs : chacun pose une carte en même temps, la plus forte (après les effets) gagne la manche.
Les cartes portent des noms (de vrais gens, de préférence 😄), une image d'animal au hasard et un effet.

**Jouer : https://fabgeo.github.io/Carte/**

## Modes
- **Salon en ligne** : l'hôte crée un salon et envoie le lien (ou le code). Chaque joueur peut proposer des noms de personnages. L'hôte peut ajouter des robots, choisir le score à atteindre et lancer la partie. Connexion directe entre navigateurs via [PeerJS](https://peerjs.com).
- **Solo** : même salon, mais avec des robots, pour tester.
- **Mes cartes** : éditeur pour créer ses cartes (nom, effet, force, animal) et les proposer dans un salon.

## Règles
- Chacun reçoit 5 cartes. On joue toute sa main, une carte par manche ; quand tout le monde a tout joué, chacun reprend 5 nouvelles cartes.
- La plus forte carte gagne 1 point. Égalité en tête : personne ne marque.
- Premier à atteindre le score choisi (3, 5, 7 ou 10) gagne. Au bout de 10 mains, le meilleur score gagne.
- Si un joueur quitte la partie, un robot prend sa place.

## Effets
💪 Costaud · ⚡ Boost · ↩️ Renvoi · 💀 Malédiction · 🛡️ Bouclier · 🔄 Inversion · 🦝 Voleur · 🪞 Miroir · ✨ Double ·
🔁 Échange · 💣 Bombe · 🐢 Petit malin · 😤 Revanche · 🦥 Patience · 🎲 Chance · 🏁 Dernier mot
(le détail est dans « Règles & effets » sur la page d'accueil).

## Fichiers
- `index.html`, `style.css` – la page
- `js/data.js` – effets, animaux, cartes par défaut
- `js/engine.js` – règles du jeu
- `js/app.js` – interface, salon, robots et réseau
