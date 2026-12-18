"""Локальная версия сайта, которая открывается двойным щелчком (без сервера):
    python3 tools/build_local.py [папка]   # по умолчанию _local/
Внутрь index.html встраиваются стили, скрипты, данные и голос Трампа (mp3 как data:),
рядом кладётся lab.html — прежний сайт со всеми вкладками, тоже со встроенными данными."""
import re
import base64, json, os, subprocess, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, '_local')
os.makedirs(OUT, exist_ok=True)
rd = lambda p: open(os.path.join(ROOT, p), encoding='utf-8').read()
dump = lambda o: json.dumps(o, ensure_ascii=False, separators=(',', ':')).replace('</', '<\\/')
emb = ''
for p in ('data/brent.json', 'data/events.json', 'data/context.json'):
    emb += '<script type="application/json" data-src="%s">%s</script>\n' % (p, dump(json.loads(rd(p))))
voice = json.loads(rd('audio/voice.json'))
for c in voice['clips']:
    c['file'] = 'data:audio/mpeg;base64,' + base64.b64encode(open(os.path.join(ROOT, c['file']), 'rb').read()).decode()
emb += '<script type="application/json" data-src="audio/voice.json">%s</script>\n' % dump(voice)
for page in [q for q in ('index.html', 'dark.html') if os.path.exists(os.path.join(ROOT, q))]:     # dark.html — тёмная версия главной
    html = re.sub(r'\.(css|js)\?v=[\w-]+"', r'.\1"', rd(page))   # снять метки версий у файлов
    for css in ('main.css', 'dark.css', 'glass-base.css', 'glass.css', 'trump.css'):
        html = html.replace('<link rel="stylesheet" href="%s">' % css, '<style>\n' + rd(css) + '</style>')
    html = html.replace('<script src="trump.js"></script>', emb + '<script>\n' + rd('trump.js').replace('</script', '<\\/script') + '</script>')
    html = html.replace('<script src="main.js"></script>', '<script>\n' + rd('main.js').replace('</script', '<\\/script') + '</script>')
    if os.path.exists(os.path.join(ROOT, 'oil.js')):
        html = html.replace('<script src="oil.js"></script>', '<script>\n' + rd('oil.js').replace('</script', '<\\/script') + '</script>')
    open(os.path.join(OUT, page), 'w', encoding='utf-8').write(html)
subprocess.run([sys.executable, os.path.join(ROOT, 'tools', 'build_preview.py'), os.path.join(ROOT, 'data', 'events.json'), os.path.join(OUT, 'lab.html')], check=True)
print('готово:', OUT)
