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

Hold away from your opponent to block. Double-tap left or right to dash.
Gamepads: A jumps, X / Y / B are light / heavy / special.

`1` vs CPU, `2` two players, `R` rematch, `` ` `` show hitboxes.

- **Cockapoo:** light > heavy > special is a combo if you press each as the last one lands. Can crouch under the Bulldog's light.
- **Bulldog:** the special is a grab that beats blocking. Jump or back-dash to avoid it.

## How it fits together

- `src/sim/`: the whole game as a pure function, `step(state, inputs)`. 60 ticks a second, integers only, no Phaser, no clock, no `Math.random`. Keep it that way: it makes fights testable and leaves room for rollback netcode.
- `src/fighters/`: one data file per fighter.
- `src/scenes/`, `src/render/`: draw the state. They never change it.

## Adding a fighter

1. Copy a file in `src/fighters/`, edit it, and register it in `src/fighters/index.ts`. Box sizes are in pixels from the feet, speeds are in 1/100 pixel per tick, and durations are in ticks.
2. Add a look to `LOOKS` in `src/render/drawDog.ts`. Humans will want their own renderer.
3. Pick it in `newMatch` in `src/scenes/FightScene.ts` (there is no character select yet).
4. Run `npm test`, which checks every fighter's data, including that its cancels really combo.
