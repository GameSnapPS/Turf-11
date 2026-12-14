import sys; sys.path.insert(0, "/home/claude/tests-3d"); import cdnfix
import asyncio, json
from playwright.async_api import async_playwright
JS = r'''() => {
  const JL = window.JL, S = JL.S, tally = { human: [0, 0], ai: [0, 0], humanRes: {}, aiRes: {} };
  for (let r = 0; r < 14; r++) {
    JL.beginPens(r % 18, (r + 6) % 18);
    let steps = 0, aimed = false;
    while (S.phase !== 'full' && steps < 60 * 300) {
      const P = S.pens;
      if (P.stage === 'aim' && P.humanShoots && P.t > .5) {
        if (!aimed) { P.aimY = JL.PH / 2 + (Math.random() < .5 ? -1 : 1) * 80; aimed = true; JL.pressed.KeyJ = true; JL.keys.KeyJ = true; }
        if (P.charging && P.power >= .8) { JL.keys.KeyJ = false; JL.released.KeyJ = true; }
      }
      if (P.stage !== 'aim') aimed = false;
      const before = P.stage;
      JL.step(JL.DT); steps++;
      if (before === 'flight' && P.stage === 'result') {
        const ok = P.kicks[P.shootT][P.kicks[P.shootT].length - 1];
        const who = P.shootT === 0 ? 'human' : 'ai';
        tally[who][0] += ok ? 1 : 0; tally[who][1]++;
        const res = document.getElementById('banner').textContent; tally[who + 'Res'][res] = (tally[who + 'Res'][res] || 0) + 1;
      }
    }
  }
  return tally;
}'''
async def main():
    async with async_playwright() as p:
        br = await p.chromium.launch(args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']); pg = await br.new_page()
        errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto('http://127.0.0.1:8765/index.html'); await pg.wait_for_timeout(800)
        print(json.dumps(await pg.evaluate(JS))); print('ERR', errs)
        await br.close()
asyncio.run(main())
