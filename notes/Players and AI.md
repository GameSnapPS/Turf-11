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
- Pressing: the computer mostly holds its shape and picks its moments ("Pressing" below). How quick and clean the man who goes to the ball is depends on the level (`sprintFrom`, `contain`, `stepIn`, `still`, `cover` in `SKILL`). Your own team-mates only press by themselves in their own zone (`pressLine`).
- Shooting: `shotWorth` rates the chance (how much of the goal he sees, who is in the way). He shoots when it is good enough (`need`), works it closer or finds someone better placed if not, and settles for less when he is about to lose it. He picks the corner the keeper is further from, and may hit it first time (`first`). His shots stray the same way as yours, only `aim` depends on the level. From just outside the box he has a go when he's fairly central with a clear sight of goal (`dare` is how often, `far` how cleanly he strikes it), and drives it rather than curling it. Beyond about 17 m the keeper saves nearly everything, so he doesn't bother.
- Keeping or passing (`aiCarrier`): he takes a touch and a look first (`look`), then compares keeping it (`carry`, `steer`) with his best pass (`bestPass`). The closer the man on him, the less he waits. Near his own goal he plays it safe or clears it (`clearIt`).
- Passing: `passOdds` guesses how likely a pass is to get there past everybody on its way, and `lossAt` what losing it there would cost, so he stops playing hopeful balls. Balls in the air count as a gamble (`airOdds`). A free winger gets a bonus.
- Dribbling (`canTake`, `takeOn`): slows up to a defender, dips one way, goes the other and pushes past. `flair` is how often he fancies it. He gives up if a second man is close. Top speeds have not changed. The best dribblers do it with a skill ([[Dribbling and tap-to-sprint]]).
- Runs (`runBrain`): in behind, overlaps, late into the box, to meet a cross, and one-twos (`giveGo`). `runs` is how many at once, `rest` how long a man waits before going again. Wingers stay wide and high in attack.
- Match sense: breaks quickly for 6 s after winning it (`wonIt`), pushes up when losing and keeps it when winning late (`moodOf`), and leans to the side you attack most (`T.hab`). Mistakes come from pressure, not at random (`rushed`).
- AI plan: all five steps are built. The levels were tuned with a test robot playing your side; the last word is how it feels to play.
- Keepers have their own dives and saves (the eight dives are in [[Animations]]). They come out for a man clean through, a ball in behind and a high ball near goal ("Coming off his line" in `README.md`). `aiBeat` is how the computer beats a keeper who's come out.
- How they look: [[Player model]]. How they move: [[Animations]]. The ball: [[Ball and physics]].

## Kick-offs and throw-ins
- **Kick-off** (`koTick`): it's not in play till it's kicked. Everyone's in their own half and the other side is outside the circle. The kicker stands over the ball and walks round it as you aim. Pass, through ball or a long one, any direction; after 8 s he plays it himself.
- **No second touch** (`b.no`): whoever takes a kick-off, throw-in, corner, free kick or goal kick can't touch it again till somebody else has.
- **Throw-ins** (`throwBrain`, `THR`): five players move for the thrower. One comes short, one shows down the line and they swap every 1.7 s; one's inside, one's behind him and one goes in behind. A full back or winger takes it if he's near enough.
- He looks for whoever's free (`throwPick`) until you point somewhere. The computer waits up to about 3 s for somebody to get free.
- Throws are flatter and quicker (`throwT`). The receiver lets it drop and cushions it away from the line.
- Tested, forced throws on Hard, computer v computer: first touch to the thrower's side 61% -> 100%, still theirs 2.5 s later 41% -> 78%.

## Pressing
The computer's team only (`pressBrain`; the numbers for each level are `pr` in `SKILL`).
- **Your half, up to a bit short of halfway** (`T.prs.line`): one of them shadows the ball from 15 m by your box, 7 m further up (`aiShade`), and the rest sit back. He doesn't chase your passes.
- **From there on**: one closes down and one covers, looser at first and tighter the further you come. By their box nothing has changed.
- **What sets off a press high up**: they've just lost it up there, a bad touch, a ball played back, a man facing his own goal, a man by the touchline. Only sometimes (`odds`, `lost`), with a rest in between (`cd`).
- **Standing still, or keeping it round your box too long, always brings them out**: after about 3.5 s and 8.5 s on Normal (`idle`, `long`), a bit different every time.
- **How**: three go. One to the ball, two in the way of the nearest passes (`pressLanes`); the ball back to the keeper is left on. The team comes up behind them, so there's room in behind, and drops off after 4 to 7 s.
- **Teams** (`pressStyle`): from the players' stamina, aggression, quickness and tackling, and the formation. About a quarter press high, a quarter sit deep.
- **When**: losing late on they press more and higher, winning late on less. Tired legs press less.

## Defending
- **Locking on** (`lockOn`, numbers in `LK`): close to the man on the ball, your player squares up and helps you stay between him and your goal. White ring under him. He follows late and at a jog, so a burst or a good dribble still beats him. Pull away to let go.
- **The box, both teams** (`inDanger`, `setGuards`): one goes to the man, one's behind, two stand in the way of a shot at each post. Fewer slides in there, so fewer penalties.
- **Blocks** (`blockTick`, `BLOCK`): when a shot's hit, whoever's near enough sticks a leg out or throws himself across it. Your own player doesn't do it by himself: slide.
- **Your centre backs** (`backLine`): they don't chase out, they sprint back into line, and stay central when it's wide. If one's out, the other slides across, the full back tucks in and a midfielder drops in.
- Tested on Hard with a robot of average skill: goals against 3.8 -> 1.9 a match. A weak one who only runs at the ball: 9.6 -> about 5.5.
