// ===== Moteur de jeu (tourne chez l'hôte) — de 2 à 8 joueurs =====
const HAND_SIZE = 5;
const MAX_HANDS = 10;

function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

class Engine {
  // cards : modèles de cartes ; players : [{id, name, bot}]
  constructor(cards, players, target = 5) {
    let uid = 0;
    const need = Math.max(30, players.length * HAND_SIZE * 2);
    let pool = cards.slice();
    while (pool.length < need) pool = pool.concat(cards);
    this.s = {
      target, round: 1, hand: 1, phase: 'choose', last: null, over: null,
      deck: shuffle(pool.map(c => ({ ...c, uid: 'c' + (uid++) }))),
      discard: [],
      players: players.map(p => ({ pid: p.id, name: p.name, bot: !!p.bot, hand: [], score: 0, played: null, ready: false, bonus: 0 })),
    };
    this.dealAll();
  }

  drawOne() {
    const s = this.s;
    if (!s.deck.length) { s.deck = shuffle(s.discard); s.discard = []; }
    return s.deck.pop();
  }

  // Tout le monde reçoit une nouvelle main de 5 cartes
  dealAll() {
    for (const p of this.s.players) {
      p.hand = [];
      for (let k = 0; k < HAND_SIZE; k++) { const c = this.drawOne(); if (c) p.hand.push(c); }
    }
  }

  indexOf(pid) { return this.s.players.findIndex(p => p.pid === pid); }

  play(i, uid) {
    const s = this.s, p = s.players[i];
    if (!p || s.phase !== 'choose' || p.played) return false;
    const idx = p.hand.findIndex(c => c.uid === uid);
    if (idx < 0) return false;
    p.played = p.hand.splice(idx, 1)[0];
    if (s.players.every(q => q.played)) this.resolve();
    return true;
  }

  resolve() {
    const s = this.s, P = s.players;
    const plays = P.map((p, i) => ({ i, card: p.played, pow: p.played.power }));
    const L = [];
    const who = x => `<b>${esc(x.card.name)}</b> <small>(${esc(P[x.i].name)})</small>`;
    const sh = x => x.card.effect === 'bouclier';
    const eff = k => plays.filter(x => x.card.effect === k);
    const others = x => plays.filter(y => y !== x);
    const strongestOther = x => others(x).filter(y => !sh(y)).sort((a, b) => b.pow - a.pow)[0];
    const leaderScore = Math.max(...P.map(p => p.score));

    eff('chance').forEach(x => { x.pow = rand(0, 12); L.push(`🎲 ${who(x)} tente sa chance : ${x.pow} !`); });
    plays.forEach(x => {
      const p = P[x.i];
      if (p.bonus) { x.pow += p.bonus; L.push(`🦥 ${who(x)} profite de la patience : +${p.bonus}.`); p.bonus = 0; }
    });
    eff('copie').forEach(x => {
      const t = others(x).sort((a, b) => b.pow - a.pow)[0];
      if (t) { x.pow = t.pow; L.push(`🪞 ${who(x)} copie la force de ${who(t)} (${x.pow}).`); }
    });
    eff('revanche').forEach(x => {
      const gap = leaderScore - P[x.i].score;
      if (gap > 0) { x.pow += gap; L.push(`😤 ${who(x)} prend sa revanche : +${gap}.`); }
    });
    eff('boost').forEach(x => { x.pow += 3; L.push(`⚡ ${who(x)} se booste : +3.`); });
    eff('dernier').forEach(x => { if (P[x.i].hand.length === 0) { x.pow += 4; L.push(`🏁 ${who(x)} a le dernier mot : +4.`); } });
    eff('echange').forEach(x => {
      const t = strongestOther(x);
      if (t && t.pow > x.pow) { [x.pow, t.pow] = [t.pow, x.pow]; L.push(`🔁 ${who(x)} échange sa force avec ${who(t)} !`); }
    });
    eff('affaiblir').forEach(x => {
      const ts = others(x).filter(y => !sh(y));
      ts.forEach(y => { y.pow = Math.max(0, y.pow - 2); });
      L.push(`💀 ${who(x)} maudit tout le monde : -2${ts.length < others(x).length ? ' (sauf les boucliers 🛡️)' : ''}.`);
    });
    // Les renvois visent tous en même temps
    eff('renvoi').map(x => [x, strongestOther(x)]).forEach(([x, t]) => {
      if (t) { t.returned = true; L.push(`↩️ ${who(x)} renvoie ${who(t)} : elle compte 0 !`); }
    });
    plays.forEach(x => { if (x.returned) x.pow = 0; });
    eff('patience').forEach(x => { x.pow = 0; P[x.i].bonus = 5; L.push(`🦥 ${who(x)} patiente : sa prochaine carte aura +5.`); });

    const inv = eff('inversion').length % 2 === 1;
    if (inv) L.push(`🔄 Inversion ! La carte la plus faible gagne.`);
    const sorted = plays.slice().sort((a, b) => inv ? a.pow - b.pow : b.pow - a.pow);
    const w = (sorted.length === 1 || sorted[0].pow !== sorted[1].pow) ? sorted[0] : null;
    const gains = P.map(() => 0);

    if (w) {
      const bomb = others(w).find(x => x.card.effect === 'bombe');
      if (bomb && !sh(w)) L.push(`💣 ${who(bomb)} explose : ${who(w)} ne marque rien !`);
      else {
        const pts = w.card.effect === 'double' ? 2 : 1;
        gains[w.i] += pts;
        if (pts === 2) L.push(`✨ ${who(w)} double la mise !`);
        if (w.card.effect === 'vol') {
          const victims = P.map((p, i) => i).filter(i => i !== w.i && P[i].score > 0).sort((a, b) => P[b].score - P[a].score);
          if (victims.length) { gains[victims[0]] -= 1; gains[w.i] += 1; L.push(`🦝 ${who(w)} vole 1 point à ${esc(P[victims[0]].name)} !`); }
        }
      }
    } else L.push('🤝 Égalité en tête : personne ne gagne la manche.');

    const weak = plays.slice().sort((a, b) => a.pow - b.pow);
    if (weak.length > 1 && weak[0].pow !== weak[1].pow && weak[0] !== w && weak[0].card.effect === 'outsider') {
      gains[weak[0].i] += 1; L.push(`🐢 ${who(weak[0])} est le plus faible… et marque quand même 1 point !`);
    }

    P.forEach((p, i) => { p.score = Math.max(0, p.score + gains[i]); });
    plays.forEach(x => s.discard.push(x.card));
    s.last = { plays: plays.map(x => ({ i: x.i, card: x.card, pow: x.pow })), winner: w ? w.i : -1, gains, log: L };
    s.phase = 'reveal';
    P.forEach(p => { p.played = null; p.ready = false; });
  }

  next(i) {
    const s = this.s;
    if (s.phase !== 'reveal' || !s.players[i]) return false;
    s.players[i].ready = true;
    if (!s.players.every(p => p.ready)) return true;
    const scores = s.players.map(p => p.score), max = Math.max(...scores);
    const allEmpty = s.players.every(p => p.hand.length === 0);
    // fin : quelqu'un atteint le score, ou sécurité après MAX_HANDS mains
    if (max >= s.target || (allEmpty && s.hand >= MAX_HANDS)) {
      s.phase = 'over';
      s.over = { winners: scores.map((x, i) => i).filter(i => scores[i] === max) };
      return true;
    }
    s.phase = 'choose';
    s.round++;
    if (allEmpty) { this.dealAll(); s.hand++; }
    return true;
  }

  // Vue d'un joueur : on cache les mains des autres.
  view(i) {
    const s = this.s, me = s.players[i];
    return {
      phase: s.phase, round: s.round, handNo: s.hand, target: s.target, me: i,
      hand: me.hand, played: me.played, ready: me.ready, bonus: me.bonus,
      players: s.players.map((p, j) => ({ name: p.name, score: p.score, handCount: p.hand.length, hasPlayed: !!p.played, ready: p.ready, bot: p.bot })),
      last: s.last, over: s.over,
    };
  }
}

// Petit robot
function aiPick(hand) {
  if (hand.length > 1 && Math.random() < 0.3) return hand[rand(0, hand.length - 1)];
  const bonus = { boost: 3, renvoi: 6, copie: 6, chance: 6, echange: 5, revanche: 2, patience: 3, dernier: hand.length === 1 ? 4 : -6 };
  const score = c => c.power + (bonus[c.effect] || 0);
  return hand.slice().sort((a, b) => score(b) - score(a))[0];
}
