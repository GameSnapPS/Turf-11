# Player model

Back to [[Turf 11]]

- One smooth body with a skeleton (13 bones), made to match the reference sheet.
- Built by scripts: `sdf.py` (sculpt) → `blend.py` (Blender cleanup) → `export.py` (writes `model.js`) → `tidy.py` (always last; the game needs what it adds). Don't edit `model.js` by hand.
- Variety: 8 skin tones, 18 hair shapes for the 24 hairstyles in `squads.js`, hair colours, heights, 6 kinds of beard, headbands, and slim, normal or strong builds.
- **Weak spots:** slightly rough folds right under the armpit when an arm is straight up, mitten-like hands.

Related: [[Animations]], [[Camera and stadium]]. Ideas: [[To-do and ideas]].
- The normals in `model.js` point inwards, so `modelInit` turns them round as it loads. If the model is ever rebuilt with them pointing outwards, take that minus sign out.
- Skin under the kit is coloured like the kit (`cut` in `model.js`, used in `kitMaterial`). The light bouncing off the grass is nearly neutral on people (`SOFT` in `game.js`), so pale shirts don't look stained green.
