// ===== Moteur de jeu (tourne chez l'hôte) — de 2 à 8 joueurs =====
// Grille de 12 cartes (3 lignes × 4 colonnes), case i : colonne i % 4, ligne floor(i / 4).

class Engine {
  constructor(players, target = 100) {
    this.s = {
      target, roundNo: 0, phase: 'reveal', deck: [], discard: [],
      players: players.map(p => ({ pid: p.id, name: p.name, bot: !!p.bot, grid: [], total: 0, history: [], ready: false })),
      turn: 0, drawn: null, drawnFrom: null, mustFlip: false, closer: -1,
      log: [], result: null, over: null,
    };
    this.newRound();
  }

  newRound() {
    const s = this.s;
    s.roundNo++;
    s.deck = newDeck();
    for (const p of s.players) {
      p.grid = Array.from({ length: GRID }, () => ({ v: s.deck.pop(), up: false, gone: false }));
      p.ready = false;
    }
    s.discard = [s.deck.pop()];
    s.phase = 'reveal'; s.drawn = null; s.drawnFrom = null; s.mustFlip = false; s.closer = -1; s.result = null;
    s.log = [`Manche ${s.roundNo} : chacun retourne 2 cartes. La plus petite somme commence !`];
  }

  indexOf(pid) { return this.s.players.findIndex(p => p.pid === pid); }
  say(msg) { this.s.log.unshift(msg); this.s.log.length = Math.min(this.s.log.length, 6); }
  upCount(p) { return p.grid.filter(c => c.up && !c.gone).length; }
  visibleSum(p) { return p.grid.reduce((a, c) => a + (c.up && !c.gone ? c.v : 0), 0); }
  hasHidden(p) { return p.grid.some(c => !c.up && !c.gone); }

  drawFromDeck() {
    const s = this.s;
    if (!s.deck.length) { // on remélange la défausse (sauf la carte du dessus)
      const top = s.discard.pop();
      s.deck = shuffle(s.discard); s.discard = [top];
      this.say('🔄 La pioche est vide : on remélange la défausse.');
    }
    return s.deck.pop();
  }

  // --- Actions (i = index du joueur) ---
  act(i, m) {
    const s = this.s, p = s.players[i];
    if (!p) return false;
    if (s.phase === 'reveal') {
      if (m.t !== 'cell') return false;
      const c = p.grid[m.i];
      if (!c || c.up || this.upCount(p) >= 2) return false;
      c.up = true;
      if (s.players.every(q => this.upCount(q) >= 2)) this.startPlay();
      return true;
    }
    if (s.phase === 'end' || s.phase === 'over') {
      if (m.t !== 'next') return false;
      p.ready = true;
      if (s.phase === 'end' && s.players.every(q => q.ready)) this.newRound();
      return true;
    }
    if (s.phase !== 'play' || s.turn !== i) return false;

    if (m.t === 'drawDeck' && s.drawn === null && !s.mustFlip) {
      s.drawn = this.drawFromDeck(); s.drawnFrom = 'deck';
      return true;
    }
    if (m.t === 'takeDiscard' && s.drawn === null && !s.mustFlip && s.discard.length) {
      s.drawn = s.discard.pop(); s.drawnFrom = 'discard';
      return true;
    }
    if (m.t === 'discardDrawn' && s.drawn !== null && s.drawnFrom === 'deck') {
      s.discard.push(s.drawn);
      this.say(`${esc(p.name)} défausse un ${s.drawn}.`);
      s.drawn = null; s.drawnFrom = null;
      if (this.hasHidden(p)) s.mustFlip = true; else this.endTurn(i);
      return true;
    }
    if (m.t === 'cell') {
      const c = p.grid[m.i];
      if (!c || c.gone) return false;
      if (s.drawn !== null) { // échange avec la carte piochée
        const old = c.v, wasUp = c.up;
        c.v = s.drawn; c.up = true;
        s.discard.push(old);
        this.say(`${esc(p.name)} pose un ${s.drawn} et défausse ${wasUp ? 'un ' + old : 'une carte cachée (' + old + ')'}.`);
        s.drawn = null; s.drawnFrom = null;
        this.endTurn(i);
        return true;
      }
      if (s.mustFlip && !c.up) {
        c.up = true; s.mustFlip = false;
        this.say(`${esc(p.name)} retourne un ${c.v}.`);
        this.endTurn(i);
        return true;
      }
    }
    return false;
  }

  startPlay() {
    const s = this.s;
    const sums = s.players.map(p => this.visibleSum(p));
    const min = Math.min(...sums);
    const tied = sums.map((x, i) => i).filter(i => sums[i] === min);
    s.turn = tied[rand(0, tied.length - 1)];
    s.phase = 'play';
    this.say(`🎯 ${esc(s.players[s.turn].name)} a la plus petite somme (${min}) et commence${tied.length > 1 ? ' (tiré au sort parmi les égalités)' : ''} !`);
  }

  // Une colonne de 3 cartes visibles identiques disparaît
  clearColumns(p) {
    for (let col = 0; col < COLS; col++) {
      const cells = [col, col + COLS, col + 2 * COLS].map(k => p.grid[k]);
      if (cells.every(c => c.up && !c.gone) && cells.every(c => c.v === cells[0].v)) {
        cells.forEach(c => { c.gone = true; });
        this.s.discard.push(cells[0].v);
        this.say(`✨ ${esc(p.name)} complète une colonne de ${cells[0].v} : elle disparaît !`);
      }
    }
  }

  endTurn(i) {
    const s = this.s, p = s.players[i];
    this.clearColumns(p);
    if (s.closer < 0 && !this.hasHidden(p)) {
      s.closer = i;
      this.say(`🏁 ${esc(p.name)} a retourné toutes ses cartes ! Dernier tour pour les autres.`);
    }
    s.turn = (i + 1) % s.players.length;
    if (s.turn === s.closer) this.endRound();
  }

  endRound() {
    const s = this.s, P = s.players;
    P.forEach(p => { p.grid.forEach(c => { c.up = true; }); this.clearColumns(p); });
    const scores = P.map(p => p.grid.reduce((a, c) => a + (c.gone ? 0 : c.v), 0));
    const raw = scores.slice();
    const others = scores.filter((x, i) => i !== s.closer);
    let doubled = false;
    if (s.closer >= 0 && scores[s.closer] > 0 && others.some(x => x <= scores[s.closer])) {
      scores[s.closer] *= 2; doubled = true;
    }
    P.forEach((p, i) => { p.total += scores[i]; p.history.push(scores[i]); p.ready = false; });
    s.result = { raw, scores, closer: s.closer, doubled };
    s.drawn = null; s.mustFlip = false;
    const totals = P.map(p => p.total);
    if (Math.max(...totals) >= s.target) {
      const min = Math.min(...totals);
      s.phase = 'over';
      s.over = { winners: totals.map((x, i) => i).filter(i => totals[i] === min) };
    } else s.phase = 'end';
  }

  // Vue d'un joueur : les cartes cachées restent cachées pour tout le monde
  view(i) {
    const s = this.s, showAll = s.phase === 'end' || s.phase === 'over';
    return {
      me: i, phase: s.phase, roundNo: s.roundNo, target: s.target, turn: s.turn, closer: s.closer,
      deckCount: s.deck.length, discardTop: s.discard.length ? s.discard[s.discard.length - 1] : null,
      drawn: s.drawn, drawnFrom: s.drawnFrom, mustFlip: s.mustFlip, log: s.log, result: s.result, over: s.over,
      players: s.players.map(p => ({
        name: p.name, bot: p.bot, total: p.total, history: p.history, ready: p.ready,
        visible: this.visibleSum(p), upCount: this.upCount(p),
        grid: p.grid.map(c => ({ v: c.up || showAll ? c.v : null, gone: c.gone })),
      })),
    };
  }
}

// ===== Robot =====
// Renvoie la meilleure case où poser la valeur x, et le gain estimé.
function botTarget(grid, x) {
  let best = null, gain = -Infinity;
  for (let k = 0; k < GRID; k++) {
    const c = grid[k];
    if (c.gone) continue;
    const col = k % COLS, mates = [col, col + COLS, col + 2 * COLS].filter(j => j !== k).map(j => grid[j]);
    let g;
    if (c.up) g = c.v - x; else g = 4.5 - x; // une carte cachée vaut ~4,5 en moyenne
    if (mates.every(m => m.up && !m.gone && m.v === x) && !(c.up && c.v === x)) g += 2 * x + 8; // colonne complétée
    else if (mates.some(m => m.up && !m.gone && m.v === x) && !(c.up && c.v === x)) g += 1.5;
    if (g > gain) { gain = g; best = k; }
  }
  return { best, gain };
}

function botMove(e, i) {
  const s = e.s, p = s.players[i];
  const hidden = () => p.grid.map((c, k) => k).filter(k => !p.grid[k].up && !p.grid[k].gone);
  if (s.phase === 'reveal') { const h = hidden(); return { t: 'cell', i: h[rand(0, h.length - 1)] }; }
  if (s.mustFlip) { const h = hidden(); return { t: 'cell', i: h[rand(0, h.length - 1)] }; }
  if (s.drawn !== null) {
    const { best, gain } = botTarget(p.grid, s.drawn);
    if (s.drawnFrom === 'discard' || gain > 1.5) return { t: 'cell', i: best };
    return { t: 'discardDrawn' };
  }
  const top = s.discard[s.discard.length - 1];
  if (top !== undefined && botTarget(p.grid, top).gain > 2.5) return { t: 'takeDiscard' };
  return { t: 'drawDeck' };
}
