# Fighter ideas

The story: the dogs' park is being invaded, first by other animals and then by something that has escaped from the zoo.

These are starting points, not decisions. The user chose the animals (cat and squirrel first, lion and rhino as bosses) and the dog breeds. The moves are suggestions. The `new-fighter` skill covers how to build one.

**Order:** cat, squirrel, ladder mode, rhino, lion. More dogs and humans after that, if wanted.

**How many:** six playable fighters make 15 pairings to balance, and eight make 28. Stop at about eight and pick the funniest, which probably means not building every dog below. Bosses don't count, because only the CPU plays them.

**Which animals:** playable ones should be animals you'd meet in a park or garden. A goose, fox, hedgehog or raccoon would fit. Save anything bigger for a boss.

## Park animals

### 1. Cat

Aloof, and punishes mistakes.

- **Nine Lives:** the first knockout each match doesn't count. She gets back up with a sliver of health.
- **Knock It Off:** casually paws a mug off a ledge at you.
- **Always lands on her feet:** recovers from throws faster than anyone.
- **Weakness:** low health, and little damage unless you've made a mistake.

### 2. Squirrel

An infuriating pest who's hard to pin down.

- **Signature, Stash:** buries acorns around the stage, then digs them up to throw or leaves them to trip people. Nobody else sets traps.
- **Up a Tree:** scampers up the edge of the stage and leaps off. No one uses the walls yet.
- **Glide:** floats on his tail, so you can't tell when he'll land.
- **Weakness:** tiny reach, and one good hit hurts.

He needs the most new machinery, and has the same size problem as the Chihuahua below.

## Ladder mode

A run of CPU fights that get harder, with a boss at the end. Worth having even before there are bosses.

## Bosses

Played only by the CPU, so they can be unfair as long as you can learn to beat them. They need:

- Their own attack patterns, with a clear warning before each big hit, rather than the CPU that everyone shares
- Room for their size. A rhino might be twice as wide as the Bulldog
- Probably not being throwable, since throws haul the victim about

### 1. Rhino

A wall of muscle. First, because he's mostly one big, readable charge.

- Shrugs off light hits and charges the full width of the stage.
- **How to beat him:** he can't stop. Jump the charge and he gets his horn stuck in the fence, leaving him wide open.

### 2. Lion

The final boss, vain and lazy.

- Spends round one lying down, swatting without getting up. In round two he stands.
- His roar pushes you across the stage and can't be blocked, only ducked.
- **How to beat him:** he stops to admire his mane after a big hit.

## More dogs

### Greyhound

Very fast and fragile. The one left from the original line-up. No moves worked out yet.

### Great Dane

Fights at long range with his long legs, and is awkward up close. Big and grabby is already the Bulldog.

- **Signature, the Lean:** Danes lean on people, so he slumps on you and slides you towards the edge. To differ from the Collie's herding, it's a slow, close-range shove that works through blocking.
- **Second special, Lap Dog:** he thinks he's small, so he leaps up and sits on you.
- **Weakness:** a huge target, and slow to recover.

Before the Chihuahua because he should need less new machinery, and she then has her ideal opponent waiting.

Check that he can still be jumped over, and that he fits the select card.

### Chihuahua

Tiny, furious and hard to get rid of, with terrible reach. Fast and fragile is the Greyhound's job.

- **Signature, latching on:** she hangs off you by her teeth, nibbling until you shake her off. No other dog does damage over time.
- **Second special, trembling:** a charge-up. The longer she shakes, the bigger the explosion.
- **Weakness:** she has to get in close, and one good hit hurts.

Her size is the hard part:

- The first four dogs stand 112 to 136 px tall, and their standing light attacks start 66 to 72 px up. If she stands much under 75 px, some or all of them go over her head.
- So make her hurtbox about 80 px, and draw her smaller with big ears filling the gap.
- The Collie's Eye starts at 94 px, so it would miss her even standing. That could stay as a perk.

### Both sizes

Check throws by eye, as attacker and as victim. The Chihuahua hauling a Dane about by the scruff will look absurd, which may be a selling point.
