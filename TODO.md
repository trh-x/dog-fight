# To do

## Next
- Sound effects, with a mute key. Squeaks especially.
- Humans. They need their own renderer, and can have arm grabs to themselves.
- More dogs. Greyhound (very fast, fragile) and Border Collie (herds opponents from a distance) were in the original line-up.

## Judge by playing
- Do Bull Rush and the Tennis Ball feel fair?
- Is the window for breaking throws right? It's `BREAK_TICKS` in `src/sim/combat.ts`.
- Does Play Dead stay useful once people know about it? If not, shorten its recovery.
- Play Dead uses a standing-height hurtbox on purpose, so that high attacks trigger it. If that looks wrong, change the animation, not the box.

## Known glitches, undecided
- Invincible throws: start Sky Scamper or Full Stretch, then press throw within 3 ticks, and the throw keeps the special's invincibility.
- A ball that lands on exactly the same tick as a strike still hits a Dachshund who is playing dead, even though he counters the strike.

## Gaps
- Gamepad support is untested on real hardware.
- No touch controls, so it can't be played on a phone.
- Art is placeholder shapes.
