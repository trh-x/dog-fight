# Dog Fight

A 2D fighting game set in a dogs' park, which other animals have started to invade. Prototype with four dogs (Cockapoo, Bulldog, Dachshund and Border Collie), a Tabby Cat, and placeholder art.

```
npm install
npm run dev      # play at the address it prints
npm test         # simulation tests
npm run build    # type-check and build to dist/
```

## Deploying

Run `npm run build`, then upload the contents of `dist/` to any folder on a static host. Paths are relative, so the folder name doesn't matter. Delete the folder's old `assets/` first, because file names change with each build.

## Controls

| | Move / jump / crouch | Light / heavy / special |
|---|---|---|
| P1 | WASD | F / G / H |
| P2 | Arrows | J / K / L |

Double-tap left or right to dash. Gamepads: A jumps, X / Y / B are light / heavy / special, RB throws.
`M` move list (pauses), On the select screen, move left and right and press an attack button to choose. Against the CPU, up and down set the difficulty: easy, normal or hard. In CPU vs CPU, P1 picks both dogs and the CPU plays both, starting a new match after each one ends.
`V` sound on or off, `C` choose fighters, `1` vs CPU, `2` two players, `3` CPU vs CPU, `R` rematch, `` ` `` show hitboxes.

## Moves

| Input | Cockapoo | Bulldog | Dachshund | Border Collie | Tabby Cat |
|---|---|---|---|---|---|
| Light | Paw Jab | Jowl Slap | Nose Boop | Shake Paw | Bap |
| Heavy | Walkies Kick | Big Haymaker | Timber! | High Five | Claws Out (punishes) |
| Down + light | Ankle Nip (low) | Toe Stomp (low) | Ankle Biter (low) | Heel Nip (low) | Toe Beans (low) |
| Down + heavy | Tail Sweep (low, knocks down) | Log Roll (low, knocks down) | Trip Hazard (low, knocks down) | Belly Crawl (low, knocks down) | Underfoot (low, knocks down) |
| Jump, light | Paw Swat (overhead) | Drop Elbow (overhead) | Ear Flap (overhead) | Hurdle (overhead) | Mid-air Bap (overhead) |
| Jump, heavy | Flying Fluff (overhead) | Belly Flop (overhead) | Sausage Drop (overhead) | Dock Dive (overhead) | Bunny Kick (overhead, punishes) |
| Light + heavy together | Chew Toy (throw) | Tug of War (throw) | Blanket Burrito (throw) | Round Up (throw) | Belly Trap (throw) |
| Back + light + heavy | Dig It (throws behind) | Sit! (throws behind) | Sausage Slide (throws behind) | Tail Spin (throws behind) | Scratching Post (throws behind) |
| Special | Curly Whirl (knocks down) | Squeaky Toy Slam (long-range grab, can't be broken) | Play Dead (counter: bites back if you hit him, loses to throws) | The Eye (long-range stare that herds them away; duck or jump it) | Pounce (long leap, punishes) |
| Back + special | Tennis Ball (projectile) | Bull Rush (absorbs one hit) | Burrow (tunnels to the opponent) | Come By (runs round and strikes from behind) | Cover It Up (turf scraped back at them, low) |
| Down + special | Sky Scamper (invincible start) | Big Bark (hits jumpers) | Full Stretch (hits jumpers) | Backflip (hits jumpers) | Hissy Fit (hits jumpers on both sides) |

Hold away to block. Lows must be blocked crouching and overheads standing; anything else can be blocked either way.

Throws only work up close and beat blocking. To break one, press throw as you are grabbed. `T` (P1) and `I` (P2) are one-key throws. You can't throw someone who is jumping or stunned, and any strike beats a throw.

The Border Collie's Come By hits from the far side, so hold towards where she started to block it. Anyone she herds into the edge of the stage is penned in: extra damage and a knockdown.

The Tabby Cat's moves marked "punishes" do extra damage to someone still recovering from an attack or a landing. Once a match she gets back up from a knockout (the heart by her health bar shows it's still there), and she lands on her feet when thrown.

Combos: light > heavy > special (Cockapoo, Border Collie and Tabby Cat), light > heavy > down + special (Cockapoo and Dachshund), down + light > down + heavy (everyone).

## How it fits together

- `src/sim/`: the whole game as a pure function, `step(state, inputs)`. 60 ticks a second, integers only, no Phaser, no clock, no `Math.random`. Keep it that way: it makes fights testable and lets online play rewind and replay them.
- `src/net/`: rollback for online play, with no real network yet. See [docs/online-play.md](docs/online-play.md).
- `src/fighters/`: one data file per fighter.
- `src/scenes/`, `src/render/`: draw the state. They never change it.
- `src/audio/`: makes every sound in code, so there are no audio files. `sounds.ts` is the catalogue and `cues.ts` decides what plays when. With `npm run dev` running, `/sounds.html` plays each one by itself.

## Adding a fighter

1. Copy a file in `src/fighters/`, edit it, and register it in `src/fighters/index.ts`. Box sizes are in pixels from the feet, speeds are in 1/100 pixel per tick, and durations are in ticks.
2. Add a look to `LOOKS` (and `ALT_COLOURS`, and `THROW_STYLES` for custom throws) in `src/render/drawDog.ts`. Humans will want their own renderer.
3. It appears on the select screen by itself.
4. Run `npm test`, which checks every fighter's data, including that its cancels really combo.
