# Penalties

## Shooting (built, in the shootout)
- Camera low behind the shooter. One button: mouse, shoot, pass, chip or Space.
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

## In goal (step 1 built)
- Seen through the keeper's eyes, from just inside the goal (`keepCam`, `fpEye`). Your head turns with the gloves: the post comes into view as you reach it, the bar when you reach up. `fpAim` keeps the gloves under the mouse.
- The gloves meet the ball on the line (`FPX`) and reach from post to post, grass to bar.
- The gloves and arms are one Blender model (`gloves.py` makes `gloves.js`): a right hand, mirrored for the left, on 17 bones. Each part has its own colour, set in `gloveLook`: skin from the keeper, back panel and sleeve from his kit, trim that shows up against it.
- Each finger has three joints and each arm an elbow (`buildGloves`, `syncGloves`). The near hand leads on a dive, low ones are scooped, a caught ball is gripped and pulled in, a hard one knocks the hands back.
- Easy: a ring shows where the ball is heading (`fpLand`). Fingertip saves go into slow motion. When it goes in, you look back at it in the net (`fpTurn`).
- They follow the mouse (or the arrow keys) at a top speed. Get there before the ball does.
- The tips box goes away when he runs up.
- Well behind the ball: caught. Near the edge: pushed away, mostly wide. In a match it's a live rebound and the view swings back to normal.
- Your keeper's body isn't drawn in this view, but it follows the gloves (`fpBody`), so it's in the right place for the rebound. Only the gloves can save.
- Easy: the taker shoots the way he runs up. Normal and Hard: his run-up is random, the ball bends, and if you've moved early he may go the other way.
- The drama (looks and sound only):
  - The crowd (`crowdMake`, `crowdMood`, `penNoise`): made-up voices, claps and whistles, mixed while the menu's up. Loud while you wait, a hush as he runs up (your heart, your breath, his boots), then a roar or a groan.
  - The ball in your gloves: the picture stops for a blink (`P.stop`), a shake and a smack.
  - In a shootout, a save cuts to your keeper getting up and pumping his fists (`fpRoar`, `celCam`, `HANDS.pen.roar`).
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