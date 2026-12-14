# builds the single-file game (t3d/index.html, used for tests and the published artifact) from the source in repo/
import pathlib
R = pathlib.Path('/home/claude/repo')
html = (R / 'index.html').read_text(encoding='utf-8')
pl = (R / 'players.js').read_text(encoding='utf-8')
md = (R / 'model.js').read_text(encoding='utf-8')
gj = (R / 'game.js').read_text(encoding='utf-8')
a, b = '<script src="players.js"></script>\n<script src="model.js"></script>', '<script type="module" src="game.js"></script>'
assert html.count(a) == 1 and html.count(b) == 1 and '</script>' not in pl and '</script>' not in gj
out = html.replace(a, '<script>\n' + pl + '</script>\n<script>\n' + md + '</script>').replace(b, '<script type="module">\n' + gj + '</script>')
pathlib.Path('/home/claude/t3d/index.html').write_text(out, encoding='utf-8')
print('built', len(out), 'bytes')
