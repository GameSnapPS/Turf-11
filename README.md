# Turf 11

11-a-side football game in 3D for the browser. Built with Three.js.

- `index.html`: the page and menus. `look.css`: the styles. `look.js`: the flags and icons. `lettering.html`: makes our own letters
- `game.js`: all the game code (AI, passing, shooting, keeper, ball physics, 3D drawing)
- `players.js`: player stats you can edit (shooting for now: finishing, shot power, curve, long shots, composure)

Needs internet (Three.js loads from a CDN). Serve the folder (for example with GitHub Pages) and open `index.html`.

## Shooting

- Hold shoot for power, let go to shoot. You aim it with the direction keys, and the aim turns smoothly while you shoot, so you
  can aim between the eight key directions: towards goal is the middle, the diagonal is that corner, further round is wide.
  Holding nothing, it goes where you're facing. There's no general help; a good finisher whose aim is only just off gets pulled
  back a little. Where it ends up also depends on the shooter: good finishers are tighter, poor ones spray it (wide, high, low).
- Power is the big decision. Each spot on the pitch has a right amount of power (the boxed band on the power bar): close in it's
  low, from range it's high, and better finishers get a wider band. Under it the shot is soft; over it the shot climbs fast and
  goes over. Full power from close range flies over.
- Shots swerve: normal shots carry clear sidespin (mostly the way the kicking foot sends it, sometimes the other way) and can dip or hold up, poor contact slices, power shots knuckle (wobble) and
  dip, finesse shots curl in (more with a better curve stat). Good shooters allow for their curl; poor ones drift off.
- Every player has a stronger foot (foot: 'L' or 'R') and a weaker-foot rating (wf, 1 to 5) in players.js. Shooting across to
  his weaker side he may use that foot: a little less accurate and less powerful, and it curls the other way.
- From an angle, a shot into the far corner becomes a finesse shot: slower, and it curls in.
- Tap shoot twice quickly for a power shot: a short wind-up, then very hard and low, but less accurate.
- Shots fly fast and flat: a quick tap is still a firm strike (about 33 m/s), a full hit about 40 m/s, a power shot about 48 m/s.
  Height comes from the launch angle, so close-range shots stay low and driven, and long ones can rise and dip.
- A single tap shoots after 0.2 s. Tap twice within that time for a power shot.
- A single tap when the keeper is well off his line, and in the way, chips him instead (`chipOn`, `chipShot`). Better finishers judge it better.
- Very fast shots leave a faint streak.
- How cleanly you strike it matters: pressure, shooting on the run, across your body, an awkward ball or over-hitting it make the
  shot slower, higher or wider. Poor contact can scuff it, skew it wide or send it over.

## Goalkeepers

- He stands on the line that splits the angle to the posts, comes out to narrow it when someone is through, and settles his feet
  as a shot looks likely. No guessing early: he reacts after the strike (about 0.17 to 0.22 s), a little later if he was moving
  or a player blocked his view.
- He judges where it's going with some error that shrinks as the ball travels, plants, pushes off and dives at full burst. Once he
  goes he can't change direction. Caught moving the wrong way, he's slower to get there.
- His reach and dive speed are a real keeper's. Shots near him get saved; well-placed shots into the corners beat him.
- Saves use his actual body, and his hands lead: as soon as he's seen a shot coming at him his hands go to it (down for a low one),
  a low ball just to his side gets a quick step across and the hands, and he dives so his hands meet the ball rather than his body.
  He catches what he can, otherwise it bounces off his gloves. Legs and body only save the ones he can't get his hands to in time.
- Difficulty changes his reactions, his reading of the shot and his positioning, not his reach or speed.

### Coming off his line

- Somebody clean through (`gkThrough`, `gkRush`): he sprints out to make the goal small, slows into a crouch as he gets close, and is set
  before the shot. He stays home if a defender can deal with it, and doesn't sell himself if there's a free man to square it to.
- A ball in behind or a loose one (`gkLoose`): he races for it if he'll get there first. No hands outside the box: he clears it.
- A high ball near his goal: he comes to catch it, or punches it if it's crowded, and otherwise stays.
- Each move has its own animation (`GM`, `GMP`, listed in `notes/Animations.md`). Once he's committed he can't change his mind, and only the part
  of him that meets the ball stops it. Diving at feet can miss, and then he may be dribbled round or give away a penalty.
- `SKILL` sets how far he comes (`go`), how often he hesitates (`gh`), how badly he judges it (`gj`), how good he is at feet (`gs`), how
  quickly he spreads himself (`gb`) and how often a miss is a foul (`gf`). A keeper's own stats change them, and the Sweeper trait
  brings him further out and makes him judge it better.
- Ways to beat him: shoot early, go round him, square it, or chip him. The computer does all four (`aiBeat`).

## Camera

Settings (title screen or pause) has three cameras. The choice is saved.

- Broadcast: the standard view, high up behind the touchline.
- Tele: like a TV broadcast, lower and further away with a long lens, so the pitch looks flat and easy to read.
- Close: lower and closer, like a TV close-up. It leans ahead towards the goal the team on the ball is attacking, so the space
  and the passes ahead stay in view. It widens out a little for corners.
- Wide: higher and further back, to see more of the pitch.

The lean only changes side once a team has had the ball for a quarter of a second. A dashed outline on the minimap shows what's
on screen. In a shootout your own penalties are seen from behind the shooter, the rest from the broadcast view.

## Stadium and crowd

Four stands of stepped concrete terraces with rows of seats, stairways, a brick front barrier, back walls, canopies over the back
rows of three stands (the camera side is lower and open) and floodlight towers in the corners.

About 6,000 fans, drawn as instanced meshes in blocks along each stand; blocks off screen are skipped. There are three versions of a
fan: a simple one far away, a fuller one near the camera, and a detailed one (`STAR`) for the few dozen in a close-up. One vertex
shader (`FAN_GLSL`) moves all of them on the graphics card. About 9 in 10 wear their team's colours, with hats, scarves, shirts,
glasses, beards, phones, flags and cups.

- **Who sits where**: each end backs the team defending that goal at kick-off. The long sides are split, with a line of stewards
  between the two lots (`homeShare` in `crowd.js`).
- **What they do** (`MOODS`): cheer, jump, hug, hands on head, clap, sing, hold up scarves, chew their nails, shout and point, do the
  wave, and leave early when it's hopeless. Each lot reacts for its own team (`crowdEvent`, `crowdWatch`).
- **Banners, tifos and cards** (`BAN`): the words and designs are in `crowd.js`, for everyone or for one team.
- **Cuts to the fans** (`fsGo` and the other `fs` functions): kick-off, goals, near misses, red cards, half time, full time, and before and
  after penalties. Only when play has stopped; the match waits, and a click, Space or Enter skips. Settings: Fan shots.
- **Sound** (`crowdWire`, `crowdSay`, `crowdMood`): made by the game itself, no sound files. A hum that rises with an attack, plus roars,
  oohs, groans, boos, chants, claps and whistles.
- **Crowd detail** (Settings: High, Medium, Low): phones start on Medium, and it turns itself down if the game runs slowly (`crowdSlow`).

The crowd has its own dice (`crnd`), never `Math.random`, so it can't change what happens in a match.

## Players' look

- Every player is one smooth body (`model.js`), built in Blender and skinned to the game's own skeleton. Twelve bones follow the game's joints, so every animation, reach and save works exactly as before.
- The kit is part of the model as regions: skin, shirt, collar, cuffs, shorts, socks, sock bands, boots, soles, plus the arms and hands, which a keeper wears as long sleeves and gloves. Each player's colours come from his team. The shirt pattern and number come from the shirt texture as before.
- Bald and faceless base, with 3 hair caps (crop, buzz, curls) riding on the head bone. `HAIRSHAPE` in `game.js` reshapes those into the other hairstyles.
- Facial hair (stubble, short beard, goatee, full beard, moustache, long beard) is painted on the face by the shader (`BEARD`), headbands ride on the head bone, and a slim or strong build moves the skin in or out a little (`uGirth`). None of it changes the skeleton.
- Height: from `squads.js` (or `ht` in `players.js`, in metres, for a team without a squad; 1.80 if left out). It only changes how big he's drawn.
- How it's made (`tools/model/`):
  - `sdf.py` sculpts the body and kit as smooth shapes around the rest skeleton (`rest.json`).
  - `blend.py` (Blender, `pip install bpy`) remeshes it evenly to a game budget (about 6,300 triangles) and renders front, side and back.
  - `export.py` works out the skin weights and writes `model.js`.
  - `tidy.py` (Blender, always last) separates the arms from the sides and marks which skin is under the kit, so no wrong colours show.

## Goals and nets

- Each net is four panels (back, roof, two sides). Each panel is a grid of knots tied to the frame and the ground (`netMake`, `netTick` in `game.js`).
- The ball pushes the net out and the net pushes back, like a spring. It's softest in the middle of a panel and tight near the posts and bar.
  - A hard shot bulges it about 1 m, a rocket about 1.2 m. A tap-in barely moves it.
  - The bulge springs back and ripples, then the ball drops and rolls along the bottom.
- A hard shot into a top corner hangs in the net for a moment.
- Balls hitting the side netting or roof from outside dent the net and lose their pace.
- The posts and bar are solid tubes, checked along the ball's whole path so fast shots can't pass through them.
  - About two thirds of the speed comes back off them.
  - The frame shudders and the nearby netting ripples.
- Settings: `NET_D` (bulge size), `NET_MAX` (stretch limit), `NET_C` (how fast ripples spread), `FR_E` (post bounce).

## Ball out of play

The ball never vanishes. When it goes out it carries on: off the advertising boards, into the side netting, or into the crowd,
where the fans nearby get up, one picks it up and throws it down to a ball boy.

Ten ball boys (in gold bibs) kneel round the pitch, each with a spare ball. The nearest one stands and throws a spare to whoever
takes the restart (rolls it, for a corner), and the first ball is fetched back while play goes on. The match clock stops.

- Throw-in: the taker catches it, walks to the line and takes it.
- Corner: the ball's rolled to the taker, who picks it up, places it in the arc, steps back and runs up to it.
- Goal kick: the keeper catches it, walks to the six-yard box, puts it down, steps back and looks up the pitch, then kicks it off
  the ground. The camera comes down low and close on him for this ("Goal-kick scenes" in Settings: Always, Sometimes or Off).
  Click, tap or press Space or Enter to skip.

## Cups

"Cup" on the title screen: the World Cup (32 teams, five rounds), the Euros (16 teams, four rounds) and the Copa América (8 teams, three rounds). If you lose
you're out. They're one block in `game.js`, starting at "the cups".

- **Who can play** (`CUPS`): everyone in the World Cup, European teams in the Euros (`CU_EU`), and in the Copa América all six from South America (`CU_SA`) with two
  guests from further north (`CU_NA`). A new team in the game has to go in one of those lists as well.
- **Two ways to play each one**: full matches (a draw goes to penalties), or penalties, where every round is a shoot-out. You can have one of each on the go, six in all.
- **Saving**: after every round, in the browser (`jl-cup`), and "Carry on" brings it back. Leave during a match and you start that match again. Teams are
  saved by their codes, and a save that doesn't add up is thrown away (`cuUnpack`).
- **The draw** (`cuDrawUp`): your team and the others, the better ones more often. The best are kept apart: the top two can only meet in the final, the top four
  in the semi-finals, and so on. The matches you're not in are worked out from the teams' ratings (`simMatch`, `simPens`). Your own matches are at the level
  you picked, with nothing changed behind your back.
- **Each cup has its own shape** (`kind`): rings for the World Cup, squares for the Euros, zigzags for the Copa América. Eleven mowers cut it into the pitch, its trophy's
  made of it, and it closes over the picture between one part and the next (`cuWipe`). The colours are the same everywhere.
- **Its parts** (`CUP`): pick, team, open, bracket, tactics, walk, match, lift, lost. `cuGo` goes to one, `cuCutTo` does it with the wipe.
- **The brackets**: the World Cup's lies on the grass, in from both goal lines to the cup in the middle. The Euros' goes from one goal to the cup in the other. The Copa
  América's hangs in the stand as banners.
- **Its scenes** (`CUS`) are made like the ends of a shoot-out (`ENDS`): `init` puts everyone in place, `tick` moves them, `cam` films it. Lose the final and your captain
  walks past the cup, whichever one it is.
  - World Cup: the teams walk out between two enormous flags. Win it and you hold to lift the cup, or let go early to tease the others.
  - Euros: the teams line up in front of a wall of cards that turns into your flag. Win it and every press passes the cup on, till all eleven have lifted it.
  - Copa América: they run out through a storm of paper, with the drums going. Win it and you're carried round on two team-mates' shoulders, and every press bangs the drum.
- **The trophies** (`cuTrophy`) are our own: eleven gold blades of grass, a square silver cup with long straight handles, and a silver bowl with a zigzag rim. Every
  round you win polishes one more of the bands.
- The fans wave their countries' real flags in a cup (`cuFans`). Another cup would be one more line in `CUPS`, with its own shape, bracket, trophy and scenes.

## Tactics

Only for your team, in any full match: a friendly, or a cup with full matches. There's a "Tactics" button at the top right while you play, a key (T, `tac` in `PRESETS`) and a button in
the pause menu, and in a cup it's on the bracket next to "Play". In `game.js` they come right after the cups.

- **When** (`cuTacAsk`, `cuTacTime`): straight away. If a goal, a replay, a foul or a penalty is being shown or settled, or a shot's on its way, it opens as soon as that's over: the button's
  yellow until then, and pressing it again calls it off. Afterwards the match stands still for .8 seconds (`TQ.hold`) before it goes on, or you're back in the pause menu if you came from there.
- **How long they last**: the shape, the settings and who plays where stay. In a cup that's as long as the cup does, and they're saved with it (`CU.B.tac`). In a friendly every team keeps
  its own until the page is closed (`FRT`). A substitution is only for that match: in the next one whoever went off starts again (`T.inFor`, `cuAfter`). Before the first kick nobody's
  a substitute yet, so there you just change who starts.
- **The board** (`cuBoard`): a pitch marked out on the grass, with your players standing where they'll play and the substitutes below. A match that's waiting is put aside
  meanwhile, and comes back exactly as it was (`cuAside`, `cuBackTo`). It's one of the cups' parts, so in a friendly the cups are switched on just for this (`CU.fr`).
- **Shapes** (`SHAPES`): five of them, and the team's own as well if it isn't one of the five. `cuFitIn` works out who goes where in a new shape, so it asks the least of everyone.
- **Substitutes**: the five who don't start. You can use all of them, but someone who's gone off can't come back in that match. Nobody's made anew for it (`cuBringIn`): he takes over
  from the man he's on for, on the spot, so whoever has the ball still has it. He comes on fresh, and the yellow card goes off with the man who got it.
- **Three settings**, each with three choices (`TACS` has the words on the screen). `T.tac` holds -1, 0 or 1 for each of them, or is null if you haven't touched any, and then
  the game plays exactly as it does everywhere else. The computer's teams never have them.
  - Back line (`cuLine`): about five metres further back or further up, never past the ball.
  - Without the ball (`cuOrders`, `cuBlock`): **hold shape** drops back about four metres more, stays closer together and only runs back if the ball's got past them. **Press** sends two men
    to the ball instead of one, and whoever's near goes to somebody it could be passed to and stands in the way of that (`cuMarks`). Never the centre backs.
  - With the ball (`cuForward`): **stay back** keeps the full backs at home and one run at a time. **Get forward** sends the full backs and the midfielders up, with a third run.
  - Measured with a simple test player, against Normal. Press: the ball's back after 3.1 seconds instead of 4.1, and it costs them a lot more running. Hold shape: the other team gets a
    shot in 9% of its attacks instead of 18%, but has more of the ball. If you change the numbers, check that the words in `TACS` are still true.
