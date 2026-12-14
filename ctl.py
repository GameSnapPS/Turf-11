import sys; sys.path.insert(0, "/home/claude/tests-3d"); import cdnfix
import asyncio, json
from playwright.async_api import async_playwright
URL = 'http://127.0.0.1:8765/index.html'
async def main():
    async with async_playwright() as p:
        br = await p.chromium.launch(args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']); ctx = await br.new_context(viewport={'width': 1280, 'height': 800}); pg = await ctx.new_page()
        errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(URL); await pg.wait_for_timeout(800)
        R = {}
        ev = pg.evaluate
        await pg.click('#bCtl'); await pg.click('#setCtl')
        R['open'] = await ev("() => [!document.getElementById('sCtl').classList.contains('hidden'), document.querySelectorAll('#ctlGrid .kb').length, JL.CTL.preset]")
        await pg.click('#ctlPresets [data-p=arrows]')
        R['arrows'] = await ev("() => [JL.CTL.preset, JL.KB().shoot, JL.KB().up, document.getElementById('ctlDesc').textContent.slice(0, 40)]")
        await pg.click('.kb[data-a=shoot][data-i="0"]')
        R['waiting'] = await ev("() => document.querySelector('.kb[data-a=shoot][data-i=\"0\"]').textContent")
        await pg.keyboard.press('Tab')
        R['blocked'] = await ev("() => [document.getElementById('ctlMsg').textContent, JL.KB().shoot]")
        await pg.keyboard.press('KeyK')
        R['bound'] = await ev("() => [JL.CTL.preset, JL.KB().shoot, document.getElementById('ctlMsg').textContent]")
        await pg.click('.kb[data-a=pass][data-i="0"]'); await pg.keyboard.press('KeyK')
        R['conflict'] = await ev("() => [JL.KB().pass, JL.KB().shoot, document.getElementById('ctlMsg').textContent, document.getElementById('ctlWarn').textContent]")
        await pg.click('.kb[data-a=shoot][data-i="0"]'); await pg.keyboard.press('Space')
        R['space'] = await ev("() => [JL.KB().shoot, !!document.querySelector('.kb.wait')]")
        await pg.click('.kb[data-a=sprint][data-i="1"]'); await pg.keyboard.press('Backspace')
        R['cleared'] = await ev("() => JL.KB().sprint")
        await pg.click('.kb[data-a=chip][data-i="1"]'); await pg.keyboard.press('Escape')
        R['cancel'] = await ev("() => [!!document.querySelector('.kb.wait'), !document.getElementById('sCtl').classList.contains('hidden')]")
        await pg.keyboard.press('Escape')
        R['closed'] = await ev("() => [document.getElementById('sCtl').classList.contains('hidden'), !document.getElementById('sTitle').classList.contains('hidden')]")
        R['noHow'] = await ev("() => [!document.getElementById('bHow'), !document.getElementById('sHow'), !/how to play/i.test(document.body.innerText)]")
        await pg.screenshot(path='/home/claude/shots/title_after.png')
        # persistence
        await pg.reload(); await pg.wait_for_timeout(800)
        R['afterReload'] = await ev("() => [JL.CTL.preset, JL.KB().shoot, JL.KB().pass, JL.KB().sprint]")
        # play with the arrows layout using real key presses
        await pg.click('#bCtl'); await pg.click('#setCtl'); await pg.click('#ctlPresets [data-p=arrows]'); await pg.click('#ctlDone')
        await ev("() => JL.beginMatch(0, 4, 'friendly')")
        await ev("() => { for (let i = 0; i < 200; i++) JL.step(JL.DT); }")
        await pg.wait_for_timeout(600)
        R['hint'] = await ev("() => document.getElementById('hint').innerText.replace(/\\s+/g, ' ')")
        x0 = await ev("() => { const T = JL.S.teams[0]; return [T.ctl.x, JL.S.phase]; }")
        await pg.keyboard.down('ArrowRight'); await pg.wait_for_timeout(500); await pg.keyboard.up('ArrowRight')
        x1 = await ev("() => JL.S.teams[0].ctl.x")
        R['moveRight'] = [round(x0[0]), round(x1), x0[1]]
        await ev("""() => { const S = JL.S, T = S.teams[0], p = T.players[6], b = S.ball, O = S.teams[1], gx = T.dir === 1 ? 1400 : 0;
          p.x = gx - T.dir * 230; p.y = 380; p.vx = p.vy = 0; p.face = T.dir === 1 ? 0 : Math.PI; p.state = 'run';
          for (const q of O.players) if (!q.gk) { q.x = 700; q.y = 100 + q.idx * 100; }
          b.owner = p; b.x = p.x + 17 * T.dir; b.y = p.y; b.z = 0; T.ctl = p; S.phase = 'play'; S.stats.shots = 0; }""")
        await pg.keyboard.down('KeyD'); await pg.wait_for_timeout(550); await pg.keyboard.up('KeyD')
        await pg.wait_for_timeout(150)
        R['shotWithD'] = await ev("() => JL.S.stats.shots")
        await pg.keyboard.press('Escape'); await pg.wait_for_timeout(200)
        await pg.click('#psCtl'); await pg.click('#setCtl'); await pg.wait_for_timeout(200)
        await pg.screenshot(path='/home/claude/shots/controls.png')
        R['fromPause'] = await ev("() => [JL.S.paused, document.getElementById('ctlDesc').textContent.slice(0, 30)]")
        await pg.keyboard.press('Escape'); R['escToSettings'] = await ev("() => !document.getElementById('sSet').classList.contains('hidden')")
        await pg.keyboard.press('Escape')
        R['backToPause'] = await ev("() => !document.getElementById('sPause').classList.contains('hidden')")
        for k, v in R.items(): print(k, json.dumps(v))
        print('ERRORS', errs)
        pg2 = await br.new_page(viewport={'width': 400, 'height': 780}); await pg2.goto(URL); await pg2.wait_for_timeout(600)
        await pg2.click('#bCtl'); await pg2.click('#setCtl'); await pg2.wait_for_timeout(200); await pg2.screenshot(path='/home/claude/shots/controls400.png')
        await br.close()
asyncio.run(main())
