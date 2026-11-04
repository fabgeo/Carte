// ===== Effets des cartes =====
// "range" = force de base aléatoire attribuée à une carte avec cet effet.
const EFFECTS = {
  none:      { label: 'Costaud',     icon: '💪', range: [6, 10], desc: "Aucun effet, juste de la force brute." },
  boost:     { label: 'Boost',       icon: '⚡', range: [2, 6],  desc: "+3 de force." },
  renvoi:    { label: 'Renvoi',      icon: '↩️', range: [1, 3],  desc: "Renvoie la carte adverse la plus forte : elle compte 0." },
  affaiblir: { label: 'Malédiction', icon: '💀', range: [2, 5],  desc: "Toutes les autres cartes perdent 2 de force." },
  bouclier:  { label: 'Bouclier',    icon: '🛡️', range: [3, 7],  desc: "Insensible aux effets des autres cartes." },
  inversion: { label: 'Inversion',   icon: '🔄', range: [1, 4],  desc: "Cette manche, la carte la plus FAIBLE gagne !" },
  vol:       { label: 'Voleur',      icon: '🦝', range: [3, 6],  desc: "Si tu gagnes, tu voles aussi 1 point au premier du classement." },
  copie:     { label: 'Miroir',      icon: '🪞', range: [0, 0],  desc: "Copie la force de la plus forte autre carte." },
  double:    { label: 'Double',      icon: '✨', range: [3, 6],  desc: "Si tu gagnes, la manche rapporte 2 points." },
  // --- nouveaux effets ---
  echange:   { label: 'Échange',     icon: '🔁', range: [0, 2],  desc: "Échange ta force avec la carte adverse la plus forte." },
  bombe:     { label: 'Bombe',       icon: '💣', range: [1, 4],  desc: "Si tu perds, le gagnant ne marque aucun point." },
  outsider:  { label: 'Petit malin', icon: '🐢', range: [0, 3],  desc: "Si tu es la carte la plus faible, tu gagnes quand même 1 point." },
  revanche:  { label: 'Revanche',    icon: '😤', range: [2, 5],  desc: "+1 de force par point de retard sur le premier." },
  patience:  { label: 'Patience',    icon: '🦥', range: [0, 0],  desc: "Compte 0 maintenant, mais ta prochaine carte aura +5." },
  chance:    { label: 'Chance',      icon: '🎲', range: [0, 0],  desc: "Force tirée au hasard entre 0 et 12." },
  dernier:   { label: 'Dernier mot', icon: '🏁', range: [3, 6],  desc: "+4 si c'est la dernière carte de ta main." },
};
const EFFECT_KEYS = Object.keys(EFFECTS);

const DEFAULT_NAMES = [
  ['Bob', 'renvoi'], 'Alice', 'Léa', 'Hugo', 'Manon', 'Lucas', 'Chloé', 'Nathan',
  'Emma', 'Tom', 'Jade', 'Louis', 'Inès', 'Théo', 'Zoé', 'Jules', 'Camille', 'Maxime',
];
const BOT_NAMES = ['Robot Rex', 'Robot Lulu', 'Robot Zip', 'Robot Momo', 'Robot Kiki', 'Robot Pépé', 'Robot Titi'];

// Animaux : emoji (secours) + mot-clé pour la photo
const ANIMALS = [
  ['🦊', 'fox'], ['🐱', 'cat'], ['🐶', 'dog'], ['🦉', 'owl'], ['🦁', 'lion'], ['🐯', 'tiger'], ['🐼', 'panda'],
  ['🐰', 'rabbit'], ['🐴', 'horse'], ['🐘', 'elephant'], ['🐧', 'penguin'], ['🐨', 'koala'], ['🐻', 'bear'],
  ['🐺', 'wolf'], ['🦒', 'giraffe'], ['🦓', 'zebra'], ['🐒', 'monkey'], ['🐢', 'turtle'], ['🦜', 'parrot'],
  ['🐬', 'dolphin'], ['🦔', 'hedgehog'], ['🦦', 'otter'], ['🐿️', 'squirrel'], ['🦩', 'flamingo'], ['🐸', 'frog'],
  ['🦌', 'deer'], ['🐷', 'pig'], ['🐮', 'cow'], ['🐑', 'sheep'], ['🦙', 'llama'], ['🦅', 'eagle'], ['🐊', 'crocodile'],
];

function rand(a, b) { return a + Math.floor(Math.random() * (b - a + 1)); }
function randomSeed() { return Math.random().toString(36).slice(2, 9); }
function hash(str) { let h = 2166136261; for (const ch of str) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }
function esc(s) { return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function cleanName(s, max = 20) { return String(s || '').replace(/\s+/g, ' ').trim().slice(0, max); }

function randomPowerFor(effect) { const r = EFFECTS[effect].range; return rand(r[0], r[1]); }
function randomEffect() { return Math.random() < 0.25 ? 'none' : EFFECT_KEYS[rand(1, EFFECT_KEYS.length - 1)]; }

function makeCard(name, effect) {
  effect = effect || randomEffect();
  return { id: randomSeed(), name, effect, power: randomPowerFor(effect), seed: randomSeed() };
}

// Vérifie une carte venue d'ailleurs (sauvegarde ou autre joueur)
function sanitizeCard(c) {
  if (!c || typeof c !== 'object') return null;
  const name = cleanName(c.name);
  if (!name) return null;
  const effect = EFFECTS[c.effect] ? c.effect : randomEffect();
  const power = Number.isFinite(+c.power) ? Math.max(0, Math.min(20, Math.round(+c.power))) : randomPowerFor(effect);
  return { id: String(c.id || randomSeed()).slice(0, 12), name, effect, power, seed: String(c.seed || randomSeed()).slice(0, 12) };
}

function defaultRoster() {
  return DEFAULT_NAMES.map(n => Array.isArray(n) ? makeCard(n[0], n[1]) : makeCard(n));
}
