#!/bin/bash
# syntax check of the game's scripts (game.js is an ES module, so it's checked as .mjs); fails if any has an error
cd "$(dirname "$0")" || exit 1
T=$(mktemp -d) && cp game.js "$T/game.mjs" && node --check "$T/game.mjs" && node --check look.js && node --check players.js && node --check squads.js && node --check crowd.js && node --check model.js && node --check gloves.js && node --check hands.js && echo SYNTAX_OK
R=$?; rm -rf "$T"; exit $R
