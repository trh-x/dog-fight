# Dog Fight

A 2D fighting game set in a dogs' park, where other animals have started to turn up. See [README.md](README.md) for how to run it, the controls, the moves and how the code fits together, and [TODO.md](TODO.md) for loose ends.

## Code

- `src/sim/` is a pure, deterministic function of state and inputs: integers only, and no Phaser, clock or `Math.random`. That's what makes fights testable and lets online play rewind and replay them.
- Online, a tick can be replayed or turn out never to have happened. Start effects (and sounds) from `onEvent` in `FightScene`, and stop them in `cancelEffect`.
- `src/scenes/` and `src/render/` draw the state and never change it.
- Sounds follow events, so if the simulation knows something happened, give it a `GameEvent`. Only beats that are purely acted out, like the bonks of the rubber chicken, go by the frame (`beatSounds` in `src/audio/cues.ts`).
- Fighters are data. Give a new mechanic its own option in `MoveDef` rather than checking for a fighter's id in the simulation.

## Design taste

These come from the user's reactions, and apply to changing a move as much as adding one.

- **Animals fight like themselves.** Throws use mouths, back legs and body weight, not arms. Arm grabs are being saved for humans.
- **Every fighter plays differently.** Specials must differ in what they do, not just how they look. A rolling charge was dropped for being too close to the Cockapoo's whirl.
- **Names are promises.** A "Squeaky Toy Slam" with no toy in it felt wrong. Show what the name says.
- **Props are dog toys or dog things, with a believable source.** A ball that appeared in the mouth looked regurgitated. Picking it up off the grass fixed it.
- **Animation must not cost the player.** Don't lengthen startup or recovery to fit in a flourish. A throw's `hold` is the exception, because neither dog can be hit during it.
- **Keep a fighter's moves in proportion.** The cat's Hissy Fit was underwhelming as a small pose change, then too extreme at nearly twice her size with waves and screen shake. A strong pose at close to normal size was the answer.
- **Keep fast motion where the fight is.** Something streaking past behind a character was distracting and got removed.

## Checking your work

- `npm test` and `npm run build` (which also type-checks).
- **Anything visual:** `node .agents/skills/new-fighter/scripts/capture.mjs <fighter>` makes contact sheets of every move. Look at them. They're still frames, so speed and feel are for the user to judge.
- **Anything that affects balance:** `node .agents/skills/new-fighter/scripts/balance.mjs` plays 600 CPU matches per pairing. Fewer is misleading. Check every pairing, because helping a fighter in one match-up can break another, and aim for 40 to 60%. It shows how the CPU plays, not people.
- **Anything audible:** `node .agents/skills/new-fighter/scripts/sounds.mjs` measures every sound, to catch silence, clipping and one being far louder than the rest. How they sound is for the user to judge, at `/sounds.html`.
- The user often has a dev server running. Leave it alone; Vite refuses to start a second one for the same project, and the capture script doesn't need one.

## Working here

- Commit finished work without asking, once the tests pass. Ask before pushing.
- `.claude` is a symlink to `.agents`. Edit files under `.agents`.
