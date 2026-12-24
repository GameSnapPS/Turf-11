# Goal celebrations and the goal replay

After a goal in a match: about 1.4 s of the real thing, a celebration (5-7 s), the goal again (7-9 s), then the kick-off. A click, Space or Enter skips
whichever part is on. Settings > "After a goal": Celebration + replay / Replay / Off (Off is the old 3.6 s, exactly as it was). Saved as `jl-goals`.
An own goal has no celebration, only the replay. The match behind the menu has neither.

## The moves
`CELS` in game.js: 67 of them (the moonwalk, speed skating and belly slide went: nobody slides), plus four of the shootout endings (`CEL_ENDS`: lift, fans, slide, knees). They're dealt like cards, so none comes round again until
all have been seen. Each is one entry: name, length, a function that poses him, then options (how many mates join in, where, how far the camera is).
The options are explained above the list. `HH(p, right, left)` puts his hands somewhere, measured from his hips.

The name comes up on screen as it starts.

Left out on purpose: taking the shirt off (that's a booking) and offensive gestures.

## Fairness
The clock's stopped. Everyone's put back for the kick-off as before, and as tired as they'd have been after the old 3.6 s (`gsTired`; an estimate, a few
hundredths out).

## The replay
Uses the foul replays' recording, now 5.5 s long and running on for 1 s after the goal. It also records free kicks and corners while the taker's ready, and
penalties from the spot, so the run-up's there. Two shots: from behind the scorer, then slower from behind the net or by the post. The net is swung again by the
recorded ball. If a goal comes within .3 s of a restart there's nothing to show, and it goes straight to the kick-off.
