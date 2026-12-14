import sys; sys.path.insert(0, "/home/claude/tests-3d"); import cdnfix
import asyncio, io, base64, subprocess, os
from playwright.async_api import async_playwright
from PIL import Image, ImageDraw, ImageFont
# the character showcase, rendered from the game itself: views, keeper, heights, kit and boot details, before / after
JS = r"""async (port) => { const S = JL.S, G = JL.GL, out = {}, CY = JL.CY, X0 = 1200;
  JL.beginMatch(0, 4, 'friendly'); S.paused = true; S.human = -1; for (let i = 0; i < 5; i++) JL.step(JL.DT);
  document.querySelectorAll('.scr').forEach(e => e.classList.add('hidden'));
  const A = S.teams[0], B = S.teams[1];
  for (const q of S.players) JL.placePlayer(q, 300 + q.idx * 40 + q.team.idx * 600, 200, 0);
  const b = S.ball; b.x = 100; b.y = 100; b.z = 0; b.owner = null;
  const set = (q, x, y, f, ht) => { JL.placePlayer(q, x, y, f); if (ht && q.st) q.st.ht = ht; };
  const settle = qs => { for (let i = 0; i < 40; i++) for (const q of qs) JL.body(q, JL.DT); };
  const snap = (key, tx, ty, tz, ex, ey, ez, fov) => { JL.render(); G.cam.fov = fov; G.cam.updateProjectionMatrix(); G.cam.position.set(ex, ez, ey); G.cam.lookAt(tx, tz, ty); G.r.render(G.scene, G.cam); out[key] = G.r.domElement.toDataURL('image/jpeg', .9); };
  // views: front, side, back (one outfield player each), keeper front and back
  const views = [[A.players[9], Math.PI / 2], [A.players[8], 0], [A.players[7], -Math.PI / 2], [B.players[0], Math.PI / 2], [A.players[0], -Math.PI / 2]];
  views.forEach(([q, f], i) => set(q, X0 + i * 60, CY, f, 1.8)); settle(views.map(v => v[0]));
  const names = ['front', 'side', 'back', 'gkFront', 'gkBack'];
  views.forEach(([q], i) => snap(names[i], X0 + i * 60, CY, 26, X0 + i * 60, CY + 150, 30, 24));
  // details: collar and cuff, boot
  snap('kit', X0 + 3, CY + 1, 39, X0 + 14, CY + 38, 44, 26);
  snap('boot', X0 + 2, CY + 4, 2, X0 + 18, CY + 30, 9, 24);
  // heights line-up
  const L = [A.players[1], A.players[2], A.players[3], A.players[4], A.players[5], A.players[6]], hts = [1.68, 1.74, 1.80, 1.86, 1.92, 1.96];
  for (const q of S.players) JL.placePlayer(q, 300 + q.idx * 40 + q.team.idx * 600, 200, 0);
  L.forEach((q, i) => set(q, X0 + (i - 2.5) * 16, CY, Math.PI / 2, hts[i])); settle(L);
  snap('heights', X0, CY, 26, X0, CY + 300, 30, 24);
  return out; }"""
async def grab(port):
    async with async_playwright() as p:
        br = await p.chromium.launch(args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
        pg = await br.new_page(viewport={'width': 560, 'height': 640}); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(f'http://127.0.0.1:{port}/index.html'); await pg.wait_for_timeout(1500)
        await pg.evaluate("() => { window.THREE_FIX = 1; }")
        r = await pg.evaluate(JS, port); await br.close()
        return {k: Image.open(io.BytesIO(base64.b64decode(v.split(',')[1]))).convert('RGB') for k, v in r.items()}, errs
async def main():
    new, e1 = await grab(8765); old, e2 = await grab(8766)
    print('ERR', e1, e2)
    F = lambda s: ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', s)
    W, Hh = 2240, 1980; sheet = Image.new('RGB', (W, Hh), (27, 77, 50)); d = ImageDraw.Draw(sheet); cream = (244, 239, 226)
    def put(im, x, y, w, h, label):
        im = im.copy(); r = max(w / im.width, h / im.height); im = im.resize((int(im.width * r), int(im.height * r)))
        cx, cy = (im.width - w) // 2, (im.height - h) // 2; sheet.paste(im.crop((cx, cy, cx + w, cy + h)), (x, y)); d.text((x, y - 34), label, font=F(24), fill=cream)
    d.text((40, 24), 'TURF SEVENS — BASE PLAYER (BLENDER BUILD, ONE SMOOTH BODY)', font=F(34), fill=cream)
    y = 120
    for i, (k, lab) in enumerate([('front', 'FRONT'), ('side', 'SIDE'), ('back', 'BACK'), ('gkFront', 'KEEPER'), ('gkBack', 'KEEPER BACK')]):
        put(new[k], 40 + i * 436, y, 416, 560, lab)
    y = 760
    put(new['heights'], 40, y, 1060, 480, 'HEIGHTS  1.68 · 1.74 · 1.80 · 1.86 · 1.92 · 1.96 M')
    put(new['kit'], 1120, y, 520, 480, 'KIT DETAIL')
    put(new['boot'], 1660, y, 540, 480, 'BOOT DETAIL')
    y = 1320
    put(old['front'], 40, y, 300, 400, 'BEFORE'); put(new['front'], 350, y, 300, 400, 'AFTER')
    act = Image.open('/home/claude/shots/actions.png').convert('RGB'); put(act.crop((0, 0, 1680, 276)), 680, y, 1520, 250, 'IN ACTION')
    play = Image.open('/home/claude/shots/cam_play.png').convert('RGB'); put(play.crop((0, 0, 480, 300)), 680, y + 300, 360, 225, 'BROADCAST'); put(play.crop((0, 300, 480, 600)), 1060, y + 300, 360, 225, 'CLOSE')
    put(play.crop((480, 0, 960, 300)), 1440, y + 300, 360, 225, 'TELE')
    sheet.save('/home/claude/shots/showcase.png', quality=92); print('ok')
asyncio.run(main())
