# Referee and fouls

Back to [[Turf 11]]

## What's a foul
- Only a slide that takes the player before it touches the ball. Win the ball first and it's fair.
- Standing tackles are never fouls. No offside.

## What happens
1. The fouled player falls according to how they were hit, holds their shin, sits up, gets to their feet and limps for a few seconds.
2. The one who did it says sorry, protests, holds their hands up or puts them on their head. Two team-mates of the fouled player appeal.
3. The ref blows, runs over and points the way the free kick goes. The camera comes in low, then backs out.
4. A plain free kick from the spot. A foul in the box is a penalty (see [[Penalties]]). Click or Space skips to it.

## The ref
- Black kit. Keeps up with play. The ball and the players take no notice, so the ref can't change a match.

## Warnings and cards (step 2)
- First ordinary foul: a warning. The next one: a yellow. A bad one is a yellow straight away: from behind with the ball out of reach, or stopping someone who's clean through.
- Red only from a second yellow. Keepers are never sent off: they get a last warning instead. There's no limit on reds. A team down to six players forfeits: `forfeitTick`, 3-0 to the other side (or the score as it is, if that's worse for them), in friendlies and the cup.
- A team that loses someone closes up: 4-4-1, then 4-3-1, 3-3-1, 3-2-1.
- The scene (`bookStart`, `bookTick`): the ref calls him over, then a finger wag, or the card from the chest pocket. Second yellow: yellow, red, pointed off, walks off with his head down. Click or Space skips it; the card still counts. He walks all the way over the line; while he's out of sight he gets on with it, but never the last 330 units.
- Settings, "Referee scenes": Always, Cards only, Off. Card counts are next to the score.
- The movements are in `HANDS` (times and arm angles). No cards in the match behind the menu.
## The replay (step 3)
- After the ref scene, the foul again in slow motion: low camera, side on, about 5 seconds. Click or Space skips straight to the free kick.
- Every joint of every player is written down 60 times a second (`recTick`, about the last 3 seconds), so it's the real foul, not a made-up one.
- The free kick gets set up behind the replay, so it adds little waiting. Nobody can take it until the replay is over.
- Settings, "Foul replays": Always, Cards only, Off.
- Walking off (`plantFeet`): each foot stays where it lands. The old "head down" pose had stopped the legs.

## Agreed for later
- First foul a warning, then yellow, and red only from a second yellow. No straight reds.
- A slow-motion replay of the foul, skipped with a tap.
- Free kicks and penalties after that, with their own animations.

Code: `foul`, `freeTick`, `startFall`, `hurtKeys`, `reactLayer` and `refTick` in `game.js`.

Related: [[Animations]], [[Players and AI]], [[To-do and ideas]].