// ===== Outils + paquet de cartes =====
function rand(a, b) { return a + Math.floor(Math.random() * (b - a + 1)); }
function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
function esc(s) { return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function cleanName(s, max = 16) { return String(s || '').replace(/\s+/g, ' ').trim().slice(0, max); }

const COLS = 4, ROWS = 3, GRID = COLS * ROWS;
const BOT_NAMES = ['Robot Rex', 'Robot Lulu', 'Robot Zip', 'Robot Momo', 'Robot Kiki', 'Robot Pépé', 'Robot Titi'];

// 150 cartes : -2 ×5, -1 ×10, 0 ×15, puis 1 à 12 ×10
function newDeck() {
  const d = [];
  const add = (v, n) => { for (let k = 0; k < n; k++) d.push(v); };
  add(-2, 5); add(-1, 10); add(0, 15);
  for (let v = 1; v <= 12; v++) add(v, 10);
  return shuffle(d);
}

// Famille visuelle d'une valeur (propre à ce jeu)
function tier(v) {
  if (v < 0) return { k: 'ice', icon: '❄️' };
  if (v === 0) return { k: 'zero', icon: '🌙' };
  if (v <= 4) return { k: 'leaf', icon: '🌿' };
  if (v <= 8) return { k: 'sun', icon: '☀️' };
  return { k: 'fire', icon: '🔥' };
}
