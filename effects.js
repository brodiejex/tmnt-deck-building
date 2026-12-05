// TMNT Deck-Building — what each card does.
// Every effect is a generator function that gets a context `x` (see makeCtx in
// rules.js). `yield*` is used whenever the effect may need to ask a player.
// A card's plain "+N Power" (its `power` in cards.js) is added by the engine
// before the effect runs, unless the card is listed in NO_BASE.

(function (root) {
  'use strict';

  const isA = (x, u, t) => x.is(u, t);
  const hench = (x, zones = ['hand', 'discard'], q) => x.henchmenIn(zones, q);

  // Destroy up to n Henchmen from your hand or discard pile (min = must destroy that many if you can).
  function* destroyHenchmen(x, n, min, text) {
    const hs = hench(x);
    const picked = yield* x.askCards(text || `Destroy ${n === 1 ? 'a Henchmen' : `up to ${n} Henchmen`} from your hand or discard pile.`, hs, Math.min(min, hs.length), n);
    for (const u of picked) x.destroy(u);
    return picked.length;
  }

  // "Each player reveals the top card of their deck. Choose a non-Location card
  // revealed this way, play it, then return it to the top of its owner's deck."
  function* revealAndPlay(x) {
    const revealed = [];
    for (let i = 0; i < x.s.players.length; i++) {
      const q = (x.p + i) % x.s.players.length;
      const u = x.revealTop(q);
      if (u) revealed.push(u);
    }
    // A revealed reveal-Team-Up can't be chosen: it would reveal the same cards again forever.
    const playable = revealed.filter((u) => !isA(x, u, 'Location') && !REVEAL_TEAM_UPS.includes(x.id(u)));
    const u = yield* x.pickOne(`${x.card.name}: choose a revealed card to play.`, playable);
    if (u) yield* x.playOther(u);
  }

  const REVEAL_TEAM_UPS = ['donatello-fugitoid', 'leonardo-jennika', 'leonardo-usagi'];

  // Bebop/Rocksteady pairs (see spec 02-rules §8).
  function pairPlay(partnerId) {
    return function* (x) {
      const me = x.me;
      const myId = x.id(x.uid);
      const waiting = me.duration.find((u) => x.id(u) === partnerId);
      if (waiting) {
        me.duration.splice(me.duration.indexOf(waiting), 1);
        me.played.push(waiting);
        x.power(5, `${x.name(waiting)} (paired)`); // the waiting partner: its 3 + 2
        x.power(5); // this card: +5 because its partner was played this turn
        x.log(`${x.name(waiting)} joins in: +10 Power.`);
        return;
      }
      const i = x.t.pairTaken.indexOf(partnerId);
      if (i >= 0) {
        x.t.pairTaken.splice(i, 1);
        x.power(2, 'Partner bonus'); // partner goes from +3 to +5
        x.power(5);
        return;
      }
      if (x.fromHand && !x.borrowed && (yield* x.yesNo(`Leave ${x.card.name} in play to pair with its partner later (no Power now)?`))) {
        me.played.splice(me.played.indexOf(x.uid), 1);
        me.duration.push(x.uid);
        x.log(`${x.card.name} waits for its partner.`);
        return;
      }
      x.power(3);
      x.t.pairTaken.push(myId);
    };
  }

  // Master of Machines' second part, also used when Metalhead is played afterwards.
  function* masterOffer(x) {
    const mine = x.t.gained.filter((u) => x.me.discard.includes(u) || x.me.deck.includes(u));
    const u = yield* x.pickOne('Master of Machines: put a card you bought or gained this turn into your hand? (optional)', mine, true);
    if (u) x.toHand(u);
  }

  const allyOrTeamUpPlayedBefore = (x) => x.t.played.some((e) => e.uid !== x.uid && (e.types.includes('Ally') || e.types.includes('Team-Up')));
  const henchPlayed = (x) => x.playedThisTurn((c) => c.id === 'henchmen');

  // Cards whose effect decides all of their Power.
  const NO_BASE = new Set(['bebop-1980', 'rocksteady-1980', 'super-bebop', 'mighty-rocksteady', 'lord-dregg', 'bebop-rocksteady', 'slash']);

  const PLAY = {
    // ----- Allies -----
    'fearless-leader': function* (x) {
      for (const u of x.me.discard.filter((d) => isA(x, d, 'Ally'))) x.toHand(u);
    },
    'fugitoid': function* (x) {
      const picked = yield* x.askCards('Fugitoid: put up to 2 cards from your discard pile on the bottom of your deck.', [...x.me.discard], 0, 2);
      for (const u of picked) x.toBottom(u);
    },
    'harold-lilja': function* (x) { if (x.playedThisTurn((c) => c.id === 'nobodys-suit')) x.power(1); },
    'angel-bridge': function* (x) { if (x.playedThisTurn((c) => c.id === 'nobodys-suit')) x.power(1); },
    'master-of-machines': function* (x) {
      for (const u of x.s.lineUp.filter((l) => isA(x, l, 'Machine'))) yield* x.gain(u, 'discard', { fromLineUp: true });
      if (x.playedThisTurn((c) => c.id === 'metalhead')) yield* masterOffer(x);
      else x.t.pend.master++;
    },
    'nightwatcher': function* (x) {
      for (const u of x.s.lineUp.filter((l) => isA(x, l, 'Foe') && x.cost(l) <= 7)) yield* x.gain(u, 'discard', { fromLineUp: true });
    },
    'party-animal': function* (x) {
      if (allyOrTeamUpPlayedBefore(x)) x.power(2);
      else x.t.pend.partyAnimal.push(x.uid);
    },
    'punk-frogs': function* (x) {
      const opts = [];
      if (hench(x).length) opts.push({ value: 'destroy', label: 'Destroy a Henchmen' });
      if (x.s.pizza.length) opts.push({ value: 'pizza', label: 'Put a Pizza Party into your hand' });
      const pick = yield* x.option('Punk Frogs: choose one.', opts);
      if (pick === 'destroy') yield* destroyHenchmen(x, 1, 1);
      if (pick === 'pizza') yield* x.gain(x.s.pizza[x.s.pizza.length - 1], 'hand');
    },
    'triceratons': function* (x) { if (x.controlsLocation()) x.power(3); },
    'usagi-yojimbo': function* (x) {
      const opts = x.s.lineUp.filter((u) => isA(x, u, 'Machine') || isA(x, u, 'Ally') || isA(x, u, 'Team-Up'));
      const u = yield* x.pickOne('Usagi Yojimbo: choose a Machine, Ally or Team-Up from the Line-Up to play.', opts);
      if (!u) return;
      x.s.lineUp.splice(x.s.lineUp.indexOf(u), 1);
      x.me.played.push(u);
      x.t.borrowed.push(u);
      yield* x.playOther(u);
    },
    'vernon-fenwick': function* (x) { yield* x.draw(1); },
    'neutrinos': function* (x) { if (x.me.discard.length === 0) x.power(2); },

    // ----- Mutanimals -----
    'herman': function* (x) { yield* destroyHenchmen(x, 1, 1); },
    'man-ray': function* (x) {
      const n = x.inZones(['played', 'inPlay', 'hand', 'discard'], (c, u) => u !== x.uid && c.types.includes('Mutanimal')).length;
      x.power(n);
    },
    'mondo-gecko': function* (x) { yield* x.draw(2); },
    'monkey-brains': function* (x) {
      const b = x.s.activeBoss || x.s.bossStack[0];
      if (!b) return;
      x.log(`Monkey Brains plays ${x.name(b)}'s card text.`);
      yield* x.playBossText(b);
    },
    'mutagen-man': function* (x) {
      let cards = x.takeTop(3);
      if (!cards.length) return;
      const h = yield* x.pickOne('Mutagen Man: choose a card to put into your hand.', cards);
      cards = cards.filter((u) => u !== h);
      x.me.hand.push(h);
      if (!cards.length) return;
      const d = yield* x.pickOne('Mutagen Man: choose a card to discard.', cards);
      cards = cards.filter((u) => u !== d);
      x.putOnBottom(cards);
      x.toDiscardPile(d); // after the rest, so Jennika's Signature really ends up at the bottom
    },
    'sally-pride': function* (x) {
      const other = x.inZones(['played', 'inPlay', 'discard'], (c, u) => u !== x.uid && c.types.includes('Mutanimal')).length;
      if (!other) return;
      const opts = [{ value: 'draw', label: 'Draw a card' }];
      if (hench(x).length) opts.push({ value: 'destroy', label: 'Destroy a Henchmen' });
      const pick = yield* x.option('Sally Pride: choose one.', opts);
      if (pick === 'draw') yield* x.draw(1);
      else yield* destroyHenchmen(x, 1, 1);
    },
    'slash': function* (x) {
      const u = yield* x.pickOne('Slash: destroy a card in your discard pile for +3 Power? (otherwise +1)', [...x.me.discard], true);
      if (u) { x.destroy(u); x.power(3); } else x.power(1);
    },

    // ----- Foes -----
    'bebop-1980': pairPlay('rocksteady-1980'),
    'rocksteady-1980': pairPlay('bebop-1980'),
    'super-bebop': pairPlay('mighty-rocksteady'),
    'mighty-rocksteady': pairPlay('super-bebop'),
    'agent-bishop': function* (x) {
      const picked = yield* x.askCards('Agent Bishop: destroy up to 2 cards from your hand and/or discard pile (+5 Power if one is a Mutanimal).', [...x.me.hand, ...x.me.discard], 0, 2);
      const mutant = picked.some((u) => isA(x, u, 'Mutanimal'));
      for (const u of picked) x.destroy(u);
      if (mutant) x.power(5);
    },
    'baxter-the-fly': function* (x) {
      const u = x.revealTop();
      if (u && (x.id(u) === 'henchmen' || isA(x, u, 'Machine'))) x.power(2);
    },
    'chrell': function* (x) {
      const u = yield* x.pickOne("Ch'rell: gain a Triceratons from the Line-Up.", x.s.lineUp.filter((l) => x.id(l) === 'triceratons'));
      if (u) yield* x.gain(u, 'discard', { fromLineUp: true });
    },
    'chrome-dome': function* (x) {
      yield* x.attackOthers(function* (q, y) {
        const [u] = y.takeTop(1);
        if (!u) return;
        y.toDiscardPile(u);
        y.log(`${y.me.name} discarded ${y.name(u)} from the top of their deck.`);
        if (y.cost(u) >= 1) y.gainHenchman(q);
      });
    },
    'dogpound-fishface': function* (x) {
      const pick = yield* x.option('Dogpound (odd) or Fishface (even)?', [{ value: 'odd', label: 'Dogpound (odd)' }, { value: 'even', label: 'Fishface (even)' }]);
      const u = x.revealTop();
      if (!u) return;
      const odd = x.cost(u) % 2 === 1;
      if ((pick === 'odd') === odd) { x.log('It matches!'); yield* x.draw(1); }
      else { x.discard(u); x.log(`${x.name(u)} was discarded.`); }
    },
    'foot-elite-guard': function* (x) {
      yield* x.attackOthers(function* (q, y) {
        const h = y.me.discard.find((u) => y.id(u) === 'henchmen');
        if (h) { y.toTop(h); y.log(`${y.me.name} put a Henchmen on top of their deck.`); }
      });
    },
    'granitor': function* (x) { yield* drawThenDiscardOrDestroy(x); },
    'trag': function* (x) { yield* drawThenDiscardOrDestroy(x); },
    'kitsune': function* (x) {
      const toPlay = [];
      yield* x.attackOthers(function* (q, y) {
        const n = y.me.character === 'alopex' ? 2 : 1;
        const cards = y.takeTop(n);
        for (const u of cards) { y.toDiscardPile(u); y.log(`${y.me.name} discarded ${y.name(u)}.`); }
        const playable = cards.filter((u) => !isA(y, u, 'Location'));
        if (n === 2 && playable.length > 1) {
          const u = yield* x.pickOne("Kitsune: choose one of Alopex's two cards to play.", playable);
          if (u) toPlay.push(u);
        } else toPlay.push(...playable);
      });
      for (const u of toPlay) yield* x.playOther(u);
    },
    'koya': function* (x) {
      if (henchPlayed(x)) x.power(1); else x.t.pend.koya++;
      yield* x.attackOthers(function* (q, y) { y.gainHenchman(q); });
    },
    'lord-dregg': function* (x) {
      let paid = false;
      while (x.available() >= 3 && x.s.mainDeck.length > 0) {
        if (!(yield* x.yesNo(`Lord Dregg: pay 3 Power to gain the top card of the main deck? (You have ${x.available()}.)`))) break;
        x.spend(3, 'Lord Dregg');
        paid = true;
        x.seen();
        const u = x.s.mainDeck[0];
        x.log(`${x.me.name} gained ${x.name(u)} from the main deck.`);
        yield* x.gain(u);
      }
      if (!paid) x.power(1);
    },
    'rahzar': function* (x) { if (x.playedThisTurn((c) => c.id === 'tokka')) x.power(1); else x.t.pend.rahzar++; },
    'tokka': function* (x) { if (x.playedThisTurn((c) => c.id === 'rahzar')) x.power(1); else x.t.pend.tokka++; },
    'tatsu': function* (x) { x.power(henchPlayed(x)); x.t.perHenchman++; },

    // ----- Machines -----
    'battle-shell': function* (x) { x.t.bossDiscount += 2; },
    'portal-projector': function* (x) { const u = x.revealTop(); if (u && x.cost(u) >= 1) x.power(1); },
    'metalhead': function* (x) {
      const u = yield* x.pickOne('Metalhead: put a Machine from your discard pile into your hand.', x.me.discard.filter((d) => isA(x, d, 'Machine')));
      if (u) x.toHand(u);
    },
    'turtle-blimp': function* (x) {
      const cheap = x.s.lineUp.filter((u) => x.cost(u) <= 3);
      const opts = [{ value: 'draw', label: 'Draw a card' }];
      if (cheap.length) opts.push({ value: 'take', label: 'Put a Line-Up card costing 3 or less into your hand' });
      const pick = yield* x.option('Turtle Blimp: choose one.', opts);
      if (pick === 'draw') yield* x.draw(1);
      else {
        const u = yield* x.pickOne('Turtle Blimp: choose a card costing 3 or less.', cheap);
        if (u) yield* x.gain(u, 'hand', { fromLineUp: true });
      }
    },
    'turtle-com': function* (x) {
      const u = x.revealTop();
      if (u && (yield* x.yesNo(`Turtle Com: discard ${x.name(u)} from the top of your deck?`))) x.discard(u);
    },
    'turtle-cycle': function* (x) {
      const u = yield* x.pickOne('Turtle Cycle: move a card from your discard pile to the top of your deck? (optional)', [...x.me.discard], true);
      if (u) x.toTop(u);
    },
    'turtle-van': function* (x) {
      const u = yield* x.pickOne('Turtle Van: put an Ally from your discard pile into your hand? (optional)', x.me.discard.filter((d) => isA(x, d, 'Ally')), true);
      if (u) x.toHand(u);
    },

    // ----- Team-Ups -----
    'casey-april': function* (x) { yield* x.draw(1); },
    'mikey-april': function* (x) { yield* x.draw(1); },
    'donatello-fugitoid': revealAndPlay,
    'leonardo-jennika': revealAndPlay,
    'leonardo-usagi': revealAndPlay,
    'donatello-metalhead': function* (x) {
      let n = 0;
      for (const q of x.others()) {
        const y = x.forPlayer(q);
        const hs = hench(y);
        if (!hs.length) continue;
        const u = yield* y.pickOne(`Donatello/Metalhead: destroy a Henchmen from your hand or discard pile? (${x.me.name} gets +1 Power)`, hs, true);
        if (u) { y.destroy(u); n++; }
      }
      x.power(n);
    },
    'donatello-splinter': splinterTeamUp,
    'leonardo-splinter': splinterTeamUp,
    'michelangelo-splinter': splinterTeamUp,
    'rafael-splinter': splinterTeamUp,
    'mikey-mondo': function* (x) { x.power(x.me.discard.filter((u) => isA(x, u, 'Team-Up')).length); },

    // ----- Locations (First Appearance when played) -----
    'sewer-lair': function* (x) {
      const u = yield* x.pickOne('Sewer Lair: put an Ally from your discard pile on top of your deck.', x.me.discard.filter((d) => isA(x, d, 'Ally')));
      if (u) x.toTop(u);
    },
    'burnow-island': function* (x) {
      const hs = x.me.hand.filter((u) => x.id(u) === 'henchmen');
      const picked = yield* x.askCards('Burnow Island: discard any Henchmen from your hand and draw that many cards.', hs, 0, hs.length);
      for (const u of picked) x.discard(u);
      if (picked.length) yield* x.draw(picked.length);
    },
    'channel-6': function* (x) {
      if (x.s.mainDeck.length) x.seen();
      for (let i = 0; i < 2 && x.s.mainDeck.length; i++) x.s.lineUp.push(x.s.mainDeck.shift());
      x.log('Channel 6 adds 2 cards to the Line-Up.');
    },
    'lilja-lab': function* (x) {
      const cards = x.takeTop(3);
      const u = yield* x.pickOne("Harold Lilja's Lab: put a revealed Machine into your hand? (optional)", cards.filter((c) => isA(x, c, 'Machine')), true);
      if (u) x.me.hand.push(u);
      x.putOnTop(cards.filter((c) => c !== u));
    },
    'pizza-parlor': function* (x) { if (x.s.pizza.length) yield* x.gain(x.s.pizza[x.s.pizza.length - 1], 'hand'); },
    'technodrome': function* (x) { yield* x.attackOthers(function* (q, y) { y.gainHenchman(q); }); },

    // ----- Bosses (when you play one you own) -----
    'old-hob': function* (x) {
      const u = yield* x.pickOne('Old Hob: put a Mutanimal from your discard pile into your hand? (optional)', x.me.discard.filter((d) => isA(x, d, 'Mutanimal')), true);
      if (u) x.toHand(u);
    },
    // +1 for each OTHER player with a Henchmen in hand (not the player playing Hun).
    'hun': function* (x) { x.power(x.s.players.filter((pl, i) => i !== x.p && pl.hand.some((u) => x.id(u) === 'henchmen')).length, 'Hun: Henchmen in other hands'); },
    'karai': function* (x) { yield* x.draw(2); x.power(henchPlayed(x)); x.t.perHenchman++; },
    'evil-metalhead': function* (x) {
      yield* destroyHenchmen(x, 2, 0, 'Evil Metalhead: destroy up to 2 Henchmen from your hand or discard pile.');
      x.power(x.playedThisTurn((c) => c.types.includes('Machine')));
      x.t.machineBonus++;
    },
    'baxter-stockman': function* (x) {
      const m = x.me.discard.filter((u) => isA(x, u, 'Machine')).length;
      if (m) x.power(m);
      else if (yield* x.yesNo('Baxter Stockman: gain a Henchmen for +3 Power?')) {
        if (x.gainHenchman()) x.power(3);
      }
    },
    'leatherhead': function* (x) { yield* destroyHenchmen(x, 2, 0, 'Leatherhead: destroy up to 2 Henchmen from your hand or discard pile.'); },
    'rat-king': function* (x) {
      const h = x.me.discard.filter((u) => x.id(u) === 'henchmen').length;
      yield* x.draw(Math.max(1, Math.ceil(h / 2)));
    },
    'bebop-rocksteady': function* (x) {
      if (x.me.hand.length >= 2 && (yield* x.yesNo('Bebop & Rocksteady: destroy 2 cards in your hand for +5 Power? (otherwise +3)'))) {
        const picked = yield* x.askCards('Choose 2 cards to destroy.', [...x.me.hand], 2, 2);
        for (const u of picked) x.destroy(u);
        x.power(5);
      } else x.power(3);
    },
    'shredder': function* (x) { x.power(henchPlayed(x)); x.t.perHenchman++; },
    'krang': function* (x) {
      if (x.controlsLocation('burnow-island')) x.power(3);
      else if (x.controlsLocation()) x.power(2);
    },
  };

  function* drawThenDiscardOrDestroy(x) {
    yield* x.draw(1);
    const u = yield* x.pickOne(`${x.card.name}: choose a card from your hand to discard or destroy.`, [...x.me.hand]);
    if (!u) return;
    const how = yield* x.option(`Discard or destroy ${x.name(u)}?`, [{ value: 'discard', label: 'Discard' }, { value: 'destroy', label: 'Destroy' }]);
    if (how === 'destroy') x.destroy(u); else x.discard(u);
  }

  function* splinterTeamUp(x) {
    const u = yield* x.pickOne(`${x.card.name}: destroy a card from your hand or discard pile? (optional)`, [...x.me.hand, ...x.me.discard], true);
    if (u) x.destroy(u);
  }

  // ----- Defense cards: keep = stays in hand; after = bonus when used -----
  function* drawThenMayDestroyDiscard(x) {
    yield* x.draw(1);
    const u = yield* x.pickOne(`${x.card.name}: destroy a card from your discard pile? (optional)`, [...x.me.discard], true);
    if (u) x.destroy(u);
  }
  const DEFENSE = {
    'splinter': { keep: true },
    'smoke-bombs': { after: function* (x) { yield* x.draw(1); } },
    'nobodys-suit': { after: function* (x) { yield* x.draw(2); } },
    'vernon-fenwick': {},
    'man-ray': {},
    'pigeon-pete': {},
    'mondo-gecko': { after: function* (x) { yield* x.draw(1); } },
    'casey-april': { after: drawThenMayDestroyDiscard },
    'rafael-alopex': { after: drawThenMayDestroyDiscard },
    'rafael-casey': { after: drawThenMayDestroyDiscard },
    'mikey-april': {
      after: function* (x) {
        const before = x.me.hand.length;
        yield* x.draw(2);
        const drawn = x.me.hand.slice(before);
        if (drawn.some((u) => isA(x, u, 'Team-Up'))) yield* x.draw(1);
      },
    },
  };

  // ----- Signature (Duration) effects at the start of your next turn -----
  const SIGNATURE = {
    'sig-leo': function* (x) { yield* x.draw(2); },
    'sig-donnie': function* (x) {
      const cards = x.takeTop(3);
      const m = yield* x.pickOne("Inventor's Gambit: put a Machine into your hand? (optional)", cards.filter((u) => isA(x, u, 'Machine')), true);
      if (m) x.me.hand.push(m);
      let rest = cards.filter((u) => u !== m);
      const h = yield* x.pickOne("Inventor's Gambit: destroy a Henchmen from among them? (optional)", rest.filter((u) => x.id(u) === 'henchmen'), true);
      if (h) { x.s.henchmen.push(h); x.log('A Henchmen was destroyed and went back to the Henchmen pile.'); if (x.me.character === 'casey' && !x.s.abilitiesOff[x.p]) x.t.extraDraws++; }
      rest = rest.filter((u) => u !== h);
      x.putOnTop(rest);
    },
    'sig-mikey': function* (x) {
      const u = yield* x.pickOne('Party Flurry: put a Team-Up or Ally from your discard pile into your hand.', x.me.discard.filter((d) => isA(x, d, 'Team-Up') || isA(x, d, 'Ally')));
      if (u) x.toHand(u);
    },
    // Only if a Foe was bought or gained last turn (card updated 2026-12-04).
    'sig-raph': function* (x) { if (x.me.lastTurnGainedFoe) x.power(2); },
    'sig-april': function* (x) {
      const u = yield* x.pickOne('Investigative Report: gain an Ally from the Line-Up costing 3 or less? (optional)', x.s.lineUp.filter((l) => isA(x, l, 'Ally') && x.cost(l) <= 3), true);
      if (u) yield* x.gain(u, 'discard', { fromLineUp: true });
    },
    'sig-casey': function* (x) { yield* destroyHenchmen(x, 1, 0, 'Alleyway Ambush: destroy a Henchmen? (optional)'); },
    'sig-jennika': function* (x) {
      // Any cards (not just Henchmen), at least 1 (card updated 2026-12-04).
      const n = Math.max(1, x.me.unusedPower);
      const picked = yield* x.askCards(`Agile Strike: destroy up to ${n} card${n === 1 ? '' : 's'} from your hand or discard pile (1 per unused Power last turn, at least 1).`, [...x.me.hand, ...x.me.discard], 0, n);
      for (const u of picked) x.destroy(u);
    },
    'sig-alopex': function* (x) {
      x.power(1);
      if (!x.t.dodged) return;
      const foes = x.s.lineUp.filter((u) => isA(x, u, 'Foe'));
      const picked = yield* x.askCards('Silent Predator: replace any Foes in the Line-Up with new cards? (optional)', foes, 0, foes.length);
      for (const u of picked) {
        const i = x.s.lineUp.indexOf(u);
        x.s.lineUp.splice(i, 1);
        x.s.mainDeck.push(u);
      }
      if (picked.length) { x.refillLineUp(); x.log(`${picked.length} Foe${picked.length === 1 ? '' : 's'} replaced in the Line-Up.`); }
    },
  };

  // ----- Locations: which cards trigger "your first ___ card each turn" -----
  const LOCATION_MATCH = {
    'sewer-lair': (c) => c.types.includes('Ally'),
    'burnow-island': (c) => c.id === 'henchmen',
    'channel-6': (c) => c.cost === 2 || c.cost === 3,
    'lilja-lab': (c) => c.types.includes('Machine'),
    'pizza-parlor': (c) => c.types.includes('Team-Up'),
    'technodrome': (c) => c.types.includes('Foe'),
  };

  // ----- Bosses: start-of-turn attack and First Appearance -----
  // Passive attacks (cost and "can't be defeated" rules) are handled in rules.js;
  // they have no attack function here.
  function* lowest(x, uids, word) {
    if (!uids.length) return null;
    const best = Math.min(...uids.map((u) => x.cost(u)));
    const tied = uids.filter((u) => x.cost(u) === best);
    return tied.length === 1 ? tied[0] : yield* x.pickOne(`Choose the ${word} card.`, tied);
  }
  function* highest(x, uids, word) {
    if (!uids.length) return null;
    const best = Math.max(...uids.map((u) => x.cost(u)));
    const tied = uids.filter((u) => x.cost(u) === best);
    return tied.length === 1 ? tied[0] : yield* x.pickOne(`Choose the ${word} card.`, tied);
  }

  const BOSS = {
    'old-hob': {},
    'hun': {
      firstText: 'Each player discards 2 random cards from their hand.',
      attackText: 'If you have 2 or fewer Henchmen in your discard pile, you gain another Henchmen.',
      attack: function* (x) {
        const n = hench(x, ['discard']).length;
        if (n <= 2) x.gainHenchman();
        else x.log(`${x.me.name} has ${n} Henchmen in their discard pile, so they gain nothing.`);
      },
      first: function* (x) {
        for (let i = 0; i < 2 && x.me.hand.length; i++) {
          const u = x.me.hand[Math.floor(seededRandom(x) * x.me.hand.length)];
          x.discard(u);
          x.log(`${x.me.name} discarded ${x.name(u)} at random.`);
        }
      },
    },
    'karai': {
      firstText: "Each player discards the highest-cost Ally in their hand. If they don't have a different Ally in their discard pile, it is destroyed instead.",
      first: function* (x) {
        const u = yield* highest(x, x.me.hand.filter((h) => isA(x, h, 'Ally')), 'highest-cost Ally');
        if (!u) return;
        const other = x.me.discard.some((d) => isA(x, d, 'Ally') && x.id(d) !== x.id(u));
        if (other) { x.discard(u); x.log(`${x.me.name} discarded ${x.name(u)}.`); }
        else { x.log(`${x.me.name} had no other Ally in their discard pile.`); x.destroy(u); }
      },
    },
    'evil-metalhead': {
      firstText: 'Each player destroys a Machine from their hand or discard pile.',
      first: function* (x) {
        const u = yield* x.pickOne('Evil Metalhead: choose a Machine in your hand or discard pile to destroy.', x.inZones(['hand', 'discard'], (c) => c.types.includes('Machine')));
        if (u) x.destroy(u);
        else x.log(`${x.me.name} had no Machine to destroy.`);
      },
    },
    'baxter-stockman': {
      attackText: 'Discard a Machine from your hand, or gain a Henchmen.',
      attack: function* (x) {
        const ms = x.me.hand.filter((u) => isA(x, u, 'Machine'));
        if (ms.length && (yield* x.option('Baxter Stockman attacks: discard a Machine or gain a Henchmen?', [{ value: 'discard', label: 'Discard a Machine' }, { value: 'gain', label: 'Gain a Henchmen' }])) === 'discard') {
          const u = yield* x.pickOne('Choose a Machine to discard.', ms);
          x.discard(u);
          x.log(`${x.me.name} discarded ${x.name(u)}.`);
        } else x.gainHenchman();
      },
      firstText: 'Each player gains a Henchmen unless they reveal a Machine from their hand.',
      first: function* (x) {
        const m = x.me.hand.find((u) => isA(x, u, 'Machine'));
        if (m) x.log(`${x.me.name} reveals ${x.name(m)}.`);
        else x.gainHenchman();
      },
    },
    'leatherhead': {
      attackText: 'Discard the lowest-cost Ally in your hand.',
      attack: function* (x) {
        const u = yield* lowest(x, x.me.hand.filter((h) => isA(x, h, 'Ally')), 'lowest-cost Ally');
        if (u) { x.discard(u); x.log(`${x.me.name} discarded ${x.name(u)}.`); }
        else x.log(`${x.me.name} has no Ally in hand, so nothing is discarded.`);
      },
      firstText: 'Each player discards every card costing 1 or 2 from their hand.',
      first: function* (x) {
        const cheap = x.me.hand.filter((h) => x.cost(h) === 1 || x.cost(h) === 2);
        if (!cheap.length) x.log(`${x.me.name} had no cards costing 1 or 2.`);
        for (const u of cheap) { x.discard(u); x.log(`${x.me.name} discarded ${x.name(u)}.`); }
      },
    },
    'rat-king': {
      attackText: 'Gain a Henchmen on top of your deck.',
      attack: function* (x) { x.gainHenchman(x.p, 'top'); },
      firstText: "Every player's Character ability is turned off until The Rat King is defeated.",
      first: function* (x) { x.s.abilitiesOff[x.p] = true; x.log(`${x.me.name}'s Character ability is off until The Rat King is defeated.`); },
    },
    'bebop-rocksteady': {
      attackText: 'Reveal a Foe from your hand, or discard a card.',
      attack: function* (x) {
        const f = x.me.hand.find((u) => isA(x, u, 'Foe'));
        if (f) { x.log(`${x.me.name} reveals ${x.name(f)}, so nothing is discarded.`); return; }
        const u = yield* x.pickOne('Bebop & Rocksteady attack: discard a card.', [...x.me.hand]);
        if (u) { x.discard(u); x.log(`${x.me.name} discarded ${x.name(u)}.`); }
      },
      firstText: 'Each player discards their hand and draws 4 cards, unless they reveal a Bebop or Rocksteady card.',
      first: function* (x) {
        const br = x.me.hand.find((u) => /Bebop|Rocksteady/.test(x.name(u)));
        if (br) { x.log(`${x.me.name} reveals ${x.name(br)}, so they keep their hand.`); return; }
        x.log(`${x.me.name} discarded their hand (${x.me.hand.length} card${x.me.hand.length === 1 ? '' : 's'}) and draws 4.`);
        for (const u of [...x.me.hand]) x.discard(u);
        yield* x.draw(4);
      },
    },
    'shredder': {
      firstText: 'Each player adds a Foe (not a Boss) from their hand to the Line-Up.',
      first: function* (x) {
        // Boss cards are Foes too, but they can't be put in the Line-Up.
        const u = yield* x.pickOne('Shredder: add a Foe from your hand to the Line-Up.', x.me.hand.filter((h) => isA(x, h, 'Foe') && !x.cardOf(h).boss));
        if (u) { x.me.hand.splice(x.me.hand.indexOf(u), 1); x.s.lineUp.push(u); x.log(`${x.me.name} added ${x.name(u)} to the Line-Up.`); }
        else x.log(`${x.me.name} had no Foe to add.`);
      },
    },
    'krang': {
      firstText: 'Each player puts one of their Locations into their discard pile. Players with no Location discard 2 cards instead.',
      first: function* (x) {
        const locs = x.me.inPlay.filter((u) => isA(x, u, 'Location'));
        if (locs.length) {
          const u = yield* x.pickOne('Krang: put one of your Locations into your discard pile.', locs);
          x.discard(u);
          x.log(`${x.me.name} lost ${x.name(u)}.`);
        } else {
          const picked = yield* x.askCards('Krang: discard 2 cards.', [...x.me.hand], 2, 2);
          for (const u of picked) x.discard(u);
          if (picked.length) x.log(`${x.me.name} discarded ${picked.map((u) => x.name(u)).join(' and ')}.`);
        }
      },
    },
    'super-shredder': {
      firstText: 'Each player destroys the highest-cost card (not a Boss) in their hand or discard pile. Only Splinter can stop this.',
      first: function* (x) {
        const u = yield* highest(x, x.inZones(['hand', 'discard'], (c) => !c.boss), 'highest-cost');
        if (u) x.destroy(u);
      },
    },
  };


  // ----- What an attack would do to a player, shown on the Defense question -----
  // Each returns { hits: true | false | 'maybe', text }. They only look at things
  // that player can already see (their hand, discard pile, Locations, the Line-Up),
  // and they change nothing.
  const PLURALS = { Henchmen: 'Henchmen', Ally: 'Allies' };
  const plural = (n, word) => `${n} ${n === 1 ? word : (PLURALS[word] || word + 's')}`;
  const yes = (text) => ({ hits: true, text });
  const no = (text) => ({ hits: false, text });
  const maybe = (text) => ({ hits: 'maybe', text });
  const handOf = (x, pred) => x.me.hand.filter((u) => pred(x.cardOf(u), u));
  const lineUpCount = (x, type) => x.s.lineUp.filter((u) => isA(x, u, type)).length;
  const lowestIn = (x, uids) => uids.slice().sort((a, b) => x.cost(a) - x.cost(b))[0];
  const highestIn = (x, uids) => uids.slice().sort((a, b) => x.cost(b) - x.cost(a))[0];

  const PREVIEW = {
    // Boss start-of-turn Attacks (some are rules that last the whole turn).
    attack: {
      'old-hob': (x) => {
        const n = lineUpCount(x, 'Mutanimal');
        return n ? yes(`Old Hob would cost ${2 * n} more this turn (${plural(n, 'Mutanimal')} in the Line-Up).`)
          : no('No Mutanimals are in the Line-Up, so Old Hob costs the same.');
      },
      'hun': (x) => {
        const n = hench(x, ['discard']).length;
        return n <= 2 ? yes(`You have ${plural(n, 'Henchmen')} in your discard pile, so you would gain a Henchmen.`)
          : no(`You have ${n} Henchmen in your discard pile (3 or more), so nothing would happen.`);
      },
      'karai': (x) => {
        const n = handOf(x, (c) => c.types.includes('Ally')).length;
        return n ? yes(`Each Ally you play this turn would give you a Henchmen. You have ${plural(n, 'Ally')} in your hand.`)
          : maybe('Each Ally you play this turn would give you a Henchmen, but you have no Allies in your hand.');
      },
      'evil-metalhead': (x) => {
        const n = handOf(x, (c) => c.types.includes('Machine')).length;
        return n ? yes(`You would have to discard a card before playing your first Machine. You have ${plural(n, 'Machine')} in your hand.`)
          : maybe('You would have to discard a card before playing a Machine, but you have no Machines in your hand.');
      },
      'baxter-stockman': (x) => (handOf(x, (c) => c.types.includes('Machine')).length
        ? yes('You would have to discard a Machine from your hand or gain a Henchmen.')
        : yes('You have no Machine in your hand, so you would gain a Henchmen.')),
      'leatherhead': (x) => {
        const u = lowestIn(x, handOf(x, (c) => c.types.includes('Ally')));
        return u ? yes(`You would discard ${x.name(u)} (your lowest-cost Ally).`) : no('You have no Ally in your hand, so nothing would happen.');
      },
      'rat-king': () => yes('You would gain a Henchmen on top of your deck.'),
      'bebop-rocksteady': (x) => {
        const f = handOf(x, (c) => c.types.includes('Foe'))[0];
        return f ? no(`You can reveal ${x.name(f)} from your hand, so nothing would happen.`) : yes('You have no Foe in your hand, so you would discard a card.');
      },
      'shredder': (x) => {
        const f = lineUpCount(x, 'Foe'), a = lineUpCount(x, 'Ally');
        return f > a ? yes(`Shredder couldn't be defeated this turn: the Line-Up has ${plural(f, 'Foe')} and ${plural(a, 'Ally')}.`)
          : maybe(`Shredder can be defeated now (Line-Up: ${plural(f, 'Foe')}, ${plural(a, 'Ally')}), but each Ally you play that gives 2+ Power would make him cost 1 more.`);
      },
      'krang': (x) => (lineUpCount(x, 'Machine')
        ? no('There is a Machine in the Line-Up, so you could still defeat Krang.')
        : maybe('You could only defeat Krang this turn if you play a Machine (there is none in the Line-Up).')),
      'super-shredder': (x) => (handOf(x, (c) => c.cost >= 2).length
        ? maybe('To defeat Super Shredder this turn you would have to destroy a card costing 2+ from your hand.')
        : yes('You have no card costing 2+ in your hand, so you could not defeat Super Shredder this turn.')),
    },
    // Boss First Appearance Attacks.
    first: {
      'hun': (x) => (x.me.hand.length ? yes(`You would discard ${x.me.hand.length >= 2 ? '2 random cards' : 'your only card'} from your hand.`) : no('Your hand is empty, so nothing would happen.')),
      'karai': (x) => {
        const u = highestIn(x, handOf(x, (c) => c.types.includes('Ally')));
        if (!u) return no('You have no Ally in your hand, so nothing would happen.');
        const other = x.me.discard.some((d) => isA(x, d, 'Ally') && x.id(d) !== x.id(u));
        return yes(other ? `You would discard ${x.name(u)}.` : `${x.name(u)} would be destroyed (you have no other Ally in your discard pile).`);
      },
      'evil-metalhead': (x) => {
        const n = x.inZones(['hand', 'discard'], (c) => c.types.includes('Machine')).length;
        return n ? yes(`You would destroy one of your ${plural(n, 'Machine')} (hand or discard pile).`) : no('You have no Machines in your hand or discard pile, so nothing would happen.');
      },
      'baxter-stockman': (x) => {
        const m = handOf(x, (c) => c.types.includes('Machine'))[0];
        return m ? no(`You can reveal ${x.name(m)}, so nothing would happen.`) : yes('You have no Machine in your hand, so you would gain a Henchmen.');
      },
      'leatherhead': (x) => {
        const cheap = handOf(x, (c) => c.cost === 1 || c.cost === 2);
        return cheap.length ? yes(`You would discard ${cheap.map((u) => x.name(u)).join(', ')}.`) : no('You have no cards costing 1 or 2, so nothing would happen.');
      },
      'rat-king': (x) => (x.s.abilitiesOff[x.p] ? no('Your Character ability is already off.') : yes('Your Character ability would be turned off until The Rat King is defeated.')),
      'bebop-rocksteady': (x) => {
        const br = handOf(x, (c) => /Bebop|Rocksteady/.test(c.name))[0];
        return br ? no(`You can reveal ${x.name(br)}, so nothing would happen.`) : yes(`You would discard your hand (${plural(x.me.hand.length, 'card')}) and draw 4.`);
      },
      'shredder': (x) => (handOf(x, (c) => c.types.includes('Foe') && !c.boss).length
        ? yes('You would have to put a Foe from your hand into the Line-Up.') : no('You have no Foe in your hand, so nothing would happen.')),
      'krang': (x) => (x.me.inPlay.some((u) => isA(x, u, 'Location'))
        ? yes('You would lose one of your Locations (it goes to your discard pile).')
        : (x.me.hand.length ? yes(`You have no Location, so you would discard ${x.me.hand.length >= 2 ? '2 cards' : 'your only card'}.`) : no('You have no Location and no cards in hand, so nothing would happen.'))),
      'super-shredder': (x) => {
        const u = highestIn(x, x.inZones(['hand', 'discard'], (c) => !c.boss));
        return u ? yes(`You would destroy ${x.name(u)} (your highest-cost card in hand or discard pile).`) : no('You have nothing that could be destroyed.');
      },
    },
    // Foe and Location cards that attack the other players.
    card: {
      'chrome-dome': () => maybe("You would discard the top card of your deck, and gain a Henchmen if it costs 1 or more (it depends on that card)."),
      'foot-elite-guard': (x) => (hench(x, ['discard']).length ? yes('You would put a Henchmen from your discard pile on top of your deck.') : no('You have no Henchmen in your discard pile, so nothing would happen.')),
      'kitsune': () => maybe("You would discard the top card of your deck, and the attacker plays it (it depends on that card)."),
      'koya': () => yes('You would gain a Henchmen.'),
      'technodrome': () => yes('You would gain a Henchmen.'),
    },
  };

  // Random numbers must come from the game's seeded generator so games replay exactly.
  function seededRandom(x) {
    const T = (typeof module !== 'undefined' && module.exports) ? require('./rules.js') : root.TMNT;
    return T.nextRandom(x.s);
  }

  const TMNT_EFFECTS = { PLAY, NO_BASE, DEFENSE, SIGNATURE, LOCATION_MATCH, BOSS, PREVIEW, masterOffer };
  if (typeof module !== 'undefined' && module.exports) module.exports = TMNT_EFFECTS;
  else root.TMNT_EFFECTS = TMNT_EFFECTS;
})(typeof window !== 'undefined' ? window : globalThis);
