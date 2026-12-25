# Players and AI

Back to [[Turf 11]]

- 52 national teams, 11 players a side. Each player has his own number, position, stats, traits, stronger foot, height and looks, from the player database (`squads.js`).
- Stats and traits nudge the level you play at: an average player for his position plays exactly at that level, a better one a bit above it.
- The computer-controlled players decide when to pass, dribble, shoot, press and tackle (in `game.js`).
- You control one player at a time and can switch (see [[Controls]]).
- Formations are lists of positions (`FORMS` in `game.js`). Each team plays its own shape (4-2-3-1, 4-3-3, 3-4-3, 4-4-2, a diamond, 5-4-1, 3-5-2 or 5-3-2), worked out from its players' positions (`formOf`). Jobs go by position, not by formation, so a new shape mostly just needs its own list.
- Movement off the ball (`teamBrain` in `game.js`), a few times a second for the side with the ball:
  - Coming short: one player offers a pass, two when the man on the ball is pressed, each at a different angle. 
  - Finding a gap: everyone else shifts a few steps to where a pass can reach them.
  - They keep their attacking shape while a pass is on its way, and the other side keeps its defending shape.
  - Still to come: see [[To-do and ideas]].
- Pressing: on every level somebody always goes to the ball, wherever it is, and a second man covers behind him. Stand still with it and he comes and takes it. The level only changes how quick and clean he is (`sprintFrom`, `contain`, `stepIn`, `still`, `cover` in `SKILL`). Your own team-mates still only press by themselves in their own zone (`pressLine`).
- Shooting: `shotWorth` rates the chance (how much of the goal he sees, who is in the way). He shoots when it is good enough (`need`), works it closer or finds someone better placed if not, and settles for less when he is about to lose it. He picks the corner the keeper is further from, and may hit it first time (`first`). His shots stray the same way as yours, only `aim` depends on the level. From just outside the box he has a go when he's fairly central with a clear sight of goal (`dare` is how often, `far` how cleanly he strikes it), and drives it rather than curling it. Beyond about 17 m the keeper saves nearly everything, so he doesn't bother.
- Keeping or passing (`aiCarrier`): he takes a touch and a look first (`look`), then compares keeping it (`carry`, `steer`) with his best pass (`bestPass`). The closer the man on him, the less he waits. Near his own goal he plays it safe or clears it (`clearIt`).
- Passing: `passOdds` guesses how likely a pass is to get there past everybody on its way, and `lossAt` what losing it there would cost, so he stops playing hopeful balls. Balls in the air count as a gamble (`airOdds`). A free winger gets a bonus.
- Dribbling (`canTake`, `takeOn`): slows up to a defender, dips one way, goes the other and pushes past. `flair` is how often he fancies it. He gives up if a second man is close. Top speeds have not changed.
- Runs (`runBrain`): in behind, overlaps, late into the box, to meet a cross, and one-twos (`giveGo`). `runs` is how many at once, `rest` how long a man waits before going again. Wingers stay wide and high in attack.
- Match sense: breaks quickly for 6 s after winning it (`wonIt`), pushes up when losing and keeps it when winning late (`moodOf`), and leans to the side you attack most (`T.hab`). Mistakes come from pressure, not at random (`rushed`).
- AI plan: all five steps are built. The levels were tuned with a test robot playing your side; the last word is how it feels to play.
- Keepers have their own dives and saves (the eight dives are in [[Animations]]). They come out for a man clean through, a ball in behind and a high ball near goal ("Coming off his line" in `README.md`). `aiBeat` is how the computer beats a keeper who's come out.
- How they look: [[Player model]]. How they move: [[Animations]]. The ball: [[Ball and physics]].
