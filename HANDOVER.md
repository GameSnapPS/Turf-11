# Turf Sevens: hand-over for a new Claude session

Read this first, then `README.md` (which explains every game system).

## What this is
An 11-a-side 3D football game in one web page (Three.js), modelled on Super Liquid Soccer. It's built with Claude by Lysander, who has no coding background. Keep explanations plain and short.

## Files
- `index.html`: the page, menus, settings and HUD. It loads `players.js`, `model.js` and `game.js`.
- `game.js`: all the gameplay, physics, AI, camera, stadium, crowd and rendering.
- `players.js`: the player database: stats, stronger foot (`foot`, `wf`), height (`ht`, in metres).
- `model.js`: the player body. One skinned mesh built in Blender; don't edit by hand, rebuild it with `tools/model/`.
- `tools/build.py`: inlines everything into one `index.html` for publishing (paths inside point at the old workspace: adjust them).
- `tools/check3d.sh`: a syntax check (`node --check`).
- `tools/model/`: `sdf.py` → `blend.py` (needs `pip install bpy`) → `export.py` rebuilds `model.js`.
- `tests/`: Playwright test scripts used so far (written for the old workspace, so fix the paths and the local server port before use).
  - `smoke.py`: crash test.
  - `pens.py`: penalties.
  - `controls.py`: controls.
  - `klab.py`: keeper save grid.
  - `camtest.py`: cameras.
  - `actions.py`: action poses.
  - `showcase.py`: the character sheet.
  - `netrand.py`: net escape test.
  - `gkface.py`: keeper facing.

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
- Player variety: skin tones, more hairstyles, beards, builds. Skin tones clash with the 10-colour palette: ask Lysander first.
- A better head shape, curly hair volume, finer boots and hands.
- Restyle the ball boys to match the players.
