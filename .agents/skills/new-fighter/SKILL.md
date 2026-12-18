---
name: new-fighter
description: Add a new playable fighter (a dog breed, or a human) to the Dog Fight game, from concept through moves, drawing, throws, balance and visual checks. Use this whenever the user wants another dog, character, player, opponent or fighter, names a breed they'd like in the game ("can we have a greyhound?"), or asks to start on the humans, even if they don't say "fighter". Also use it when substantially reworking an existing fighter's move set.
---

# Add a fighter

A fighter is a data file plus some drawing code. The simulation, CPU opponent, select screen, move list and most tests pick new fighters up from the registry, so the work is mostly design and animation.

Read `src/fighters/dachshund.ts` first, then `src/sim/types.ts`, where every move option is documented. Skim the other fighters so you know what already exists.

## 1. Find the concept

If the user left the choice to you, pick and get going; they like to see it and react. Settle these before writing code:

- **A way of fighting nobody else has.** The neutral special defines the fighter, so it must differ in what it *does*, not just how it looks.
- **Moves that come from the breed.** Start from what that dog is known for doing (herding, digging, sprinting, guarding) and turn it into an attack.
- **A silhouette** you can recognise at a glance next to the others.

Check the idea against "Design taste" in `AGENTS.md` at the project root. Those points come from things the user has already rejected, so they're worth getting right first time. Throw `hold` times have been 30 to 38 ticks so far.

## 2. Write the data

Create `src/fighters/<id>.ts` and register it in `src/fighters/index.ts`. Boxes are pixels from the feet with x forwards; speeds are 1/100 pixel per tick; durations are ticks, 60 a second. Everything must be an integer, because the simulation has to stay deterministic.

All eleven moves are required. Keep the shared grammar, since players carry it from dog to dog:

| Move | Convention |
|---|---|
| `light` | Fastest. Cancels into heavy |
| `crouchLight`, `crouchHeavy` | `height: 'low'`, `crouching: true`. The heavy knocks down |
| `airLight`, `airHeavy` | `height: 'overhead'` |
| `throw`, `backThrow` | `grab: { hold, breakable: true }`, plus `back: true` |
| `special` | The signature |
| `backSpecial` | Covers distance, or whatever the fighter otherwise lacks |
| `downSpecial` | Beats jumpers |

Two rules about numbers:

- A cancel only combos if the next move's `startup` is at least 2 ticks less than this move's `hitstun`, and if it still reaches after the knockback. Give it some `advance` if it doesn't. The tests play out every cancel against every fighter, up close.
- A light must not link into itself. Keep its `hitstun` below `active + recovery + startup`. The tests mash lights in the corner to check.

Names over about 16 characters collide with the notes in the move list.

**Look for an existing option before adding a mechanic:** `advance`, `armour`, `invuln`, `rise`, `projectile`, `burrow`, `counter`, `drive`, `circle`, `punish`, `duckTicks`, and `breaks` on a projectile. `FighterDef` has `spareLife` and `thrownTicks`. If you do need a new one, add it to `MoveDef` as a general option rather than testing for a fighter's id in `src/sim/`, then:

- implement it in `step.ts` or `combat.ts`, with no Phaser, clock or `Math.random`
- teach `cpu.ts` when to use it, or the CPU will waste it and the balance figures will mislead you
- add its note to `buildMoveList` in `FightScene.ts`
- write tests for what it does and what beats it

## 3. Draw it

Drawing lives in `src/render/drawDog.ts`. Read [references/drawing.md](references/drawing.md) before starting: it explains the pose system and lists places where a new fighter silently inherits someone else's art.

At minimum: an entry in `LOOKS`, one in `ALT_COLOURS` (used when both players pick the same dog), a head, poses for the moves, and both throws.

For a human, write a separate renderer rather than bending this one. It needs the same `draw` interface and `mouth` as `DogRenderer`, and has to work as a *victim* of every dog's throws, which position people by the scruff of the neck.

### Give it a voice

Add a `bark` and a `yelp` to `VOICES` in `src/audio/sounds.ts`; a test fails without them. Swings, hits, throws and existing mechanics already have sounds. A new mechanic or throw style needs an entry in `src/audio/cues.ts`. Run `scripts/sounds.mjs` to check the levels sit with the others, and tell the user that only they can judge how it sounds.

## 4. Test and balance

```
npx tsc --noEmit && npm test
node .agents/skills/new-fighter/scripts/balance.mjs <id>
```

The balance script plays 600 CPU matches against each other fighter, which takes 15 seconds or so per pairing and is accurate to about 4 points either way. Don't judge from fewer: an exact copy of the Dachshund once "beat" him 27 to 13 by luck. Aim for 40 to 60% in the new fighter's pairings. It also shows where the damage comes from: one move much above a third means the fighter is leaning on it. If one match-up is far off from the rest, look for a height mismatch first: a crouch a few pixels too low let the cat slip under two dogs' main attacks. Otherwise, adjust health and damage before touching timing, as timing is what makes a fighter feel right. Rerun after each change, because small changes move results a lot.

These are CPU habits, not people, so say that when you report them.

Add tests for anything unique to this fighter. Existing tests already run every pairing for throws, infinites and CPU matches.

## 5. Look at it

```
node .agents/skills/new-fighter/scripts/capture.mjs <id>
```

This plays every move through the real game and prints paths to contact sheets. View all of them, including `select.png`. `--only special,throw` redoes a few moves, `--boxes` overlays hitboxes, and `--foe <id>` changes the opponent. It builds its own copy, so leave any dev server the user has running alone.

Check for:

- each move reading clearly at its third frame, with the art roughly matching the hitbox
- faces visible during throws, since that's where the comedy is
- paws on the ground, heads attached, nobody drawn on top of a prop they should be behind
- this fighter looking right as the victim of everyone else's throws
- the select card fitting

Expect to go round this two or three times. First attempts usually have something hidden or muddled.

## 6. Finish

- Add a column to the moves table in `README.md`, and update the list of dogs at the top.
- Run `npm test` and `npm run build`, then commit.
- Tell the user who the fighter is, how they play and what beats them, with the balance figures. Say which move is most likely to need tuning. You've only seen still frames, so be clear that speed and feel are theirs to judge.
