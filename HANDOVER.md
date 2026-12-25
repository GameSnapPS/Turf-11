# Turf Sevens: hand-over for a new Claude session

Read this first, then `README.md` (which explains every game system).

## What this is
An 11-a-side 3D football game in one web page (Three.js), modelled on Super Liquid Soccer. It's built with Claude by Lysander, who has no coding background. Keep explanations plain and short.

## Files
- `index.html`: the page, menus, settings and HUD. It loads `players.js`, `squads.js`, `model.js`, `gloves.js` and `game.js`.
- `game.js`: all the gameplay, physics, AI, camera, stadium, crowd and rendering.
- `players.js`: the old player table (stats, stronger foot, height). Only used for a team that isn't in `squads.js`.
- `squads.js`: 52 national squads made from Lysander's player spreadsheet (don't edit by hand; changed names only, real names never go in the repo). Every squad in it is a team in the game, and everything a player has comes from it:
  - The first 11 of each squad start. The other 5 are for substitutes, which aren't in the game yet. `cel` (celebration) isn't used yet either.
  - Shape and shirt numbers: `PLACE` and `formOf` in `game.js` turn each position into a spot on the pitch. Keep the position names (GK, FB, CB, CM, WM, ST): the AI goes by them.
  - Stats and traits: `statsFor`, `ST_MID`, `ownSkill`, `aimK`, `stK`. They only multiply what the level of play (`SKILL`) already does: 1 for an average player in his position, a bit more or less for the rest. Each player has his own copy of his team's level (`p.sk`).
  - Looks: `lookLike`, `HAIRSHAPE`, `BEARD` (facial hair, painted on), `MD.band` (headband), `uGirth` (build: skin deep, the skeleton doesn't change).
- `model.js`: the player body. One skinned mesh built in Blender; don't edit by hand, rebuild it with the build tools below.
- `model.js`'s build tools (beside it): `sdf.py` → `blend.py` (needs `bpy`) → `export.py` → `tidy.py` (Blender; always last) rebuild `model.js` from `rest.json`.
  Work files go to `build/model/` (or the folder in `TURF_BUILD`).
- `gloves.js`: the gloves and arms you see when you're in goal. Don't edit by hand: `gloves.py` rebuilds it (`blender --background --factory-startup --python gloves.py`, Blender 5.2; Work file: `build/gloves/gloves.blend`).
- `hands.js`: the bare hands and arms for first-person penalties, fetched only when that view's on. Don't edit by hand: `hands.py` rebuilds it the same way (work file: `build/hands/hands.blend`).
- `build.py`: inlines everything into one `build/index.html` for publishing as a single page.
- `check3d.sh`: a syntax check of `game.js`, `players.js`, `squads.js`, `model.js`, `gloves.js` and `hands.js` (`node --check`); exits non-zero on an error.
- Playwright test scripts, all in the top folder (pictures go to `shots/`):
  - `smoke.py`: crash test; exits 1 on a page error or a NaN ball, so it can gate a commit.
  - `pens.py`: penalties. `controls.py`: controls. `klab.py`: keeper save grid. `camtest.py`: cameras.
  - `actions.py`: action poses. `showcase.py`: the character sheet (set `TURF_OLD` to an old copy's folder for a before / after).
  - `netrand.py`: net escape test. `gkface.py`: keeper facing.
- Running the tests: `pip install -r requirements-dev.txt`, `python -m playwright install chromium`,
  `npm install --prefix .threejs three@0.187.0`, then e.g. `python smoke.py`. `cdnfix.py` (imported by every test)
  serves the game on port 8765 and three.js from that local copy.

## Rules (keep these)
- **Palette:** only these 10 colours.
  - `#181A1F` inkDark, `#F4EFE2` paperCream
  - `#2E8B57` turfBase, `#257347` turfStripe, `#1B4D32` turfShadow
  - `#E04836` kitVermilion, `#2B5B84` kitCobalt
  - `#E5A93C` ochreGold, `#C86D51` terracottaWarm, `#8FA3B0` slateMist

  No gradients, rgb or hsl, pure black or pure white. Flat, matte look.
- **Gameplay:** don't change gameplay, physics or balance unless asked. Visual work must not move the skeleton (reach, saves, heading all use it).
- **Before changing:** plan first when Lysander says "plan". Build only when he says "go".
- **After building:** test, then report what changed, what was tested and what's still weak.
- **Git:** commit or push only when asked.
- **Secrets:** never put secrets in the repo. The Meshy API was dropped: its free plan can't make models.

## Recently done
- Goal nets move (cloth-like panels).
- The ball flies into the stand before a goal kick.
- Keepers always face the pitch.
- The power bar is faster.
- New player body (Blender, one smooth skinned mesh).

## Open ideas, not started
- Clubs, substitutes and each player's own celebration (from Lysander's player spreadsheet).
- A better head shape, curly hair volume, finer boots and hands.
- Restyle the ball boys to match the players.
