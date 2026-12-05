# TMNT Deck-Building — Spec overview

**Status:** DRAFT 2 for review, 2026-12-02 (all open questions answered). Nothing gets built until you approve this spec.

## Spec files
| File | What's in it |
|---|---|
| 01-overview.md | This file: what we're building, what's in and out, and the build plan |
| 02-rules.md | The rules exactly as the game will enforce them, including every decision from the interview |
| 03-cards.md | Every card transcribed from your images: cost, VP, copies, text |
| 04-screens-and-online.md | What each screen shows, how online rooms and Remote seats work |
| 05-open-questions.md | The smaller questions and your answers |

## What we're building
An online version of your TMNT deck-building game (built on the DC Comics deck-builder rules) for Game Night at `brodiegames.netlify.app/tmnt-deck-building/`.

- **3–6 players**, each on their own device in an **online room** (4-letter code, PeerJS, like the other games).
- **Remote seats** so your son can play over Google Meet by calling out numbers.
- **Your card images** are the cards (shrunk to web size). The game also stores each card's text and numbers so it can enforce rules.
- **Hybrid rules engine:** the game handles the core automatically (Power, buying, drawing, shuffling, Line-Up, Boss order and attacks, Duration, Locations and tokens, scoring) and each card's effect where possible. When a card needs a choice ("destroy a card", "pick Dogpound or Fishface"), the player gets buttons.

## Not in version 1
- Same-device pass-the-device play
- Computer players (bots)
- Teaching mode
- Rulebook variants (Two Characters per player, Team game, On Patrol)

Any of these can be added later; the variants are planned for after version 1. The rules code will be written so bots and same-device play can plug in without a rewrite.

## Interview decisions (2026-12-02)
| Topic | Decision |
|---|---|
| Rules enforcement | Hybrid: automate the core plus simple effects, with prompts for choices |
| Play modes | Online rooms + Remote seats (Meet) |
| Players | 3–6 |
| Card art | Your PNGs, shrunk for the web |
| 6 players | Everyone starts with 6 Ninja Strike! (the digital game makes as many as needed) |
| Boss order | Old Hob first, Super Shredder last, the 9 in between sorted by cost; Bosses with the same cost are shuffled each game |
| Tokens | Leftover Power at the end of your turn can go onto your Locations as tokens; at 10 tokens a Location's Secondary Effect also works |
| Henchmen | A supply pile (36 minus the ones in starting decks). When it's empty, nobody gains more |
| Defense vs Boss attacks | Defense can avoid **every** Boss attack, including cost and "can't be defeated unless" rules, for that player's turn |
| Unused Power (Jennika's Agile Strike) | Power put onto tokens counts as spent |
| Channel 6 News Station | A one-time 2 extra Line-Up cards; empty spaces still refill only to 5 |
| "Splinter" on Boss cards | Only the Splinter Ally card |
| Taser Weapons | Stays in play once played; every 4th Machine you get from the Line-Up gives +4 Power right away |
| Donatello/Fugitoid | 1 copy, newer image |
| Tiebreaker | Most Bosses, then a shared win |
| Remote seat | A separate tab for the Remote player, shared in Meet; the host clicks the numbers they call out |
| Waiting for Defense | Only players holding a Defense card are asked, all at once, with a 20-second timer (no timer for Remote seats) |
| Kitsune vs Alopex | Alopex discards 2 cards, and the Kitsune player picks one of them to play |
| Pizza Party | Is a Team-Up on purpose |
| Short game | The host picks 5, 7, 9 or 11 Bosses (Old Hob and Super Shredder always in) |
| Card typos | You'll fix the images and re-export them before the art stage |
| Characters | The host picks "everyone chooses" or "deal randomly" |
| Secondary Effects | At 10 tokens they work as well as the Ongoing effect |
| Two-type cards (Metalhead etc.) | Count as both types |
| Leonardo | His doubled Ally does its whole card twice |
| Alopex's dodge | Start-of-turn Boss attack only |
| Shredder's Ally penalty | Simple rule: +1 cost per Ally that gave 2+ Power |
| Spec location | `Code\tmnt-deck-building\spec\` |
| Name | TMNT Deck-Building (folder and repo `tmnt-deck-building`) |

## Build plan (staged, because we don't know yet whether it will work)
Each stage ends with something you can try, and you decide whether to go on.

1. **Rules core, text cards, one browser.** `rules.js` plus browser tests: setup, turns, buying, Line-Up, Boss stack, end of game and scoring, with Ninja Strike!, Henchmen, Pizza Party and plain "+Power" cards only. Proves the turn loop works. *Go / no-go point.*
2. **All card effects.** Add every card in 03-cards.md, one group at a time (Machines, Allies, Mutanimals, Foes, Team-Ups, Locations, Signatures, Characters, Bosses). Each card gets at least one test. Played locally with a debug screen that controls every seat.
3. **Real screens and card art.** Board layout, hand, prompts, and card zoom (hover on a computer, press and hold on a phone), with the images shrunk and added.
4. **Online rooms.** Host runs the rules, the others send actions. Defense timer, reconnecting after a dropped connection.
5. **Remote seats.** The separate numbered tab for Meet.
6. **Game Night.** Netlify site, Game Night entry, test with the family.

Biggest risks: (a) about 100 unusual card effects, each a possible bug, handled by testing every card in stage 2; (b) long online games where someone's connection drops, handled by rejoining in stage 4; (c) six players makes each turn long, so the screen must show clearly whose turn it is and what happened.

## Code layout (same as your other games)
Plain HTML/CSS/JS, no build step: `index.html`, `style.css`, `cards.js` (card data), `rules.js` (pure rules, no screens), `game.js` (screens), `online.js` (PeerJS rooms), `img/cards/` (shrunk images), `tests/tests.html`. No `bots.js` in version 1.

## Stage 1 results (2026-12-02)
Built: `cards.js` (all card data), `rules.js` (turn loop), `tests/tests.html` (39 checks, all passing), and a test table at `index.html` to play every seat from one screen. Cards give only their plain Power; no effects yet.

Simulated games, with a simple player that plays everything and buys the most expensive card it can, 100 games each:

| Players | Full game (11 Bosses) ended by | Rounds | Bosses beaten |
|---|---|---|---|
| 3 | Line-Up ran out 83%, Super Shredder 17% | 32 | 9.1 |
| 4 | Line-Up ran out 93% | 26 | 8.4 |
| 5 | Line-Up ran out 99% | 22 | 7.7 |
| 6 | Line-Up ran out 100% | 19 | 6.9 |

**What this means:** with more players, the 113-card main deck runs out before the Bosses are beaten, so most games end on the Line-Up rule and Super Shredder is rarely reached. This is with plain Power only. Card effects (drawing, destroying Henchmen) should make decks stronger and beat Bosses faster, while Boss attacks slow players down. We'll re-run this after stage 2. If it still holds, options are fewer Bosses at higher player counts (the short game) or a different end-of-game rule.

## Stage 2 results (2026-12-02)
Built: `effects.js` (every card, Boss, Defense, Signature and Location effect), a question system in `rules.js` (a card that needs a decision pauses the game until that player answers; Defense questions go to every player at once), and a test table that shows each question in a yellow box and lets you answer for any seat. `tests/tests.html` now has 153 checks, all passing: at least one per card, every Boss attack and First Appearance, every Defense card, every Signature and every Character ability, plus 300 whole simulated games.

Bugs found by the tests and fixed: Party Animal ignored a second Party Animal, and a reveal Team-Up could loop forever by revealing another reveal Team-Up.

Simulated again with the same simple player, now using every card effect, 100 games each:

| Players | 11 Bosses: ended by | Rounds | Bosses beaten (of 11) | 9 Bosses: ended by | 7 Bosses: ended by |
|---|---|---|---|---|---|
| 3 | Super Shredder 52%, Line-Up 48% | 29 | 10.3 | Super Shredder 61% | Super Shredder 60% |
| 4 | Line-Up 65%, Super Shredder 35% | 25 | 10.1 | Super Shredder 44% | Super Shredder 52% |
| 5 | Line-Up 87%, Super Shredder 13% | 22 | 9.8 | Super Shredder 30% | Super Shredder 32% |
| 6 | Line-Up 87%, Super Shredder 13% | 19 | 9.7 | Super Shredder 26% | Super Shredder 30% |

**What this means:** card effects made a big difference. At 6 players about 10 of 11 Bosses are beaten now (it was 7 in stage 1), so when the Line-Up runs out it is usually during the last Boss or two, often Super Shredder, who needs 12 Power and a card destroyed. The simple player buys badly (always the most expensive card), so real players should do better. Worth watching when the family plays, but no rule change is needed yet.

## Stage 3 results (2026-12-02)
Built:
- **Card images:** `tools/shrink-images.ps1` turns your PNGs into `img/cards/` (full size, 822 px, for the zoom, about 250 KB each) and `img/thumbs/` (300 px, for the board, about 45 KB each, 4.4 MB in all). `tools/image-list.txt` says which file belongs to which card. Re-run the script after changing any card picture.
- **Game screen** (`index.html`, `game.js`, `style.css`): title screen with a link back to Game Night, a test-game setup (3–6 players, pick or random Characters, 5/7/9/11 Bosses), and the board: Boss with its current cost, attack status and why it can't be beaten yet; the Line-Up and Pizza Party with Buy buttons; a strip of players (tap one to see their discard pile and cards in play); your Character card, Power, hand, played cards, waiting Duration cards and Locations with tokens; a log; the destroyed pile. Questions slide up from the bottom with the asking card shown and the choices as card pictures (red for Defense). Ending your turn with Power left and a Location asks how many tokens to add. Game over shows the scores.
- **Card zoom** (`zoom.js`): hover on a computer, press and hold about half a second on a phone. A quick tap still plays the card or answers the question; a hold never does.
- **Phone layout:** card rows scroll sideways, and a bar fixed to the bottom shows your Power and End turn.
- The screen only reads `TMNT.viewFor(state, seat)` and sends actions, so stage 4 can move the rules to the host without changing it. For now a seat bar at the top follows whoever has to act, or shows any seat you pick.
- The old test table moved to `debug.html`.

Checked: a whole 3-player game played to the end through the phone layout with no errors; hover zoom, hold zoom and quick taps tested; 153 rules checks still pass; every card has both pictures.

Buying is done with the Buy button under each Line-Up card rather than by tapping the card, so a mis-tap can't spend your Power.

## Stage 4 results (2026-12-02)
Built (`online.js`, the online part of `game.js`):
- **Title screen:** Host a room, Join a room, Test game. An invite link (`?join=CODE`) opens the Join screen with the code filled in.
- **Host lobby:** big room code, invite link with Copy, players in turn order (move up/down, remove), Characters "Everyone chooses" (each player picks on their own screen; taken ones are greyed out; anyone left on Random is dealt one) or "Deal randomly", game length 5/7/9/11 Bosses, Start when 3–6 players are connected.
- **Host runs the rules:** guests send actions; the host checks them and sends each player only their own view, so no one can see other hands or deck order.
- **Defense timer:** 20 seconds, counting down on the question; anyone who hasn't answered doesn't defend.
- **Dropped players:** each guest checks in every 3 seconds; after 10 seconds of silence they show as 📴. If the game is waiting on them, the host gets **Skip for them** (their questions get the smallest answer and their turn ends). They come back by joining again with the same name (any capitals), or with the **Rejoin** button.
- **Host save:** the host's browser saves the game between moves. If the host's browser closes, the title screen offers **Reopen it**; the room opens with the same code when it can, and everyone rejoins by name. (Anything done in the middle of a card's question since the last save is lost.)
- Phones buzz and the tab title shows "● Your move" when it's your turn or a question is waiting.
- Game over goes to every player; the host's **Play again** takes everyone back to the lobby.

Tested with four browser tabs (host plus three guests): joining, picking Characters, several rounds played by all four at once, the 20-second timer answering for a player who never responded, a guest's tab closing (shown as dropped, Skip for them, rejoining by name), the host's tab reloading mid-game (Reopen it with the same code, everyone rejoined), game over and Play again. 153 rules checks still pass.

Not tested yet: real phones on different networks. Some home networks block direct connections; if a family member can't join from outside the house, a relay server can be added to `RELAY_SERVERS` in `online.js`.

## Stage 5 results (2026-12-02)
Built (Remote seats in `game.js`, styles in `style.css`):
- **Lobby (host):** type a name and tap **📺 Add Remote seat**. The seat shows as 📺 in the player list; the host picks its Character, moves it in the turn order, or removes it like any other seat. **📺 Open screen** opens that player's screen in a new tab (also on the board's room bar during the game).
- **Remote screen tab:** shows only that player's view, talks to the host's tab on the same computer (no internet needed between them), and is meant to be shared in Google Meet. Its tab title is "📺 Name's screen" so it's easy to pick in Meet.
  - Their own hand is shown first, then the Boss and the Line-Up, all wrapping onto new rows so nothing hides off the side.
  - Every card they can call out has a big yellow **number under it**: hand 1, 2, 3…, then the Boss, then the Line-Up cards and Pizza Party, then **Play all basic cards** and **End turn**. When a question comes up, only its choices are numbered (1, 2, 3…), and the same for the tokens box.
  - The host clicks the number, or types it on the keyboard (two-digit numbers: type both digits quickly, or type and press Enter).
  - Power is always shown in a bar at the bottom.
  - Hovering a card still shows it big, so the host can show the Remote player a card up close.
- **No Defense timer for Remote seats:** the game waits for the host to answer for them. The host's own tab says "Answer for Ben on their 📺 screen" while it waits.
- Remote seats are saved with the host's game, so **Reopen it** brings them back; an open Remote tab picks the game up again by itself, and reloading a Remote tab also reconnects. Closing the room shows "The host closed the room" on the Remote tab.
- Players who join online can't take over a Remote seat by using the same name.

Tested with browser tabs: the host plus two Remote seats played 23 rounds to game over with automatic clickers. Also checked: typing a number plays that card, a real Defense question (Krang) on a Remote seat waited over 20 seconds without timing out and was then answered by clicking number 1, the host reloaded and reopened with both Remote tabs following, game over and Play again showed on the Remote tabs, and closing the room. No console errors.

Not tested yet: the **📺 Open screen** button itself in a normal browser (the test browser opened the tabs by address instead; a pop-up blocker may ask once), and sharing the tab in a real Meet call.

## Stage 6 results (2026-12-02)
- The game has its own Netlify site, **brodiegames-tmnt-deck-building**, which redeploys by itself whenever `main` is pushed. Checked on the site: the test game starts, every card picture loads, online play (PeerJS) loads, no console errors.
- Checked that the game works from a sub-address (as `/tmnt-deck-building/`), since Game Night shows it at **brodiegames.netlify.app/tmnt-deck-building/**. All files use relative paths; invite links and Remote screen links are built from the page's own address.
- Game Night card added in `game-night/games.js`: 🐢 TMNT Deck-Building, 3–6 players.
- Still to do: the family test (a real game with separate phones, and the Remote seat over Google Meet).

## After the first family test (2026-12-02)
Changes asked for after playing:
- **Boss attack pop-up:** at the start of your turn, a Boss with a real Attack (Hun, Baxter Stockman, Leatherhead, The Rat King, Bebop & Rocksteady) shows a pop-up saying what the Attack is and what happened to you, or that you avoided it. Bosses whose "Attack" is only a rule about defeating them or a cost (Old Hob, Shredder, Krang, Super Shredder, Evil Metalhead, Karai) don't.
- **Power breakdown:** hover the Power number (computer), or tap or press and hold it (phone), to see a list of where the Power came from, what was spent, and what's left.
- **Undo** (see 02-rules §6b).
- Rule fixes: destroyed Henchmen return to the Henchmen pile; Hun counts only other players; Shredder's First Appearance can't put a Boss in the Line-Up; Super Shredder hint and Play all keeps 2+ cost cards.
- **Hard-to-tap buttons on phones:** the answer buttons now sit higher above the bottom edge (on iPhones a tap near the bottom can open Safari's toolbar instead) and are bigger, and buttons react to the first tap.
- The "Powered by Netlify" badge in the bottom corner is added by Netlify on free sites, not by the game.

## Changes on 2026-12-04
- **New Signature cards:** Raph's Reckless Charge now gives +2 Power only if he bought or gained a Foe last turn (nothing otherwise). Jennika's Agile Strike may destroy any cards (not just Henchmen), 1 per unused Power, minimum 1. New pictures made from the updated card images.
- **Jennika's Combat Flow:** a two-type card counts as both types, except Ally - Mutanimal, which counts only as a Mutanimal.
- **Signature fix:** Jennika's Signature now goes to the bottom of her deck even when Chrome Dome, Kitsune, Mutagen Man or Dogpound/Fishface discard it.
- **First Appearance pop-up:** when a new Boss appears, everyone gets a pop-up with its First Appearance Attack and what happened to each player (or who avoided it). It comes before the start-of-turn Attack pop-up.
- **Play on one device** (was "Test game"): pass one phone, tablet or computer around. By default each player's cards stay hidden behind a "Pass to …" screen until that player taps; it also appears when another player has to answer a question (like a Defense). Turning that off shows every seat, for testing.
- **Card zoom:** the long press on phones no longer brings up the Copy menu the second time; hovering on a computer now also works on laptops with a touch screen.
