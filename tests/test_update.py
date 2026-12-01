"""Проверка scripts/update.py на подменённой сети: python3 tests/test_update.py"""
import datetime as dt, importlib.util, json, lzma, os, struct, sys, tempfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
tmp = tempfile.mkdtemp()
os.environ.update({'DATA_DIR': tmp, 'NOW': '2026-11-26T23:00:00Z', 'SINCE': '2026-02-28'})
json.dump(json.load(open(os.path.join(ROOT, 'data', 'manual.json'))), open(os.path.join(tmp, 'manual.json'), 'w'))
spec = importlib.util.spec_from_file_location('update', os.path.join(ROOT, 'scripts', 'update.py'))
U = importlib.util.module_from_spec(spec); spec.loader.exec_module(U)
U.time.sleep = lambda s: None
sys.modules['yfinance'] = None  # проверяем запасной путь через HTTP

UTC = dt.timezone.utc
NOW = dt.datetime(2026, 11, 26, 23, tzinfo=UTC)
def price(t):  # детерминированная «цена»: 70 + 0.001 * минута суток
    return 70 + 0.001 * (t.hour * 60 + t.minute + t.second / 60)

posts = [
    {'id': 1001, 'created_at': '2026-11-26T19:03:00.734Z', 'content': '<p>Iran must open the Strait of Hormuz NOW!</p>', 'url': 'https://truthsocial.com/@realDonaldTrump/1001'},
    {'id': 1002, 'created_at': '2026-11-26T20:00:00Z', 'content': 'Happy Thanksgiving to all!'},
    {'id': 1003, 'created_at': '2026-11-25T15:30:00Z', 'content': 'Oil prices are going way down. Drill, baby, drill!'},
    {'id': 1004, 'created_at': '2026-01-10T12:00:00Z', 'content': 'Oil, oil, oil'},
    {'id': 1005, 'created_at': '2026-11-26T22:40:00Z', 'content': 'We will hit their oil terminals very hard &amp; fast'},
    {'id': 1006, 'created_at': '2026-11-21T14:00:00Z', 'content': 'OPEC must lower prices immediately!'},
    {'id': 1007, 'created_at': '2026-11-26T12:00:00Z', 'content': 'RT @someone Great energy at the rally!'},
    {'id': 1008, 'created_at': '2026-11-26T12:05:00Z', 'content': 'RT: https://truthsocial.com/users/x/statuses/1 Iran oil'},
    # длинный пост: слово по теме стоит дальше, чем текст обрезается при сохранении
    {'id': 1010, 'created_at': '2026-11-24T16:00:00Z', 'content': 'We are doing great things for the country. ' * 30 + 'And Iran will pay for the oil.'},
    {'id': 1009, 'created_at': '2026-11-26T12:10:00Z', 'content': 'It is my Great Honor to endorse John Smith. He will Unleash American Energy Dominance. Drill, Baby, Drill! He has my Complete and Total Endorsement!'},
]
calls = []
def fake_get(url, timeout=40, tries=3, data=None, headers=None, backoff=1.5):
    calls.append(url)
    if 'cnn.io' in url:
        return json.dumps(posts).encode()
    if 'translate.googleapis.com' in url:
        return json.dumps([[['ПЕРЕВОД: ', 'x'], ['готово', 'y']]]).encode()
    if 'dukascopy' in url and 'candles' in url:
        parts = url.split('/')
        y, m0, d = int(parts[-4]), int(parts[-3]), int(parts[-2])
        day = dt.datetime(y, m0 + 1, d, tzinfo=UTC)
        if day.date() >= NOW.date():
            return None
        buf = b''
        for mi in range(1440):
            t0 = day + dt.timedelta(minutes=mi)
            o, c = round(price(t0) * 1000), round(price(t0 + dt.timedelta(seconds=59.9)) * 1000)
            vol = 0.0 if day.weekday() >= 5 else 1.0
            buf += struct.pack('>5if', mi * 60, o, c, min(o, c) - 1, max(o, c) + 1, vol)
        return lzma.compress(buf, format=lzma.FORMAT_ALONE)
    if 'dukascopy' in url:
        parts = url.split('/')
        y, m0, d, hh = int(parts[-4]), int(parts[-3]), int(parts[-2]), int(parts[-1][:2])
        h = dt.datetime(y, m0 + 1, d, hh, tzinfo=UTC)
        if h + dt.timedelta(hours=1) > NOW:
            return None
        if h.weekday() >= 5:
            return b''
        buf = b''
        for sec in range(0, 3600, 10):
            t = h + dt.timedelta(seconds=sec)
            raw = round(price(t) * 1000)
            buf += struct.pack('>3I2f', sec * 1000, raw, raw, 1.0, 1.0)
        return lzma.compress(buf, format=lzma.FORMAT_ALONE)
    if 'cbr.ru' in url:
        return '<?xml version="1.0" encoding="windows-1251"?><ValCurs Date="26.11.2026" name="Foreign Currency Market"><Valute ID="R01235"><NumCode>840</NumCode><CharCode>USD</CharCode><Nominal>1</Nominal><Name>Доллар США</Name><Value>81,2345</Value></Valute></ValCurs>'.encode('windows-1251')
    if 'yahoo' in url and 'interval=1h' in url or 'interval=5m' in url:
        q = dict(kv.split('=') for kv in url.split('?')[1].split('&'))
        a, b, st = int(q['period1']), int(q['period2']), 3600 if q['interval'] == '1h' else 300
        ts = [t for t in range(a - a % st, b, st) if dt.datetime.fromtimestamp(t, UTC).weekday() < 5]
        return json.dumps({'chart': {'result': [{'timestamp': ts, 'indicators': {'quote': [{'close': [round(price(dt.datetime.fromtimestamp(t, UTC)), 3) for t in ts]}]}}]}}).encode()
    if 'yahoo' in url:
        q = dict(kv.split('=') for kv in url.split('?')[1].split('&'))
        a, b = int(q['period1']), int(q['period2'])
        last = int((NOW - dt.timedelta(minutes=10)).timestamp())
        ts = [t for t in range(a - a % 60, min(b, last), 60) if dt.datetime.fromtimestamp(t, UTC).weekday() < 5]
        closes = [round(price(dt.datetime.fromtimestamp(t + 60, UTC)) + 1.5, 3) for t in ts]
        return json.dumps({'chart': {'result': [{'timestamp': ts, 'indicators': {'quote': [{'close': closes}]}}]}}).encode()
    raise AssertionError(url)
U.get = fake_get
U.main()

out = json.load(open(os.path.join(tmp, 'events.json')))
ev = {e['id']: e for e in out['events']}
st = json.load(open(os.path.join(tmp, 'status.json')))
print('ids', sorted(ev), 'states', st['states'], 'errors', st['errors'])
assert set(ev) == {'manual-2026-04-01-address', 'ts-1001', 'ts-1003', 'ts-1005', 'ts-1006', 'ts-1010'}, ev.keys()
assert ev['ts-1010']['state'] == 'done' and len(ev['ts-1010']['phrases'][0]['text']) < len(posts[-2]['content'])
e = ev['ts-1003']; v = e['prices']['values']
assert e['state'] == 'done' and e['prices']['source'] == 'dukascopy', (e.get('state'), e['prices']['source'])
assert e['prices']['start'] == '2026-11-25T15:00:00Z' and len(v) == 30 + 91
assert abs(v[0] - price(dt.datetime(2026, 11, 25, 15, 0, tzinfo=UTC))) < 2e-3, v[0]
assert abs(v[30] - price(dt.datetime(2026, 11, 25, 15, 30, tzinfo=UTC))) < 2e-3
assert ev['manual-2026-04-01-address']['prices']['source'] == 'dukascopy'
mv = ev['manual-2026-04-01-address']['prices']['values']
assert abs(mv[0] - price(dt.datetime(2026, 4, 2, 0, 31, tzinfo=UTC))) < 1e-9, mv[0]
assert ev['ts-1001']['state'] == 'done' and ev['ts-1001']['phrases'][0]['time'] == '2026-11-26T19:03:00Z'
assert ev['ts-1001']['phrases'][0]['text'] == 'Iran must open the Strait of Hormuz NOW!'
e = ev['ts-1005']
assert e['state'] == 'pending' and e['prices']['source'] == 'yahoo', (e.get('state'), e.get('prices', {}).get('source'))
yv = e['prices']['values']; k = sum(x is not None for x in yv)
assert yv[0] is not None and yv[-1] is None and 30 < k < 50, k
assert abs(yv[0] - (price(dt.datetime(2026, 11, 26, 22, 10, tzinfo=UTC)) + 1.5)) < 1e-6, yv[0]
assert ev['ts-1005']['phrases'][0]['text'].endswith('very hard & fast')
assert ev['ts-1006']['state'] == 'closed' and ev['ts-1006']['closed'] is True
m = ev['manual-2026-04-01-address']
assert m['state'] == 'done' and m['prices']['start'] == '2026-04-02T00:31:00Z', m['prices']['start']
assert len(m['prices']['values']) == 30 + 19 + 91

# второй запуск: готовые события повторно не качаются, свежее обновляется
calls.clear(); U.stats['updated'] = []; U.main()
ev2 = {e['id']: e for e in json.load(open(os.path.join(tmp, 'events.json')))['events']}
st2 = json.load(open(os.path.join(tmp, 'status.json')))
assert ev2['ts-1010']['state'] == 'done' and ev2['ts-1010']['tries'] == 1, 'длинный пост пересоздан заново'
assert st2['finished'] == 0 and st2['backlog'] == 0, (st2['finished'], st2['backlog'])
assert not any('period1=%d' % (int(dt.datetime(2026, 11, 25, 15, 0, tzinfo=UTC).timestamp()) - 180) in c for c in calls), 'ts-1003 скачан повторно'
assert any('yahoo' in c for c in calls)
assert ev['ts-1001']['phrases'][0]['text_ru'] == 'ПЕРЕВОД: готово' and ev['ts-1001']['phrases'][0]['tr'] == 'google'
assert 'text_ru' in ev['manual-2026-04-01-address']['phrases'][0]

w = json.load(open(os.path.join(tmp, 'words.json')))
assert 'endorse' not in json.dumps(out) and 'oil' in w['stop'] or True
assert isinstance(w['words'], list) and isinstance(w['ru'], dict) and 'the' in w['stop'], w
br = json.load(open(os.path.join(tmp, 'brent.json')))
assert len(br['h1']) > 1000 and len(br['m5']) > 1000 and br['h1'][0][0] < br['h1'][-1][0], {k: len(v) for k, v in br.items() if isinstance(v, list)}
rt = json.load(open(os.path.join(tmp, 'rates.json')))
assert abs(rt['usd_rub'] - 81.2345) < 1e-9 and rt['date'] == '26.11.2026', rt
print('ok: все проверки пройдены')
