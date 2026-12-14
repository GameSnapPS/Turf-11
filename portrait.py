import sys; sys.path.insert(0, "/home/claude/tests-3d"); import cdnfix
import asyncio, io, json
from playwright.async_api import async_playwright
from PIL import Image
# a line-up of players, filmed close and level: standing front / side / back, a keeper, a runner, a tall and a short one
OUT = sys.argv[1]; FOV = float(sys.argv[2]) if len(sys.argv) > 2 else 15; HTS = json.loads(sys.argv[3]) if len(sys.argv) > 3 else None; FOC = int(sys.argv[4]) if len(sys.argv) > 4 else -99
async def main():
    async with async_playwright() as p:
        br = await p.chromium.launch(args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
        pg = await br.new_page(viewport={'width': 1400, 'height': 560}); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto('http://127.0.0.1:8765/index.html'); await pg.wait_for_timeout(1500)
        r = await pg.evaluate("""([fov, hts, foc]) => { const S = JL.S; JL.beginMatch(0, 4, 'friendly'); S.paused = true; S.human = -1;
          document.querySelectorAll('.scr').forEach(e => e.classList.add('hidden'));
          for (let i = 0; i < 5; i++) JL.step(JL.DT);
          const CY = JL.CY, X0 = 1200, A = S.teams[0], B = S.teams[1];
          const line = [[A.players[9], Math.PI / 2], [A.players[9 - 1], 0], [A.players[7], -Math.PI / 2], [B.players[0], Math.PI / 2], [A.players[5], Math.PI / 2 + .5], [B.players[6], Math.PI / 2], [B.players[4], Math.PI / 2]];
          for (const q of S.players) { JL.placePlayer(q, 300 + q.idx * 40 + q.team.idx * 600, 200, 0); }
          line.forEach(([q, f], i) => { JL.placePlayer(q, X0 + (i - 3) * 30, CY, f); });
          if (hts) line.forEach(([q], i) => { if (hts[i] && q.st) q.st.ht = hts[i]; });
          const b = S.ball; b.x = 100; b.y = 100; b.z = 0; b.owner = null;
          // the runner: mid-stride
          const rn = line[4][0]; rn.vx = Math.cos(line[4][1]) * 230; rn.vy = Math.sin(line[4][1]) * 230;
          for (let i = 0; i < 60; i++) for (const [q] of line) JL.body(q, JL.DT);
          rn.vx = rn.vy = 0;
          const D = 420, el = .14, h = D * Math.sin(el), d = D * Math.cos(el), dp = d * (1 - 27 / h);
          JL.CAM3.fov = fov; JL.cam.fix = { x: X0 + (foc > -9 ? (foc - 3) * 30 : 0), y: CY + dp - d + 0, d: D, el };
          JL.render(); const dbg = [JL.CAM3.fov, JL.GL.cam.fov]; const url = JL.GL.r.domElement.toDataURL('image/png');
          const R = line[0][0].rig; let top = 0; return { url, dbg, o: R.o[2].toFixed(1), hc: R.hc[2].toFixed(1), ank: R.legs[0].ank[2].toFixed(1) }; }""", [FOV, HTS, FOC])
        import base64
        im = Image.open(io.BytesIO(base64.b64decode(r.pop('url').split(',')[1]))).convert('RGB'); im.save(OUT); print(r, im.size); print('ERR', errs); await br.close()
asyncio.run(main())
