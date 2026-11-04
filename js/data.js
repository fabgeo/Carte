// ===== Effets des cartes =====
// "range" = force de base aléatoire attribuée à une carte avec cet effet.
const EFFECTS = {
  none:      { label: 'Costaud',     icon: '💪', range: [6, 10], desc: "Aucun effet, juste de la force brute." },
  renvoi:    { label: 'Renvoi',      icon: '↩️', range: [1, 3],  desc: "Renvoie la carte adverse dans la main de son propriétaire : elle compte 0." },
  boost:     { label: 'Boost',       icon: '⚡', range: [2, 6],  desc: "+3 de force." },
  affaiblir: { label: 'Malédiction', icon: '💀', range: [3, 6],  desc: "La carte adverse perd 3 de force." },
  bouclier:  { label: 'Bouclier',    icon: '🛡️', range: [3, 7],  desc: "Immunisé contre Renvoi, Malédiction et Vol." },
  inversion: { label: 'Inversion',   icon: '🔄', range: [1, 4],  desc: "Cette manche, la carte la plus FAIBLE gagne !" },
  vol:       { label: 'Voleur',      icon: '🦝', range: [3, 6],  desc: "Si tu gagnes, tu récupères la carte adverse dans ta main." },
  pioche:    { label: 'Pioche',      icon: '🎴', range: [2, 5],  desc: "Tu pioches 2 cartes en plus." },
  copie:     { label: 'Miroir',      icon: '🪞', range: [0, 0],  desc: "Copie la force de base de la carte adverse." },
  double:    { label: 'Double',      icon: '✨', range: [3, 6],  desc: "Si tu gagnes, la manche rapporte 2 points." },
};
const EFFECT_KEYS = Object.keys(EFFECTS);

const DEFAULT_NAMES = [
  ['Bob', 'renvoi'], 'Alice', 'Léa', 'Hugo', 'Manon', 'Lucas', 'Chloé', 'Nathan',
  'Emma', 'Tom', 'Jade', 'Louis', 'Inès', 'Théo', 'Zoé', 'Jules', 'Camille', 'Maxime',
];

const EMOJIS = ['🦊','🐸','🐙','🦄','🐲','🦉','🐯','🐼','🦁','🐺','🦖','🐝','🦋','🐬','🦜','🐧',
  '👑','🔥','🌙','⭐','🍀','🍄','🎸','🚀','🎩','🗡️','🧙','🧛','🤖','👽','🎃','💎','🌵','🍕','🏰','⚓'];

function rand(a, b) { return a + Math.floor(Math.random() * (b - a + 1)); }
function randomSeed() { return Math.random().toString(36).slice(2, 9); }
function hash(str) { let h = 2166136261; for (const ch of str) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }
function esc(s) { return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

function randomPowerFor(effect) { const r = EFFECTS[effect].range; return rand(r[0], r[1]); }

function makeCard(name, effect) {
  // 30 % de « Costaud » (pas d'effet mais fort), sinon un effet au hasard
  effect = effect || (Math.random() < 0.3 ? 'none' : EFFECT_KEYS[rand(1, EFFECT_KEYS.length - 1)]);
  return { id: randomSeed(), name, effect, power: randomPowerFor(effect), seed: randomSeed() };
}

function defaultRoster() {
  return DEFAULT_NAMES.map(n => Array.isArray(n) ? makeCard(n[0], n[1]) : makeCard(n));
}
