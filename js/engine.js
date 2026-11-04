// ===== Moteur de jeu (tourne chez l'hôte ou en local) =====
const HAND_SIZE = 5;

function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

class Engine {
  constructor(roster, names, target = 5) {
    let uid = 0;
    let pool = roster.slice();
    while (pool.length && pool.length < 30) pool = pool.concat(roster);
    this.s = {
      target, round: 1, phase: 'choose', last: null, over: null,
      deck: shuffle(pool.map(c => ({ ...c, uid: 'c' + (uid++) }))),
      discard: [],
      players: names.map(name => ({ name, hand: [], score: 0, played: null, ready: false })),
    };
    for (const p of this.s.players) this.draw(p, HAND_SIZE);
  }

  draw(p, n) { for (let i = 0; i < n && this.s.deck.length; i++) p.hand.push(this.s.deck.pop()); }

  play(i, uid) {
    const s = this.s, p = s.players[i];
    if (s.phase !== 'choose' || p.played) return false;
    const idx = p.hand.findIndex(c => c.uid === uid);
    if (idx < 0) return false;
    p.played = p.hand.splice(idx, 1)[0];
    if (s.players.every(q => q.played)) this.resolve();
    return true;
  }

  resolve() {
    const s = this.s, P = s.players;
    const cards = [P[0].played, P[1].played];
    const pow = [cards[0].power, cards[1].power];
    const shield = cards.map(c => c.effect === 'bouclier');
    const returned = [false, false];
    const log = [];
    const who = i => `<b>${esc(cards[i].name)}</b>`;
    const both = f => { f(0); f(1); };

    both(i => { if (cards[i].effect === 'copie') { pow[i] = cards[1 - i].power; log.push(`🪞 ${who(i)} copie la force de ${who(1 - i)} (${pow[i]}).`); } });
    both(i => { if (cards[i].effect === 'boost') { pow[i] += 3; log.push(`⚡ ${who(i)} se booste : +3.`); } });
    both(i => {
      if (cards[i].effect !== 'affaiblir') return;
      if (shield[1 - i]) log.push(`🛡️ ${who(1 - i)} bloque la malédiction de ${who(i)}.`);
      else { pow[1 - i] = Math.max(0, pow[1 - i] - 3); log.push(`💀 ${who(i)} maudit ${who(1 - i)} : -3.`); }
    });
    both(i => {
      if (cards[i].effect !== 'renvoi') return;
      if (shield[1 - i]) log.push(`🛡️ ${who(1 - i)} résiste au renvoi de ${who(i)}.`);
      else { returned[1 - i] = true; log.push(`↩️ ${who(i)} renvoie ${who(1 - i)} dans la main de ${esc(P[1 - i].name)} !`); }
    });
    both(i => { if (returned[i]) pow[i] = 0; });

    const inv = cards.filter(c => c.effect === 'inversion').length % 2 === 1;
    if (inv) log.push(`🔄 Inversion ! La carte la plus faible gagne.`);

    let w = -1;
    if (pow[0] !== pow[1]) w = (pow[0] > pow[1]) !== inv ? 0 : 1;
    let points = 0, stolen = false;
    if (w >= 0) {
      points = cards[w].effect === 'double' ? 2 : 1;
      if (points === 2) log.push(`✨ ${who(w)} double la mise : 2 points !`);
      P[w].score += points;
      if (cards[w].effect === 'vol' && !returned[1 - w]) {
        if (shield[1 - w]) log.push(`🛡️ ${who(1 - w)} ne se laisse pas voler.`);
        else { stolen = true; P[w].hand.push(cards[1 - w]); log.push(`🦝 ${who(w)} vole ${who(1 - w)} !`); }
      }
    } else log.push('🤝 Égalité, personne ne marque.');

    both(i => {
      if (returned[i]) P[i].hand.push(cards[i]);
      else if (!(stolen && i === 1 - w)) s.discard.push(cards[i]);
    });
    both(i => { if (cards[i].effect === 'pioche') { this.draw(P[i], 2); log.push(`🎴 ${esc(P[i].name)} pioche 2 cartes grâce à ${who(i)}.`); } });
    both(i => this.draw(P[i], 1));

    s.last = { cards, pow, winner: w, points, log };
    s.phase = 'reveal';
    P.forEach(p => { p.played = null; p.ready = false; });
  }

  next(i) {
    const s = this.s;
    if (s.phase !== 'reveal') return false;
    s.players[i].ready = true;
    if (!s.players.every(p => p.ready)) return true;
    const P = s.players;
    if (P.some(p => p.score >= s.target) || P.some(p => p.hand.length === 0)) {
      s.phase = 'over';
      s.over = { winner: P[0].score === P[1].score ? -1 : (P[0].score > P[1].score ? 0 : 1) };
    } else {
      s.phase = 'choose';
      s.round++;
    }
    return true;
  }

  // Vue d'un joueur : on cache la main adverse.
  view(i) {
    const s = this.s, me = s.players[i], op = s.players[1 - i];
    const rel = w => (w < 0 ? 'tie' : w === i ? 'me' : 'opp');
    return {
      phase: s.phase, round: s.round, target: s.target, deckCount: s.deck.length,
      me: { name: me.name, score: me.score, hand: me.hand, played: me.played, ready: me.ready },
      opp: { name: op.name, score: op.score, handCount: op.hand.length, hasPlayed: !!op.played, ready: op.ready },
      last: s.last && {
        mine: s.last.cards[i], theirs: s.last.cards[1 - i],
        myPow: s.last.pow[i], theirPow: s.last.pow[1 - i],
        winner: rel(s.last.winner), points: s.last.points, log: s.last.log,
      },
      over: s.over && { winner: rel(s.over.winner) },
    };
  }
}

// Petit robot pour le mode solo
function aiPick(hand) {
  if (Math.random() < 0.35) return hand[rand(0, hand.length - 1)];
  const score = c => c.power + (c.effect === 'boost' ? 3 : 0) + (c.effect === 'renvoi' ? 5 : 0) + (c.effect === 'copie' ? 5 : 0);
  return hand.slice().sort((a, b) => score(b) - score(a))[0];
}
