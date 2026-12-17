#!/usr/bin/env python3
"""Обновляет data/events.json для сайта «Цена слова».

1. Берёт посты Трампа в Truth Social из открытого архива CNN и оставляет те,
   что касаются нефти, Ирана, Ормузского пролива, ОПЕК и т. п.
2. Добавляет выступления из data/manual.json (фразы с точным временем).
3. Для каждого события скачивает минутные котировки Brent: окно от 30 минут
   до первой фразы и до 90 минут после последней.
   - Dukascopy (CFD на Brent, тики → минуты) — основной источник, данные
     публикуются почасово с небольшой задержкой.
   - Yahoo Finance (фьючерс BZ=F, 1m) — для свежих событий, пока у Dukascopy
     ещё нет файла за нужный час.
4. Если задан LLM_API_KEY, переводит новые посты на русский (ProxyAPI или любой
   OpenAI-совместимый сервис).

Только стандартная библиотека Python. Запуск: python3 scripts/update.py
"""
import datetime as dt
import html
import json
import lzma
import os
import re
import statistics
import struct
import time
import io
import urllib.error
import zipfile
import urllib.parse
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.environ.get('DATA_DIR') or os.path.join(ROOT, 'data')
CNN_URL = os.environ.get('CNN_URL') or 'https://ix.cnn.io/data/truth-social/truth_archive.json'
DUKA_URL = 'https://datafeed.dukascopy.com/datafeed/BRENTCMDUSD/{y}/{m:02d}/{d:02d}/{h:02d}h_ticks.bi5'
DUKA_DAY = 'https://datafeed.dukascopy.com/datafeed/BRENTCMDUSD/{y}/{m:02d}/{d:02d}/BID_candles_min_1.bi5'
YAHOO_URL = ('https://query{host}.finance.yahoo.com/v8/finance/chart/BZ%3DF'
             '?interval=1m&period1={a}&period2={b}&includePrePost=true')
UA = ('Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 '
      '(KHTML, like Gecko) Chrome/124.0 Safari/537.36')

SINCE = os.environ.get('SINCE') or '2026-02-28'      # начало войны с Ираном
MAX_POSTS = int(os.environ.get('MAX_POSTS') or 400)   # сколько последних постов держать
PER_RUN = int(os.environ.get('PER_RUN') or 110)       # сколько событий обновлять за запуск
MAX_TRIES = 40                                        # потом событие считаем безнадёжным
PRE, POST = 30, 90                                    # минуты до и после
DUKA_LAG = dt.timedelta(hours=2)                      # через сколько после окна ждём файлы Dukascopy
YAHOO_DAYS = 59                                       # у Yahoo 1-минутки за 30 дней, 2-минутки за 60
MAX_TEXT = 1000
BUDGET = float(os.environ.get('RUN_BUDGET') or 840)    # секунд на запуск, потом сохраняем что есть
T_START = time.time()
fails = {'dukascopy': 0, 'yahoo': 0, 'histdata': 0}                 # подряд идущие ошибки источника

STRONG = re.compile(r"\b(oil|crude|brent|wti|opec\+?|gasoline|gas prices?|petroleum|barrels?|"
                    r"drill(?:ing)?|refiner(?:y|ies)|pipelines?|lng|natural gas|hormuz|tankers?)\b", re.I)
GEO = re.compile(r"\b(iran(?:ian)?s?|tehran|khamenei|saudi|venezuela|strait|sanctions?|ceasefire|energy)\b", re.I)
# предвыборные «Complete and Total Endorsement»: шаблон упоминает energy и drill, но к нефти отношения не имеет
NOISE = re.compile(r"\b(endors(?:e|es|ed|ing|ement|ements)|vote early|early voting|absentee ballot|get out and vote|"
                   r"congressional district|complete and total (?:endorsement|support)|reckless, radical|mutilization|"
                   r"is running for|under siege second amendment)\b", re.I)
TAG = re.compile(r'<[^>]+>')

MIN = dt.timedelta(minutes=1)
HOUR = dt.timedelta(hours=1)
errors = []
stats = {'cnn': None, 'dukascopy_files': 0, 'dukascopy_missing': 0, 'yahoo_calls': 0,
         'translated': 0, 'updated': []}


def now_utc():
    fixed = os.environ.get('NOW')
    if fixed:
        return parse(fixed)
    return dt.datetime.now(dt.timezone.utc)


def parse(s):
    s = s.strip().replace('Z', '+00:00')
    t = dt.datetime.fromisoformat(s)
    if t.tzinfo is None:
        t = t.replace(tzinfo=dt.timezone.utc)
    return t.astimezone(dt.timezone.utc)


def iso(t):
    return t.astimezone(dt.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')


def note(msg):
    print(msg, flush=True)
    errors.append(msg[:300])


def get(url, timeout=40, tries=3, data=None, headers=None, backoff=1.5):
    """GET/POST; None при 404, исключение при прочих ошибках после повторов."""
    last = None
    for k in range(tries):
        try:
            h = {'User-Agent': UA, 'Accept': '*/*'}
            h.update(headers or {})
            req = urllib.request.Request(url, data=data, headers=h)
            with urllib.request.urlopen(req, timeout=timeout) as r:
                return r.read()
        except urllib.error.HTTPError as e:
            if e.code == 404:
                return None
            last = e
            if e.code in (429, 500, 502, 503, 504) and k < tries - 1:
                time.sleep(backoff * (2 ** k))
                continue
            raise
        except Exception as e:  # сеть, таймаут
            last = e
            if k < tries - 1:
                time.sleep(backoff * (2 ** k))
    raise last


def load_json(path, default):
    try:
        with open(path, encoding='utf-8') as f:
            return json.load(f)
    except FileNotFoundError:
        return default


def clean(s):
    s = re.sub(r'(?i)<br\s*/?>|</p>', '\n', s or '')
    s = html.unescape(TAG.sub('', s))
    s = re.sub(r'[ \t ]+', ' ', s)
    s = re.sub(r'\n{3,}', '\n\n', s)
    return s.strip()


def relevant(text):
    if NOISE.search(text):
        return False
    return bool(STRONG.search(text)) or (len(text) >= 40 and bool(GEO.search(text)))


# ---------- посты ----------

def fetch_posts():
    raw = get(CNN_URL, timeout=90)
    if not raw:
        raise RuntimeError('архив CNN пустой')
    data = json.loads(raw)
    if isinstance(data, dict):
        data = data.get('posts') or data.get('data') or []
    since = parse(SINCE + 'T00:00:00Z')
    out = []
    for p in data:
        try:
            t = parse(str(p.get('created_at')))
        except Exception:
            continue
        if t < since:
            continue
        text = clean(p.get('content') or p.get('text') or '')
        if len(text) < 15 or re.fullmatch(r'(RT\s*)?https?://\S+', text) or re.match(r'RT\b', text):
            continue
        if not relevant(text):
            continue
        pid = str(p.get('id'))
        url = p.get('url') or f'https://truthsocial.com/@realDonaldTrump/{pid}'
        out.append({'id': 'ts-' + pid, 'type': 'post', 'url': url,
                    'phrases': [{'time': iso(t.replace(microsecond=0)), 'text': text[:MAX_TEXT]}]})
    stats['cnn'] = f'ok: {len(data)} постов в архиве, {len(out)} по теме с {SINCE}'
    return out


# ---------- котировки ----------

def window_of(ev):
    times = [parse(p['time']) for p in ev['phrases']]
    a = parse(ev['span']['start']) if ev.get('span') else min(times)
    b = parse(ev['span']['end']) if ev.get('span') else max(times)
    start = a.replace(second=0, microsecond=0) - PRE * MIN
    end = b.replace(second=0, microsecond=0) + (POST + 1) * MIN
    n = int((end - start) / MIN)
    return start, n, end, a


def scale_factor(raw_mids):
    med = statistics.median(raw_mids)
    for f in (1000, 100, 10000, 10, 100000, 1):
        if 20 <= med / f <= 250:
            return f
    return 1000


DUKA_CACHE = {}


def duka_hour(h):
    if h in DUKA_CACHE:
        return DUKA_CACHE[h]
    out = _duka_hour(h)
    if out is not None:
        DUKA_CACHE[h] = out
    return out


def _duka_hour(h):
    time.sleep(0.8)  # Dukascopy отвечает 503, если спрашивать слишком часто
    raw = get(DUKA_URL.format(y=h.year, m=h.month - 1, d=h.day, h=h.hour), timeout=12, tries=3, backoff=2)
    if raw is None:
        stats['dukascopy_missing'] += 1
        return None
    stats['dukascopy_files'] += 1
    if not raw:
        return []
    data = lzma.decompress(raw)
    out = []
    for i in range(0, len(data) - len(data) % 20, 20):
        ms, ask, bid, _, _ = struct.unpack('>3I2f', data[i:i + 20])
        out.append((h + dt.timedelta(milliseconds=ms), (ask + bid) / 2))
    return out


DAY_CACHE = {}
DUKA_DELAY = [1.0]   # пауза между запросами к Dukascopy; растёт после 503 и тает после удачных ответов


def duka_day(day):
    """Минутные свечи Dukascopy за сутки (один файл на день): [(конец минуты, close)], только минуты со сделками."""
    if day in DAY_CACHE:
        return DAY_CACHE[day]
    time.sleep(DUKA_DELAY[0])
    try:
        raw = get(DUKA_DAY.format(y=day.year, m=day.month - 1, d=day.day), timeout=15, tries=2, backoff=4)
    except urllib.error.HTTPError as e:
        if e.code in (429, 503):
            DUKA_DELAY[0] = min(25.0, DUKA_DELAY[0] * 2.5)
        raise
    DUKA_DELAY[0] = max(1.0, DUKA_DELAY[0] / 1.5)
    if raw is None:
        stats['dukascopy_missing'] += 1
        return None
    stats['dukascopy_days'] = stats.get('dukascopy_days', 0) + 1
    data = lzma.decompress(raw) if raw else b''
    recs = [struct.unpack('>5if', data[i:i + 24]) for i in range(0, len(data) - len(data) % 24, 24)]
    out = []
    if recs:
        # порядок полей у Dukascopy: время, open, close, low, high, объём; на всякий случай проверяем
        ok = sum(1 for r in recs if r[3] <= min(r[1], r[2]) and r[4] >= max(r[1], r[2]))
        alt = sum(1 for r in recs if r[3] <= min(r[1], r[4]) and r[2] >= max(r[1], r[4]))
        ci = 2 if ok >= alt else 4
        base = dt.datetime(day.year, day.month, day.day, tzinfo=dt.timezone.utc)
        for r in recs:
            if r[5] > 0:  # минуты без сделок Dukascopy заполняет прошлой ценой — их пропускаем
                out.append((base + dt.timedelta(seconds=r[0] + 60) - dt.timedelta(microseconds=1), r[ci]))
    DAY_CACHE[day] = out
    return out


def duka_days(start, n, now):
    """Окно из дневных файлов свечей; только для прошедших суток (UTC)."""
    end = start + n * MIN
    if end.date() >= now.date():
        return None
    ticks, d = [], start.date()
    while d <= end.date():
        got = duka_day(d)
        if got is None:
            return None
        ticks.extend(got)
        d += dt.timedelta(days=1)
    if not ticks:
        return []
    f = scale_factor([p for _, p in ticks])
    vals = to_minutes([(t, p / f) for t, p in ticks], start, n)
    return [None if v is None else round(v, 3) for v in fill_small_gaps(vals)]


DUKA_PAUSE = [0.0]   # после ошибки Dukascopy отдыхаем, а не бросаем его до конца запуска

HD_PAGE = 'https://www.histdata.com/download-free-forex-historical-data/?/ascii/1-minute-bar-quotes/bcousd/{y}/{m}'
HD_GET = 'https://www.histdata.com/get.php'
HD_EST = dt.timezone(dt.timedelta(hours=-5))   # HistData пишет время по EST без перехода на летнее
HD_CACHE = {}


def histdata_month(y, m):
    """Месячный архив минуток BCO/USD (Brent CFD) с HistData: {конец минуты UTC: close}."""
    if (y, m) in HD_CACHE:
        return HD_CACHE[(y, m)]
    page_url = HD_PAGE.format(y=y, m=m)
    page = (get(page_url, timeout=30, tries=2) or b'').decode('utf-8', 'replace')
    tk = re.search(r'id="tk"[^>]*value="([^"]+)"', page) or re.search(r'name="tk"[^>]*value="([^"]+)"', page)
    if not tk:
        HD_CACHE[(y, m)] = None
        raise RuntimeError('histdata: на странице нет токена')
    body = urllib.parse.urlencode({'tk': tk.group(1), 'date': str(y), 'datemonth': f'{y}{m:02d}', 'platform': 'ASCII',
                                   'timeframe': 'M1', 'fxpair': 'BCOUSD'}).encode()
    raw = get(HD_GET, timeout=90, tries=2, data=body,
              headers={'Referer': page_url, 'Origin': 'https://www.histdata.com',
                       'Content-Type': 'application/x-www-form-urlencoded'})
    out = {}
    with zipfile.ZipFile(io.BytesIO(raw or b'')) as z:
        name = next(n for n in z.namelist() if n.lower().endswith('.csv'))
        for line in z.read(name).decode('ascii', 'replace').splitlines():
            parts = line.strip().split(';')
            if len(parts) < 5:
                continue
            try:
                t = dt.datetime.strptime(parts[0], '%Y%m%d %H%M%S').replace(tzinfo=HD_EST).astimezone(dt.timezone.utc)
                out[t + MIN] = float(parts[4])
            except ValueError:
                continue
    stats['histdata_months'] = stats.get('histdata_months', 0) + 1
    HD_CACHE[(y, m)] = out
    return out


def histdata_window(start, n, now):
    """Только для завершённых месяцев: текущий месяц HistData выкладывает с задержкой."""
    end = start + n * MIN
    if (end.year, end.month) >= (now.year, now.month):
        return None
    ticks = []
    for y, m in sorted({(start.year, start.month), (end.year, end.month)}):
        got = histdata_month(y, m)
        if got is None:
            return None
        k = start
        while k <= end:
            if k in got:
                ticks.append((k, got[k]))
            k += MIN
    vals = to_minutes(ticks, start, n)
    return [None if v is None else round(v, 3) for v in fill_small_gaps(vals)]


def to_minutes(ticks, start, n):
    """Цена на начало каждой минуты: последняя котировка не позже этого момента."""
    vals = [None] * n
    for t, price in sorted(ticks):
        sec = (t - start).total_seconds()
        i = int(-(-sec // 60))  # ceil
        if 0 <= i < n:
            vals[i] = price
    return vals


def fill_small_gaps(vals, limit=3):
    out = list(vals)
    last = None
    for i, v in enumerate(out):
        if v is not None:
            if last is not None and 1 < i - last <= limit + 1:
                for k in range(last + 1, i):
                    out[k] = out[last]
            last = i
    return out


def duka_window(start, n, now):
    end = start + n * MIN
    h = start.replace(minute=0, second=0, microsecond=0)
    ticks, pending = [], False
    while h < end:
        if time.time() - T_START > BUDGET + 60:
            raise TimeoutError('время запуска вышло')
        if h + HOUR > now:
            pending = True
            break
        got = duka_hour(h)
        if got is None:
            if now - (h + HOUR) < 6 * HOUR:
                pending = True
            got = []
        ticks.extend(got)
        h += HOUR
    if not ticks:
        return None, pending
    f = scale_factor([p for _, p in ticks])
    vals = to_minutes([(t, p / f) for t, p in ticks], start, n)
    return [None if v is None else round(v, 3) for v in fill_small_gaps(vals)], pending


def yahoo_window(start, n):
    try:
        import yfinance as yf  # сам добывает cookie/crumb и обходит 429 у Yahoo
    except Exception:
        yf = None
    if yf is not None:
        age = dt.datetime.now(dt.timezone.utc) - start
        interval = '1m' if age < dt.timedelta(days=29) else '2m'
        stats['yahoo_calls'] += 1
        time.sleep(0.4)
        df = yf.Ticker('BZ=F').history(start=start - 3 * MIN, end=start + (n + 1) * MIN,
                                       interval=interval, prepost=True, auto_adjust=False)
        if df is not None and len(df):
            step = 60 if interval == '1m' else 120
            ticks = [(ts.to_pydatetime().astimezone(dt.timezone.utc) + dt.timedelta(seconds=step), float(c))
                     for ts, c in zip(df.index, df['Close']) if c == c]
            vals = fill_small_gaps(to_minutes(ticks, start, n))
            return [None if v is None else round(v, 3) for v in vals]
        return None
    return yahoo_http(start, n)


def yahoo_http(start, n):
    a = int(start.timestamp()) - 180
    b = int((start + n * MIN).timestamp()) + 60
    last_err = None
    for host in (1, 2):
        stats['yahoo_calls'] += 1
        try:
            raw = get(YAHOO_URL.format(host=host, a=a, b=b), tries=2)
        except Exception as e:
            last_err = e
            continue
        if not raw:
            continue
        j = json.loads(raw)
        res = (j.get('chart') or {}).get('result') or []
        if not res:
            continue
        r = res[0]
        ts = r.get('timestamp') or []
        q = ((r.get('indicators') or {}).get('quote') or [{}])[0]
        closes = q.get('close') or []
        ticks = [(dt.datetime.fromtimestamp(t + 60, dt.timezone.utc), float(c))
                 for t, c in zip(ts, closes) if c is not None]
        vals = fill_small_gaps(to_minutes(ticks, start, n))
        return [None if v is None else round(v, 3) for v in vals]
    if last_err:
        raise last_err
    return None


SERIES_URL = ('https://query{host}.finance.yahoo.com/v8/finance/chart/BZ%3DF'
              '?interval={iv}&period1={a}&period2={b}&includePrePost=true')


def yahoo_series(a, b, interval):
    """Непрерывный ряд BZ=F: [(unix-секунды начала бара, close)]."""
    try:
        import yfinance as yf
    except Exception:
        yf = None
    if yf is not None:
        stats['yahoo_calls'] += 1
        df = yf.Ticker('BZ=F').history(start=a, end=b, interval=interval, prepost=True, auto_adjust=False)
        out = []
        for ts, row in df.iterrows():
            c = row.get('Close')
            if c is not None and c == c:
                out.append((int(ts.timestamp()), float(c)))
        if out:
            return out
    last_err = None
    for host in (1, 2):
        stats['yahoo_calls'] += 1
        try:
            raw = get(SERIES_URL.format(host=host, iv=interval, a=int(a.timestamp()), b=int(b.timestamp())), tries=2)
        except Exception as e:
            last_err = e
            continue
        if not raw:
            continue
        res = (json.loads(raw).get('chart') or {}).get('result') or []
        if not res:
            continue
        ts = res[0].get('timestamp') or []
        closes = (((res[0].get('indicators') or {}).get('quote') or [{}])[0].get('close')) or []
        return [(int(t), float(c)) for t, c in zip(ts, closes) if c is not None]
    if last_err:
        raise last_err
    return []


CFD_PATH = os.path.join(DATA, 'brent_cfd.json')   # кэш часовых и 5-минутных баров CFD: прошлое не меняется


def cfd_bars(ticks, size):
    """[(конец минуты, close)] → [[начало бара в минутах от эпохи, close последней минуты бара]]."""
    out = {}
    for t, p in sorted(ticks):
        m = int((t - dt.timedelta(microseconds=1)).timestamp()) // 60
        out[m - m % size] = round(p, 2)
    return sorted([k, v] for k, v in out.items())


def update_cfd(now, months_budget=12, days_budget=40):
    """Часовой ряд Yahoo (BZ=F) в европейские часы иногда показывает другой месяц контракта: цена на 3–6 часов
    проваливается или подскакивает на 5–10 % и возвращается (например, 22–24 июля). Поэтому прошлое берём у CFD:
    завершённые месяцы — минутки HistData, остальные завершённые дни — минутные свечи Dukascopy.
    Это те же источники, что и у окон вокруг постов. Каждый запуск докачивает немного и кэширует."""
    cache = load_json(CFD_PATH, {})
    months, days = cache.setdefault('months', {}), cache.setdefault('days', {})
    missing = cache.setdefault('hd_missing', [])   # месяцы, которых у HistData нет: их добираем днями Dukascopy
    for key, v in months.items():                   # кэш первой версии: без отметки, целый ли месяц
        if 'end' not in v:
            yy, mm = int(key[:4]), int(key[5:])
            end = dt.datetime.fromtimestamp(v['h1'][-1][0] * 60, dt.timezone.utc)
            nxt = dt.datetime(yy + (mm == 12), mm % 12 + 1, 1, tzinfo=dt.timezone.utc)
            v.update(end=end.date().isoformat(), partial=nxt - end > dt.timedelta(days=3), got=iso(now - dt.timedelta(days=1)))
    first = parse(SINCE + 'T00:00:00Z') - dt.timedelta(days=2)
    y, m = first.year, first.month
    while (y, m) < (now.year, now.month) and months_budget > 0:
        key = f'{y}-{m:02d}'
        old_part = months.get(key, {}).get('partial') and now - parse(months[key]['got']) > dt.timedelta(hours=12)
        if (key not in months or old_part) and key not in missing and time.time() - T_START < BUDGET:
            months_budget -= 1
            try:
                got = histdata_month(y, m)
            except Exception as e:
                got = None
                note(f'cfd histdata {key}: {type(e).__name__}: {e}')
            if got:
                bars = cfd_bars(got.items(), 60)
                nxt = dt.datetime(y + (m == 12), m % 12 + 1, 1, tzinfo=dt.timezone.utc)
                end = dt.datetime.fromtimestamp(bars[-1][0] * 60, dt.timezone.utc)
                # HistData выкладывает месяц частями: недостающие дни добираем у Dukascopy, месяц перекачаем позже
                months[key] = {'h1': bars, 'src': 'histdata', 'got': iso(now), 'end': end.date().isoformat(),
                               'partial': nxt - end > dt.timedelta(days=3)}
                for k in [k for k in days if k[:7] == key and k <= months[key]['end']]:
                    del days[k]
            elif key not in months:
                missing.append(key)
        y, m = (y + 1, 1) if m == 12 else (y, m + 1)
    d = first.date()
    while now - dt.datetime(d.year, d.month, d.day, tzinfo=dt.timezone.utc) >= dt.timedelta(days=1) + DUKA_LAG and days_budget > 0:
        key, mk = d.isoformat(), d.isoformat()[:7]
        part = months.get(mk)
        need = (part is None and (mk in missing or mk == f'{now.year}-{now.month:02d}')) or \
            (part is not None and part.get('partial') and key > part['end'])
        if need and key not in days and time.time() - T_START < BUDGET:
            days_budget -= 1
            try:
                got = duka_day(d)
                if got is not None:
                    f = scale_factor([p for _, p in got]) if got else 1
                    ticks = [(t, p / f) for t, p in got]
                    days[key] = {'h1': cfd_bars(ticks, 60), 'm5': cfd_bars(ticks, 5), 'src': 'dukascopy'}
            except Exception as e:
                note(f'cfd dukascopy {key}: {type(e).__name__}: {e}')
                days_budget = min(days_budget, 3)
        d += dt.timedelta(days=1)
    # 5-минутки нужны только за последние две недели
    for key, v in days.items():
        if 'm5' in v and parse(key + 'T00:00:00Z') < now - dt.timedelta(days=16):
            del v['m5']
    with open(CFD_PATH, 'w', encoding='utf-8') as f:
        json.dump(cache, f, separators=(',', ':'))
    stats['cfd'] = {'months': len(months), 'days': len(days)}
    return months, days


def with_cfd(rows, months, days, key):
    """Бары Yahoo внутри месяцев и дней, которые есть у CFD, заменяем барами CFD; Yahoo остаётся только там, где CFD нет."""
    def covered(minute):
        d = dt.datetime.fromtimestamp(minute * 60, dt.timezone.utc).date().isoformat()
        mo = months.get(d[:7])
        return (key == 'h1' and mo is not None and minute <= mo['h1'][-1][0]) or (d in days and key in days[d])
    out = {r[0]: r[1] for r in rows if not covered(r[0])}
    if key == 'h1':
        for v in months.values():
            out.update(v['h1'])
    for v in days.values():
        out.update(v.get(key, []))
    return sorted([k, v] for k, v in out.items())


def update_series(now):
    """data/brent.json для графика: часовые бары с начала выборки и 5-минутки за две недели."""
    path = os.path.join(DATA, 'brent.json')
    old = load_json(path, {})
    try:
        months, days = update_cfd(now)
    except Exception as e:
        months, days = {}, {}
        note(f'cfd: {type(e).__name__}: {e}')
    src = 'Yahoo Finance, фьючерс Brent (BZ=F)'
    if months or days:
        src = 'CFD на Brent: HistData и Dukascopy; последние часы — Yahoo Finance, фьючерс BZ=F'
    out = {'updated': iso(now), 'source': src}
    jobs = (('h1', '1h', parse(SINCE + 'T00:00:00Z') - dt.timedelta(days=2)),
            ('m5', '5m', now - dt.timedelta(days=14)))
    for key, iv, a in jobs:
        try:
            rows = yahoo_series(a, now + MIN, iv)
        except Exception as e:
            rows = []
            note(f'brent {iv}: {type(e).__name__}: {e}')
        # храним минуты от эпохи и цену с центами: так файл в разы меньше
        rows = [[t // 60, round(c, 2)] for t, c in rows] or old.get(key) or []
        lo = int(a.timestamp()) // 60   # у HistData месяц целиком, а ряд начинается за два дня до войны
        out[key] = [r for r in with_cfd(rows, months, days, key) if r[0] >= lo]
    with open(path, 'w', encoding='utf-8') as f:
        json.dump(out, f, separators=(',', ':'))
    stats['series'] = {k: len(out[k]) for k in ('h1', 'm5')}


CBR_URL = 'https://www.cbr.ru/scripts/XML_daily.asp'


def update_rates(now):
    """data/rates.json: официальный курс доллара ЦБ РФ — для калькулятора «Сколько это стоило тебе»."""
    path = os.path.join(DATA, 'rates.json')
    old = load_json(path, {})
    raw = get(CBR_URL, timeout=20, tries=2)
    xml = (raw or b'').decode('windows-1251', 'replace')
    m = re.search(r'<Valute ID="R01235">.*?<Nominal>(\d+)</Nominal>.*?<Value>([\d,]+)</Value>', xml, re.S)
    d = re.search(r'<ValCurs Date="([\d.]+)"', xml)
    if not m:
        raise RuntimeError('в ответе ЦБ нет курса доллара')
    rate = float(m.group(2).replace(',', '.')) / int(m.group(1))
    out = {'usd_rub': round(rate, 4), 'date': d.group(1) if d else None, 'source': 'Банк России', 'updated': iso(now)}
    if out != {**old, 'updated': out['updated']}:
        with open(path, 'w', encoding='utf-8') as f:
            json.dump(out, f, ensure_ascii=False, separators=(',', ':'))
    stats['usd_rub'] = out['usd_rub']


def coverage(vals, a=0, b=None):
    part = vals[a:b]
    return sum(v is not None for v in part) / max(1, len(part))


def update_prices(ev, now):
    """Завершённые окна берём у Dukascopy (котировки идут каждую секунду, без дыр),
    свежие и запасной вариант — Yahoo (фьючерс BZ=F торгуется реже, в тихие минуты сделок нет)."""
    start, n, end, anchor = window_of(ev)
    ia = int((anchor.replace(second=0, microsecond=0) - start) / MIN)
    recent = now - start < dt.timedelta(days=YAHOO_DAYS)
    final = now - end >= DUKA_LAG
    vals, src, errored, duka_ok = None, None, False, False

    def duka_fail(e, what):
        fails['dukascopy'] += 1
        DUKA_PAUSE[0] = time.time() + min(240, 15 * 2 ** min(fails['dukascopy'], 4))
        note(f'{what} {ev["id"]}: {type(e).__name__}: {e}')

    def try_duka():
        nonlocal vals, src, errored, duka_ok
        if time.time() < DUKA_PAUSE[0]:
            errored = True
            return
        try:
            d = duka_days(start, n, now)
            if d is not None:
                fails['dukascopy'] = 0
                duka_ok = True
                if d and coverage(d) > (coverage(vals) if vals else 0):
                    vals, src = d, 'dukascopy'
                return
        except Exception as e:
            duka_fail(e, 'dukascopy-day')
            errored = True
            return
        if now - end > 2 * dt.timedelta(days=1):
            return
        try:  # окно в текущих сутках: файлы тиков по часам
            d, pending = duka_window(start, n, now)
            fails['dukascopy'] = 0
            duka_ok = True
            errored = errored or pending
            if d and coverage(d) > (coverage(vals) if vals else 0):
                vals, src = d, 'dukascopy'
        except Exception as e:
            duka_fail(e, 'dukascopy')
            errored = True

    def try_hist():
        nonlocal vals, src, errored, duka_ok
        if fails['histdata'] >= 3:
            return
        try:
            d = histdata_window(start, n, now)
            if d is None:
                return
            fails['histdata'] = 0
            duka_ok = True   # окно закрыто надёжным источником, перезапрашивать не нужно
            if d and coverage(d) > (coverage(vals) if vals else 0):
                vals, src = d, 'histdata'
        except Exception as e:
            fails['histdata'] += 1
            errored = True
            note(f'histdata {ev["id"]}: {type(e).__name__}: {e}')

    def try_yahoo():
        nonlocal vals, src, errored
        if fails['yahoo'] >= 4:
            errored = True
            return
        try:
            y = yahoo_window(start, n)
            fails['yahoo'] = 0
            if y and coverage(y) > (coverage(vals) if vals else 0):
                vals, src = y, 'yahoo'
        except Exception as e:
            fails['yahoo'] += 1
            errored = True
            note(f'yahoo {ev["id"]}: {type(e).__name__}: {e}')

    if final:
        try_duka()
        if vals is None or coverage(vals) < 0.6:
            try_hist()
        if (vals is None or coverage(vals) < 0.6) and recent:
            try_yahoo()
    elif recent:
        try_yahoo()
    ev['tries'] = ev.get('tries', 0) + 1
    old = (ev.get('prices') or {}).get('values')
    if vals and (not old or coverage(vals) >= coverage(old)):
        ev['prices'] = {'source': src, 'start': iso(start), 'step': 60, 'values': vals}
        stats['updated'].append(ev['id'])
    have = (ev.get('prices') or {}).get('values')
    near_anchor = bool(have) and coverage(have, ia, ia + 16) > 0
    if final and duka_ok:
        ev['regap'] = 1
    if not final:
        ev['state'] = 'pending'
    elif near_anchor:
        ev['state'] = 'done'
    elif not errored or ev['tries'] >= MAX_TRIES:
        ev['state'] = 'closed'          # источники ответили, но торгов не было (выходные, ночь)
    else:
        ev['state'] = 'pending'
    ev['closed'] = ev['state'] == 'closed'


# ---------- перевод ----------

tfails = {}


def chunk(text, limit=600):
    """Начало поста целыми предложениями: в пузыре всё равно видно около 230 знаков."""
    if len(text) <= limit:
        return text
    cut = text[:limit]
    m = max(cut.rfind('. '), cut.rfind('! '), cut.rfind('? '), cut.rfind('\n'))
    return cut[:m + 1] if m > limit * 0.4 else cut


# подпись и дежурная фраза в конце почти каждого поста: в пузыре они только съедают место
BOIL = re.compile(r'\s*(Thank you for your attention to this matter[.!]*|President\s+DONALD\s+J\.\s*TRUMP|'
                  r'President\s+DJT|\bDJT\s*$|DONALD\s+J\.\s*TRUMP\s*$)', re.I)


def clean_en(text):
    return re.sub(r'\s+', ' ', BOIL.sub(' ', text)).strip(' -—')


# машинный перевод тащит капслок и «Заглавные Существительные» оригинала. Ручные переводы лежат в data/ru.json,
# а для новых постов, пока их не перевели руками, хотя бы убираем капс, подпись и лишние «!!!»
KEEP_CAPS = {'США', 'НАТО', 'ОПЕК', 'ООН', 'ЕС', 'ОАЭ', 'КНР', 'ФРС', 'ВВП', 'СМИ', 'ЦРУ', 'ФБР', 'КСИР', 'СВПД', 'ХАМАС',
             'ПВО', 'ВМС', 'ВВС', 'СПГ', 'НПЗ', 'ИИ', 'MAGA', 'CNN', 'ABC', 'NBC', 'CBS', 'WSJ', 'TDS', 'IQ', 'LNG',
             'WTI', 'PGA', 'UFC', 'EPA', 'DOJ', 'FISA', 'USA', 'UK', 'EU', 'DEI', 'AI', 'TV'}
PROPER = ('трамп', 'иран', 'америк', 'байден', 'обам', 'китай', 'израил', 'европ', 'росси', 'украин', 'венесуэл',
          'ормуз', 'тегеран', 'вашингтон', 'катар', 'саудов', 'канад', 'мексик', 'техас', 'путин', 'зеленск',
          'нетаньях', 'хаменеи', 'пакистан', 'ливан', 'сири', 'ирак', 'япони', 'корея', 'кореи', 'франци', 'германи', 'британи',
          'аллах', 'конгресс', 'сенат', 'truth')


def clean_ru(t):
    t = re.sub(r'\s*Спасибо за внимание к этому вопросу[.!]*', '', t, flags=re.I)
    t = re.sub(r'\s*Президент\s+(ДОНАЛЬД|Дональд)(\s+(Дж|Д)\.\s*(ТРАМП|Трамп)\.?)?\s*$', '', t)
    t = re.sub(r'\s*Президент\s+ДЖТ\.?\s*$', '', t)

    def low(m):
        w = m.group(0)
        if w in KEEP_CAPS:
            return w
        w = w.lower()
        return w[0].upper() + w[1:] if w.startswith(PROPER) else w
    t = re.sub(r'\b[A-ZА-ЯЁ]{2,}\b', low, t)
    t = re.sub(r'(^|[.!?…]\s+)([«“"]?)([a-zа-яё])', lambda m: m.group(1) + m.group(2) + m.group(3).upper(), t)
    t = t.replace('«', '“').replace('»', '”')
    t = re.sub(r'!{2,}', '!', re.sub(r'\?{2,}', '?', t))
    return re.sub(r'\s+', ' ', t).strip()


def tr_llm(text):
    key = os.environ.get('LLM_API_KEY')
    base = (os.environ.get('LLM_BASE_URL') or 'https://api.proxyapi.ru/v1').rstrip('/')
    model = os.environ.get('LLM_MODEL') or 'z-ai/glm-4.7-flash'
    body = json.dumps({
        'model': model, 'temperature': 0.2,
        'messages': [
            {'role': 'system', 'content': 'Переведи пост политика на русский язык понятными обычными предложениями. '
                                          'Сохрани смысл и тон, но без капслока (кроме аббревиатур вроде США и НАТО), '
                                          'без заглавных букв у обычных слов и без подписи. Кавычки только “ ”. '
                                          'Без комментариев. Верни только перевод.'},
            {'role': 'user', 'content': text}]}).encode()
    raw = get(base + '/chat/completions', timeout=40, tries=2, data=body,
              headers={'Authorization': 'Bearer ' + key, 'Content-Type': 'application/json'})
    return json.loads(raw)['choices'][0]['message']['content'].strip()


def tr_google(text):
    url = ('https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=ru&dt=t&q='
           + urllib.parse.quote(text))
    j = json.loads(get(url, timeout=12, tries=2))
    return ''.join(seg[0] for seg in j[0] if seg and seg[0]).strip()


def tr_mymemory(text):
    url = 'https://api.mymemory.translated.net/get?langpair=en%7Cru&q=' + urllib.parse.quote(text[:480])
    j = json.loads(get(url, timeout=12, tries=2))
    if int(j.get('responseStatus') or 0) != 200:
        raise RuntimeError(str(j.get('responseDetails'))[:120])
    return (j.get('responseData') or {}).get('translatedText', '').strip()


def translators():
    out = [('llm', tr_llm)] if os.environ.get('LLM_API_KEY') else []
    return out + [('google', tr_google), ('mymemory', tr_mymemory)]


def translate(text):
    part = chunk(text)
    for name, fn in translators():
        if tfails.get(name, 0) >= 3:
            continue
        try:
            out = fn(part)
            if out:
                tfails[name] = 0
                return out[:MAX_TEXT], name
        except Exception as e:
            tfails[name] = tfails.get(name, 0) + 1
            note(f'перевод {name}: {type(e).__name__}: {e}')
    return None, None


# ---------- главное ----------

STOP = set('''a about above after again against all also am an and any are as at be because been before being below
between both but by can could did do does doing down during each even ever every few for from further get gets got had
has have having he her here hers him his how i if in into is it its just like made make many may me more most much must
my never new no nor not now of off on once one only or other our ours out over own per put really said same say says she
should so some such than that the their theirs them then there these they this those through to too under until up upon
us very via was way we well were what when where which while who whom why will with would yet you your
don't won't can't it's that's we're we've they're i'm i've let's there's
donald trump president j djt realdonaldtrump truth social www https http com html amp rt
thank thanks today tonight day days week time year years big great very much lot lots all ever really
attention matter going totally including total long want wants two completely done else far last others back place ago
end fact full happen high highly nothing number numbers first soon take asked change coming doesn't everything getting
give gone good longer able already bad best call know making start together absolutely based complete keep less let
level lost major left better quickly fast working times york failing always thing without anything didn't everyone
forward itself hard worse worst important please talking points therefore they've think three work actually asking away'''.split())
# «Thank you for your attention to this matter!» — подпись в конце многих постов, а не тема
PAIRS = re.compile(r'\b(?:united states|united kingdom|middle east|saudi arabia)\b', re.I)   # то же сочетание есть в tabs.js
WORDS_MIN = 4       # слово должно встречаться хотя бы в стольких постах
WORDS_MAX = 160     # сколько слов держать в словаре


def tokens(text):
    out = set()
    text = re.sub(r'\S*https?://\S+|\S+\.(?:com|org|net|gov)\S*', ' ', text or '')   # ссылки — не слова
    text = PAIRS.sub(lambda m: m.group(0).replace(' ', '-'), text)                      # «United States» — одно слово
    for w in re.findall(r"[A-Za-z][A-Za-z'’-]*[A-Za-z]", text):
        w = w.lower().replace('’', "'")
        if w.endswith("'s"):
            w = w[:-2]
        if len(w) < 3 or w in STOP or w.startswith('http'):
            continue
        out.add(w)
    return out


def update_words(posts):
    """Словарь для вкладки «Словарь рынка»: частые слова постов и их перевод (перевод кешируем)."""
    path = os.path.join(DATA, 'words.json')
    old = load_json(path, {})
    ru = old.get('ru') or {}
    df = {}
    for e in posts:
        if not e.get('prices'):
            continue
        for w in tokens(e['phrases'][0].get('text')):
            df[w] = df.get(w, 0) + 1
    top = [w for w, c in sorted(df.items(), key=lambda kv: (-kv[1], kv[0])) if c >= WORDS_MIN][:WORDS_MAX]
    done = 0
    for w in top:
        if w in ru or done >= 60 or time.time() - T_START > BUDGET + 120:
            continue
        try:
            t = tr_google(w)
        except Exception:
            t = None
        if t:
            ru[w] = t.strip().lower()
            done += 1
    out = {'updated': iso(now_utc()), 'stop': sorted(STOP), 'min': WORDS_MIN, 'words': top, 'ru': ru}
    with open(path, 'w', encoding='utf-8') as f:
        json.dump(out, f, ensure_ascii=False, separators=(',', ':'))
    stats['words'] = len(top)


def main():
    now = now_utc()
    os.makedirs(DATA, exist_ok=True)
    path = os.path.join(DATA, 'events.json')
    state = load_json(path, {'events': []})
    # тему поста проверяем только по полному тексту из архива CNN: в файле текст обрезан,
    # и раньше длинные посты отсеивались при загрузке, а потом добавлялись заново без котировок — каждый запуск
    known = {e['id']: e for e in state.get('events', [])}

    manual = load_json(os.path.join(DATA, 'manual.json'), {'events': []}).get('events', [])
    for m in manual:
        old = known.get(m['id'], {})
        same = old.get('phrases') == m.get('phrases') and old.get('span') == m.get('span')
        merged = dict(m)
        if same:
            for k in ('prices', 'state', 'tries', 'closed'):
                if k in old:
                    merged[k] = old[k]
        known[m['id']] = merged

    try:
        fresh = fetch_posts()
        for p in fresh:
            if p['id'] in known:
                old = known[p['id']]
                old['phrases'][0]['text'] = p['phrases'][0]['text']
            else:
                known[p['id']] = p
        # посты, которые архив больше не считает темой (поменялся фильтр), убираем — но только если архив пришёл целиком
        ids = {p['id'] for p in fresh}
        stored = [k for k, e in known.items() if e.get('type') == 'post']
        if len(ids) >= 0.5 * min(len(stored), MAX_POSTS):
            for k in stored:
                if k not in ids:
                    del known[k]
    except Exception as e:
        stats['cnn'] = f'ошибка: {type(e).__name__}: {e}'
        note(f'cnn: {type(e).__name__}: {e}')

    manual_ids = {m['id'] for m in manual}
    posts = sorted((e for e in known.values() if e['id'] not in manual_ids),
                   key=lambda e: e['phrases'][0]['time'], reverse=True)[:MAX_POSTS]
    events = [known[i] for i in manual_ids] + posts

    # ручные переводы (data/ru.json, ключ — id события, у второй и следующих фраз — id#номер) важнее машинных
    hand = load_json(os.path.join(DATA, 'ru.json'), {})
    for e in posts:
        for k, ph in enumerate(e.get('phrases') or []):
            r = hand.get(e['id'] + ('' if k == 0 else f'#{k}'))
            if r:
                ph['text_ru'], ph['tr'] = r, 'hand'
            elif ph.get('text_ru') and ph.get('tr') in ('google', 'mymemory') and not ph.get('clean'):
                ph['text_ru'], ph['clean'] = clean_ru(ph['text_ru']), 1

    have_llm = bool(os.environ.get('LLM_API_KEY'))
    for ev in posts:
        if stats['translated'] >= 120 or time.time() - T_START > 240:
            break
        ph = ev['phrases'][0]
        if ph.get('text_ru') and not (have_llm and ph.get('tr') in ('google', 'mymemory')):
            continue
        ru, how = translate(clean_en(ph['text']))
        if not ru:
            break
        ph['text_ru'], ph['tr'], ph['clean'] = clean_ru(ru), how, 1
        stats['translated'] += 1

    for e in events:  # окна Yahoo с дырами один раз перезапрашиваем у Dukascopy
        pr = e.get('prices') or {}
        if e.get('state') == 'done' and pr.get('source') == 'yahoo' and not e.get('regap') \
                and coverage(pr.get('values') or []) < 0.9 and time.time() - e.get('regap_t', 0) > 6 * 3600:
            e['state'] = 'pending'
            e['regap_t'] = int(time.time())   # не чаще раза в 6 часов, иначе запуски крутятся вхолостую
    todo = [e for e in events if e.get('state') not in ('done', 'closed', 'failed')
            and parse(e['phrases'][0]['time']) <= now]
    # сначала ручные выступления, потом посты без котировок (свежие первыми), в конце — перезапрос окон с дырами
    todo = [e for e in todo if e['id'] in manual_ids] + \
           sorted((e for e in todo if e['id'] not in manual_ids),
                  key=lambda e: (bool(e.get('prices')), -parse(e['phrases'][0]['time']).timestamp()))
    stats['finished'] = 0
    for ev in todo[:PER_RUN]:
        if time.time() - T_START > BUDGET:
            note('время запуска вышло, остальное в следующий раз')
            break
        before, had = ev.get('state'), bool(ev.get('prices'))
        update_prices(ev, now)
        if ev.get('state') in ('done', 'closed') and before not in ('done', 'closed') and not had:
            stats['finished'] += 1          # считаем только окна, у которых котировок ещё не было
    # сколько завершённых по времени окон ещё ждут котировок или перевода
    stats['backlog'] = sum(1 for e in events if e.get('state') not in ('done', 'closed', 'failed')
                           and not e.get('prices') and now - window_of(e)[2] >= DUKA_LAG)
    stats['untranslated'] = sum(1 for e in posts if not e['phrases'][0].get('text_ru'))
    prev = load_json(os.path.join(DATA, 'status.json'), {})
    moved = stats['finished'] + (stats['translated'] if stats['untranslated'] else 0)
    stats['idle'] = 0 if moved else prev.get('idle', 0) + 1   # подряд запусков без продвижения

    events.sort(key=lambda e: e['phrases'][0]['time'], reverse=True)
    try:
        update_series(now)
    except Exception as e:
        note(f'brent: {type(e).__name__}: {e}')
    try:
        update_rates(now)
    except Exception as e:
        note(f'cbr: {type(e).__name__}: {e}')
    try:
        update_words(posts)
    except Exception as e:
        note(f'words: {type(e).__name__}: {e}')
    out = {'updated': iso(now), 'events': events}
    with open(path, 'w', encoding='utf-8') as f:
        json.dump(out, f, ensure_ascii=False, separators=(',', ':'))
    counts = {}
    for e in events:
        counts[e.get('state', 'new')] = counts.get(e.get('state', 'new'), 0) + 1
    status = {'run': iso(now), 'seconds': round(time.time() - T_START), 'events': len(events), 'states': counts,
              'source_failures': fails, 'translator_failures': tfails,
              'with_prices': sum(1 for e in events if e.get('prices')), **stats,
              'errors': errors[-30:]}
    with open(os.path.join(DATA, 'status.json'), 'w', encoding='utf-8') as f:
        json.dump(status, f, ensure_ascii=False, indent=1)
    print(json.dumps({k: v for k, v in status.items() if k != 'updated'}, ensure_ascii=False)[:2000])


if __name__ == '__main__':
    main()
