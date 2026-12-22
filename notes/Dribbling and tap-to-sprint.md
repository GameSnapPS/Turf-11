# Dribbling and tap-to-sprint

**Status: done** (`BURST_TAP`, `burstOf`, `dribLayer` and the dribbling part of `ballTick` in `game.js`). Back to [[To-do and ideas]]

## Goal
- The ball stays close and gets touched in time with the steps.
- It swings round smoothly on turns. It shouldn't look magnetic.
- Sprint by **tapping**, not holding:
  - no taps: normal run, close control
  - a few taps: small burst, slightly bigger touches
  - fast taps: strong burst, the ball pushed into space
- When the tapping stops, the burst fades and the ball comes back close.
- Never lose the ball just from sprinting.

## How it works
1. A "burst" level that taps raise and that fades over time. It sets speed between run and sprint. Only for your player; the AI stays the same.
2. Each stride has a "touch" that nudges the ball forward. The touch is bigger when bursting, and there's a safe maximum distance.
3. A small kick of the leg, timed to the touch.
4. Tests: running, turning, tapping slow, medium and fast, and possession. Then the long match test.

Watch out: players who hold sprint will only get a small burst.

Related: [[Ball and physics]], [[Controls]], [[Animations]].
