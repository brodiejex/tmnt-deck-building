// Stage 1 test table: one screen that controls every seat.
// This is a throwaway screen for trying the rules; the real screens come in stage 3.

(function () {
  'use strict';
  const { CARDS, CHARS } = TMNT;
  const app = document.getElementById('app');
  let state = null;
  let error = '';

  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const cardOf = (uid) => CARDS[state.cards[uid]];

  // ---------- Setup screen ----------
  function renderSetup() {
    const charIds = Object.keys(CHARS);
    const seat = (i) => `
      <label>Player ${i + 1}: <input data-name="${i}" value="Player ${i + 1}" size="10">
        <select data-char="${i}">${charIds.map((c, j) => `<option value="${c}" ${j === i ? 'selected' : ''}>${esc(CHARS[c].name)}</option>`).join('')}</select>
      </label>`;
    app.innerHTML = `
      <section class="setup">
        <h2>New game</h2>
        <label>Players: <select id="count">${[3, 4, 5, 6].map((n) => `<option ${n === 3 ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
        <label>Bosses: <select id="bosses">${TMNT.BOSS_COUNTS.map((n) => `<option ${n === 11 ? 'selected' : ''} value="${n}">${n}${n === 11 ? ' (full game)' : ''}</option>`).join('')}</select></label>
        <div id="seats">${[0, 1, 2, 3, 4, 5].map(seat).join('')}</div>
        ${error ? `<p class="error">${esc(error)}</p>` : ''}
        <button class="big" data-action="start">Start game</button>
      </section>`;
    const showSeats = () => {
      const n = +document.getElementById('count').value;
      document.querySelectorAll('#seats label').forEach((el, i) => { el.style.display = i < n ? '' : 'none'; });
    };
    document.getElementById('count').onchange = showSeats;
    showSeats();
  }

  function startGame() {
    const n = +document.getElementById('count').value;
    const players = [];
    for (let i = 0; i < n; i++) {
      players.push({
        name: document.querySelector(`[data-name="${i}"]`).value.trim() || `Player ${i + 1}`,
        character: document.querySelector(`[data-char="${i}"]`).value,
      });
    }
    try {
      state = TMNT.createGame({ players, bossCount: +document.getElementById('bosses').value });
      error = '';
    } catch (e) {
      error = e.message;
      renderSetup();
      return;
    }
    render();
  }

  // ---------- Game screen ----------
  function cardTile(uid, buttons = '', extra = '') {
    const c = cardOf(uid);
    const typeClass = c.types.map((t) => 't-' + t).join(' ');
    return `
      <div class="card ${typeClass} ${c.boss ? 'boss' : ''}">
        <div class="name">${esc(c.name)}</div>
        <div class="types">${esc(c.boss ? 'Boss - ' + c.types.join(' - ') : c.types.join(' - '))}</div>
        <div class="text">${esc(c.text)}</div>
        ${c.effect ? `<div class="todo">Stage 1: gives +${c.power} Power only</div>` : ''}
        <div class="nums"><span>🍕 ${c.vp} VP</span><span>🐢 cost ${c.boss ? TMNT.bossCost(state) : c.cost}</span></div>
        ${extra}${buttons}
      </div>`;
  }

  function render() {
    if (!state) return renderSetup();
    const s = state;
    const p = s.turn;
    const pl = s.players[p];
    const avail = TMNT.available(s);
    const over = s.over;
    const btn = (label, action, data, enabled = true) =>
      `<button data-action="${action}" ${data ? `data-uid="${data}"` : ''} ${enabled && !over ? '' : 'disabled'}>${label}</button>`;

    const boss = s.activeBoss
      ? cardTile(s.activeBoss, btn(`Defeat (${TMNT.bossCost(s)})`, 'buyBoss', '', avail >= TMNT.bossCost(s)))
      : `<p>No Boss right now. The next one appears at the end of this turn.</p>`;

    const locations = pl.inPlay.filter((u) => cardOf(u).types.includes('Location'));
    const tokenInputs = locations.length
      ? `<div>Put leftover Power on Locations: ${locations.map((u) => `${esc(cardOf(u).name)} <input type="number" min="0" value="0" data-token="${u}" style="width:4em">`).join(' ')}</div>`
      : '';

    const scores = s.players.map((_, i) => TMNT.scorePlayer(s, i));

    app.innerHTML = `
      ${over ? renderGameOver() : ''}
      ${error ? `<p class="error">${esc(error)}</p>` : ''}
      <section class="status">
        <span class="who" style="color:${CHARS[pl.character].color}">${esc(pl.name)} (${esc(CHARS[pl.character].name)})</span>
        <span>Round ${s.turnNumber}</span>
        <span>Power: <span class="power">${avail}</span> <small>(${s.power} made, ${s.spent} spent)</small></span>
        <span>Main deck: ${s.mainDeck.length}</span>
        <span>Bosses left after this one: ${s.bossStack.length}</span>
      </section>

      <div class="cols">
        <section>
          <h2>Line-Up</h2>
          <div class="row">${s.lineUp.map((u) => cardTile(u, btn(`Buy (${cardOf(u).cost})`, 'buyLineup', u, avail >= cardOf(u).cost))).join('')}</div>
        </section>
        <section>
          <h2>Boss</h2>
          ${boss}
          <h2 style="margin-top:12px">Pizza Party (${s.pizza.length} left)</h2>
          ${btn('Buy Pizza Party (3)', 'buyPizza', '', avail >= 3 && s.pizza.length > 0)}
        </section>
      </div>

      <section>
        <h2>${esc(pl.name)}'s hand</h2>
        <div class="row">${pl.hand.map((u) => cardTile(u, btn('Play', 'play', u))).join('') || '<p>No cards in hand.</p>'}</div>
        <p>${btn('Play all Power cards', 'playAll')} ${btn('Play whole hand', 'playHand')}</p>
        <h2>Played this turn</h2>
        <div class="row">${pl.played.map((u) => cardTile(u)).join('') || '<p>Nothing yet.</p>'}</div>
        ${tokenInputs}
        <p>${btn('End turn', 'endTurn')}</p>
      </section>

      <div class="cols">
        <section>
          <h2>Players</h2>
          <table class="players">
            <tr><th>Player</th><th>Deck</th><th>Hand</th><th>Discard</th><th>Bosses</th><th>VP now</th><th>Locations</th></tr>
            ${s.players.map((x, i) => `
              <tr class="${i === p ? 'active' : ''}">
                <td style="color:${CHARS[x.character].color}"><b>${esc(x.name)}</b><br><small>${esc(CHARS[x.character].name)}</small></td>
                <td>${x.deck.length}</td><td>${x.hand.length}</td><td>${x.discard.length}</td>
                <td>${scores[i].bosses}</td><td>${scores[i].vp}</td>
                <td>${x.inPlay.map((u) => `<span class="chip">${esc(cardOf(u).name)}${x.tokens[u] ? ` · ${x.tokens[u]} tokens` : ''}</span>`).join('') || '—'}</td>
              </tr>`).join('')}
          </table>
        </section>
        <section>
          <h2>Log</h2>
          <div class="log">${s.log.slice().reverse().map((l) => `<div>${esc(l)}</div>`).join('')}</div>
        </section>
      </div>`;
  }

  function renderGameOver() {
    const o = state.over;
    const names = o.winners.map((i) => state.players[i].name).join(' and ');
    const rows = o.scores.slice().sort((a, b) => b.vp - a.vp).map((sc) => {
      const x = state.players[sc.player];
      return `<tr><td><b>${esc(x.name)}</b> (${esc(CHARS[x.character].name)})</td><td>${sc.vp}</td><td>${sc.bossVP} (${sc.bosses} Bosses)</td><td>${sc.cardVP}</td><td>${sc.bonusVP}</td></tr>`;
    }).join('');
    return `
      <section>
        <h2>Game over: ${esc(o.reason)}</h2>
        <p class="who">${o.winners.length > 1 ? 'Shared win' : 'Winner'}: ${esc(names)}</p>
        <table class="players"><tr><th>Player</th><th>Total VP</th><th>From Bosses</th><th>From cards</th><th>Bonus</th></tr>${rows}</table>
        <p><button class="big" data-action="newGame">New game</button></p>
      </section>`;
  }

  // ---------- Buttons ----------
  app.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-action]');
    if (!b) return;
    const a = b.dataset.action;
    const uid = b.dataset.uid;
    if (a === 'start') return startGame();
    if (a === 'newGame') { state = null; error = ''; return renderSetup(); }
    const p = state.turn;
    try {
      error = '';
      if (a === 'play') TMNT.playCard(state, p, uid);
      else if (a === 'playAll') TMNT.playAllBasic(state, p);
      else if (a === 'playHand') for (const u of [...state.players[p].hand]) TMNT.playCard(state, p, u);
      else if (a === 'buyLineup') TMNT.buyCard(state, p, 'lineup', uid);
      else if (a === 'buyPizza') TMNT.buyCard(state, p, 'pizza');
      else if (a === 'buyBoss') TMNT.buyCard(state, p, 'boss');
      else if (a === 'endTurn') {
        const tokens = {};
        document.querySelectorAll('[data-token]').forEach((el) => { tokens[el.dataset.token] = parseInt(el.value, 10) || 0; });
        TMNT.endTurn(state, p, tokens);
      }
    } catch (err) {
      error = err.message;
    }
    render();
    if (a === 'endTurn') window.scrollTo(0, 0);
  });

  renderSetup();
})();
