import sys, os; import cdnfix
import asyncio, json
from playwright.async_api import async_playwright
JS = r'''() => {
  const JL = window.JL, S = JL.S, out = [];
  for (let m = 0; m < 3; m++) {
    JL.startMatch(m * 3, m * 3 + 5, { demo: true, mode: 'test' }); S.matchLen = 400;
    let nan = false, maxZ = 0, n = 0;
    for (let i = 0; i < 60 * 180; i++) { JL.step(JL.DT); const b = S.ball; if (![b.x, b.y, b.z, b.vx, b.vy, b.vz, b.spin, b.gf].every(Number.isFinite)) { nan = true; break; } if (!b.owner) maxZ = Math.max(maxZ, b.z); if (S.teams.length && S.phase === 'full') break; }
    out.push({ score: S.teams[0].score + '-' + S.teams[1].score, shots: S.stats.shots, finesse: S.stats.finesse, power: S.stats.power, saves: S.stats.saves, nan, maxZ: Math.round(maxZ) });
  }
  return out;
}'''
async def main():
    async with async_playwright() as p:
        br = await p.chromium.launch(args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']); pg = await br.new_page(viewport={'width': 900, 'height': 600})
        errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(os.environ.get('TURL', 'http://127.0.0.1:8765/index.html')); await pg.wait_for_timeout(1500)
        res = await pg.evaluate(JS)
        print(json.dumps(res))
        print('ERR', errs)
        await br.close()
    # fail (exit code 1) on a page error or a ball that went NaN, so this can gate a commit
    bad = errs or [m for m in res if m['nan']]
    if bad: print('SMOKE FAILED'); sys.exit(1)
    print('SMOKE OK')
asyncio.run(main())
