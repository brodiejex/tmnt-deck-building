// TMNT Deck-Building — game rules engine.
// This file knows nothing about screens or buttons. It holds the game state and
// the rules for changing it, so the same code can run on the host in online play.
//
// Card effects live in effects.js. When an effect needs a player to decide
// something, it pauses: state.pending holds the question(s), and the game waits
// for a { type: 'choose' } action from that player before carrying on.

(function (root) {
  'use strict';

  const inNode = typeof module !== 'undefined' && module.exports;
  const { CARDS, CHARS, MAIN_DECK_LIST, BOSS_ORDER } = inNode ? require('./cards.js') : root.TMNT_CARDS;
  const FX = () => (inNode ? require('./effects.js') : root.TMNT_EFFECTS);

  const HAND_SIZE = 5;
  const LINE_UP_SIZE = 5;
  const START_NINJA = 6;
  const START_HENCHMEN = 3;
  const MIN_PLAYERS = 3;
  const MAX_PLAYERS = 6;
  const BOSS_COUNTS = [5, 7, 9, 11];
  const TOKENS_FOR_SECONDARY = 10;

  // ---------- Random numbers (seeded, so games and tests can be replayed) ----------

  // Undo: snapshots of the game taken before each of the current player's moves.
  // Anything that shows new information (drawing, revealing, shuffling, rolling,
  // asking another player) clears them, so that move can't be taken back.
  function seen(s) { if (s._undo) s._undo.length = 0; }

  function nextRandom(state) {
    seen(state);
    state.seed = (state.seed + 0x6D2B79F5) | 0; // mulberry32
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

  // ---------- Cards and zones ----------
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
  function log(state, text) { state.log.push(text); }
  function abilityOn(s, p) { return !s.abilitiesOff[p]; }
  function isChar(s, p, c) { return s.players[p].character === c && abilityOn(s, p); }

  const PLAYER_ZONES = ['hand', 'deck', 'discard', 'played', 'inPlay', 'duration'];

  // Where a card is: { list, owner } (owner -1 for shared zones).
  function findCard(s, uid) {
    for (let p = 0; p < s.players.length; p++) {
      for (const z of PLAYER_ZONES) if (s.players[p][z].includes(uid)) return { list: s.players[p][z], owner: p, zone: z };
    }
    for (const z of ['lineUp', 'mainDeck', 'pizza', 'henchmen', 'bossStack', 'destroyed']) {
      if (s[z].includes(uid)) return { list: s[z], owner: -1, zone: z };
    }
    if (s.activeBoss === uid) return { list: null, owner: -1, zone: 'activeBoss' };
    return null;
  }

  // Takes a card out of wherever it is. Returns the owner (or -1).
  function removeCard(s, uid) {
    const f = findCard(s, uid);
    if (!f) return -1;
    if (f.zone === 'activeBoss') { s.activeBoss = null; return -1; }
    f.list.splice(f.list.indexOf(uid), 1);
    if (f.zone === 'inPlay') {
      delete s.players[f.owner].tokens[uid];
      delete s.players[f.owner].taser[uid];
    }
    return f.owner;
  }

  // Puts a card into player q's discard pile (Jennika's Signature goes to the bottom of her deck).
  function toDiscard(s, q, uid) {
    if (s.cards[uid] === 'sig-jennika' && isChar(s, q, 'jennika')) s.players[q].deck.push(uid);
    else s.players[q].discard.push(uid);
  }

  function moveToDiscard(s, uid, q) {
    const owner = removeCard(s, uid);
    toDiscard(s, q ?? owner, uid);
  }

  function destroyCard(s, uid) {
    const owner = removeCard(s, uid);
    if (s.cards[uid] === 'henchmen') {
      // Destroyed Henchmen go back to the Henchmen pile.
      s.henchmen.push(uid);
      log(s, 'A Henchmen was destroyed and went back to the Henchmen pile.');
    } else {
      s.destroyed.push(uid);
      log(s, `${cardOf(s, uid).name} was destroyed.`);
    }
    // Casey Jones: draw an extra card at the end of the turn for each Henchmen destroyed.
    if (s.cards[uid] === 'henchmen' && owner === s.turn && isChar(s, owner, 'casey') && s.turnInfo) s.turnInfo.extraDraws++;
  }

  // Makes sure a player's deck has a card, shuffling their discard pile in if needed.
  function ensureDeck(s, q) {
    const pl = s.players[q];
    if (pl.deck.length === 0 && pl.discard.length > 0) {
      seen(s);
      pl.deck = shuffleInPlace(s, pl.discard);
      pl.discard = [];
    }
    return pl.deck.length > 0;
  }

  function drawCards(s, q, n) {
    let drawn = 0;
    for (let i = 0; i < n; i++) {
      if (!ensureDeck(s, q)) break;
      s.players[q].hand.push(s.players[q].deck.shift());
      drawn++;
    }
    if (drawn) seen(s);
    return drawn;
  }

  function gainHenchman(s, q, where = 'discard') {
    if (s.henchmen.length === 0) { log(s, `No Henchmen left for ${s.players[q].name} to gain.`); return null; }
    const uid = s.henchmen.pop();
    if (where === 'top') s.players[q].deck.unshift(uid);
    else s.players[q].discard.push(uid);
    log(s, `${s.players[q].name} gained a Henchmen${where === 'top' ? ' on top of their deck' : ''}.`);
    return uid;
  }

  function refillLineUp(s) {
    while (s.lineUp.length < LINE_UP_SIZE) {
      if (s.mainDeck.length === 0) return false;
      seen(s);
      s.lineUp.push(s.mainDeck.shift());
    }
    return true;
  }

  // ---------- Boss stack ----------

  // Old Hob first, Super Shredder last; middle Bosses grouped by cost and, for
  // short games, picked evenly across the cost groups. Same-cost Bosses are shuffled.
  function buildBossOrder(state, count) {
    if (!BOSS_COUNTS.includes(count)) throw new Error(`Boss count must be one of ${BOSS_COUNTS.join(', ')}.`);
    const first = BOSS_ORDER[0];
    const last = BOSS_ORDER[BOSS_ORDER.length - 1];
    const middle = BOSS_ORDER.slice(1, -1);
    const costs = [...new Set(middle.map((id) => CARDS[id].cost))].sort((a, b) => a - b);
    const groups = costs.map((c) => shuffleInPlace(state, middle.filter((id) => CARDS[id].cost === c)));
    const need = count - 2;
    const chosen = [];
    while (chosen.length < need) {
      const open = groups.filter((g) => g.length > 0);
      const take = Math.min(need - chosen.length, open.length);
      const picks = new Set();
      for (let i = 0; i < take; i++) picks.add(take === 1 ? 0 : Math.round((i * (open.length - 1)) / (take - 1)));
      for (const idx of picks) chosen.push(open[idx].shift());
    }
    const order = [];
    for (const c of costs) for (const id of chosen) if (CARDS[id].cost === c) order.push(id);
    return [first, ...order, last];
  }

  // ---------- Turn tracking ----------

  function newTurnInfo() {
    return {
      played: [],          // { uid, id, types, cost } for every card played this turn
      gained: [],          // uids bought or gained this turn
      gainedFoe: false,
      bossDiscount: 0,     // Battle Shell
      allyBig: 0,          // Allies that gave 2+ Power (Shredder's rule)
      splinterPower: 0,    // Power from Splinter (can't be used on The Rat King)
      attackOn: false,     // the active Boss's start-of-turn Attack applies this turn
      dodged: false,       // Alopex
      extraDraws: 0,
      borrowed: [],        // cards played from the Line-Up (Usagi) that go back there
      pairTaken: [],       // Bebop/Rocksteady cards that took +3 and can still go up by 2
      pend: { partyAnimal: [], koya: 0, rahzar: 0, tokka: 0, master: 0 },
      perHenchman: 0,      // +1 Power per Henchmen played from now on (Tatsu, Karai, Shredder)
      machineBonus: 0,     // Evil Metalhead (owned): +1 Power per Machine played
      metalheadPaid: false,
      powerParts: [],      // { label, n } for every bit of Power made this turn
      spentParts: [],      // { label, n } for every bit of Power spent this turn
      attackReport: null,  // what the Boss's start-of-turn Attack did (shown in a pop-up)
      flags: {},
    };
  }

  function playedCount(s, pred) { return s.turnInfo.played.filter((e) => pred(CARDS[e.id], e)).length; }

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
      abilitiesOff: {},
      turn: 0,
      turnNumber: 1,
      power: 0,
      spent: 0,
      bossDefeatedThisTurn: false,
      turnInfo: newTurnInfo(),
      pending: null,
      log: [],
      over: null,
    };

    for (let i = 0; i < CARDS['henchmen'].copies; i++) state.henchmen.push(makeCard(state, 'henchmen'));
    for (let i = 0; i < CARDS['pizza-party'].copies; i++) state.pizza.push(makeCard(state, 'pizza-party'));
    for (const id of MAIN_DECK_LIST) for (let i = 0; i < CARDS[id].copies; i++) state.mainDeck.push(makeCard(state, id));
    shuffleInPlace(state, state.mainDeck);

    for (const p of players) {
      const deck = [];
      for (let i = 0; i < START_NINJA; i++) deck.push(makeCard(state, 'ninja-strike'));
      deck.push(makeCard(state, CHARS[p.character].signature));
      for (let i = 0; i < START_HENCHMEN; i++) deck.push(state.henchmen.pop());
      shuffleInPlace(state, deck);
      state.players.push({
        name: p.name, character: p.character,
        deck, hand: [], discard: [], played: [], inPlay: [], duration: [],
        tokens: {}, taser: {}, unusedPower: 0, lastTurnGainedFoe: false,
      });
    }

    const bossIds = buildBossOrder(state, options.bossCount ?? 11);
    const bossUids = bossIds.map((id) => makeCard(state, id));
    state.activeBoss = bossUids.shift();
    state.bossStack = bossUids;

    refillLineUp(state);
    for (let i = 0; i < state.players.length; i++) drawCards(state, i, HAND_SIZE);

    const april = state.players.findIndex((p) => p.character === 'april');
    state.turn = april >= 0 ? april : Math.floor(nextRandom(state) * state.players.length);

    log(state, `Game started with ${state.players.length} players and ${bossIds.length} Bosses. ${state.players[state.turn].name} goes first.`);
    log(state, `${cardOf(state, state.activeBoss).name} is the first Boss.`);
    if (!options.skipStart) runFlow(state, startTurn(state));
    return state;
  }

  // ---------- Choices (the flow runner) ----------
  // Rules that may need a decision are generator functions. They `yield` a
  // question { prompts: [...] }; the runner stores it in state.pending and stops.
  // A 'choose' action supplies the answer and the generator carries on.
  // The running generator is kept off the saved state (not JSON).

  function setFlow(s, gen) {
    Object.defineProperty(s, '_flow', { value: gen, writable: true, configurable: true, enumerable: false });
  }

  function runFlow(s, gen) {
    if (s.pending) throw new Error('Waiting for a choice first.');
    setFlow(s, gen);
    stepFlow(s, undefined);
  }

  function stepFlow(s, input) {
    for (;;) {
      if (s.over) { setFlow(s, null); s.pending = null; return; }
      const r = s._flow.next(input);
      if (r.done) { setFlow(s, null); return; }
      const q = r.value;
      if (!q || !q.prompts || q.prompts.length === 0) { input = q && q.multi ? {} : []; continue; }
      q.prompts.forEach((pr, i) => { pr.id = i; });
      if (q.prompts.some((pr) => pr.player !== s.turn)) seen(s);
      s.pending = { prompts: q.prompts, answers: {}, multi: !!q.multi };
      return;
    }
  }

  function choose(s, p, value) {
    if (!s.pending) throw new Error('Nothing to choose right now.');
    const pr = s.pending.prompts.find((x) => x.player === p && !(x.id in s.pending.answers));
    if (!pr) throw new Error("You don't have a choice to make.");
    const vals = Array.isArray(value) ? value : [value];
    if (vals.length < pr.min || vals.length > pr.max) throw new Error(`Choose ${pr.min === pr.max ? pr.min : `${pr.min}–${pr.max}`}.`);
    if (new Set(vals).size !== vals.length) throw new Error('Choose each option only once.');
    for (const v of vals) if (!pr.options.some((o) => o.value === v)) throw new Error('That is not one of the options.');
    s.pending.answers[pr.id] = vals;
    if (Object.keys(s.pending.answers).length < s.pending.prompts.length) return;
    const pend = s.pending;
    s.pending = null;
    let input;
    if (pend.multi) {
      input = {};
      for (const pr2 of pend.prompts) input[pr2.player] = pend.answers[pr2.id];
    } else {
      input = pend.answers[0];
    }
    stepFlow(s, input);
  }

  // ---------- The context object card effects use ----------

  function makeCtx(s, p, uid, opts = {}) {
    const me = s.players[p];
    const x = {
      s, p, uid, me, opts,
      borrowed: !!opts.borrowed,
      fromHand: !!opts.fromHand,
      card: uid ? cardOf(s, uid) : null,
      t: s.turnInfo,
      gave: 0,
      CARDS,
      log: (m) => log(s, m),
      name: (u) => cardOf(s, u).name,
      cardOf: (u) => cardOf(s, u),
      id: (u) => s.cards[u],
      is: (u, type) => hasType(cardOf(s, u), type),
      cost: (u) => cardOf(s, u).cost,
      available: () => available(s),

      power(n, label) {
        if (!n) return;
        s.power += n;
        x.gave += n;
        if (p === s.turn) s.turnInfo.powerParts.push({ label: label || (x.card ? x.card.name : 'Power'), n });
      },
      spend(n, label) {
        s.spent += n;
        s.turnInfo.spentParts.push({ label, n });
      },
      seen: () => seen(s),

      // Draw because a card says so (April's bonus applies to the first one each turn).
      *draw(n) {
        let k = n;
        if (n > 0 && p === s.turn && isChar(s, p, 'april') && !s.turnInfo.flags.aprilBonus) {
          s.turnInfo.flags.aprilBonus = true;
          k++;
        }
        const d = drawCards(s, p, k);
        if (d) log(s, `${me.name} drew ${d} card${d === 1 ? '' : 's'}.`);
        return d;
      },

      // Ask this player a question. options: [{ value, label, cardId? }]
      *ask(text, options, min = 1, max = 1) {
        if (options.length === 0) return [];
        const lo = Math.min(min, options.length);
        const hi = Math.min(max, options.length);
        return yield { prompts: [{ player: p, text, options, min: lo, max: hi, source: x.card ? x.card.name : '', sourceId: x.card ? x.card.id : null }] };
      },
      *askCards(text, uids, min = 1, max = 1) {
        return yield* x.ask(text, uids.map((u) => ({ value: u, label: cardOf(s, u).name, cardId: s.cards[u] })), min, max);
      },
      *pickOne(text, uids, optional = false) {
        if (uids.length === 0) return null;
        const r = yield* x.askCards(text, uids, optional ? 0 : 1, 1);
        return r[0] || null;
      },
      *yesNo(text) {
        const r = yield* x.ask(text, [{ value: 'yes', label: 'Yes' }, { value: 'no', label: 'No' }]);
        return r[0] === 'yes';
      },
      *option(text, options) {
        const r = yield* x.ask(text, options);
        return r[0];
      },

      revealTop(q = p) {
        if (!ensureDeck(s, q)) return null;
        seen(s);
        const u = s.players[q].deck[0];
        log(s, `${s.players[q].name} revealed ${cardOf(s, u).name}.`);
        return u;
      },
      // Takes up to n cards off the top of a deck (for "look at the top N").
      takeTop(n, q = p) {
        const out = [];
        for (let i = 0; i < n; i++) {
          if (!ensureDeck(s, q)) break;
          out.push(s.players[q].deck.shift());
        }
        if (out.length) seen(s);
        return out;
      },
      putOnTop(uids, q = p) { s.players[q].deck.unshift(...uids); },
      putOnBottom(uids, q = p) { s.players[q].deck.push(...uids); },
      toHand(u, q = p) { removeCard(s, u); s.players[q].hand.push(u); },
      toTop(u, q = p) { removeCard(s, u); s.players[q].deck.unshift(u); },
      toBottom(u, q = p) { removeCard(s, u); s.players[q].deck.push(u); },
      discard(u, q) { moveToDiscard(s, u, q); },
      // For a card already taken out of its zone (e.g. off the top of a deck).
      toDiscardPile(u, q = p) { toDiscard(s, q, u); },
      destroy(u) { destroyCard(s, u); },
      gainHenchman(q = p, where = 'discard') { return gainHenchman(s, q, where); },
      *gain(u, dest, o) { yield* gainCard(s, p, u, dest, o); },

      henchmenIn(zones, q = p) {
        const pl = s.players[q];
        return zones.flatMap((z) => pl[z]).filter((u) => s.cards[u] === 'henchmen');
      },
      inZones(zones, pred, q = p) {
        const pl = s.players[q];
        return zones.flatMap((z) => pl[z]).filter((u) => pred(cardOf(s, u), u));
      },
      playedThisTurn(pred) { return playedCount(s, pred); },
      controlsLocation(id) {
        return [...me.inPlay, ...me.played].some((u) => hasType(cardOf(s, u), 'Location') && (!id || s.cards[u] === id));
      },
      others() {
        const out = [];
        for (let i = 1; i < s.players.length; i++) out.push((p + i) % s.players.length);
        return out;
      },
      forPlayer(q) { return makeCtx(s, q, uid, opts); },
      // Attack on every other player; each may defend. fn(q, ctxForQ) runs for each undefended player.
      *attackOthers(fn) {
        const pv = x.card && FX().PREVIEW.card[x.card.id];
        const defended = yield* askDefense(s, x.others(), `${x.card ? x.card.name : 'An attack'} attacks`, { sourceId: x.card ? x.card.id : null, preview: pv });
        for (const q of x.others()) if (!defended.has(q)) yield* fn(q, makeCtx(s, q, uid, opts));
      },
      // Play a card that isn't from your hand (Usagi, Kitsune, the reveal Team-Ups).
      *playOther(u, o = {}) { yield* resolvePlay(s, p, u, { borrowed: true, ...o }); },
      *playBossText(bossUid) {
        const b = cardOf(s, bossUid);
        const bx = makeCtx(s, p, bossUid, { borrowed: true });
        if (!FX().NO_BASE.has(b.id)) bx.power(b.power, `${b.name} (Monkey Brains)`);
        const fn = FX().PLAY[b.id];
        if (fn) yield* fn(bx);
      },
      refillLineUp: () => refillLineUp(s),
    };
    return x;
  }

  // ---------- Defense ----------

  function defenseCards(s, q, onlySplinter) {
    return s.players[q].hand.filter((u) => {
      const id = s.cards[u];
      if (onlySplinter) return id === 'splinter';
      return !!FX().DEFENSE[id];
    });
  }

  // Asks every player in `targets` who holds a Defense card whether to use one,
  // all at the same time. Returns the set of players who avoided the attack.
  function* askDefense(s, targets, attackName, o) {
    const prompts = [];
    for (const q of targets) {
      const cards = defenseCards(s, q, o.onlySplinter);
      if (cards.length === 0) continue;
      // What the attack would do to this player if they don't defend.
      let note = null;
      try { note = o.preview ? o.preview(makeCtx(s, q, null, {})) : null; } catch (e) { note = null; }
      prompts.push({
        player: q,
        text: `${attackName}: use a Defense card to avoid it?`,
        options: [{ value: 'none', label: "Don't defend" }, ...cards.map((u) => ({ value: u, label: cardOf(s, u).name, cardId: s.cards[u] }))],
        min: 1, max: 1, source: attackName, sourceId: o.sourceId || null, defense: true,
        note: note ? note.text : null, hits: note ? note.hits : null,
      });
    }
    const defended = new Set();
    if (prompts.length === 0) return defended;
    const answers = yield { prompts, multi: true };
    for (const q of targets) {
      const a = answers[q];
      if (!a || a[0] === 'none') continue;
      const u = a[0];
      const d = FX().DEFENSE[s.cards[u]];
      defended.add(q);
      log(s, `${s.players[q].name} avoided the attack with ${cardOf(s, u).name}.`);
      if (!d.keep) moveToDiscard(s, u, q);
      if (d.after) yield* d.after(makeCtx(s, q, u, {}));
    }
    return defended;
  }

  // ---------- Costs and Boss rules ----------

  function raphBonus(s) {
    const p = s.turn;
    if (!isChar(s, p, 'raphael')) return 0;
    const any2 = playedCount(s, (c) => c.cost >= 2) > 0;
    const allies = playedCount(s, (c) => hasType(c, 'Ally'));
    return any2 && allies === 0 ? 1 : 0;
  }

  function available(s) { return s.power + raphBonus(s) - s.spent; }

  function attackActive(s, id) {
    return !!s.activeBoss && s.cards[s.activeBoss] === id && s.turnInfo.attackOn;
  }

  function bossCost(s) {
    if (!s.activeBoss) return null;
    const b = cardOf(s, s.activeBoss);
    let cost = b.cost;
    if (attackActive(s, 'old-hob')) cost += 2 * s.lineUp.filter((u) => hasType(cardOf(s, u), 'Mutanimal')).length;
    if (attackActive(s, 'shredder')) cost += s.turnInfo.allyBig;
    cost -= s.turnInfo.bossDiscount;
    return Math.max(0, cost);
  }

  // Power that can be spent on the active Boss (Splinter can't help with The Rat King).
  function powerForBoss(s) {
    let a = available(s);
    if (s.activeBoss && s.cards[s.activeBoss] === 'rat-king') a -= s.turnInfo.splinterPower;
    return a;
  }

  // Why the active Boss can't be defeated right now (or null if it can).
  function bossBlock(s) {
    if (!s.activeBoss) return 'There is no Boss to defeat right now.';
    const p = s.turn;
    const count = (t) => s.lineUp.filter((u) => hasType(cardOf(s, u), t)).length;
    if (attackActive(s, 'shredder') && count('Foe') > count('Ally')) return 'Shredder cannot be defeated while there are more Foes than Allies in the Line-Up.';
    if (attackActive(s, 'krang') && playedCount(s, (c) => hasType(c, 'Machine')) === 0 && count('Machine') === 0) {
      return 'Krang can only be defeated when a Machine is in play or in the Line-Up.';
    }
    if (attackActive(s, 'super-shredder') && !s.players[p].hand.some((u) => cardOf(s, u).cost >= 2)) {
      return 'To defeat Super Shredder you must destroy a card costing 2 or more from your hand.';
    }
    return null;
  }

  // ---------- Gaining cards ----------

  // Every buy or gain goes through here. dest: 'discard' (default), 'hand' or 'top'.
  function* gainCard(s, p, uid, dest = 'discard', o = {}) {
    const pl = s.players[p];
    const card = cardOf(s, uid);
    const t = s.turnInfo;
    const myTurn = p === s.turn;
    removeCard(s, uid);
    if (myTurn) {
      t.gained.push(uid);
      if (hasType(card, 'Foe')) {
        t.gainedFoe = true;
        if (isChar(s, p, 'raphael')) t.extraDraws++;
      }
      if (hasType(card, 'Team-Up') && isChar(s, p, 'michelangelo') && !t.flags.mikeyDraw) { t.flags.mikeyDraw = true; t.extraDraws++; }
      // Taser Weapons: every Machine from the Line-Up turns each Taser you have in play.
      if (hasType(card, 'Machine') && o.fromLineUp) {
        for (const tz of [...pl.inPlay, ...pl.played].filter((u) => s.cards[u] === 'taser-weapons')) {
          pl.taser[tz] = (pl.taser[tz] || 0) + 1;
          if (pl.taser[tz] >= 4) {
            pl.taser[tz] = 0;
            s.power += 4;
            t.powerParts.push({ label: 'Taser Weapons (upright again)', n: 4 });
            log(s, `Taser Weapons is upright again: +4 Power.`);
          }
        }
      }
    }
    if (card.id === 'rat-king' && Object.keys(s.abilitiesOff).length) {
      s.abilitiesOff = {};
      log(s, 'Character abilities are back on.');
    }

    // Where does it go?
    if (dest === 'discard' && myTurn) {
      const choices = [];
      if (card.id === 'bludgeon' && playedCount(s, (c) => c.id === 'koya') > 0) dest = 'top';
      else {
        if (card.id === 'tiger-claw') choices.push('top');
        if (hasType(card, 'Ally') && isChar(s, p, 'leonardo') && !t.flags.leoTop) choices.push('top');
        if (hasType(card, 'Machine') && isChar(s, p, 'donatello') && !t.flags.donnieShuffle) choices.push('shuffle');
      }
      if (choices.length) {
        const opts = [{ value: 'discard', label: 'Discard pile' }];
        if (choices.includes('top')) opts.push({ value: 'top', label: 'Top of your deck' });
        if (choices.includes('shuffle')) opts.push({ value: 'shuffle', label: 'Shuffle into your deck' });
        const r = yield { prompts: [{ player: p, text: `Where should ${card.name} go?`, options: opts, min: 1, max: 1, source: card.name, sourceId: card.id }] };
        dest = r[0];
        if (dest === 'top' && hasType(card, 'Ally')) t.flags.leoTop = true;
        if (dest === 'shuffle') t.flags.donnieShuffle = true;
      }
    }
    if (dest === 'hand') pl.hand.push(uid);
    else if (dest === 'top') pl.deck.unshift(uid);
    else if (dest === 'shuffle') { pl.deck.push(uid); shuffleInPlace(s, pl.deck); }
    else pl.discard.push(uid);
  }

  // ---------- Playing cards ----------

  function* playFromHand(s, p, uid) {
    const pl = s.players[p];
    const card = cardOf(s, uid);
    const t = s.turnInfo;
    pl.hand.splice(pl.hand.indexOf(uid), 1);

    // Evil Metalhead's attack: discard a card before your first Machine this turn.
    if (hasType(card, 'Machine') && attackActive(s, 'evil-metalhead') && !t.metalheadPaid) {
      const x = makeCtx(s, p, uid, {});
      const opts = pl.hand.map((u) => ({ value: u, label: cardOf(s, u).name, cardId: s.cards[u] }));
      opts.push({ value: 'cancel', label: `Don't play ${card.name}` });
      const r = yield* x.ask(`Evil Metalhead: discard a card to use Machines this turn.`, opts);
      if (r[0] === 'cancel') { pl.hand.push(uid); return; }
      moveToDiscard(s, r[0], p);
      t.metalheadPaid = true;
    }

    if (card.group === 'signature') pl.duration.push(uid);
    else pl.played.push(uid);
    yield* resolvePlay(s, p, uid, { fromHand: true });
  }

  function* resolvePlay(s, p, uid, o = {}) {
    const pl = s.players[p];
    const card = cardOf(s, uid);
    const t = s.turnInfo;
    t.played.push({ uid, id: card.id, types: card.types, cost: card.cost });
    log(s, `${pl.name} played ${card.name}${o.borrowed ? ' (not from hand)' : ''}.`);

    let times = 1;
    if (o.fromHand && isChar(s, p, 'leonardo') && !t.flags.leoDouble && hasType(card, 'Ally') && !hasType(card, 'Mutanimal')) {
      const x0 = makeCtx(s, p, uid, o);
      if (yield* x0.yesNo(`Leonardo: play ${card.name} twice?`)) { times = 2; t.flags.leoDouble = true; }
    }
    for (let i = 0; i < times; i++) {
      const x = makeCtx(s, p, uid, o);
      if (!FX().NO_BASE.has(card.id)) x.power(card.power);
      const fn = FX().PLAY[card.id];
      if (fn && !(card.group === 'signature' && o.borrowed)) yield* fn(x);
      if (s.over) return;
      if (hasType(card, 'Ally') && x.gave >= 2) t.allyBig++;
      if (card.id === 'splinter') t.splinterPower += x.gave;
    }
    yield* afterPlay(s, p, uid, card);
  }

  // Things that happen because a card was played: Character abilities, Boss
  // attacks that care about plays, "if you play ... this turn" bonuses, Locations.
  function* afterPlay(s, p, uid, card) {
    const pl = s.players[p];
    const t = s.turnInfo;
    const x = makeCtx(s, p, uid, {});
    const isH = card.id === 'henchmen';

    if (hasType(card, 'Machine')) {
      if (isChar(s, p, 'donatello')) x.power(1, 'Donatello: Machine bonus');
      x.power(t.machineBonus, 'Evil Metalhead: Machine bonus');
    }
    if (isH) x.power(t.perHenchman, 'Henchmen bonus');
    if (isH) x.power(t.pend.koya, 'Koya: Henchmen bonus');
    if (isH) t.pend.koya = 0;
    // Party Animal played before any Ally or Team-Up: the next one (not itself) gives it +2.
    const owed = t.pend.partyAnimal.filter((u) => u !== uid);
    if ((hasType(card, 'Ally') || hasType(card, 'Team-Up')) && owed.length) {
      x.power(2 * owed.length, 'Party Animal bonus');
      t.pend.partyAnimal = t.pend.partyAnimal.filter((u) => u === uid);
    }
    if (card.id === 'tokka' && t.pend.rahzar) { x.power(t.pend.rahzar, 'Rahzar bonus'); t.pend.rahzar = 0; }
    if (card.id === 'rahzar' && t.pend.tokka) { x.power(t.pend.tokka, 'Tokka bonus'); t.pend.tokka = 0; }

    // Karai's attack: playing an Ally gains you a Henchmen.
    if (hasType(card, 'Ally') && attackActive(s, 'karai')) gainHenchman(s, p, 'discard');

    // Locations: "When you play your first [type] card on each of your turns".
    const match = FX().LOCATION_MATCH;
    for (const loc of [...pl.inPlay, ...pl.played]) {
      const m = match[s.cards[loc]];
      if (!m || loc === uid || !m(card)) continue;
      if (playedCount(s, (c) => m(c)) !== 1) continue;
      yield* x.draw(1);
      if ((pl.tokens[loc] || 0) >= TOKENS_FOR_SECONDARY) x.power(2, `${cardOf(s, loc).name}: token bonus`);
    }

    // Michelangelo: two Team-Ups in a turn → +2 Power (once).
    if (isChar(s, p, 'michelangelo') && !t.flags.mikeyBonus && playedCount(s, (c) => hasType(c, 'Team-Up')) >= 2) {
      t.flags.mikeyBonus = true;
      x.power(2, 'Michelangelo: Party Starter');
      log(s, 'Party Starter: +2 Power.');
    }
    // Jennika: three cards of different types costing 1+ → +3 Power (once).
    if (isChar(s, p, 'jennika') && !t.flags.jenBonus && combatFlowCount(s) >= 3) {
      t.flags.jenBonus = true;
      x.power(3, 'Jennika: Combat Flow');
      log(s, 'Combat Flow: +3 Power.');
    }
    // Casey: 2+ Henchmen and a 2+ cost card played → may destroy a played Henchmen for +1 Power (once).
    if (isChar(s, p, 'casey') && !t.flags.caseyAsked && playedCount(s, (c) => c.id === 'henchmen') >= 2 && playedCount(s, (c) => c.cost >= 2) >= 1) {
      t.flags.caseyAsked = true;
      const hs = pl.played.filter((u) => s.cards[u] === 'henchmen');
      if (hs.length && (yield* x.yesNo('Vigilante Smash: destroy one of your played Henchmen for +1 Power?'))) {
        destroyCard(s, hs[0]);
        x.power(1, 'Casey Jones: Vigilante Smash');
      }
    }
    // Master of Machines + Metalhead.
    if (card.id === 'metalhead' && t.pend.master > 0) {
      t.pend.master--;
      yield* FX().masterOffer(x);
    }
  }

  // Jennika: how many of the types Ally, Mutanimal, Team-Up, Machine, Foe the
  // cards (cost 1+) played this turn have between them. A two-type card counts
  // as both of its types (Ally - Machine = Ally and Machine), except
  // Ally - Mutanimal, which counts only as a Mutanimal.
  function combatFlowCount(s) {
    const TYPES = ['Ally', 'Mutanimal', 'Team-Up', 'Machine', 'Foe'];
    const seen = new Set();
    for (const e of s.turnInfo.played) {
      if (e.cost < 1) continue;
      let types = e.types.filter((ty) => TYPES.includes(ty));
      if (types.includes('Mutanimal')) types = types.filter((ty) => ty !== 'Ally');
      types.forEach((ty) => seen.add(ty));
    }
    return seen.size;
  }

  // ---------- Start and end of turn ----------

  function* startTurn(s) {
    const p = s.turn;
    const pl = s.players[p];
    const t = s.turnInfo;
    const x = makeCtx(s, p, null, {});

    // Alopex rolls first (Silent Predator needs to know if she dodged).
    if (isChar(s, p, 'alopex')) {
      const roll = 1 + Math.floor(nextRandom(s) * 6);
      t.dodged = roll >= 4 && !!s.activeBoss;
      log(s, `Alopex rolled a ${roll}${t.dodged ? ' and dodges the Boss attack!' : '.'}`);
      if (t.dodged) {
        x.power(1, 'Alopex: dodged the Boss');
        const hs = x.henchmenIn(['hand', 'discard']);
        const u = yield* x.pickOne('Shadow Strike: destroy a Henchmen? (optional)', hs, true);
        if (u) destroyCard(s, u);
      }
    }

    // Duration cards from last turn.
    for (const u of [...pl.duration]) {
      const c = cardOf(s, u);
      if (c.group !== 'signature') continue;
      const fn = FX().SIGNATURE[c.id];
      if (fn) yield* fn(makeCtx(s, p, u, {}));
      if (s.over) return;
      moveToDiscard(s, u, p);
    }

    // The Boss's start-of-turn attack.
    if (s.activeBoss) {
      const bossId = s.cards[s.activeBoss];
      const atk = FX().BOSS[bossId] && FX().BOSS[bossId].attack;
      const logFrom = s.log.length;
      let avoided = t.dodged;
      if (!avoided) {
        const d = yield* askDefense(s, [p], `${cardOf(s, s.activeBoss).name} attacks at the start of your turn`, { sourceId: bossId, preview: FX().PREVIEW.attack[bossId] });
        avoided = d.has(p);
      }
      t.attackOn = !avoided;
      if (!avoided && atk) yield* atk(x);
      if (s.over) return;
      // Bosses with a real start-of-turn Attack (not just a rule about defeating
      // them) get a pop-up telling the player what happened.
      if (atk) {
        t.attackReport = {
          bossId,
          text: FX().BOSS[bossId].attackText || '',
          dodged: !!t.dodged,
          avoided: !!avoided,
          lines: s.log.slice(logFrom),
        };
      }
    }
  }

  // tokens: { [locationUid]: n }
  function* endTurnFlow(s, p, tokens) {
    const pl = s.players[p];
    const t = s.turnInfo;
    const x = makeCtx(s, p, null, {});
    // A First Appearance report stays up for one round, until this player's next turn ends.
    if (s.faReport && s.faReport.by === p) s.faReport = null;

    let toTokens = 0;
    for (const [loc, n] of Object.entries(tokens)) {
      if (n > 0) {
        pl.tokens[loc] = (pl.tokens[loc] || 0) + n;
        toTokens += n;
        log(s, `${pl.name} put ${n} token${n === 1 ? '' : 's'} on ${cardOf(s, loc).name}.`);
      }
    }
    pl.unusedPower = Math.max(0, available(s) - toTokens);

    // April: look at the top 2 cards, may discard one.
    if (isChar(s, p, 'april')) {
      const top = pl.deck.length ? pl.deck.slice(0, 2) : (ensureDeck(s, p) ? pl.deck.slice(0, 2) : []);
      const u = yield* x.pickOne('Investigative Insight: discard one of your top 2 cards? (optional)', top, true);
      if (u) moveToDiscard(s, u, p);
    }

    // Clean up.
    for (const u of pl.played) {
      if (t.borrowed.includes(u)) s.lineUp.push(u);
      else if (staysInPlay(cardOf(s, u))) pl.inPlay.push(u);
      else toDiscard(s, p, u);
    }
    pl.played = [];
    for (const u of pl.hand) toDiscard(s, p, u);
    pl.hand = [];

    drawCards(s, p, HAND_SIZE + t.extraDraws);
    pl.lastTurnGainedFoe = t.gainedFoe;

    if (!refillLineUp(s)) { endGame(s, 'The Line-Up could not be refilled.'); return; }

    if (s.bossDefeatedThisTurn) {
      if (s.bossStack.length === 0) { endGame(s, 'There are no Bosses left.'); return; }
      s.activeBoss = s.bossStack.shift();
      const b = cardOf(s, s.activeBoss);
      log(s, `${b.name} appears!`);
      const fa = FX().BOSS[b.id] && FX().BOSS[b.id].first;
      if (fa) {
        const all = s.players.map((_, i) => (p + i) % s.players.length);
        const defFrom = s.log.length;
        const defended = yield* askDefense(s, all, `${b.name} appears and attacks`, { onlySplinter: b.id === 'super-shredder', sourceId: b.id, preview: FX().PREVIEW.first[b.id] });
        const defLines = s.log.slice(defFrom);
        // What happened to each player, for the pop-up everyone sees.
        const players = {};
        for (const q of all) {
          const name = s.players[q].name;
          if (defended.has(q)) { players[q] = { avoided: true, lines: defLines.filter((l) => l.startsWith(name + ' ')) }; continue; }
          const from = s.log.length;
          yield* fa(makeCtx(s, q, s.activeBoss, {}));
          players[q] = { avoided: false, lines: s.log.slice(from) };
          if (s.over) return;
        }
        s.faCount = (s.faCount || 0) + 1;
        s.faReport = { id: s.faCount, by: p, bossId: b.id, text: FX().BOSS[b.id].firstText || '', players };
      }
    }

    s.turn = (s.turn + 1) % s.players.length;
    if (s.turn === 0) s.turnNumber++;
    s.power = 0;
    s.spent = 0;
    s.bossDefeatedThisTurn = false;
    s.turnInfo = newTurnInfo();
    log(s, `${s.players[s.turn].name}'s turn.`);
    yield* startTurn(s);
  }

  // ---------- Actions ----------

  function requireTurn(s, p) {
    if (s.over) throw new Error('The game is over.');
    if (s.pending) throw new Error('Waiting for a choice first.');
    if (p !== s.turn) throw new Error("It isn't your turn.");
  }

  function playCard(s, p, uid) {
    requireTurn(s, p);
    const pl = s.players[p];
    if (!pl.hand.includes(uid)) throw new Error('That card is not in your hand.');
    const card = cardOf(s, uid);
    if (hasType(card, 'Ally') && raphBonus(s) === 1 && available(s) - 1 < 0) {
      throw new Error("You already spent Raphael's bonus Power, so you can't play an Ally now.");
    }
    runFlow(s, playFromHand(s, p, uid));
  }

  // Cards in hand that only give Power and have no other effect. While Super
  // Shredder's Attack is on, cards costing 2+ stay in hand (one is needed to defeat him).
  function basicCards(s, p) {
    const keep = attackActive(s, 'super-shredder');
    return s.players[p].hand.filter((u) => { const c = cardOf(s, u); return !c.effect && c.power > 0 && !(keep && c.cost >= 2); });
  }

  // Plays every card in hand that only gives Power and has no other effect.
  function playAllBasic(s, p) {
    requireTurn(s, p);
    const basics = basicCards(s, p);
    runFlow(s, (function* () {
      for (const u of basics) {
        if (!s.players[p].hand.includes(u)) continue;
        yield* playFromHand(s, p, u);
      }
    })());
    return basics.length;
  }

  // from: 'lineup' | 'pizza' | 'boss'
  function buyCard(s, p, from, uid) {
    requireTurn(s, p);
    let card, cost, take;
    if (from === 'lineup') {
      if (!s.lineUp.includes(uid)) throw new Error('That card is not in the Line-Up.');
      card = cardOf(s, uid);
      cost = card.cost;
    } else if (from === 'pizza') {
      if (s.pizza.length === 0) throw new Error('The Pizza Party pile is empty.');
      uid = s.pizza[s.pizza.length - 1];
      card = CARDS['pizza-party'];
      cost = card.cost;
    } else if (from === 'boss') {
      const block = bossBlock(s);
      if (block) throw new Error(block);
      uid = s.activeBoss;
      card = cardOf(s, uid);
      cost = bossCost(s);
      if (powerForBoss(s) < cost) {
        throw new Error(card.id === 'rat-king' && s.turnInfo.splinterPower
          ? `Not enough Power: Splinter's Power can't be used on The Rat King.`
          : `Not enough Power: ${card.name} costs ${cost}, you have ${available(s)}.`);
      }
    } else {
      throw new Error('Unknown place to buy from.');
    }
    if (available(s) < cost) throw new Error(`Not enough Power: ${card.name} costs ${cost}, you have ${available(s)}.`);

    runFlow(s, (function* () {
      const pl = s.players[p];
      if (from === 'boss' && attackActive(s, 'super-shredder')) {
        const x = makeCtx(s, p, uid, {});
        const u = yield* x.pickOne('Super Shredder: choose a card costing 2 or more from your hand to destroy, to defeat him.', pl.hand.filter((h) => cardOf(s, h).cost >= 2));
        destroyCard(s, u);
      }
      s.spent += cost;
      s.turnInfo.spentParts.push({ label: from === 'boss' ? `Defeated ${card.name}` : `Bought ${card.name}`, n: cost });
      if (from === 'boss') {
        s.bossDefeatedThisTurn = true;
        log(s, `${pl.name} defeated ${card.name}!`);
        yield* gainCard(s, p, uid, 'discard', {});
        if (card.id === 'super-shredder') endGame(s, 'Super Shredder was defeated.');
      } else {
        log(s, `${pl.name} bought ${card.name} for ${cost}.`);
        yield* gainCard(s, p, uid, 'discard', { fromLineUp: from === 'lineup' });
      }
    })());
  }

  function endTurn(s, p, tokens = {}) {
    requireTurn(s, p);
    const pl = s.players[p];
    let toTokens = 0;
    for (const [loc, n] of Object.entries(tokens)) {
      if (!Number.isInteger(n) || n < 0) throw new Error('Tokens must be a whole number.');
      if (n === 0) continue;
      if (!(pl.inPlay.includes(loc) || pl.played.includes(loc)) || !hasType(cardOf(s, loc), 'Location')) {
        throw new Error('Tokens can only go on your Locations in play.');
      }
      toTokens += n;
    }
    if (toTokens > available(s)) throw new Error('Not enough leftover Power for those tokens.');
    seen(s);
    runFlow(s, endTurnFlow(s, p, tokens));
  }

  // ---------- Scoring ----------

  function ownedCards(pl) {
    return [...pl.deck, ...pl.hand, ...pl.discard, ...pl.played, ...pl.inPlay, ...pl.duration];
  }

  function scorePlayer(s, p) {
    const owned = ownedCards(s.players[p]).map((u) => cardOf(s, u));
    const bossCards = owned.filter((c) => c.boss);
    const bossVP = bossCards.reduce((a, c) => a + c.vp, 0);
    const cardVP = owned.filter((c) => !c.boss).reduce((a, c) => a + c.vp, 0);
    const henchmen = owned.filter((c) => c.id === 'henchmen').length;
    const chrell = owned.filter((c) => c.id === 'chrell').length;
    const bonusVP = chrell * 2 * Math.floor(henchmen / 3);
    return { player: p, vp: bossVP + cardVP + bonusVP, bossVP, cardVP, bonusVP, bosses: bossCards.length };
  }

  function endGame(s, reason) {
    if (s.over) return;
    const scores = s.players.map((_, p) => scorePlayer(s, p));
    const best = Math.max(...scores.map((x) => x.vp));
    let top = scores.filter((x) => x.vp === best);
    const mostBosses = Math.max(...top.map((x) => x.bosses));
    top = top.filter((x) => x.bosses === mostBosses);
    s.over = { reason, scores, winners: top.map((x) => x.player) };
    s.pending = null;
    log(s, `Game over: ${reason}`);
  }

  // ---------- What each player is allowed to see ----------

  function viewFor(s, p) {
    const card = (uid) => ({ uid, id: s.cards[uid] });
    return {
      you: p,
      turn: s.turn,
      turnNumber: s.turnNumber,
      power: s.power,
      spent: s.spent,
      available: available(s),
      lineUp: s.lineUp.map(card),
      pizzaLeft: s.pizza.length,
      henchmenLeft: s.henchmen.length,
      mainDeckLeft: s.mainDeck.length,
      activeBoss: s.activeBoss ? card(s.activeBoss) : null,
      activeBossCost: bossCost(s),
      powerForBoss: powerForBoss(s),
      bossBlock: s.activeBoss ? bossBlock(s) : null,
      bossesLeft: s.bossStack.length,
      attackOn: s.turnInfo.attackOn,
      attackReport: p === s.turn ? s.turnInfo.attackReport : null,
      faReport: s.faReport || null,
      powerParts: s.turnInfo.powerParts,
      spentParts: s.turnInfo.spentParts,
      raphBonus: raphBonus(s),
      canUndo: canUndo(s, p),
      basicCount: basicCards(s, p).length,
      destroyed: s.destroyed.map(card),
      abilitiesOff: { ...s.abilitiesOff },
      players: s.players.map((pl, i) => ({
        name: pl.name,
        character: pl.character,
        deckCount: pl.deck.length,
        handCount: pl.hand.length,
        hand: i === p ? pl.hand.map(card) : null,
        discard: pl.discard.map(card),
        played: pl.played.map(card),
        inPlay: pl.inPlay.map(card),
        duration: pl.duration.map(card),
        tokens: { ...pl.tokens },
        taser: { ...pl.taser },
        vp: scorePlayer(s, i).vp,
      })),
      // Only your own questions are shown in full; others just see who we're waiting for.
      pending: s.pending ? s.pending.prompts.map((pr) => (
        pr.player === p && !(pr.id in s.pending.answers)
          ? pr
          : { player: pr.player, waiting: !(pr.id in s.pending.answers) }
      )) : null,
      log: s.log.slice(-40),
      over: s.over,
    };
  }

  // ---------- Undo ----------
  function canUndo(s, p) {
    return !s.over && p === s.turn && !!(s._undo && s._undo.length);
  }

  // Runs a move, keeping a copy of the game from before it so it can be undone.
  function withUndo(s, fn) {
    if (!s._undo) Object.defineProperty(s, '_undo', { value: [], writable: true, configurable: true, enumerable: false });
    s._undo.push(JSON.stringify(s));
    if (s._undo.length > 30) s._undo.shift();
    const mark = s._undo.length;
    try { return fn(); } catch (e) { if (s._undo.length === mark) s._undo.pop(); throw e; }
  }

  function undo(s, p) {
    if (!canUndo(s, p)) throw new Error("That can't be undone now (it showed something new).");
    const snap = JSON.parse(s._undo.pop());
    for (const k of Object.keys(s)) delete s[k];
    Object.assign(s, snap);
    setFlow(s, null);
    log(s, `${s.players[p].name} took back their last move.`);
  }

  // ---------- One entry point for moves ----------
  // { type: 'play', uid } | { type: 'playAll' } | { type: 'buy', from, uid }
  // | { type: 'endTurn', tokens } | { type: 'choose', value }
  function applyAction(s, p, action) {
    if (!action) throw new Error('Missing action.');
    if (action.type === 'choose') return choose(s, p, action.value);
    if (action.type === 'undo') return undo(s, p);
    if (action.type === 'play') return withUndo(s, () => playCard(s, p, action.uid));
    if (action.type === 'playAll') return withUndo(s, () => playAllBasic(s, p));
    if (action.type === 'buy') return withUndo(s, () => buyCard(s, p, action.from, action.uid));
    if (action.type === 'endTurn') return endTurn(s, p, action.tokens || {});
    throw new Error('Unknown action.');
  }

  const TMNT = {
    HAND_SIZE, LINE_UP_SIZE, MIN_PLAYERS, MAX_PLAYERS, BOSS_COUNTS, TOKENS_FOR_SECONDARY,
    CARDS, CHARS,
    createGame, buildBossOrder, cardOf, hasType, available, bossCost, bossBlock, powerForBoss, attackActive,
    drawCards, refillLineUp, playCard, playAllBasic, buyCard, endTurn, choose,
    scorePlayer, ownedCards, viewFor, applyAction, nextRandom, makeCard, newTurnInfo, combatFlowCount, canUndo, undo,
    runStartOfTurn: (s) => runFlow(s, startTurn(s)),
  };

  if (inNode) module.exports = TMNT;
  else root.TMNT = TMNT;
})(typeof window !== 'undefined' ? window : globalThis);
