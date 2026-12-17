# Fighter ideas

The story: the dogs' park is being invaded, first by other animals and then by something that has escaped from the zoo.

These are starting points, not decisions. The user chose the animals (cat and squirrel first, lion and rhino as bosses, and a honey badger; the cat is built) and the dog breeds. The moves are suggestions. The `new-fighter` skill covers how to build one.

**Order:** squirrel, ladder mode, honey badger, rhino, lion. More dogs and humans after that, if wanted.

**How many:** six playable fighters make 15 pairings to balance, and eight make 28. Stop at about eight and pick the funniest, which probably means not building every dog below. Bosses don't count, because only the CPU plays them.

**Which animals:** playable ones should be animals you'd meet in a park or garden. A goose, fox, hedgehog or raccoon would fit. Save anything bigger for a boss.

## Park animals

### Squirrel

An infuriating pest who's hard to pin down.

- **Signature, Stash:** buries acorns around the stage, then digs them up to throw or leaves them to trip people. Nobody else sets traps.
- **Up a Tree:** scampers up the edge of the stage and leaps off. No one uses the walls yet.
- **Glide:** floats on his tail, so you can't tell when he'll land.
- **Weakness:** tiny reach, and one good hit hurts.

He needs the most new machinery, and has the same size problem as the Chihuahua below.

The cat's `punish` bonus and the Dachshund's and Collie's attack heights are worth checking against him early. How tall she crouches turned out to decide two of her match-ups.

## Ladder mode

A run of CPU fights that get harder, with a boss at the end. Worth having even before there are bosses.

## Bosses

Played only by the CPU, so they can be unfair as long as you can learn to beat them. They need:

- Their own attack patterns, with a clear warning before each big hit, rather than the CPU that everyone shares
- Room for their size. A rhino might be twice as wide as the Bulldog
- Probably not being throwable, since throws haul the victim about

### 1. Honey badger

Small, and afraid of nothing. Where he goes is a suggestion: the first boss, because he's the first sign that the zoo has a hole in its fence, and the joke is that the smallest boss is the one who won't back down. He's about dog-sized, so he could also be playable, perhaps unlocked by beating him.

- **Doesn't Care:** hits still hurt him, but light ones don't interrupt him. The Bulldog's Bull Rush absorbs one hit; this is all the time.
- **Loose Skin:** grab him and he twists round and bites, so most throws backfire. Honey badgers really do this.
- **Gets worse:** the less health he has, the faster he comes at you.
- **How to beat him:** heavy hits and knockdowns still work, and he never blocks. Keep away, and make each hit count.

If he's playable, not flinching needs a real cost, such as low damage or being unable to block.

### 2. Rhino

A wall of muscle. The first of the big ones, because he's mostly one big, readable charge.

- Shrugs off light hits and charges the full width of the stage.
- **How to beat him:** he can't stop. Jump the charge and he gets his horn stuck in the fence, leaving him wide open.

### 3. Lion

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
