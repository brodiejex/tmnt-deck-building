// TMNT Deck-Building — the game screens and online rooms.
// The board only ever draws from a player's view (TMNT.viewFor: what that player
// is allowed to see) and changes the game by sending actions.
//   local: a test game, every seat on this screen.
//   host:  this browser holds the game and runs the rules for everyone.
//   guest: this browser shows the view the host sends and sends actions back.
//   remote: a second tab on the host's computer showing one Remote seat's view
//           (shared in Google Meet), with every choice numbered. It talks to the
//           host's tab through a BroadcastChannel, not over the internet.

(function () {
  'use strict';
  const { CARDS, CHARS } = TMNT;
  const app = document.getElementById('app');
  const modalEl = document.getElementById('modal');
  const GAME_NIGHT = 'https://brodiegames.netlify.app/';

  const ui = {
    screen: 'title',     // 'title' | 'setup' | 'hostStart' | 'join' | 'joining' | 'lobby' | 'game' | 'remoteWait'
    mode: 'local',        // 'local' | 'host' | 'guest' | 'remote'
    state: null,          // the full game (local and host only)
    guestView: null,      // the view the host last sent (guest only)
    mySeat: 0,            // this browser's seat in online play
    lobby: [],
    settings: { charMode: 'choose', bosses: 11 },
    roomCode: '',
    net: null,
    lastJoin: null,
    defTimer: null, defPending: null, defDeadline: 0,
    viewSeat: null,       // null = follow whoever has to act
    picked: [],           // cards/options chosen so far in a multi-pick question
    pickedFor: null,      // which question `picked` belongs to
    modal: null,          // { type: 'tokens' | 'player' | 'destroyed' | 'log' | 'menu', ... }
    tokens: {},
    error: '',
    remoteName: '',       // remote tab: whose screen this is
    remoteNote: '',       // remote tab: message shown while waiting
    numbered: [],         // remote tab: what each number does, in order
    typed: '',            // remote tab: digits typed so far
    attackSeen: new Set(), // Boss attack pop-ups already shown (one per turn)
    coverCards: true,     // one device: hide each player's cards until they tap
    revealedSeat: null,   // one device: whose cards are showing now
    powerOpen: false,     // which Power breakdown is open ('box' | 'bar'), or false
  };
  // Remote screens on this computer talk to the host's tab through this.
  const remoteChan = 'BroadcastChannel' in window ? new BroadcastChannel('tmntdb-remote') : null;
  const isRemoteSeat = (i) => !!(ui.lobby[i] && ui.lobby[i].isRemote);

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const charColor = (c) => (CHARS[c] ? CHARS[c].color : '#6bd16b');
  const charCardId = (c) => 'char-' + c;

  // ---------- Seats ----------
  function actingSeat(s) {
    if (s.pending) {
      const pr = s.pending.prompts.find((x) => !(x.id in s.pending.answers));
      if (pr) return pr.player;
    }
    return s.turn;
  }
  function seat() {
    if (ui.mode === 'local') return ui.viewSeat ?? actingSeat(ui.state);
    return ui.mySeat;
  }
  function currentView() {
    if (ui.mode === 'guest' || ui.mode === 'remote') return ui.guestView;
    return TMNT.viewFor(ui.state, seat());
  }

  function act(action) {
    if (action.type === 'endTurn') ui.powerOpen = false;
    ui.picked = [];
    ui.pickedFor = null;
    ui.error = '';
    if (ui.mode === 'guest') {
      if (ui.net) ui.net.send({ t: 'action', action });
      return;
    }
    if (ui.mode === 'remote') {
      if (remoteChan) remoteChan.postMessage({ t: 'raction', name: ui.remoteName, action });
      return;
    }
    try {
      TMNT.applyAction(ui.state, seat(), action);
    } catch (e) {
      ui.error = e.message;
    }
    if (ui.mode === 'host') hostTick(); else render();
  }

  // ---------- Card pictures ----------
  // A card picture. opts: { uid, act, cls, badge, label, off }
  function card(id, opts = {}) {
    const c = CARDS[id] || CHARS[zoomId(id)] || { name: id };
    const actAttr = opts.act ? `data-act="${opts.act}" role="button" tabindex="0"` : '';
    return `<div class="card ${opts.cls || ''} ${opts.act && !opts.off ? 'can-act' : ''} ${opts.off ? 'off' : ''}"
      data-zoom="${esc(zoomId(id))}" ${actAttr} ${opts.uid ? `data-uid="${opts.uid}"` : ''} ${opts.value ? `data-value="${esc(opts.value)}"` : ''}>
      <img src="img/thumbs/${esc(zoomId(id))}.jpg" alt="${esc(c.name)}" draggable="false" loading="lazy">
      ${opts.badge || ''}
    </div>`;
  }
  // Characters are stored by their Character id; their pictures by their image id.
  function zoomId(id) {
    if (id.startsWith('char-')) return id.slice(5);
    return id;
  }

  // ---------- Title ----------
  function renderTitle() {
    app.innerHTML = `
      <section class="title">
        <img class="title-art" src="img/thumbs/turtle-power.jpg" alt="">
        <h1 class="logo">TMNT<br><span>Deck-Building</span></h1>
        <p class="tagline">Build your deck, team up, and take down Shredder.</p>
        ${ui.error ? `<p class="error">${esc(ui.error)}</p>` : ''}
        <div class="stack">
          ${resumeHtml()}
          <button class="primary big" data-act="toHost">Host a room</button>
          <button class="primary big" data-act="toJoin">Join a room</button>
          <button class="primary big" data-act="toSetup">Play on one device <span class="small">(pass it around)</span></button>
        </div>
        <p class="small links">
          <a href="${GAME_NIGHT}">← Game Night</a>
        </p>
        <!-- Builder tools, not linked for players: debug.html (test table), tests/tests.html (rules checks). -->
      </section>`;
  }

  // Ways back into a game that was interrupted.
  function resumeHtml() {
    const saved = store.get('tmnt.hostSave');
    const j = session.get('tmnt.lastJoin');
    let out = '';
    if (saved && saved.state) {
      out += `<div class="resume panel">
        <div><b>Your hosted game</b> (room ${esc(saved.code)}, ${saved.lobby.length} players, round ${saved.state.turnNumber}) was saved.</div>
        <div class="row-btns"><button class="primary" data-act="resumeHost">Reopen it</button><button class="link" data-act="discardSave">Throw it away</button></div>
      </div>`;
    }
    if (j) out += `<button data-act="rejoin">Rejoin room ${esc(j.code)} as ${esc(j.name)}</button>`;
    return out;
  }

  // ---------- Setup (test game) ----------
  function renderSetup() {
    const charIds = Object.keys(CHARS);
    const saved = JSON.parse(localStorage.getItem('tmnt.setup') || 'null') || {};
    const count = saved.count || 3;
    const seatRow = (i) => `
      <div class="seat" data-seat="${i}">
        <input data-name="${i}" maxlength="14" value="${esc((saved.names || [])[i] || `Player ${i + 1}`)}">
        <select data-char="${i}">
          <option value="random">Random Character</option>
          ${charIds.map((c) => `<option value="${c}" ${((saved.chars || [])[i] || charIds[i]) === c ? 'selected' : ''}>${esc(CHARS[c].name)}</option>`).join('')}
        </select>
      </div>`;
    app.innerHTML = `
      <section class="setup">
        <h1 class="logo small-logo">Play on one device</h1>
        <p class="small">Everyone plays on this phone, tablet or computer, passing it to whoever's turn it is.</p>
        <label>Players
          <select id="count">${[3, 4, 5, 6].map((n) => `<option ${n === count ? 'selected' : ''}>${n}</option>`).join('')}</select>
        </label>
        <div class="seats">${[0, 1, 2, 3, 4, 5].map(seatRow).join('')}</div>
        <label>Game length
          <select id="bosses">${TMNT.BOSS_COUNTS.map((n) => `<option value="${n}" ${n === (saved.bosses || 11) ? 'selected' : ''}>${n} Bosses${n === 11 ? ' (full game)' : ''}</option>`).join('')}</select>
        </label>
        <label class="check"><input type="checkbox" id="cover" ${saved.cover === false ? '' : 'checked'}> Hide each player's cards until they tap <span class="small">(turn off to see every seat, for testing)</span></label>
        ${ui.error ? `<p class="error">${esc(ui.error)}</p>` : ''}
        <div class="stack">
          <button class="primary big" data-act="start">Start</button>
          <button class="link" data-act="toTitle">Back</button>
        </div>
      </section>`;
    const showSeats = () => {
      const n = +document.getElementById('count').value;
      document.querySelectorAll('.seat').forEach((el, i) => el.classList.toggle('hidden', i >= n));
    };
    document.getElementById('count').onchange = showSeats;
    showSeats();
  }

  function startGame() {
    const n = +document.getElementById('count').value;
    const names = [], picks = [];
    for (let i = 0; i < 6; i++) {
      names.push(document.querySelector(`[data-name="${i}"]`).value.trim() || `Player ${i + 1}`);
      picks.push(document.querySelector(`[data-char="${i}"]`).value);
    }
    const bosses = +document.getElementById('bosses').value;
    const cover = document.getElementById('cover').checked;
    localStorage.setItem('tmnt.setup', JSON.stringify({ count: n, names, chars: picks, bosses, cover }));
    ui.coverCards = cover;
    ui.revealedSeat = null;
    // Random Characters are dealt from the ones nobody picked.
    const chosen = picks.slice(0, n);
    const free = Object.keys(CHARS).filter((c) => !chosen.includes(c)).sort(() => Math.random() - 0.5);
    const players = chosen.map((c, i) => ({ name: names[i], character: c === 'random' ? free.pop() : c }));
    try {
      ui.state = TMNT.createGame({ players, bossCount: bosses });
    } catch (e) {
      ui.error = e.message;
      return renderSetup();
    }
    ui.error = '';
    ui.viewSeat = null;
    ui.screen = 'game';
    render();
    window.scrollTo(0, 0);
  }

  // ---------- The board ----------
  function renderGame() {
    // One device: show a "pass it to …" screen before anyone's cards appear.
    if (ui.mode === 'local' && ui.coverCards && !ui.state.over && seat() !== ui.revealedSeat) return renderCover();
    const v = currentView();
    const me = v.you;
    const you = v.players[me];
    const turnPl = v.players[v.turn];
    const myTurn = v.turn === me && !v.over;
    const myPrompt = v.pending ? v.pending.find((pr) => pr.options) : null;
    const waitingOn = v.pending ? v.pending.filter((pr) => pr.waiting).map((pr) => v.players[pr.player].name) : [];
    const canAct = myTurn && !v.pending;
    const avail = v.available;

    // Boss
    let bossHtml = '<div class="empty-slot">The next Boss appears at the end of this turn.</div>';
    if (v.activeBoss) {
      const cost = v.activeBossCost;
      const can = canAct && !v.bossBlock && v.powerForBoss >= cost;
      bossHtml = `
        ${card(v.activeBoss.id, { cls: 'boss-card', badge: `<span class="cost-badge boss">${cost}</span>` })}
        <div class="boss-info">
          <div class="attack ${v.attackOn ? 'on' : ''}">${v.attackOn ? '⚔ Attack is on' : '🛡 No attack this turn'}</div>
          ${v.bossBlock ? `<div class="block">${esc(v.bossBlock)}</div>` : ''}
          ${!v.bossBlock && v.attackOn && v.activeBoss.id === 'super-shredder' ? '<div class="small hint">To defeat him you also destroy a card costing 2+ from your hand, so keep one there.</div>' : ''}
          <button class="primary" data-act="buyBoss" ${can ? '' : 'disabled'}>Defeat · ${cost}</button>
          <div class="small">${v.bossesLeft} more Boss${v.bossesLeft === 1 ? '' : 'es'} after this</div>
        </div>`;
    }

    const lineUp = v.lineUp.map((c) => {
      const cost = CARDS[c.id].cost;
      return `<div class="slot">
        ${card(c.id, { uid: c.uid, badge: `<span class="cost-badge">${cost}</span>` })}
        <button class="buy" data-act="buyLineup" data-uid="${c.uid}" ${canAct && avail >= cost ? '' : 'disabled'}>Buy · ${cost}</button>
      </div>`;
    }).join('');

    const pizza = `<div class="slot">
      ${v.pizzaLeft ? card('pizza-party', { badge: `<span class="count-badge">×${v.pizzaLeft}</span><span class="cost-badge">3</span>` }) : '<div class="card empty">Empty</div>'}
      <button class="buy" data-act="buyPizza" ${canAct && avail >= 3 && v.pizzaLeft ? '' : 'disabled'}>Buy · 3</button>
    </div>`;

    // Players strip
    const strip = v.players.map((pl, i) => `
      <div class="pchip ${i === v.turn ? 'turn' : ''} ${i === me ? 'me' : ''}" role="button" tabindex="0" data-me="${ui.mode === 'local' ? '(shown)' : ui.mode === 'remote' ? '(this screen)' : '(you)'}" style="--pc:${charColor(pl.character)}" data-act="showPlayer" data-p="${i}">
        <span class="pname">${i === v.turn ? '▶ ' : ''}${esc(pl.name)}</span>
        <span class="pchar">${esc(CHARS[pl.character].name)}${v.abilitiesOff[i] ? ' <span class="off-tag">ability off</span>' : ''}</span>
        <span class="pstats">🂠 ${pl.deckCount} · ✋ ${pl.handCount} · <span class="discard-btn" role="button" tabindex="0" data-act="showDiscard" data-p="${i}" title="See the discard pile">🗑 ${pl.discard.length}</span> · 🍕 ${pl.vp} VP</span>
        ${pl.inPlay.length + pl.duration.length ? `<span class="pinplay">${[...pl.inPlay, ...pl.duration].map((c) => `<span class="mini">${esc(CARDS[c.id].name)}${pl.tokens[c.uid] ? ` · ${pl.tokens[c.uid]}` : ''}</span>`).join('')}</span>` : ''}
      </div>`).join('');

    // What the player on turn has played (shown to everyone else).
    const others = v.turn !== me && turnPl.played.length
      ? `<section class="panel">
          <h2><span style="color:${charColor(turnPl.character)}">${esc(turnPl.name)}</span> has played</h2>
          <div class="cards small-cards">${turnPl.played.map((c) => card(c.id)).join('')}</div>
        </section>` : '';

    const handHtml = you.hand.length
      ? you.hand.map((c) => card(c.id, { uid: c.uid, act: canAct ? 'play' : '', cls: 'hand-card', off: !canAct })).join('')
      : '<div class="empty-slot">No cards in hand.</div>';
    const myLocations = [...you.inPlay];
    const extras = [
      ...you.duration.map((c) => card(c.id, { badge: '<span class="tag">waiting</span>' })),
      ...myLocations.map((c) => card(c.id, { badge: you.tokens[c.uid] ? `<span class="tag">${you.tokens[c.uid]} tokens${you.tokens[c.uid] >= TMNT.TOKENS_FOR_SECONDARY ? ' ✓' : ''}</span>` : (c.uid in you.taser ? `<span class="tag">turned ${you.taser[c.uid]}/4</span>` : '') })),
    ].join('');

    const turnBanner = v.over ? '' : (myTurn
      ? `<div class="turn-banner mine" style="--pc:${charColor(you.character)}">Your turn, ${esc(you.name)}!</div>`
      : `<div class="turn-banner" style="--pc:${charColor(turnPl.character)}">${esc(turnPl.name)}'s turn</div>`);

    app.innerHTML = `
      <div class="board">
        <header class="topbar">
          ${ui.mode === 'remote' ? `<span class="brand">📺 ${esc(you.name)}'s screen</span>` : '<button class="link brand" data-act="menu">🐢 TMNT</button>'}
          <span>Round ${v.turnNumber}</span>
          <span class="counts">Main deck ${v.mainDeckLeft} · Henchmen ${v.henchmenLeft}</span>
          <span class="spacer"></span>
          <button class="icon-btn" data-act="showDestroyed">Destroyed (${v.destroyed.length})</button>
          <button class="icon-btn" data-act="showLog">Log</button>
        </header>
        ${ui.mode === 'local' ? renderSeatBar(v) : renderRoomBar(v)}
        ${turnBanner}
        <div class="latest">${esc(v.log[v.log.length - 1] || '')}</div>
        ${ui.error ? `<p class="error">${esc(ui.error)}</p>` : ''}
        ${!myPrompt && waitingOn.length ? `<div class="waiting">Waiting for ${esc(waitingOn.join(', '))} to choose…${ui.mode === 'host' && remoteWaiting(v).length ? ` <b>Answer for ${esc(remoteWaiting(v).join(', '))} on their 📺 screen.</b>` : ''}</div>` : ''}

        <div class="main-grid">
          <div class="main-col">
            <section class="panel supply">
              <div class="boss-area">${bossHtml}</div>
              <div class="lineup-wrap">
                <h2>Line-Up</h2>
                <div class="cards lineup">${lineUp}${pizza}</div>
              </div>
            </section>

            <section class="strip">${strip}</section>
            ${others}

            <section class="panel you" style="--pc:${charColor(you.character)}">
              <div class="you-head">
                ${card(charCardId(you.character), { cls: 'char-card' })}
                <div class="power-box ${myTurn ? 'has-pop' : ''} ${myTurn && ui.powerOpen === 'box' ? 'open' : ''}" ${myTurn ? 'data-power="box" tabindex="0"' : ''}>
                  <div class="power-label">Power${myTurn ? ' <span class="info">ⓘ</span>' : ''}</div>
                  <div class="power">${myTurn ? avail : '–'}</div>
                  ${myTurn && v.spent ? `<div class="small">${v.power + (v.raphBonus || 0)} made · ${v.spent} spent</div>` : ''}
                  ${myTurn ? powerBreakdown(v, 'down') : ''}
                </div>
                <div class="you-buttons">
                  ${myTurn && v.canUndo ? `<button data-act="undo">↶ Undo</button>` : ''}
                  <button data-act="playAll" ${canAct && v.basicCount ? '' : 'disabled'}>Play all basic cards</button>
                  <button class="primary" data-act="endTurn" ${canAct ? '' : 'disabled'}>End turn</button>
                </div>
              </div>
              <h2 class="hand-head">Your hand <span class="small">${canAct ? 'tap a card to play it' : ''}</span>
                <button class="icon-btn pile-btn" data-act="showDiscard" data-p="${me}">🗑 Your discard pile (${you.discard.length})</button></h2>
              <div class="cards hand">${handHtml}</div>
              ${v.turn === me && you.played.length ? `<h2>Played this turn</h2><div class="cards small-cards">${you.played.map((c) => card(c.id)).join('')}</div>` : ''}
              ${extras ? `<h2>In play</h2><div class="cards small-cards">${extras}</div>` : ''}
            </section>
          </div>
          <aside class="panel log-col">
            <h2>What happened</h2>
            <div class="log">${v.log.slice().reverse().map((l) => `<div>${esc(l)}</div>`).join('')}</div>
          </aside>
        </div>
      </div>
      ${(myTurn || ui.mode === 'remote') && !myPrompt && !v.over ? `<div class="phone-bar" style="--pc:${charColor(you.character)}">
        <span class="bar-power ${myTurn ? 'has-pop' : ''} ${myTurn && ui.powerOpen === 'bar' ? 'open' : ''}" ${myTurn ? 'data-power="bar"' : ''}>
          <span class="power-label">Power${myTurn ? ' <span class="info">ⓘ</span>' : ''}</span><span class="power">${myTurn ? avail : '–'}</span>
          ${myTurn ? powerBreakdown(v, 'up') : ''}
        </span>
        ${myTurn && v.canUndo ? `<button class="undo-btn" data-act="undo">↶ Undo</button>` : ''}
        <button class="primary" data-act="endTurn" ${canAct ? '' : 'disabled'}>End turn</button>
      </div>` : ''}
      ${myPrompt && !v.over ? renderPrompt(myPrompt, v) : ''}
      ${v.over ? renderGameOver(v) : ''}`;
    // A new Boss's First Appearance Attack: tell everyone what happened, once.
    const fr = v.faReport;
    if (fr && !v.over && !myPrompt && !ui.modal) {
      const key = `fa-${fr.id}`;
      if (!ui.attackSeen.has(key)) { ui.attackSeen.add(key); ui.modal = { type: 'first', report: fr }; }
    }
    // The Boss's start-of-turn Attack: tell the player what happened, once per turn.
    const ar = v.attackReport;
    if (ar && v.turn === me && !v.over && !myPrompt && !ui.modal) {
      const key = `${v.turnNumber}-${v.turn}-${ar.bossId}`;
      if (!ui.attackSeen.has(key)) { ui.attackSeen.add(key); ui.modal = { type: 'attack', report: ar }; }
    }
    renderModal(v);
  }

  // What makes up the Power number (hover, tap or long press it).
  function powerBreakdown(v, dir) {
    const groups = [];
    for (const part of v.powerParts || []) {
      const g = groups.find((x) => x.label === part.label);
      if (g) { g.n += part.n; g.count++; } else groups.push({ label: part.label, n: part.n, count: 1 });
    }
    const row = (label, n, cls = '') => `<div class="pb-row ${cls}"><span>${esc(label)}</span><b>${n}</b></div>`;
    let rows = groups.map((g) => row(`${g.label}${g.count > 1 ? ` ×${g.count}` : ''}`, `+${g.n}`)).join('');
    const tracked = groups.reduce((a, g) => a + g.n, 0);
    if (v.power - tracked > 0) rows += row('Other', `+${v.power - tracked}`);
    if (v.raphBonus) rows += row('Raphael: Reckless Assault', `+${v.raphBonus}`);
    const spent = (v.spentParts || []).map((x) => row(x.label, `−${x.n}`, 'spent')).join('');
    const body = rows || spent
      ? `${rows}${spent ? `<div class="pb-sep"></div>${spent}` : ''}<div class="pb-sep"></div>${row('Power left', v.available, 'total')}`
      : '<div class="small">No Power yet. Play cards to make Power.</div>';
    return `<div class="power-pop ${dir}"><div class="pb-title">Where your Power came from</div>${body}</div>`;
  }
  // which: 'box' (on the board), 'bar' (phone bar at the bottom) or false (closed).
  function setPowerOpen(which) {
    ui.powerOpen = which;
    document.querySelectorAll('[data-power]').forEach((el) => el.classList.toggle('open', el.dataset.power === which));
  }

  function renderCover() {
    const s = ui.state;
    const st = seat();
    const pl = s.players[st];
    const asked = s.pending && s.turn !== st;
    ui.modal = null;
    modalEl.classList.add('hidden');
    app.innerHTML = `
      <section class="setup cover" style="--pc:${charColor(pl.character)}">
        <img class="cover-char" src="img/thumbs/${esc(pl.character)}.jpg" alt="">
        <p class="small">${asked ? `${esc(s.players[s.turn].name)}'s turn: a question for` : 'Pass to'}</p>
        <h1 class="cover-name">${esc(pl.name)}</h1>
        <p class="small">${esc(CHARS[pl.character].name)} · Round ${s.turnNumber}</p>
        <div class="stack"><button class="primary big" data-act="reveal">I'm ${esc(pl.name)}: show my cards</button></div>
        <p class="small">Everyone else, look away!</p>
      </section>`;
  }

  // One-device seat switcher: normally follows whoever has to act.
  function renderSeatBar(v) {
    if (ui.coverCards) return `<div class="seatbar"><span class="small">One device · <b>${esc(v.players[v.you].name)}</b>'s cards are showing</span></div>`;
    return `<div class="seatbar">
      <span class="small">One device · showing</span>
      <button class="seatbtn ${ui.viewSeat === null ? 'on' : ''}" data-act="viewSeat" data-p="auto">Whoever's up</button>
      ${v.players.map((pl, i) => `<button class="seatbtn ${ui.viewSeat === i ? 'on' : ''}" style="--pc:${charColor(pl.character)}" data-act="viewSeat" data-p="${i}">${esc(pl.name)}</button>`).join('')}
    </div>`;
  }

  // ---------- Questions ----------
  function renderPrompt(pr, v) {
    if (ui.pickedFor !== pr.text + pr.player) { ui.picked = []; ui.pickedFor = pr.text + pr.player; }
    const single = pr.max === 1;
    const cardOpts = pr.options.filter((o) => o.cardId);
    const plainOpts = pr.options.filter((o) => !o.cardId);
    const isPicked = (o) => ui.picked.includes(o.value);
    const optCards = cardOpts.map((o) => card(o.cardId, {
      act: single ? 'answer' : 'toggle', value: o.value, cls: isPicked(o) ? 'picked' : '',
    })).join('');
    const optButtons = plainOpts.map((o) => `<button class="${single ? 'primary' : (isPicked(o) ? 'primary' : '')}" data-act="${single ? 'answer' : 'toggle'}" data-value="${esc(o.value)}">${esc(o.label)}</button>`).join('');
    const n = ui.picked.length;
    const howMany = single ? (pr.min === 0 ? 'Choose one, or skip.' : 'Choose one.') : `Choose ${pr.min === pr.max ? pr.max : `${pr.min ? pr.min : 'up to'}${pr.min ? '–' : ' '}${pr.max}`}.`;
    let footer = '';
    if (single && pr.min === 0) footer = `<button data-act="skip">Skip</button>`;
    if (!single) footer = `<button class="primary" data-act="confirm" ${n >= pr.min && n <= pr.max ? '' : 'disabled'}>${n === 0 && pr.min === 0 ? 'Skip' : `Confirm${n ? ` (${n})` : ''}`}</button>`;
    if (v.canUndo && pr.player === v.turn) footer += `<button class="undo-btn" data-act="undo">↶ Undo</button>`;
    const who = v.players[pr.player];
    return `
      <div class="prompt-sheet ${pr.defense ? 'defense' : ''}">
        <div class="prompt-inner">
          <div class="prompt-head">
            ${pr.sourceId && CARDS[pr.sourceId] ? card(pr.sourceId, { cls: 'source-card' }) : ''}
            <div>
              <div class="small" style="color:${charColor(who.character)}">${esc(who.name)}${pr.source ? ` · ${esc(pr.source)}` : ''}</div>
              <div class="prompt-text">${esc(pr.text)}</div>
              <div class="small">${howMany}${pr.defense && ui.defDeadline ? ` · <b class="countdown" data-deadline="${ui.defDeadline}">${Math.max(0, Math.ceil((ui.defDeadline - Date.now()) / 1000))}s</b> left` : ''}</div>
            </div>
          </div>
          ${pr.note ? `<div class="def-note ${pr.hits === true ? 'hits' : pr.hits === false ? 'safe' : 'maybe'}">
            <b>${pr.hits === true ? '⚠ This attack will affect you.' : pr.hits === false ? '✓ This attack would do nothing to you right now.' : '❔ This attack might affect you.'}</b>
            <span>${esc(pr.note)}</span></div>` : ''}
          ${optCards ? `<div class="cards prompt-cards">${optCards}</div>` : ''}
          <div class="prompt-buttons">${optButtons}${footer}</div>
        </div>
      </div>`;
  }

  // ---------- Game over ----------
  function renderGameOver(v) {
    const o = v.over;
    const names = o.winners.map((i) => v.players[i].name).join(' and ');
    const rows = o.scores.slice().sort((a, b) => b.vp - a.vp || b.bosses - a.bosses).map((sc) => {
      const pl = v.players[sc.player];
      return `<tr class="${o.winners.includes(sc.player) ? 'win' : ''}">
        <td><b style="color:${charColor(pl.character)}">${esc(pl.name)}</b><br><span class="small">${esc(CHARS[pl.character].name)}</span></td>
        <td class="big-num">${sc.vp}</td><td>${sc.bossVP} <span class="small">(${sc.bosses})</span></td><td>${sc.cardVP}</td><td>${sc.bonusVP || ''}</td></tr>`;
    }).join('');
    return `
      <div class="layer over-layer">
        <section class="panel over">
          <h1 class="logo small-logo">${o.winners.length > 1 ? 'Shared win!' : `${esc(names)} wins!`}</h1>
          <p class="small">${esc(o.reason)}</p>
          <table class="scores">
            <tr><th>Player</th><th>VP</th><th>Bosses</th><th>Cards</th><th>Bonus</th></tr>${rows}
          </table>
          <div class="stack">
            ${ui.mode === 'guest' || ui.mode === 'remote' ? '<p class="small">The host can start another game.</p>' : '<button class="primary big" data-act="playAgain">Play again</button>'}
            ${ui.mode === 'remote' ? '' : `<button class="link" data-act="toTitle">${ui.mode === 'local' ? 'Title screen' : 'Leave room'}</button>`}
          </div>
        </section>
      </div>`;
  }

  // ---------- Pop-up panels ----------
  function renderModal(v) {
    const m = ui.modal;
    if (!m) { modalEl.classList.add('hidden'); modalEl.innerHTML = ''; return; }
    let body = '';
    if (m.type === 'tokens') {
      const you = v.players[seat()];
      const locs = [...you.inPlay, ...you.played].filter((c) => CARDS[c.id].types.includes('Location'));
      const used = Object.values(ui.tokens).reduce((a, b) => a + b, 0);
      const left = v.available - used;
      body = `
        <h2>You have ${v.available} Power left</h2>
        <p class="small">Put it on your Locations as tokens? At ${TMNT.TOKENS_FOR_SECONDARY} tokens a Location's second effect turns on.</p>
        <div class="token-rows">${locs.map((c) => `
          <div class="token-row">
            ${card(c.id, { cls: 'tiny-card' })}
            <div><b>${esc(CARDS[c.id].name)}</b><div class="small">${you.tokens[c.uid] || 0} tokens now</div></div>
            <div class="stepper">
              <button data-act="tok" data-uid="${c.uid}" data-d="-1" ${ui.tokens[c.uid] ? '' : 'disabled'}>−</button>
              <span>${ui.tokens[c.uid] || 0}</span>
              <button data-act="tok" data-uid="${c.uid}" data-d="1" ${left > 0 ? '' : 'disabled'}>+</button>
            </div>
          </div>`).join('')}</div>
        <div class="stack"><button class="primary big" data-act="endTurnNow">End turn</button><button class="link" data-act="closeModal">Keep playing</button></div>`;
    } else if (m.type === 'player') {
      const pl = v.players[m.p];
      const sec = (title, list, extra = () => '') => list.length ? `<h3>${title}</h3><div class="cards small-cards">${list.map((c) => card(c.id, { badge: extra(c) })).join('')}</div>` : '';
      body = `
        <div class="you-head">${card(charCardId(pl.character), { cls: 'char-card' })}
          <div><h2 style="color:${charColor(pl.character)}">${esc(pl.name)}</h2>
          <div class="small">${esc(CHARS[pl.character].ability)}: ${esc(CHARS[pl.character].text)}</div>
          <div class="small">Deck ${pl.deckCount} · Hand ${pl.handCount} · Discard ${pl.discard.length}</div></div></div>
        ${sec('Played this turn', pl.played)}
        ${sec('In play', [...pl.inPlay, ...pl.duration], (c) => pl.tokens[c.uid] ? `<span class="tag">${pl.tokens[c.uid]} tokens</span>` : '')}
        ${sec('Discard pile', pl.discard.slice().reverse())}
        ${pl.discard.length + pl.inPlay.length + pl.played.length + pl.duration.length ? '' : '<p class="small">Nothing to show yet.</p>'}
        <div class="stack"><button data-act="closeModal">Close</button></div>`;
    } else if (m.type === 'discard') {
      const pl = v.players[m.p];
      const mine = m.p === v.you;
      body = `<h2>${mine ? 'Your' : `<span style="color:${charColor(pl.character)}">${esc(pl.name)}</span>'s`} discard pile (${pl.discard.length})</h2>
        <p class="small">Newest first. ${pl.deckCount} card${pl.deckCount === 1 ? '' : 's'} left in the deck.</p>
        <div class="cards small-cards wrap">${pl.discard.slice().reverse().map((c) => card(c.id)).join('') || '<p class="small">Empty.</p>'}</div>
        <div class="stack"><button data-act="closeModal">Close</button></div>`;
    } else if (m.type === 'destroyed') {
      body = `<h2>Destroyed cards</h2>
        <div class="cards small-cards">${v.destroyed.slice().reverse().map((c) => card(c.id)).join('') || '<p class="small">None yet.</p>'}</div>
        <div class="stack"><button data-act="closeModal">Close</button></div>`;
    } else if (m.type === 'log') {
      body = `<h2>What happened</h2><div class="log tall">${v.log.slice().reverse().map((l) => `<div>${esc(l)}</div>`).join('')}</div>
        <div class="stack"><button data-act="closeModal">Close</button></div>`;
    } else if (m.type === 'menu') {
      body = `<h2>Menu</h2><div class="stack">
        ${ui.mode !== 'local' ? `<p class="small">Room ${esc(ui.roomCode)}${ui.mode === 'host' ? ' · you are the host: leaving stops the game for everyone (it is saved, so you can reopen it from the title screen)' : ''}</p>` : ''}
        <button data-act="toTitle">Leave this game</button>
        <a class="button-link" href="${GAME_NIGHT}">Game Night</a>
        <button data-act="closeModal">Back to the game</button></div>`;
    }
    if (m.type === 'attack') {
      const r = m.report;
      const boss = CARDS[r.bossId];
      const avoided = r.dodged || r.avoided;
      const lines = r.lines.filter((l) => !/^Alopex rolled/.test(l));
      body = `
        <div class="attack-pop">
          ${card(r.bossId, { cls: 'attack-card' })}
          <div>
            <h2>${avoided ? `🛡 You avoided ${esc(boss.name)}'s Attack` : `⚔ ${esc(boss.name)} attacked you!`}</h2>
            <p class="small"><b>Attack:</b> ${esc(r.text)}</p>
            ${r.dodged ? '<p>Alopex dodged it, so nothing happened.</p>' : ''}
            ${!r.dodged && lines.length ? `<div class="attack-lines">${lines.map((l) => `<div>• ${esc(l)}</div>`).join('')}</div>` : ''}
            ${!r.dodged && !lines.length ? '<p>Nothing happened to you this time.</p>' : ''}
          </div>
        </div>
        <div class="stack"><button class="primary big" data-act="closeModal">OK</button></div>`;
    }
    if (m.type === 'first') {
      const r = m.report;
      const boss = CARDS[r.bossId];
      const order = Object.keys(r.players).map(Number);
      // Your own part first (online); on one device everyone's, in turn order.
      if (ui.mode !== 'local') order.sort((a, b) => (b === v.you) - (a === v.you));
      const part = (q) => {
        const x = r.players[q];
        const pl = v.players[q];
        const me = ui.mode !== 'local' && q === v.you;
        const lines = x.lines.length ? x.lines.map((l) => `<div>• ${esc(l)}</div>`).join('') : '<div>• Nothing happened.</div>';
        return `<div class="fa-part ${me ? 'mine' : ''}" style="--pc:${charColor(pl.character)}">
          <b>${me ? 'You' : esc(pl.name)}</b>${x.avoided ? ' <span class="small">🛡 avoided it</span>' : ''}
          <div class="attack-lines">${lines}</div></div>`;
      };
      body = `
        <div class="attack-pop">
          ${card(r.bossId, { cls: 'attack-card' })}
          <div>
            <h2>💥 ${esc(boss.name)} appears!</h2>
            <p class="small"><b>First Appearance Attack:</b> ${esc(r.text)}</p>
          </div>
        </div>
        <div class="fa-parts">${order.map(part).join('')}</div>
        <div class="stack"><button class="primary big" data-act="closeModal">OK</button></div>`;
    }
    if (m.type === 'lost') {
      body = `<h2>📡 Lost connection</h2><p>${esc(m.message)}</p>
        <div class="stack"><button class="primary big" data-act="rejoin">Rejoin</button><button class="link" data-act="toTitle">Title screen</button></div>`;
    }
    modalEl.innerHTML = `<div class="modal-box">${body}</div>`;
    modalEl.classList.remove('hidden');
  }

  // ================= Online rooms =================
  // The host's browser holds the whole game and runs the rules. Each guest gets
  // only their own view and sends actions; the host checks and applies them.
  const DEFENSE_SECONDS = 20;
  const MAX_SEATS = 6;
  const HEARTBEAT_MS = 3000;   // guests say "still here" this often
  const SILENT_MS = 10000;     // quiet this long counts as disconnected
  const store = {
    get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* storage full or blocked */ } },
    del(k) { try { localStorage.removeItem(k); } catch (e) { /* ignore */ } },
  };
  const session = {
    get(k) { try { return JSON.parse(sessionStorage.getItem(k)); } catch (e) { return null; } },
    set(k, v) { try { sessionStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* ignore */ } },
    del(k) { try { sessionStorage.removeItem(k); } catch (e) { /* ignore */ } },
  };
  function deviceId() {
    let id = store.get('tmnt.device');
    if (!id) { id = Math.random().toString(36).slice(2) + Date.now().toString(36); store.set('tmnt.device', id); }
    return id;
  }
  const savedName = () => store.get('tmnt.name') || '';

  // ---------- Host ----------
  function renderHostStart() {
    app.innerHTML = `
      <section class="setup">
        <h1 class="logo small-logo">Host a room</h1>
        <p class="small">You'll get a 4-letter room code to share. Keep this page open while you play: your browser runs the game.</p>
        <input id="name" class="wide" maxlength="14" placeholder="Your name" value="${esc(savedName())}">
        ${ui.error ? `<p class="error">${esc(ui.error)}</p>` : ''}
        <div class="stack">
          <button class="primary big" data-act="createRoom">Create room</button>
          <button class="link" data-act="toTitle">Back</button>
        </div>
      </section>`;
  }

  function startHosting(name, saved) {
    ui.mode = 'host';
    ui.error = '';
    ui.roomCode = '';
    ui.modal = null;
    if (saved) {
      ui.lobby = saved.lobby.map((s) => ({ ...s, conn: null }));
      ui.settings = saved.settings;
      ui.state = saved.state;
      ui.mySeat = saved.mySeat;
      ui.screen = 'game';
    } else {
      ui.lobby = [{ name, isHost: true, character: null }];
      ui.settings = { charMode: 'choose', bosses: 11 };
      ui.state = null;
      ui.mySeat = 0;
      ui.screen = 'lobby';
    }
    app.innerHTML = '<section class="setup"><h2>Opening a room…</h2></section>';
    ui.net = Net.host({
      onReady: (code) => {
        ui.roomCode = code;
        window.onbeforeunload = () => 'Leaving will stop the game for everyone.';
        // Redraw when someone's connection status changes.
        let lastStatus = '';
        ui.watch = setInterval(() => {
          const status = ui.lobby.map((x) => connected(x)).join();
          if (status !== lastStatus) { lastStatus = status; hostTick(); }
        }, 1000);
        hostTick();
      },
      onData: hostReceive,
      onDisconnect: (conn) => {
        const seat = ui.lobby.find((s) => s.conn === conn);
        if (seat) { seat.conn = null; hostTick(); }
      },
      onError: (message) => {
        if (!ui.roomCode) { leaveOnline(); ui.error = message; ui.screen = 'hostStart'; render(); } else console.warn(message);
      },
    }, saved && saved.code);
  }

  function refuse(conn, message) {
    conn.send({ t: 'refused', message });
    setTimeout(() => conn.close(), 500);
  }

  function takeSeat(seat, conn, clientId) {
    const old = seat.conn;
    seat.conn = conn;
    if (clientId) seat.clientId = clientId;
    seat.lastSeen = Date.now();
    if (old && old !== conn) { try { old.close(); } catch (e) { /* already gone */ } }
  }

  function hostReceive(conn, msg) {
    if (!msg || typeof msg !== 'object') return;
    const from = ui.lobby.find((x) => x.conn === conn);
    if (from) from.lastSeen = Date.now();
    if (msg.t === 'hb') return;
    if (msg.t === 'join') {
      const name = String(msg.name || '').trim().slice(0, 14) || 'Turtle';
      const clientId = String(msg.clientId || '');
      const same = ui.lobby.find((s) => s.name.toLowerCase() === name.toLowerCase());
      const guestSeat = same && !same.isHost && !same.isRemote;
      if (!ui.state) {
        const sameDevice = guestSeat && clientId && same.clientId === clientId;
        const droppedOut = guestSeat && !(same.conn && same.conn.open);
        if (sameDevice || droppedOut) takeSeat(same, conn, clientId);
        else if (same) return refuse(conn, 'Someone in this room already has that name. Try another.');
        else if (ui.lobby.length >= MAX_SEATS) return refuse(conn, 'This room is full (6 players).');
        else ui.lobby.push({ name, conn, clientId, character: null, lastSeen: Date.now() });
      } else {
        // Mid-game, only someone who was playing can come back, using the same name.
        if (!guestSeat) return refuse(conn, 'This game has already started. Players who dropped out can rejoin with the same name.');
        takeSeat(same, conn, clientId);
      }
      return hostTick();
    }
    const seatIdx = ui.lobby.findIndex((s) => s.conn === conn);
    if (seatIdx < 0) return;
    if (msg.t === 'pick' && !ui.state) {
      setCharacter(seatIdx, msg.character);
      return hostTick();
    }
    if (msg.t === 'action' && ui.state) {
      try {
        TMNT.applyAction(ui.state, seatIdx, msg.action);
      } catch (e) {
        conn.send({ t: 'error', message: e.message });
      }
      hostTick();
    }
  }

  function setCharacter(i, c) {
    if (c !== null && !CHARS[c]) return;
    if (c && ui.lobby.some((s, j) => j !== i && s.character === c)) return; // taken
    ui.lobby[i].character = c;
  }

  // A closed tab or a sleeping phone can leave a connection looking open, so a
  // guest only counts as connected while their heartbeat keeps arriving.
  const connected = (s) => !!s.isHost || !!s.isRemote || !!(s.conn && s.conn.open && Date.now() - (s.lastSeen || 0) < SILENT_MS);
  function publicLobby() {
    return ui.lobby.map((s) => ({ name: s.name, isHost: !!s.isHost, isRemote: !!s.isRemote, connected: connected(s), character: s.character }));
  }

  function broadcast() {
    const pub = publicLobby();
    const left = ui.defDeadline ? Math.max(0, ui.defDeadline - Date.now()) : 0;
    ui.lobby.forEach((s, i) => {
      if (!s.conn || !s.conn.open) return;
      s.conn.send({ t: 'sync', code: ui.roomCode, you: i, lobby: pub, settings: ui.settings, view: ui.state ? TMNT.viewFor(ui.state, i) : null, defenseLeft: left });
    });
    // Remote screens (other tabs on this computer). They get no Defense timer.
    if (remoteChan) ui.lobby.forEach((s, i) => {
      if (!s.isRemote) return;
      remoteChan.postMessage({ t: 'rsync', name: s.name, code: ui.roomCode, you: i, lobby: pub, settings: ui.settings, view: ui.state ? TMNT.viewFor(ui.state, i) : null });
    });
  }

  // Names of Remote seats the game is waiting on (the host answers in their tab).
  function remoteWaiting(v) {
    if (!v.pending) return [];
    return v.pending.filter((pr) => pr.waiting && isRemoteSeat(pr.player)).map((pr) => v.players[pr.player].name);
  }

  // The host's tab answers Remote screens on this computer.
  function hostRemoteMessage(msg) {
    if (msg.t === 'rhello') return broadcast();
    if (msg.t !== 'raction' || !ui.state) return;
    const i = ui.lobby.findIndex((s) => s.isRemote && s.name === msg.name);
    if (i < 0) return;
    try {
      TMNT.applyAction(ui.state, i, msg.action);
    } catch (e) {
      remoteChan.postMessage({ t: 'rerror', name: msg.name, message: e.message });
    }
    hostTick();
  }

  function addRemoteSeat(name) {
    if (!remoteChan) return 'This browser cannot open Remote screens. Try Chrome or Edge.';
    if (!name) return 'Type the Remote player\'s name first.';
    if (ui.lobby.length >= MAX_SEATS) return 'The room is full (6 players).';
    if (ui.lobby.some((s) => s.name.toLowerCase() === name.toLowerCase())) return 'Someone in this room already has that name.';
    ui.lobby.push({ name, isRemote: true, character: null });
    return '';
  }

  function openRemote(name) {
    const url = `${location.origin}${location.pathname}?remote=${encodeURIComponent(name)}`;
    const w = window.open(url, `tmntdb-remote-${name}`);
    if (!w) { ui.error = 'The browser blocked the new tab. Allow pop-ups for this page and try again.'; render(); }
  }

  // Defense questions get 20 seconds; then anyone who hasn't answered doesn't defend.
  function checkDefenseTimer() {
    const s = ui.state;
    const p = s && s.pending;
    // Remote seats have no timer: the game waits for the host to answer for them.
    const open = p ? p.prompts.filter((pr) => pr.defense && !(pr.id in p.answers) && !isRemoteSeat(pr.player)) : [];
    if (!open.length) {
      clearTimeout(ui.defTimer);
      ui.defTimer = null; ui.defPending = null; ui.defDeadline = 0;
      return;
    }
    if (ui.defPending === p) return;
    clearTimeout(ui.defTimer);
    ui.defPending = p;
    ui.defDeadline = Date.now() + DEFENSE_SECONDS * 1000;
    ui.defTimer = setTimeout(() => {
      const s2 = ui.state;
      if (!s2 || s2.pending !== p) return;
      for (const pr of p.prompts) {
        if (s2.pending !== p) break;
        if (pr.defense && !(pr.id in p.answers) && !isRemoteSeat(pr.player)) {
          try { TMNT.choose(s2, pr.player, ['none']); } catch (e) { /* already answered */ }
        }
      }
      ui.defPending = null;
      hostTick();
    }, DEFENSE_SECONDS * 1000 + 300);
  }

  // Keeps a copy of the game so the host can reopen the room if their browser closes.
  // Saved only between moves (not while a card is waiting for an answer).
  function saveHost() {
    const s = ui.state;
    if (!s) return;
    if (s.over) { store.del('tmnt.hostSave'); return; }
    if (s.pending) return;
    store.set('tmnt.hostSave', {
      code: ui.roomCode,
      lobby: ui.lobby.map((x) => ({ name: x.name, isHost: !!x.isHost, isRemote: !!x.isRemote, character: x.character, clientId: x.clientId })),
      settings: ui.settings, state: s, mySeat: ui.mySeat, savedAt: Date.now(),
    });
  }

  function hostTick() {
    if (ui.mode !== 'host') return;
    if (ui.state) { checkDefenseTimer(); saveHost(); }
    broadcast();
    render();
  }

  function startOnlineGame() {
    ui.lobby = ui.lobby.filter(connected);
    const n = ui.lobby.length;
    if (n < TMNT.MIN_PLAYERS || n > MAX_SEATS) { ui.error = `The game needs ${TMNT.MIN_PLAYERS}–${MAX_SEATS} players.`; return hostTick(); }
    const all = Object.keys(CHARS);
    const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
    if (ui.settings.charMode === 'random') ui.lobby.forEach((s) => { s.character = null; });
    const free = shuffle(all.filter((c) => !ui.lobby.some((s) => s.character === c)));
    ui.lobby.forEach((s) => { if (!s.character) s.character = free.pop(); });
    try {
      ui.state = TMNT.createGame({ players: ui.lobby.map((s) => ({ name: s.name, character: s.character })), bossCount: ui.settings.bosses });
    } catch (e) {
      ui.error = e.message;
      return hostTick();
    }
    ui.mySeat = ui.lobby.findIndex((s) => s.isHost);
    ui.error = '';
    ui.screen = 'game';
    hostTick();
    window.scrollTo(0, 0);
  }

  // A player who dropped out is holding up the game: answer their questions with
  // the smallest choice (no Defense, skip "may") and end their turn.
  function hostSkip(q) {
    const s = ui.state;
    for (let guard = 0; guard < 300 && !s.over; guard++) {
      if (s.pending) {
        const pr = s.pending.prompts.find((x) => x.player === q && !(x.id in s.pending.answers));
        if (!pr) break;
        TMNT.choose(s, q, pr.options.slice(0, pr.min).map((o) => o.value));
        continue;
      }
      if (s.turn === q) { TMNT.endTurn(s, q, {}); continue; }
      break;
    }
    hostTick();
  }

  // ---------- Guest ----------
  function renderJoin(prefillCode) {
    const code = prefillCode || new URLSearchParams(location.search).get('join') || '';
    app.innerHTML = `
      <section class="setup">
        <h1 class="logo small-logo">Join a room</h1>
        <input id="name" class="wide" maxlength="14" placeholder="Your name" value="${esc(savedName())}">
        <input id="code" class="wide code-input" maxlength="4" placeholder="Room code" value="${esc(code.toUpperCase())}" autocapitalize="characters" autocomplete="off">
        ${ui.error ? `<p class="error">${esc(ui.error)}</p>` : ''}
        <div class="stack">
          <button class="primary big" data-act="joinRoom">Join</button>
          <button class="link" data-act="toTitle">Back</button>
        </div>
      </section>`;
  }

  function connectToRoom(name, code) {
    leaveOnline();
    ui.mode = 'guest';
    ui.lastJoin = { name, code };
    session.set('tmnt.lastJoin', ui.lastJoin);
    ui.roomCode = code;
    ui.guestView = null;
    ui.screen = 'joining';
    ui.modal = null;
    app.innerHTML = `<section class="setup"><h2>Joining room ${esc(code)}…</h2></section>`;
    const conn = Net.join(code, {
      onOpen: () => {
        conn.send({ t: 'join', name, clientId: deviceId() });
        clearInterval(ui.heartbeat);
        ui.heartbeat = setInterval(() => conn.send({ t: 'hb' }), HEARTBEAT_MS);
      },
      onData: guestReceive,
      onClose: () => { if (ui.net === conn) showLost(); },
      onError: (message) => {
        if (ui.net !== conn) return;
        if (ui.screen === 'joining') { ui.net = null; ui.mode = 'local'; ui.error = message; ui.screen = 'join'; render(); } else showLost(message);
      },
    });
    ui.net = conn;
  }

  function guestReceive(msg) {
    if (!msg || typeof msg !== 'object') return;
    if (msg.t === 'sync') {
      const prev = ui.guestView;
      ui.roomCode = msg.code;
      ui.mySeat = msg.you;
      ui.lobby = msg.lobby;
      ui.settings = msg.settings;
      ui.guestView = msg.view;
      ui.defDeadline = msg.defenseLeft ? Date.now() + msg.defenseLeft : 0;
      ui.screen = msg.view ? 'game' : 'lobby';
      if (ui.modal && ui.modal.type === 'lost') ui.modal = null;
      nudgeIfNeeded(prev, msg.view);
      return render();
    }
    if (msg.t === 'error') { ui.error = msg.message; return render(); }
    if (msg.t === 'refused') { const code = ui.roomCode; leaveOnline(); ui.error = msg.message; ui.screen = 'join'; return renderJoin(code); }
    if (msg.t === 'kicked') { session.del('tmnt.lastJoin'); leaveOnline(); ui.error = 'The host removed you from the room.'; ui.screen = 'title'; return render(); }
    if (msg.t === 'ended') { session.del('tmnt.lastJoin'); leaveOnline(); ui.error = 'The host closed the room.'; ui.screen = 'title'; return render(); }
  }

  // Buzz the phone when it becomes your turn or a question arrives for you.
  function nudgeIfNeeded(prev, v) {
    if (!v || v.over) { document.title = 'TMNT Deck-Building'; return; }
    const asked = (x) => !!(x && x.pending && x.pending.some((p) => p.options));
    const myTurn = (x) => !!(x && x.turn === x.you);
    const now = (myTurn(v) && !myTurn(prev)) || (asked(v) && !asked(prev));
    if (now && navigator.vibrate) navigator.vibrate([120, 60, 120]);
    document.title = (myTurn(v) || asked(v)) ? '● Your move · TMNT' : 'TMNT Deck-Building';
  }

  function showLost(message) {
    ui.modal = { type: 'lost', message: message || 'The connection to the host dropped. Your seat is saved: tap Rejoin.' };
    render();
  }

  // Close any online connection. The host tells everyone the room is closing.
  function leaveOnline() {
    clearInterval(ui.heartbeat);
    clearInterval(ui.watch);
    clearTimeout(ui.defTimer);
    ui.defTimer = null; ui.defPending = null; ui.defDeadline = 0;
    window.onbeforeunload = null;
    document.title = 'TMNT Deck-Building';
    if (ui.net) {
      const old = ui.net;
      ui.net = null;
      if (ui.mode === 'host') {
        ui.lobby.forEach((s) => { if (s.conn && s.conn.open) s.conn.send({ t: 'ended' }); });
        if (remoteChan) remoteChan.postMessage({ t: 'rended' });
        setTimeout(() => old.close(), 300);
      } else {
        old.close();
      }
    }
    ui.mode = 'local';
    ui.lobby = [];
    ui.guestView = null;
    ui.state = null;
  }

  // ---------- Remote screen (a second tab on the host's computer) ----------
  // Shows one Remote seat's view, shared in Google Meet. The Remote player calls
  // out a number; the host clicks it here or types it on the keyboard.
  function startRemoteScreen(name) {
    ui.mode = 'remote';
    ui.remoteName = String(name).slice(0, 14);
    ui.screen = 'remoteWait';
    ui.roomCode = '';
    document.body.classList.add('remote');
    document.title = `📺 ${ui.remoteName}'s screen · TMNT`;
    if (!remoteChan) { ui.remoteNote = 'This browser cannot show Remote screens. Try Chrome or Edge.'; return; }
    ui.remoteNote = 'Looking for the host\'s tab…';
    const hello = () => remoteChan.postMessage({ t: 'rhello', name: ui.remoteName });
    hello();
    // Keep asking until the host's tab answers (it may be reopening).
    let tries = 0;
    setInterval(() => {
      if (ui.roomCode) return;
      tries++;
      hello();
      if (tries === 2) { ui.remoteNote = 'Open this screen from the host\'s tab: the 📺 Open screen button in the room. Keep the host\'s tab open.'; render(); }
    }, 1500);
  }

  function remoteReceive(msg) {
    if (msg.t === 'rended') {
      ui.roomCode = '';
      ui.guestView = null;
      ui.modal = null;
      ui.screen = 'remoteWait';
      ui.remoteNote = 'The host closed the room. If they reopen it, this screen picks it up again.';
      document.title = `📺 ${ui.remoteName}'s screen · TMNT`;
      return render();
    }
    if (msg.name !== ui.remoteName) return;
    if (msg.t === 'rerror') { ui.error = msg.message; return render(); }
    if (msg.t === 'rsync') {
      ui.roomCode = msg.code;
      ui.mySeat = msg.you;
      ui.lobby = msg.lobby;
      ui.settings = msg.settings;
      ui.guestView = msg.view;
      ui.remoteNote = '';
      ui.screen = msg.view ? 'game' : 'remoteWait';
      if (!msg.view) ui.modal = null;
      const v = msg.view;
      const move = v && !v.over && (v.turn === v.you || (v.pending && v.pending.some((pr) => pr.options)));
      document.title = `${move ? '● ' : ''}📺 ${ui.remoteName}'s screen · TMNT`;
      return render();
    }
  }

  function renderRemoteWait() {
    const me = ui.lobby[ui.mySeat];
    const rows = ui.roomCode ? ui.lobby.map((s) => `<div class="lobby-row"><span class="lobby-name">${s.isHost ? '👑' : s.isRemote ? '📺' : '🟢'} ${esc(s.name)}</span>
      <span style="color:${s.character ? charColor(s.character) : 'inherit'}">${s.character ? esc(CHARS[s.character].name) : '<span class="small">Random</span>'}</span></div>`).join('') : '';
    app.innerHTML = `
      <section class="setup lobby remote-wait">
        <h1 class="logo small-logo">📺 ${esc(ui.remoteName)}'s screen</h1>
        ${ui.roomCode ? `<p>Room <b>${esc(ui.roomCode)}</b> · ${ui.settings.bosses} Bosses</p>
          <div class="lobby-list">${rows}</div>
          <p>Waiting for the host to start the game…</p>
          ${me && me.character ? `<p>You are <b style="color:${charColor(me.character)}">${esc(CHARS[me.character].name)}</b>.</p>` : ''}` : ''}
        ${ui.remoteNote ? `<p class="small">${esc(ui.remoteNote)}</p>` : ''}
        <p class="small">Share this tab in Google Meet. ${esc(ui.remoteName)} calls out a number, and the host clicks it here or types it.</p>
      </section>`;
  }

  // Puts a big number on every choice the Remote player can call out.
  function numberChoices() {
    ui.numbered = [];
    const add = (target, holder, inline) => {
      if (!target) return;
      const b = document.createElement('span');
      b.className = inline ? 'num inline' : 'num';
      b.textContent = ui.numbered.length + 1;
      ui.numbered.push(target);
      if (inline) holder.prepend(b); else { holder.classList.add('has-num'); holder.appendChild(b); }
    };
    const modalOpen = !modalEl.classList.contains('hidden') && modalEl.innerHTML;
    if (app.querySelector('.over-layer')) return;
    const scope = modalOpen ? modalEl : app.querySelector('.prompt-sheet');
    if (scope) {
      scope.querySelectorAll('[data-act]').forEach((el) => add(el, el, !el.classList.contains('card')));
      return;
    }
    // Same order as on the Remote screen: hand (shown first there), Boss, Line-Up.
    app.querySelectorAll('.hand .card').forEach((el) => add(el, el, false));
    const boss = app.querySelector('[data-act="buyBoss"]');
    if (boss) add(boss, app.querySelector('.boss-card') || boss, false);
    app.querySelectorAll('.lineup .slot').forEach((slot) => add(slot.querySelector('button'), slot.querySelector('.card') || slot, false));
    add(app.querySelector('.you-buttons [data-act="playAll"]'), app.querySelector('.you-buttons [data-act="playAll"]'), true);
    add(app.querySelector('.phone-bar [data-act="undo"]'), app.querySelector('.phone-bar [data-act="undo"]'), true);
    add(app.querySelector('.phone-bar [data-act="endTurn"]'), app.querySelector('.phone-bar [data-act="endTurn"]'), true);
  }

  // Typing a number on the keyboard presses that choice.
  function remoteKey(e) {
    if (/^[0-9]$/.test(e.key)) {
      e.preventDefault();
      ui.typed = (ui.typed + e.key).slice(-2);
      clearTimeout(ui.typedTimer);
      const n = +ui.typed;
      if (n > 0 && n * 10 > ui.numbered.length) return pressNumber();
      showTyped(ui.typed);
      ui.typedTimer = setTimeout(pressNumber, 1200);
      return;
    }
    if (e.key === 'Enter' && ui.typed) { e.preventDefault(); pressNumber(); }
    if (e.key === 'Backspace' && ui.typed) { ui.typed = ui.typed.slice(0, -1); showTyped(ui.typed); }
  }
  function pressNumber() {
    clearTimeout(ui.typedTimer);
    const n = +ui.typed;
    ui.typed = '';
    const el = ui.numbered[n - 1];
    if (!el || !document.body.contains(el)) return showTyped(`No ${n} on the screen`, true);
    if (!el.dataset.act || el.disabled || el.classList.contains('off')) return showTyped(`${n} can't be used right now`, true);
    showTyped('');
    el.click();
  }
  function showTyped(text, isNote) {
    let box = document.getElementById('typed-box');
    if (!box) { box = document.createElement('div'); box.id = 'typed-box'; document.body.appendChild(box); }
    box.textContent = text;
    box.className = text ? (isNote ? 'note' : '') : 'hidden';
    clearTimeout(ui.typedBoxTimer);
    if (isNote) ui.typedBoxTimer = setTimeout(() => { box.className = 'hidden'; }, 1800);
  }

  if (remoteChan) remoteChan.onmessage = (e) => {
    const msg = e.data;
    if (!msg || typeof msg !== 'object') return;
    if (ui.mode === 'host') hostRemoteMessage(msg);
    else if (ui.mode === 'remote') remoteReceive(msg);
  };

  // ---------- Lobby ----------
  function renderLobby() {
    const host = ui.mode === 'host';
    const list = host ? publicLobby() : ui.lobby;
    const link = `${location.origin}${location.pathname}?join=${ui.roomCode}`;
    const choose = ui.settings.charMode === 'choose';
    const taken = (c, i) => list.some((s, j) => j !== i && s.character === c);
    const n = list.filter((s) => s.connected).length;
    const rows = list.map((s, i) => {
      const canPick = choose && (host || i === ui.mySeat);
      const charCell = !choose ? '<span class="small">dealt at the start</span>'
        : canPick ? `<select data-change="pickChar" data-p="${i}">
            <option value="">Random</option>
            ${Object.keys(CHARS).map((c) => `<option value="${c}" ${s.character === c ? 'selected' : ''} ${taken(c, i) ? 'disabled' : ''}>${esc(CHARS[c].name)}${taken(c, i) ? ' (taken)' : ''}</option>`).join('')}
          </select>`
        : `<span style="color:${s.character ? charColor(s.character) : 'inherit'}">${s.character ? esc(CHARS[s.character].name) : '<span class="small">Random</span>'}</span>`;
      return `<div class="lobby-row">
        <span class="lobby-name">${s.isHost ? '👑' : s.isRemote ? '📺' : s.connected ? '🟢' : '📴'} ${esc(s.name)}${i === ui.mySeat ? ' <i class="small">(you)</i>' : ''}${s.isRemote ? ' <i class="small">(Remote)</i>' : ''}</span>
        ${charCell}
        ${host ? `<span class="lobby-tools">
          <button class="icon-btn" data-act="seatUp" data-p="${i}" ${i === 0 ? 'disabled' : ''} aria-label="Move up">▲</button>
          <button class="icon-btn" data-act="seatDown" data-p="${i}" ${i === list.length - 1 ? 'disabled' : ''} aria-label="Move down">▼</button>
          ${s.isRemote ? `<button class="icon-btn" data-act="openRemote" data-name="${esc(s.name)}">📺 Open screen</button>` : ''}
          ${s.isHost ? '' : `<button class="icon-btn" data-act="kick" data-p="${i}" aria-label="Remove">✕</button>`}
        </span>` : ''}
      </div>`;
    }).join('');
    app.innerHTML = `
      <section class="setup lobby">
        <div class="room-code">Room code<b>${esc(ui.roomCode)}</b></div>
        <p class="small">Others open the game, tap <b>Join a room</b> and type this code, or use this link:</p>
        <div class="seat">
          <input class="link-box" readonly value="${esc(link)}" aria-label="Invite link">
          <button data-act="copyLink" data-link="${esc(link)}">Copy</button>
        </div>
        <h2>Players (${list.length}/${MAX_SEATS}) <span class="small">in turn order</span></h2>
        <div class="lobby-list">${rows}</div>
        ${host && list.length < MAX_SEATS ? `
          <div class="remote-add">
            <div class="seat">
              <input id="remoteName" maxlength="14" placeholder="Remote player's name">
              <button data-act="addRemote">📺 Add Remote seat</button>
            </div>
            <p class="small">For someone watching over Google Meet: their seat is played from this computer, in a separate tab you share in Meet.</p>
          </div>` : ''}
        ${host ? `
          <label>Characters
            <select data-change="charMode">
              <option value="choose" ${choose ? 'selected' : ''}>Everyone chooses</option>
              <option value="random" ${!choose ? 'selected' : ''}>Deal randomly</option>
            </select>
          </label>
          <label>Game length
            <select data-change="bosses">${TMNT.BOSS_COUNTS.map((b) => `<option value="${b}" ${b === ui.settings.bosses ? 'selected' : ''}>${b} Bosses${b === 11 ? ' (full game)' : ''}</option>`).join('')}</select>
          </label>
          ${ui.error ? `<p class="error">${esc(ui.error)}</p>` : ''}
          <div class="stack">
            <button class="primary big" data-act="startOnline" ${n >= TMNT.MIN_PLAYERS && n <= MAX_SEATS ? '' : 'disabled'}>Start</button>
            ${n < TMNT.MIN_PLAYERS ? `<p class="small">Waiting for at least ${TMNT.MIN_PLAYERS} players…</p>` : ''}
          </div>`
        : `<p class="small">Game length: ${ui.settings.bosses} Bosses. Waiting for the host to start…</p>
           ${ui.error ? `<p class="error">${esc(ui.error)}</p>` : ''}`}
        <div class="stack"><button class="link" data-act="leaveRoom">Leave room</button></div>
      </section>`;
  }

  // Room bar on the board: who's connected, and (host) skip someone who dropped out.
  function renderRoomBar(v) {
    const lob = ui.mode === 'host' ? publicLobby() : ui.lobby;
    const blocking = new Set();
    if (v.pending) v.pending.forEach((pr) => { if (!(pr.options && pr.player === v.you)) blocking.add(pr.player); });
    if (!v.pending) blocking.add(v.turn);
    const gone = lob.map((s, i) => ({ s, i })).filter(({ s, i }) => !s.connected && i !== v.you);
    return `<div class="seatbar">
      <span class="small">Room <b>${esc(ui.roomCode)}</b></span>
      ${lob.map((s, i) => `<span class="seatbtn static ${s.connected ? '' : 'gone'}" style="--pc:${charColor(v.players[i] ? v.players[i].character : '')}">${s.connected ? '' : '📴 '}${s.isRemote ? '📺 ' : ''}${esc(s.name)}</span>`).join('')}
      ${ui.mode === 'host' ? lob.filter((s) => s.isRemote).map((s) => `<button class="icon-btn" data-act="openRemote" data-name="${esc(s.name)}">📺 Open ${esc(s.name)}'s screen</button>`).join('') : ''}
      ${ui.mode === 'host' ? gone.filter(({ i }) => blocking.has(i)).map(({ s, i }) => `
        <span class="gone-note">${esc(s.name)} has lost connection. <button class="icon-btn" data-act="skipSeat" data-p="${i}">Skip for them</button></span>`).join('') : ''}
    </div>`;
  }

  // ---------- Drawing ----------
  function render() {
    const pages = { title: renderTitle, setup: renderSetup, hostStart: renderHostStart, join: () => renderJoin() };
    if (pages[ui.screen]) { modalEl.classList.add('hidden'); return pages[ui.screen](); }
    if (ui.screen === 'joining') return;
    if (ui.screen === 'remoteWait') { modalEl.classList.add('hidden'); return renderRemoteWait(); }
    if (ui.screen === 'lobby') { renderLobby(); return renderModal(null); }
    if ((ui.mode === 'guest' || ui.mode === 'remote') && !ui.guestView) return;
    renderGame();
    if (ui.mode === 'remote') numberChoices();
  }

  // ---------- Taps and clicks ----------
  function handle(el) {
    const a = el.dataset.act;
    const uid = el.dataset.uid;
    switch (a) {
      case 'toSetup': ui.screen = 'setup'; ui.error = ''; return render();
      case 'toTitle': if (ui.mode === 'guest') session.del('tmnt.lastJoin'); leaveOnline(); ui.screen = 'title'; ui.modal = null; ui.error = ''; return render();
      case 'start': return startGame();
      case 'playAgain':
        ui.modal = null;
        if (ui.mode === 'host') { ui.state = null; ui.screen = 'lobby'; return hostTick(); }
        ui.screen = 'setup'; ui.state = null; return render();
      case 'toHost': ui.screen = 'hostStart'; ui.error = ''; return render();
      case 'toJoin': ui.screen = 'join'; ui.error = ''; return render();
      case 'createRoom': {
        const name = document.getElementById('name').value.trim();
        if (!name) { ui.error = 'Type your name first.'; return render(); }
        if (!window.Net || !Net.available()) { ui.error = 'Online play could not load. Check your internet connection and reload the page.'; return render(); }
        store.set('tmnt.name', name);
        return startHosting(name);
      }
      case 'resumeHost': {
        const saved = store.get('tmnt.hostSave');
        if (!saved) return render();
        if (!window.Net || !Net.available()) { ui.error = 'Online play could not load. Check your internet connection and reload the page.'; return render(); }
        return startHosting(saved.lobby.find((x) => x.isHost).name, saved);
      }
      case 'discardSave': store.del('tmnt.hostSave'); return render();
      case 'joinRoom': {
        const name = document.getElementById('name').value.trim();
        const code = document.getElementById('code').value.trim().toUpperCase();
        if (!name) { ui.error = 'Type your name first.'; return renderJoin(code); }
        if (!/^[A-Z]{4}$/.test(code)) { ui.error = 'Room codes are 4 letters.'; return renderJoin(code); }
        if (!window.Net || !Net.available()) { ui.error = 'Online play could not load. Check your internet connection and reload the page.'; return renderJoin(code); }
        store.set('tmnt.name', name);
        return connectToRoom(name, code);
      }
      case 'rejoin': {
        const j = ui.lastJoin || session.get('tmnt.lastJoin');
        if (!j) return render();
        return connectToRoom(j.name, j.code);
      }
      case 'leaveRoom': session.del('tmnt.lastJoin'); leaveOnline(); ui.screen = 'title'; ui.error = ''; return render();
      case 'copyLink': {
        const link = el.dataset.link;
        const box = app.querySelector('.link-box');
        if (navigator.clipboard) navigator.clipboard.writeText(link).then(() => { el.textContent = 'Copied!'; }, () => box && box.select());
        else if (box) box.select();
        return;
      }
      case 'seatUp': case 'seatDown': {
        const i = +el.dataset.p;
        const j = a === 'seatUp' ? i - 1 : i + 1;
        if (j < 0 || j >= ui.lobby.length) return;
        [ui.lobby[i], ui.lobby[j]] = [ui.lobby[j], ui.lobby[i]];
        ui.mySeat = ui.lobby.findIndex((x) => x.isHost);
        return hostTick();
      }
      case 'kick': {
        const i = +el.dataset.p;
        const x = ui.lobby[i];
        if (!x || x.isHost) return;
        if (x.conn && x.conn.open) { x.conn.send({ t: 'kicked' }); const c = x.conn; setTimeout(() => c.close(), 300); }
        ui.lobby.splice(i, 1);
        ui.mySeat = ui.lobby.findIndex((y) => y.isHost);
        return hostTick();
      }
      case 'startOnline': return startOnlineGame();
      case 'addRemote': {
        const box = document.getElementById('remoteName');
        ui.error = addRemoteSeat(box ? box.value.trim() : '');
        return hostTick();
      }
      case 'openRemote': return openRemote(el.dataset.name);
      case 'skipSeat': return hostSkip(+el.dataset.p);
      case 'menu': ui.modal = { type: 'menu' }; return render();
      case 'showLog': ui.modal = { type: 'log' }; return render();
      case 'showDestroyed': ui.modal = { type: 'destroyed' }; return render();
      case 'showPlayer': ui.modal = { type: 'player', p: +el.dataset.p }; return render();
      case 'showDiscard': ui.modal = { type: 'discard', p: +el.dataset.p }; return render();
      case 'closeModal': ui.modal = null; return render();
      case 'reveal': ui.revealedSeat = seat(); window.scrollTo(0, 0); return render();
      case 'viewSeat': ui.viewSeat = el.dataset.p === 'auto' ? null : +el.dataset.p; ui.error = ''; return render();
      case 'play': return act({ type: 'play', uid });
      case 'playAll': return act({ type: 'playAll' });
      case 'undo': return act({ type: 'undo' });
      case 'buyLineup': return act({ type: 'buy', from: 'lineup', uid });
      case 'buyPizza': return act({ type: 'buy', from: 'pizza' });
      case 'buyBoss': return act({ type: 'buy', from: 'boss' });
      case 'endTurn': {
        const v = currentView();
        const you = v.players[v.you];
        const hasLoc = [...you.inPlay, ...you.played].some((c) => CARDS[c.id].types.includes('Location'));
        if (hasLoc && v.available > 0) { ui.tokens = {}; ui.modal = { type: 'tokens' }; return render(); }
        return act({ type: 'endTurn', tokens: {} });
      }
      case 'tok': {
        const d = +el.dataset.d;
        ui.tokens[uid] = Math.max(0, (ui.tokens[uid] || 0) + d);
        return render();
      }
      case 'endTurnNow': ui.modal = null; return act({ type: 'endTurn', tokens: { ...ui.tokens } });
      case 'answer': return act({ type: 'choose', value: [el.dataset.value] });
      case 'skip': return act({ type: 'choose', value: [] });
      case 'toggle': {
        const val = el.dataset.value;
        ui.picked = ui.picked.includes(val) ? ui.picked.filter((x) => x !== val) : [...ui.picked, val];
        return render();
      }
      case 'confirm': return act({ type: 'choose', value: ui.picked.slice() });
      default:
    }
  }

  // Power breakdown: a tap opens or closes it, a long press opens it, a tap
  // anywhere else closes it. (On a computer, hovering shows it too.)
  let powerHold = null;
  let powerHoldUntil = 0;
  document.addEventListener('pointerdown', (e) => {
    const p = e.pointerType !== 'mouse' && e.target.closest('[data-power]');
    if (!p) return;
    clearTimeout(powerHold);
    powerHold = setTimeout(() => { setPowerOpen(p.dataset.power); powerHoldUntil = Date.now() + 1000; }, 400);
  });
  const stopPowerHold = () => clearTimeout(powerHold);
  document.addEventListener('pointerup', stopPowerHold);
  document.addEventListener('pointercancel', stopPowerHold);
  document.addEventListener('contextmenu', (e) => { if (e.target.closest('[data-power]')) e.preventDefault(); });
  document.addEventListener('click', (e) => {
    const p = e.target.closest('[data-power]');
    if (p) { if (Date.now() > powerHoldUntil) setPowerOpen(ui.powerOpen === p.dataset.power ? false : p.dataset.power); return; }
    if (ui.powerOpen) setPowerOpen(false);
  });

  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-act]');
    if (!el || el.disabled || el.classList.contains('off')) return;
    if (window.TMNT_ZOOM) TMNT_ZOOM.hidePop();
    handle(el);
  });
  document.addEventListener('keydown', (e) => {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('.card[data-act], [role="button"][data-act]')) { e.preventDefault(); e.target.click(); }
    if (e.key === 'Escape' && ui.modal) { ui.modal = null; render(); }
    if (ui.mode === 'remote' && !e.target.matches('input, select, textarea')) remoteKey(e);
  });
  modalEl.addEventListener('click', (e) => { if (e.target === modalEl && !(ui.modal && ui.modal.type === 'lost')) { ui.modal = null; render(); } });

  // Drop-down changes in the lobby.
  document.addEventListener('change', (e) => {
    const el = e.target.closest('[data-change]');
    if (!el) return;
    const what = el.dataset.change;
    if (what === 'pickChar') {
      const c = el.value || null;
      if (ui.mode === 'host') { setCharacter(+el.dataset.p, c); return hostTick(); }
      if (ui.mode === 'guest' && ui.net) ui.net.send({ t: 'pick', character: c });
    }
    if (what === 'charMode' && ui.mode === 'host') { ui.settings.charMode = el.value; return hostTick(); }
    if (what === 'bosses' && ui.mode === 'host') { ui.settings.bosses = +el.value; return hostTick(); }
  });

  // Defense countdowns tick down on screen.
  setInterval(() => {
    document.querySelectorAll('.countdown').forEach((el) => {
      el.textContent = Math.max(0, Math.ceil((+el.dataset.deadline - Date.now()) / 1000)) + 's';
    });
  }, 250);

  // For testing from the browser console (the host already holds the whole game).
  window.TMNT_UI = ui;
  window.TMNT_HOST_TICK = () => hostTick();

  // Opened from an invite link: go straight to the Join screen.
  if (new URLSearchParams(location.search).get('join')) ui.screen = 'join';
  // Opened as a Remote screen from the host's lobby.
  if (new URLSearchParams(location.search).get('remote')) startRemoteScreen(new URLSearchParams(location.search).get('remote'));

  render();
})();
