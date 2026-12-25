# Ball and physics

Back to [[Turf 11]]

- The ball rolls, bounces, spins and curves. Nets are real cloth.
- **Dribbling:** there is one ball, and what you see is what is played. It rolls in a straight line and only a touch of a foot changes that (`dribTick`, `dribTouch`, numbers in `DB`). To stop or turn right round he kills it first, then takes it with him. If he has knocked it too far to turn yet, he goes and gets it (`dribStep`). `visTick` only draws the legs, in a copy of his skeleton (`V.rig`): out to the ball for the touch, then back. Never a foot on top.
- A ball knocked further ahead is easier for a defender to steal.
- Code: `game.js` (ball, tackles, shots).

More: [[Dribbling and tap-to-sprint]]. Related: [[Controls]], [[Animations]].
- **Nets:** each goal is one sheet of about 950 knots joined by strings, laced to the posts and bar and tied to the back frame and the ground (`netMake`, `netSim`, `netBall`). The ball and net push each other. `NET_OUT` is how hard the net can push the ball back out, `slack` how loosely each part hangs, `NET_BW` how heavy the ball is to the net (smaller number = heavier). A net that's still sleeps and costs next to nothing.
- Weak spot: very rarely (about 1 in 400 hard shots from outside, already out of play) the ball squeezes in through the roof.
