"""Собирает автономное превью (данные внутри страницы): python3 tools/build_preview.py [events.json] [out.html]"""
import json, os, re, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
src = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'data', 'events.json')
outs = sys.argv[2:] or [os.path.join(ROOT, '_preview.html'), os.path.join(ROOT, 'tests', 'preview.html')]
ev = json.load(open(src))
ev['events'] = [e for e in ev['events'] if e.get('prices') and any(v is not None for v in e['prices']['values'])]
words = json.load(open(os.path.join(ROOT, 'data', 'words.json')))
html = open(os.path.join(ROOT, 'lab.html')).read()
dump = lambda o: json.dumps(o, ensure_ascii=False, separators=(',', ':')).replace('</', '<\\/')
emb = ('<script id="cs-data" type="application/json">' + dump(ev) + '</script>\n'
       '<script id="cs-words" type="application/json">' + dump(words) + '</script>')
bp = os.path.join(ROOT, 'data', 'brent.json')
if os.path.exists(bp):
    emb += '\n<script id="cs-brent" type="application/json">' + dump(json.load(open(bp))) + '</script>'
for name, sid in (('context.json', 'cs-context'), ('rates.json', 'cs-rates')):
    fp = os.path.join(ROOT, 'data', name)
    if os.path.exists(fp):
        emb += '\n<script id="' + sid + '" type="application/json">' + dump(json.load(open(fp))) + '</script>'
html = html.replace('<!--EMBED-->', emb)
html = re.sub(r'\.(css|js)\?v=[\w-]+"', r'.\1"', html)   # снять метки версий у файлов
# превью — один файл: стили и скрипты встраиваем, чтобы его можно было открыть где угодно
for css in ('style.css', 'glass-base.css', 'glass-lab.css'):
    if os.path.exists(os.path.join(ROOT, css)):
        html = html.replace('<link rel="stylesheet" href="%s">' % css, '<style>\n' + open(os.path.join(ROOT, css)).read() + '</style>')
for js in ('sound.js', 'app.js', 'tabs.js', 'oil.js'):
    html = html.replace('<script src="%s"></script>' % js, '<script>\n' + open(os.path.join(ROOT, js)).read().replace('</script', '<\\/script') + '</script>')
for o in outs:
    open(o, 'w').write(html)
print(len(ev['events']), 'events', [os.path.relpath(o, ROOT) for o in outs])
