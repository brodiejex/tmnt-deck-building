// Rules checks. Open tests/tests.html in a browser to run them.

(function () {
  'use strict';
  const { CARDS, CHARS, MAIN_DECK_LIST, BOSS_ORDER } = TMNT_CARDS;
  const results = [];
  function test(name, fn) {
    try { fn(); results.push({ name, ok: true }); }
    catch (e) { results.push({ name, ok: false, error: e.message }); }
  }
  function eq(actual, expected, msg) {
    if (JSON.stringify(actual) !== JSON.stringify(expected)) {
      throw new Error(`${msg || 'Expected'} ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
    }
  }
  function throws(fn, msg) {
    let threw = false;
    try { fn(); } catch (e) { threw = true; }
    if (!threw) throw new Error(msg || 'Expected an error');
  }

  // ---------- Helpers ----------
  const CHAR_IDS = ['leonardo', 'donatello', 'michelangelo', 'raphael', 'april', 'casey', 'jennika', 'alopex'];
  function newGame(n = 3, opts = {}) {
    const chars = opts.chars || ['leonardo', 'donatello', 'raphael', 'michelangelo', 'casey', 'jennika'].slice(0, n);
    return TMNT.createGame({
      players: chars.map((c, i) => ({ name: `P${i + 1}`, character: c })),
      seed: opts.seed ?? 42,
      bossCount: opts.bossCount,
    });
  }
  // Makes a new physical card for tests.
  function make(state, id) { const uid = 'c' + (state.nextUid++); state.cards[uid] = id; return uid; }
  // Replaces a player's hand with the given cards.
  function setHand(state, p, ids) { state.players[p].hand = ids.map((id) => make(state, id)); }
  const ids = (state, uids) => uids.map((u) => state.cards[u]);
  const count = (arr, x) => arr.filter((y) => y === x).length;

  // Answers every waiting question with the fewest/first options (no Defense, skip optional).
  function settle(s) {
    let guard = 0;
    while (s.pending && guard++ < 500) {
      const pr = s.pending.prompts.find((x) => !(x.id in s.pending.answers));
      TMNT.choose(s, pr.player, pr.options.slice(0, pr.min).map((o) => o.value));
    }
  }

  // Every card must be in exactly one place.
  function allZones(state) {
    const z = [...state.mainDeck, ...state.lineUp, ...state.pizza, ...state.henchmen, ...state.bossStack, ...state.destroyed];
    if (state.activeBoss) z.push(state.activeBoss);
    for (const pl of state.players) z.push(...pl.deck, ...pl.hand, ...pl.discard, ...pl.played, ...pl.inPlay, ...pl.duration);
    return z;
  }
  function checkConservation(state) {
    const z = allZones(state);
    eq(new Set(z).size, z.length, 'No card in two places');
    eq(z.length, Object.keys(state.cards).length, 'No card lost');
  }

  // ---------- Card data ----------
  test('Main deck has 113 cards', () => eq(MAIN_DECK_LIST.reduce((s, id) => s + CARDS[id].copies, 0), 113));
  test('Main deck groups: 18 Allies, 12 Mutanimals, 33 Foes, 28 Machines, 16 Team-Ups, 6 Locations', () => {
    const n = (f) => MAIN_DECK_LIST.filter((id) => f(CARDS[id])).reduce((s, id) => s + CARDS[id].copies, 0);
    const is = (c, t) => c.types.includes(t);
    eq(n((c) => is(c, 'Ally') && !is(c, 'Mutanimal') && !is(c, 'Machine')), 18, 'Allies');
    eq(n((c) => is(c, 'Mutanimal')), 12, 'Mutanimals');
    eq(n((c) => is(c, 'Foe')), 33, 'Foes');
    eq(n((c) => is(c, 'Machine') && !is(c, 'Team-Up')), 28, 'Machines');
    eq(n((c) => is(c, 'Team-Up')), 16, 'Team-Ups');
    eq(n((c) => is(c, 'Location')), 6, 'Locations');
  });
  test('11 Bosses: Old Hob first, Super Shredder last', () => {
    eq(BOSS_ORDER.length, 11);
    eq(BOSS_ORDER[0], 'old-hob');
    eq(BOSS_ORDER[10], 'super-shredder');
  });
  test('8 Characters, each with a Signature card', () => {
    eq(Object.keys(CHARS).length, 8);
    for (const c of Object.values(CHARS)) eq(!!CARDS[c.signature], true, `${c.name} signature`);
  });
  test('Every card has a name, cost, VP, Power and image', () => {
    for (const c of Object.values(CARDS)) {
      if (!c.name || !c.img || typeof c.cost !== 'number' || typeof c.vp !== 'number' || typeof c.power !== 'number') {
        throw new Error(`Bad card data: ${c.id}`);
      }
    }
  });

  // ---------- Setup ----------
  test('Needs 3–6 players', () => {
    throws(() => newGame(2), '2 players allowed');
    throws(() => TMNT.createGame({ players: CHAR_IDS.slice(0, 7).map((c) => ({ name: c, character: c })) }), '7 players allowed');
    newGame(3); newGame(6);
  });
  test('Two players cannot share a Character', () => throws(() => newGame(3, { chars: ['leonardo', 'leonardo', 'april'] })));

  test('Starting deck: 6 Ninja Strike!, 1 matching Signature, 3 Henchmen; 5 in hand', () => {
    const s = newGame(4);
    s.players.forEach((pl) => {
      const all = ids(s, [...pl.deck, ...pl.hand]);
      eq(all.length, 10, 'Deck size');
      eq(count(all, 'ninja-strike'), 6, 'Ninja Strike!');
      eq(count(all, 'henchmen'), 3, 'Henchmen');
      eq(count(all, CHARS[pl.character].signature), 1, 'Signature');
      eq(pl.hand.length, 5, 'Hand');
    });
  });
  test('6 players: everyone still gets 6 Ninja Strike!; Henchmen supply is 18', () => {
    const s = newGame(6);
    s.players.forEach((pl) => eq(count(ids(s, [...pl.deck, ...pl.hand]), 'ninja-strike'), 6));
    eq(s.henchmen.length, 36 - 18);
  });
  test('Line-Up starts with 5 cards; main deck has the other 108', () => {
    const s = newGame(3);
    eq(s.lineUp.length, 5);
    eq(s.mainDeck.length, 108);
    eq(s.pizza.length, 16);
  });
  test('Old Hob starts face up', () => { const s = newGame(3); eq(s.cards[s.activeBoss], 'old-hob'); });
  test('April goes first', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const s = newGame(4, { chars: ['leonardo', 'raphael', 'april', 'casey'], seed });
      eq(s.turn, 2);
    }
  });
  test('Without April the first player varies with the seed', () => {
    const firsts = new Set([1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((seed) => newGame(4, { seed }).turn));
    eq(firsts.size > 1, true);
  });
  test('Same seed gives the same game', () => {
    eq(JSON.stringify(newGame(4, { seed: 7 })), JSON.stringify(newGame(4, { seed: 7 })));
  });
  test('Every card is in exactly one place after setup', () => checkConservation(newGame(6)));

  // ---------- Boss order ----------
  function bossIds(s) { return [s.cards[s.activeBoss], ...s.bossStack.map((u) => s.cards[u])]; }
  function checkBossOrder(order, n) {
    eq(order.length, n, 'Number of Bosses');
    eq(order[0], 'old-hob', 'First');
    eq(order[n - 1], 'super-shredder', 'Last');
    eq(new Set(order).size, n, 'No repeats');
    const costs = order.map((id) => CARDS[id].cost);
    for (let i = 1; i < costs.length; i++) if (costs[i] < costs[i - 1]) throw new Error(`Not sorted by cost: ${order.join(', ')}`);
  }
  test('Full game: all 11 Bosses, sorted by cost', () => {
    for (const seed of [1, 2, 3]) checkBossOrder(bossIds(newGame(3, { seed })), 11);
  });
  test('Bosses with the same cost are shuffled between games', () => {
    const seen = new Set([1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((seed) => bossIds(newGame(3, { seed })).join(',')));
    eq(seen.size > 1, true);
  });
  test('Short games: 5, 7 and 9 Bosses picked evenly across costs', () => {
    const costsOf = (n) => bossIds(newGame(3, { bossCount: n, seed: 3 })).map((id) => CARDS[id].cost);
    for (const n of [5, 7, 9]) checkBossOrder(bossIds(newGame(3, { bossCount: n, seed: n })), n);
    eq(costsOf(5), [8, 8, 10, 12, 12], '5 Bosses');
    eq(costsOf(7), [8, 8, 9, 10, 11, 12, 12], '7 Bosses');
    eq(costsOf(9), [8, 8, 9, 9, 10, 11, 11, 12, 12], '9 Bosses');
  });
  test('Boss count must be 5, 7, 9 or 11', () => throws(() => newGame(3, { bossCount: 6 })));

  // ---------- Playing and buying ----------
  test('Playing a card adds its Power', () => {
    const s = newGame(3);
    const p = s.turn;
    setHand(s, p, ['ninja-strike', 'pizza-party', 'henchmen']);
    TMNT.playCard(s, p, s.players[p].hand[0]);
    TMNT.playCard(s, p, s.players[p].hand[0]);
    eq(s.power, 3);
    eq(s.players[p].played.length, 2);
  });
  test('Cannot play out of turn or a card not in your hand', () => {
    const s = newGame(3);
    const other = (s.turn + 1) % 3;
    throws(() => TMNT.playCard(s, other, s.players[other].hand[0]), 'Out of turn');
    throws(() => TMNT.playCard(s, s.turn, s.players[other].hand[0]), 'Not in hand');
  });
  test('"Play all" plays Power cards but not Henchmen', () => {
    const s = newGame(3);
    const p = s.turn;
    setHand(s, p, ['ninja-strike', 'ninja-strike', 'henchmen', 'turtle-power', 'splinter']);
    TMNT.playAllBasic(s, p);
    eq(s.power, 7);
    eq(ids(s, s.players[p].hand).sort(), ['henchmen', 'splinter'], 'Left in hand');
  });
  test('Buying needs enough Power and goes to the discard pile', () => {
    const s = newGame(3);
    const p = s.turn;
    const target = s.lineUp[0];
    const cost = CARDS[s.cards[target]].cost;
    s.power = cost - 1;
    throws(() => TMNT.buyCard(s, p, 'lineup', target), 'Bought without enough Power');
    s.power = cost;
    TMNT.buyCard(s, p, 'lineup', target);
    settle(s);
    eq(s.players[p].discard.includes(target), true, 'In discard');
    eq(s.lineUp.length, 4, 'Space stays empty until end of turn');
    eq(TMNT.available(s), 0);
  });
  test('Can buy several cards with one turn of Power', () => {
    const s = newGame(3);
    const p = s.turn;
    s.power = 9;
    TMNT.buyCard(s, p, 'pizza', null);
    TMNT.buyCard(s, p, 'pizza', null);
    TMNT.buyCard(s, p, 'pizza', null);
    eq(s.pizza.length, 13);
    throws(() => TMNT.buyCard(s, p, 'pizza', null), 'Fourth Pizza Party with 0 Power');
  });

  // ---------- End of turn ----------
  test('End of turn: discard everything, draw 5, refill the Line-Up, next player', () => {
    const s = newGame(3);
    const p = s.turn;
    s.power = 20;
    TMNT.buyCard(s, p, 'lineup', s.lineUp[0]);
    settle(s);
    TMNT.playCard(s, p, s.players[p].hand[0]);
    settle(s);
    TMNT.endTurn(s, p);
    settle(s);
    const pl = s.players[p];
    eq(pl.hand.length, 5, 'New hand');
    eq(pl.played.length, 0, 'Played cleared');
    eq(s.lineUp.length, 5, 'Line-Up refilled');
    eq(s.turn, (p + 1) % 3, 'Next player');
    eq(s.power, 0, 'Power reset');
    checkConservation(s);
  });
  test('Discard pile is shuffled into the deck only when you need to draw', () => {
    const s = newGame(3);
    const p = s.turn;
    const pl = s.players[p];
    TMNT.endTurn(s, p); // deck had 5, draws those 5
    settle(s);
    eq(pl.deck.length, 0, 'Deck empty after 2nd hand');
    eq(pl.discard.length, 5, 'Old hand in discard, not shuffled in yet');
    for (let i = 0; i < 3; i++) { TMNT.endTurn(s, s.turn); settle(s); }
    eq(pl.hand.length, 5, 'Drew a full hand by shuffling the discard');
    eq(pl.discard.length, 0);
    eq(pl.deck.length, 5);
  });
  test('Locations stay in play after your turn; other cards are discarded', () => {
    const s = newGame(3);
    const p = s.turn;
    setHand(s, p, ['sewer-lair', 'ninja-strike']);
    const loc = s.players[p].hand[0];
    TMNT.playCard(s, p, loc);
    TMNT.playCard(s, p, s.players[p].hand[0]);
    TMNT.endTurn(s, p);
    eq(s.players[p].inPlay, [loc]);
  });
  test('Leftover Power can go on Locations as tokens, split between them', () => {
    const s = newGame(3);
    const p = s.turn;
    const pl = s.players[p];
    const a = make(s, 'sewer-lair');
    const b = make(s, 'channel-6');
    pl.inPlay.push(a, b);
    s.power = 5;
    throws(() => TMNT.endTurn(s, p, { [a]: 6 }), 'More tokens than Power');
    TMNT.endTurn(s, p, { [a]: 3, [b]: 1 });
    eq(pl.tokens[a], 3);
    eq(pl.tokens[b], 1);
    eq(pl.unusedPower, 1, 'Tokens count as spent');
  });
  test('Tokens only go on your own Locations', () => {
    const s = newGame(3);
    const p = s.turn;
    const other = (p + 1) % 3;
    const theirs = make(s, 'sewer-lair');
    s.players[other].inPlay.push(theirs);
    s.power = 3;
    throws(() => TMNT.endTurn(s, p, { [theirs]: 1 }));
    const taser = make(s, 'taser-weapons');
    s.players[p].inPlay.push(taser);
    throws(() => TMNT.endTurn(s, p, { [taser]: 1 }), 'Tokens on Taser Weapons');
  });

  // ---------- Bosses and the end of the game ----------
  test('Defeated Boss goes to your discard; next Boss appears at end of turn', () => {
    const s = newGame(3);
    const p = s.turn;
    const hob = s.activeBoss;
    s.power = 20; // Old Hob costs more with Mutanimals in the Line-Up
    TMNT.buyCard(s, p, 'boss');
    eq(s.activeBoss, null, 'No Boss until end of turn');
    eq(s.players[p].discard.includes(hob), true);
    const next = s.bossStack[0];
    TMNT.endTurn(s, p);
    settle(s);
    eq(s.activeBoss, next);
    eq(s.cards[next], 'hun');
  });
  test('Game ends when the Line-Up cannot be refilled', () => {
    const s = newGame(3);
    const p = s.turn;
    s.mainDeck = s.mainDeck.slice(0, 0);
    s.power = 20;
    TMNT.buyCard(s, p, 'lineup', s.lineUp[0]);
    settle(s);
    TMNT.endTurn(s, p);
    eq(!!s.over, true);
    eq(s.over.reason, 'The Line-Up could not be refilled.');
  });
  test('Game ends when a Boss is needed and none is left', () => {
    const s = newGame(3);
    const p = s.turn;
    s.destroyed.push(...s.bossStack); // test only: remove the rest of the Boss stack
    s.bossStack = [];
    s.power = 20;
    TMNT.buyCard(s, p, 'boss');
    TMNT.endTurn(s, p);
    eq(s.over.reason, 'There are no Bosses left.');
  });
  test('Defeating Super Shredder ends the game at once', () => {
    const s = newGame(3);
    const p = s.turn;
    s.destroyed.push(s.activeBoss, ...s.bossStack.slice(0, -1));
    s.activeBoss = s.bossStack[s.bossStack.length - 1];
    s.bossStack = [];
    s.turnInfo.attackOn = false; // his attack is tested in stage 2
    s.power = 12;
    TMNT.buyCard(s, p, 'boss');
    eq(!!s.over, true);
    eq(s.over.reason, 'Super Shredder was defeated.');
    throws(() => TMNT.endTurn(s, p), 'Moves after game over');
  });

  // ---------- Scoring ----------
  test('Score counts VP on every card you own, including Bosses', () => {
    const s = newGame(3);
    const pl = s.players[0];
    pl.discard.push(make(s, 'turtle-power'), make(s, 'old-hob'));
    pl.inPlay.push(make(s, 'sewer-lair'));
    const sc = TMNT.scorePlayer(s, 0);
    eq(sc.bossVP, 4);
    eq(sc.cardVP, 3);
    eq(sc.vp, 7);
    eq(sc.bosses, 1);
  });
  test("Ch'rell: +2 VP for every 3 Henchmen you own", () => {
    const s = newGame(3);
    const pl = s.players[0];
    pl.discard.push(make(s, 'chrell'), make(s, 'henchmen'), make(s, 'henchmen'), make(s, 'henchmen'));
    // 3 starting + 3 = 6 Henchmen → +4
    eq(TMNT.scorePlayer(s, 0).bonusVP, 4);
  });
  test('Tie on VP: most Bosses wins; still tied: shared win', () => {
    const s = newGame(3);
    // Give P1 and P2 equal VP, P1 with a Boss.
    s.players[0].discard.push(make(s, 'hun'));
    s.players[1].discard.push(make(s, 'turtle-power'), make(s, 'turtle-power'));
    // Make the game end with nobody buying anything VP-worthy.
    s.mainDeck = [];
    s.lineUp.pop();
    TMNT.endTurn(s, s.turn);
    eq(s.over.scores[0].vp, s.over.scores[1].vp, 'Equal VP');
    eq(s.over.winners, [0], 'Most Bosses wins');

    const t = newGame(3);
    t.players[0].discard.push(make(t, 'turtle-power'));
    t.players[1].discard.push(make(t, 'turtle-power'));
    t.mainDeck = [];
    t.lineUp.pop();
    TMNT.endTurn(t, t.turn);
    eq(t.over.winners, [0, 1], 'Shared win');
  });

  // ---------- Hidden information ----------
  test('A player sees their own hand, not anyone else’s or any deck order', () => {
    const s = newGame(3);
    const v = TMNT.viewFor(s, 1);
    eq(v.players[1].hand.length, 5);
    eq(v.players[0].hand, null);
    eq(v.players[2].hand, null);
    eq('deck' in v.players[0], false, 'No deck order');
    eq('mainDeck' in v, false, 'No main deck order');
    eq('seed' in v, false, 'No random seed');
  });
  test('applyAction rejects unknown moves and out-of-turn moves', () => {
    const s = newGame(3);
    throws(() => TMNT.applyAction(s, s.turn, { type: 'cheat' }));
    throws(() => TMNT.applyAction(s, (s.turn + 1) % 3, { type: 'endTurn' }));
    TMNT.applyAction(s, s.turn, { type: 'playAll' });
  });

  // ---------- Whole games ----------
  // A simple player: play every card, buy the Boss if possible, otherwise the
  // most expensive card it can afford, until it can't afford anything.
  function simpleTurn(s) {
    const p = s.turn;
    settle(s);
    for (let i = 0; i < 60 && !s.over && s.players[p].hand.length; i++) {
      const before = s.players[p].hand.length;
      try { TMNT.playCard(s, p, s.players[p].hand[0]); } catch (e) { break; }
      settle(s);
      if (s.players[p].hand.length >= before && s.players[p].hand[0] === s.players[p].hand[before - 1]) break;
    }
    for (let guard = 0; guard < 40; guard++) {
      if (s.over) return;
      if (s.activeBoss && !TMNT.bossBlock(s) && TMNT.powerForBoss(s) >= TMNT.bossCost(s)) { TMNT.buyCard(s, p, 'boss'); settle(s); continue; }
      const options = s.lineUp.filter((u) => CARDS[s.cards[u]].cost <= TMNT.available(s) && CARDS[s.cards[u]].cost > 0);
      options.sort((a, b) => CARDS[s.cards[b]].cost - CARDS[s.cards[a]].cost);
      if (options.length) { TMNT.buyCard(s, p, 'lineup', options[0]); settle(s); continue; }
      if (s.pizza.length && TMNT.available(s) >= 3) { TMNT.buyCard(s, p, 'pizza'); settle(s); continue; }
      break;
    }
    if (!s.over) { TMNT.endTurn(s, p); settle(s); }
  }
  test('300 simulated games (3–6 players, every Boss count) all finish with no lost cards', () => {
    const lengths = [];
    for (let seed = 1; seed <= 300; seed++) {
      const n = 3 + (seed % 4);
      const bossCount = TMNT.BOSS_COUNTS[seed % 4];
      const s = newGame(n, { seed, bossCount });
      let turns = 0;
      while (!s.over && turns < 2000) { simpleTurn(s); turns++; }
      if (!s.over) throw new Error(`Game ${seed} never ended`);
      checkConservation(s);
      if (s.over.winners.length < 1) throw new Error(`Game ${seed} has no winner`);
      lengths.push(turns);
    }
    window.simStats = { min: Math.min(...lengths), max: Math.max(...lengths), avg: Math.round(lengths.reduce((a, b) => a + b, 0) / lengths.length) };
  });

  // ================= Stage 2: card effects =================
  // A test table: player 1 (index 0) is on turn. Abilities are off for player 1
  // unless the test asks for them, so Character bonuses don't mix into card checks.
  function table(opts = {}) {
    const chars = opts.chars || ['casey', 'april', 'jennika'];
    const s = TMNT.createGame({ players: chars.map((c, i) => ({ name: `P${i + 1}`, character: c })), seed: opts.seed ?? 11, skipStart: true });
    s.turn = 0;
    if (!opts.abilities) s.abilitiesOff[0] = true;
    return s;
  }
  const P = (s, i) => s.players[i];
  // Replaces the contents of a zone with new cards (old cards are set aside in "destroyed").
  function put(s, list, cardIds) {
    s.destroyed.push(...list.splice(0));
    const uids = cardIds.map((id) => make(s, id));
    list.push(...uids);
    return uids;
  }
  function setBoss(s, id) {
    if (s.activeBoss) s.destroyed.push(s.activeBoss);
    s.activeBoss = make(s, id);
    return s.activeBoss;
  }
  function play(s, id) {
    const p = s.turn;
    const uid = P(s, p).hand.find((u) => s.cards[u] === id);
    if (!uid) throw new Error(`${id} is not in the hand`);
    TMNT.playCard(s, p, uid);
    return uid;
  }
  // Answers the waiting question (for player p, or the first one waiting).
  // vals: option values or card ids; leave out to choose nothing.
  function pick(s, vals, p) {
    if (!s.pending) throw new Error('No question is waiting');
    const pr = s.pending.prompts.find((x) => !(x.id in s.pending.answers) && (p === undefined || x.player === p));
    if (!pr) throw new Error(`No question for player ${p}`);
    const list = vals === undefined ? [] : (Array.isArray(vals) ? vals : [vals]);
    const used = new Set();
    const chosen = list.map((v) => {
      const o = pr.options.find((op) => !used.has(op.value) && op.value === v) || pr.options.find((op) => !used.has(op.value) && op.cardId === v);
      if (!o) throw new Error(`"${v}" is not an option for "${pr.text}" (options: ${pr.options.map((op) => op.cardId || op.value).join(', ')})`);
      used.add(o.value);
      return o.value;
    });
    TMNT.choose(s, pr.player, chosen);
    return pr;
  }
  const none = (s) => eq(s.pending ? s.pending.prompts.map((x) => x.text) : null, null, 'No question waiting');
  const zone = (s, p, z) => ids(s, P(s, p)[z]);
  const has = (s, p, z, id) => zone(s, p, z).includes(id);

  // ----- Allies -----
  test('Fearless Leader: +3, all Allies from the discard pile go to your hand', () => {
    const s = table();
    put(s, P(s, 0).hand, ['fearless-leader']);
    put(s, P(s, 0).discard, ['splinter', 'ninja-strike', 'herman']);
    play(s, 'fearless-leader');
    eq(s.power, 3);
    eq(zone(s, 0, 'hand').sort(), ['herman', 'splinter']);
    eq(zone(s, 0, 'discard'), ['ninja-strike']);
    checkConservation(s);
  });
  test('Fugitoid: +1, up to 2 discard cards go on the bottom of your deck', () => {
    const s = table();
    put(s, P(s, 0).hand, ['fugitoid']);
    put(s, P(s, 0).deck, ['ninja-strike']);
    put(s, P(s, 0).discard, ['splinter', 'koya', 'henchmen']);
    play(s, 'fugitoid');
    pick(s, ['splinter', 'koya']);
    eq(s.power, 1);
    eq(zone(s, 0, 'deck'), ['ninja-strike', 'splinter', 'koya']);
    eq(zone(s, 0, 'discard'), ['henchmen']);
  });
  test("Harold Lilja and Angel Bridge: +2, or +3 after Nobody's Suit", () => {
    const s = table();
    put(s, P(s, 0).hand, ['harold-lilja', 'nobodys-suit', 'angel-bridge']);
    play(s, 'harold-lilja');
    eq(s.power, 2);
    play(s, 'nobodys-suit');
    play(s, 'angel-bridge');
    eq(s.power, 2 + 2 + 3);
  });
  test('Master of Machines: +2, gains every Machine in the Line-Up; Metalhead later lets you take one into hand', () => {
    const s = table();
    put(s, s.lineUp, ['battle-shell', 'turtle-van', 'splinter', 'herman', 'koya']);
    put(s, P(s, 0).hand, ['master-of-machines', 'metalhead']);
    put(s, P(s, 0).discard, []);
    play(s, 'master-of-machines');
    none(s);
    eq(s.power, 2);
    eq(zone(s, 0, 'discard').sort(), ['battle-shell', 'turtle-van']);
    eq(ids(s, s.lineUp), ['splinter', 'herman', 'koya']);
    play(s, 'metalhead');
    pick(s, 'turtle-van'); // Metalhead's own effect
    pick(s, 'battle-shell'); // Master of Machines' bonus
    eq(zone(s, 0, 'hand').sort(), ['battle-shell', 'turtle-van']);
  });
  test('Master of Machines after Metalhead asks straight away', () => {
    const s = table();
    put(s, s.lineUp, ['battle-shell', 'splinter', 'herman', 'koya', 'tatsu']);
    put(s, P(s, 0).hand, ['master-of-machines', 'metalhead']);
    put(s, P(s, 0).discard, []);
    play(s, 'metalhead'); // no Machine in discard → no question
    none(s);
    play(s, 'master-of-machines');
    pick(s, 'battle-shell');
    eq(zone(s, 0, 'hand'), ['battle-shell']);
  });
  test('Nightwatcher: gains every Foe in the Line-Up costing 7 or less', () => {
    const s = table();
    put(s, s.lineUp, ['koya', 'agent-bishop', 'splinter', 'herman', 'battle-shell']);
    put(s, P(s, 0).hand, ['nightwatcher']);
    put(s, P(s, 0).discard, []);
    play(s, 'nightwatcher');
    eq(s.power, 0);
    eq(zone(s, 0, 'discard').sort(), ['agent-bishop', 'koya']);
    eq(s.lineUp.length, 3);
  });
  test('Party Animal: +1 alone, +3 with an Ally or Team-Up played before or after', () => {
    let s = table();
    put(s, P(s, 0).hand, ['party-animal', 'ninja-strike']);
    play(s, 'party-animal');
    play(s, 'ninja-strike');
    eq(s.power, 2, 'Alone (Ninja Strike is not an Ally)');
    s = table();
    put(s, P(s, 0).hand, ['party-animal', 'splinter']);
    play(s, 'party-animal');
    play(s, 'splinter');
    eq(s.power, 6, 'Ally after');
    s = table();
    put(s, P(s, 0).hand, ['pizza-party', 'party-animal']);
    play(s, 'pizza-party');
    play(s, 'party-animal');
    eq(s.power, 5, 'Team-Up before');
    s = table();
    put(s, P(s, 0).hand, ['party-animal', 'party-animal']);
    play(s, 'party-animal');
    play(s, 'party-animal');
    eq(s.power, 6, 'Two Party Animals count each other');
  });
  test('Punk Frogs: +2 and destroy a Henchmen, or take a Pizza Party into your hand', () => {
    let s = table();
    put(s, P(s, 0).hand, ['punk-frogs', 'henchmen']);
    play(s, 'punk-frogs');
    pick(s, 'destroy');
    pick(s, 'henchmen');
    eq(s.power, 2);
    eq(zone(s, 0, 'hand'), []);
    s = table();
    put(s, P(s, 0).hand, ['punk-frogs']);
    play(s, 'punk-frogs');
    pick(s, 'pizza');
    eq(zone(s, 0, 'hand'), ['pizza-party']);
    eq(s.pizza.length, 15);
  });
  test('Triceratons: +2, or +5 if you control a Location', () => {
    const s = table();
    put(s, P(s, 0).hand, ['triceratons', 'triceratons']);
    play(s, 'triceratons');
    eq(s.power, 2);
    put(s, P(s, 0).inPlay, ['sewer-lair']);
    play(s, 'triceratons');
    eq(s.power, 7);
  });
  test('Usagi Yojimbo: plays a Line-Up card, which goes back to the Line-Up at the end of the turn', () => {
    const s = table();
    put(s, s.lineUp, ['turtle-power', 'koya', 'tatsu', 'herman', 'slash']);
    put(s, P(s, 0).hand, ['usagi-yojimbo']);
    play(s, 'usagi-yojimbo');
    pick(s, 'turtle-power');
    eq(s.power, 5);
    TMNT.endTurn(s, 0);
    settle(s);
    eq(ids(s, s.lineUp).includes('turtle-power'), true, 'Back in the Line-Up');
    eq(has(s, 0, 'discard', 'turtle-power'), false);
    checkConservation(s);
  });
  test('Vernon Fenwick: draw a card', () => {
    const s = table();
    put(s, P(s, 0).hand, ['vernon-fenwick']);
    put(s, P(s, 0).deck, ['splinter']);
    play(s, 'vernon-fenwick');
    eq(s.power, 0);
    eq(zone(s, 0, 'hand'), ['splinter']);
  });
  test('Neutrinos: +4 with an empty discard pile, otherwise +2', () => {
    const s = table();
    put(s, P(s, 0).hand, ['neutrinos', 'neutrinos']);
    put(s, P(s, 0).discard, []);
    play(s, 'neutrinos');
    eq(s.power, 4);
    put(s, P(s, 0).discard, ['ninja-strike']);
    play(s, 'neutrinos');
    eq(s.power, 6);
  });
  test('Splinter: +3', () => {
    const s = table();
    put(s, P(s, 0).hand, ['splinter']);
    play(s, 'splinter');
    eq(s.power, 3);
  });

  // ----- Mutanimals -----
  test('Herman: +2 and must destroy a Henchmen', () => {
    const s = table();
    put(s, P(s, 0).hand, ['herman', 'henchmen']);
    put(s, P(s, 0).discard, ['henchmen']);
    play(s, 'herman');
    const pr = pick(s, P(s, 0).hand.find((u) => s.cards[u] === 'henchmen'));
    eq(pr.min, 1, 'Not optional');
    eq(s.power, 2);
    eq(zone(s, 0, 'hand'), []);
  });
  test('Man Ray: +1, +1 per other Mutanimal in play, hand or discard', () => {
    const s = table();
    put(s, P(s, 0).hand, ['man-ray', 'slash']);
    put(s, P(s, 0).discard, ['herman', 'splinter']);
    play(s, 'man-ray');
    eq(s.power, 3);
  });
  test('Mondo Gecko: draw 2', () => {
    const s = table();
    put(s, P(s, 0).hand, ['mondo-gecko']);
    put(s, P(s, 0).deck, ['koya', 'tatsu', 'slash']);
    play(s, 'mondo-gecko');
    eq(zone(s, 0, 'hand'), ['koya', 'tatsu']);
  });
  test("Monkey Brains: plays the top Boss's text, and the Boss stays", () => {
    const s = table();
    const hob = s.activeBoss;
    put(s, P(s, 0).hand, ['monkey-brains']);
    put(s, P(s, 0).discard, ['herman']);
    play(s, 'monkey-brains');
    pick(s, 'herman');
    eq(s.power, 2);
    eq(zone(s, 0, 'hand'), ['herman']);
    eq(s.activeBoss, hob);
  });
  test('Mutagen Man: +2; top 3 cards: 1 to hand, 1 to discard, 1 to the bottom', () => {
    const s = table();
    put(s, P(s, 0).hand, ['mutagen-man']);
    put(s, P(s, 0).deck, ['koya', 'tatsu', 'slash', 'herman']);
    put(s, P(s, 0).discard, []);
    play(s, 'mutagen-man');
    pick(s, 'koya');
    pick(s, 'tatsu');
    eq(s.power, 2);
    eq(zone(s, 0, 'hand'), ['koya']);
    eq(zone(s, 0, 'discard'), ['tatsu']);
    eq(zone(s, 0, 'deck'), ['herman', 'slash']);
  });
  test('Pigeon Pete: +1', () => {
    const s = table();
    put(s, P(s, 0).hand, ['pigeon-pete']);
    play(s, 'pigeon-pete');
    eq(s.power, 1);
  });
  test('Sally Pride: +2; with another Mutanimal, draw or destroy a Henchmen', () => {
    let s = table();
    put(s, P(s, 0).hand, ['sally-pride']);
    put(s, P(s, 0).discard, []);
    play(s, 'sally-pride');
    none(s);
    eq(s.power, 2);
    s = table();
    put(s, P(s, 0).hand, ['sally-pride']);
    put(s, P(s, 0).discard, ['herman', 'henchmen']);
    put(s, P(s, 0).deck, ['koya']);
    play(s, 'sally-pride');
    pick(s, 'draw');
    eq(zone(s, 0, 'hand'), ['koya']);
  });
  test('Slash: destroy a discard card for +3, otherwise +1', () => {
    let s = table();
    put(s, P(s, 0).hand, ['slash']);
    put(s, P(s, 0).discard, ['henchmen']);
    play(s, 'slash');
    pick(s, 'henchmen');
    eq(s.power, 3);
    eq(zone(s, 0, 'discard'), []);
    s = table();
    put(s, P(s, 0).hand, ['slash']);
    put(s, P(s, 0).discard, ['henchmen']);
    play(s, 'slash');
    pick(s);
    eq(s.power, 1);
  });

  // ----- Foes -----
  test('Bebop and Rocksteady pairs: +3 alone, +5 each when both are played', () => {
    const s = table();
    put(s, P(s, 0).hand, ['bebop-1980', 'rocksteady-1980']);
    play(s, 'bebop-1980');
    pick(s, 'no'); // don't leave it waiting
    eq(s.power, 3);
    play(s, 'rocksteady-1980');
    none(s);
    eq(s.power, 10);
  });
  test('Bebop left in play waits, then pays +10 with Rocksteady on a later turn', () => {
    const s = table();
    put(s, P(s, 0).hand, ['super-bebop']);
    play(s, 'super-bebop');
    pick(s, 'yes');
    eq(s.power, 0);
    eq(zone(s, 0, 'duration'), ['super-bebop']);
    TMNT.endTurn(s, 0); settle(s);
    TMNT.endTurn(s, 1); settle(s);
    TMNT.endTurn(s, 2); settle(s);
    eq(zone(s, 0, 'duration'), ['super-bebop'], 'Still waiting');
    put(s, P(s, 0).hand, ['mighty-rocksteady']);
    play(s, 'mighty-rocksteady');
    none(s);
    eq(s.power, 10);
    eq(zone(s, 0, 'played').sort(), ['mighty-rocksteady', 'super-bebop']);
    checkConservation(s);
  });
  test('Agent Bishop: +3, destroy up to 2; +5 more if one was a Mutanimal', () => {
    const s = table();
    put(s, P(s, 0).hand, ['agent-bishop', 'herman', 'henchmen']);
    play(s, 'agent-bishop');
    pick(s, ['herman', 'henchmen']);
    eq(s.power, 8);
    eq(zone(s, 0, 'hand'), []);
  });
  test('Baxter the Fly: +4 if the top card is a Henchmen or Machine, otherwise +2', () => {
    const s = table();
    put(s, P(s, 0).hand, ['baxter-the-fly', 'baxter-the-fly']);
    put(s, P(s, 0).deck, ['henchmen']);
    play(s, 'baxter-the-fly');
    eq(s.power, 4);
    put(s, P(s, 0).deck, ['ninja-strike']);
    play(s, 'baxter-the-fly');
    eq(s.power, 6);
  });
  test('Bludgeon: goes on top of your deck if Koya was played', () => {
    const s = table();
    const [b] = put(s, s.lineUp, ['bludgeon', 'tatsu', 'tatsu', 'herman', 'slash']);
    put(s, P(s, 0).hand, ['koya']);
    play(s, 'koya');
    settle(s);
    s.power += 10;
    TMNT.buyCard(s, 0, 'lineup', b);
    none(s);
    eq(P(s, 0).deck[0], b);
  });
  test("Ch'rell: +3 and gain a Triceratons from the Line-Up", () => {
    const s = table();
    put(s, s.lineUp, ['triceratons', 'tatsu', 'koya', 'herman', 'slash']);
    put(s, P(s, 0).hand, ['chrell']);
    put(s, P(s, 0).discard, []);
    play(s, 'chrell');
    pick(s, 'triceratons');
    eq(s.power, 3);
    eq(zone(s, 0, 'discard'), ['triceratons']);
  });
  test('Chrome Dome: others discard their top card and gain a Henchmen if it cost 1+', () => {
    const s = table();
    put(s, P(s, 0).hand, ['chrome-dome']);
    put(s, P(s, 1).hand, []); put(s, P(s, 2).hand, []);
    put(s, P(s, 1).deck, ['splinter']); put(s, P(s, 1).discard, []);
    put(s, P(s, 2).deck, ['ninja-strike']); put(s, P(s, 2).discard, []);
    play(s, 'chrome-dome');
    eq(s.power, 2);
    eq(zone(s, 1, 'discard').sort(), ['henchmen', 'splinter']);
    eq(zone(s, 2, 'discard'), ['ninja-strike']);
    checkConservation(s);
  });
  test('Dogpound/Fishface: draw on a match, discard the top card on a miss', () => {
    const s = table();
    put(s, P(s, 0).hand, ['dogpound-fishface', 'dogpound-fishface']);
    put(s, P(s, 0).discard, []);
    put(s, P(s, 0).deck, ['vernon-fenwick', 'koya']); // costs 2 (even), 5 (odd)
    play(s, 'dogpound-fishface');
    pick(s, 'odd');
    eq(zone(s, 0, 'discard'), ['vernon-fenwick'], 'Miss');
    play(s, 'dogpound-fishface');
    pick(s, 'odd');
    eq(has(s, 0, 'hand', 'koya'), true, 'Match');
    eq(s.power, 2);
  });
  test('Foot Elite Guard: others put a Henchmen from their discard pile on top of their deck', () => {
    const s = table();
    put(s, P(s, 0).hand, ['foot-elite-guard']);
    put(s, P(s, 1).hand, []); put(s, P(s, 2).hand, []);
    put(s, P(s, 1).discard, ['ninja-strike', 'henchmen']);
    play(s, 'foot-elite-guard');
    eq(s.cards[P(s, 1).deck[0]], 'henchmen');
    eq(zone(s, 1, 'discard'), ['ninja-strike']);
  });
  test('Granitor and Trag: draw, then discard or destroy a card from your hand', () => {
    const s = table();
    put(s, P(s, 0).hand, ['granitor', 'trag', 'henchmen']);
    put(s, P(s, 0).deck, ['koya', 'tatsu']);
    put(s, P(s, 0).discard, []);
    play(s, 'granitor');
    pick(s, 'henchmen');
    pick(s, 'destroy');
    play(s, 'trag');
    pick(s, 'koya');
    pick(s, 'discard');
    eq(zone(s, 0, 'hand'), ['tatsu']);
    eq(zone(s, 0, 'discard'), ['koya']);
    eq(s.cards[s.henchmen[s.henchmen.length - 1]], 'henchmen', 'the destroyed Henchmen went back to the Henchmen pile');
  });
  test("Kitsune: others discard their top card and you play the non-Locations", () => {
    const s = table();
    put(s, P(s, 0).hand, ['kitsune']);
    put(s, P(s, 1).hand, []); put(s, P(s, 2).hand, []);
    put(s, P(s, 1).deck, ['turtle-power']);
    put(s, P(s, 2).deck, ['sewer-lair']);
    play(s, 'kitsune');
    eq(s.power, 5);
    eq(zone(s, 1, 'discard').includes('turtle-power'), true);
    eq(zone(s, 2, 'discard').includes('sewer-lair'), true);
    checkConservation(s);
  });
  test('Kitsune makes Alopex discard 2 and you choose one to play', () => {
    const s = table({ chars: ['casey', 'alopex', 'april'] });
    put(s, P(s, 0).hand, ['kitsune']);
    put(s, P(s, 1).hand, []); put(s, P(s, 2).hand, []);
    put(s, P(s, 1).deck, ['turtle-power', 'pizza-party']);
    put(s, P(s, 2).deck, ['ninja-strike']);
    play(s, 'kitsune');
    pick(s, 'pizza-party');
    eq(s.power, 3);
  });
  test('Koya: +3, +1 with a Henchmen played before or after; others gain a Henchmen', () => {
    let s = table();
    put(s, P(s, 0).hand, ['henchmen', 'koya']);
    put(s, P(s, 1).discard, []);
    play(s, 'henchmen');
    play(s, 'koya');
    eq(s.power, 4);
    eq(zone(s, 1, 'discard'), ['henchmen']);
    s = table();
    put(s, P(s, 0).hand, ['koya', 'henchmen']);
    play(s, 'koya');
    play(s, 'henchmen');
    eq(s.power, 4);
  });
  test('Lord Dregg: pay 3 Power any number of times to gain the main deck top, otherwise +1', () => {
    let s = table();
    put(s, P(s, 0).hand, ['lord-dregg']);
    put(s, P(s, 0).discard, []);
    s.mainDeck.unshift(make(s, 'tatsu'), make(s, 'pigeon-pete'));
    s.power = 6;
    play(s, 'lord-dregg');
    pick(s, 'yes');
    pick(s, 'yes');
    none(s);
    eq(TMNT.available(s), 0);
    eq(zone(s, 0, 'discard').sort(), ['pigeon-pete', 'tatsu']);
    s = table();
    put(s, P(s, 0).hand, ['lord-dregg']);
    s.power = 3;
    play(s, 'lord-dregg');
    pick(s, 'no');
    eq(s.power, 4);
  });
  test('Rahzar and Tokka: +4 each, +1 each when both are played', () => {
    const s = table();
    put(s, P(s, 0).hand, ['rahzar', 'tokka']);
    play(s, 'rahzar');
    eq(s.power, 4);
    play(s, 'tokka');
    eq(s.power, 10);
  });
  test('Tatsu: +1, +1 per Henchmen played before or after', () => {
    const s = table();
    put(s, P(s, 0).hand, ['henchmen', 'henchmen', 'tatsu', 'henchmen']);
    play(s, 'henchmen'); play(s, 'henchmen');
    play(s, 'tatsu');
    eq(s.power, 3);
    play(s, 'henchmen');
    eq(s.power, 4);
  });
  test('Tiger Claw: +3; may go on top of your deck when bought', () => {
    const s = table();
    put(s, P(s, 0).hand, ['tiger-claw']);
    play(s, 'tiger-claw');
    eq(s.power, 3);
    const [tc] = put(s, s.lineUp, ['tiger-claw', 'tatsu', 'koya', 'herman', 'slash']);
    s.power = 10;
    TMNT.buyCard(s, 0, 'lineup', tc);
    pick(s, 'top');
    eq(P(s, 0).deck[0], tc);
  });

  // ----- Machines -----
  test('Battle Shell: +2 and the Boss costs 2 less', () => {
    const s = table();
    put(s, P(s, 0).hand, ['battle-shell']);
    play(s, 'battle-shell');
    eq(s.power, 2);
    eq(TMNT.bossCost(s), 6);
  });
  test('Portal Projector: +3 if the top card costs 1+, otherwise +2', () => {
    const s = table();
    put(s, P(s, 0).hand, ['portal-projector', 'portal-projector']);
    put(s, P(s, 0).deck, ['splinter']);
    play(s, 'portal-projector');
    eq(s.power, 3);
    put(s, P(s, 0).deck, ['henchmen']);
    play(s, 'portal-projector');
    eq(s.power, 5);
  });
  test('Metalhead: puts a Machine from your discard pile into your hand', () => {
    const s = table();
    put(s, P(s, 0).hand, ['metalhead']);
    put(s, P(s, 0).discard, ['turtle-com', 'splinter']);
    play(s, 'metalhead');
    pick(s, 'turtle-com');
    eq(zone(s, 0, 'hand'), ['turtle-com']);
  });
  test("Ninja Smoke Bombs and Nobody's Suit: +1 and +2", () => {
    const s = table();
    put(s, P(s, 0).hand, ['smoke-bombs', 'nobodys-suit']);
    play(s, 'smoke-bombs');
    play(s, 'nobodys-suit');
    eq(s.power, 3);
  });
  test('Taser Weapons: stays in play; every 4th Machine from the Line-Up gives +4', () => {
    const s = table();
    put(s, P(s, 0).hand, ['taser-weapons']);
    play(s, 'taser-weapons');
    eq(s.power, 0);
    const lu = put(s, s.lineUp, ['battle-shell', 'battle-shell', 'portal-projector', 'turtle-com', 'koya']);
    s.power = 100;
    for (let i = 0; i < 4; i++) TMNT.buyCard(s, 0, 'lineup', lu[i]);
    none(s);
    eq(s.power, 104);
    TMNT.endTurn(s, 0); settle(s);
    eq(zone(s, 0, 'inPlay'), ['taser-weapons']);
  });
  test('Turtle Blimp: +2 and draw, or take a Line-Up card costing 3 or less into your hand', () => {
    let s = table();
    put(s, s.lineUp, ['vernon-fenwick', 'koya', 'tatsu', 'herman', 'slash']);
    put(s, P(s, 0).hand, ['turtle-blimp']);
    play(s, 'turtle-blimp');
    pick(s, 'take');
    pick(s, 'vernon-fenwick');
    eq(s.power, 2);
    eq(zone(s, 0, 'hand'), ['vernon-fenwick']);
    s = table();
    put(s, P(s, 0).hand, ['turtle-blimp']);
    put(s, P(s, 0).deck, ['koya']);
    play(s, 'turtle-blimp');
    pick(s, 'draw');
    eq(zone(s, 0, 'hand'), ['koya']);
  });
  test('Turtle Com: +1, may discard the top card of your deck', () => {
    const s = table();
    put(s, P(s, 0).hand, ['turtle-com']);
    put(s, P(s, 0).deck, ['henchmen', 'koya']);
    put(s, P(s, 0).discard, []);
    play(s, 'turtle-com');
    pick(s, 'yes');
    eq(zone(s, 0, 'discard'), ['henchmen']);
    eq(zone(s, 0, 'deck'), ['koya']);
  });
  test('Turtle Cycle: +1, may move a discard card to the top of your deck', () => {
    const s = table();
    put(s, P(s, 0).hand, ['turtle-cycle']);
    put(s, P(s, 0).discard, ['splinter']);
    play(s, 'turtle-cycle');
    pick(s, 'splinter');
    eq(zone(s, 0, 'deck')[0], 'splinter');
  });
  test('Turtle Van: +1, may put an Ally from your discard pile into your hand', () => {
    const s = table();
    put(s, P(s, 0).hand, ['turtle-van']);
    put(s, P(s, 0).discard, ['splinter', 'koya']);
    play(s, 'turtle-van');
    pick(s, 'splinter');
    eq(zone(s, 0, 'hand'), ['splinter']);
    eq(s.power, 1);
  });

  // ----- Team-Ups -----
  test('Casey/April and Mikey/April: draw a card', () => {
    const s = table();
    put(s, P(s, 0).hand, ['casey-april', 'mikey-april']);
    put(s, P(s, 0).deck, ['koya', 'tatsu']);
    play(s, 'casey-april');
    play(s, 'mikey-april');
    eq(zone(s, 0, 'hand'), ['koya', 'tatsu']);
  });
  test('Donatello/Fugitoid (and the other reveal Team-Ups): play a revealed non-Location, it stays on its deck', () => {
    for (const id of ['donatello-fugitoid', 'leonardo-jennika', 'leonardo-usagi']) {
      const s = table();
      put(s, P(s, 0).hand, [id]);
      put(s, P(s, 0).deck, ['ninja-strike']);
      put(s, P(s, 1).deck, ['turtle-power']);
      put(s, P(s, 2).deck, ['sewer-lair']);
      play(s, id);
      const pr = pick(s, 'turtle-power');
      eq(pr.options.map((o) => o.cardId).sort(), ['ninja-strike', 'turtle-power'], 'Locations left out');
      eq(s.power, 5, id);
      eq(zone(s, 1, 'deck'), ['turtle-power']);
    }
  });
  test('A reveal Team-Up cannot play another reveal Team-Up (it would loop forever)', () => {
    const s = table();
    put(s, P(s, 0).hand, ['donatello-fugitoid']);
    put(s, P(s, 0).deck, ['leonardo-usagi']);
    put(s, P(s, 1).deck, ['leonardo-jennika']);
    put(s, P(s, 2).deck, ['ninja-strike']);
    play(s, 'donatello-fugitoid');
    const pr = pick(s, 'ninja-strike');
    eq(pr.options.length, 1, 'Reveal Team-Ups left out');
  });
  test('Donatello/Metalhead: +2, +1 for each other player who destroys a Henchmen', () => {
    const s = table();
    put(s, P(s, 0).hand, ['donatello-metalhead']);
    put(s, P(s, 1).hand, ['henchmen']);
    put(s, P(s, 2).hand, ['henchmen']);
    play(s, 'donatello-metalhead');
    pick(s, 'henchmen', 1);
    pick(s, undefined, 2);
    eq(s.power, 3);
    eq(zone(s, 1, 'hand'), []);
    eq(zone(s, 2, 'hand'), ['henchmen']);
  });
  test('Splinter Team-Ups: +3, may destroy a card from hand or discard', () => {
    for (const id of ['donatello-splinter', 'leonardo-splinter', 'michelangelo-splinter', 'rafael-splinter']) {
      const s = table();
      put(s, P(s, 0).hand, [id, 'henchmen']);
      play(s, id);
      pick(s, 'henchmen');
      eq(s.power, 3, id);
      eq(zone(s, 0, 'hand'), []);
    }
  });
  test('Mikey/Mondo Gecko: +2, +1 per Team-Up in your discard pile', () => {
    const s = table();
    put(s, P(s, 0).hand, ['mikey-mondo']);
    put(s, P(s, 0).discard, ['pizza-party', 'turtle-power', 'koya']);
    play(s, 'mikey-mondo');
    eq(s.power, 4);
  });
  test('Rafael/Alopex, Rafael/Casey and Pizza Party: +2', () => {
    const s = table();
    put(s, P(s, 0).hand, ['rafael-alopex', 'rafael-casey', 'pizza-party']);
    play(s, 'rafael-alopex'); play(s, 'rafael-casey'); play(s, 'pizza-party');
    eq(s.power, 6);
  });

  // ----- Locations -----
  test('Sewer Lair: puts an Ally from discard on top; first Ally each turn draws a card (+2 at 10 tokens)', () => {
    const s = table();
    put(s, P(s, 0).hand, ['sewer-lair', 'splinter', 'herman']);
    put(s, P(s, 0).discard, ['splinter']);
    put(s, P(s, 0).deck, ['koya', 'tatsu']);
    const [loc] = P(s, 0).hand;
    play(s, 'sewer-lair');
    pick(s, 'splinter');
    eq(zone(s, 0, 'deck')[0], 'splinter');
    P(s, 0).tokens[loc] = 10;
    play(s, 'splinter');
    eq(zone(s, 0, 'hand').sort(), ['herman', 'splinter'], 'Drew 1');
    eq(s.power, 3 + 2, '+2 at 10 tokens');
    play(s, 'herman');
    settle(s);
    eq(P(s, 0).hand.length, 1, 'Only the first Ally draws');
  });
  test('Burnow Island: swap Henchmen in hand for new cards; first Henchmen each turn draws', () => {
    const s = table();
    put(s, P(s, 0).hand, ['burnow-island', 'henchmen', 'henchmen', 'ninja-strike']);
    put(s, P(s, 0).deck, ['koya', 'tatsu', 'slash']);
    put(s, P(s, 0).discard, []);
    play(s, 'burnow-island');
    pick(s, ['henchmen', 'henchmen']);
    eq(zone(s, 0, 'hand').sort(), ['koya', 'ninja-strike', 'tatsu']);
    eq(zone(s, 0, 'discard'), ['henchmen', 'henchmen']);
  });
  test('Channel 6: adds 2 cards to the Line-Up; first 2- or 3-cost card each turn draws', () => {
    const s = table();
    put(s, P(s, 0).hand, ['channel-6', 'vernon-fenwick']);
    put(s, P(s, 0).deck, ['koya', 'tatsu', 'slash']);
    play(s, 'channel-6');
    eq(s.lineUp.length, 7);
    play(s, 'vernon-fenwick');
    eq(P(s, 0).hand.length, 2, 'Vernon draws 1 and Channel 6 draws 1');
  });
  test("Harold Lilja's Lab: take a Machine from the top 3, the rest go back", () => {
    const s = table();
    put(s, P(s, 0).hand, ['lilja-lab']);
    put(s, P(s, 0).deck, ['battle-shell', 'ninja-strike', 'henchmen', 'koya']);
    play(s, 'lilja-lab');
    pick(s, 'battle-shell');
    eq(zone(s, 0, 'hand'), ['battle-shell']);
    eq(zone(s, 0, 'deck'), ['ninja-strike', 'henchmen', 'koya']);
  });
  test('Pizza Parlor: gain a Pizza Party into your hand; first Team-Up each turn draws', () => {
    const s = table();
    put(s, P(s, 0).hand, ['pizza-parlor']);
    put(s, P(s, 0).deck, ['koya']);
    play(s, 'pizza-parlor');
    eq(zone(s, 0, 'hand'), ['pizza-party']);
    play(s, 'pizza-party');
    eq(zone(s, 0, 'hand'), ['koya']);
  });
  test('Technodrome: every other player gains a Henchmen; first Foe each turn draws', () => {
    const s = table();
    put(s, P(s, 0).hand, ['technodrome', 'koya']);
    put(s, P(s, 0).deck, ['tatsu']);
    put(s, P(s, 1).discard, []); put(s, P(s, 2).discard, []);
    play(s, 'technodrome');
    eq(zone(s, 1, 'discard'), ['henchmen']);
    eq(zone(s, 2, 'discard'), ['henchmen']);
    play(s, 'koya');
    eq(has(s, 0, 'hand', 'tatsu'), true);
  });

  // ----- Bosses you own -----
  test('Hun: +3, +1 per OTHER player with a Henchmen in hand', () => {
    const s = table();
    put(s, P(s, 0).hand, ['hun', 'henchmen']);
    put(s, P(s, 1).hand, ['henchmen']);
    put(s, P(s, 2).hand, ['ninja-strike']);
    play(s, 'hun');
    eq(s.power, 4, "the player's own Henchmen doesn't count");
  });
  test('Karai: draw 2, +1 per Henchmen played this turn', () => {
    const s = table();
    put(s, P(s, 0).hand, ['karai']);
    put(s, P(s, 0).deck, ['henchmen', 'koya']);
    play(s, 'karai');
    eq(P(s, 0).hand.length, 2);
    play(s, 'henchmen');
    eq(s.power, 1);
  });
  test('Evil Metalhead: destroy up to 2 Henchmen; Machines give +1 this turn', () => {
    const s = table();
    put(s, P(s, 0).hand, ['evil-metalhead', 'henchmen', 'battle-shell']);
    play(s, 'evil-metalhead');
    pick(s, 'henchmen');
    play(s, 'battle-shell');
    eq(s.power, 3);
  });
  test('Baxter Stockman: +1 per Machine in discard, or gain a Henchmen for +3', () => {
    let s = table();
    put(s, P(s, 0).hand, ['baxter-stockman']);
    put(s, P(s, 0).discard, ['battle-shell', 'turtle-com']);
    play(s, 'baxter-stockman');
    eq(s.power, 2);
    s = table();
    put(s, P(s, 0).hand, ['baxter-stockman']);
    put(s, P(s, 0).discard, []);
    play(s, 'baxter-stockman');
    pick(s, 'yes');
    eq(s.power, 3);
    eq(zone(s, 0, 'discard'), ['henchmen']);
  });
  test('Leatherhead: +4 and destroy up to 2 Henchmen', () => {
    const s = table();
    put(s, P(s, 0).hand, ['leatherhead', 'henchmen', 'henchmen']);
    play(s, 'leatherhead');
    pick(s, ['henchmen', 'henchmen']);
    eq(s.power, 4);
    eq(P(s, 0).hand.length, 0);
  });
  test('The Rat King: draw 1 per 2 Henchmen in discard (rounded up, at least 1)', () => {
    const s = table();
    put(s, P(s, 0).hand, ['rat-king']);
    put(s, P(s, 0).discard, ['henchmen', 'henchmen', 'henchmen']);
    put(s, P(s, 0).deck, ['koya', 'tatsu', 'slash']);
    play(s, 'rat-king');
    eq(P(s, 0).hand.length, 2);
  });
  test('Bebop & Rocksteady (Boss): destroy 2 from hand for +5, otherwise +3', () => {
    const s = table();
    put(s, P(s, 0).hand, ['bebop-rocksteady', 'henchmen', 'henchmen']);
    play(s, 'bebop-rocksteady');
    pick(s, 'yes');
    pick(s, ['henchmen', 'henchmen']);
    eq(s.power, 5);
  });
  test('Shredder (Boss): +5, Henchmen give +1 afterwards', () => {
    const s = table();
    put(s, P(s, 0).hand, ['shredder', 'henchmen']);
    play(s, 'shredder');
    play(s, 'henchmen');
    eq(s.power, 6);
  });
  test('Krang (Boss): +5, +7 with a Location, +8 with Burnow Island', () => {
    const s = table();
    put(s, P(s, 0).hand, ['krang', 'krang', 'krang']);
    play(s, 'krang');
    put(s, P(s, 0).inPlay, ['sewer-lair']);
    play(s, 'krang');
    put(s, P(s, 0).inPlay, ['burnow-island']);
    play(s, 'krang');
    eq(s.power, 5 + 7 + 8);
  });

  // ----- Boss attacks at the start of your turn -----
  function startWith(s, bossId) { setBoss(s, bossId); TMNT.runStartOfTurn(s); }
  test("Old Hob's attack: +2 cost per Mutanimal in the Line-Up", () => {
    const s = table();
    put(s, s.lineUp, ['herman', 'slash', 'koya', 'tatsu', 'splinter']);
    startWith(s, 'old-hob');
    eq(TMNT.bossCost(s), 12);
  });
  test("Hun's attack: gain a Henchmen if you have 2 or fewer in your discard", () => {
    const s = table();
    put(s, P(s, 0).hand, []);
    put(s, P(s, 0).discard, ['henchmen']);
    startWith(s, 'hun');
    eq(zone(s, 0, 'discard'), ['henchmen', 'henchmen']);
  });
  test("Karai's attack: playing an Ally gains you a Henchmen", () => {
    const s = table();
    put(s, P(s, 0).hand, ['splinter']);
    put(s, P(s, 0).discard, []);
    startWith(s, 'karai');
    pick(s, 'none'); // don't defend with Splinter
    play(s, 'splinter');
    eq(zone(s, 0, 'discard'), ['henchmen']);
  });
  test("Evil Metalhead's attack: discard a card before your first Machine (or don't play it)", () => {
    const s = table();
    put(s, P(s, 0).hand, ['battle-shell', 'battle-shell', 'ninja-strike']);
    put(s, P(s, 0).discard, []);
    startWith(s, 'evil-metalhead');
    play(s, 'battle-shell');
    pick(s, 'cancel');
    eq(P(s, 0).hand.length, 3, 'Cancelled');
    play(s, 'battle-shell');
    pick(s, 'ninja-strike');
    play(s, 'battle-shell');
    none(s);
    eq(s.power, 4);
    eq(zone(s, 0, 'discard'), ['ninja-strike']);
  });
  test("Baxter Stockman's attack: discard a Machine or gain a Henchmen", () => {
    const s = table();
    put(s, P(s, 0).hand, ['battle-shell']);
    put(s, P(s, 0).discard, []);
    startWith(s, 'baxter-stockman');
    pick(s, 'discard');
    pick(s, 'battle-shell');
    eq(zone(s, 0, 'discard'), ['battle-shell']);
  });
  test("Leatherhead's attack: discard your lowest-cost Ally", () => {
    const s = table();
    put(s, P(s, 0).hand, ['splinter', 'vernon-fenwick', 'koya']);
    put(s, P(s, 0).discard, []);
    startWith(s, 'leatherhead');
    pick(s, 'none');
    eq(zone(s, 0, 'discard'), ['vernon-fenwick']);
  });
  test("The Rat King's attack: a Henchmen goes on top of your deck", () => {
    const s = table();
    put(s, P(s, 0).hand, []);
    startWith(s, 'rat-king');
    eq(s.cards[P(s, 0).deck[0]], 'henchmen');
  });
  test("Bebop & Rocksteady's attack: reveal a Foe or discard a card", () => {
    let s = table();
    put(s, P(s, 0).hand, ['koya', 'splinter']);
    startWith(s, 'bebop-rocksteady');
    pick(s, 'none');
    none(s);
    eq(P(s, 0).hand.length, 2);
    s = table();
    put(s, P(s, 0).hand, ['splinter', 'ninja-strike']);
    put(s, P(s, 0).discard, []);
    startWith(s, 'bebop-rocksteady');
    pick(s, 'none'); // Splinter could defend; don't
    pick(s, 'ninja-strike');
    eq(zone(s, 0, 'discard'), ['ninja-strike']);
  });
  test("Shredder's attack: can't be defeated with more Foes than Allies in the Line-Up; cost +1 per big Ally", () => {
    const s = table();
    put(s, s.lineUp, ['koya', 'tatsu', 'splinter', 'herman', 'rahzar']);
    put(s, P(s, 0).hand, ['splinter']);
    startWith(s, 'shredder');
    pick(s, 'none');
    eq(!!TMNT.bossBlock(s), true);
    put(s, s.lineUp, ['koya', 'splinter', 'herman', 'slash', 'tatsu']);
    eq(TMNT.bossBlock(s), null);
    play(s, 'splinter');
    eq(TMNT.bossCost(s), 12);
  });
  test("Krang's attack: needs a Machine played or in the Line-Up", () => {
    const s = table();
    put(s, s.lineUp, ['koya', 'tatsu', 'splinter', 'herman', 'rahzar']);
    put(s, P(s, 0).hand, ['battle-shell']);
    startWith(s, 'krang');
    eq(!!TMNT.bossBlock(s), true);
    play(s, 'battle-shell');
    eq(TMNT.bossBlock(s), null);
  });
  test("Super Shredder's attack: destroy a 2+ cost card from hand to defeat him; that ends the game", () => {
    const s = table();
    put(s, P(s, 0).hand, ['ninja-strike']);
    startWith(s, 'super-shredder');
    eq(!!TMNT.bossBlock(s), true);
    put(s, P(s, 0).hand, ['koya', 'tatsu']);
    s.power = 12;
    TMNT.buyCard(s, 0, 'boss');
    pick(s, 'koya');
    eq(s.over.reason, 'Super Shredder was defeated.');
  });
  test('Defense against a start-of-turn attack: Smoke Bombs is discarded and draws a card', () => {
    const s = table();
    put(s, P(s, 0).hand, ['smoke-bombs']);
    put(s, P(s, 0).deck, ['koya']);
    put(s, P(s, 0).discard, []);
    startWith(s, 'hun');
    pick(s, 'smoke-bombs');
    eq(s.turnInfo.attackOn, false);
    eq(zone(s, 0, 'discard'), ['smoke-bombs'], 'No Henchmen gained');
    eq(zone(s, 0, 'hand'), ['koya']);
  });

  // ----- Defense against card attacks -----
  test('Defense cards: Splinter stays in hand; others are discarded and give their bonus', () => {
    const cases = [
      ['splinter', { hand: ['splinter'], discard: [] }],
      ['smoke-bombs', { hand: ['koya'], discard: ['smoke-bombs'] }],
      ['nobodys-suit', { hand: ['koya', 'tatsu'], discard: ['nobodys-suit'] }],
      ['vernon-fenwick', { hand: [], discard: ['vernon-fenwick'] }],
      ['man-ray', { hand: [], discard: ['man-ray'] }],
      ['pigeon-pete', { hand: [], discard: ['pigeon-pete'] }],
      ['mondo-gecko', { hand: ['koya'], discard: ['mondo-gecko'] }],
      ['mikey-april', { hand: ['koya', 'tatsu'], discard: ['mikey-april'] }],
    ];
    for (const [id, want] of cases) {
      const s = table();
      put(s, P(s, 0).hand, ['koya']);
      put(s, P(s, 1).hand, [id]);
      put(s, P(s, 1).deck, ['koya', 'tatsu', 'slash']);
      put(s, P(s, 1).discard, []);
      put(s, P(s, 2).hand, []);
      put(s, P(s, 2).discard, []);
      play(s, 'koya');
      pick(s, id, 1);
      eq(zone(s, 1, 'hand'), want.hand, `${id} hand`);
      eq(zone(s, 1, 'discard'), want.discard, `${id} discard (no Henchmen)`);
      eq(zone(s, 2, 'discard'), ['henchmen'], 'Undefended player is hit');
    }
  });
  test('Mikey/April defense: draws a third card if one of the two is a Team-Up', () => {
    const s = table();
    put(s, P(s, 0).hand, ['koya']);
    put(s, P(s, 1).hand, ['mikey-april']);
    put(s, P(s, 1).deck, ['pizza-party', 'koya', 'tatsu']);
    play(s, 'koya');
    pick(s, 'mikey-april', 1);
    eq(P(s, 1).hand.length, 3);
  });
  test('Casey/April, Rafael/Alopex, Rafael/Casey defense: draw, then may destroy from discard', () => {
    for (const id of ['casey-april', 'rafael-alopex', 'rafael-casey']) {
      const s = table();
      put(s, P(s, 0).hand, ['koya']);
      put(s, P(s, 1).hand, [id]);
      put(s, P(s, 1).deck, ['koya']);
      put(s, P(s, 1).discard, ['henchmen']);
      play(s, 'koya');
      pick(s, id, 1);
      pick(s, 'henchmen', 1);
      eq(zone(s, 1, 'hand'), ['koya'], id);
      eq(zone(s, 1, 'discard'), [id], id);
    }
  });

  // ----- First Appearances -----
  // Player 1 defeats Old Hob and ends the turn; the chosen Boss appears next.
  function appear(s, id) {
    put(s, P(s, 0).hand, []);
    put(s, P(s, 0).discard, []);
    put(s, P(s, 0).deck, ['ninja-strike', 'ninja-strike', 'ninja-strike', 'ninja-strike', 'ninja-strike', 'ninja-strike']);
    s.bossStack.unshift(make(s, id));
    s.power = 8;
    TMNT.buyCard(s, 0, 'boss');
    TMNT.endTurn(s, 0);
  }
  test('Hun appears: everyone discards 2 cards at random', () => {
    const s = table();
    put(s, P(s, 1).hand, ['koya', 'tatsu', 'slash', 'herman', 'ninja-strike']);
    put(s, P(s, 2).hand, ['koya', 'tatsu']);
    appear(s, 'hun');
    settle(s);
    eq(P(s, 0).hand.length, 3);
    eq(P(s, 1).hand.length, 3);
    eq(P(s, 2).hand.length, 0);
    checkConservation(s);
  });
  test('Karai appears: discard your best Ally, or destroy it if no other Ally is in your discard', () => {
    const s = table();
    put(s, P(s, 1).hand, ['splinter', 'herman']);
    put(s, P(s, 1).discard, ['vernon-fenwick']);
    put(s, P(s, 2).hand, ['splinter', 'herman']);
    put(s, P(s, 2).discard, []);
    appear(s, 'karai');
    settle(s);
    eq(zone(s, 1, 'hand'), ['herman']);
    eq(has(s, 1, 'discard', 'splinter'), true, 'Discarded');
    eq(zone(s, 2, 'hand'), ['herman']);
    eq(has(s, 2, 'discard', 'splinter'), false, 'Destroyed');
  });
  test('Evil Metalhead appears: destroy a Machine from hand or discard', () => {
    const s = table();
    put(s, P(s, 1).hand, ['battle-shell', 'koya']);
    put(s, P(s, 2).hand, []);
    put(s, P(s, 2).discard, []);
    appear(s, 'evil-metalhead');
    pick(s, 'battle-shell', 1);
    settle(s);
    eq(zone(s, 1, 'hand'), ['koya']);
  });
  test('Baxter Stockman appears: gain a Henchmen unless you show a Machine', () => {
    const s = table();
    put(s, P(s, 1).hand, ['battle-shell']);
    put(s, P(s, 1).discard, []);
    put(s, P(s, 2).hand, ['koya']);
    put(s, P(s, 2).discard, []);
    appear(s, 'baxter-stockman');
    eq(zone(s, 1, 'discard'), []);
    eq(zone(s, 2, 'discard'), ['henchmen']);
  });
  test('Leatherhead appears: discard every card costing 1 or 2', () => {
    const s = table();
    put(s, P(s, 1).hand, ['vernon-fenwick', 'tatsu', 'koya', 'ninja-strike']);
    put(s, P(s, 1).discard, []);
    appear(s, 'leatherhead');
    settle(s);
    eq(zone(s, 1, 'hand').sort(), ['koya', 'ninja-strike']);
  });
  test('The Rat King appears: Character abilities turn off until he is defeated', () => {
    const s = table();
    appear(s, 'rat-king');
    settle(s);
    eq(Object.keys(s.abilitiesOff).length, 3);
    const p = s.turn;
    s.power = 20;
    TMNT.buyCard(s, p, 'boss');
    settle(s);
    eq(s.abilitiesOff, {});
  });
  test('Bebop & Rocksteady appear: show a Bebop or Rocksteady, or discard your hand and draw 4', () => {
    const s = table();
    put(s, P(s, 1).hand, ['super-bebop', 'ninja-strike']);
    put(s, P(s, 2).hand, ['ninja-strike', 'ninja-strike']);
    put(s, P(s, 2).deck, ['koya', 'koya', 'tatsu', 'tatsu', 'slash']);
    appear(s, 'bebop-rocksteady');
    settle(s);
    eq(P(s, 1).hand.length, 2);
    eq(zone(s, 2, 'hand').sort(), ['koya', 'koya', 'tatsu', 'tatsu']);
  });
  test('Shredder appears: add a Foe from your hand to the Line-Up', () => {
    const s = table();
    put(s, P(s, 1).hand, ['koya', 'splinter']);
    put(s, P(s, 2).hand, []);
    appear(s, 'shredder');
    pick(s, 'none', 1);
    pick(s, 'koya', 1);
    settle(s);
    eq(s.lineUp.length, 6);
    eq(zone(s, 1, 'hand'), ['splinter']);
  });
  test("Shredder appears: Boss cards in hand can't be added to the Line-Up", () => {
    const s = table();
    put(s, P(s, 1).hand, ['hun', 'splinter']);
    put(s, P(s, 2).hand, ['hun', 'koya']);
    appear(s, 'shredder');
    pick(s, 'none', 1);
    for (const pr of s.pending ? s.pending.prompts : []) eq(pr.options.some((o) => o.cardId === 'hun'), false, 'Hun is not offered');
    pick(s, 'koya', 2);
    settle(s);
    eq(zone(s, 1, 'hand').sort(), ['hun', 'splinter']);
    eq(zone(s, 2, 'hand'), ['hun']);
  });
  test('Krang appears: lose a Location, or discard 2 cards', () => {
    const s = table();
    put(s, P(s, 1).inPlay, ['sewer-lair']);
    put(s, P(s, 1).discard, []);
    put(s, P(s, 2).hand, ['koya', 'tatsu', 'slash']);
    put(s, P(s, 2).discard, []);
    appear(s, 'krang');
    pick(s, ['ninja-strike', 'ninja-strike'], 0);
    pick(s, 'sewer-lair', 1);
    pick(s, ['koya', 'tatsu'], 2);
    settle(s);
    eq(zone(s, 1, 'discard'), ['sewer-lair']);
    eq(zone(s, 2, 'hand'), ['slash']);
  });
  test('Super Shredder appears: destroy your highest-cost non-Boss card; only Splinter can defend', () => {
    const s = table();
    put(s, P(s, 1).hand, ['koya', 'smoke-bombs']);
    put(s, P(s, 1).discard, ['tatsu']);
    put(s, P(s, 2).hand, ['splinter', 'smoke-bombs', 'rahzar']);
    appear(s, 'super-shredder');
    const pr = pick(s, 'splinter', 2);
    eq(pr.options.map((o) => o.cardId || o.value), ['none', 'splinter'], 'Only Splinter offered');
    pick(s, 'ninja-strike', 0); // player 1's tie between 0-cost cards
    settle(s);
    eq(zone(s, 1, 'hand'), ['smoke-bombs']);
    eq(zone(s, 2, 'hand').sort(), ['rahzar', 'smoke-bombs', 'splinter'], 'Defended');
  });
  test("Defense against a First Appearance: Nobody's Suit avoids it and draws 2", () => {
    const s = table();
    put(s, P(s, 1).hand, ['nobodys-suit']);
    put(s, P(s, 1).deck, ['koya', 'tatsu']);
    put(s, P(s, 1).discard, []);
    put(s, P(s, 2).hand, ['koya']);
    put(s, P(s, 2).discard, []);
    appear(s, 'baxter-stockman');
    pick(s, 'nobodys-suit', 1);
    eq(zone(s, 1, 'hand'), ['koya', 'tatsu']);
    eq(zone(s, 1, 'discard'), ['nobodys-suit', 'henchmen'], "Baxter's start-of-turn attack still hits on their turn");
    eq(zone(s, 2, 'discard'), ['henchmen']);
  });

  // ----- Signature cards (Duration) -----
  test('Signature cards wait in play and work at the start of your next turn', () => {
    const s = table();
    put(s, P(s, 0).hand, ['sig-leo']);
    put(s, P(s, 0).deck, ['ninja-strike', 'ninja-strike', 'ninja-strike', 'ninja-strike', 'ninja-strike', 'koya', 'tatsu']);
    put(s, P(s, 0).discard, []);
    play(s, 'sig-leo');
    eq(s.power, 1);
    TMNT.endTurn(s, 0); settle(s);
    eq(zone(s, 0, 'duration'), ['sig-leo'], 'Stays out');
    TMNT.endTurn(s, 1); settle(s);
    TMNT.endTurn(s, 2); settle(s);
    eq(P(s, 0).hand.length, 7, 'Drew 2 more');
    eq(zone(s, 0, 'duration'), []);
    eq(has(s, 0, 'discard', 'sig-leo'), true);
    checkConservation(s);
  });
  function startWithSig(s, id) { put(s, P(s, 0).duration, [id]); TMNT.runStartOfTurn(s); }
  test("Donatello's Signature: take a Machine and destroy a Henchmen from the top 3", () => {
    const s = table();
    put(s, P(s, 0).hand, []);
    put(s, P(s, 0).deck, ['battle-shell', 'henchmen', 'ninja-strike', 'koya']);
    startWithSig(s, 'sig-donnie');
    pick(s, 'battle-shell');
    pick(s, 'henchmen');
    eq(zone(s, 0, 'hand'), ['battle-shell']);
    eq(zone(s, 0, 'deck'), ['ninja-strike', 'koya']);
    checkConservation(s);
  });
  test("Michelangelo's Signature: a Team-Up or Ally from discard into hand", () => {
    const s = table();
    put(s, P(s, 0).hand, []);
    put(s, P(s, 0).discard, ['pizza-party', 'koya']);
    startWithSig(s, 'sig-mikey');
    pick(s, 'pizza-party');
    eq(zone(s, 0, 'hand'), ['pizza-party']);
  });
  test("Raphael's Signature: +2 only if you gained a Foe last turn, otherwise nothing", () => {
    let s = table();
    put(s, P(s, 0).hand, []);
    startWithSig(s, 'sig-raph');
    eq(s.power, 0);
    s = table();
    put(s, P(s, 0).hand, []);
    P(s, 0).lastTurnGainedFoe = true;
    startWithSig(s, 'sig-raph');
    eq(s.power, 2);
  });
  test("April's Signature: may gain an Ally costing 3 or less from the Line-Up", () => {
    const s = table();
    put(s, P(s, 0).hand, []);
    put(s, P(s, 0).discard, []);
    put(s, s.lineUp, ['vernon-fenwick', 'splinter', 'koya', 'tatsu', 'slash']);
    startWithSig(s, 'sig-april');
    const pr = pick(s, 'vernon-fenwick');
    eq(pr.options.length, 1, 'Only Allies costing 3 or less');
    eq(zone(s, 0, 'discard').sort(), ['sig-april', 'vernon-fenwick']);
  });
  test("Casey's Signature: may destroy a Henchmen", () => {
    const s = table();
    put(s, P(s, 0).hand, ['henchmen']);
    startWithSig(s, 'sig-casey');
    pick(s, 'henchmen');
    eq(P(s, 0).hand.length, 0);
  });
  test("Jennika's Signature: destroy any card, 1 per unused Power; it goes to the bottom of her deck", () => {
    const s = table({ chars: ['jennika', 'april', 'casey'], abilities: true });
    put(s, P(s, 0).hand, []);
    put(s, P(s, 0).deck, ['koya']);
    put(s, P(s, 0).discard, ['henchmen', 'ninja-strike', 'henchmen']);
    P(s, 0).unusedPower = 2;
    startWithSig(s, 'sig-jennika');
    const pr = pick(s, ['henchmen', 'ninja-strike']);
    eq(pr.max, 2);
    eq(zone(s, 0, 'discard'), ['henchmen']);
    eq(zone(s, 0, 'deck'), ['koya', 'sig-jennika'], 'Bottom of deck, not discard');
  });
  test("Jennika's Signature: with no unused Power she may still destroy 1 card", () => {
    const s = table({ chars: ['jennika', 'april', 'casey'], abilities: true });
    put(s, P(s, 0).hand, ['ninja-strike']);
    put(s, P(s, 0).discard, ['henchmen']);
    P(s, 0).unusedPower = 0;
    startWithSig(s, 'sig-jennika');
    const pr = pick(s, ['ninja-strike']);
    eq(pr.max, 1);
    eq(pr.min, 0, 'optional');
    eq(zone(s, 0, 'hand'), []);
  });
  test("Alopex's Signature: +1 Power at the start of your turn", () => {
    const s = table();
    put(s, P(s, 0).hand, []);
    startWithSig(s, 'sig-alopex');
    eq(s.power, 1);
  });

  // ----- Character abilities -----
  test('Leonardo: play one Ally (not a Mutanimal) twice; one bought Ally may go on top of the deck', () => {
    const s = table({ chars: ['leonardo', 'april', 'casey'], abilities: true });
    put(s, P(s, 0).hand, ['herman', 'splinter', 'splinter', 'henchmen']);
    play(s, 'herman');
    pick(s, 'henchmen'); // Herman's destroy — no "twice" question for a Mutanimal
    none(s);
    play(s, 'splinter');
    pick(s, 'yes');
    eq(s.power, 2 + 6);
    play(s, 'splinter');
    none(s);
    const [v] = put(s, s.lineUp, ['vernon-fenwick', 'koya', 'tatsu', 'slash', 'herman']);
    TMNT.buyCard(s, 0, 'lineup', v);
    pick(s, 'top');
    eq(P(s, 0).deck[0], v);
  });
  test('Donatello: +1 per Machine; one bought Machine may be shuffled into the deck', () => {
    const s = table({ chars: ['donatello', 'april', 'casey'], abilities: true });
    put(s, P(s, 0).hand, ['battle-shell', 'smoke-bombs']);
    play(s, 'battle-shell');
    play(s, 'smoke-bombs');
    eq(s.power, 2 + 1 + 1 + 1);
    const [m] = put(s, s.lineUp, ['turtle-com', 'koya', 'tatsu', 'slash', 'herman']);
    TMNT.buyCard(s, 0, 'lineup', m);
    pick(s, 'shuffle');
    eq(P(s, 0).deck.includes(m), true);
  });
  test('Michelangelo: +2 for two Team-Ups; buying a Team-Up draws an extra card', () => {
    const s = table({ chars: ['michelangelo', 'april', 'casey'], abilities: true });
    put(s, P(s, 0).hand, ['pizza-party', 'pizza-party']);
    play(s, 'pizza-party');
    play(s, 'pizza-party');
    eq(s.power, 6);
    TMNT.buyCard(s, 0, 'pizza');
    TMNT.endTurn(s, 0); settle(s);
    eq(P(s, 0).hand.length, 6);
  });
  test('Raphael: +1 with a 2+ cost card and no Allies; buying a Foe draws an extra card', () => {
    const s = table({ chars: ['raphael', 'april', 'casey'], abilities: true });
    put(s, P(s, 0).hand, ['koya']);
    play(s, 'koya');
    settle(s);
    eq(TMNT.available(s), 4);
    const [f] = put(s, s.lineUp, ['tatsu', 'koya', 'splinter', 'slash', 'herman']);
    s.power += 10;
    TMNT.buyCard(s, 0, 'lineup', f);
    TMNT.endTurn(s, 0); settle(s);
    eq(P(s, 0).hand.length, 6);
  });
  test("Raphael: playing an Ally removes the bonus (blocked if it's already spent)", () => {
    const s = table({ chars: ['raphael', 'april', 'casey'], abilities: true });
    put(s, P(s, 0).hand, ['tatsu', 'splinter']);
    play(s, 'tatsu');
    eq(TMNT.available(s), 2);
    const [v] = put(s, s.lineUp, ['vernon-fenwick', 'koya', 'tatsu', 'slash', 'herman']);
    TMNT.buyCard(s, 0, 'lineup', v);
    eq(TMNT.available(s), 0);
    throws(() => play(s, 'splinter'), 'Ally played after the bonus was spent');
  });
  test("April: the first draw each turn draws 1 extra; at end of turn she may discard one of her top 2", () => {
    const s = table({ chars: ['april', 'casey', 'jennika'], abilities: true });
    put(s, P(s, 0).hand, ['vernon-fenwick', 'vernon-fenwick']);
    put(s, P(s, 0).deck, ['koya', 'tatsu', 'slash', 'herman', 'henchmen', 'ninja-strike', 'ninja-strike', 'ninja-strike', 'ninja-strike', 'ninja-strike']);
    put(s, P(s, 0).discard, []);
    play(s, 'vernon-fenwick');
    eq(P(s, 0).hand.length, 3, 'Drew 2');
    play(s, 'vernon-fenwick');
    eq(P(s, 0).hand.length, 3, 'Drew 1');
    TMNT.endTurn(s, 0);
    const pr = pick(s, 'henchmen');
    eq(pr.options.map((o) => o.cardId), ['herman', 'henchmen']);
    eq(has(s, 0, 'discard', 'henchmen'), true);
    settle(s);
  });
  test('Casey: 2 Henchmen and a 2+ cost card → may destroy a Henchmen for +1; destroyed Henchmen draw extra', () => {
    const s = table({ chars: ['casey', 'april', 'jennika'], abilities: true });
    put(s, P(s, 0).hand, ['henchmen', 'henchmen', 'tatsu', 'herman', 'henchmen']);
    put(s, P(s, 0).deck, Array(10).fill('ninja-strike'));
    play(s, 'henchmen');
    play(s, 'henchmen');
    play(s, 'tatsu');
    pick(s, 'yes');
    eq(s.power, 1 + 2 + 1);
    play(s, 'herman');
    pick(s, 'henchmen');
    TMNT.endTurn(s, 0); settle(s);
    eq(P(s, 0).hand.length, 7, '2 Henchmen destroyed → 2 extra cards');
  });
  test('Jennika: an Ally - Machine card counts as 2 types; with a Foe that makes 3 → +3', () => {
    const s = table({ chars: ['jennika', 'april', 'casey'], abilities: true });
    put(s, P(s, 0).hand, ['metalhead', 'koya']);
    put(s, P(s, 0).discard, []);
    put(s, P(s, 1).hand, []); put(s, P(s, 2).hand, []);
    play(s, 'metalhead');
    play(s, 'koya');
    settle(s);
    eq(s.power, 0 + 3 + 3, 'Metalhead 0, Koya 3, Combat Flow 3');
  });
  test('Jennika: Ally - Mutanimal counts only as a Mutanimal, so a plain Ally still adds a type', () => {
    const s = table({ chars: ['jennika', 'april', 'casey'], abilities: true });
    put(s, P(s, 0).hand, ['herman', 'harold-lilja', 'battle-shell']);
    put(s, P(s, 0).discard, ['henchmen']);
    play(s, 'herman');
    settle(s);
    play(s, 'harold-lilja');
    eq(TMNT.combatFlowCount(s), 2, 'Mutanimal + Ally');
    play(s, 'battle-shell');
    eq(TMNT.combatFlowCount(s), 3, '+ Machine');
    eq(s.turnInfo.flags.jenBonus, true);
  });
  test('Jennika: 3 cards of different types costing 1+ → +3', () => {
    const s = table({ chars: ['jennika', 'april', 'casey'], abilities: true });
    put(s, P(s, 0).hand, ['metalhead', 'battle-shell', 'koya']);
    put(s, P(s, 0).discard, []);
    play(s, 'metalhead');
    play(s, 'battle-shell');
    eq(s.power, 2, 'Ally/Machine + Machine is only 2 types');
    play(s, 'koya');
    settle(s);
    eq(s.power, 2 + 3 + 3);
  });
  test('Alopex: on 4–6 she dodges the Boss attack, gets +1 and may destroy a Henchmen', () => {
    let dodged = 0, hit = 0;
    for (let seed = 1; seed <= 30; seed++) {
      const s = table({ chars: ['alopex', 'april', 'casey'], abilities: true, seed });
      put(s, P(s, 0).hand, ['henchmen']);
      put(s, P(s, 0).discard, []);
      startWith(s, 'hun');
      if (s.turnInfo.dodged) {
        dodged++;
        pick(s, 'henchmen');
        eq(s.power, 1);
        eq(zone(s, 0, 'discard'), [], 'No Henchmen gained');
        eq(P(s, 0).hand.length, 0);
      } else {
        hit++;
        eq(zone(s, 0, 'discard'), ['henchmen'], 'Hun hits');
      }
    }
    eq(dodged > 0 && hit > 0, true, 'Both rolls seen');
  });
  test('Alopex dodging + Silent Predator: replace Foes in the Line-Up', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const s = table({ chars: ['alopex', 'april', 'casey'], abilities: true, seed });
      put(s, P(s, 0).hand, []);
      put(s, P(s, 0).discard, []);
      put(s, s.lineUp, ['koya', 'tatsu', 'splinter', 'herman', 'slash']);
      put(s, P(s, 0).duration, ['sig-alopex']);
      setBoss(s, 'hun');
      TMNT.runStartOfTurn(s);
      if (!s.turnInfo.dodged) continue;
      pick(s, ['koya', 'tatsu']);
      eq(s.lineUp.length, 5);
      eq(ids(s, s.lineUp).slice(0, 3), ['splinter', 'herman', 'slash']);
      eq(s.power, 2);
      checkConservation(s);
      return;
    }
    throw new Error('Alopex never dodged');
  });
  // ----- Changes from the first family test -----
  test('Destroyed Henchmen go back to the Henchmen pile, not the destroyed pile', () => {
    const s = table();
    put(s, P(s, 0).hand, ['herman', 'henchmen']);
    const before = s.henchmen.length;
    const destroyedBefore = s.destroyed.length;
    play(s, 'herman');
    pick(s, 'henchmen');
    eq(s.henchmen.length, before + 1);
    eq(s.destroyed.length, destroyedBefore);
    checkConservation(s);
  });
  test('Undo: a card that shows nothing new can be taken back, Power and all', () => {
    const s = table();
    put(s, P(s, 0).hand, ['koya', 'ninja-strike']);
    put(s, P(s, 1).hand, []); put(s, P(s, 2).hand, []);
    const uid = P(s, 0).hand.find((u) => s.cards[u] === 'ninja-strike');
    TMNT.applyAction(s, 0, { type: 'play', uid });
    eq(s.power, 1);
    eq(TMNT.canUndo(s, 0), true);
    eq(TMNT.canUndo(s, 1), false, 'only the player on turn can undo');
    TMNT.applyAction(s, 0, { type: 'undo' });
    eq(s.power, 0);
    eq(zone(s, 0, 'hand').sort(), ['koya', 'ninja-strike']);
    eq(TMNT.canUndo(s, 0), false);
  });
  test('Undo: a buy can be taken back; a card that draws cannot', () => {
    const s = table();
    put(s, P(s, 0).hand, ['vernon-fenwick', 'ninja-strike']);
    put(s, P(s, 0).deck, ['koya', 'koya']);
    s.power = 5;
    const top = s.pizza[s.pizza.length - 1];
    TMNT.applyAction(s, 0, { type: 'buy', from: 'pizza' });
    eq(P(s, 0).discard.includes(top), true);
    TMNT.applyAction(s, 0, { type: 'undo' });
    eq(s.pizza[s.pizza.length - 1], top);
    eq(s.spent, 0);
    const v = P(s, 0).hand.find((u) => s.cards[u] === 'vernon-fenwick');
    TMNT.applyAction(s, 0, { type: 'play', uid: v });
    eq(TMNT.canUndo(s, 0), false, 'Vernon drew a card');
    throws(() => TMNT.applyAction(s, 0, { type: 'undo' }));
  });
  test('Undo: a card waiting on your own choice can be cancelled', () => {
    const s = table();
    put(s, P(s, 0).hand, ['herman', 'henchmen']);
    const h = P(s, 0).hand.find((u) => s.cards[u] === 'herman');
    TMNT.applyAction(s, 0, { type: 'play', uid: h });
    eq(!!s.pending, true);
    TMNT.applyAction(s, 0, { type: 'undo' });
    eq(s.pending, null);
    eq(zone(s, 0, 'hand').sort(), ['henchmen', 'herman']);
    TMNT.applyAction(s, 0, { type: 'play', uid: h });
    pick(s, 'henchmen');
    eq(zone(s, 0, 'hand'), []);
  });
  test('Undo: an attack that asks other players cannot be taken back', () => {
    const s = table();
    put(s, P(s, 0).hand, ['koya']);
    put(s, P(s, 1).hand, ['smoke-bombs']); put(s, P(s, 2).hand, []);
    TMNT.applyAction(s, 0, { type: 'play', uid: P(s, 0).hand[0] });
    eq(TMNT.canUndo(s, 0), false);
  });
  test('Power breakdown lists where the Power came from and what was spent', () => {
    const s = table();
    put(s, P(s, 0).hand, ['ninja-strike', 'ninja-strike', 'tatsu', 'henchmen']);
    for (const id of ['ninja-strike', 'ninja-strike', 'tatsu', 'henchmen']) play(s, id);
    const v = TMNT.viewFor(s, 0);
    eq(v.powerParts.reduce((a, x) => a + x.n, 0), s.power, 'the parts add up');
    eq(v.powerParts.some((x) => x.label === 'Henchmen bonus'), true);
    TMNT.buyCard(s, 0, 'pizza');
    eq(TMNT.viewFor(s, 0).spentParts, [{ label: 'Bought Pizza Party', n: 3 }]);
  });
  test('Boss attack pop-up: a real Attack is reported; a rule-only Boss is not', () => {
    const s = table();
    put(s, P(s, 0).hand, ['ninja-strike']);
    put(s, P(s, 0).discard, []);
    startWith(s, 'hun');
    const r = TMNT.viewFor(s, 0).attackReport;
    eq(r.bossId, 'hun');
    eq(r.lines.some((l) => /gained a Henchmen/.test(l)), true);
    eq(TMNT.viewFor(s, 1).attackReport, null, 'only the player on turn sees it');
    const s2 = table();
    put(s2, P(s2, 0).hand, ['ninja-strike']);
    startWith(s2, 'krang');
    eq(TMNT.viewFor(s2, 0).attackReport, null);
  });
  test('Super Shredder: Play all basic cards keeps cards costing 2+ in hand', () => {
    const s = table();
    put(s, P(s, 0).hand, ['ninja-strike', 'turtle-power']);
    startWith(s, 'super-shredder');
    TMNT.playAllBasic(s, 0);
    eq(zone(s, 0, 'hand'), ['turtle-power']);
  });
  test("Jennika's Signature goes to the bottom of her deck when another card discards it off the top", () => {
    // Player 3 (index 2) is Jennika in table().
    const s = table();
    put(s, P(s, 0).hand, ['chrome-dome']);
    put(s, P(s, 1).hand, []); put(s, P(s, 2).hand, []);
    put(s, P(s, 1).deck, ['ninja-strike']);
    put(s, P(s, 2).deck, ['sig-jennika', 'koya', 'tatsu']);
    put(s, P(s, 2).discard, []);
    play(s, 'chrome-dome');
    eq(zone(s, 2, 'deck'), ['koya', 'tatsu', 'sig-jennika']);
    eq(zone(s, 2, 'discard'), []);
  });
  test("Jennika's Signature: Mutagen Man and Dogpound/Fishface also send it to the bottom", () => {
    const s = table({ chars: ['jennika', 'april', 'casey'], abilities: true });
    put(s, P(s, 0).hand, ['mutagen-man']);
    put(s, P(s, 0).deck, ['koya', 'sig-jennika', 'tatsu', 'slash']);
    put(s, P(s, 0).discard, []);
    play(s, 'mutagen-man');
    pick(s, 'koya');
    pick(s, 'sig-jennika');
    eq(zone(s, 0, 'discard'), []);
    eq(zone(s, 0, 'deck').slice(-2), ['tatsu', 'sig-jennika']);
    const s2 = table({ chars: ['jennika', 'april', 'casey'], abilities: true });
    put(s2, P(s2, 0).hand, ['dogpound-fishface']);
    put(s2, P(s2, 0).deck, ['sig-jennika', 'koya']);
    put(s2, P(s2, 0).discard, []);
    play(s2, 'dogpound-fishface');
    pick(s2, 'odd'); // the Signature costs 0 (even), so it's discarded
    eq(zone(s2, 0, 'deck'), ['koya', 'sig-jennika']);
  });
  test('First Appearance pop-up: says what happened to each player, and who avoided it', () => {
    const s = table();
    put(s, P(s, 1).hand, ['splinter', 'ninja-strike']);
    put(s, P(s, 2).hand, ['koya', 'tatsu']);
    appear(s, 'leatherhead');
    pick(s, 'splinter', 1);
    settle(s);
    const r = TMNT.viewFor(s, 2).faReport;
    eq(r.bossId, 'leatherhead');
    eq(r.players[1].avoided, true);
    eq(r.players[2].lines, ["P3 discarded Tatsu."]);
    eq(r.players[0].lines, ['P1 had no cards costing 1 or 2.']);
    eq(TMNT.viewFor(s, 0).faReport.id, r.id, 'everyone gets the same report');
  });
  test('Defense question says whether the attack would affect you', () => {
    let s = table();
    put(s, P(s, 0).hand, ['smoke-bombs']);
    put(s, P(s, 0).discard, []);
    startWith(s, 'hun');
    let pr = s.pending.prompts[0];
    eq(pr.hits, true);
    eq(/0 Henchmen in your discard pile/.test(pr.note), true, pr.note);
    s = table();
    put(s, P(s, 0).hand, ['smoke-bombs']);
    put(s, P(s, 0).discard, ['henchmen', 'henchmen', 'henchmen']);
    startWith(s, 'hun');
    pr = s.pending.prompts[0];
    eq(pr.hits, false);
    // First Appearance: each player gets their own answer.
    s = table();
    put(s, P(s, 1).hand, ['splinter', 'tatsu']);
    put(s, P(s, 2).hand, ['smoke-bombs', 'koya']);
    appear(s, 'leatherhead');
    const p1 = s.pending.prompts.find((x) => x.player === 1);
    const p2 = s.pending.prompts.find((x) => x.player === 2);
    eq(p1.hits, true); eq(/Tatsu/.test(p1.note), true, p1.note);
    eq(p2.hits, true); eq(/Ninja Smoke Bombs/.test(p2.note) && !/Koya/.test(p2.note), true, p2.note);
  });
  test("The Rat King's First Appearance turns Leonardo's ability off", () => {
    const s = table({ chars: ['leonardo', 'april', 'casey'], abilities: true });
    s.abilitiesOff[0] = true;
    put(s, P(s, 0).hand, ['splinter']);
    play(s, 'splinter');
    none(s);
    eq(s.power, 3);
  });

  // Show results.
  const passed = results.filter((r) => r.ok).length;
  const out = document.getElementById('results');
  out.innerHTML = `<h2 class="${passed === results.length ? 'ok' : 'bad'}">${passed} of ${results.length} checks passed</h2>` +
    (window.simStats ? `<div>Simulated games took ${window.simStats.min}–${window.simStats.max} turns (average ${window.simStats.avg}).</div>` : '') +
    results.map((r) => `<div class="${r.ok ? 'ok' : 'bad'}">${r.ok ? '✔' : '✘'} ${r.name}${r.ok ? '' : ' — ' + r.error}</div>`).join('');
  window.testResults = { passed, total: results.length, failed: results.filter((r) => !r.ok) };
})();
