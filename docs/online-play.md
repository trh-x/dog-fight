# Online play

**Status:** step 1 (rollback) is built in `src/net/` and passes its tests. How it feels still needs a person to judge. Steps 2 and 3 are proposals.

Two people play over the internet, connected directly to each other. A tiny server helps them find each other and then steps out of the way. The game stays a set of static files in a folder on the site.

## Why the game is ready for it

`step(state, inputs)` in `src/sim/` is pure and deterministic: integers only, no clock, no `Math.random`. Two browsers that start from the same match settings and apply the same inputs get the same fight, so they only need to exchange button presses. An input is a bitmask that fits in one byte.

## How it works

### Playing: rollback over WebRTC
- Each browser runs the whole simulation.
- Your own input is applied after a small fixed delay (start with 2 ticks) and sent to the other player.
- If their input hasn't arrived, guess that they're still holding the same buttons and carry on.
- When the real input arrives and the guess was wrong, go back to the saved state for that tick and replay to the present.
- If the other player falls too far behind (start with 8 ticks), wait for them rather than guess further.

Inputs go over an unordered, unreliable data channel. Each message repeats the recent inputs that haven't been acknowledged, so a lost message costs nothing.

### Finding each other: a small signalling server
It passes connection details between two browsers and never sees the fight. Suggested host: a Cloudflare Worker with a Durable Object per room, so there's no machine to look after. Check the current free allowance before committing to it. Any host that can run a small always-on program would also do.

## Build order

### 1. Rollback, with no network (built)
It lives in `src/net/` as plain code with no Phaser and no WebRTC, behind a simple send/receive interface.

- Tests run two copies against each other through a fake connection with delay, jitter, loss and reordering, and check that both end up with identical states.
- The two sides compare a checksum of a confirmed state every second, to catch them drifting apart.
- Effects cope with replays through `effects.ts`: each event plays once, is taken back if it turns out not to have happened, and a K.O. waits until it's certain. Sounds should start and stop through the same two places in `FightScene`: `onEvent` and `cancelEffect`.

**Done when** the tests pass at 150 ms round trip with 5% loss (they do), and a local two-window test feels right (not yet judged).

#### Trying it
With `npm run dev` running, open these in two separate windows, side by side. Two tabs in one window won't work, because browsers pause hidden tabs.

- `/?net=1` for the one you play
- `/?net=2&bot=1` for the one that plays itself

They pretend to have a 150 ms round trip with 5% loss. Add `&lag=40` (one way, in ms), `&jitter=5`, `&loss=0`, `&p1=bulldog` or `&p2=dachshund` to change that, the same in both. Reloading either window restarts the match. This mode isn't in the built game.

The numbers to adjust are `inputDelay` (2) and `maxPrediction` (8) in `rollback.ts`. More input delay means fewer visible jumps but slower controls.

### 2. Invite links
- "Play a friend" creates a room and a link to send. Opening the link joins it.
- Both sides agree on the dogs, the random seed and the game version. Refuse to start if the versions differ, because any change to a move would make the fights drift apart.
- Show the connection quality during the match, and a clear message if the other player leaves.

**Done when** two people on different home networks can finish a match and a rematch.

### 3. Open matchmaking
A "Find a match" button that pairs whoever is waiting. Leave it until people are actually playing, because it only works if several are online at once.

## Things to handle
- **Pausing and menus.** Online, the move list no longer pauses, and `R`, `C`, `1` and `2` are ignored. Rematch and leaving still need an agreed way to work.
- **Hidden tabs.** Browsers stop running the game in a background tab, so the other player would freeze. It already shows "waiting for opponent". It still needs to end the match after a while.
- **Clock drift.** Done: whichever side is ahead slows down slightly.

## Known limits
- **Some pairs can't connect directly** because of their routers or office networks. A relay (TURN) server fixes that but can cost a little. Start without one and see how often it happens.
- **Each player can see the other's IP address.** Fine between friends, less so with strangers. Consider relaying all matchmade games.
- **Cheating is possible**, since each browser runs its own copy. Not worth solving for a friendly game.
- **Distance still matters.** The same country should feel good, opposite sides of the world won't.
- **Phones** still need touch controls first.

## To decide
- Where the signalling server lives.
- Whether a relay is worth paying for.
- Whether matchmaking needs names, and so some way of dealing with rude ones.
