"""Картинка президента: выгрузить в отдельный SVG и загрузить правку обратно в сайт.

    python3 tools/president.py export            # index.html + style.css -> president.svg (со стилями, открывается в браузере)
    python3 tools/president.py import my.svg     # отредактированный SVG -> index.html

Рисунок живёт внутри index.html (тег <svg id="pres">), потому что его двигает JavaScript страницы.
president.svg — копия для просмотра и правки. После правки её нужно загрузить обратно командой import.
"""
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
INDEX = os.path.join(ROOT, 'lab.html')  # рисунок со студией; на главной (index.html) та же фигура без студийного фона
OUT = os.path.join(ROOT, 'president.svg')
SVG_RE = re.compile(r'<svg id="pres"[^>]*>.*?</svg>', re.S)

HEADER = '''<!--
  Президент из «Цены слова». Холст 320 x 340, точка (0,0) в левом верхнем углу, y растёт вниз.
  Настроение меняется атрибутом data-mood у корневого тега:
  calm, pleased, smug, joy, uneasy, nervous, angry, shock, bored.
  Не переименовывайте id групп (head, hair, jaw, lip, brL, brR, aR, fR, aL, fL, tie и другие):
  по ним сайт двигает рот, брови, руки и включает эмоции.
-->
'''


def export():
    html = open(INDEX, encoding='utf-8').read()
    svg = SVG_RE.search(html).group(0)
    css = [ln for ln in open(os.path.join(ROOT, 'style.css'), encoding='utf-8').read().splitlines()
           if ln.startswith('#pres') or ln.startswith('@keyframes')
           or ln.startswith('@media(prefers-reduced-motion:reduce){#pres')]
    root = re.match(r'<svg id="pres"[^>]*>', svg).group(0)
    new_root = root.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ', 1)
    body = svg[len(root):]
    out = HEADER + new_root + '\n<style>\n' + '\n'.join(css) + '\n</style>' + body + '\n'
    open(OUT, 'w', encoding='utf-8').write(out)
    print('сохранено', os.path.relpath(OUT, ROOT), len(out), 'байт')


def clean(body):
    body = re.sub(r'<style\b.*?</style>', '', body, flags=re.S)
    body = re.sub(r'<metadata\b.*?</metadata>', '', body, flags=re.S)
    body = re.sub(r'<sodipodi:namedview\b.*?(/>|</sodipodi:namedview>)', '', body, flags=re.S)
    body = re.sub(r'\s(?:inkscape|sodipodi):[\w-]+="[^"]*"', '', body)
    return body.strip('\n')


def import_(path):
    edited = open(path, encoding='utf-8').read()
    m = re.search(r'<svg\b[^>]*>(.*)</svg>', edited, re.S)
    if not m:
        sys.exit('в файле нет тега <svg>')
    body = clean(m.group(1))
    need = ['head', 'hair', 'jaw', 'lip', 'brL', 'brR', 'aR', 'fR', 'aL', 'fL', 'tie', 'fig']
    lost = [i for i in need if f'id="{i}"' not in body]
    if lost:
        sys.exit('в рисунке пропали группы: ' + ', '.join(lost) + ' — без них сайт не сможет двигать президента')
    html = open(INDEX, encoding='utf-8').read()
    old = SVG_RE.search(html).group(0)
    root = re.match(r'<svg id="pres"[^>]*>', old).group(0)
    html = html.replace(old, root + '\n' + body + '\n</svg>', 1)
    open(INDEX, 'w', encoding='utf-8').write(html)
    print('рисунок загружен в index.html')


if __name__ == '__main__':
    if len(sys.argv) >= 2 and sys.argv[1] == 'export':
        export()
    elif len(sys.argv) >= 3 and sys.argv[1] == 'import':
        import_(sys.argv[2])
    else:
        print(__doc__)
