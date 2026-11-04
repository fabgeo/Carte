// ===== Interface + modes solo / en ligne =====
const $app = document.getElementById('app');
const $status = document.getElementById('status');
const PEER_PREFIX = 'carte-jeu-fabgeo-';

const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
};
let roster = store.get('roster', null) || defaultRoster();
let myName = store.get('name', '');
let artMode = store.get('art', 'photo'); // 'photo' ou 'dessin'
const saveRoster = () => store.set('roster', roster);

let ctrl = null;      // contrôleur de partie en cours
let peer = null;

function toast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg; t.classList.remove('hidden');
  clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.add('hidden'), 2500);
}
function setStatus(s) { $status.textContent = s || ''; }

// ---------- Rendu d'une carte ----------
function cardHTML(c, o = {}) {
  const e = EFFECTS[c.effect] || EFFECTS.none;
  const h = hash(c.seed + c.name);
  const power = o.power ?? c.power;
  const changed = o.power != null && o.power !== c.power;
  return `<div class="card ${o.cls || ''}" ${c.uid ? `data-uid="${c.uid}"` : ''} style="--h:${h % 360}">
    <div class="art">
      <span class="emoji">${EMOJIS[h % EMOJIS.length]}</span>
      ${artMode === 'photo' ? `<img src="https://picsum.photos/seed/${encodeURIComponent(c.seed)}/260/180" alt="" loading="lazy" onerror="this.remove()">` : ''}
    </div>
    <div class="power ${changed ? 'changed' : ''}">${power}</div>
    <div class="cname">${esc(c.name)}</div>
    <div class="effect"><b>${e.icon} ${e.label}</b><small>${e.desc}</small></div>
  </div>`;
}
const backHTML = (cls = '') => `<div class="card back ${cls}"><span>🃏</span></div>`;

// ---------- Menu ----------
function showMenu() {
  leaveGame();
  const join = new URLSearchParams(location.search).get('join');
  $app.innerHTML = `
    <section class="panel menu">
      <p class="lead">Chaque joueur pose une carte, la plus forte gagne la manche. Attention aux effets !
      Premier à <b>5 points</b> gagne.</p>
      <label>Ton prénom <input id="name" maxlength="16" value="${esc(myName)}" placeholder="Ex : Bob"></label>
      ${join ? `
        <div class="joinbox">Tu as été invité dans la partie <b>${esc(join)}</b>.</div>
        <button class="big primary" id="btnJoin">🔗 Rejoindre la partie</button>
        <button class="link" id="btnCancelJoin">Annuler</button>
      ` : `
        <button class="big primary" id="btnSolo">🤖 Jouer en solo</button>
        <button class="big" id="btnHost">🌐 Créer une partie en ligne</button>
        <div class="row"><input id="code" placeholder="Code de partie" maxlength="8"><button id="btnCode">Rejoindre</button></div>
        <button class="big ghost" id="btnEdit">✏️ Créer / modifier les cartes (${roster.length})</button>
        <details class="rules"><summary>Règles & effets</summary>
          <ul>${EFFECT_KEYS.map(k => `<li><b>${EFFECTS[k].icon} ${EFFECTS[k].label}</b> — ${EFFECTS[k].desc}</li>`).join('')}</ul>
          <p>Chacun a 5 cartes en main et en repioche une après chaque manche. Si une main est vide, la partie s'arrête et le meilleur score gagne.</p>
        </details>
      `}
    </section>`;
  const nameOk = () => {
    myName = document.getElementById('name').value.trim() || 'Joueur';
    store.set('name', myName);
    return myName;
  };
  const on = (id, f) => { const el = document.getElementById(id); if (el) el.onclick = f; };
  on('btnSolo', () => { nameOk(); startSolo(); });
  on('btnHost', () => { nameOk(); startHost(); });
  on('btnEdit', showEditor);
  on('btnCode', () => { const c = document.getElementById('code').value.trim().toUpperCase(); if (c) { nameOk(); startGuest(c); } });
  on('btnJoin', () => { nameOk(); startGuest(join.toUpperCase()); });
  on('btnCancelJoin', () => { history.replaceState(null, '', location.pathname); showMenu(); });
}

// ---------- Éditeur de cartes ----------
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
        <button id="btnShuffle">🎲 Tout re-mélanger (effets, forces, images)</button>
        <button id="btnReset" class="danger">↺ Cartes par défaut</button>
        <button id="btnArt">${artMode === 'photo' ? '🎨 Images : photos' : '🎨 Images : dessins'}</button>
        <button id="btnBack" class="ghost">← Retour</button>
      </div>
      <p class="hint">Les cartes sont enregistrées dans ton navigateur. En ligne, ce sont les cartes de celui qui crée la partie qui sont utilisées.</p>
    </section>
    <section class="editor-grid">${roster.map(c => `
      <div class="edit-item" data-id="${c.id}">
        ${cardHTML(c)}
        <input data-f="name" value="${esc(c.name)}" maxlength="20">
        <div class="row">
          <input data-f="power" type="number" min="0" max="20" value="${c.power}" title="Force">
          <select data-f="effect">${EFFECT_KEYS.map(k => `<option value="${k}" ${k === c.effect ? 'selected' : ''}>${EFFECTS[k].icon} ${EFFECTS[k].label}</option>`).join('')}</select>
        </div>
        <div class="row"><button data-a="img" title="Nouvelle image">🖼️</button><button data-a="dice" title="Effet et force au hasard">🎲</button><button data-a="del" class="danger" title="Supprimer">🗑️</button></div>
      </div>`).join('')}
    </section>`;

  const add = (name, eff) => { if (name) roster.push(makeCard(name, eff || undefined)); };
  document.getElementById('btnAdd').onclick = () => {
    add(document.getElementById('newName').value.trim(), document.getElementById('newEffect').value);
    saveRoster(); showEditor(); document.getElementById('newName').focus();
  };
  document.getElementById('newName').onkeydown = e => { if (e.key === 'Enter') document.getElementById('btnAdd').click(); };
  document.getElementById('btnBulk').onclick = () => {
    const txt = prompt('Écris plusieurs noms séparés par des virgules ou des retours à la ligne :');
    if (!txt) return;
    txt.split(/[,\n;]/).map(s => s.trim()).filter(Boolean).forEach(n => add(n.slice(0, 20)));
    saveRoster(); showEditor();
  };
  document.getElementById('btnShuffle').onclick = () => {
    roster = roster.map(c => ({ ...makeCard(c.name), id: c.id })); saveRoster(); showEditor();
  };
  document.getElementById('btnReset').onclick = () => {
    if (confirm('Remplacer toutes tes cartes par les cartes par défaut ?')) { roster = defaultRoster(); saveRoster(); showEditor(); }
  };
  document.getElementById('btnBack').onclick = showMenu;
  document.getElementById('btnArt').onclick = () => { artMode = artMode === 'photo' ? 'dessin' : 'photo'; store.set('art', artMode); showEditor(); };

  $app.querySelectorAll('.edit-item').forEach(el => {
    const c = roster.find(x => x.id === el.dataset.id);
    const refresh = () => { saveRoster(); el.querySelector('.card').outerHTML = cardHTML(c); };
    el.querySelectorAll('[data-f]').forEach(inp => inp.onchange = () => {
      const f = inp.dataset.f;
      if (f === 'name') c.name = inp.value.trim().slice(0, 20) || c.name;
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

// ---------- Plateau ----------
function renderGame(v) {
  const L = v.last;
  const center = v.phase === 'choose'
    ? `<div class="arena">
         <div class="slot">${v.opp.hasPlayed ? backHTML('pop') : '<div class="empty">…</div>'}<span>${v.opp.hasPlayed ? 'Carte posée ✔' : 'Réfléchit…'}</span></div>
         <div class="vs">VS</div>
         <div class="slot">${v.me.played ? cardHTML(v.me.played, { cls: 'pop' }) : '<div class="empty">?</div>'}<span>${v.me.played ? 'En attente de l\'adversaire' : 'Choisis une carte'}</span></div>
       </div>`
    : `<div class="arena">
         <div class="slot ${L.winner === 'opp' ? 'win' : L.winner === 'me' ? 'lose' : ''}">${cardHTML(L.theirs, { power: L.theirPow, cls: 'flip' })}</div>
         <div class="vs">VS</div>
         <div class="slot ${L.winner === 'me' ? 'win' : L.winner === 'opp' ? 'lose' : ''}">${cardHTML(L.mine, { power: L.myPow, cls: 'flip' })}</div>
       </div>
       <div class="result ${L.winner}">${L.winner === 'me' ? `🎉 Tu gagnes la manche (+${L.points})` : L.winner === 'opp' ? `😬 ${esc(v.opp.name)} gagne la manche (+${L.points})` : '🤝 Égalité'}</div>
       <ul class="log">${L.log.map(l => `<li>${l}</li>`).join('')}</ul>
       ${v.phase === 'over' ? `
         <div class="over">${v.over.winner === 'me' ? '🏆 VICTOIRE !' : v.over.winner === 'opp' ? '💥 Défaite…' : '🤝 Match nul'}</div>
         <div class="row center"><button class="big primary" id="btnAgain">🔁 Rejouer</button><button class="big ghost" id="btnQuit">Menu</button></div>`
       : `<div class="row center"><button class="big primary" id="btnNext" ${v.me.ready ? 'disabled' : ''}>${v.me.ready ? 'En attente de l\'adversaire…' : 'Manche suivante →'}</button></div>`}`;

  $app.innerHTML = `
    <section class="board">
      <div class="player opp">
        <div class="pinfo"><b>${esc(v.opp.name)}</b> <span class="score">${v.opp.score} / ${v.target}</span></div>
        <div class="minihand">${Array.from({ length: v.opp.handCount }, () => backHTML('mini')).join('')}</div>
      </div>
      <div class="middle">
        <div class="roundinfo">Manche ${v.round} · Pioche : ${v.deckCount} cartes</div>
        ${center}
      </div>
      <div class="player me">
        <div class="pinfo"><b>${esc(v.me.name)} (toi)</b> <span class="score">${v.me.score} / ${v.target}</span></div>
        <div class="hand ${v.phase === 'choose' && !v.me.played ? 'playable' : ''}">${v.me.hand.map(c => cardHTML(c)).join('')}</div>
      </div>
      <button class="link quit" id="btnLeave">Quitter la partie</button>
    </section>`;

  if (v.phase === 'choose' && !v.me.played)
    $app.querySelectorAll('.hand .card').forEach(el => el.onclick = () => ctrl.play(el.dataset.uid));
  const on = (id, f) => { const el = document.getElementById(id); if (el) el.onclick = f; };
  on('btnNext', () => ctrl.next());
  on('btnAgain', () => ctrl.again());
  on('btnQuit', showMenu);
  on('btnLeave', () => { if (confirm('Quitter la partie ?')) showMenu(); });
}

// ---------- Mode solo ----------
function startSolo() {
  setStatus('Mode solo');
  let eng, aiTimer = null;
  const update = () => {
    const ai = eng.s.players[1];
    if (eng.s.phase === 'choose' && !ai.played && !aiTimer) {
      const e = eng;
      aiTimer = setTimeout(() => { aiTimer = null; if (ctrl && e === eng) { eng.play(1, aiPick(ai.hand).uid); update(); } }, rand(500, 1300));
    }
    if (eng.s.phase === 'reveal' && !ai.ready) eng.next(1);
    renderGame(eng.view(0));
  };
  const start = () => { clearTimeout(aiTimer); aiTimer = null; eng = new Engine(roster, [myName, 'Robot 🤖']); update(); };
  ctrl = { play: uid => { eng.play(0, uid); update(); }, next: () => { eng.next(0); update(); }, again: start, close() { clearTimeout(aiTimer); } };
  start();
}

// ---------- Mode en ligne (PeerJS, pair-à-pair) ----------
function newCode() { const A = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; return Array.from({ length: 5 }, () => A[rand(0, A.length - 1)]).join(''); }

function needPeer() {
  if (typeof Peer === 'undefined') { toast('Impossible de charger le module en ligne (connexion internet ?)'); return false; }
  return true;
}

function startHost() {
  if (!needPeer()) return;
  const code = newCode();
  const link = `${location.origin}${location.pathname}?join=${code}`;
  $app.innerHTML = `<section class="panel lobby">
      <h2>Partie en ligne</h2>
      <p>Envoie ce lien à ton adversaire :</p>
      <div class="row"><input id="link" readonly value="${esc(link)}"><button id="btnCopy" class="primary">Copier</button></div>
      <p>ou donne-lui le code : <span class="code">${code}</span></p>
      <p class="wait"><span class="spinner"></span> En attente d'un adversaire…</p>
      <button class="ghost" id="btnBack">Annuler</button>
    </section>`;
  document.getElementById('btnCopy').onclick = () => { navigator.clipboard?.writeText(link).then(() => toast('Lien copié !'), () => toast('Copie impossible, sélectionne le lien')); };
  document.getElementById('btnBack').onclick = showMenu;
  setStatus('Connexion au serveur…');

  peer = new Peer(PEER_PREFIX + code);
  let eng = null, conn = null;
  const push = () => { renderGame(eng.view(0)); conn?.open && conn.send({ t: 'state', v: eng.view(1) }); };
  const start = guestName => { eng = new Engine(roster, [myName, guestName]); push(); };

  peer.on('open', () => setStatus(`Partie ${code} · en attente`));
  peer.on('error', e => {
    if (e.type === 'unavailable-id') { peer.destroy(); return startHost(); }
    toast('Erreur réseau : ' + e.type); setStatus('Erreur réseau');
  });
  peer.on('connection', c => {
    if (conn && conn.open) { c.on('open', () => { c.send({ t: 'full' }); setTimeout(() => c.close(), 500); }); return; }
    conn = c;
    c.on('data', m => {
      if (m.t === 'hello') { setStatus(`En ligne · ${code}`); toast(`${m.name} a rejoint la partie !`); start(String(m.name || 'Invité').slice(0, 16)); }
      if (!eng) return;
      if (m.t === 'play') eng.play(1, m.uid);
      if (m.t === 'next') eng.next(1);
      if (m.t === 'again') return start(eng.s.players[1].name);
      push();
    });
    c.on('close', () => { if (ctrl) { toast('Ton adversaire est parti.'); setStatus('Adversaire déconnecté'); } });
  });
  ctrl = {
    play: uid => { if (eng) { eng.play(0, uid); push(); } },
    next: () => { if (eng) { eng.next(0); push(); } },
    again: () => start(eng.s.players[1].name),
    close() { peer?.destroy(); },
  };
}

function startGuest(code) {
  if (!needPeer()) return;
  $app.innerHTML = `<section class="panel lobby"><p class="wait"><span class="spinner"></span> Connexion à la partie <b>${esc(code)}</b>…</p>
    <button class="ghost" id="btnBack">Annuler</button></section>`;
  document.getElementById('btnBack').onclick = () => { history.replaceState(null, '', location.pathname); showMenu(); };
  setStatus('Connexion…');
  peer = new Peer();
  let conn = null;
  const fail = msg => { toast(msg); setStatus(''); };
  peer.on('open', () => {
    conn = peer.connect(PEER_PREFIX + code, { reliable: true });
    conn.on('open', () => { conn.send({ t: 'hello', name: myName }); setStatus(`En ligne · ${code}`); });
    conn.on('data', m => {
      if (m.t === 'state') renderGame(m.v);
      if (m.t === 'full') fail('Cette partie est déjà complète.');
    });
    conn.on('close', () => { if (ctrl) { toast("L'hôte a quitté la partie."); setStatus('Hôte déconnecté'); } });
  });
  peer.on('error', e => fail(e.type === 'peer-unavailable' ? 'Partie introuvable. Vérifie le code.' : 'Erreur réseau : ' + e.type));
  const send = m => conn?.open && conn.send(m);
  ctrl = {
    play: uid => send({ t: 'play', uid }),
    next: () => send({ t: 'next' }),
    again: () => send({ t: 'again' }),
    close() { peer?.destroy(); },
  };
}

function leaveGame() {
  const c = ctrl; ctrl = null;
  c?.close(); peer = null; setStatus('');
}

document.getElementById('homeLink').onclick = () => { if (!ctrl || confirm('Quitter la partie ?')) showMenu(); };
showMenu();
