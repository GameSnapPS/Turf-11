# Shared set-up for the Playwright test scripts. Every test does `import cdnfix` first; that:
#  - moves into the repo folder, so the scripts' relative paths (shots/, index.html...) work from anywhere
#  - makes shots/ for the pictures the tests save
#  - serves the repo on http://127.0.0.1:8765 (unless something is already serving there), and the folder in TURF_OLD,
#    if set, on 8766 (only showcase.py uses it, for a before / after)
#  - serves three.js from a local npm copy instead of the CDN (test machines often can't reach cdnjs)
# Set-up once: pip install -r requirements-dev.txt && python -m playwright install chromium
#              npm install --prefix .threejs three@0.187.0       (or point THREE_BUILD at another copy)
import os, sys, threading, socket, functools, http.server
from playwright.async_api._generated import Browser, BrowserContext

REPO = os.path.dirname(os.path.abspath(__file__))
os.chdir(REPO)
os.makedirs('shots', exist_ok=True)
OLD = os.environ.get('TURF_OLD')
BUILD = os.environ.get('THREE_BUILD', os.path.join(REPO, '.threejs', 'node_modules', 'three', 'build')) + os.sep
if not os.path.exists(BUILD + 'three.module.js'):
    sys.exit('three.js not found in ' + BUILD + '\nRun: npm install --prefix .threejs three@0.187.0  (or set THREE_BUILD)')

def _serve(folder, port):
    with socket.socket() as s:
        if s.connect_ex(('127.0.0.1', port)) == 0: return   # already being served
    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a): pass
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', port), functools.partial(Quiet, directory=folder))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
_serve(REPO, 8765)
if OLD: _serve(OLD, 8766)

MAP = {'three.module.min.js': 'three.module.js', 'three.core.js': 'three.core.js', 'three.core.min.js': 'three.core.js'}
async def _route(route):
    name = route.request.url.rsplit('/', 1)[-1]
    if name not in MAP: return await route.abort()
    await route.fulfill(path=BUILD + MAP[name], headers={'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/javascript'})
_ob, _oc = Browser.new_page, BrowserContext.new_page
async def _nb(self, *a, **k):
    pg = await _ob(self, *a, **k); await pg.route('https://cdnjs.cloudflare.com/**', _route); return pg
async def _nc(self, *a, **k):
    pg = await _oc(self, *a, **k); await pg.route('https://cdnjs.cloudflare.com/**', _route); return pg
Browser.new_page, BrowserContext.new_page = _nb, _nc
