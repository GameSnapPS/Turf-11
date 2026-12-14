import sys; sys.path.insert(0, "/home/claude/tests-3d"); import cdnfix
import asyncio, io, json
from playwright.async_api import async_playwright
from PIL import Image
# kick the ball out from a set place with a set velocity, then record the sequence (frames at given times)
SC = json.loads(sys.argv[1]); TIMES = json.loads(sys.argv[2]) if len(sys.argv) > 2 else [.3, .8, 1.5, 2.2, 3, 4]
CAMM = sys.argv[3] if len(sys.argv) > 3 else 'broadcast'
async def main():
    async with async_playwright() as p:
        br = await p.chromium.launch(args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
        pg = await br.new_page(viewport={'width': 960, 'height': 600}); errs = []; logs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.on('console', lambda m: logs.append(m.text[:200]) if m.type == 'error' and 'fonts' not in m.text and 'TUNNEL' not in m.text else None)
        await pg.goto('http://127.0.0.1:8765/index.html'); await pg.wait_for_timeout(1500)
        await pg.evaluate("""([sc, m]) => { JL.setCamMode(m); JL.beginMatch(0, 4, 'friendly'); const S = JL.S; S.paused = true; S.human = sc.human ? 0 : -1;
          document.querySelectorAll('.scr').forEach(e => e.classList.add('hidden'));
          for (let i = 0; i < 100; i++) JL.step(JL.DT); S.phase = 'play';
          const b = S.ball, T = S.teams[sc.team || 0]; b.owner = null; b.x = sc.x; b.y = sc.y; b.z = sc.z || 0; b.vx = sc.vx; b.vy = sc.vy; b.vz = sc.vz || 0; b.gf = 1;
          b.last = T.players[5]; b.lastTeam = T.idx; b.fromSet = 0; if (sc.tkp) { const q = S.teams[sc.tkt].players[7]; q.x = sc.tkp[0]; q.y = sc.tkp[1]; } for (let i = 0; i < 4; i++) JL.camTick(1/60); }""", [SC, CAMM])
        ims = []; t = 0
        if (len(sys.argv) > 4): await pg.evaluate('() => { window.__fix = true; window.__fixd = %s; }' % ('true' if sys.argv[4] == 'dead' else 'false'))
        for T in TIMES:
            n = int(round((T - t) * 60)); t = T
            info = await pg.evaluate("""n => { const S = JL.S; for (let i = 0; i < n; i++) { JL.step(JL.DT); JL.camTick(JL.DT); JL.crowdTick(JL.DT); } if (window.__fixd && JL.BB.dead.length) { const D = JL.BB.dead[0]; JL.cam.fix = { x: D.x, y: D.y + 60, d: 520, el: .45 }; } else if (window.__fix) { const R0 = S.restart, k = R0 ? R0.bb : JL.BB.boys[1], tx = (k.x + (R0 ? R0.taker.x : k.x)) / 2, ty = (k.y + (R0 ? R0.taker.y : k.y)) / 2; JL.cam.fix = { x: tx, y: ty + 20, d: 420, el: .38 }; } JL.render();
              const R = S.restart, b = S.ball; return { ph: S.phase, st: R ? R.stage : '-', kind: R ? R.kind : '-', ball: [b.x|0, b.y|0, b.z|0], carry: b.carry ? b.carry.st : '', dead: JL.BB.dead.map(d => [d.st, d.x|0, d.y|0, d.z|0]), tk: R ? [R.taker.x|0, R.taker.y|0] : null, gb: [JL.GL.ball.visible, JL.GL.ball.position.x|0, JL.GL.ball.position.y|0, JL.GL.ball.position.z|0], bb: JL.BB.boys.map((k, i) => k.task || k.give || !k.spare ? i + ":" + (k.task ? k.task.kind : "") + (k.give ? "G" : "") + (k.spare ? "S" : "") + "@" + (k.x|0) + "," + (k.y|0) : "").filter(x => x) }; }""", n)
            print(T, json.dumps(info), flush=True)
            ims.append(Image.open(io.BytesIO(await pg.screenshot())).convert('RGB').resize((480, 300)) if not __import__('os').environ.get('FULL') else Image.open(io.BytesIO(await pg.screenshot())).convert('RGB').resize((960,600)))
        W0, H0 = ims[0].size; cols = 3 if W0 < 900 else 2; im = Image.new('RGB', (W0 * cols, H0 * ((len(ims) + cols - 1) // cols)))
        for i, x in enumerate(ims): im.paste(x, (i % cols * W0, i // cols * H0))
        im.save('/home/claude/shots/out_seq.png'); print('ERR', errs, logs[:3]); await br.close()
asyncio.run(main())
