import sys; sys.path.insert(0, "/home/claude/tests-3d"); import cdnfix
import asyncio, io, json, base64
from playwright.async_api import async_playwright
from PIL import Image
# play matches and grab a close picture the first time each thing happens: a dive, a slide, a fall, a held ball, a throw-in, a celebration
async def main():
    async with async_playwright() as p:
        br = await p.chromium.launch(args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
        pg = await br.new_page(viewport={'width': 700, 'height': 460}); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto('http://127.0.0.1:8765/index.html'); await pg.wait_for_timeout(1500)
        r = await pg.evaluate("""() => { const S = JL.S, got = {}, want = ['dive', 'slide', 'fallen', 'gkhold', 'throw', 'celebrate', 'header'];
          const shoot = (q, key) => { const R = q.rig; const x = R ? R.o[0] : q.x, y = R ? R.o[1] : q.y; JL.CAM3.fov = 16; JL.cam.fix = { x, y: y - 40, d: 330, el: .32 }; JL.render(); got[key] = JL.GL.r.domElement.toDataURL('image/jpeg', .85); JL.cam.fix = null; };
          for (let m = 0; m < 6 && want.some(k => !got[k]); m++) {
            JL.beginMatch(m % 2, (m + 3) % 6, 'friendly'); S.paused = true; S.human = -1;
            for (let i = 0; i < 60 * 150 && want.some(k => !got[k]); i++) { JL.step(JL.DT);
              if (i % 3) continue;
              for (const q of S.players) {
                if (!got.dive && q.state === 'dive' && q.dv && S.now - q.dv.at > .18) shoot(q, 'dive');
                if (!got.slide && q.state === 'slide' && q.stT < q.stN * .6) shoot(q, 'slide');
                if (!got.fallen && q.state === 'fallen') shoot(q, 'fallen');
                if (!got.gkhold && q.gk && q.holding && S.phase === 'play') shoot(q, 'gkhold');
                if (!got.header && q.jz > 6) shoot(q, 'header');
              }
              const R = S.restart; if (!got.throw && R && R.kind === 'throw' && R.stage === 'ready') shoot(R.taker, 'throw');
              if (!got.celebrate && S.phase === 'goal' && S.celebrate && S.celebrate.scorer && S.phaseT < 2.2) shoot(S.celebrate.scorer, 'celebrate');
            }
          }
          return got; }""")
        ims = []
        for k, v in r.items(): ims.append((k, Image.open(io.BytesIO(base64.b64decode(v.split(',')[1]))).convert('RGB').resize((420, 276))))
        sheet = Image.new('RGB', (420 * 4, 276 * 2), 'white')
        from PIL import ImageDraw
        for i, (k, im) in enumerate(ims): sheet.paste(im, (i % 4 * 420, i // 4 * 276)); ImageDraw.Draw(sheet).text((i % 4 * 420 + 6, i // 4 * 276 + 4), k, fill=(255, 255, 0))
        sheet.save('/home/claude/shots/actions.png'); print(list(r.keys()), 'ERR', errs); await br.close()
asyncio.run(main())
