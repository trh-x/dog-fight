# Dog Fight

A 2D fighting game where the fighters are dogs. Prototype: Cockapoo vs Bulldog, with placeholder art.

```
npm install
npm run dev      # play at the address it prints
npm test         # simulation tests
npm run build    # type-check and build to dist/
```

## Controls

| | Move / jump / crouch | Light / heavy / special |
|---|---|---|
| P1 | WASD | F / G / H |
| P2 | Arrows | J / K / L |

Double-tap left or right to dash. Gamepads: A jumps, X / Y / B are light / heavy / special, RB throws.
`M` move list (pauses), `C` swap dogs (restarts the match), `1` vs CPU, `2` two players, `R` rematch, `` ` `` show hitboxes.

## Moves

| Input | Cockapoo | Bulldog |
|---|---|---|
| Light | Paw Jab | Jowl Slap |
| Heavy | Walkies Kick | Big Haymaker |
| Down + light | Ankle Nip (low) | Toe Stomp (low) |
| Down + heavy | Tail Sweep (low, knocks down) | Log Roll (low, knocks down) |
| Jump, light | Paw Swat (overhead) | Drop Elbow (overhead) |
| Jump, heavy | Flying Fluff (overhead) | Belly Flop (overhead) |
| Light + heavy together | Chew Toy (throw) | Tug of War (throw) |
| Back + light + heavy | Dig It (throws behind) | Sit! (throws behind) |
| Special | Curly Whirl (knocks down) | Squeaky Toy Slam (long-range grab, can't be broken) |
| Back + special | Tennis Ball (projectile) | Bull Rush (absorbs one hit) |
| Down + special | Sky Scamper (invincible start) | Big Bark (hits jumpers) |

Hold away to block. Lows must be blocked crouching and overheads standing; anything else can be blocked either way.

Throws only work up close and beat blocking. To break one, press throw as you are grabbed. `T` (P1) and `I` (P2) are one-key throws. You can't throw someone who is jumping or stunned, and any strike beats a throw.

Combos: light > heavy > special (Cockapoo), down + light > down + heavy (both).

## How it fits together

- `src/sim/`: the whole game as a pure function, `step(state, inputs)`. 60 ticks a second, integers only, no Phaser, no clock, no `Math.random`. Keep it that way: it makes fights testable and leaves room for rollback netcode.
- `src/fighters/`: one data file per fighter.
- `src/scenes/`, `src/render/`: draw the state. They never change it.

## Adding a fighter

1. Copy a file in `src/fighters/`, edit it, and register it in `src/fighters/index.ts`. Box sizes are in pixels from the feet, speeds are in 1/100 pixel per tick, and durations are in ticks.
2. Add a look to `LOOKS` in `src/render/drawDog.ts`. Humans will want their own renderer.
3. Add it to `picks` in `src/scenes/FightScene.ts` (there is no character select yet).
4. Run `npm test`, which checks every fighter's data, including that its cancels really combo.
