// TMNT Deck-Building — card data.
// One entry per different card. `copies` is how many are in the game.
// `power` is the card's plain "+N Power" (the guaranteed amount for cards that
// say "+X if ..., otherwise +Y"). `effect: true` marks cards whose text does
// more than give Power; those effects are built in stage 2. Until then the
// game plays them as just their `power`.
// `img` is the file name in the card images folder.

(function (root) {
  'use strict';

  // [id, name, types, cost, vp, copies, power, effect, img, text]
  const MAIN = [
    // ----- Allies -----
    ['fearless-leader', 'Fearless Leader', ['Ally'], 8, 3, 1, 3, true, 'Ally - Fearless Leader x1.png', '+3 Power. Put all Ally cards from your discard pile into your hand.'],
    ['fugitoid', 'Fugitoid', ['Ally'], 4, 1, 1, 1, true, 'Ally - Fugitoid x1.png', '+1 Power. You may put up to two cards from your discard pile on the bottom of your deck.'],
    ['harold-lilja', 'Harold Lilja', ['Ally'], 2, 1, 1, 2, true, 'Ally - Harold Lilja x1.png', "+2 Power. If you played Nobody's Suit this turn, +1 additional Power."],
    ['master-of-machines', 'Master of Machines', ['Ally'], 5, 1, 1, 2, true, 'Ally - Master of Machines x1.png', '+2 Power. Gain all Machine cards in the Line-up. Then, if you play or have played Metalhead this turn, you may put a card you bought or gained this turn into your hand.'],
    ['nightwatcher', 'Nightwatcher', ['Ally'], 7, 2, 1, 0, true, 'Ally - Nightwatcher x1.png', 'Gain all Foe cards from the Line-up costing 7 or less.'],
    ['party-animal', 'Party Animal', ['Ally'], 4, 1, 2, 1, true, 'Ally - Party Animal x2.png', 'If you play or have played a Team-Up or Ally card this turn, +3 Power. Otherwise, +1 Power.'],
    ['punk-frogs', 'Punk Frogs', ['Ally'], 4, 1, 2, 2, true, 'Ally - Punk Frogs x2.png', '+2 Power. Destroy 1 Henchmen from your hand or discard pile OR you may put a Pizza Party card from the Pizza Party stack into your hand.'],
    ['splinter', 'Splinter', ['Ally'], 6, 2, 1, 3, true, 'Ally - Splinter x1.png', '+3 Power. Defense: You may reveal this card from your hand to avoid an attack. (It stays in your hand.)'],
    ['triceratons', 'Triceratons', ['Ally'], 4, 1, 2, 2, true, 'Ally - Triceratons x2.png', 'If you control a Location, +5 Power. Otherwise, +2 Power.'],
    ['usagi-yojimbo', 'Usagi Yojimbo', ['Ally'], 5, 1, 1, 0, true, 'Ally - Usagi Yojimbo x1.png', 'Remove a Machine, Ally, or Team-Up card from the Line-up. Play it immediately, then return it to the Line-up at the end of your turn.'],
    ['vernon-fenwick', 'Vernon Fenwick', ['Ally'], 2, 1, 2, 0, true, 'Ally - Vernon Fenwick x2.png', 'Draw a card. Defense: Vernon runs away. You can choose to discard this card to avoid an attack.'],
    ['angel-bridge', 'Angel Bridge', ['Ally'], 2, 1, 1, 2, true, 'Ally -Angel Bridge x1.png', "+2 Power. If you played Nobody's Suit this turn, gain +1 additional Power."],
    ['neutrinos', 'Neutrinos', ['Ally'], 3, 1, 2, 2, true, 'Aly - Neutrinos x2.png', 'If your discard pile is empty, +4 Power. Otherwise, +2 Power.'],

    // ----- Ally - Mutanimal -----
    ['herman', 'Herman the Hermit Crab', ['Ally', 'Mutanimal'], 5, 1, 2, 2, true, 'Ally_Mutanimal - Herman the Hermit Crab x2.png', '+2 Power. Destroy 1 Henchmen from your hand or discard pile.'],
    ['man-ray', 'Man Ray', ['Ally', 'Mutanimal'], 3, 1, 2, 1, true, 'Ally_Mutanimal - Man Ray x2.png', '+1 Power. +1 Power for each other Mutanimal card in play, your hand, or discard pile. Defense: Discard this card to avoid an attack.'],
    ['mondo-gecko', 'Mondo Gecko', ['Ally', 'Mutanimal'], 5, 1, 1, 0, true, 'Ally_Mutanimal - Mondo Gecko x1.png', 'Draw 2 cards. Defense: Mondo skates away. You may discard this card to avoid an attack. If you do, only draw one card.'],
    ['monkey-brains', 'Dr. Tyler Rockwell (Monkey Brains)', ['Ally', 'Mutanimal'], 6, 2, 1, 0, true, 'Ally_Mutanimal - Monkey Brains x1.png', 'Play the top card of the Boss stack, then return it to the top of the stack. (First Appearance and Attack effects do not trigger.)'],
    ['mutagen-man', 'Mutagen Man', ['Ally', 'Mutanimal'], 4, 1, 1, 2, true, 'Ally_Mutanimal - Mutagen Man x1.png', '+2 Power. Look at the top 3 cards of your deck. Put 1 into your hand, 1 into your discard pile, and 1 on the bottom of your deck.'],
    ['pigeon-pete', 'Pigeon Pete', ['Ally', 'Mutanimal'], 2, 1, 2, 1, true, 'Ally_Mutanimal - Pigeon Pete x2.png', '+1 Power. Defense: Discard this card to avoid an attack.'],
    ['sally-pride', 'Sally Pride', ['Ally', 'Mutanimal'], 5, 1, 2, 2, true, 'Ally_Mutanimal - Sally Pride x2.png', '+2 Power. If you have another Mutanimal card in play or in your discard pile, either draw a card or destroy 1 Henchmen from your hand or discard pile.'],
    ['slash', 'Slash', ['Ally', 'Mutanimal'], 5, 1, 1, 1, true, 'Ally_Mutanimal - Slash x1.png', 'You may destroy a card in your discard pile. If you do, +3 Power. Otherwise, +1 Power.'],

    // ----- Foes -----
    ['bebop-1980', '1980s Bebop', ['Foe'], 4, 1, 2, 3, true, 'Foe - 1980s Bebop x2.png', '+3 Power. If you play 1980 Rocksteady this turn, +5 Power instead. Duration: You may leave this card in play. If you later play 1980 Rocksteady, add 2 Power, then discard both at the end of that turn.'],
    ['rocksteady-1980', '1980s Rocksteady', ['Foe'], 4, 1, 2, 3, true, 'Foe - 1980s Rocksteady x2.png', '+3 Power. If you play 1980 Bebop this turn, +5 Power instead. Duration: You may leave this card in play. If you later play 1980 Bebop, add 2 Power, then discard both at the end of that turn.'],
    ['super-bebop', 'Super Bebop', ['Foe'], 4, 1, 2, 3, true, 'Foe - Super Bebop x2.png', '+3 Power. If you play Mighty Rocksteady this turn, +5 Power instead. Duration: You may leave this card in play. If you later play Mighty Rocksteady, add 2 Power, then discard both at the end of that turn.'],
    ['mighty-rocksteady', 'Mighty Rocksteady', ['Foe'], 4, 1, 2, 3, true, 'Foe - Mighty Rocksteady x2.png', '+3 Power. If you play Super Bebop this turn, +5 Power instead. Duration: You may leave this card in play. If you later play Super Bebop, add 2 Power, then discard both at the end of that turn.'],
    ['agent-bishop', 'Agent Bishop', ['Foe'], 7, 2, 1, 3, true, 'Foe - Agent Bishop x1.png', '+3 Power. You may destroy up to two cards in your hand and/or discard pile. If you destroyed one or more Mutanimals this way, add 5 Power.'],
    ['baxter-the-fly', 'Baxter the Fly', ['Foe'], 4, 1, 2, 2, true, 'Foe - Baxter the Fly x2.png', '+2 Power. Reveal the top card of your deck. If that card is a Henchmen or Machine, +4 Power instead.'],
    ['bludgeon', 'Bludgeon', ['Foe'], 5, 1, 2, 3, true, 'Foe - Bludgeon x2.png', '+3 Power. If Koya was in play while Bludgeon is purchased, place him on the top of your deck.'],
    ['chrell', "Ch'rell", ['Foe'], 7, 2, 1, 3, true, "Foe - Ch'rell x1.png", '+3 Power. Gain any Triceraton card from the Line-up. End Game: This card is worth an additional 2 VP for every 3 Henchmen in your deck (rounded down).'],
    ['chrome-dome', 'Chrome Dome', ['Foe'], 4, 1, 2, 2, true, 'Foe - Chrome Dome x2.png', '+2 Power. Attack: Each other player discards the top card of their deck. If it costs 1 or greater, that player gains a Henchmen.'],
    ['dogpound-fishface', 'Dogpound/Fishface', ['Foe'], 2, 1, 2, 1, true, 'Foe - Dogpound_Fishface x2.png', '+1 Power. Pick Dogpound (odd) or Fishface (even), then reveal the top card of your deck. If its cost matches your choice, draw it. If not, discard it. (0 counts as even.)'],
    ['foot-elite-guard', 'Foot Elite Guard', ['Foe'], 2, 1, 2, 1, true, 'Foe - Foot Elite Guard x2.png', '+1 Power. Attack: Each other player places a Henchmen from their discard pile on top of their deck.'],
    ['granitor', 'Granitor', ['Foe'], 3, 1, 1, 0, true, 'Foe - Granitor x1.png', 'Draw a card. Then choose a card from your hand to either discard or destroy.'],
    ['trag', 'Trag', ['Foe'], 3, 1, 1, 0, true, 'Foe - Trag x1.png', 'Draw a card. Then choose a card from your hand to either discard or destroy.'],
    ['kitsune', 'Kitsune', ['Foe'], 7, 2, 1, 0, true, 'Foe - Kitsune x1.png', 'Attack: Each other player discards the top card of their deck. Play all non-Location cards discarded this way. You make Alopex reveal a second card and play either card.'],
    ['koya', 'Koya', ['Foe'], 5, 1, 2, 3, true, 'Foe - Koya x2.png', '+3 Power. Add +1 Power if you play or have played one or more Henchmen this turn. Attack: Each other player gains a Henchmen.'],
    ['lord-dregg', 'Lord Dregg', ['Foe'], 3, 1, 2, 1, true, 'Foe - Lord Dregg x2.png', 'You may pay 3 Power to gain the top card of the Main Deck. Use this ability any number of times this turn. If you choose not to, instead gain +1 Power.'],
    ['rahzar', 'Rahzar', ['Foe'], 6, 2, 1, 4, true, 'Foe - Rahzar x1.png', '+4 Power. An additional +1 Power if played on the same turn as Tokka.'],
    ['tokka', 'Tokka', ['Foe'], 6, 2, 1, 4, true, 'Foe - Tokka x1.png', '+4 Power. An additional +1 Power if played on the same turn as Rahzar.'],
    ['tatsu', 'Tatsu', ['Foe'], 2, 1, 2, 1, true, 'Foe - Tatsu x2.png', '+1 Power. +1 additional Power for each Henchmen you play or have played this turn.'],
    ['tiger-claw', 'Tiger Claw', ['Foe'], 6, 2, 2, 3, true, 'Foe - Tiger Claw x2.png', '+3 Power. When you buy or gain this Foe, you may put him on top of your deck.'],

    // ----- Machines -----
    ['battle-shell', 'Battle Shell', ['Machine'], 4, 1, 3, 2, true, 'Machine - Battle Shell x3.png', '+2 Power. Bosses cost 2 less to defeat this turn.'],
    ['portal-projector', 'Portal Projector', ['Machine'], 3, 1, 3, 2, true, "Machine - Donatello's Portal Projector x3.png", 'Reveal the top card of your deck. If its cost is 1 or greater: +3 Power. Otherwise: +2 Power.'],
    ['metalhead', 'Metalhead', ['Ally', 'Machine'], 3, 1, 2, 0, true, 'Machine - Metalhead x2.png', 'Put a Machine card from your discard pile into your hand. You may treat this card as an Ally or Machine.'],
    ['smoke-bombs', 'Ninja Smoke Bombs', ['Machine'], 2, 1, 4, 1, true, 'Machine - Ninja Smoke Bombs x4.png', '+1 Power. Defense: You may discard this card to avoid an attack. If you do, draw a card.'],
    ['nobodys-suit', "Nobody's Suit", ['Machine'], 4, 1, 3, 2, true, "Machine - Nobody's Suit x3.png", '+2 Power. Defense: You may discard this card to avoid an attack. If you do, draw 2 cards.'],
    ['taser-weapons', 'Taser Weapons', ['Machine'], 3, 1, 2, 0, true, 'Machine - Taser Weapons x2.png', 'Ongoing: When this card rotates upright, +4 Power. Each time you buy or gain a Machine card from the Line-Up, rotate this card 90° clockwise.'],
    ['turtle-blimp', 'Turtle Blimp', ['Machine'], 5, 1, 3, 2, true, 'Machine - Turtle Blimp x3.png', '+2 Power. Draw 1 card, or put 1 card costing 3 or less from the Line-Up directly into your hand.'],
    ['turtle-com', 'Turtle Com', ['Machine'], 2, 1, 2, 1, true, 'Machine - Turtle Com x2.png', '+1 Power. Look at the top card of your deck. You may discard it.'],
    ['turtle-cycle', 'Turtle Cycle', ['Machine'], 3, 1, 3, 1, true, 'Machine - Turtle Cycle x3.png', '+1 Power. You may move 1 card from your discard pile to the top of your deck.'],
    ['turtle-van', 'Turtle Van', ['Machine'], 5, 1, 3, 1, true, 'Machine - Turtle Van x3.png', '+1 Power. You may put any 1 Ally from your discard pile into your hand.'],

    // ----- Team-Ups -----
    ['turtle-power', 'Turtle Power', ['Team-Up'], 7, 2, 3, 5, false, 'Team-up - Turtle Power x3.png', '+5 Power.'],
    ['casey-april', 'Casey/April', ['Team-Up'], 3, 1, 1, 0, true, 'Team-Up - Casey_April x1.png', 'Draw a card. Defense: You may discard this card to avoid an attack. If you do, you may draw a card and destroy a card from your discard pile.'],
    ['donatello-fugitoid', 'Donatello/Fugitoid', ['Team-Up'], 3, 1, 1, 0, true, 'Team-Up - DonatelloFugitoid x1.png', "Each player reveals the top card of their deck. Choose a non-location card revealed this way, play it, then return it to the top of its owner's deck."],
    ['leonardo-jennika', 'Leonardo/Jennika', ['Team-Up'], 3, 1, 1, 0, true, 'Team-up - Leonardo_Jennika x1.png', "Each player reveals the top card of their deck. Choose a non-location card revealed this way, play it, then return it to the top of its owner's deck."],
    ['leonardo-usagi', 'Leonardo/Usagi', ['Team-Up'], 3, 1, 1, 0, true, 'Team-up - Leonardo_Usagi x1.png', "Each player reveals the top card of their deck. Choose a non-location card revealed this way, play it, then return it to the top of its owner's deck."],
    ['donatello-metalhead', 'Donatello/Metalhead', ['Team-Up', 'Machine'], 5, 1, 1, 2, true, 'Team-up - Donatello_Metalhead x1.png', '+2 Power. Each other player may destroy a Henchmen from their hand or discard pile. For each Henchmen destroyed this way, you gain +1 Power. You may treat this card as a Team-up or Machine.'],
    ['donatello-splinter', 'Donatello/Splinter', ['Team-Up'], 6, 2, 1, 3, true, 'Team-Up - Donatello_Splinter x1.png', '+3 Power. You may destroy a card from your hand or discard pile.'],
    ['leonardo-splinter', 'Leonardo/Splinter', ['Team-Up'], 6, 2, 1, 3, true, 'Team-up - Leonardo_Splinter x1.png', '+3 Power. You may destroy a card from your hand or discard pile.'],
    ['michelangelo-splinter', 'Michelangelo/Splinter', ['Team-Up'], 6, 2, 1, 3, true, 'Team-up - Michelangelo_Splinter x1.png', '+3 Power. You may destroy a card from your hand or discard pile.'],
    ['rafael-splinter', 'Rafael/Splinter', ['Team-Up'], 6, 2, 1, 3, true, 'Team-up - Rafael_Splinter x1.png', '+3 Power. You may destroy a card from your hand or discard pile.'],
    ['mikey-mondo', 'Mikey/Mondo Gecko', ['Team-Up'], 5, 1, 1, 2, true, 'Team-up - Michelangelo_Mondo Gecko x1.png', '+2 Power. An additional +1 Power for each Team-up in your discard pile.'],
    ['mikey-april', 'Mikey/April', ['Team-Up'], 3, 1, 1, 0, true, 'Team-up - Mikey_April x1.png', 'Draw a card. Defense: You may discard this card to avoid an attack. If you do, draw 2 cards, if one of them is a Team-up, draw another.'],
    ['rafael-alopex', 'Rafael/Alopex', ['Team-Up'], 4, 1, 1, 2, true, 'Team-up - Rafael_Alopex x1.png', '+2 Power. Defense: You may discard this card to avoid an attack. If you do, draw a card and you may destroy a card from your discard pile.'],
    ['rafael-casey', 'Rafael/Casey Jones', ['Team-Up'], 4, 1, 1, 2, true, 'Team-up - Rafael_Casey Jones x1.png', '+2 Power. Defense: You may discard this card to avoid an attack. If you do, draw a card and you may destroy a card from your discard pile.'],

    // ----- Locations -----
    ['sewer-lair', 'Sewer Lair', ['Location'], 5, 1, 1, 0, true, 'Location - Sewer x1.png', 'First Appearance: Add any 1 Ally card from your discard pile to the top of your deck. Ongoing: When you play your first Ally card on each of your turns, draw a card. Secondary Effect (10 Tokens): When you play your first Ally card on each of your turns, +2 Power.'],
    ['burnow-island', 'Burnow Island', ['Location'], 5, 1, 1, 0, true, 'Location - Burnow Island x1.png', 'First Appearance: Discard any Henchman from your hand and draw cards to replace them. Ongoing: When you play your first Henchman card on each of your turns, draw a card. Secondary Effect (10 Tokens): When you play your first Henchman card on each of your turns, +2 Power.'],
    ['channel-6', 'Channel 6 News Station', ['Location'], 5, 1, 1, 0, true, 'Location - Channel 6 x1.png', 'First Appearance: Add 2 additional cards to the line up. Ongoing: When you play your first card with cost 2 or 3 on each of your turns, draw a card. Secondary Effect (10 Tokens): When you play your first card with cost 2 or 3 on each of your turns, +2 Power.'],
    ['lilja-lab', "Harold Lilja's Lab", ['Location'], 5, 1, 1, 0, true, 'Location - Lab x1.png', 'First Appearance: Reveal the top 3 cards from your deck. Put any one Machine card revealed this way into your hand. Return the rest. Ongoing: When you play your first Machine card on each of your turns, draw a card. Secondary Effect (10 Tokens): When you play your first Machine card on each of your turns, +2 Power.'],
    ['pizza-parlor', 'Pizza Parlor', ['Location'], 5, 1, 1, 0, true, 'Location - Pizza parlor x1.png', 'First Appearance: Gain 1 Pizza Party card into your hand. Ongoing: When you play your first Team-up card on each of your turns, draw a card. Secondary Effect (10 Tokens): When you play your first Team-up card on each of your turns, +2 Power.'],
    ['technodrome', 'Technodrome', ['Location'], 5, 1, 1, 0, true, 'Location - Technodrome x1.png', 'First Appearance-Attack: All other players gain a Henchman. Ongoing: When you play your first Foe card on each of your turns, draw a card. Secondary Effect (10 Tokens): When you play your first Foe card on each of your turns, +2 Power.'],
  ];

  // Bosses in their base order: Old Hob first, Super Shredder last, the rest by cost.
  // [id, name, types, cost, vp, power, img, text]
  const BOSSES = [
    ['old-hob', 'Old Hob', ['Foe', 'Mutanimal'], 8, 4, 2, 'Boss - Old Hob x1.png', '+2 Power. You may put a Mutanimal from your discard into your hand. Attack (start of each player\'s turn): Hob\'s cost increases by 2 for each Mutanimal in the line-up.'],
    ['hun', 'Hun', ['Foe'], 8, 4, 3, 'Boss - Hun x1.png', '+3 Power, and an additional +1 Power for each player with a Henchmen in their hand. First Appearance-Attack: Each player discards 2 random cards from their hand. Attack (start of each player\'s turn): If you have 2 or less Henchmen in your discard pile, gain another Henchmen.'],
    ['karai', 'Karai', ['Foe'], 9, 5, 0, 'Boss - Karai x1.png', 'Draw 2 cards. +1 Power for every Henchmen you play this turn. First Appearance-Attack: Each player discards the highest-cost Ally card in their hand. If they do not have a different Ally in their discard pile, destroy the Ally instead. Attack (start of each player\'s turn): Whenever a player plays an Ally, they gain 1 Henchmen to their discard pile.'],
    ['evil-metalhead', 'Evil Metalhead', ['Foe'], 9, 5, 0, 'Boss - Evil Metalhead x1.png', 'Destroy up to 2 Henchmen from your hand or discard pile. For this round, all Machine cards you play gain +1 additional Power. First Appearance-Attack: Choose a Machine card in your hand or discard pile: destroy it. Attack (start of each player\'s turn): Players cannot use Machine cards on their turn unless they first discard a card in their hand.'],
    ['baxter-stockman', 'Baxter Stockman', ['Foe'], 10, 5, 0, 'Boss - Baxter Stockman x1.png', '+1 Power for each Machine card in your discard pile. If you have no Machines in your discard pile, you may gain a Henchmen instead for +3 Power. First Appearance-Attack: Each player gains 1 Henchmen into their discard pile unless they reveal a Machine card from their hand. Attack (start of each player\'s turn): Discard a Machine card from your hand or gain 1 Henchmen.'],
    ['leatherhead', 'Leatherhead', ['Foe'], 10, 5, 4, 'Boss - Leatherhead x1.png', '+4 Power and destroy up to 2 Henchmen from your hand or discard pile. First Appearance-Attack: Each player reveals their hand and discards all cards costing 1 or 2. Attack (start of each player\'s turn): Discard the lowest-cost Ally card in your hand.'],
    ['rat-king', 'The Rat King', ['Foe'], 10, 5, 0, 'Boss - The Rat King x1.png', 'Draw 1 card for every 2 Henchmen in your discard pile (rounded up), drawing a minimum of 1 card. First Appearance-Attack: All players\' character hero abilities are disabled until The Rat King is defeated. Splinter cannot help defeat The Rat King. Attack (start of each player\'s turn): Gain 1 Henchmen and place it on top of your deck.'],
    ['bebop-rocksteady', 'Bebop & Rocksteady', ['Foe'], 11, 6, 3, 'Boss - Bebop & Rocksteady x1.png', 'You may destroy 2 cards in your hand. If you do, gain +5 Power; otherwise, gain +3 Power. First Appearance-Attack: Each player discards their hand, then draws 4 cards unless they reveal a Bebop or Rocksteady card from their hand. Attack (start of each player\'s turn): Each player must reveal a Foe from their hand or discard a card.'],
    ['shredder', 'Shredder', ['Foe'], 11, 6, 5, 'Boss - Shredder x1.png', '+5 Power. Henchmen are worth +1 Power while Shredder is in play. First Appearance-Attack: Each player adds a Foe from their hand to the line-up. Attack: Shredder cannot be defeated while the # of Foes in the line-up > Allies. Each Ally\'s power is 1 less when being used to defeat Shredder (minimum of 1).'],
    ['krang', 'Krang', ['Foe'], 12, 6, 5, 'Boss - Krang x1.png', '+5 Power. If you control a Location, gain an additional +2 Power. If it\'s Burnow Island, gain an additional +3 Power instead. First Appearance-Attack: Each player puts a Location card they control into their discard pile. If they cannot, they must discard 2 cards. Attack: Krang can only be defeated when a Machine is in play or in the line up.'],
    ['super-shredder', 'Super Shredder', ['Foe'], 12, 6, 0, 'Boss - Super Shedder x1.png', 'Defeating Super Shredder immediately ends the game. First Appearance-Attack: Each player destroys the highest-cost, non-boss card in their hand/discard pile. This effect cannot be defended, except by Splinter. Attack: Super Shredder cannot be defeated unless the current player destroys a card costing 2 or more from their hand.'],
  ];

  // [id, name, ability name, ability text, signature id, color, img]
  const CHARACTERS = [
    ['leonardo', 'Leonardo', 'Team Inspiration', 'You can play any one Ally (non-Mutanimal) card twice. You may put one Ally you buy or gain this turn on top of your deck.', 'sig-leo', '#2a5bd7', 'Character - Leonardo x1.png'],
    ['donatello', 'Donatello', 'Tech Mastery', '+1 Power for each Machine card you play during your turn. You may shuffle one Machine card you buy or gain during your turn into your deck.', 'sig-donnie', '#8a3fd1', 'Character - Donatello x1.png'],
    ['michelangelo', 'Michelangelo', 'Party Starter', 'If you play two or more Team-Up cards during your turn, +2 Power. If you buy or gain a Team-Up card during your turn, draw an extra card at the end of your turn.', 'sig-mikey', '#f39a1e', 'Character - Michelangelo x1.png'],
    ['raphael', 'Raphael', 'Reckless Assault', 'If you played at least one card with cost 2 or more and you played no Allies during your turn, +1 Power. For each Foe you buy or gain during your turn, draw an extra card at the end of your turn.', 'sig-raph', '#e0302b', 'Character - Raphael x1.png'],
    ['april', "April O'Neil", 'Investigative Insight', 'At the end of your turn, before drawing, look at the top 2 cards of your deck. You may choose to discard one. The first time a card tells you to draw one or more cards during each of your turns, draw an additional card.', 'sig-april', '#f2c718', "Character - April O’Neil x1.png"],
    ['casey', 'Casey Jones', 'Vigilante Smash', 'If you play 2 or more Henchmen during your turn and play a card w/cost 2+, you may destroy one and gain +1 Power. For each Henchmen you destroy during your turn, draw an extra card at the end of your turn.', 'sig-casey', '#8b1414', 'Character - Casey Jones x1.png'],
    ['jennika', 'Jennika', 'Combat Flow', "If you play 3 or more cards with different types (Ally, Mutanimals, Team-up, Machine, Foe) costing 1 or more during your turn, +3 Power. When discarding Jennika's Signature Card, put it at the bottom of your deck before drawing a new hand.", 'sig-jennika', '#f5b14c', 'Character - Jennika x1.png'],
    ['alopex', 'Alopex', 'Shadow Strike (with Dodge)', 'Roll a six-sided die at the start of your turn. On a roll of 4, 5 or 6, Alopex dodges the Boss attack this turn. If you successfully dodge, you may destroy a Henchmen from your hand or discard pile and/or gain +1 Power.', 'sig-alopex', '#1b9bb5', 'Character - Alopex x1.png'],
  ];

  // Starters and the Pizza Party supply.
  // [id, name, types, cost, vp, power, effect, img, text]
  const OTHER = [
    ['ninja-strike', 'Ninja Strike!', ['Starter'], 0, 0, 1, false, 'Starter - Ninja Strike x30.png', '+1 Power.'],
    ['henchmen', 'Henchmen', ['Henchmen'], 0, 0, 0, false, 'Henchmen x36.png', 'Shell Shock - Vulnerability. (Does nothing.)'],
    ['pizza-party', 'Pizza Party', ['Team-Up'], 3, 1, 2, false, 'Pizza Party x16.png', '+2 Power.'],
    ['sig-leo', 'Tactical Leadership', ['Starter'], 0, 0, 1, true, "Starter - Leo's Signature x1.png", "+1 Power. Duration: At the start of your next turn, draw 2 cards. Then discard this card."],
    ['sig-donnie', "Inventor's Gambit", ['Starter'], 0, 0, 1, true, "Starter - Donnie's Signature x1.png", '+1 Power. Duration: At the start of your next turn, look through the top 3 cards of your deck. You may put one Machine card into your hand, and destroy one Henchman from among them. Put the remaining cards back on top of your deck. Then discard this card.'],
    ['sig-mikey', 'Party Flurry', ['Starter'], 0, 0, 1, true, "Starter - Mikey's Signature x1.png", '+1 Power. Duration: At the start of your next turn, put a Team-Up or Ally card from your discard pile into your hand. Then discard this card.'],
    ['sig-raph', 'Reckless Charge', ['Starter'], 0, 0, 1, true, "Starter - Raph's Signature x1.png", '+1 Power. Duration: At the start of your next turn, +2 Power. If you bought or gained a Foe during your last turn, +3 instead. Then discard this card.'],
    ['sig-april', 'Investigative Report', ['Starter'], 0, 0, 1, true, "Starter - April's Signature x1.png", '+1 Power. Duration: At the start of your next turn, you may gain any 1 Ally from the line-up costing 3 or less. Then discard this card.'],
    ['sig-casey', 'Alleyway Ambush', ['Starter'], 0, 0, 1, true, "Starter - Casey's Signature x1.png", '+1 Power. Duration: At the start of your next turn, you may destroy up to 1 Henchman from your hand or discard pile. Then discard this card.'],
    ['sig-jennika', 'Agile Strike', ['Starter'], 0, 0, 1, true, "Starter - Jennika's Signature x1.png", '+1 Power. Duration: At the start of your next turn, you may destroy 1 Henchman from your hand or discard pile for each unused Power from your previous turn. Then discard this card.'],
    ['sig-alopex', 'Silent Predator', ['Starter'], 0, 0, 1, true, "Starter - Alopex's Signature x1.png", '+1 Power. Duration: At the start of your next turn, +1 Power. If you dodged the Boss attack, you may discard any Foes in the line-up and replace them with new cards. Then discard this card.'],
  ];

  // ---------- Build one lookup of every card by id ----------
  const CARDS = {};
  const MAIN_DECK_LIST = [];
  for (const [id, name, types, cost, vp, copies, power, effect, img, text] of MAIN) {
    CARDS[id] = { id, name, types, cost, vp, copies, power, effect, img, text, group: 'main' };
    MAIN_DECK_LIST.push(id);
  }
  const BOSS_ORDER = [];
  for (const [id, name, types, cost, vp, power, img, text] of BOSSES) {
    CARDS[id] = { id, name, types, cost, vp, copies: 1, power, effect: true, img, text, group: 'boss', boss: true };
    BOSS_ORDER.push(id);
  }
  for (const [id, name, types, cost, vp, power, effect, img, text] of OTHER) {
    CARDS[id] = { id, name, types, cost, vp, copies: 0, power, effect, img, text, group: id.startsWith('sig-') ? 'signature' : 'other' };
  }
  CARDS['pizza-party'].copies = 16;
  CARDS['henchmen'].copies = 36;

  const CHARS = {};
  for (const [id, name, ability, text, signature, color, img] of CHARACTERS) {
    CHARS[id] = { id, name, ability, text, signature, color, img };
  }

  const TMNT_CARDS = { CARDS, CHARS, MAIN_DECK_LIST, BOSS_ORDER };
  if (typeof module !== 'undefined' && module.exports) module.exports = TMNT_CARDS;
  else root.TMNT_CARDS = TMNT_CARDS;
})(typeof window !== 'undefined' ? window : globalThis);
