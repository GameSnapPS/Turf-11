# Animations

Back to [[Turf 11]]

- **Walk, run and sprint** each have their own style and blend into each other by speed.
- Hips and chest twist against each other. Arms swing with bent elbows, legs bend at the knees.
- Leaning into speed-ups, turns and stops.
- Keepers: dives, landings and getting up (below).
- Falls: tripped, swept from the side, or feet taken away, then hurt on the ground and getting up ([[Referee and fouls]]).
- Code: `game.js` (gait table and poses).

Related: [[Player model]], [[Dribbling and tap-to-sprint]].

## Keepers' dives (matches and penalties)
- Eight of them (`DIVE` in `game.js`). Where the ball's going and how much time he has decide which (`diveKind`), so the same ball always gets the same dive:
  - `drop`: low and close, the leg under him gives way
  - `low`: flat out along the grass
  - `mid`: waist high, the top knee drives up
  - `fly`: high, both hands
  - `tip`: top corner, the top hand only
  - `hop`: not far, knees tucked up
  - `late`: one arm thrown out at it
  - `leg`: he's gone the wrong way and flings a leg back at it (mostly penalties, very rare in a match)
- Push-off: he dips, steps out with the near foot and drives off it (`DLOAD`, `DPUSH`). That foot stays on the grass until the leg's straight. The harder the dive, the bigger the push.
- Landing: on his side with a small bounce and a few bits of grass, then he skids and slows down. After a hard one he rolls on towards his front.
- Getting up (`DUP`): `quick` while the ball's still in play (a hand down, the knee under him, up), `slow` when he's beaten (hands and knees, head down, one foot, up), `ball` when he's caught it. The hand, knee and foot he pushes with stay where he put them.
- Only how it looks changed: his gloves get to the same place at the same time. On-target shots saved, the same 2,000 shots before and after: Easy 66.9 / 67.0%, Normal 73.8 / 74.2%, Hard 76.2 / 76.8%.
- Fixed on the way, for every player: a knee that could bend backwards when the foot was out in front, and a left-behind foot that jumped. Nobody's pushed away from a corner or a throw-in until the taker has got there (a keeper getting up was being shoved along).

## Keepers coming out
- From how real keepers are coached. The poses are in `GMP` in `game.js`, one list for each move, written for his right and flipped for his left:
  - `block`: one knee down, the other foot out to the side, arms wide and low (somebody about to shoot from close)
  - `star`: arms and legs all flung out at once (very close)
  - `smother`: down sideways across the ball at somebody's feet, hands first
  - `pounce`: forwards onto a loose ball, holds on to it, and up through his knees
  - `scoop`: a knee down behind his hands for one that's rolling to him
  - `claim`: off one foot, the other knee up, catches it above his head
  - `punch`: the same jump with both fists together, when it's crowded
  - `slidec`: a sliding clearance outside the box
- Running out and racing back he runs like any other player, then shortens his steps into a low crouch.
- `P.big` in `rigOf` is what lets the block and the star reach wider than a stride can.

## No sliding
- Nobody skates (`feetTick`, `feetOf`): once a foot's down it stays where it is until it's lifted. It's only what's drawn (`p.rd`, a copy of the skeleton `p.rig`), so the match plays exactly as before.
- Arms up after a goal used to stop the legs, so everyone glided. The legs keep running now.
- Slide tackles are still slides: fouls need them.
- Still drags a little: the dribbler's foot while it's guiding the ball, and someone getting up off the ground.
