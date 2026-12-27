# Controls

Back to [[Turf 11]]

Two key layouts (classic and arrows), changeable in the settings menu.

- Move, and three buttons: pass, shoot, sprint. At a corner, shoot is the cross
- **Smart pass** (`smartPass` in `game.js`): you aim, Pass picks the ball. Out wide near their box, aiming in, with a team-mate in the box: a cross (or a low cut-back if he's close and clear). A runner who'd reach the space ahead of him first: a through ball (`runSpot`). Somebody in the way and your man free: lifted over. Anything else: the normal pass. Set pieces, throw-ins and the computer's teams don't use it
- Shoot: hold for power; tap twice for a power shot; tap once when the keeper's well off his line to chip him; slide tackle without the ball
- Switch player: no key. Without the ball, push a new direction and you get the nearest player who'd be running at the ball that way (push left: the one just right of the ball). He stays yours while you hold it, and when you're right by the ball. A player between the ball and your goal is harder to lose, so you can drop back. It also looks again by itself, for the way you're already pushing, when they pass or your man's beaten: only for somebody clearly better placed, never mid-challenge, and rarely a centre back. (`aimSwitch`, `aimPick` in `game.js`)
- Sprint: **tap**, not hold; faster taps go faster: [[Dribbling and tap-to-sprint]]. No layout uses Shift for it (tapping Shift brings up Windows' Sticky Keys).
- Tactics: **T**, or the button at the top right: [[Tactics]]. The key can be changed like the others
- Shield: let go of the keys with the ball and a defender close: he turns to keep his body in between, slowly enough to be got round (`shield`, numbers in `SHD`)
- Skills: no buttons. Change direction sharply close to a defender: [[Dribbling and tap-to-sprint]]

Related: [[Players and AI]], [[Ball and physics]].
