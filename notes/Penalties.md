# Penalties

## Shooting (built, in the shootout)
- Camera low behind the shooter. One button: mouse, shoot, pass or Space.
- The target swings side to side, past both posts. Press to stop it, hold to go higher (it shakes more the higher it goes), let go to shoot. Red target = it would hit the frame or miss.
- The ball goes exactly where the target was. No hidden luck.
- A quick tap in the middle is a chip down the centre.
- Finishing (`fin`) slows the target, composure (`cmp`) steadies it, power (`pow`) makes the shot faster. Later kicks and a deciding kick are harder.
- On Easy the keeper leans the way he means to go. On Normal and Hard his movement is random and means nothing.
- He remembers where you've put the others in this game (`penMem`, the latest counts most) and goes there more often. Sometimes he reads your run-up too.
- There's a time limit (6 / 4 / 3.5 s), shown as a ring round the target. When it runs out he shoots along the ground wherever the target is.
- Big kicks (`penCrit`: it can decide the shootout, or it's late in a close match): the target speeds up, slows down and sometimes turns back early. Heartbeat, a dark ring that closes in with each beat (`drawPressure`), and a line saying what's at stake. In goal you get the heartbeat and the ring.
- All the numbers are in `PEN` in `game.js`.

## How often it goes in (scripted shootouts, with human-sized mistakes)
| | Easy | Normal | Hard |
|---|---|---|---|
| Any corner | 72% | 79% | 70% |
| Away from the lean | 97% | 74% | 79% |
| Always the middle (before the hint change) | 38% | 35% | 46% |

That table was before the target was sped up. With timing mistakes of about 0.05 s, aiming for the corners:

| | Normal | Hard |
|---|---|---|
| Scored, old speed | 75% | 61% |
| Scored, new speed | 67% | 62% |
| Off target, old speed | 2% | 4% |
| Off target, new speed | 6% | 9% |

After it was made harder (target 1.6 times as fast, learning keeper, better dive), same kind of test player:

| Scored | Easy | Normal | Hard |
|---|---|---|---|
| Mixing up the corners | 78% | 58% | 47% |
| Same corner every time | - | 51% | 32% |
| Away from the lean | 88% | - | - |
| Always the middle | - | 38% | - |

Before, he scored 77% on Normal.

## In a match (built)
- Any foul in the box is a penalty, for either team. The ref's scene, card and replay run first, then it cuts to the penalty.
- The best finisher takes it. Everyone else waits outside the box.
- Once the ball is struck it's normal play (`penGo`), so rebounds, corners and goal kicks just happen. In off the keeper counts as the taker's goal.
- The half can't end while the kick is in the air. A late kick in a close match counts as a deciding one.
- Not done: the taker may touch it twice after hitting the post (real rules don't allow that).

## The run-up (all penalties)
- 18 of them, in `RU` in `game.js`: straight (`calm`, `long`, `two`), angled (`classic`, `wide`, `curved`), stutter (`stutter`, `patter`, `sss`), hop (`skip`, `hop`), slow (`burst`, `tiptoe`), quick feet and long strides (`tipgo`, `gotip`, `mixed`), attitude (`eyes`, `stare`).
- Each one is a list of real steps: how long, how quick, and what kind. The starting spot is worked out backwards from the ball, and the last step is always the standing foot beside it. To add one, add a line.
- Pace: every one has its own rhythm, from a stroll (1 m/s) to nearly flat out (8 m/s), always quickest just before the ball. A step's speed is its length over its time; `hit` is how quickly he strikes it. Each player is a little quicker or slower than the next, and no two goes are quite the same (`tm` in `ruMake`). Slow motion at the kick is only for a big one.
- Quick feet and long strides: `tipgo` (tiptoe steps, then big strides), `gotip` (big strides, then tiptoe steps, then the kick) and `mixed` (tiptoe, stride, tiptoe, stride). Step kinds: `q` quick on his toes, `l` a long bounding stride.
- The shooting view moves back until his boots are in the picture (`P.vw` in `penCam`); the goal stays the same size.
- One man's own: 10 more that belong to certain shirts and nobody else (`RUO` says whose, e.g. `POR9`). He always does it. `showman` (wide stance, slow walk, burst), `bounce` and `skiphop` (a hop that lands beside the ball), `dainty` (two big steps, then tiny ones), `linger` (nearly stops), `nolook` (two steps, never looks at the ball), `machine` (the same every time), `glide` (skips, short steps, a stop), `stroll` (hardly more than a walk), `lazy` (slow, with a stop). `lk` says for which steps he looks at the keeper.
- A standing start (`up`): he steps out into it, one foot then the other (`so`, in `feetOf`).
- Written once for a right-footer. A left-footer gets the exact mirror, from the other side.
- `ruMake` works out the path and timing, `ruGo` moves him along it, `ruLayer` draws it (how he stands first, the little steps, the hop, the strike). The strike poses are in `RUP`: placed, laces and chip.
- Who does what (`ruPick`): each player has a favourite and a second one, picked by his stats and always the same. Never the same run-up twice in a row in a shootout, if he has another.
- It never changes the shot. Your aim is settled before he moves; in goal, the ball takes as long to reach you as before.
- He's allowed to stutter and hop during the run-up, but never to fake at the ball (the real rule).
- On Easy, in goal, he still runs the way he's going to shoot: wide to come across it, or nearly straight for the other corner.
- `penCam` moves back and round behind him so he's always in the picture. The goal stays the same size.
- Still to come: camera, crowd and footsteps that follow the rhythm.
## In goal (step 1 built)
- Seen through the keeper's eyes, from just inside the goal (`keepCam`, `fpEye`). Your head turns with the gloves: the post comes into view as you reach it, the bar when you reach up. `fpAim` keeps the gloves under the mouse.
- The gloves meet the ball on the line (`FPX`) and reach from post to post, grass to bar.
- The gloves and arms are one Blender model (`gloves.py` makes `gloves.js`): a right hand, mirrored for the left, on 17 bones. Each part has its own colour, set in `gloveLook`: skin from the keeper, back panel and sleeve from his kit, trim that shows up against it.
- Each finger has three joints and each arm an elbow (`buildGloves`, `syncGloves`). The near hand leads on a dive, low ones are scooped, a caught ball is gripped and pulled in, a hard one knocks the hands back.
- A caught ball is really held: `gripFor` works out how far each finger and thumb joint curls to rest on the ball, and `GRIPS` says how the hands go on it (caught, scooped, hugged in). An invisible ball in the gloves' scene hides the fingertips behind it. You see it held for about 0.8 s before the view changes.
- Easy: a ring shows where the ball is heading (`fpLand`). Fingertip saves go into slow motion. When it goes in, you look back at it in the net (`fpTurn`).
- They follow the mouse (or the arrow keys) at a top speed. Get there before the ball does.
- The tips box goes away when he runs up.
- Well behind the ball: caught. Near the edge: pushed away, mostly wide. In a match it's a live rebound and the view swings back to normal.
- Your keeper's body isn't drawn in this view, but it follows the gloves (`fpBody`), so it's in the right place for the rebound. Only the gloves can save.
- Easy: the taker shoots the way he runs up. Normal and Hard: his run-up tells you nothing, the ball bends, and if you've moved early he may go the other way.
- The drama (looks and sound only):
  - The crowd (`crowdMake`, `crowdMood`, `penNoise`): made-up voices, claps and whistles, mixed while the menu's up. Loud while you wait, a hush as he runs up (your heart, your breath, his boots), then a roar or a groan.
  - The ball in your gloves: the picture stops for a blink (`P.stop`), a shake and a smack.
  - In a shootout, a save can cut to the keeper celebrating: see below.
  - A deciding kick (`P.crit`): "SAVE THIS", and the view closes in on the taker (`fpClose`).
- All the settings are in `SAVE` in game.js.

Saves by a test player with 0.25 s reactions and human aim, staying in the middle until the kick:

| | Easy | Normal | Hard |
|---|---|---|---|
| Ball takes | 0.65 s | 0.53 s | 0.48 s |
| Saved | 90% | 56% | 32% |

A sharper test player saves 97% on Normal and 89% on Hard with the see-the-goal view (96% and 94% with the first one), so it's about as hard as it was.

## Still to do
- [ ] Saving, step 2: new sounds (slow motion and the dive stretch are built)
- [ ] Saving, step 3: Keeper Challenge on the menu, 10 levels

## Save reactions (shootouts, both keepers)
- A save is called as soon as the ball's on its way back out (`pensOutcome`), so the crowd and the keeper react at once. Which kicks count as saves hasn't changed.
- `penCel` picks the scene, `celTick` runs it, `celCam` films it, `CEL` and `HANDS.pen` hold the settings. A click, Space or Enter skips it.
- Ordinary save: about half the time, never two in a row. Takes turns between the fist pumps (`roar`) and one arm to the sky (`sky`). Otherwise he just clenches a fist (`fist`).
- A save that wins it or keeps them in it: the shush, once a shootout, whichever keeper gets there first. After that, a bigger arm to the sky (`big`).
- The shush: the crowd roars, goes almost silent while his finger's up (`C.hush`), then erupts. His hands are mitts, so the finger is its own little shape (`syncFinger`).
- The keeper's fans cheer while the other fans have their hands on their heads.
- In a match only the crowd reacts, as the ball's still live.

## The team-mates watching (shootouts)
- Each team stands in a line at halfway, arms round each other, with a couple who aren't coping (`wSet`, `wHome`, `P.W`). You can see them past the taker when you're in goal.
- The picture cuts to them (`P.cut`, `wTick`, `wCam`). What a line does is in `WACT`, how it's filmed in `WCAM`, the poses in `WP`.
- Before a kick (`wPre`): always the first, most of the big ones, now and then otherwise. Arms round each other, one who can't look, one praying, one pacing, the view over their shoulders, the taker's long walk.
- After a kick (`wPost`): a big one shows both lines, one after the other, starting in slow motion. Otherwise about half the time, never two in a row, and not straight after a keeper's celebration.
- Happy: jumping, bouncing together, a wave of jumps, hugs, pointing, piggybacks (saves only), and one who runs off, then remembers it isn't over. Gutted: hands on heads one after another, one on his knees with two seeing to him, backs turned, heads down, one clapping them on. Winning kick: they all come running. Your miss to lose: heads, then down they go.
- They have their own dice (`wR`), and with the cuts off every kick comes out exactly as before. A click, tap, Space or Enter skips.
## The one who took it (shootouts)
- `P.hero`, picked by `hPick` once the kick's settled; what he does is in `HACT`, how it's filmed in `HCAM`. It starts straight away and carries on under the cut. Not on the kick that decides it (the endings have that), nor when the keeper's celebrating.
- How often: big kicks about 70%, your own kicks about 60%, theirs about 40%. A big one goes on to one of the lines, with slow motion.
- Scored (13): three fist pumps, finger to the lips, pointing up, kissing the badge, blowing a kiss, "calm down", a shrug, staring the keeper out, a big breath, slamming the ball down, a roar, a leap, and a hand slap with his own keeper.
- Missed (11): hands on head, face covered, hands on knees, flat on his back, crouched, on his knees, checking the spot, kicking the turf, staring at the post or bar, watching it go over, and the long walk back with a team-mate coming to meet him.
- How he moves: `hV` limits how fast he can speed up or stop, `hWalk` turns him by walking round, arms and head go on top of his real steps, and full-body poses wait until he's still. The slammed ball is the ordinary ball, let go downwards.
## More for the keepers (shootouts)
- After a save (`KACT`, picked in `penCel` from `K_SAVE` or, for a big one, `K_BIG`): down on his knees with his arms out, swinging on the bar, wagging a finger, tapping his head, thumping his chest, pounding the grass, flexing, thanking the post, and holding the ball up (only if he caught it). The arm to the sky, the fist pumps and the shush are still there. How often hasn't changed.
- Beaten (`KSAD`, a 'K' shot in a cut, chosen in `wPost`): pounding the grass, sat on his heels, leaning on the post, booting the ball away, "that close", hands on head, flat on his back. Never on the kick that decides it.
- Before a kick (`KPRE`, in `wPre`): slapping the bar, bouncing on his line, clapping his gloves together, arms wide. They mean nothing about which way he'll go.
- Small variations: `celVary` changes the arm, the number of pumps, the speed and the camera side of the old keeper ones, and they jump a little higher as the shootout goes on. The taker's scenes change camera side, and some change arm or number of pumps (`h.m`, `h.fl`, `h.n`).
- `pensSetup` clears a player's pace (`wk`) and hands, so nothing from a scene carries into the next kick.
## How a shootout ends
- Once it's decided, `endStart` picks a scene (`endPick`), `endTick` runs it and `endCam` films it. The scenes are in `ENDS`, the held poses in `FIN`. About 7 to 10 seconds, then the result. A click, Space or Enter skips it.
- You miss the last one: hands on hips, their team runs past to their keeper, slow zoom out (`baggio`). They score it: your keeper pounds the ground, their taker's mobbed, your team drops at halfway (`beaten`).
- You win it with a save: the keeper's pile-on, then their taker alone (`keeper`).
- You win it with a goal: picked up (`lift`), a sprint and down on his knees (`slide`; he pulls up first) and into the fans (`fans`) take turns.
- The rest are rare: cup the ears and shirt off with a yellow card (about 1 in 10 each), arms folded (`cold`, only after a chip), run to your keeper (`hug`, only if he made a big save), down on your knees (`knees`, only in sudden death).
- The yellow card is for show; it isn't recorded.
- `E.open` leaves a gap in the ring of players so the camera can see the scorer.
