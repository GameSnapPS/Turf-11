# Animations

Back to [[Turf 11]]

- **Walk, run and sprint** each have their own style and blend into each other by speed.
- Hips and chest twist against each other. Arms swing with bent elbows, legs bend at the knees.
- Leaning into speed-ups, turns and stops.
- Keepers: dives and saves.
- Falls: tripped, swept from the side, or feet taken away, then hurt on the ground and getting up ([[Referee and fouls]]).
- Code: `game.js` (gait table and poses).

Related: [[Player model]], [[Dribbling and tap-to-sprint]].

## No sliding
- Nobody skates (`feetTick`, `feetOf`): once a foot's down it stays where it is until it's lifted. It's only what's drawn (`p.rd`, a copy of the skeleton `p.rig`), so the match plays exactly as before.
- Arms up after a goal used to stop the legs, so everyone glided. The legs keep running now.
- Slide tackles are still slides: fouls need them.
- Still drags a little: the dribbler's foot while it's guiding the ball, and someone getting up off the ground.
