# Dribbling and tap-to-sprint

**Status: done** (`BURST_TAP`, `burstOf` and the "dribbling" section of `game.js`). Back to [[To-do and ideas]]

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

## Skills
No buttons for them. Running at a defender who's close, a sharp change of direction does it with a move (`skillInput`, `startSkill`, numbers in `SK`):
- slight change: a stepover
- hard to the side: out and back in off the same foot
- right round: a drag-back turn
- standing still, tap sprint: stepovers. Push a way to go, or he picks a side himself

What it's worth (`fool`): the defender may go the wrong way for a moment. It depends on how close he is (about 1.5 to 3 metres is best), how good the two players are, the level, and how many you've just done: the more you spam, the less it works. If he doesn't fall for it he steps in. At most one every 2 seconds.

The computer's best dribblers do them too (`SK.use`): a lot on Hard, some on Normal, hardly ever on Easy. When it works on you, your player is slower to turn for a moment. Beat a man with one and the crowd shouts "olé".

Legs and body are only drawn (`skillLeg`, `skillLayer`).

Related: [[Ball and physics]], [[Controls]], [[Animations]].
