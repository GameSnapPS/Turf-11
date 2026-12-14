import sys, os; sys.path.insert(0, "/home/claude/tests-3d"); import cdnfix
# the three cameras in set situations: screenshots, one row per camera
import asyncio, io
from playwright.async_api import async_playwright
from PIL import Image
MODES = ('broadcast', 'tele', 'close', 'wide')
VW, VH = int(os.environ.get('VW', 960)), int(os.environ.get('VH', 600))
STEP = "n => { JL.S.paused = true; for (let i = 0; i < n; i++) { JL.step(JL.DT); JL.camTick(JL.DT); } JL.render(); }"
SC = {
 'play': r'''m => { JL.setCamMode(m); JL.beginMatch(0, 4, 'friendly'); }''', 'play_n': 900,
 'break': r'''m => { JL.setCamMode(m); JL.beginMatch(0, 4, 'friendly'); for (let i = 0; i < 100; i++) JL.step(JL.DT);
   const S = JL.S, T = S.teams[0], p = T.players[9], b = S.ball, PW = JL.PW, CY = JL.PH / 2;
   for (const q of S.players) if (q !== p && !q.gk) { q.x = q.team === T ? PW * .35 : PW * .42; q.y = 200 + q.idx * 140; }
   p.x = PW * .5; p.y = CY + 150; p.vx = T.dir * 250; p.vy = 0; b.owner = p; b.x = p.x + 16 * T.dir; b.y = p.y; T.ctl = p; JL.keys[T.dir === 1 ? 'KeyD' : 'KeyA'] = true; }''', 'break_n': 80,
 'near': r'''m => { JL.setCamMode(m); JL.beginMatch(0, 4, 'friendly'); for (let i = 0; i < 100; i++) JL.step(JL.DT); const S = JL.S, p = S.teams[0].players[7], b = S.ball; p.x = JL.PW * .6; p.y = JL.PH - 25; b.owner = p; b.x = p.x + 10; b.y = p.y; S.teams[0].ctl = p; }''', 'near_n': 90,
 'far': r'''m => { JL.setCamMode(m); JL.beginMatch(0, 4, 'friendly'); for (let i = 0; i < 100; i++) JL.step(JL.DT); const S = JL.S, p = S.teams[0].players[7], b = S.ball; p.x = JL.PW * .6; p.y = 25; b.owner = p; b.x = p.x + 10; b.y = p.y; S.teams[0].ctl = p; S.human = -1; }''', 'far_n': 40,
 'corner': r'''m => { JL.setCamMode(m); JL.beginMatch(0, 4, 'friendly'); for (let i = 0; i < 100; i++) JL.step(JL.DT); JL.startRestart('corner', 0, JL.S.teams[0].dir === 1 ? JL.PW : 0, 0); }''', 'corner_n': 70,
 'pens': r'''m => { JL.setCamMode(m); JL.beginPens(0, 4); }''', 'pens_n': 150,
 'goal': r'''m => { JL.setCamMode(m); JL.beginMatch(0, 4, 'friendly'); for (let i = 0; i < 100; i++) JL.step(JL.DT);
   const S = JL.S, T = S.teams[0], p = T.players[9], b = S.ball, PW = JL.PW, CY = JL.PH / 2, gx = T.dir === 1 ? PW : 0;
   p.x = gx - T.dir * 150; p.y = CY + 60; b.owner = null; b.x = gx - T.dir * 20; b.y = CY + 70; b.z = 10; b.vx = T.dir * 600; b.vy = 0; b.vz = 0; b.last = p; S.ball.lastTeam = 0; }''', 'goal_n': 100,
 'power': r'''m => { JL.setCamMode(m); JL.beginMatch(0, 4, 'friendly'); for (let i = 0; i < 100; i++) JL.step(JL.DT);
   const S = JL.S, T = S.teams[0], p = T.players[9], b = S.ball, PW = JL.PW, CY = JL.PH / 2, gx = T.dir === 1 ? PW : 0;
   for (const q of S.players) if (q !== p && !q.gk) { q.x = PW / 2; q.y = 100 + q.idx * 150; }
   p.x = gx - T.dir * 620; p.y = CY; p.vx = p.vy = 0; b.owner = p; b.x = p.x + 18 * T.dir; b.y = p.y; T.ctl = p; p.gotBallAt = S.now - 1;
   for (let i = 0; i < 150; i++) { p.x = gx - T.dir * 620; p.y = CY; p.vx = p.vy = 0; JL.step(JL.DT); JL.camTick(JL.DT); }
   const P = k => { JL.keys[k] = true; JL.pressed[k] = true; }, R = k => { JL.keys[k] = false; JL.released[k] = true; };
   P('KeyJ'); for (let i = 0; i < 4; i++) { JL.step(JL.DT); JL.camTick(JL.DT); } R('KeyJ'); for (let i = 0; i < 4; i++) { JL.step(JL.DT); JL.camTick(JL.DT); } P('KeyJ'); JL.step(JL.DT); R('KeyJ'); }''', 'power_n': 6,
}
async def main():
    names = sys.argv[1:] or ['play', 'break', 'corner', 'pens', 'goal', 'power']
    async with async_playwright() as p:
        br = await p.chromium.launch(args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
        pg = await br.new_page(viewport={'width': VW, 'height': VH}); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto('http://127.0.0.1:8765/index.html'); await pg.wait_for_timeout(1800)
        for n in names:
            row = []
            for m in MODES:
                await pg.evaluate(SC[n], m)
                await pg.evaluate("() => document.querySelectorAll('.scr').forEach(e => e.classList.add('hidden'))")
                await pg.evaluate(STEP, SC[n + '_n'])
                info = await pg.evaluate("() => ({ ph: JL.S.phase, lean: Math.round(JL.cam.lean || 0), d: Math.round(JL.cam.d), zf: +(JL.cam.zf || 1).toFixed(2) })")
                print(n, m, info, flush=True)
                await pg.evaluate("() => { for (const k in JL.keys) JL.keys[k] = false; }")
                row.append(Image.open(io.BytesIO(await pg.screenshot())).convert('RGB').resize((VW // 2, VH // 2)))
            im = Image.new('RGB', (VW // 2 * 2, VH // 2 * 2)); [im.paste(r, (i % 2 * VW // 2, i // 2 * VH // 2)) for i, r in enumerate(row)]; im.save(f'/home/claude/shots/cam_{n}.png')
        print('ERR', errs)
        await br.close()
if __name__ == "__main__": asyncio.run(main())
