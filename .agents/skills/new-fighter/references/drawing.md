# Drawing a fighter

Dogs are circles, ellipses and thick outlined lines. A `Look` gives proportions and colours, and a `Pose` gives joint targets for one moment. `poseFor` picks the targets from the fighter's state, and `DogRenderer` eases towards them, so you only set key poses and the motion in between is free.

## Coordinates

- Feet are at (0, 0). x is forwards, whichever way the dog faces.
- Pose heights (`handFY`, `footBY`, `headY`...) are **up**. Inside the drawing functions, canvas y is **down**.
- `F` is the limb nearest the camera and `B` the far one. Limbs stretch to reach their target, so a paw can go anywhere.
- `rot` tips the whole body about its middle and lowers it to the ground as it goes. Positive is forwards, negative is onto the back.
- While tipped forwards by about 1.5 the axes have turned: **+x now points down and height points forwards**. That's why `allFours` gives the paws a positive x. `headRot` turns the head back to look ahead.
- `sink` lowers the body, `lean` shifts the shoulders, `stretch` lengthens the torso.

## What a new dog inherits by accident

`Look.face` chooses the head, and some code uses it as shorthand for a particular dog. Adding a new `face` value is usually right. Then check each of these:

| Where | What happens |
|---|---|
| No entry in `LOOKS` | Drawn as a Cockapoo, with no error |
| Head choice at the end of `drawDog` | Any face that isn't `curly`, `long` or `collie` gets the Bulldog's head |
| Tail and body in `drawDog` | Same fallback: a stubby tail and a round body |
| `spinning` in `DogRenderer.draw` | Any `curly` dog's `special` becomes the Cockapoo's whirling ball |
| `case 'attack'` in `poseFor` | A generic paw swipe, which is fine for simple attacks. The `long` block shows how to override per move |
| `throwStyle` | No entry in `THROW_STYLES` gives a plain shove and overhead toss. Any **unbreakable** grab is drawn as the Bulldog's rubber chicken |
| `drawEffects` in `FightScene.ts` | Every projectile is drawn as a tennis ball. The bark rings are tied to the Bulldog by id |
| Ball in the mouth | Only `curlyHead` draws it |
| `muzzle` in `Look` | Set it for a long snout, or things held in the mouth will float inside the head |

## Throws

The simulation only knows that someone is held for `hold` ticks and then launched. The choreography is all drawing:

1. Add a name to `ThrowStyle` and an entry to `THROW_STYLES`.
2. Pose the thrower in `poseFor` under `case 'throw'`.
3. Place the victim in `placeVictim` in `src/render/throws.ts`: position, angle, facing, squash and, if needed, a `pose` override. `mouth` is where the thrower's teeth are.
4. Use `drawOffset` if the thrower itself moves, as in Sit!, or turns round or goes behind the victim, as in Round Up
5. Put one-off effects (thuds, dust, popup words) in `throwEffects` in `FightScene.ts`, and draw props in `drawEffects`.

Things that make throws work:

- Keep the victim in front for the first 10 ticks. A breakable throw can be broken until then, and both dogs snap back to their real positions.
- End near where the simulation will launch them, or they visibly jump: the victim's own x for a forward throw, `BACK_THROW_X` behind for a back throw, both at a height of about 60.
- Turn the victim's face outwards if the thrower's head would cover it.
- Squash is funny, and also lets a big dog fit under a small one.
- Name the beats as constants, like `SIT` and `SLAM`, so the pose, the victim and the effects stay in step.

## Dogs are drawn in this order

Shadows, the fighter being hit, the attacker, then effects and props, then the HUD. Anything in `fx` is in front of both dogs. To go behind them, draw into `shadows`.
