# TMNT Deck-Building — Rules as the game enforces them

This is the rulebook rewritten for the computer, with the interview decisions filled in. Where the rulebook and a card disagree, **the card wins**. Items marked **[A#]** are assumptions listed in 05-open-questions.md.

## 1. Card zones
Each player has a **deck** (face down), **hand**, **discard pile**, **played area** (this turn), **Duration area** (cards waiting for the start of the next turn), and **Locations / ongoing cards in play** (Locations, Taser Weapons), each with a token count.

Shared zones: **main deck**, **Line-Up** (normally 5 spaces), **Pizza Party supply** (16), **Henchmen supply**, **Boss stack** (11, fixed order), and the **destroyed pile** (face up, out of the game).

Every card has: name, type(s), cost, VP, and its text. A card with two types counts as both. "May treat as Ally or Machine" cards (Metalhead, Donatello/Metalhead) count as both types for every check. **[A1, decided]**

## 2. Setup
1. Players join the room (3–6). The host picks "everyone chooses" (no two the same) or "deal randomly"; each player gets a Character and its matching Signature card.
2. Each starting deck: 6 Ninja Strike!, 1 Signature, 3 Henchmen, shuffled. Ninja Strike! cards are made as needed (no limit). Henchmen come from the 36, and the rest form the Henchmen supply.
3. The main deck (113 cards, see 03-cards.md) is shuffled, and 5 cards are dealt face up to the Line-Up.
4. Boss stack: Old Hob on top, then Hun, then the other Bosses sorted by cost low to high, with Bosses of the same cost shuffled each game. Super Shredder is always last. Order by cost:
   - 8: Old Hob (first), Hun
   - 9: Karai, Evil Metalhead (shuffled)
   - 10: Baxter Stockman, Leatherhead, The Rat King (shuffled)
   - 11: Bebop & Rocksteady, Shredder (shuffled)
   - 12: Krang, then Super Shredder (last)

   **Short game:** the host can pick 5, 7, 9 or all 11 Bosses. Old Hob and Super Shredder are always in. The middle Bosses are picked evenly across the cost groups (8, 9, 10, 11, 12), then sorted by cost as above: 5 Bosses = costs 8, 8, 10, 12, 12; 7 = one from each group; 9 = one from each group plus one more 9 and 11.
5. Old Hob starts face up. He has no First Appearance, so nothing happens. **[A3]**
6. Everyone draws 5.
7. If someone is April O'Neil, they go first. Otherwise the host's seat order decides **[A4]**. Play goes clockwise in seat order.

## 3. A turn
1. **Start of turn**
   a. Alopex only: roll a die. On 4–6 she dodges this turn's start-of-turn Boss attack (not First Appearance or Foe attacks), gets +1 Power and may destroy a Henchmen. She rolls first so her Signature card knows whether she dodged.
   b. Resolve this player's Signature cards in the Duration area, then discard them. (Waiting Bebop/Rocksteady cards stay.)
   c. **Boss attack:** the face-up Boss's start-of-turn Attack hits this player. They may avoid it with one Defense card (see §6) or Alopex's dodge. If avoided, it doesn't apply to them **for this whole turn**, including "cost goes up" and "can't be defeated unless" rules. **[decision]**
2. **Play cards** from hand in any order, each resolved fully when played. You don't have to play every card. Power adds to a running total.
3. **Buy** (can be mixed with playing): spend Power on Line-Up cards, Pizza Party, or the face-up Boss (if its conditions allow). Bought and gained cards go to your discard pile unless a card says otherwise. Bought cards leave an empty Line-Up space, which is not refilled until the end of the turn. **[A5]**
4. **End of turn**, in this order:
   a. **Tokens:** leftover Power may be put on your Locations in play (not Taser Weapons **[A6]**), split however you like **[A7]**. Power put on tokens counts as spent. Anything left over is "unused Power" (for Jennika's Agile Strike).
   b. "At the end of your turn" effects (April's ability, then "draw extra card" bonuses are counted).
   c. Played cards and remaining hand go to discard, except Duration cards (to the Duration area) and Locations / Taser (stay in play).
   d. Draw 5, plus any "draw an extra card at the end of your turn" bonuses.
   e. Refill empty Line-Up spaces up to 5 from the main deck. If it can't fill all 5, **the game ends** (after this step).
   f. If the Boss was defeated this turn, reveal the next Boss and resolve its First Appearance Attack on **every** player (each may defend). If there's no next Boss, **the game ends**.

## 4. Power, cost and buying
- Cost modifiers (Battle Shell -2, Old Hob +2 per Mutanimal) are applied when you try to buy. Cost can't go below 0.
- Shredder: "each Ally's Power is 1 less when used to defeat Shredder (min 1)" is handled simply: Shredder costs 1 more for each Ally you played this turn that gave 2+ Power. **[A8, decided]**
- Rat King: Power from the Splinter Ally can't be used to buy Rat King.
- Lord Dregg: "pay 3 Power" takes 3 from your current total, as often as you like that turn.

## 5. Bosses
- The face-up Boss is "active". Its start-of-turn Attack hits each player at the start of their turn.
- **Defeating** a Boss = buying it at its (modified) cost, if its conditions are met:
  - Shredder: Foes in Line-Up must not outnumber Allies in Line-Up.
  - Krang: a Machine must be in play (yours, this turn) or in the Line-Up.
  - Super Shredder: you must destroy a card costing 2+ from your hand as part of buying him (once you have the Power, tap Defeat and choose which card). While his Attack is on, **Play all basic cards** leaves cards costing 2+ in your hand so you keep one. Defeating him **ends the game immediately** (he still counts in your score).
- A defeated Boss goes to your discard pile and becomes a normal card you can play later: only its top text (Power etc.) is used, and its First Appearance and Attack text does nothing once it's owned. **[A9]**
- Hun (owned): +1 Power for each **other** player with a Henchmen in hand; the player playing Hun doesn't count themselves. *(Family test.)*
- Shredder's First Appearance: only non-Boss Foes can be added to the Line-Up (a Boss you own stays in your hand). *(Family test.)*
- Shredder's "Henchmen are worth +1 Power while Shredder is in play" means: on a turn you've played Shredder, each Henchman you play gives +1 Power, including ones played before him that turn. **[A10]**
- Monkey Brains: play the top card of the Boss stack's top text for its effect, without First Appearance or Attack; it stays on the stack.
- Rat King's First Appearance: all Character abilities (including Jennika's Signature rule and Alopex's dodge roll) are off until he's defeated.

## 6. Attacks and Defense
- An Attack is: a Boss First Appearance Attack, a Boss start-of-turn Attack, or an "Attack:" on a Foe card or Location (hits other players).
- Each affected player may use **one** Defense card. Only players holding a usable Defense are asked, all at the same time. After 20 seconds the answer is "no" (no timer for Remote seats).
- Defense types: "discard this card" (Smoke Bombs, Nobody's Suit, Vernon, Man Ray, Mondo Gecko, Pigeon Pete, Team-Up defenses) or "reveal and keep" (Splinter). Bonus effects ("if you do, draw a card") happen right away.
- Super Shredder's First Appearance can be avoided only by Splinter.
- Avoiding an attack doesn't cancel the rest of the card that caused it.

## 6b. Undo *(family test)*
- The player on turn can take back a play or a buy with **↶ Undo**, as many steps back as they like, as long as nothing new was shown since: drawing, revealing or looking at a card, shuffling, a die roll, a new card coming into the Line-Up, or another player being asked something (for example a Defense question) all lock in everything before them.
- A card that's waiting for your own choice can also be undone, which puts it back in your hand.
- Ending the turn locks everything.

## 7. Locations and tokens
- A Location you play stays in front of you for the rest of the game (unless something like Krang moves it).
- **First Appearance** on a Location happens when you play it from your hand (each time it's played, if it ever returns to your hand). **[A11]**
- **Ongoing**: works on each of your turns.
- **Tokens:** at the end of your turn, leftover Power can go onto your Locations. With 10+ tokens, the **Secondary Effect** works too, on top of the Ongoing effect (both happen). **[A12, decided]** Tokens are lost if the Location leaves play. **[A13]**
- **Taser Weapons:** once played, stays in play. Every Machine you buy or gain from the Line-Up turns it a quarter turn; on every 4th one, +4 Power right away (usable that turn).

## 8. Duration
- Signature cards: when played, they go to the Duration area. At the start of your next turn their effect resolves, then they're discarded.
- Bebop/Rocksteady pairs (1980s Bebop + 1980s Rocksteady; Super Bebop + Mighty Rocksteady): when you play one, you may leave it in play (in the Duration area) instead of taking its Power now. When you later play its partner, the waiting card gives its Power plus 2, and both are discarded at the end of that turn. If you play both in the same turn, each gives +5 instead of +3.
- Jennika's ability: when her Signature card is discarded, it goes to the bottom of her deck instead.

## 9. Card rulings from the interview
- **Leonardo:** once per turn, one Ally (not a Mutanimal) he plays resolves its whole text twice (Power and effect).
- **Kitsune:** each other player discards their top card and Kitsune's player plays the non-Location ones. Alopex discards 2 instead, and Kitsune's player picks one of those two to play.
- **Pizza Party** is a Team-Up for every effect.

### Rulings made while building stage 2 (2026-12-02)
- **Party Animal** doesn't count itself, but a second Party Animal counts for the first (and the other way round).
- **Bebop/Rocksteady pairs:** a waiting card plus its partner gives +10 in total (5 + 5). If one was played this turn for +3, playing the partner gives it 2 more and the partner +5. Only a card played from your hand can be left waiting.
- **Reveal Team-Ups** (Donatello/Fugitoid, Leonardo/Jennika, Leonardo/Usagi) can't choose another of those three cards from the revealed cards, because it would reveal the same cards again forever.
- **Silent Predator:** Foes taken out of the Line-Up go to the bottom of the main deck, then the Line-Up is refilled.
- **Usagi Yojimbo** and the reveal Team-Ups play the card "not from hand": a Signature card played this way gives its Power only, and Leonardo can't play it twice.
- **Old Hob's attack** counts as avoided if you defend against it, so his cost doesn't go up that turn.
- **Rat King:** whoever defeats him turns every Character ability back on straight away.
- **Hun's First Appearance** picks the 2 cards with the game's own random numbers, so a replayed game is the same.
- **Ties** in "highest-cost" or "lowest-cost" (Karai, Leatherhead, Super Shredder) are chosen by the player.

## 10. Destroy, gain, shuffle
- **Destroy**: to the destroyed pile, out of the game. **Except Henchmen:** a destroyed Henchmen goes back to the Henchmen pile, so it can be gained again. *(Family test, 2026-12-02.)*
- **Gain**: take it for free; to discard unless the card says otherwise. If the card isn't there, nothing happens.
- **Shuffle**: only when you need to draw, reveal or look at a card and your deck is empty. Then shuffle your discard pile to form your deck.
- "Look at / reveal top cards" when the deck has too few: shuffle the discard as needed; if there still aren't enough, use what there is.

## 11. End of game and scoring
The game ends when (a) Super Shredder is defeated, (b) a new Boss is needed and there isn't one, or (c) the Line-Up can't be refilled to 5.

Score = VP on every card you own (deck, hand, discard, played area, Duration area, Locations in play) + Ch'rell's End Game bonus (+2 VP per 3 Henchmen you own, rounded down). Highest wins. Tie: most Bosses owned; still tied: shared win.

The end screen shows each player's total and a breakdown (Bosses, other cards, bonuses).
