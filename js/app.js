// ===== Interface + salon (solo ou en ligne) =====
const $app = document.getElementById('app');
const $status = document.getElementById('status');
const PEER_PREFIX = 'carte-grille-fabgeo-';
const MAX_PLAYERS = 8;
const GAME_ACTIONS = ['cell', 'drawDeck', 'takeDiscard', 'discardDrawn', 'next'];

const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
};
let myName = store.get('name', '');
let session = null; // Room (hôte) ou Guest (invité)

function toast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg; t.classList.remove('hidden');
  clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.add('hidden'), 2800);
}
function setStatus(s) { $status.textContent = s || ''; }
const on = (id, f) => { const el = document.getElementById(id); if (el) el.onclick = f; };
const send = m => session && session.send(m);

// ---------- Cartes ----------
function cardHTML(v, o = {}) {
  const cls = o.cls || '';
  const attrs = o.cell != null ? `data-cell="${o.cell}"` : '';
  if (o.gone) return `<div class="card gone ${cls}" ${attrs}></div>`;
  if (v === null || v === undefined) return `<div class="card back ${cls}" ${attrs}><span>✦</span></div>`;
  const t = tier(v);
  return `<div class="card face ${t.k} ${v === 6 || v === 9 ? 'ul' : ''} ${cls}" ${attrs}>
    <span class="corner tl">${v}</span><span class="num">${v}</span><span class="ico">${t.icon}</span><span class="corner br">${v}</span>
  </div>`;
}

// ---------- Menu ----------
function showMenu() {
  leave();
  const join = new URLSearchParams(location.search).get('join');
  $app.innerHTML = `
    <section class="panel menu">
      <p class="lead">Chacun a une grille de 12 cartes cachées. Retourne-les, échange-les, fais disparaître des colonnes…
      et finis chaque manche avec <b>le moins de points possible</b> !</p>
      <label>Ton prénom <input id="name" maxlength="16" value="${esc(myName)}" placeholder="Ex : Bob"></label>
      ${join ? `
        <div class="joinbox">Tu as été invité dans le salon <b>${esc(join)}</b>.</div>
        <button class="big primary" id="btnJoin">🔗 Rejoindre le salon</button>
        <button class="link" id="btnCancelJoin">Annuler</button>
      ` : `
        <button class="big primary" id="btnHost">🌐 Créer un salon en ligne</button>
        <div class="row"><input id="code" placeholder="Code du salon" maxlength="8"><button id="btnCode">Rejoindre</button></div>
        <button class="big" id="btnSolo">🤖 Jouer en solo (contre des robots)</button>
        <details class="rules"><summary>Règles du jeu</summary>
          <ul>
            <li><b>Le paquet</b> : 150 cartes de -2 à 12. Chaque joueur reçoit 12 cartes face cachée, en grille de 3 lignes × 4 colonnes.</li>
            <li><b>Début de manche</b> : chacun retourne 2 cartes. Celui qui a <b>la plus petite somme</b> commence.</li>
            <li><b>À ton tour</b>, soit tu <b>prends la carte de la défausse</b> et tu l'échanges avec une carte de ta grille ;
            soit tu <b>pioches</b> : tu peux alors l'échanger avec une carte de ta grille, ou la défausser et retourner une de tes cartes cachées.</li>
            <li><b>Colonne magique</b> : 3 cartes visibles identiques dans une colonne disparaissent !</li>
            <li><b>Fin de manche</b> : quand un joueur a retourné toutes ses cartes, les autres jouent un dernier tour. On compte les points de chaque grille.
            Si celui qui a fini n'a pas strictement le plus petit score, ses points sont <b>doublés</b> (s'ils sont positifs).</li>
            <li><b>Fin de partie</b> : dès qu'un joueur atteint le score limite (100 par défaut), celui qui a <b>le moins de points</b> gagne.</li>
          </ul>
        </details>
      `}
    </section>`;
  const nameOk = () => { myName = cleanName(document.getElementById('name').value) || 'Joueur'; store.set('name', myName); };
  on('btnSolo', () => { nameOk(); session = new Room(false); });
  on('btnHost', () => { nameOk(); if (needPeer()) session = new Room(true); });
  on('btnCode', () => { const c = document.getElementById('code').value.trim().toUpperCase(); if (c && needPeer()) { nameOk(); session = new Guest(c); } });
  on('btnJoin', () => { nameOk(); if (needPeer()) session = new Guest(join.toUpperCase()); });
  on('btnCancelJoin', () => { history.replaceState(null, '', location.pathname); showMenu(); });
}

function needPeer() {
  if (typeof Peer === 'undefined') { toast('Impossible de charger le module en ligne (connexion internet ?)'); return false; }
  return true;
}

// ---------- Messages reçus ----------
function onMessage(m) {
  if (m.t === 'lobby') renderLobby(m.v);
  else if (m.t === 'game') renderGame(m.v);
  else if (m.t === 'error') { toast(m.msg); showMenu(); }
}

// ---------- Salon ----------
function renderLobby(v) {
  const link = v.code ? `${location.origin}${location.pathname}?join=${v.code}` : '';
  setStatus(v.online ? (v.code ? `Salon ${v.code}` : 'Connexion…') : 'Mode solo');
  $app.innerHTML = `
    <section class="panel lobby">
      ${v.online ? `
        <h2>Salon ${v.code ? `<span class="code">${v.code}</span>` : '<span class="spinner"></span>'}</h2>
        ${v.code ? `<div class="row"><input id="link" readonly value="${esc(link)}"><button id="btnCopy" class="primary">Copier le lien</button></div>
        <p class="hint center">Envoie ce lien à tes amis (ou donne-leur le code).</p>` : ''}
      ` : `<h2>Partie solo</h2><p class="hint center">Ajoute ou retire des robots pour tester à plusieurs.</p>`}
      <h3>Joueurs (${v.players.length}/${MAX_PLAYERS})</h3>
      <ul class="plist">${v.players.map((p, i) => `
        <li>${i === 0 ? '👑' : p.bot ? '🤖' : '🙂'} <b>${esc(p.name)}</b>${p.id === v.you ? ' <small>(toi)</small>' : ''}
          ${v.host && i > 0 ? `<button class="mini danger" data-kick="${p.id}" title="Retirer">✕</button>` : ''}</li>`).join('')}
      </ul>
      ${v.host && v.players.length < MAX_PLAYERS ? `<button id="btnBot">➕ Ajouter un robot</button>` : ''}
      ${v.host ? `
        <div class="row center wrap start">
          <label>Fin de partie à
            <select id="target">${[50, 100, 150].map(n => `<option value="${n}" ${n === v.target ? 'selected' : ''}>${n} points</option>`).join('')}</select>
          </label>
          <button class="big primary" id="btnStart" ${v.players.length < 2 ? 'disabled' : ''}>▶️ Lancer la partie</button>
        </div>
        ${v.players.length < 2 ? '<p class="hint center">Il faut au moins 2 joueurs (ajoute un robot pour tester).</p>' : ''}
      ` : `<p class="wait center"><span class="spinner"></span> En attente que l'hôte lance la partie… (fin à ${v.target} points)</p>`}
      <div class="center"><button class="link" id="btnLeave">Quitter le salon</button></div>
    </section>`;
  on('btnBot', () => send({ t: 'addBot' }));
  on('btnStart', () => send({ t: 'start' }));
  on('btnCopy', () => navigator.clipboard?.writeText(link).then(() => toast('Lien copié !'), () => toast('Sélectionne le lien pour le copier')));
  on('btnLeave', () => { if (confirm('Quitter le salon ?')) showMenu(); });
  const t = document.getElementById('target'); if (t) t.onchange = () => send({ t: 'target', v: +t.value });
  $app.querySelectorAll('[data-kick]').forEach(b => b.onclick = () => send({ t: 'kick', id: b.dataset.kick }));
}

// ---------- Plateau ----------
function gridHTML(p, o = {}) {
  return `<div class="grid ${o.cls || ''}">${p.grid.map((c, k) =>
    cardHTML(c.v, { gone: c.gone, cell: o.mine ? k : null, cls: o.pick && o.pick(c, k) ? 'pickable' : '' })).join('')}</div>`;
}

function renderGame(v) {
  const P = v.players, me = P[v.me], myTurn = v.phase === 'play' && v.turn === v.me;
  const ended = v.phase === 'end' || v.phase === 'over';

  // Ce que je peux cliquer dans ma grille
  let pick = null, help = '';
  if (v.phase === 'reveal') {
    if (me.upCount < 2) { pick = c => c.v === null && !c.gone; help = `Retourne ${2 - me.upCount} carte${me.upCount ? '' : 's'} de ta grille 👇`; }
    else help = 'En attente des autres joueurs…';
  } else if (myTurn) {
    if (v.drawn !== null) { pick = c => !c.gone; help = v.drawnFrom === 'deck' ? 'Clique une carte de ta grille pour l\'échanger, ou défausse la carte piochée.' : 'Clique une carte de ta grille pour l\'échanger.'; }
    else if (v.mustFlip) { pick = c => c.v === null && !c.gone; help = 'Retourne une de tes cartes cachées 👇'; }
    else help = 'À toi ! Pioche une carte ou prends celle de la défausse.';
  } else if (v.phase === 'play') help = `C'est au tour de <b>${esc(P[v.turn].name)}</b>…`;

  const lastTurn = v.closer >= 0 && v.phase === 'play' ? `<div class="banner">🏁 ${esc(P[v.closer].name)} a tout retourné : dernier tour !</div>` : '';
  const canDraw = myTurn && v.drawn === null && !v.mustFlip;

  const scoreboard = `<div class="scores">${P.map((p, i) => `
    <div class="srow ${i === v.me ? 'me' : ''} ${v.phase === 'play' && v.turn === i ? 'turn' : ''}">
      <span class="sname">${v.phase === 'play' && v.turn === i ? '▶ ' : ''}${esc(p.name)}${i === v.me ? ' (toi)' : ''}</span>
      <span class="svis" title="Points visibles cette manche">manche : ${p.visible}</span>
      <span class="spts" title="Total">${p.total}</span>
    </div>`).join('')}</div>`;

  const others = P.map((p, i) => i === v.me ? '' : `
    <div class="opp ${v.phase === 'play' && v.turn === i ? 'turn' : ''}">
      <div class="oname">${esc(p.name)} <small>${p.visible} pts visibles</small></div>
      ${gridHTML(p, { cls: 'small' })}
    </div>`).join('');

  const table = ended ? resultHTML(v) : `
    <div class="table">
      <div class="pile">
        <div class="${canDraw ? 'clickable' : ''}" id="deck">${cardHTML(null, { cls: 'big' })}</div>
        <span>Pioche (${v.deckCount})</span>
      </div>
      <div class="pile">
        <div class="${canDraw && v.discardTop !== null ? 'clickable' : ''}" id="discard">${v.discardTop !== null ? cardHTML(v.discardTop, { cls: 'big' }) : '<div class="card gone big"></div>'}</div>
        <span>Défausse</span>
      </div>
      ${v.drawn !== null ? `<div class="pile drawn">
        ${cardHTML(v.drawn, { cls: 'big pop' })}
        <span>${myTurn ? 'Ta carte' : `Carte de ${esc(P[v.turn].name)}`}</span>
        ${myTurn && v.drawnFrom === 'deck' ? '<button id="btnDiscard">Défausser</button>' : ''}
      </div>` : ''}
    </div>`;

  $app.innerHTML = `
    <section class="board">
      <div class="top">
        <div class="roundinfo">Manche ${v.roundNo} · Fin de partie à ${v.target} points · Le moins de points gagne</div>
        ${scoreboard}
      </div>
      <div class="opps">${others}</div>
      ${lastTurn}
      ${table}
      ${!ended ? `<div class="help ${myTurn || pick ? 'mine' : ''}">${help}</div>` : ''}
      <div class="mine-wrap ${myTurn ? 'turn' : ''}">
        <div class="oname"><b>Ta grille</b> <small>${me.visible} pts visibles</small></div>
        ${gridHTML(me, { mine: true, pick, cls: 'big' })}
      </div>
      <ul class="log">${v.log.map(l => `<li>${l}</li>`).join('')}</ul>
      <button class="link quit" id="btnLeave">Quitter la partie</button>
    </section>`;

  if (pick) $app.querySelectorAll('.mine-wrap .pickable').forEach(el => el.onclick = () => send({ t: 'cell', i: +el.dataset.cell }));
  if (canDraw) {
    on('deck', () => send({ t: 'drawDeck' }));
    if (v.discardTop !== null) on('discard', () => send({ t: 'takeDiscard' }));
  }
  on('btnDiscard', () => send({ t: 'discardDrawn' }));
  on('btnNext', () => send({ t: 'next' }));
  on('btnLobby', () => send({ t: 'lobby' }));
  on('btnQuit', showMenu);
  on('btnLeave', () => { if (confirm('Quitter la partie ?')) showMenu(); });
}

function resultHTML(v) {
  const P = v.players, R = v.result;
  const rows = P.map((p, i) => ({ p, i })).sort((a, b) => a.p.total - b.p.total);
  let head;
  if (v.phase === 'over') {
    const W = v.over.winners;
    head = W.length > 1 ? `🤝 Égalité : ${W.map(i => esc(P[i].name)).join(', ')} !`
      : W[0] === v.me ? '🏆 TU AS GAGNÉ !' : `🏆 ${esc(P[W[0]].name)} gagne la partie !`;
  } else head = `Fin de la manche ${v.roundNo}`;
  return `<div class="results">
    <div class="over">${head}</div>
    <table>
      <tr><th>Joueur</th><th>Manche</th><th>Total</th></tr>
      ${rows.map(({ p, i }) => `<tr class="${i === v.me ? 'me' : ''}">
        <td>${esc(p.name)}${i === R.closer ? ' 🏁' : ''}</td>
        <td>${R.scores[i]}${R.doubled && i === R.closer ? ` <small class="bad">(${R.raw[i]} ×2)</small>` : ''}</td>
        <td><b>${p.total}</b></td></tr>`).join('')}
    </table>
    ${R.doubled ? `<p class="hint">🏁 ${esc(P[R.closer].name)} a fini la manche sans avoir le plus petit score : ses points sont doublés !</p>` : ''}
    ${v.phase === 'over'
      ? `<div class="row center wrap">${v.me === 0 ? '<button class="big primary" id="btnLobby">🔁 Retour au salon</button>' : '<span class="hint">L\'hôte peut relancer une partie.</span>'}
         <button class="big ghost" id="btnQuit">Quitter</button></div>`
      : `<div class="row center"><button class="big primary" id="btnNext" ${P[v.me].ready ? 'disabled' : ''}>${P[v.me].ready ? 'En attente des autres…' : 'Manche suivante →'}</button></div>`}
  </div>`;
}

// ---------- Hôte : salon, partie, robots, connexions ----------
function newCode() { const A = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; return Array.from({ length: 5 }, () => A[rand(0, A.length - 1)]).join(''); }

class Room {
  constructor(online) {
    this.online = online; this.code = null; this.peer = null;
    this.players = [{ id: 'h', name: myName, kind: 'local' }];
    this.target = 100; this.engine = null; this.timer = null; this.nid = 1; this.closed = false;
    if (online) this.openPeer();
    else { this.handle('h', { t: 'addBot' }); this.handle('h', { t: 'addBot' }); }
    this.broadcast();
  }

  openPeer() {
    const code = newCode();
    this.peer = new Peer(PEER_PREFIX + code);
    this.peer.on('open', () => { this.code = code; this.broadcast(); });
    this.peer.on('error', e => {
      if (e.type === 'unavailable-id') { this.peer.destroy(); return this.openPeer(); }
      if (e.type === 'peer-unavailable') return;
      toast('Erreur réseau : ' + e.type);
    });
    this.peer.on('connection', c => {
      c.on('data', m => {
        if (!m || typeof m !== 'object') return;
        if (m.t === 'hello' && !c.pid) {
          if (this.engine) return c.send({ t: 'error', msg: 'La partie a déjà commencé, attends la prochaine.' });
          if (this.players.length >= MAX_PLAYERS) return c.send({ t: 'error', msg: 'Le salon est complet.' });
          c.pid = 'p' + this.nid++;
          const name = cleanName(m.name) || 'Invité';
          this.players.push({ id: c.pid, name, kind: 'remote', conn: c });
          toast(`${name} a rejoint le salon !`);
          return this.broadcast();
        }
        if (c.pid) this.handle(c.pid, m);
      });
      c.on('close', () => this.onLeave(c.pid));
    });
  }

  onLeave(pid) {
    const p = this.players.find(x => x.id === pid);
    if (!p || this.closed) return;
    toast(`${p.name} est parti.`);
    if (this.engine) { // un robot prend sa place
      p.kind = 'bot'; p.conn = null;
      const q = this.engine.s.players[this.engine.indexOf(pid)];
      if (q) { q.bot = true; q.name += ' 🤖'; }
    } else this.players = this.players.filter(x => x !== p);
    this.broadcast();
  }

  lobbyView(pid) {
    return {
      online: this.online, code: this.code, target: this.target, you: pid, host: pid === 'h',
      players: this.players.map(p => ({ id: p.id, name: p.name, bot: p.kind === 'bot' })),
    };
  }

  handle(pid, m) {
    const p = this.players.find(x => x.id === pid);
    if (!p || !m) return;
    const host = pid === 'h', E = this.engine;
    if (GAME_ACTIONS.includes(m.t)) {
      if (!E) return;
      const act = { t: m.t };
      if (m.t === 'cell') { act.i = +m.i; if (!Number.isInteger(act.i)) return; }
      if (!E.act(E.indexOf(pid), act)) return;
    } else switch (m.t) {
      case 'addBot':
        if (host && !E && this.players.length < MAX_PLAYERS) {
          const used = this.players.map(x => x.name);
          this.players.push({ id: 'b' + this.nid++, name: BOT_NAMES.find(n => !used.includes(n)) || 'Robot ' + this.nid, kind: 'bot' });
        }
        break;
      case 'kick': {
        const k = this.players.find(x => x.id === m.id && x.id !== 'h');
        if (host && !E && k) {
          this.players = this.players.filter(x => x !== k);
          if (k.conn) { k.conn.send({ t: 'error', msg: "L'hôte t'a retiré du salon." }); setTimeout(() => k.conn.close(), 400); }
        }
        break;
      }
      case 'target': if (host && [50, 100, 150].includes(+m.v)) this.target = +m.v; break;
      case 'start':
        if (host && !E && this.players.length >= 2)
          this.engine = new Engine(this.players.map(x => ({ id: x.id, name: x.name, bot: x.kind === 'bot' })), this.target);
        break;
      case 'lobby': if (host && E) { this.engine = null; clearTimeout(this.timer); this.timer = null; } break;
      default: return;
    }
    this.broadcast();
  }

  // Les robots jouent un coup à la fois, avec un petit délai pour qu'on voie ce qu'ils font
  tickBots() {
    const E = this.engine;
    if (!E || this.timer) return;
    const s = E.s;
    if (s.phase === 'end' || s.phase === 'over') {
      s.players.forEach((q, i) => { if (q.bot && !q.ready && s.phase === 'end') E.act(i, { t: 'next' }); });
    }
    let actor = -1;
    if (s.phase === 'reveal') actor = s.players.findIndex(q => q.bot && E.upCount(q) < 2);
    else if (s.phase === 'play' && s.players[s.turn].bot) actor = s.turn;
    if (actor < 0) return;
    this.timer = setTimeout(() => {
      this.timer = null;
      if (this.closed || this.engine !== E) return;
      if (!E.act(actor, botMove(E, actor))) E.act(actor, { t: 'drawDeck' }) || E.act(actor, { t: 'cell', i: E.s.players[actor].grid.findIndex(c => !c.gone) });
      this.broadcast();
    }, s.phase === 'reveal' ? 200 : rand(650, 1100));
  }

  broadcast() {
    if (this.closed) return;
    this.tickBots();
    const E = this.engine;
    for (const p of this.players) {
      const msg = E ? { t: 'game', v: E.view(E.indexOf(p.id)) } : { t: 'lobby', v: this.lobbyView(p.id) };
      if (p.kind === 'local') onMessage(msg);
      else if (p.kind === 'remote' && p.conn && p.conn.open) p.conn.send(msg);
    }
  }

  send(m) { this.handle('h', m); }
  close() { this.closed = true; clearTimeout(this.timer); if (this.peer) this.peer.destroy(); }
}

// ---------- Invité ----------
class Guest {
  constructor(code) {
    this.closed = false;
    $app.innerHTML = `<section class="panel lobby center"><p class="wait"><span class="spinner"></span> Connexion au salon <b>${esc(code)}</b>…</p>
      <button class="ghost" id="btnBack">Annuler</button></section>`;
    on('btnBack', () => { history.replaceState(null, '', location.pathname); showMenu(); });
    setStatus('Connexion…');
    this.peer = new Peer();
    this.peer.on('open', () => {
      this.conn = this.peer.connect(PEER_PREFIX + code, { reliable: true });
      this.conn.on('open', () => { this.conn.send({ t: 'hello', name: myName }); setStatus(`Salon ${code}`); });
      this.conn.on('data', m => { if (!this.closed) onMessage(m); });
      this.conn.on('close', () => { if (!this.closed) { toast("L'hôte a fermé le salon."); setStatus('Déconnecté'); } });
    });
    this.peer.on('error', e => {
      if (this.closed) return;
      toast(e.type === 'peer-unavailable' ? 'Salon introuvable. Vérifie le code ou le lien.' : 'Erreur réseau : ' + e.type);
      if (e.type === 'peer-unavailable') showMenu();
    });
  }
  send(m) { if (this.conn && this.conn.open) this.conn.send(m); }
  close() { this.closed = true; this.peer.destroy(); }
}

function leave() { const s = session; session = null; if (s) s.close(); setStatus(''); }

document.getElementById('homeLink').onclick = () => { if (!session || confirm('Quitter la partie ?')) showMenu(); };
showMenu();
