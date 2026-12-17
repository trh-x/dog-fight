# Online play

**Status:** proposed, nothing built yet.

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

### 1. Rollback, with no network
Build it in `src/net/` as plain code with no Phaser and no WebRTC, behind a simple send/receive interface.

- Tests run two copies against each other through a fake connection with delay, jitter, loss and reordering, and check that both end up with identical states.
- Compare a checksum of confirmed states every second or so, to catch the two sides drifting apart.
- Effects must cope with replays. `FightScene` currently plays `state.events` as each tick runs, so a replayed hit would spark twice, and a wrong guess would spark for something that never happened. Sound has the same problem, which is why this comes before sound.

**Done when** the tests pass at 150 ms round trip with 5% loss, and a local two-window test feels right.

### 2. Invite links
- "Play a friend" creates a room and a link to send. Opening the link joins it.
- Both sides agree on the dogs, the random seed and the game version. Refuse to start if the versions differ, because any change to a move would make the fights drift apart.
- Show the connection quality during the match, and a clear message if the other player leaves.

**Done when** two people on different home networks can finish a match and a rematch.

### 3. Open matchmaking
A "Find a match" button that pairs whoever is waiting. Leave it until people are actually playing, because it only works if several are online at once.

## Things to handle
- **Pausing and menus.** The move list pauses the fight, and `R`, `C`, `1` and `2` restart or leave it. None of those can act on one side only.
- **Hidden tabs.** Browsers stop running the game in a background tab, so the other player would freeze. Show "waiting for opponent", then end the match after a while.
- **Clock drift.** One side will run slightly ahead. Slow it down a little rather than letting it pile up rollbacks.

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
