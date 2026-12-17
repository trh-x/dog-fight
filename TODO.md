# To do

## Next, in order
1. **Judge how rollback feels**, in two windows. It's built; [docs/online-play.md](docs/online-play.md) says how to try it and what to adjust.
2. **Sound effects**, generated in code so there are no audio files to license. The user has to judge how they sound.
   - Fighting: light and heavy hits, blocks, whooshes, throws, K.O.
   - Dogs: a different bark each, and a yelp when knocked down
   - Props: chicken squeaks, ball bounces, digging
   - Match: round bell, winner's jingle, menu clicks
   - A mute key that remembers the choice
3. **Online play, step 2: invite links.** Needs a small server.
4. **Play it with other people**, to settle the questions below. Sharing a keyboard works today, so this needn't wait. Uploading it to the site would help; see Deploying in the README.
5. **The squirrel.** The cat is built. All the fighter ideas are in [docs/fighters.md](docs/fighters.md).
6. **Ladder mode:** a run of CPU fights that get harder, with a boss at the end.
7. **Bosses:** the honey badger, the rhino, then the lion. Only the CPU plays them.
8. **More dogs, and humans**, if wanted. Humans need their own renderer, and can have arm grabs to themselves. The dog catcher could be a boss.

## Judge by playing
- Do Bull Rush and the Tennis Ball feel fair?
- Is the window for breaking throws right? It's `BREAK_TICKS` in `src/sim/combat.ts`.
- Is the Dachshund the one to beat? The aim is gentle rock-paper-scissors, with no match-up beyond 60/40: Cockapoo over Dachshund, Dachshund over Bulldog, Bulldog over Cockapoo. Between CPUs the last two are about 58%, but Cockapoo against Dachshund is even, which leaves the Cockapoo slightly the weakest overall. If that holds up between people, try letting the Tennis Ball interrupt Play Dead instead of bouncing off. Changing anyone's health or damage would shift their other match-up too. The CPU doesn't throw balls at Play Dead on purpose, so teach it to before trusting the balance figures.
- Is the Border Collie annoying to fight? The Eye (reach, startup and `drive` in `src/fighters/collie.ts`) is the most likely to need tuning. Between CPUs she is even with the Cockapoo and Bulldog, and loses to the Dachshund 42 to 58.
- Is Come By readable, or does blocking the other way feel unfair? A longer startup is the first thing to try.
- The Dachshund does best of the four between CPUs, at 50 to 58% in every match-up.
- Is the Tabby Cat's Pounce too good? It does over a third of her damage between CPUs. Trim its damage before its speed.
- Is Nine Lives funny or infuriating? It's `spareLife` in `src/fighters/cat.ts`.
- Are easy and hard far enough from normal? The numbers are `SKILLS` in `src/sim/cpu.ts`.
- Does Play Dead stay useful once people know about it? If not, shorten its recovery.
- Play Dead uses a standing-height hurtbox on purpose, so that high attacks trigger it. If that looks wrong, change the animation, not the box.

## Kept on purpose
- Invincible throws: start Sky Scamper or Full Stretch, then press throw within 3 ticks, and the throw keeps the special's invincibility. It's hard to do and can still be jumped or broken. Only remove it if it starts winning matches by itself.

## Gaps
- Gamepad support is untested on real hardware.
- No touch controls, so it can't be played on a phone.
- Art is placeholder shapes.
