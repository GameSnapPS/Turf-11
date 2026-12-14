#!/bin/bash
cp /home/claude/repo/game.js /tmp/game.mjs && node --check /tmp/game.mjs && node --check /home/claude/repo/players.js && echo SYNTAX_OK
