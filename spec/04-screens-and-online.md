# TMNT Deck-Building — Screens, online rooms and Remote seats

## Screens
1. **Title**: game name, "Host a room", "Join a room" (4-letter code), link back to Game Night.
2. **Lobby (host)**: room code in big letters, list of joined players, "Add Remote seat" button, seat order (drag or arrows), Character method ("everyone chooses" or "deal randomly"), game length (5, 7, 9 or 11 Bosses), Start (needs 3–6 seats).
3. **Lobby (guest)**: room code, players so far, "waiting for host".
4. **Board** (each player sees their own view):
   - Top: the **Boss** (face-up card, its current cost after modifiers, a small "attack" reminder), Boss stack count, **Line-Up** (5+ cards, price shown), **Pizza Party** pile with count, main deck count, Henchmen supply count, destroyed pile (tap to view).
   - Middle: **players' strip**: each player's name, Character, turn marker, deck/hand/discard counts, Locations with token counts. Tap a player to see their discard and Locations.
   - Bottom (you): your **hand**, your **played** cards this turn, **Power** total in big numbers, your Duration cards, your Locations with tokens, buttons: "Play all basic cards" (Ninja Strike!s and plain +Power), "End turn".
   - **Log**: a short line for each thing that happens ("Raph bought Tiger Claw", "Shredder attacked: each player adds a Foe to the Line-Up").
5. **Card zoom** (works on every card: your hand, played cards, Line-Up, Boss, Pizza Party, Locations, other players' cards):
   - **Computer:** hover the mouse over a card and a big copy appears beside it, readable at full size. It goes away when the mouse moves off.
   - **Phone / tablet:** press and hold a card (about half a second) and it fills most of the screen. Let go to close it. The page must not scroll, select text or open the phone's own image menu while you're holding.
   - A quick tap (or click) still does the card's normal action (play it, buy it), so zooming never plays a card by accident.
   - The zoomed card uses the full image, so the text is as sharp as on your printed card.
6. **Choice prompts**: a panel with the card being resolved and buttons or selectable cards ("Choose a card to destroy", "Odd or even?"). Prompts always show what card is asking and allow "skip" when the card says "may".
7. **Defense prompt** (not your turn): "Shredder attacks! Use a Defense?" with your Defense cards, "Don't defend", and a 20-second countdown.
8. **End-of-turn token prompt**: "You have 3 Power left. Put it on a Location?" with +/- per Location.
9. **Game over**: scores with breakdown, winner, "Play again" (same room).

## Online rooms
- Same pattern as the other games: PeerJS, 4-letter code, 15-second join timeout with retry, empty `RELAY_SERVERS` list ready for a relay later.
- **The host's browser runs the rules** (`rules.js`). Guests send actions ("play card #12", "buy Line-Up slot 3", "defend with Smoke Bombs"), and the host checks they're legal, applies them, and sends each player their own view. A player never receives other players' hands or the order of any deck, so nobody can peek using browser tools.
- **Dropped connection / rejoin:** if a guest drops, their seat waits. Re-entering the code with the same name puts them back in the seat with everything as it was. While they're gone, their Defense prompts time out as "no" and on their turn the host can "Skip turn" or wait. **[A14]**
- **Host drop:** the game is lost if the host's browser closes (same as the other games). The host's browser keeps a save of the game so the host can reopen the room and everyone rejoins. **[A15]**

## Remote seats (Google Meet)
- The host clicks "Add Remote seat" and types a name (e.g. your son's). That seat is played from the **host's computer**.
- "Open Remote view" opens a **separate tab** showing only that player's view, which you share in Meet.
- Remote view: very big text and cards, every card in hand and in the Line-Up has a **number** (1, 2, 3...), and every button in a prompt is numbered. The Remote player calls out a number, and the host clicks it in the Remote tab (or types it).
- Numbers, not letters (letters sound alike over a call).
- Remote seats have no Defense timer; the game waits for the host to click.
- The Remote tab should be readable on a phone screen over Meet: few cards per row and the Power total always visible.
- Built in stage 5: the Remote tab is opened from the host's lobby or room bar and talks to the host's tab through a BroadcastChannel (same browser, same computer). The Remote player's hand is shown first and numbered first, then the Boss, the Line-Up and Pizza Party, then Play all and End turn; while a question is open only its choices are numbered. See the Stage 5 results in 01-overview.md.

## Card images
- Your PNGs (101 files, already 822 px wide) are saved as JPEGs: full size in `img/cards/` (about 250 KB each, only loaded for the zoom) and 300 px wide in `img/thumbs/` (about 45 KB each, for the board). The originals stay untouched in your Pictures folder. Made by `tools/shrink-images.ps1`.
- The image is the card; the game stores the card's text separately to run its rules and to show a text version in the log and for screen readers.
- Any card-image change later means re-running the shrink step.

## Look and feel
TMNT colors from your cards (green, with each card type's banner color: Ally blue, Mutanimal indigo, Foe red, Machine purple, Team-Up orange, Location teal, Boss dark red). Big Power counter. Turn changes are clearly marked with the active player's Character color.
