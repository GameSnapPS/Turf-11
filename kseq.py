import sys, os; sys.path.insert(0, "/home/claude/tests-3d"); import cdnfix
# keeper action pictures: a shot is set up like klab, then frames are rendered from a chosen camera every few ticks
# usage: kseq.py  (env CASE=name to pick one)
import asyncio, json, io
from playwright.async_api import async_playwright
from PIL import Image, ImageDraw
SETUP = r'''([C]) => {
  window.requestAnimationFrame = () => 0;
  const JL = window.JL, S = JL.S, PW = JL.PW, CY = JL.PH / 2, GW = JL.GW; S.diff = C.diff || 'normal';
  JL.beginMatch(0, 4, 'friendly'); for (let j = 0; j < 100; j++) JL.step(JL.DT);
  const T = S.teams[0], O = S.teams[1], p = T.players[9], b = S.ball, gx = T.dir === 1 ? PW : 0, k = O.players[0];
  for (const q of S.players) if (q !== k && q !== p) { q.x = PW / 2 + (q.team === T ? -300 : 300); q.y = 100 + q.idx * 150; }
  p.x = gx - T.dir * C.dx; p.y = CY + (C.off || 0); p.vx = p.vy = 0; p.face = Math.atan2(CY - p.y, gx - p.x);
  b.owner = p; b.x = p.x + Math.cos(p.face) * 18; b.y = p.y + Math.sin(p.face) * 18; T.ctl = p; S.clock = 10; p.gotBallAt = S.now - 1;
  k.x = gx - T.dir * 40; k.y = CY;
  for (let j = 0; j < 90; j++) JL.step(JL.DT);
  ['hud','tr','hint','toast','banner','pdots'].forEach(i => { const e = document.getElementById(i); if (e) e.classList.add('hidden'); });
  document.querySelectorAll('.scr').forEach(e => e.classList.add('hidden'));
  b.owner = null; b.x = p.x + Math.cos(p.face) * 16; b.y = p.y + Math.sin(p.face) * 16; b.z = 0;
  const ty = C.at === 'keeper' ? k.y + (C.dy || 0) : CY + (C.side || 1) * (GW / 2 - (C.inset ?? 14));
  JL.shootAt(p, gx, ty, C.pow ?? .7, 0, C.kind || 'normal', { q: 1, h: C.h });
  window.__k = k; window.__gx = gx; window.__dir = T.dir;
  return { gx, kx: k.x };
}'''
SHOT = r'''([view, n, dist]) => {
  const JL = window.JL, S = JL.S, GL = JL.GL, k = window.__k, gx = window.__gx, CY = JL.PH / 2;
  for (let i = 0; i < n; i++) JL.step(JL.DT);
  JL.render(); JL.ctx.clearRect(0, 0, 5000, 5000);
  const cam = GL.cam, fx = -window.__dir;   // the field is this way from the keeper's goal (in x)
  const D = dist || 260;
  if (view === 'front') { cam.position.set(gx + fx * D, 34, CY); cam.lookAt(gx + fx * 30, 28, CY); }
  else if (view === 'high') { cam.position.set(gx + fx * D, 105, CY + 40); cam.lookAt(gx + fx * 40, 22, CY); }
  else if (view === 'side') { cam.position.set(gx + fx * 60, 30, CY + D); cam.lookAt(gx + fx * 40, 26, CY); }
  else if (view === 'match') { JL.camTick(JL.DT * n); JL.render(); return { st: k.state, plan: '', hold: k.holding, hips: k.rig ? Math.round(k.rig.o[2]) : 0, bz: Math.round(S.ball.z), last: S.ball.last === k ? 'K' : '' }; }
  cam.updateMatrixWorld(); GL.r.render(GL.scene, cam);
  const K = k.ka, b = S.ball;
  return { st: k.state, plan: K && K.plan ? K.plan.kind + ':' + (K.plan.phase || '') : '', hold: k.holding, hips: k.rig ? Math.round(k.rig.o[2]) : 0, ky: Math.round(k.y - CY), bz: Math.round(b.z), by: Math.round(b.y - CY), last: b.last === k ? 'K' : '' };
}'''
CASES = {
  'mid_low':  dict(dx=450, inset=40, h=10, pow=.7),
  'mid_high': dict(dx=720, inset=30, h=48, pow=.9),
  'top':      dict(dx=720, inset=18, h=58, kind='power', pow=1),
  'chest':    dict(dx=450, at='keeper', h=30, pow=.7),
  'low_near': dict(dx=450, at='keeper', dy=26, h=2, pow=.6),
  'corner':   dict(dx=450, inset=14, h=6, pow=.7),
  'catchdive': dict(dx=720, inset=40, h=30, pow=.6, diff='hard'),
  'oneonone': dict(dx=230, inset=30, h=8, pow=.6),
}
async def main():
    async with async_playwright() as p:
        br = await p.chromium.launch(args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
        pg = await br.new_page(viewport={'width': 640, 'height': 400})
        await pg.add_init_script('window.__test = true')
        errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto('http://127.0.0.1:8765/index.html'); await pg.wait_for_timeout(1800)
        only = os.environ.get('CASE'); view = os.environ.get('VIEW', 'front'); step = int(os.environ.get('STEP', '3')); nf = int(os.environ.get('NF', '20'))
        for name, C in CASES.items():
            if only and only not in name: continue
            await pg.evaluate(SETUP, [C])
            frames = []
            for i in range(nf):
                info = await pg.evaluate(SHOT, [view, 0 if i == 0 else step, float(os.environ.get('DIST', '260'))])
                im = Image.open(io.BytesIO(await pg.screenshot())).convert('RGB').resize((320, 200))
                d = ImageDraw.Draw(im); d.text((4, 3), f"{i*step/60:.2f}s {info['st']} {info['plan']} h{info['hips']} b{info['bz']}{info['last']}", fill=(255, 255, 255))
                frames.append(im)
            cols = 5; W = Image.new('RGB', (320 * cols, 200 * ((len(frames) + cols - 1) // cols)))
            for i, im in enumerate(frames): W.paste(im, ((i % cols) * 320, (i // cols) * 200))
            W.save(f'/home/claude/shots/kseq_{name}_{view}.png'); print('saved', name, view)
        print('ERR', errs)
        await br.close()
asyncio.run(main())
