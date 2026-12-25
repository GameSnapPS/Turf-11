# builds the single-file game (build/index.html, for publishing as one page) from the source in this folder
import pathlib
R = pathlib.Path(__file__).resolve().parent
html = (R / 'index.html').read_text(encoding='utf-8')
pl = (R / 'players.js').read_text(encoding='utf-8')
sq = (R / 'squads.js').read_text(encoding='utf-8')
md = (R / 'model.js').read_text(encoding='utf-8')
gv = (R / 'gloves.js').read_text(encoding='utf-8')
gj = (R / 'game.js').read_text(encoding='utf-8')
a, b = '<script src="players.js"></script>\n<script src="squads.js"></script>\n<script src="model.js"></script>\n<script src="gloves.js"></script>', '<script type="module" src="game.js"></script>'
assert html.count(a) == 1 and html.count(b) == 1 and '</script>' not in pl + sq and '</script>' not in gj
out = html.replace(a, '<script>\n' + pl + '</script>\n<script>\n' + sq + '</script>\n<script>\n' + md + '</script>\n<script>\n' + gv + '</script>').replace(b, '<script type="module">\n' + gj + '</script>')
(R / 'build').mkdir(exist_ok=True); (R / 'build' / 'index.html').write_text(out, encoding='utf-8')
print('built', len(out), 'bytes')
