// TMNT Deck-Building — game rules.
// This file knows nothing about screens or buttons. It holds the game state and
// the rules for changing it, so the same code can run on the host in online play.
//
// STAGE 1: the turn loop only. Every card gives its plain Power; card effects,
// Boss attacks, Duration and Location abilities come in stage 2.

(function (root) {
  'use strict';

  const { CARDS, CHARS, MAIN_DECK_LIST, BOSS_ORDER } =
    (typeof module !== 'undefined' && module.exports) ? require('./cards.js') : root.TMNT_CARDS;

  const HAND_SIZE = 5;
  const LINE_UP_SIZE = 5;
  const START_NINJA = 6;
  const START_HENCHMEN = 3;
  const MIN_PLAYERS = 3;
  const MAX_PLAYERS = 6;
  const BOSS_COUNTS = [5, 7, 9, 11];
  const TOKENS_FOR_SECONDARY = 10;

  // ---------- Random numbers (seeded, so games and tests can be replayed) ----------

  function nextRandom(state) {
    // mulberry32
    state.seed = (state.seed + 0x6D2B79F5) | 0;
    let t = state.seed;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  function shuffleInPlace(state, a) {
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(nextRandom(state) * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  // ---------- Card instances ----------
  // Every physical card gets a unique id ("c17"); state.cards maps it to its card id.

  function makeCard(state, cardId) {
    if (!CARDS[cardId]) throw new Error(`Unknown card ${cardId}`);
    const uid = 'c' + (state.nextUid++);
    state.cards[uid] = cardId;
    return uid;
  }

  function cardOf(state, uid) { return CARDS[state.cards[uid]]; }
  function hasType(card, type) { return card.types.includes(type); }
  function staysInPlay(card) { return hasType(card, 'Location') || card.id === 'taser-weapons'; }

  // ---------- Boss stack ----------

  // Picks and orders the Bosses for a game of `count` Bosses.
  // Old Hob is always first and Super Shredder always last. The middle Bosses are
  // grouped by cost; with fewer than 11 Bosses they are picked evenly across the
  // cost groups. Bosses with the same cost are shuffled.
  function buildBossOrder(state, count) {
    if (!BOSS_COUNTS.includes(count)) throw new Error(`Boss count must be one of ${BOSS_COUNTS.join(', ')}.`);
    const first = BOSS_ORDER[0];
    const last = BOSS_ORDER[BOSS_ORDER.length - 1];
    const middle = BOSS_ORDER.slice(1, -1);
    const costs = [...new Set(middle.map((id) => CARDS[id].cost))].sort((a, b) => a - b);
    const groups = costs.map((c) => shuffleInPlace(state, middle.filter((id) => CARDS[id].cost === c)));

    const need = count - 2;
    const chosen = [];
    // Keep taking passes over the groups; in each pass pick from groups spread evenly.
    while (chosen.length < need) {
      const open = groups.filter((g) => g.length > 0);
      const take = Math.min(need - chosen.length, open.length);
      const picks = new Set();
      for (let i = 0; i < take; i++) {
        picks.add(take === 1 ? 0 : Math.round((i * (open.length - 1)) / (take - 1)));
      }
      for (const idx of picks) chosen.push(open[idx].shift());
    }
    // Sort by cost; groups were already shuffled, so ties keep their shuffled order.
    const order = [];
    for (const c of costs) for (const id of chosen) if (CARDS[id].cost === c) order.push(id);
    return [first, ...order, last];
  }

  // ---------- Setup ----------

  // options: { players: [{ name, character }], seed, bossCount }
  function createGame(options) {
    const players = options.players || [];
    if (players.length < MIN_PLAYERS || players.length > MAX_PLAYERS) {
      throw new Error(`The game needs ${MIN_PLAYERS}–${MAX_PLAYERS} players.`);
    }
    const chars = players.map((p) => p.character);
    for (const c of chars) if (!CHARS[c]) throw new Error(`Unknown Character ${c}.`);
    if (new Set(chars).size !== chars.length) throw new Error('Two players have the same Character.');

    const state = {
      seed: (options.seed ?? Math.floor(Math.random() * 2 ** 31)) | 0,
      nextUid: 1,
      cards: {},
      players: [],
      mainDeck: [],
      lineUp: [],
      pizza: [],
      henchmen: [],
      activeBoss: null,
      bossStack: [],
      destroyed: [],
      turn: 0,
      turnNumber: 1,
      power: 0,
      spent: 0,
      bossDefeatedThisTurn: false,
      log: [],
      over: null,
    };

    // Supplies
    for (let i = 0; i < CARDS['henchmen'].copies; i++) state.henchmen.push(makeCard(state, 'henchmen'));
    for (let i = 0; i < CARDS['pizza-party'].copies; i++) state.pizza.push(makeCard(state, 'pizza-party'));
    for (const id of MAIN_DECK_LIST) {
      for (let i = 0; i < CARDS[id].copies; i++) state.mainDeck.push(makeCard(state, id));
    }
    shuffleInPlace(state, state.mainDeck);

    // Players and starting decks
    for (const p of players) {
      const deck = [];
      for (let i = 0; i < START_NINJA; i++) deck.push(makeCard(state, 'ninja-strike'));
      deck.push(makeCard(state, CHARS[p.character].signature));
      for (let i = 0; i < START_HENCHMEN; i++) deck.push(state.henchmen.pop());
      shuffleInPlace(state, deck);
      state.players.push({
        name: p.name,
        character: p.character,
        deck,
        hand: [],
        discard: [],
        played: [],
        inPlay: [],
        tokens: {},
        unusedPower: 0,
      });
    }

    // Bosses: the first one starts face up.
    const bossIds = buildBossOrder(state, options.bossCount ?? 11);
    const bossUids = bossIds.map((id) => makeCard(state, id));
    state.activeBoss = bossUids.shift();
    state.bossStack = bossUids;

    refillLineUp(state);
    for (let i = 0; i < state.players.length; i++) drawCards(state, i, HAND_SIZE);

    // April goes first; otherwise a random player.
    const april = state.players.findIndex((p) => p.character === 'april');
    state.turn = april >= 0 ? april : Math.floor(nextRandom(state) * state.players.length);

    log(state, `Game started with ${state.players.length} players and ${bossIds.length} Bosses. ${state.players[state.turn].name} goes first.`);
    log(state, `${cardOf(state, state.activeBoss).name} is the first Boss.`);
    return state;
  }

  function log(state, text) { state.log.push(text); }

  // ---------- Drawing and the Line-Up ----------

  // Draws up to n cards. When the deck runs out, the discard pile is shuffled
  // to make a new deck (only at that moment, never earlier).
  function drawCards(state, p, n) {
    const pl = state.players[p];
    let drawn = 0;
    for (let i = 0; i < n; i++) {
      if (pl.deck.length === 0) {
        if (pl.discard.length === 0) break;
        pl.deck = shuffleInPlace(state, pl.discard);
        pl.discard = [];
      }
      pl.hand.push(pl.deck.shift());
      drawn++;
    }
    return drawn;
  }

  // Fills empty Line-Up spaces up to 5. Returns false if the main deck ran out.
  function refillLineUp(state) {
    while (state.lineUp.length < LINE_UP_SIZE) {
      if (state.mainDeck.length === 0) return false;
      state.lineUp.push(state.mainDeck.shift());
    }
    return true;
  }

  // ---------- Costs ----------

  function available(state) { return state.power - state.spent; }

  function bossCost(state) {
    if (!state.activeBoss) return null;
    return cardOf(state, state.activeBoss).cost;
  }

  // ---------- Actions ----------

  function requireTurn(state, p) {
    if (state.over) throw new Error('The game is over.');
    if (p !== state.turn) throw new Error("It isn't your turn.");
  }

  function playCard(state, p, uid) {
    requireTurn(state, p);
    const pl = state.players[p];
    const i = pl.hand.indexOf(uid);
    if (i < 0) throw new Error('That card is not in your hand.');
    pl.hand.splice(i, 1);
    pl.played.push(uid);
    const card = cardOf(state, uid);
    state.power += card.power;
    log(state, `${pl.name} played ${card.name}${card.power ? ` (+${card.power} Power)` : ''}.`);
  }

  // Plays every card in hand that only gives Power and has no other effect.
  function playAllBasic(state, p) {
    requireTurn(state, p);
    const basics = state.players[p].hand.filter((uid) => {
      const c = cardOf(state, uid);
      return !c.effect && c.power > 0;
    });
    for (const uid of basics) playCard(state, p, uid);
    return basics.length;
  }

  // from: 'lineup' | 'pizza' | 'boss'. uid is needed for the Line-Up.
  function buyCard(state, p, from, uid) {
    requireTurn(state, p);
    const pl = state.players[p];
    let card, cost, take;
    if (from === 'lineup') {
      const i = state.lineUp.indexOf(uid);
      if (i < 0) throw new Error('That card is not in the Line-Up.');
      card = cardOf(state, uid);
      cost = card.cost;
      take = () => state.lineUp.splice(i, 1)[0];
    } else if (from === 'pizza') {
      if (state.pizza.length === 0) throw new Error('The Pizza Party pile is empty.');
      card = CARDS['pizza-party'];
      cost = card.cost;
      take = () => state.pizza.pop();
    } else if (from === 'boss') {
      if (!state.activeBoss) throw new Error('There is no Boss to defeat right now.');
      card = cardOf(state, state.activeBoss);
      cost = bossCost(state);
      take = () => { const b = state.activeBoss; state.activeBoss = null; return b; };
    } else {
      throw new Error('Unknown place to buy from.');
    }
    if (available(state) < cost) throw new Error(`Not enough Power: ${card.name} costs ${cost}, you have ${available(state)}.`);

    state.spent += cost;
    pl.discard.push(take());
    if (from === 'boss') {
      state.bossDefeatedThisTurn = true;
      log(state, `${pl.name} defeated ${card.name}!`);
      if (card.id === 'super-shredder') endGame(state, 'Super Shredder was defeated.');
    } else {
      log(state, `${pl.name} bought ${card.name} for ${cost}.`);
    }
  }

  // tokens: { [locationUid]: n } — leftover Power to put on your Locations.
  function endTurn(state, p, tokens = {}) {
    requireTurn(state, p);
    const pl = state.players[p];

    // a. Tokens from leftover Power
    let toTokens = 0;
    for (const [loc, n] of Object.entries(tokens)) {
      if (!Number.isInteger(n) || n < 0) throw new Error('Tokens must be a whole number.');
      if (n === 0) continue;
      if (!pl.inPlay.includes(loc) || !hasType(cardOf(state, loc), 'Location')) {
        throw new Error('Tokens can only go on your Locations in play.');
      }
      toTokens += n;
    }
    if (toTokens > available(state)) throw new Error('Not enough leftover Power for those tokens.');
    for (const [loc, n] of Object.entries(tokens)) {
      if (n > 0) {
        pl.tokens[loc] = (pl.tokens[loc] || 0) + n;
        log(state, `${pl.name} put ${n} token${n === 1 ? '' : 's'} on ${cardOf(state, loc).name}.`);
      }
    }
    pl.unusedPower = available(state) - toTokens;

    // c. Clean up: Locations (and Taser Weapons) stay in play; everything else is discarded.
    for (const uid of pl.played) {
      if (staysInPlay(cardOf(state, uid))) pl.inPlay.push(uid);
      else pl.discard.push(uid);
    }
    pl.played = [];
    pl.discard.push(...pl.hand);
    pl.hand = [];

    // d. New hand
    drawCards(state, p, HAND_SIZE);

    // e. Refill the Line-Up
    if (!refillLineUp(state)) {
      endGame(state, 'The Line-Up could not be refilled.');
      return;
    }

    // f. Next Boss
    if (state.bossDefeatedThisTurn) {
      if (state.bossStack.length === 0) {
        endGame(state, 'There are no Bosses left.');
        return;
      }
      state.activeBoss = state.bossStack.shift();
      log(state, `${cardOf(state, state.activeBoss).name} appears!`);
    }

    // Next player
    state.turn = (state.turn + 1) % state.players.length;
    if (state.turn === 0) state.turnNumber++;
    state.power = 0;
    state.spent = 0;
    state.bossDefeatedThisTurn = false;
    log(state, `${state.players[state.turn].name}'s turn.`);
  }

  // ---------- Scoring ----------

  function ownedCards(pl) {
    return [...pl.deck, ...pl.hand, ...pl.discard, ...pl.played, ...pl.inPlay];
  }

  function scorePlayer(state, p) {
    const owned = ownedCards(state.players[p]).map((uid) => cardOf(state, uid));
    const bossCards = owned.filter((c) => c.boss);
    const bossVP = bossCards.reduce((s, c) => s + c.vp, 0);
    const cardVP = owned.filter((c) => !c.boss).reduce((s, c) => s + c.vp, 0);
    const henchmen = owned.filter((c) => c.id === 'henchmen').length;
    const chrell = owned.filter((c) => c.id === 'chrell').length;
    const bonusVP = chrell * 2 * Math.floor(henchmen / 3);
    return { player: p, vp: bossVP + cardVP + bonusVP, bossVP, cardVP, bonusVP, bosses: bossCards.length };
  }

  function endGame(state, reason) {
    const scores = state.players.map((_, p) => scorePlayer(state, p));
    const best = Math.max(...scores.map((s) => s.vp));
    let top = scores.filter((s) => s.vp === best);
    const mostBosses = Math.max(...top.map((s) => s.bosses));
    top = top.filter((s) => s.bosses === mostBosses);
    state.over = { reason, scores, winners: top.map((s) => s.player) };
    log(state, `Game over: ${reason}`);
  }

  // ---------- What each player is allowed to see ----------

  function viewFor(state, p) {
    const card = (uid) => ({ uid, id: state.cards[uid] });
    return {
      you: p,
      turn: state.turn,
      turnNumber: state.turnNumber,
      power: state.power,
      spent: state.spent,
      lineUp: state.lineUp.map(card),
      pizzaLeft: state.pizza.length,
      henchmenLeft: state.henchmen.length,
      mainDeckLeft: state.mainDeck.length,
      activeBoss: state.activeBoss ? card(state.activeBoss) : null,
      activeBossCost: bossCost(state),
      bossesLeft: state.bossStack.length,
      destroyed: state.destroyed.map(card),
      players: state.players.map((pl, i) => ({
        name: pl.name,
        character: pl.character,
        deckCount: pl.deck.length,
        handCount: pl.hand.length,
        hand: i === p ? pl.hand.map(card) : null,
        discard: pl.discard.map(card),
        played: pl.played.map(card),
        inPlay: pl.inPlay.map(card),
        tokens: { ...pl.tokens },
      })),
      log: state.log.slice(-30),
      over: state.over,
    };
  }

  // ---------- One entry point for moves (used by online play later) ----------
  // { type: 'play', uid } | { type: 'playAll' } | { type: 'buy', from, uid } | { type: 'endTurn', tokens }
  function applyAction(state, p, action) {
    if (!action) throw new Error('Missing action.');
    if (action.type === 'play') return playCard(state, p, action.uid);
    if (action.type === 'playAll') return playAllBasic(state, p);
    if (action.type === 'buy') return buyCard(state, p, action.from, action.uid);
    if (action.type === 'endTurn') return endTurn(state, p, action.tokens || {});
    throw new Error('Unknown action.');
  }

  const TMNT = {
    HAND_SIZE, LINE_UP_SIZE, MIN_PLAYERS, MAX_PLAYERS, BOSS_COUNTS, TOKENS_FOR_SECONDARY,
    CARDS, CHARS,
    createGame, buildBossOrder, cardOf, hasType, available, bossCost,
    drawCards, refillLineUp, playCard, playAllBasic, buyCard, endTurn,
    scorePlayer, ownedCards, viewFor, applyAction, nextRandom,
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = TMNT;
  else root.TMNT = TMNT;
})(typeof window !== 'undefined' ? window : globalThis);
