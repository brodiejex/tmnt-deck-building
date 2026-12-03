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

  // Every card must be in exactly one place.
  function allZones(state) {
    const z = [...state.mainDeck, ...state.lineUp, ...state.pizza, ...state.henchmen, ...state.bossStack, ...state.destroyed];
    if (state.activeBoss) z.push(state.activeBoss);
    for (const pl of state.players) z.push(...pl.deck, ...pl.hand, ...pl.discard, ...pl.played, ...pl.inPlay);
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
    TMNT.playCard(s, p, s.players[p].hand[0]);
    TMNT.endTurn(s, p);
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
    eq(pl.deck.length, 0, 'Deck empty after 2nd hand');
    eq(pl.discard.length, 5, 'Old hand in discard, not shuffled in yet');
    for (let i = 0; i < 3; i++) TMNT.endTurn(s, s.turn);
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
    s.power = 8;
    TMNT.buyCard(s, p, 'boss');
    eq(s.activeBoss, null, 'No Boss until end of turn');
    eq(s.players[p].discard.includes(hob), true);
    const next = s.bossStack[0];
    TMNT.endTurn(s, p);
    eq(s.activeBoss, next);
    eq(s.cards[next], 'hun');
  });
  test('Game ends when the Line-Up cannot be refilled', () => {
    const s = newGame(3);
    const p = s.turn;
    s.mainDeck = s.mainDeck.slice(0, 0);
    s.power = 20;
    TMNT.buyCard(s, p, 'lineup', s.lineUp[0]);
    TMNT.endTurn(s, p);
    eq(!!s.over, true);
    eq(s.over.reason, 'The Line-Up could not be refilled.');
  });
  test('Game ends when a Boss is needed and none is left', () => {
    const s = newGame(3);
    const p = s.turn;
    s.destroyed.push(...s.bossStack); // test only: remove the rest of the Boss stack
    s.bossStack = [];
    s.power = 8;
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
    for (const uid of [...s.players[p].hand]) TMNT.playCard(s, p, uid);
    for (;;) {
      if (s.over) return;
      if (s.activeBoss && TMNT.available(s) >= TMNT.bossCost(s)) { TMNT.buyCard(s, p, 'boss'); continue; }
      const options = s.lineUp.filter((u) => CARDS[s.cards[u]].cost <= TMNT.available(s) && CARDS[s.cards[u]].cost > 0);
      options.sort((a, b) => CARDS[s.cards[b]].cost - CARDS[s.cards[a]].cost);
      if (options.length) { TMNT.buyCard(s, p, 'lineup', options[0]); continue; }
      if (s.pizza.length && TMNT.available(s) >= 3) { TMNT.buyCard(s, p, 'pizza'); continue; }
      break;
    }
    if (!s.over) TMNT.endTurn(s, p);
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

  // Show results.
  const passed = results.filter((r) => r.ok).length;
  const out = document.getElementById('results');
  out.innerHTML = `<h2 class="${passed === results.length ? 'ok' : 'bad'}">${passed} of ${results.length} checks passed</h2>` +
    (window.simStats ? `<div>Simulated games took ${window.simStats.min}–${window.simStats.max} turns (average ${window.simStats.avg}).</div>` : '') +
    results.map((r) => `<div class="${r.ok ? 'ok' : 'bad'}">${r.ok ? '✔' : '✘'} ${r.name}${r.ok ? '' : ' — ' + r.error}</div>`).join('');
  window.testResults = { passed, total: results.length, failed: results.filter((r) => !r.ok) };
})();
