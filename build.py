# builds the single-file game (build/index.html, for publishing as one page) from the source in this folder
import pathlib
R = pathlib.Path(__file__).resolve().parent
src = lambda n: (R / n).read_text(encoding='utf-8')
out = src('index.html')
def put(tag, new):   # swaps the tag that loads a file for what's in it
    global out
    assert out.count(tag) == 1, tag
    out = out.replace(tag, new)
put('<link rel="stylesheet" href="look.css">', '<style>\n' + src('look.css') + '</style>')
for n in ('look.js', 'players.js', 'squads.js', 'crowd.js', 'model.js', 'gloves.js', 'game.js'):
    s = src(n); kind = ' type="module"' if n == 'game.js' else ''
    assert '</script>' not in s, n
    put(f'<script{kind} src="{n}"></script>', f'<script{kind}>\n{s}</script>')
(R / 'build').mkdir(exist_ok=True); (R / 'build' / 'index.html').write_text(out, encoding='utf-8')
print('built', len(out), 'bytes')
