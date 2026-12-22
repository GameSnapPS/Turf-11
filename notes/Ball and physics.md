# Ball and physics

Back to [[Turf 11]]

- The ball rolls, bounces, spins and curves. Nets move like cloth when hit.
- **Dribbling:** the game plays with a ball that's always within reach (`ballTick`). The ball you *see* (`visTick`) either rolls in a straight line or has a foot on it: little pushes, cuts with the inside or outside, and on sharp turns the side of the foot guiding it round close to him (never a foot on top). His leg is put on the ball in a drawing-only copy of his skeleton (`V.rig`). `visTick` only changes the picture, never the play.
- A ball knocked further ahead is easier for a defender to steal.
- Code: `game.js` (ball, tackles, shots).

More: [[Dribbling and tap-to-sprint]]. Related: [[Controls]], [[Animations]].
