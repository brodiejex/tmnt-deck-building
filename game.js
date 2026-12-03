// TMNT Deck-Building — the game screens.
// The screen only ever draws from TMNT.viewFor(state, seat) (what that player is
// allowed to see) and changes the game by sending actions. In stage 4 those
// actions will travel to the host over the internet; for now every seat is
// played on this one screen (a test game).

(function () {
  'use strict';
  const { CARDS, CHARS } = TMNT;
  const app = document.getElementById('app');
  const modalEl = document.getElementById('modal');
  const GAME_NIGHT = 'https://brodiegames.netlify.app/';

  const ui = {
    screen: 'title',     // 'title' | 'setup' | 'game'
    state: null,          // the full game (only the host has this in online play)
    viewSeat: null,       // null = follow whoever has to act
    picked: [],           // cards/options chosen so far in a multi-pick question
    pickedFor: null,      // which question `picked` belongs to
    modal: null,          // { type: 'tokens' | 'player' | 'destroyed' | 'log' | 'menu', ... }
    tokens: {},
    error: '',
  };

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
  const seat = () => (ui.viewSeat ?? actingSeat(ui.state));

  function act(action) {
    try {
      TMNT.applyAction(ui.state, seat(), action);
      ui.error = '';
    } catch (e) {
      ui.error = e.message;
    }
    ui.picked = [];
    ui.pickedFor = null;
    render();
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
        <div class="stack">
          <button class="primary big" data-act="toSetup">Test game</button>
          <p class="small">Every seat on this screen. Online rooms come in the next stage.</p>
        </div>
        <p class="small links">
          <a href="${GAME_NIGHT}">← Game Night</a> ·
          <a href="debug.html">Test table</a> ·
          <a href="tests/tests.html">Rules checks</a>
        </p>
      </section>`;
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
        <h1 class="logo small-logo">Test game</h1>
        <label>Players
          <select id="count">${[3, 4, 5, 6].map((n) => `<option ${n === count ? 'selected' : ''}>${n}</option>`).join('')}</select>
        </label>
        <div class="seats">${[0, 1, 2, 3, 4, 5].map(seatRow).join('')}</div>
        <label>Game length
          <select id="bosses">${TMNT.BOSS_COUNTS.map((n) => `<option value="${n}" ${n === (saved.bosses || 11) ? 'selected' : ''}>${n} Bosses${n === 11 ? ' (full game)' : ''}</option>`).join('')}</select>
        </label>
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
    localStorage.setItem('tmnt.setup', JSON.stringify({ count: n, names, chars: picks, bosses }));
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
    const s = ui.state;
    const me = seat();
    const v = TMNT.viewFor(s, me);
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
    const scores = v.players.map((_, i) => TMNT.scorePlayer(s, i));
    const strip = v.players.map((pl, i) => `
      <button class="pchip ${i === v.turn ? 'turn' : ''} ${i === me ? 'me' : ''}" style="--pc:${charColor(pl.character)}" data-act="showPlayer" data-p="${i}">
        <span class="pname">${i === v.turn ? '▶ ' : ''}${esc(pl.name)}</span>
        <span class="pchar">${esc(CHARS[pl.character].name)}${v.abilitiesOff[i] ? ' <span class="off-tag">ability off</span>' : ''}</span>
        <span class="pstats">🂠 ${pl.deckCount} · ✋ ${pl.handCount} · 🗑 ${pl.discard.length} · 🍕 ${scores[i].vp} VP</span>
        ${pl.inPlay.length + pl.duration.length ? `<span class="pinplay">${[...pl.inPlay, ...pl.duration].map((c) => `<span class="mini">${esc(CARDS[c.id].name)}${pl.tokens[c.uid] ? ` · ${pl.tokens[c.uid]}` : ''}</span>`).join('')}</span>` : ''}
      </button>`).join('');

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
          <button class="link brand" data-act="menu">🐢 TMNT</button>
          <span>Round ${v.turnNumber}</span>
          <span class="counts">Main deck ${v.mainDeckLeft} · Henchmen ${v.henchmenLeft}</span>
          <span class="spacer"></span>
          <button class="icon-btn" data-act="showDestroyed">Destroyed (${v.destroyed.length})</button>
          <button class="icon-btn" data-act="showLog">Log</button>
        </header>
        ${renderSeatBar(v)}
        ${turnBanner}
        <div class="latest">${esc(v.log[v.log.length - 1] || '')}</div>
        ${ui.error ? `<p class="error">${esc(ui.error)}</p>` : ''}
        ${!myPrompt && waitingOn.length ? `<div class="waiting">Waiting for ${esc(waitingOn.join(', '))} to choose…</div>` : ''}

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
                <div class="power-box">
                  <div class="power-label">Power</div>
                  <div class="power">${myTurn ? avail : '–'}</div>
                  ${myTurn && v.spent ? `<div class="small">${v.power} made · ${v.spent} spent</div>` : ''}
                </div>
                <div class="you-buttons">
                  <button data-act="playAll" ${canAct && you.hand.some((c) => !CARDS[c.id].effect && CARDS[c.id].power > 0) ? '' : 'disabled'}>Play all basic cards</button>
                  <button class="primary" data-act="endTurn" ${canAct ? '' : 'disabled'}>End turn</button>
                </div>
              </div>
              <h2>Your hand <span class="small">${canAct ? 'tap a card to play it' : ''}</span></h2>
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
      ${myTurn && !myPrompt ? `<div class="phone-bar" style="--pc:${charColor(you.character)}">
        <span class="power-label">Power</span><span class="power">${avail}</span>
        <button class="primary" data-act="endTurn" ${canAct ? '' : 'disabled'}>End turn</button>
      </div>` : ''}
      ${myPrompt && !v.over ? renderPrompt(myPrompt, v) : ''}
      ${v.over ? renderGameOver(v) : ''}`;
    renderModal(v);
  }

  // Test-game seat switcher: normally follows whoever has to act.
  function renderSeatBar(v) {
    return `<div class="seatbar">
      <span class="small">Test game · showing</span>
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
    const who = v.players[pr.player];
    return `
      <div class="prompt-sheet ${pr.defense ? 'defense' : ''}">
        <div class="prompt-inner">
          <div class="prompt-head">
            ${pr.sourceId && CARDS[pr.sourceId] ? card(pr.sourceId, { cls: 'source-card' }) : ''}
            <div>
              <div class="small" style="color:${charColor(who.character)}">${esc(who.name)}${pr.source ? ` · ${esc(pr.source)}` : ''}</div>
              <div class="prompt-text">${esc(pr.text)}</div>
              <div class="small">${howMany}</div>
            </div>
          </div>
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
            <button class="primary big" data-act="playAgain">Play again</button>
            <button class="link" data-act="toTitle">Title screen</button>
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
    } else if (m.type === 'destroyed') {
      body = `<h2>Destroyed cards</h2>
        <div class="cards small-cards">${v.destroyed.slice().reverse().map((c) => card(c.id)).join('') || '<p class="small">None yet.</p>'}</div>
        <div class="stack"><button data-act="closeModal">Close</button></div>`;
    } else if (m.type === 'log') {
      body = `<h2>What happened</h2><div class="log tall">${v.log.slice().reverse().map((l) => `<div>${esc(l)}</div>`).join('')}</div>
        <div class="stack"><button data-act="closeModal">Close</button></div>`;
    } else if (m.type === 'menu') {
      body = `<h2>Menu</h2><div class="stack">
        <button data-act="toTitle">Leave this game</button>
        <a class="button-link" href="${GAME_NIGHT}">Game Night</a>
        <button data-act="closeModal">Back to the game</button></div>`;
    }
    modalEl.innerHTML = `<div class="modal-box">${body}</div>`;
    modalEl.classList.remove('hidden');
  }

  // ---------- Drawing ----------
  function render() {
    if (ui.screen === 'title') { modalEl.classList.add('hidden'); return renderTitle(); }
    if (ui.screen === 'setup') { modalEl.classList.add('hidden'); return renderSetup(); }
    renderGame();
  }

  // ---------- Taps and clicks ----------
  function handle(el) {
    const a = el.dataset.act;
    const uid = el.dataset.uid;
    switch (a) {
      case 'toSetup': ui.screen = 'setup'; ui.error = ''; return render();
      case 'toTitle': ui.screen = 'title'; ui.modal = null; ui.state = null; return render();
      case 'start': return startGame();
      case 'playAgain': ui.screen = 'setup'; ui.state = null; ui.modal = null; return render();
      case 'menu': ui.modal = { type: 'menu' }; return render();
      case 'showLog': ui.modal = { type: 'log' }; return render();
      case 'showDestroyed': ui.modal = { type: 'destroyed' }; return render();
      case 'showPlayer': ui.modal = { type: 'player', p: +el.dataset.p }; return render();
      case 'closeModal': ui.modal = null; return render();
      case 'viewSeat': ui.viewSeat = el.dataset.p === 'auto' ? null : +el.dataset.p; ui.error = ''; return render();
      case 'play': return act({ type: 'play', uid });
      case 'playAll': return act({ type: 'playAll' });
      case 'buyLineup': return act({ type: 'buy', from: 'lineup', uid });
      case 'buyPizza': return act({ type: 'buy', from: 'pizza' });
      case 'buyBoss': return act({ type: 'buy', from: 'boss' });
      case 'endTurn': {
        const v = TMNT.viewFor(ui.state, seat());
        const you = v.players[seat()];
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

  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-act]');
    if (!el || el.disabled || el.classList.contains('off')) return;
    if (window.TMNT_ZOOM) TMNT_ZOOM.hidePop();
    handle(el);
  });
  document.addEventListener('keydown', (e) => {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('.card[data-act]')) { e.preventDefault(); e.target.click(); }
    if (e.key === 'Escape' && ui.modal) { ui.modal = null; render(); }
  });
  modalEl.addEventListener('click', (e) => { if (e.target === modalEl) { ui.modal = null; render(); } });

  render();
})();
