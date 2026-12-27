# Phones and touch

Same game, same files. Touch controls come on by themselves if a finger is the device's main pointer, or at the first touch; pressing a playing key turns
them off. Code: the "touch" block in game.js (`TCH`), and `#touch` in index.html.

- **Stick:** appears wherever the left thumb lands. It gives a direction, never a slower run, so it's the same as the keys but in any direction.
- **Buttons:** Pass, Shoot (says Slide when they have the ball), Sprint. They act exactly like the keys. Holding Sprint is like tapping it
  steadily (about 200 against 160 for a normal run); tapping fast is still quickest (about 240).
- **Penalties:** tap and hold anywhere to shoot. In goal, drag anywhere: the gloves move as the finger does, from where they are.
- **Tactics:** a button at the top right, below the other two if you hold the phone upright ([[Tactics]]).
- **Scenes:** the controls go away, and taps in the first .7 s don't skip, so a thumb still going from the match can't.
- **Upright or sideways:** both work. Upright the camera is further back and the minimap is at the top.
- **Full screen:** a button on the menu and pause screens, where the browser allows it (iPhones don't).
- Leaving the page pauses the match. Phones get a smaller shadow map.