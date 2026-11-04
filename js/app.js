// ===== Interface + salon (solo ou en ligne) =====
const $app = document.getElementById('app');
const $status = document.getElementById('status');
const PEER_PREFIX = 'carte-jeu-fabgeo-';
const MAX_PLAYERS = 8;

const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
};
let roster = (store.get('roster', null) || defaultRoster()).map(sanitizeCard).filter(Boolean);
if (roster.length < 2) roster = defaultRoster();
let myName = store.get('name', '');
let artMode = store.get('art', 'photo'); // 'photo' ou 'dessin'
const saveRoster = () => store.set('roster', roster);

let session = null; // Room (hôte) ou Guest (invité)

function toast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg; t.classList.remove('hidden');
  clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.add('hidden'), 2800);
}
function setStatus(s) { $status.textContent = s || ''; }
const on = (id, f) => { const el = document.getElementById(id); if (el) el.onclick = f; };

// ---------- Rendu d'une carte ----------
function cardHTML(c, o = {}) {
  const e = EFFECTS[c.effect] || EFFECTS.none;
  const h = hash(c.seed + c.name);
  const [emoji, kw] = ANIMALS[hash(c.seed) % ANIMALS.length];
  const power = o.power ?? c.power;
  const changed = o.power != null && o.power !== c.power;
  return `<div class="card ${o.cls || ''}" ${c.uid ? `data-uid="${c.uid}"` : ''} style="--h:${h % 360}">
    <div class="art">
      <span class="emoji">${emoji}</span>
      ${artMode === 'photo' ? `<img src="https://loremflickr.com/320/220/${kw}?lock=${hash(c.seed) % 9000 + 1}" alt="" loading="lazy" onerror="this.remove()">` : ''}
    </div>
    <div class="power ${changed ? 'changed' : ''}">${power}</div>
    <div class="cname">${esc(c.name)}</div>
    <div class="effect"><b>${e.icon} ${e.label}</b><small>${e.desc}</small></div>
  </div>`;
}
const backHTML = (cls = '') => `<div class="card back ${cls}"><span>🃏</span></div>`;

// ---------- Menu ----------
function showMenu() {
  leave();
  const join = new URLSearchParams(location.search).get('join');
  $app.innerHTML = `
    <section class="panel menu">
      <p class="lead">De 2 à 8 joueurs. Chacun pose une carte en même temps, la plus forte gagne la manche.
      Attention aux effets ! Quand tout le monde a vidé sa main, chacun reprend 5 cartes.</p>
      <label>Ton prénom <input id="name" maxlength="16" value="${esc(myName)}" placeholder="Ex : Bob"></label>
      ${join ? `
        <div class="joinbox">Tu as été invité dans le salon <b>${esc(join)}</b>.</div>
        <button class="big primary" id="btnJoin">🔗 Rejoindre le salon</button>
        <button class="link" id="btnCancelJoin">Annuler</button>
      ` : `
        <button class="big primary" id="btnHost">🌐 Créer un salon en ligne</button>
        <div class="row"><input id="code" placeholder="Code du salon" maxlength="8"><button id="btnCode">Rejoindre</button></div>
        <button class="big" id="btnSolo">🤖 Jouer en solo (contre des robots)</button>
        <button class="big ghost" id="btnEdit">✏️ Mes cartes (${roster.length})</button>
        <details class="rules"><summary>Règles & effets</summary>
          <p>Chaque manche, tout le monde pose une carte face cachée, puis on les retourne : la plus forte (après les effets) gagne 1 point.
          En cas d'égalité en tête, personne ne marque. On joue toute sa main ; ensuite chacun reprend 5 nouvelles cartes.
          Le premier à atteindre le score choisi (5 par défaut) gagne.</p>
          <ul>${EFFECT_KEYS.map(k => `<li><b>${EFFECTS[k].icon} ${EFFECTS[k].label}</b> — ${EFFECTS[k].desc}</li>`).join('')}</ul>
        </details>
      `}
    </section>`;
  const nameOk = () => {
    myName = cleanName(document.getElementById('name').value, 16) || 'Joueur';
    store.set('name', myName);
  };
  on('btnSolo', () => { nameOk(); session = new Room(false); });
  on('btnHost', () => { nameOk(); if (needPeer()) session = new Room(true); });
  on('btnEdit', showEditor);
  on('btnCode', () => { const c = document.getElementById('code').value.trim().toUpperCase(); if (c && needPeer()) { nameOk(); session = new Guest(c); } });
  on('btnJoin', () => { nameOk(); if (needPeer()) session = new Guest(join.toUpperCase()); });
  on('btnCancelJoin', () => { history.replaceState(null, '', location.pathname); showMenu(); });
}

function needPeer() {
  if (typeof Peer === 'undefined') { toast('Impossible de charger le module en ligne (connexion internet ?)'); return false; }
  return true;
}

// ---------- Éditeur de cartes (cartes perso, utilisées en solo et proposables en ligne) ----------
function showEditor() {
  $app.innerHTML = `
    <section class="panel">
      <div class="row wrap">
        <input id="newName" placeholder="Nom de la carte (ex : Bob)" maxlength="20">
        <select id="newEffect"><option value="">Effet aléatoire</option>${EFFECT_KEYS.map(k => `<option value="${k}">${EFFECTS[k].icon} ${EFFECTS[k].label}</option>`).join('')}</select>
        <button class="primary" id="btnAdd">➕ Ajouter</button>
      </div>
      <div class="row wrap">
        <button id="btnBulk">📋 Ajouter plusieurs noms</button>
        <button id="btnShuffle">🎲 Tout re-mélanger</button>
        <button id="btnArt">${artMode === 'photo' ? '🎨 Images : photos d\'animaux' : '🎨 Images : dessins d\'animaux'}</button>
        <button id="btnReset" class="danger">↺ Cartes par défaut</button>
        <button id="btnBack" class="ghost">← Retour</button>
      </div>
      <p class="hint">Tes cartes sont enregistrées dans ton navigateur. Dans un salon, le bouton « Proposer mes cartes » les ajoute à la partie.</p>
    </section>
    <section class="editor-grid">${roster.map(c => `
      <div class="edit-item" data-id="${c.id}">
        ${cardHTML(c)}
        <input data-f="name" value="${esc(c.name)}" maxlength="20">
        <div class="row">
          <input data-f="power" type="number" min="0" max="20" value="${c.power}" title="Force">
          <select data-f="effect">${EFFECT_KEYS.map(k => `<option value="${k}" ${k === c.effect ? 'selected' : ''}>${EFFECTS[k].icon} ${EFFECTS[k].label}</option>`).join('')}</select>
        </div>
        <div class="row"><button data-a="img" title="Nouvel animal">🐾</button><button data-a="dice" title="Effet et force au hasard">🎲</button><button data-a="del" class="danger" title="Supprimer">🗑️</button></div>
      </div>`).join('')}
    </section>`;

  const add = (name, eff) => { name = cleanName(name); if (name) roster.push(makeCard(name, eff || undefined)); };
  on('btnAdd', () => {
    add(document.getElementById('newName').value, document.getElementById('newEffect').value);
    saveRoster(); showEditor(); document.getElementById('newName').focus();
  });
  document.getElementById('newName').onkeydown = e => { if (e.key === 'Enter') document.getElementById('btnAdd').click(); };
  on('btnBulk', () => {
    const txt = prompt('Écris plusieurs noms séparés par des virgules ou des retours à la ligne :');
    if (!txt) return;
    txt.split(/[,\n;]/).forEach(n => add(n));
    saveRoster(); showEditor();
  });
  on('btnShuffle', () => { roster = roster.map(c => ({ ...makeCard(c.name), id: c.id })); saveRoster(); showEditor(); });
  on('btnArt', () => { artMode = artMode === 'photo' ? 'dessin' : 'photo'; store.set('art', artMode); showEditor(); });
  on('btnReset', () => { if (confirm('Remplacer toutes tes cartes par les cartes par défaut ?')) { roster = defaultRoster(); saveRoster(); showEditor(); } });
  on('btnBack', showMenu);

  $app.querySelectorAll('.edit-item').forEach(el => {
    const c = roster.find(x => x.id === el.dataset.id);
    const refresh = () => { saveRoster(); el.querySelector('.card').outerHTML = cardHTML(c); };
    el.querySelectorAll('[data-f]').forEach(inp => inp.onchange = () => {
      const f = inp.dataset.f;
      if (f === 'name') c.name = cleanName(inp.value) || c.name;
      if (f === 'power') c.power = Math.max(0, Math.min(20, parseInt(inp.value) || 0));
      if (f === 'effect') { c.effect = inp.value; c.power = randomPowerFor(c.effect); el.querySelector('[data-f=power]').value = c.power; }
      refresh();
    });
    el.querySelector('[data-a=img]').onclick = () => { c.seed = randomSeed(); refresh(); };
    el.querySelector('[data-a=dice]').onclick = () => {
      const n = makeCard(c.name); c.effect = n.effect; c.power = n.power;
      el.querySelector('[data-f=power]').value = c.power; el.querySelector('[data-f=effect]').value = c.effect; refresh();
    };
    el.querySelector('[data-a=del]').onclick = () => {
      if (roster.length <= 2) return toast('Il faut au moins 2 cartes.');
      roster = roster.filter(x => x !== c); saveRoster(); el.remove();
    };
  });
}

// ---------- Messages reçus (hôte local ou réseau) ----------
function onMessage(m) {
  if (m.t === 'lobby') renderLobby(m.v);
  else if (m.t === 'game') renderGame(m.v);
  else if (m.t === 'error') { toast(m.msg); showMenu(); }
}
const send = m => session && session.send(m);

// ---------- Salon ----------
function renderLobby(v) {
  // garder ce qui est en train d'être tapé
  const prev = document.getElementById('nameInput');
  const typed = prev ? prev.value : '', hadFocus = prev && document.activeElement === prev;
  const link = v.code ? `${location.origin}${location.pathname}?join=${v.code}` : '';
  setStatus(v.online ? (v.code ? `Salon ${v.code}` : 'Connexion…') : 'Mode solo');

  $app.innerHTML = `
    <section class="panel lobby">
      ${v.online ? `
        <h2>Salon ${v.code ? `<span class="code">${v.code}</span>` : '<span class="spinner"></span>'}</h2>
        ${v.code ? `<div class="row"><input id="link" readonly value="${esc(link)}"><button id="btnCopy" class="primary">Copier le lien</button></div>
        <p class="hint">Envoie ce lien à tes amis (ou donne-leur le code).</p>` : ''}
      ` : `<h2>Partie solo</h2><p class="hint">Ajoute des robots pour tester à plusieurs.</p>`}
      <div class="cols">
        <div>
          <h3>Joueurs (${v.players.length}/${MAX_PLAYERS})</h3>
          <ul class="plist">${v.players.map((p, i) => `
            <li>${i === 0 ? '👑' : p.bot ? '🤖' : '🙂'} <b>${esc(p.name)}</b>${p.id === v.you ? ' <small>(toi)</small>' : ''}
              ${v.host && i > 0 ? `<button class="mini danger" data-kick="${p.id}" title="Retirer">✕</button>` : ''}</li>`).join('')}
          </ul>
          ${v.host && v.players.length < MAX_PLAYERS ? `<button id="btnBot">➕ Ajouter un robot</button>` : ''}
        </div>
        <div>
          <h3>Personnages proposés (${v.names.length})</h3>
          <div class="row"><input id="nameInput" maxlength="20" placeholder="Propose un nom (ex : Bob)"><button id="btnPropose" class="primary">Proposer</button></div>
          <div class="row wrap"><button id="btnMine">📥 Proposer mes cartes (${roster.length})</button></div>
          <div class="chips">${v.names.map(n => `
            <span class="chip">${esc(n.name)} <small>· ${esc(n.by)}</small>
              ${v.host || n.byId === v.you ? `<button class="x" data-del="${n.id}" title="Retirer">✕</button>` : ''}</span>`).join('') || '<span class="hint">Aucun nom pour l\'instant…</span>'}
          </div>
          <p class="hint">Les noms tapés ici reçoivent un effet, une force et un animal au hasard au lancement. S'il y a moins de 6 noms, des personnages par défaut complètent le paquet.</p>
        </div>
      </div>
      ${v.host ? `
        <div class="row center wrap start">
          <label>Points pour gagner
            <select id="target">${[3, 5, 7, 10].map(n => `<option ${n === v.target ? 'selected' : ''}>${n}</option>`).join('')}</select>
          </label>
          <button class="big primary" id="btnStart" ${v.players.length < 2 ? 'disabled' : ''}>▶️ Lancer la partie</button>
        </div>
        ${v.players.length < 2 ? '<p class="hint center">Il faut au moins 2 joueurs (ajoute un robot pour tester).</p>' : ''}
      ` : `<p class="wait center"><span class="spinner"></span> En attente que l'hôte lance la partie… (${v.target} points pour gagner)</p>`}
      <div class="center"><button class="link" id="btnLeave">Quitter le salon</button></div>
    </section>`;

  const inp = document.getElementById('nameInput');
  inp.value = typed; if (hadFocus) inp.focus();
  const propose = () => {
    const names = inp.value.split(/[,;]/).map(s => cleanName(s)).filter(Boolean);
    names.forEach(name => send({ t: 'addName', name }));
    inp.value = ''; inp.focus();
  };
  on('btnPropose', propose);
  inp.onkeydown = e => { if (e.key === 'Enter') propose(); };
  on('btnMine', () => roster.forEach(c => send({ t: 'addName', name: c.name, card: c })));
  on('btnBot', () => send({ t: 'addBot' }));
  on('btnStart', () => send({ t: 'start' }));
  on('btnCopy', () => navigator.clipboard?.writeText(link).then(() => toast('Lien copié !'), () => toast('Sélectionne le lien pour le copier')));
  on('btnLeave', () => { if (confirm('Quitter le salon ?')) showMenu(); });
  const t = document.getElementById('target'); if (t) t.onchange = () => send({ t: 'target', v: +t.value });
  $app.querySelectorAll('[data-kick]').forEach(b => b.onclick = () => send({ t: 'kick', id: b.dataset.kick }));
  $app.querySelectorAll('[data-del]').forEach(b => b.onclick = () => send({ t: 'delName', id: b.dataset.del }));
}

// ---------- Plateau ----------
function renderGame(v) {
  const P = v.players, L = v.last, many = P.length > 3 ? 'many' : '';
  const max = Math.max(...P.map(p => p.score));

  const scoreboard = `<div class="scores">${P.map((p, i) => {
    let st = '';
    if (v.phase === 'choose') st = p.hasPlayed ? '✔' : '⏳';
    else if (v.phase === 'reveal') st = p.ready ? '✔' : '…';
    const gain = v.phase !== 'choose' && L ? L.gains[i] : 0;
    return `<div class="srow ${i === v.me ? 'me' : ''} ${p.score === max && max > 0 ? 'lead' : ''}">
      <span class="sname">${p.score === max && max > 0 ? '👑 ' : ''}${esc(p.name)}${i === v.me ? ' (toi)' : ''}</span>
      <span class="bar"><i style="width:${Math.min(100, p.score / v.target * 100)}%"></i></span>
      <span class="spts">${p.score}${gain ? `<em class="${gain > 0 ? 'up' : 'down'}">${gain > 0 ? '+' : ''}${gain}</em>` : ''}</span>
      <span class="sst" title="${p.handCount} carte(s) en main">${st} 🂠${p.handCount}</span>
    </div>`;
  }).join('')}</div>`;

  let center;
  if (v.phase === 'choose') {
    center = `<div class="arena ${many}">${P.map((p, i) => `
      <div class="slot">
        ${i === v.me ? (v.played ? cardHTML(v.played, { cls: 'pop' }) : '<div class="empty">?</div>') : (p.hasPlayed ? backHTML('pop') : '<div class="empty">…</div>')}
        <span class="who">${esc(p.name)}</span>
      </div>`).join('')}</div>
      <p class="hint center">${v.played ? 'En attente des autres joueurs…' : 'Choisis une carte dans ta main 👇'}</p>`;
  } else {
    const winTxt = L.winner < 0 ? '🤝 Personne ne gagne la manche'
      : L.winner === v.me ? `🎉 Tu gagnes la manche !` : `${esc(P[L.winner].name)} gagne la manche`;
    center = `<div class="arena ${many}">${L.plays.map(x => `
      <div class="slot ${x.i === L.winner ? 'win' : L.winner >= 0 ? 'lose' : ''}">
        ${cardHTML(x.card, { power: x.pow, cls: 'flip' })}
        <span class="who">${esc(P[x.i].name)}${x.i === v.me ? ' (toi)' : ''}</span>
      </div>`).join('')}</div>
      <div class="result ${L.winner === v.me ? 'me' : L.winner >= 0 ? 'opp' : ''}">${winTxt}</div>
      <ul class="log">${L.log.map(l => `<li>${l}</li>`).join('')}</ul>
      ${v.phase === 'over' ? (() => {
        const rank = P.map((p, i) => ({ ...p, i })).sort((a, b) => b.score - a.score);
        const W = v.over.winners, title = W.length > 1
          ? `🤝 Égalité : ${W.map(i => esc(P[i].name)).join(', ')} !`
          : W[0] === v.me ? '🏆 TU AS GAGNÉ !' : `🏆 ${esc(P[W[0]].name)} gagne la partie !`;
        return `<div class="over">${title}</div>
          <ol class="ranking">${rank.map(p => `<li><b>${esc(p.name)}</b> — ${p.score} pt${p.score > 1 ? 's' : ''}</li>`).join('')}</ol>
          <div class="row center wrap">${v.me === 0 ? `<button class="big primary" id="btnLobby">🔁 Retour au salon</button>` : `<span class="hint">L'hôte peut relancer une partie.</span>`}
          <button class="big ghost" id="btnQuit">Quitter</button></div>`;
      })() : `<div class="row center"><button class="big primary" id="btnNext" ${v.ready ? 'disabled' : ''}>${v.ready ? 'En attente des autres…' : 'Manche suivante →'}</button></div>`}`;
  }

  const handInfo = v.phase === 'choose' && v.hand.length === 5 && v.round > 1 && !v.played ? '🆕 Nouvelle main de 5 cartes !'
    : `${v.hand.length} carte${v.hand.length > 1 ? 's' : ''} en main — on reprend 5 cartes quand tout le monde a tout joué`;

  $app.innerHTML = `
    <section class="board">
      <div class="top">
        <div class="roundinfo">Manche ${v.round} · Main n°${v.handNo} · Premier à ${v.target} points</div>
        ${scoreboard}
      </div>
      <div class="middle">${center}</div>
      <div class="player me">
        <div class="pinfo"><b>Ta main</b> <span class="hint">${handInfo}</span></div>
        ${v.bonus ? `<div class="bonus">🦥 Ta prochaine carte aura +${v.bonus} !</div>` : ''}
        <div class="hand ${v.phase === 'choose' && !v.played ? 'playable' : ''}">${v.hand.map(c => cardHTML(c)).join('') || '<span class="hint">Main vide — attends les autres.</span>'}</div>
      </div>
      <button class="link quit" id="btnLeave">Quitter la partie</button>
    </section>`;

  if (v.phase === 'choose' && !v.played)
    $app.querySelectorAll('.hand .card').forEach(el => el.onclick = () => send({ t: 'play', uid: el.dataset.uid }));
  on('btnNext', () => send({ t: 'next' }));
  on('btnLobby', () => send({ t: 'lobby' }));
  on('btnQuit', showMenu);
  on('btnLeave', () => { if (confirm('Quitter la partie ?')) showMenu(); });
}

// ---------- Hôte : gère le salon, la partie, les robots et les connexions ----------
function newCode() { const A = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; return Array.from({ length: 5 }, () => A[rand(0, A.length - 1)]).join(''); }

class Room {
  constructor(online) {
    this.online = online; this.code = null; this.peer = null;
    this.players = [{ id: 'h', name: myName, kind: 'local' }];
    this.names = []; this.target = 5; this.engine = null; this.timers = {}; this.nid = 1; this.closed = false;
    if (online) this.openPeer();
    else {
      this.handle('h', { t: 'addBot' }); this.handle('h', { t: 'addBot' });
      roster.forEach(c => this.handle('h', { t: 'addName', name: c.name, card: c }));
    }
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
          const name = cleanName(m.name, 16) || 'Invité';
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
    if (this.engine) {
      // un robot prend sa place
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
      names: this.names.map(({ id, name, by, byId }) => ({ id, name, by, byId })),
    };
  }

  handle(pid, m) {
    const p = this.players.find(x => x.id === pid);
    if (!p) return;
    const host = pid === 'h', E = this.engine;
    switch (m.t) {
      case 'addName': {
        if (E || this.names.length >= 200) break;
        const name = cleanName(m.name);
        if (!name || this.names.some(n => n.byId === pid && n.name === name)) break;
        this.names.push({ id: 'n' + this.nid++, name, by: p.name, byId: pid, card: m.card ? sanitizeCard({ ...m.card, name }) : null });
        break;
      }
      case 'delName': this.names = this.names.filter(n => !(n.id === m.id && (host || n.byId === pid))); break;
      case 'addBot':
        if (host && !E && this.players.length < MAX_PLAYERS) {
          const used = this.players.map(x => x.name);
          const name = BOT_NAMES.find(n => !used.includes(n)) || 'Robot ' + this.nid;
          this.players.push({ id: 'b' + this.nid++, name, kind: 'bot' });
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
      case 'target': if (host && [3, 5, 7, 10].includes(+m.v)) this.target = +m.v; break;
      case 'start': if (host && !E && this.players.length >= 2) this.start(); break;
      case 'play': if (E) E.play(E.indexOf(pid), m.uid); break;
      case 'next': if (E) E.next(E.indexOf(pid)); break;
      case 'lobby': if (host && E) this.engine = null; break;
      default: return;
    }
    this.broadcast();
  }

  start() {
    const cards = this.names.map(n => n.card ? { ...n.card } : makeCard(n.name));
    const extra = shuffle(defaultRoster()).filter(d => !cards.some(c => c.name === d.name));
    while (cards.length < 6 && extra.length) cards.push(extra.pop());
    this.engine = new Engine(cards, this.players.map(p => ({ id: p.id, name: p.name, bot: p.kind === 'bot' })), this.target);
    this.timers = {};
  }

  tickBots() {
    const E = this.engine;
    if (!E) return;
    const s = E.s;
    // en fin de manche, les robots sont prêts tout de suite
    if (s.phase === 'reveal') s.players.forEach((q, i) => { if (q.bot && !q.ready && s.phase === 'reveal') E.next(i); });
    if (s.phase === 'choose') s.players.forEach((q, i) => {
      const key = s.round + ':' + i;
      if (!q.bot || q.played || this.timers[key]) return;
      this.timers[key] = setTimeout(() => {
        if (this.closed || this.engine !== E || s.phase !== 'choose' || q.played || !q.hand.length) return;
        E.play(i, aiPick(q.hand).uid);
        this.broadcast();
      }, rand(500, 1600));
    });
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
  close() {
    this.closed = true;
    Object.values(this.timers).forEach(clearTimeout);
    if (this.peer) this.peer.destroy();
  }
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

function leave() {
  const s = session; session = null;
  if (s) s.close();
  setStatus('');
}

document.getElementById('homeLink').onclick = () => { if (!session || confirm('Quitter la partie ?')) showMenu(); };
showMenu();
