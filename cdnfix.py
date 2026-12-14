# test-only: the sandbox can't reach cdnjs, so serve the identical three.js r187 build from the local npm copy
from playwright.async_api._generated import Browser, BrowserContext
BUILD = '/tmp/threepkg/node_modules/three/build/'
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
