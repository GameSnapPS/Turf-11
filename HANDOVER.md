# Turf 11: hand-over for a new Claude session

Read this first, then `README.md` (which explains every game system).

## What this is
An 11-a-side 3D football game in one web page (Three.js), modelled on Super Liquid Soccer. It's built with Claude by Lysander, who has no coding background. Keep explanations plain and short.

## Files
- `index.html`: the page: menus, settings, and the score and key bar in a match. It loads `look.css`, `look.js`, `players.js`, `squads.js`, `crowd.js`, `model.js`, `gloves.js` and `game.js`.
- `look.css`: every style. The colours are at the top. `--u` is one step of size: it's 1px on a normal window and grows on a big screen, so write new sizes as `calc(var(--u)*n)`.
- `look.js`: the flags (`FLAGS`, one small drawing for each team code, so a new team needs one), the sound icons, and the shapes of the name that's painted on the pitch.
- `lettering.html`: makes our own letters, the fonts "Turf 11" and "Turf 11 Clock". Change a letter there, open the page in a browser, and copy the two lines it gives you over the two font lines at the top of `look.css`.
- `game.js`: all the gameplay, physics, AI, camera, stadium, crowd and rendering.
- `players.js`: the old player table (stats, stronger foot, height). Only used for a team that isn't in `squads.js`.
- `squads.js`: 52 national squads made from Lysander's player spreadsheet (don't edit by hand; changed names only, real names never go in the repo). Every squad in it is a team in the game, and everything a player has comes from it:
  - The first 11 of each squad start. The other 5 are the substitutes: you can bring them on in any full match (`cuMen`, "Tactics" in `README.md`). `cel` (celebration) isn't used yet.
  - Shape and shirt numbers: `PLACE` and `formOf` in `game.js` turn each position into a spot on the pitch. Keep the position names (GK, FB, CB, CM, WM, ST): the AI goes by them.
  - Stats and traits: `statsFor`, `ST_MID`, `ownSkill`, `aimK`, `stK`. They only multiply what the level of play (`SKILL`) already does: 1 for an average player in his position, a bit more or less for the rest. Each player has his own copy of his team's level (`p.sk`).
  - Looks: `lookLike`, `HAIRSHAPE`, `BEARD` (facial hair, painted on), `MD.band` (headband), `uGirth` (build: skin deep, the skeleton doesn't change).
- `crowd.js`: what's written on the banners, the tifos (for everyone or one team), how the stands are split, and what makes the fans boo or go home. Made to be edited by hand. The game still runs without it. How it all works: "Stadium and crowd" in `README.md`.
- `model.js`: the player body. One skinned mesh built in Blender; don't edit by hand, rebuild it with the build tools below.
- `model.js`'s build tools (beside it): `sdf.py` → `blend.py` (needs `bpy`) → `export.py` → `tidy.py` (Blender; always last) rebuild `model.js` from `rest.json`.
  Work files go to `build/model/` (or the folder in `TURF_BUILD`).
- `gloves.js`: the gloves and arms you see when you're in goal. Don't edit by hand: `gloves.py` rebuilds it (`blender --background --factory-startup --python gloves.py`, Blender 5.2; Work file: `build/gloves/gloves.blend`).
- `hands.js`: the bare hands and arms for first-person penalties, fetched only when that view's on. Don't edit by hand: `hands.py` rebuilds it the same way (work file: `build/hands/hands.blend`).
- `build.py`: inlines everything into one `build/index.html` for publishing as a single page.
- `check3d.sh`: a syntax check of `game.js`, `look.js`, `players.js`, `squads.js`, `crowd.js`, `model.js`, `gloves.js` and `hands.js` (`node --check`); exits non-zero on an error.
- Playwright test scripts, all in the top folder (pictures go to `shots/`):
  - `smoke.py`: crash test; exits 1 on a page error or a NaN ball, so it can gate a commit.
  - `pens.py`: penalties. `controls.py`: controls. `klab.py`: keeper save grid. `camtest.py`: cameras.
  - `actions.py`: action poses. `showcase.py`: the character sheet (set `TURF_OLD` to an old copy's folder for a before / after).
  - `netrand.py`: net escape test. `gkface.py`: keeper facing.
- Running the tests: `pip install -r requirements-dev.txt`, `python -m playwright install chromium`,
  `npm install --prefix .threejs three@0.187.0`, then e.g. `python smoke.py`. `cdnfix.py` (imported by every test)
  serves the game on port 8765 and three.js from that local copy.

## Rules (keep these)
- **Look:** daylight, angular and simple: navy, white and yellow on green grass, the same on every screen. Only these colours (`PAL` in `game.js`, whose names are from the first look, and the top of `look.css`).
  - `#1B3A66` navy: bars, letters, outlines. `#FFFFFF` white. `#FFD338` yellow: you, and whatever's picked
  - `#2C66A8` blue: walls, a button under the mouse. `#9FD6F0` sky. `#A9BAC4` pale blue-grey: concrete, nets, what you can't press
  - `#56A84B` and `#4B9A43` grass, `#2F6E37` the ground round it
  - `#E04836` red: cards, a miss. `#2B5B84` deep blue: some of the fans

  People and kits have their own colours (`KIT` in `game.js`), so changing the screens never changes a team.
  Corners are cut at our angle (two up, one across), never rounded. Flat colour: no gradients, soft shadows or see-through panels. Each menu is one navy bar along the bottom, with a match going on behind it. Few words.
- **Gameplay:** don't change gameplay, physics or balance unless asked. Visual work must not move the skeleton (reach, saves, heading all use it).
- **Before changing:** plan first when Lysander says "plan". Build only when he says "go".
- **After building:** test, then report what changed, what was tested and what's still weak.
- **Git:** commit or push only when asked.
- **Secrets:** never put secrets in the repo. The Meshy API was dropped: its free plan can't make models.

## Recently done
- Three cups, each with its own shape, bracket, scenes and trophy: the World Cup (32 teams), the Euros (16) and the Copa América (8). Full matches or a shoot-out every round, saved as you go. How they work: "Cups" in `README.md`.
- Tactics in any full match: your shape, who plays where, substitutes and three settings, on a board you get to with the button at the top right, T, the pause menu or a cup's bracket. How they work: "Tactics" in `README.md`.
- A match starts about three times faster: the players' shader isn't built again each time (`GONE`), and the shirts and banners are painted in memory (`INMEM`).
- A new look: daylight colours, our own angular letters, a flag for every team, a match going on behind every menu.
- Goal nets move (cloth-like panels).
- The ball flies into the stand before a goal kick.
- Keepers always face the pitch.
- The computer holds its shape in your half and presses in spells ("Pressing" in `notes/Players and AI.md`).
- Keepers come off their line, with their own animation for each move, and a single tap chips them ("Coming off his line" in `README.md`).
- The power bar is faster.
- New player body (Blender, one smooth skinned mesh).

## Open ideas, not started
- Clubs and each player's own celebration (from Lysander's player spreadsheet).
- A better head shape, curly hair volume, finer boots and hands.
- Restyle the ball boys to match the players.
