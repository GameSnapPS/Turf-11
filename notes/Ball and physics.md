# Ball and physics

Back to [[Turf 11]]

- The ball rolls, bounces, spins and curves. Nets are real cloth.
- **Dribbling:** the game plays with a ball that's always within reach (`ballTick`). The ball you *see* (`visTick`) either rolls in a straight line or has a foot on it: little pushes, cuts with the inside or outside, and on sharp turns the side of the foot guiding it round close to him (never a foot on top). His leg is put on the ball in a drawing-only copy of his skeleton (`V.rig`). `visTick` only changes the picture, never the play.
- A ball knocked further ahead is easier for a defender to steal.
- Code: `game.js` (ball, tackles, shots).

More: [[Dribbling and tap-to-sprint]]. Related: [[Controls]], [[Animations]].
- **Nets:** each goal is one sheet of about 950 knots joined by strings, laced to the posts and bar and tied to the back frame and the ground (`netMake`, `netSim`, `netBall`). The ball and net push each other. `NET_OUT` is how hard the net can push the ball back out, `slack` how loosely each part hangs, `NET_BW` how heavy the ball is to the net (smaller number = heavier). A net that's still sleeps and costs next to nothing.
- Weak spot: very rarely (about 1 in 400 hard shots from outside, already out of play) the ball squeezes in through the roof.
