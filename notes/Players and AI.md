# Players and AI

Back to [[Turf 11]]

- 52 national teams, 11 players a side. Each player has his own number, position, stats, traits, stronger foot, height and looks, from the player database (`squads.js`).
- Stats and traits nudge the level you play at: an average player for his position plays exactly at that level, a better one a bit above it.
- The computer-controlled players decide when to pass, dribble, shoot, press and tackle (in `game.js`).
- You control one player at a time and can switch (see [[Controls]]).
- Formations are lists of positions (`FORMS` in `game.js`). Each team plays its own shape (4-2-3-1, 4-3-3, 3-4-3, 4-4-2, a diamond, 5-4-1, 3-5-2 or 5-3-2), worked out from its players' positions (`formOf`). Jobs go by position, not by formation, so a new shape mostly just needs its own list.
- Movement off the ball (`teamBrain` in `game.js`), a few times a second for the side with the ball:
  - Coming short: one player offers a pass, two when the man on the ball is pressed, each at a different angle. The easy computer team only sends one.
  - Finding a gap: everyone else shifts a few steps to where a pass can reach them.
  - They keep their attacking shape while a pass is on its way, and the other side keeps its defending shape.
  - Still to come: see [[To-do and ideas]].
- Keepers have their own dives and saves (the eight dives are in [[Animations]]).
- How they look: [[Player model]]. How they move: [[Animations]]. The ball: [[Ball and physics]].
