# To do

## Next
- Sound effects, with a mute key. Squeaks especially.
- Humans. They need their own renderer, and can have arm grabs to themselves.
- More dogs. Greyhound (very fast, fragile) and Border Collie (herds opponents from a distance) were in the original line-up.

## Judge by playing
- Do Bull Rush and the Tennis Ball feel fair?
- Is the window for breaking throws right? It's `BREAK_TICKS` in `src/sim/combat.ts`.
- Are easy and hard far enough from normal? The numbers are `SKILLS` in `src/sim/cpu.ts`.
- Does Play Dead stay useful once people know about it? If not, shorten its recovery.
- Play Dead uses a standing-height hurtbox on purpose, so that high attacks trigger it. If that looks wrong, change the animation, not the box.

## Kept on purpose
- Invincible throws: start Sky Scamper or Full Stretch, then press throw within 3 ticks, and the throw keeps the special's invincibility. It's hard to do and can still be jumped or broken. Only remove it if it starts winning matches by itself.

## Gaps
- Gamepad support is untested on real hardware.
- No touch controls, so it can't be played on a phone.
- Art is placeholder shapes.
