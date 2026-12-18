// Главная: заголовок из данных, большой график Brent с постами и громкими событиями, реплей с Трампом.
{
  const $ = id => document.getElementById(id);
  const MON = ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'],
    MONN = ['январь', 'февраль', 'март', 'апрель', 'май', 'июнь', 'июль', 'август', 'сентябрь', 'октябрь', 'ноябрь', 'декабрь'],
    MONG = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
  const H = 3600e3, D = 24 * H, MSK = 3 * H;
  const nf = (v, d = 2) => v.toLocaleString('ru-RU', { minimumFractionDigits: d, maximumFractionDigits: d });
  const sg = (v, d = 2) => (v > 0 ? '+' : v < 0 ? '−' : '') + nf(Math.abs(v), d);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const cut = (s, n) => (s.length > n ? s.slice(0, n).replace(/[\s,.;:—-]+\S*$/, '') + '…' : s);
  const pl = (n, a, b, c) => { const m = n % 100, k = n % 10; return m > 10 && m < 20 ? c : k === 1 ? a : k >= 2 && k <= 4 ? b : c; };
  const mk = ms => new Date(ms + MSK);
  const hm = ms => { const d = mk(ms); return String(d.getUTCHours()).padStart(2, '0') + ':' + String(d.getUTCMinutes()).padStart(2, '0'); };
  const dm = ms => { const d = mk(ms); return d.getUTCDate() + ' ' + MON[d.getUTCMonth()]; };
  const tidy = s => (s || '').replace(/https?:\/\/\S+/g, '').replace(/\s+/g, ' ').trim();
  const inQ = t => '“' + t.replace(/[«“]/g, '‘').replace(/[»”]/g, '’') + '”';   // только верхние кавычки, внутренние — одиночные
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const pick = a => a[Math.floor(Math.random() * a.length)];

  const plot = $('plot'), svg = $('svg'), tip = $('tip'), playB = $('play'), seg = $('seg');
  let S = [], POSTS = [], NPOST = 0, PT = [], NEWS = [], G0 = { base: 0.25 }, OV = { t0: 0, t1: 1 }, EXT = [0, 1], G = null, hot = null, rng = 'all';
  const RP = { on: false, t: null, last: 0, wait: 0, done: new Set(), news: new Set(), say: null, mood: 'calm' };

  /* ---------- данные ---------- */
  // данные берутся из встроенного <script data-src> (локальная сборка tools/build_local.py) или с сервера
  const get = u => {
    const el = document.querySelector('script[data-src="' + u + '"]');
    if (el) try { return Promise.resolve(JSON.parse(el.textContent)); } catch (e) {}
    return fetch(u).then(r => (r.ok ? r.json() : null)).catch(() => null);
  };
  Promise.all([get('data/brent.json'), get('data/events.json'), get('data/context.json')]).then(([b, e, c]) => {
    if (!b || !b.h1) { $('nowC').textContent = 'Не удалось загрузить котировки. Обновите страницу.'; return; }
    const h1 = b.h1.map(p => [p[0] * 60e3, p[1]]), m5 = (b.m5 || []).map(p => [p[0] * 60e3, p[1]]);
    const cutT = m5.length ? m5[0][0] : Infinity;
    S = h1.filter(p => p[0] < cutT).concat(m5);
    POSTS = posts((e && e.events) || []);
    PT = ((e && e.events) || []).filter(v => v.type === 'post' && v.phrases && v.phrases.length).map(v => Date.parse(v.phrases[0].time)).sort((a, b) => a - b);
    NPOST = ((e && e.events) || []).filter(v => v.type === 'post').length;
    NEWS = ((c && c.events) || []).filter(v => v.loud).map(v => ({ ms: Date.parse(v.date + 'T12:00:00Z'), short: v.short || v.title, title: v.title, text: v.text, url: v.url, top: v.loud === 2 }));
    EXT = [S[0][0], S[S.length - 1][0]];
    if (b.updated) $('issue').textContent = 'Обновлено ' + mk(Date.parse(b.updated)).getUTCDate() + ' ' + MONG[mk(Date.parse(b.updated)).getUTCMonth()] + ', ' + hm(Date.parse(b.updated));
    lede();
    setRange('all');
    const big = POSTS.filter(p => p.r != null).sort((a, b) => Math.abs(b.r) - Math.abs(a.r))[0];
    if (big) say(big, false);
  });

  // реакция: где была цена через 15 минут после фразы (минутки вокруг каждого события)
  // BASE — «обычные 15 минут»: сдвиги цены в тех же окнах, но без поста (за полчаса до него и через 45–75 минут после)
  const BASE = [];
  function posts(evs) {
    const out = [];
    for (const e of evs) {
      if (!e.prices || !e.phrases || !e.phrases.length) continue;
      const v = e.prices.values || [], st = e.prices.step || 60, t0 = Date.parse(e.prices.start), q = Math.round(900 / st);
      const at = i => { for (let k = i; k >= Math.max(0, i - 2); k--) if (k < v.length && v[k] != null) return v[k]; return null; };
      if (!e.closed) {
        const i0 = Math.round((Date.parse(e.phrases[0].time) - t0) / (st * 1000));
        for (const s0 of [i0 - 2 * q, i0 - q, i0 + 3 * q, i0 + 4 * q]) {
          if (s0 < 0 || s0 + q >= v.length) continue;
          const a = at(s0), b = at(s0 + q);
          if (a != null && b != null) BASE.push(Math.abs(b / a - 1) * 100);
        }
      }
      for (const ph of e.phrases) {
        const ms = Date.parse(ph.time), i0 = Math.round((ms - t0) / (st * 1000));
        let r = null, d = null;
        const a = v[i0];
        if (!e.closed && a != null) {
          let k = Math.min(i0 + Math.round(900 / st), v.length - 1);
          while (k > i0 && v[k] == null) k--;
          if (k > i0) { d = v[k] - a; r = (v[k] / a - 1) * 100; }
        }
        const ru = tidy(ph.text_ru || ph.text);
        if (!ru) continue;
        out.push({ ms, ru, en: tidy(ph.text), id: e.id, url: e.url, type: e.type, title: e.title, r, d });
      }
    }
    return out.sort((a, b) => a.ms - b.ms);
  }

  // заголовок — басня про мальчика, который кричал «волки»: после постов нефть двигается как в соседние 15 минут без постов,
  // а настоящие «волки» (удары, закрытый Ормуз) двигают её на десятки долларов
  function lede() {
    const R = POSTS.filter(p => p.r != null), n = NPOST;
    const avg = R.reduce((s, p) => s + Math.abs(p.r), 0) / R.length, base = BASE.reduce((s, v) => s + v, 0) / (BASE.length || 1), k = avg / base;
    // самый большой рост за три дня — «настоящие волки»
    let rise = 0, wi = 0, wq = 0;
    for (let i = 0, j = 0; i < S.length; i++) {
      while (j < S.length && S[j][0] <= S[i][0] + 3 * D) j++;
      for (let q = i + 1; q < j; q++) if (S[q][1] - S[i][1] > rise) { rise = S[q][1] - S[i][1]; wi = i; wq = q; }
    }
    $('hl').textContent = 'Мальчик, который кричал “волки”';
    G0.base = base;
    const set = (id, v) => { const e = $(id); if (e) e.textContent = v; };
    set('kN', String(n));
    set('kR', nf(avg) + '%');
    set('kRb', 'В соседние 15 минут тех же дней, когда постов не было, цена меняется в среднем на ' + nf(base) + '%. ' +
      (k < 0.85 ? 'После постов цена меняется даже меньше обычного.' : k <= 1.2 ? 'Посты не двигают нефть сильнее обычного.' : 'После постов цена меняется лишь немного сильнее обычного.') +
      ' Расчёт по ' + R.length + ' ' + pl(R.length, 'фразе', 'фразам', 'фразам') + ', для которых есть котировки.');
    set('kW', '+' + Math.round(rise) + ' $');
    const d1 = mk(S[wi][0]), d2 = mk(S[wq][0]);
    const gs = S.slice(wi + 1, wq + 1).reduce((g, p, k) => g + (p[0] - S[wi + k][0] > 8 * H ? p[1] - S[wi + k][1] : 0), 0) / rise;
    set('kWd', 'Цена выросла с ' + nf(S[wi][1]) + ' до ' + nf(S[wq][1]) + ' $ ' + (d1.getUTCMonth() === d2.getUTCMonth() ? 'с ' + d1.getUTCDate() + ' по ' + d2.getUTCDate() + ' ' + MONG[d2.getUTCMonth()] : 'с ' + dm(S[wi][0]) + ' по ' + dm(S[wq][0])) + '.' +
      (gs >= 0.55 ? ' Больше половины роста пришлось на выходные, когда биржа была закрыта (на графике это пунктир).' : gs >= 0.4 ? ' Примерно половина роста пришлась на выходные, когда биржа была закрыта (на графике это пунктир).' : gs >= 0.25 ? ' Около трети роста пришлось на выходные, когда биржа была закрыта (на графике это пунктир).' : ''));
    STORY = { avg, base, wi, wq };
    story();
    const L = S[S.length - 1], P = priceAt(L[0] - D), ch = P ? (L[1] / P - 1) * 100 : null;
    $('nowP').textContent = nf(L[1]) + ' $';
    const c = $('nowC');
    c.className = 'num ' + (ch > 0 ? 'u' : ch < 0 ? 'd' : '');
    c.textContent = ch != null ? sg(ch) + '% за сутки' : '';
    c.parentNode.title = 'Brent, ' + dm(L[0]) + ', ' + hm(L[0]) + ' МСК';
  }

  /* ---------- сказка: три маленьких графика из тех же данных ---------- */
  let STORY = null;
  function story() {
    if (!STORY) return;
    const { avg, base, wi, wq } = STORY;
    // I. посты по дням — столбики растут как волосы над лицом пастушка
    const rug = $('vRug');
    if (rug) {
      const W = rug.clientWidth || 300, ph = W < 420;
      const yr = mk(EXT[0]).getUTCFullYear(), d0 = PT.length ? Math.floor((PT[0] + MSK) / D) * D - MSK : EXT[0];   // день первого поста, полночь по Москве
      const N = Math.max(1, Math.floor((EXT[1] - d0) / D) + 1), cnt = new Array(N).fill(0);
      for (const t of PT) { const i = Math.floor((t - d0) / D); if (i >= 0 && i < N) cnt[i]++; }
      const mx = Math.max(1, ...cnt), ti = cnt.indexOf(mx);
      const Hb = ph ? 104 : 140, hw = W / 2 - 6, Hf = ph ? 112 : 150, rr = Hf * 0.34, cx = W / 2, T = Hb + 30, Hh = T + Hf + 6;
      const L0 = cx - hw, R0 = cx + hw;
      // линия лба: верх скруглённого квадрата
      const top = x => { const d = Math.max(L0 + rr - x, x - (R0 - rr), 0); return T + rr - Math.sqrt(Math.max(0, rr * rr - d * d)); };
      const X = i => L0 + 4 + (i + 0.5) / N * (hw * 2 - 8), sw = Math.max(1, (hw * 2 - 8) / N * 0.8);
      const yv = v => T - v / mx * Hb, f = v => v.toFixed(1);
      let hair = '';
      cnt.forEach((c, i) => { if (c) { const x = X(i), y = top(x) + 1; hair += 'M' + f(x) + ',' + f(y) + 'v' + f(-c / mx * Hb); } });
      let g = '';
      const step = mx > 6 ? 2 : 1;
      for (let v = step; v <= mx; v += step) g += '<line class="hg" x1="' + f(L0) + '" x2="' + f(R0) + '" y1="' + f(yv(v)) + '" y2="' + f(yv(v)) + '"/><text class="hn" x="' + f(L0) + '" y="' + f(yv(v) - 3) + '">' + v + '</text>';
      let lab = '';
      for (let m = 3; m <= 11; m += ph ? 2 : 1) {
        const i = (Date.UTC(yr, m, 1) - MSK - d0) / D; if (i >= N) break;
        const x = X(i), y = top(x);
        lab += '<line class="hx" x1="' + f(x) + '" x2="' + f(x) + '" y1="' + f(y + 3) + '" y2="' + f(y + 8) + '"/><text class="hm" x="' + f(x) + '" y="' + f(y + 19) + '" text-anchor="middle">' + MON[m] + '</text>';
      }
      const td = mk(d0 + ti * D + MSK);
      const note = '<text class="ht" x="' + f(X(ti) + 6) + '" y="' + f(yv(mx) - 6) + '">' + mx + ' ' + pl(mx, 'пост', 'поста', 'постов') + ' за день, ' + td.getUTCDate() + ' ' + MON[td.getUTCMonth()] + '</text>';
      // лицо: полузакрытые глаза и открытый рот
      const ex = hw * 0.3, ey = T + Hf * 0.42, ew = Math.min(hw * 0.13, 30), eh = ew * 0.62;
      const eye = s => {
        const x = cx + s * ex;
        return '<path class="fw" d="M' + f(x - ew) + ',' + f(ey) + 'Q' + f(x) + ',' + f(ey - eh * 1.15) + ' ' + f(x + ew) + ',' + f(ey) + 'Q' + f(x) + ',' + f(ey + eh * 1.15) + ' ' + f(x - ew) + ',' + f(ey) + 'Z"/>' +
          '<circle class="fp" cx="' + f(x + s * ew * 0.12) + '" cy="' + f(ey + eh * 0.28) + '" r="' + f(eh * 0.55) + '"/>' +
          '<path class="fl" d="M' + f(x - ew - 2) + ',' + f(ey + 1) + 'Q' + f(x) + ',' + f(ey - eh * 1.35) + ' ' + f(x + ew + 2) + ',' + f(ey + 1) + 'Q' + f(x) + ',' + f(ey + eh * 0.05) + ' ' + f(x - ew - 2) + ',' + f(ey + 1) + 'Z"/>' +
          '<path class="fb" d="M' + f(x - ew * 1.05) + ',' + f(ey - eh * 1.6) + 'Q' + f(x) + ',' + f(ey - eh * 2.2) + ' ' + f(x + ew * 1.05) + ',' + f(ey - eh * 1.65) + '"/>';
      };
      const my = T + Hf * 0.74, mw = Math.min(hw * 0.13, 30), mh = Hf * 0.13;
      const face = '<rect class="ff" x="' + f(L0) + '" y="' + T + '" width="' + f(hw * 2) + '" height="' + Hf + '" rx="' + f(rr) + '"/>' + eye(-1) + eye(1) +
        '<path class="fn" d="M' + f(cx - 3) + ',' + f(T + Hf * 0.52) + 'q3,' + f(Hf * 0.06) + ' 7,' + f(Hf * 0.04) + '"/>' +
        '<ellipse class="fm" cx="' + f(cx) + '" cy="' + f(my) + '" rx="' + f(mw) + '" ry="' + f(mh) + '"/>' +
        '<path class="ft" d="M' + f(cx - mw * 0.62) + ',' + f(my + mh * 0.55) + 'Q' + f(cx) + ',' + f(my + mh * 0.05) + ' ' + f(cx + mw * 0.62) + ',' + f(my + mh * 0.55) + 'Q' + f(cx) + ',' + f(my + mh * 1.05) + ' ' + f(cx - mw * 0.62) + ',' + f(my + mh * 0.55) + 'Z"/>' +
        '<path class="fe" d="M' + f(cx - mw * 0.78) + ',' + f(my - mh * 0.55) + 'Q' + f(cx) + ',' + f(my - mh * 0.95) + ' ' + f(cx + mw * 0.78) + ',' + f(my - mh * 0.55) + 'L' + f(cx + mw * 0.7) + ',' + f(my - mh * 0.38) + 'Q' + f(cx) + ',' + f(my - mh * 0.72) + ' ' + f(cx - mw * 0.7) + ',' + f(my - mh * 0.38) + 'Z"/>';
      const defs = '<defs><linearGradient id="hairG" gradientUnits="userSpaceOnUse" x1="0" y1="' + T + '" x2="0" y2="' + (T - Hb) + '"><stop offset="0" stop-color="#ff8a1c"/><stop offset="1" stop-color="#ffd84a"/></linearGradient>' +
        '<linearGradient id="faceG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff4d2"/><stop offset="1" stop-color="#ffe39a"/></linearGradient></defs>';
      rug.setAttribute('viewBox', '0 0 ' + W + ' ' + Hh); rug.setAttribute('height', Hh);
      rug.innerHTML = defs + g + face + '<path class="hr" stroke-width="' + sw.toFixed(2) + '" d="' + hair + '"/>' + lab + note;
    }
    // II. две полосы: после поста и в обычные 15 минут
    const bars = $('vBars');
    if (bars) {
      const W = bars.clientWidth || 500, Hh = 92, mx = Math.max(avg, base) * 1.12, L = 0, w = v => (v / mx) * (W - 64);
      bars.setAttribute('viewBox', '0 0 ' + W + ' ' + Hh); bars.setAttribute('height', Hh);
      bars.innerHTML =
        '<text class="ml" x="0" y="12">после поста</text><rect class="bp" x="' + L + '" y="20" width="' + w(avg).toFixed(1) + '" height="18" rx="5"/><text class="bv" x="' + (w(avg) + 8).toFixed(1) + '" y="34">' + nf(avg) + '%</text>' +
        '<text class="ml" x="0" y="60">соседние 15 минут без постов</text><rect class="bb" x="' + (L + 0.75) + '" y="68.75" width="' + (w(base) - 1.5).toFixed(1) + '" height="16.5" rx="5"/><text class="bv m" x="' + (w(base) + 8).toFixed(1) + '" y="82">' + nf(base) + '%</text>';
    }
    // III. начало марта: три дня, за которые баррель подорожал больше всего
    const sp = $('vSpark');
    if (sp) {
      const W = sp.clientWidth || 500, Hh = 120, a = S[wi][0] - 4 * D, b = S[wq][0] + 3 * D;
      const P = S.filter(p => p[0] >= a && p[0] <= b), lo = Math.min(...P.map(p => p[1])), hi = Math.max(...P.map(p => p[1]));
      const X = t => 4 + (t - a) / (b - a) * (W - 8), Y = v => 14 + (1 - (v - lo) / (hi - lo || 1)) * (Hh - 40);
      // выходные (биржа закрыта) — пунктиром, как на большом графике
      let d = '', dj = '', gp = '', gj = '', prev = null;
      for (const p of P) {
        const pt = X(p[0]).toFixed(1) + ',' + Y(p[1]).toFixed(1), jump = p[0] >= S[wi][0] && p[0] <= S[wq][0], gap = prev && p[0] - prev[0] > 8 * H;
        if (gap) { const g = 'M' + X(prev[0]).toFixed(1) + ',' + Y(prev[1]).toFixed(1) + 'L' + pt; if (jump && prev[0] >= S[wi][0]) gj += g; else gp += g; }
        d += (d && !gap ? 'L' : 'M') + pt;
        if (jump) dj += (dj && !gap ? 'L' : 'M') + pt;
        prev = p;
      }
      const xa = X(S[wi][0]), xb = X(S[wq][0]), ya = Y(S[wi][1]), yb = Y(S[wq][1]);
      sp.setAttribute('viewBox', '0 0 ' + W + ' ' + Hh); sp.setAttribute('height', Hh);
      sp.innerHTML = '<rect class="sw" x="' + xa.toFixed(1) + '" y="0" width="' + (xb - xa).toFixed(1) + '" height="' + (Hh - 22) + '" rx="6"/>' +
        '<path class="sl" d="' + d + '"/><path class="sg" d="' + gp + '"/><path class="sj" d="' + dj + '"/><path class="sjg" d="' + gj + '"/>' +
        '<circle class="sd" cx="' + xa.toFixed(1) + '" cy="' + ya.toFixed(1) + '" r="4"/><circle class="sd" cx="' + xb.toFixed(1) + '" cy="' + yb.toFixed(1) + '" r="4"/>' +
        '<text class="ml" x="' + xa.toFixed(1) + '" y="' + (Hh - 6) + '" text-anchor="middle">' + dm(S[wi][0]) + '</text><text class="ml" x="' + xb.toFixed(1) + '" y="' + (Hh - 6) + '" text-anchor="middle">' + dm(S[wq][0]) + '</text>';
    }
  }
  addEventListener('resize', () => { clearTimeout(story.t); story.t = setTimeout(story, 150); });

  /* ---------- шкалы ---------- */
  function lb(a, t) { let l = 0, h = a.length; while (l < h) { const m = (l + h) >> 1; if (a[m][0] < t) l = m + 1; else h = m; } return l; }
  function priceAt(t) { const i = lb(S, t + 1) - 1; return i >= 0 ? S[i][1] : null; }
  // цена на нарисованной линии: между соседними котировками — по прямой, как идёт отрезок графика
  function priceLin(t) {
    const i = lb(S, t + 1) - 1;
    if (i < 0) return null;
    if (i >= S.length - 1 || S[i][0] === t) return S[i][1];
    const a = S[i], b = S[i + 1];
    return a[1] + (b[1] - a[1]) * (t - a[0]) / (b[0] - a[0]);
  }
  function nice(lo, hi, n) {
    const raw = (hi - lo) / n, p = Math.pow(10, Math.floor(Math.log10(raw)));
    const step = [1, 2, 2.5, 5, 10].map(k => k * p).find(s => s >= raw) || 10 * p;
    const out = [];
    for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) out.push(+v.toFixed(6));
    return { out, step };
  }
  // деления времени по московским суткам и месяцам
  function xticks(t0, t1, maxN) {
    const span = t1 - t0, steps = [[H, 'h'], [3 * H, 'h'], [6 * H, 'h'], [12 * H, 'h'], [D, 'd'], [2 * D, 'd'], [7 * D, 'w'], [1, 'm'], [2, 'm'], [3, 'm']];
    for (const [st, kind] of steps) {
      let n;
      if (kind === 'm') n = span / (30.4 * D * st); else n = span / st;
      if (n > maxN) continue;
      const out = [];
      if (kind === 'm') {
        const d = mk(t0);
        let y = d.getUTCFullYear(), m = d.getUTCMonth() + 1;
        for (;;) {
          if (m > 11) { y++; m -= 12; }
          const t = Date.UTC(y, m, 1) - MSK;
          if (t > t1) break;
          if (m % st === 0 || st === 1) out.push([t, m === 0 ? MONN[0] + ' ' + y : MONN[m]]);
          m += 1;
        }
      } else if (kind === 'w') {
        let t = Math.ceil((t0 + MSK - 4 * D) / (7 * D)) * 7 * D + 4 * D - MSK; // понедельники
        for (; t <= t1; t += 7 * D) out.push([t, dm(t)]);
      } else {
        let t = Math.ceil((t0 + MSK) / st) * st - MSK;
        for (; t <= t1; t += st) {
          const midnight = (t + MSK) % D === 0;
          out.push([t, kind === 'd' || midnight ? dm(t) : hm(t)]);
        }
      }
      return out;
    }
    return [];
  }

  /* ---------- рисование ---------- */
  // прореживание для экрана: в каждой колонке шириной ~2 px оставляем первую, самую низкую, самую высокую и последнюю цену,
  // поэтому линия не теряет пиков и провалов, а точка под курсором всегда лежит на нарисованной линии
  function visible() {
    const { t0, t1 } = OV, W = plot.clientWidth;
    const i0 = Math.max(0, lb(S, t0) - 1), i1 = Math.min(S.length, lb(S, t1) + 1);
    const bucket = (t1 - t0) / Math.max(120, (W - 60) / 2);
    const pts = [];
    let key = null, b = [];
    const flush = () => {
      if (!b.length) return;
      let lo = b[0], hi = b[0];
      for (const p of b) { if (p[1] < lo[1]) lo = p; if (p[1] > hi[1]) hi = p; }
      const keep = [b[0], lo, hi, b[b.length - 1]].sort((a, c) => a[0] - c[0]);
      for (const p of keep) if (pts[pts.length - 1] !== p) pts.push(p);
    };
    for (let i = i0; i < i1; i++) {
      const p = S[i], k = Math.floor((p[0] - t0) / bucket);
      if (k !== key) { flush(); b = []; key = k; }
      b.push(p);
    }
    flush();
    return { pts, bucket, dens: (i1 - i0) / Math.max(1, W - 60) };
  }
  function draw() {
    if (!S.length) return;
    const W = plot.clientWidth, Hh = plot.clientHeight, narrow = W < 520;
    const lane = narrow ? 30 : 40, m = { l: 4, r: narrow ? 40 : 50, t: 46, b: 28 + lane };
    const iw = W - m.l - m.r, ih = Hh - m.t - m.b, { t0, t1 } = OV, span = t1 - t0;
    const { pts, bucket, dens } = visible();
    const inR = pts.filter(p => p[0] >= t0 && p[0] <= t1);
    let lo = Math.min(...inR.map(p => p[1])), hi = Math.max(...inR.map(p => p[1]));
    if (!isFinite(lo)) { lo = 60; hi = 120; }
    const pad = Math.max((hi - lo) * 0.08, 0.15);
    lo -= pad; hi += pad * 1.4;
    const yt = nice(lo, hi, ih > 380 ? 6 : 4).out;
    const x = t => m.l + ((t - t0) / span) * iw, y = v => m.t + (1 - (v - lo) / (hi - lo)) * ih;
    const xT = x, yT = y, upto = RP.t != null ? RP.t : t1, xp = x(clamp(upto, t0, t1));
    G = { x, y, m, iw, ih, lo, hi, narrow, lane, dens, yt, upto };
    let s = '<defs><linearGradient id="ga" x1="0" y1="0" x2="0" y2="1"><stop offset="0" class="ga0"/><stop offset="1" class="ga1"/></linearGradient>' +
      '<filter id="glow" x="-5%" y="-30%" width="110%" height="160%"><feGaussianBlur stdDeviation="4"/></filter>' +
      '<linearGradient id="lensG" x1="0" y1="0" x2="1" y2="0"><stop offset="0" class="lg0"/><stop offset=".22" class="lgm"/><stop offset=".78" class="lgm"/><stop offset="1" class="lg1"/></linearGradient>' +
      '<clipPath id="cp"><rect x="' + m.l + '" y="0" width="' + Math.max(0, xp - m.l) + '" height="' + Hh + '"/></clipPath>' +
      '<clipPath id="cpa"><rect x="' + m.l + '" y="0" width="' + iw + '" height="' + Hh + '"/></clipPath></defs>';
    // сетка и шкала цены справа
    for (const v of yt) s += '<line class="gl" x1="' + m.l + '" x2="' + (m.l + iw) + '" y1="' + yT(v).toFixed(1) + '" y2="' + yT(v).toFixed(1) + '"/>' +
      '<text class="yt" x="' + (m.l + iw + 8) + '" y="' + (yT(v) + 4).toFixed(1) + '">' + nf(v, v % 1 ? (hi - lo < 3 ? 2 : 1) : 0) + '</text>';
    s += '<line class="base" x1="' + m.l + '" x2="' + (m.l + iw) + '" y1="' + (m.t + ih) + '" y2="' + (m.t + ih) + '"/>';
    for (const [t, l] of xticks(t0, t1, Math.max(3, Math.floor(iw / (narrow ? 70 : 95))))) {
      const X = xT(t);
      if (X < m.l + 14 || X > m.l + iw - 14) continue;
      s += '<line class="base" x1="' + X.toFixed(1) + '" x2="' + X.toFixed(1) + '" y1="' + (m.t + ih + lane) + '" y2="' + (m.t + ih + lane + 5) + '"/>' +
        '<text class="xt" x="' + X.toFixed(1) + '" y="' + (m.t + ih + lane + 19) + '" text-anchor="middle">' + esc(l) + '</text>';
    }
    // громкие события: пунктир и подпись сверху в одну-две строки
    const rows = [[], []];
    for (const e of NEWS.slice().sort((a, b) => b.top - a.top)) {
      if (e.ms < t0 || e.ms > t1) continue;
      const X = xT(e.ms), shown = e.ms <= upto;
      s += '<line class="evl" x1="' + X.toFixed(1) + '" x2="' + X.toFixed(1) + '" y1="' + (m.t - 30) + '" y2="' + (m.t + ih) + '" opacity="' + (shown ? 0.8 : 0.15) + '"/>' +
        (shown ? '<path class="evm" d="M' + X.toFixed(1) + ',' + (m.t - 7) + 'l4.5,4.5l-4.5,4.5l-4.5,-4.5z"/>' : '');
      const w = e.short.length * 6.9 + 14;
      const fit = r => rows[r].every(([a, b]) => X + w < a || X > b) && X + w < m.l + iw + m.r;
      const r = fit(0) ? 0 : fit(1) ? 1 : -1;
      if (r < 0) continue;
      rows[r].push([X - 2, X + w]);
      if (shown) s += '<text class="evt" x="' + (X + 4).toFixed(1) + '" y="' + (m.t - 30 + 6 + r * 14) + '">' + esc(e.short) + '</text>';
    }
    // линия цены: разрывы на выходных пунктиром
    const gapLim = span > 45 * D ? Infinity : Math.max(8 * H, bucket * 5);
    let d = '', gd = '', area = '';
    for (let i = 0; i < pts.length; i++) {
      const X = xT(pts[i][0]).toFixed(1), Y = yT(pts[i][1]).toFixed(1);
      if (i && pts[i][0] - pts[i - 1][0] > gapLim) {
        gd += 'M' + xT(pts[i - 1][0]).toFixed(1) + ',' + yT(pts[i - 1][1]).toFixed(1) + 'L' + X + ',' + Y;
        d += 'M' + X + ',' + Y;
      } else d += (i ? 'L' : 'M') + X + ',' + Y;
      area += (i ? 'L' : 'M') + X + ',' + Y;
    }
    if (pts.length) area += 'L' + xT(pts[pts.length - 1][0]).toFixed(1) + ',' + (m.t + ih) + 'L' + xT(pts[0][0]).toFixed(1) + ',' + (m.t + ih) + 'Z';
    s += '<g clip-path="url(#cpa)"><g clip-path="url(#cp)"><path class="ar" d="' + area + '" fill="url(#ga)"/><path class="gap" d="' + gd + '"/><path class="lnglow" d="' + d + '" filter="url(#glow)"/><path class="ln" d="' + d + '"/></g></g>';
    G.linePath = d;
    // выводы сказки прямо на графике: где пришли настоящие волки (самый большой рост за три дня)
    let wbx = null;
    if (STORY && S[STORY.wq]) {
      const a = S[STORY.wi][0], b = S[STORY.wq][0];
      if (b >= t0 && a <= t1 && b <= upto) {
        const xa = Math.max(m.l, xT(a)), xb = Math.min(m.l + iw, xT(b)), rise = Math.round(S[STORY.wq][1] - S[STORY.wi][1]);
        let dj = '', pv = null;
        for (const q of pts) if (q[0] >= a && q[0] <= b) { dj += (dj && !(pv && q[0] - pv[0] > gapLim) ? 'L' : 'M') + xT(q[0]).toFixed(1) + ',' + yT(q[1]).toFixed(1); pv = q; }
        const l1 = 'волки', l2 = '+' + rise + ' $ за 3 дня', w = l2.length * 7 + 8, yp = yT(S[STORY.wq][1]);
        const lx = xb + 8 + w < m.l + iw ? xb + 8 : xa - 8 - w, ly = clamp(yp - 4, m.t + 14, m.t + ih - 30);
        wbx = [lx - 2, ly - 14, lx + w, ly + 20];
        s += '<rect class="wb" x="' + xa.toFixed(1) + '" y="' + m.t + '" width="' + Math.max(3, xb - xa).toFixed(1) + '" height="' + ih + '" rx="3"/>' +
          '<path class="wj" d="' + dj + '"/>' +
          '<text class="wbl" x="' + lx.toFixed(1) + '" y="' + ly.toFixed(1) + '"><tspan class="h">' + l1 + '</tspan><tspan x="' + lx.toFixed(1) + '" dy="16">' + esc(l2) + '</tspan></text>';
      }
    }
    // посты: «гребёнка» внизу + точки на линии (все, если их немного, иначе самые громкие)
    const P = POSTS.filter(p => p.ms >= t0 && p.ms <= t1), many = P.length > 40;
    const top = P.filter(p => p.r != null).sort((a, b) => Math.abs(b.r) - Math.abs(a.r));
    const dots = many ? top.slice(0, narrow ? 4 : 7) : P.slice();
    const annN = narrow ? 1 : many ? 3 : 2, ann = new Set();
    for (const p of top) { if (ann.size >= annN) break; if ([...ann].every(q => Math.abs(q.ms - p.ms) > span * 0.06)) ann.add(p); }
    if (many) for (const p of ann) if (!dots.includes(p)) dots.push(p);
    if (hot && P.includes(hot) && !dots.includes(hot)) dots.push(hot);
    // «сейсмограф» под графиком: штрих на каждый пост, высота — насколько нефть сдвинулась за 15 минут;
    // пунктир — обычные 15 минут без постов
    const yL = m.t + ih + lane, full = lane - 8, hOf = r => Math.max(2, Math.min(1, Math.abs(r) / 1.2) * full);
    let rug = '', rugC = '';
    for (const p of P) {
      if (p.ms > upto) continue;
      if (p.r == null) rugC += 'M' + xT(p.ms).toFixed(1) + ',' + yL + 'v-2';
      else rug += 'M' + xT(p.ms).toFixed(1) + ',' + yL + 'v-' + hOf(p.r).toFixed(1);
    }
    const yB = (yL - hOf(G0.base)).toFixed(1);
    s += '<line class="base" x1="' + m.l + '" x2="' + (m.l + iw) + '" y1="' + yL + '" y2="' + yL + '"/>' +
      '<path class="rug" d="' + rug + '"/><path class="rugc" d="' + rugC + '"/>' +
      '<line class="bl" x1="' + m.l + '" x2="' + (m.l + iw) + '" y1="' + yB + '" y2="' + yB + '"/>' +
      '<text class="blt" x="' + (m.l + iw + 8) + '" y="' + (+yB + 4) + '">обычно</text>';
    // и что крики почти не двигают цену: штрихи «сейсмографа» держатся у пунктира «обычно»
    if (STORY && RP.t == null && span > 20 * D)
      s += '<text class="cl" x="' + (m.l + 6) + '" y="' + (m.t + ih - 8) + '"><tspan class="h">крики</tspan> ' +
        (narrow ? nf(STORY.avg) + '% после поста, обычно ' + nf(STORY.base) + '%' : 'после поста цена за 15 минут сдвигается на ' + nf(STORY.avg) + '%, в обычные 15 минут на ' + nf(STORY.base) + '%') + ' ↓</text>';
    G.dots = [];
    const boxes = wbx ? [wbx] : [];
    for (const p of dots) {
      if (p.ms > upto) continue;
      const X = xT(p.ms), v = priceLin(p.ms);
      if (v == null) continue;
      const Y = yT(v);
      G.dots.push({ p, X, Y });
      boxes.push([X - 6, Y - 6, X + 6, Y + 6]);
    }
    const linePts = pts.map(q => [xT(q[0]), yT(q[1])]);
    // сначала ищем место, где подпись не задевает линию; если такого нет, подпись ложится поверх с ореолом
    const hits = (b, loose) => boxes.some(o => !(b[2] < o[0] || b[0] > o[2] || b[3] < o[1] || b[1] > o[3])) ||
      (!loose && linePts.some(([a, c]) => a > b[0] - 4 && a < b[2] + 4 && c > b[1] - 4 && c < b[3] + 4)) || b[0] < m.l || b[2] > m.l + iw || b[1] < m.t - 4 || b[3] > m.t + ih - 12;
    let annS = '';
    for (const g of G.dots) {
      if (!ann.has(g.p)) continue;
      const q = inQ(cut(g.p.ru, narrow ? 22 : 34)), r2 = 'через 15 мин ' + sg(g.p.r) + '% · ' + dm(g.p.ms);
      const w = Math.max(q.length * 6.9, r2.length * 6.4) + 6, h = 36;
      // ищем ближайшее свободное место: сначала выше точки, потом ниже, со сдвигом влево-вправо
      const cand = [];
      for (let k = 1; k <= 24; k++) for (const sgn of [-1, 1]) for (const dx of [-w / 2, -w - 8, 8]) cand.push([dx, sgn < 0 ? -h - 10 - k * 12 : 10 + k * 12 - 12, k]);
      cand.sort((p, q) => p[2] - q[2]);
      let best = null;
      for (const [dx, dy] of cand) {
        const b = [g.X + dx, g.Y + dy, g.X + dx + w, g.Y + dy + h];
        if (!hits(b, false)) { best = b; break; }
      }
      if (!best) for (const [dx, dy] of cand.slice(0, 12)) { const b = [g.X + dx, g.Y + dy, g.X + dx + w, g.Y + dy + h]; if (!hits(b, true)) { best = b; break; } }
      if (best) {
        const b = best, dy = b[1] - g.Y;
        boxes.push(b);
        const ax = clamp(g.X, b[0] + 2, b[2] - 2), ay = dy < 0 ? b[3] - 2 : b[1];
        annS += '<line class="ll" x1="' + g.X.toFixed(1) + '" y1="' + (g.Y + (dy < 0 ? -5 : 5)).toFixed(1) + '" x2="' + ax.toFixed(1) + '" y2="' + ay.toFixed(1) + '"/>' +
          '<text class="an" x="' + (b[0] + 3).toFixed(1) + '" y="' + (b[1] + 14).toFixed(1) + '"><tspan class="q">' + esc(q) + '</tspan><tspan class="r ' + (g.p.r > 0 ? 'u' : 'd') + '" x="' + (b[0] + 3).toFixed(1) + '" dy="17">' + esc(r2) + '</tspan></text>';
      }
    }
    s += annS;
    for (const g of G.dots) s += '<circle class="pd' + (g.p === hot ? ' hot' : '') + '" cx="' + g.X.toFixed(1) + '" cy="' + g.Y.toFixed(1) + '" r="' + (g.p === hot ? 6 : many ? 5 : 4) + '"/>';
    // последняя цена или бегунок реплея
    if (RP.t != null && RP.t < t1) {
      const v = priceLin(RP.t);
      if (v != null) s += '<line class="phl" x1="' + xp.toFixed(1) + '" x2="' + xp.toFixed(1) + '" y1="' + yT(v).toFixed(1) + '" y2="' + (m.t + ih) + '"/><circle class="ph" cx="' + xp.toFixed(1) + '" cy="' + yT(v).toFixed(1) + '" r="6"/>';
    } else if (pts.length && S[S.length - 1][0] <= t1 + bucket) {
      const L = S[S.length - 1], Y = yT(L[1]);
      s += '<circle class="last" cx="' + xT(L[0]).toFixed(1) + '" cy="' + Y.toFixed(1) + '" r="3.5"/><text class="lastt" x="' + (m.l + iw + 8) + '" y="' + (Y + 4).toFixed(1) + '">' + nf(L[1], 1) + '</text>';
    }
    s += '<g id="hov"></g>';
    svg.innerHTML = s;
    if (hov) hover(hov.x, hov.y);
  }

  /* ---------- подсказки и выбор поста ---------- */
  let hov = null;
  function near(px, py) {
    if (!G) return null;
    let best = null, bd = 13;
    for (const g of G.dots) { const d = Math.hypot(g.X - px, g.Y - py); if (d < bd) { bd = d; best = g.p; } }
    if (!best && py > G.m.t + G.ih && py < G.m.t + G.ih + G.lane + 4) {
      let dx = 7;
      for (const p of POSTS) {
        if (p.ms < OV.t0 || p.ms > OV.t1 || (RP.t != null && p.ms > RP.t)) continue;
        const d = Math.abs(G.x(p.ms) - px);
        if (d < dx) { dx = d; best = p; }
      }
    }
    return best;
  }
  // курсор прилипает к ближайшей настоящей котировке (или к посту рядом), поэтому точка всегда на линии
  function hover(px, py) {
    const g = $('hov');
    if (!G || !g) return;
    const { m, iw, ih, x, y } = G;
    if (px < m.l || px > m.l + iw) { leave(); return; }
    const p = near(px, py);
    let t, v;
    if (p) { t = p.ms; v = priceLin(t); }
    else {
      const want = OV.t0 + ((px - m.l) / iw) * (OV.t1 - OV.t0);
      let i = lb(S, want);
      if (i >= S.length || (i > 0 && want - S[i - 1][0] < S[i][0] - want)) i--;
      if (i < 0) { leave(); return; }
      while (i > 0 && S[i][0] > G.upto) i--;
      if (S[i][0] < OV.t0 || S[i][0] > OV.t1 || S[i][0] > G.upto) { leave(); return; }
      t = S[i][0]; v = S[i][1];
    }
    if (v == null) { leave(); return; }
    const X = x(t), Y = y(v), L = lens(X, t);
    g.innerHTML = (L ? L.svg : '<line class="xh" x1="' + X.toFixed(1) + '" x2="' + X.toFixed(1) + '" y1="' + m.t + '" y2="' + (m.t + ih) + '"/>') +
      '<circle class="hd" cx="' + X.toFixed(1) + '" cy="' + Y.toFixed(1) + '" r="4.5"/>';
    tip.replaceChildren();
    const add = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; e.textContent = txt; tip.append(e); return e; };
    if (p) {
      add('span', 'm', dm(p.ms) + ', ' + hm(p.ms) + (p.type === 'speech' ? ' · выступление' : ' · Truth Social'));
      add('i', '', inQ(cut(p.ru, 150)));
      if (p.r != null) add('span', p.r > 0 ? 'u' : 'd', 'Через 15 минут нефть ' + sg(p.r) + '% (' + sg(p.d * 100, 0) + ' ¢)');
      else add('span', 'm', 'Биржа была закрыта');
      add('span', 'm', 'Нажмите, чтобы Трамп это сказал');
    } else {
      add('b', '', nf(v) + ' $');
      add('span', 'm', dm(t) + ', ' + hm(t));
    }
    tip.hidden = false;
    const W = plot.clientWidth, tw = tip.offsetWidth, th = tip.offsetHeight, off = 14 + (L ? L.half : 0);
    tip.style.left = clamp(X + off + tw > W ? X - tw - off : X + off, 0, W - tw) + 'px';
    tip.style.top = clamp(Y - th - 12, 0, plot.clientHeight - th) + 'px';
    plot.style.cursor = p ? 'pointer' : '';
    if (!RP.on) Trump.look((Y - m.t) / ih, -2 + ((X - m.l) / iw - 0.5) * 6);
  }
  // лупа времени: вертикальная стеклянная капсула растягивает по горизонтали участок вокруг курсора в K раз.
  // Шкала цены та же, что у графика (линии сетки проходят сквозь лупу), поэтому значения не искажаются;
  // внутри — все котировки без прореживания. Лупа появляется, только когда на экране спрятано больше одной цены на пиксель.
  function lens(X, t) {
    if (!G || drag || matchMedia('(pointer: coarse)').matches || G.dens < 1.6) return null;
    const { m, ih, iw, y } = G, K = clamp(Math.round(G.dens * 2) / 2, 2, 8), half = G.narrow ? 54 : 74;
    const pxT = (OV.t1 - OV.t0) / iw, win = (half / K) * pxT, top = m.t - 8, h = ih + 16;
    const lx = t2 => X + (t2 - t) / pxT * K;
    const i0 = Math.max(0, lb(S, t - win * 1.05) - 1), i1 = Math.min(S.length, lb(S, t + win * 1.05) + 1);
    let d = '', prev = null;
    const gapLim = Math.max(8 * H, pxT * 30 / K);
    for (let i = i0; i < i1; i++) {
      if (S[i][0] > G.upto) break;
      const pt = lx(S[i][0]).toFixed(1) + ',' + y(S[i][1]).toFixed(1);
      d += (prev != null && S[i][0] - prev < gapLim ? 'L' : 'M') + pt;
      prev = S[i][0];
    }
    let grid = '', marks = '';
    for (const v of G.yt) grid += '<line class="gl" x1="' + (X - half) + '" x2="' + (X + half) + '" y1="' + y(v).toFixed(1) + '" y2="' + y(v).toFixed(1) + '"/>';
    for (const e of NEWS) if (Math.abs(e.ms - t) < win && e.ms <= G.upto) marks += '<line class="evl" x1="' + lx(e.ms).toFixed(1) + '" x2="' + lx(e.ms).toFixed(1) + '" y1="' + top + '" y2="' + (m.t + ih) + '"/>';
    for (const p of POSTS) if (Math.abs(p.ms - t) < win && p.ms <= G.upto) { const v = priceLin(p.ms); if (v != null) marks += '<circle class="pd" cx="' + lx(p.ms).toFixed(1) + '" cy="' + y(v).toFixed(1) + '" r="3.5"/>'; }
    const r = 'x="' + (X - half).toFixed(1) + '" y="' + top + '" width="' + 2 * half + '" height="' + h + '" rx="' + Math.min(26, half * 0.45) + '"';
    const days = 2 * win / D, span = days >= 2 ? Math.round(days) + ' ' + pl(Math.round(days), 'день', 'дня', 'дней') : Math.round(2 * win / H) + ' ч';
    return { half, svg: '<clipPath id="lc"><rect ' + r + '/></clipPath>' +
      '<g clip-path="url(#cpa)"><g class="lens"><rect class="lbg" ' + r + '/>' +
      '<g clip-path="url(#lc)">' + grid + marks + '<line class="xh" x1="' + X.toFixed(1) + '" x2="' + X.toFixed(1) + '" y1="' + m.t + '" y2="' + (m.t + ih) + '"/><path class="lln" d="' + d + '"/></g>' +
      '<rect class="lrim" ' + r + ' fill="url(#lensG)"/>' +
      '<path class="lhi" d="M' + (X - half + 7).toFixed(1) + ',' + (top + 30) + 'V' + (top + Math.min(h * 0.45, 150)).toFixed(1) + '"/>' +
      '<text class="lk" x="' + X.toFixed(1) + '" y="' + (top + h - 10) + '" text-anchor="middle">×' + nf(K, K % 1 ? 1 : 0) + ' · ' + span + '</text></g></g>' };
  }
  function leave() { hov = null; tip.hidden = true; const g = $('hov'); if (g) g.innerHTML = ''; }

  // цитата живёт в блоке постоянной высоты (её задаёт рисунок Трампа), поэтому длинный пост не сдвигает график:
  // кегль уменьшается по шагу в 0,5 px, пока текст не влезет; если не влез и на минимуме, блок прокручивается
  const bin = $('bub').querySelector('.bin');
  function fitQuote() {
    const bq = $('bq');
    bq.style.fontSize = '';
    bin.scrollTop = 0;
    if (!bin.clientHeight) return;
    let fs = parseFloat(getComputedStyle(bq).fontSize);
    const min = innerWidth <= 700 ? 12 : 14;
    while (bin.scrollHeight > bin.clientHeight + 1 && fs > min) { fs = Math.max(min, fs - 0.5); bq.style.fontSize = fs + 'px'; }
    tail();
  }
  // если текст всё же не влез, низ блока притушен — видно, что его можно прокрутить
  const tail = () => bin.classList.toggle('more', bin.scrollTop + bin.clientHeight < bin.scrollHeight - 2);
  bin.addEventListener('scroll', tail, { passive: true });
  let fitW = 0;
  new ResizeObserver(es => { const w = Math.round(es[0].contentRect.width); if (w !== fitW) { fitW = w; fitQuote(); } }).observe(bin);
  if (document.fonts) document.fonts.ready.then(fitQuote);

  function say(p, voice = true) {
    hot = p;
    $('bq').textContent = p.ru.replace(/«/g, '“').replace(/»/g, '”');   // кавычку-украшение рисует CSS
    const meta = $('bmeta');
    meta.replaceChildren();
    meta.append(dm(p.ms) + ', ' + hm(p.ms) + (p.type === 'speech' ? ' · выступление' : ' · Truth Social') + ' · ');
    const r = document.createElement('span');
    if (p.r != null) { r.className = p.r > 0 ? 'u' : 'd'; r.textContent = 'нефть через 15 минут ' + sg(p.r) + '%'; } else r.textContent = 'биржа закрыта';
    meta.append(r, ' · ');
    const a = document.createElement('a');
    a.href = 'lab.html#' + encodeURIComponent(p.id);
    a.textContent = 'по минутам';
    meta.append(a);
    if (p.url) {
      const o = document.createElement('a');
      o.href = p.url; o.target = '_blank'; o.rel = 'noopener'; o.textContent = 'оригинал';
      meta.append(' · ', o);
    }
    fitQuote();
    if (!RP.on) Trump.mood(p.r == null ? 'calm' : p.r <= -0.3 ? 'joy' : p.r < -0.08 ? 'pleased' : p.r >= 0.3 ? 'shock' : p.r > 0.08 ? 'nervous' : 'calm');
    if (voice) Trump.speak(p.ru);
  }

  /* ---------- период, перетаскивание, масштаб ---------- */
  function setRange(name) {
    rng = name;
    const span = { week: 7 * D, month: 30 * D, q: 91 * D }[name] || (EXT[1] - EXT[0]) * 1.012, end = EXT[1] + span * 0.012;
    OV = { t0: Math.max(EXT[0], end - span), t1: end };
    for (const b of seg.querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.r === name));
    stopRp(true);
    draw();
  }
  function clampOv() {
    const full = EXT[1] - EXT[0] + 2 * D, span = clamp(OV.t1 - OV.t0, 8 * H, full);
    let t0 = clamp(OV.t0, EXT[0] - D, EXT[1] + D - span);
    OV = { t0, t1: t0 + span };
  }
  function custom() { rng = ''; for (const b of seg.querySelectorAll('button')) b.setAttribute('aria-pressed', 'false'); }
  function zoom(frac, f) {
    const span = OV.t1 - OV.t0, at = OV.t0 + span * frac, ns = span * f;
    OV = { t0: at - ns * frac, t1: at - ns * frac + ns };
    clampOv(); custom(); stopRp(true); draw();
  }
  seg.addEventListener('click', e => { const b = e.target.closest('button'); if (b) setRange(b.dataset.r); });
  let drag = null;
  const loc = e => { const r = plot.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  plot.addEventListener('pointerdown', e => {
    const [px, py] = loc(e);
    drag = { x: px, y: py, t0: OV.t0, t1: OV.t1, moved: false, id: e.pointerId, type: e.pointerType };
  });
  plot.addEventListener('pointermove', e => {
    const [px, py] = loc(e);
    if (drag && G) {
      const dx = px - drag.x;
      if (!drag.moved && Math.abs(dx) > 5 && (drag.type === 'mouse' || Math.abs(dx) > Math.abs(py - drag.y))) {
        drag.moved = true;
        try { plot.setPointerCapture(drag.id); } catch (_) {}
        plot.classList.add('drag');
        stopRp(true);
      }
      if (drag.moved) {
        const dt = (-dx / G.iw) * (drag.t1 - drag.t0);
        OV = { t0: drag.t0 + dt, t1: drag.t1 + dt };
        clampOv(); custom(); leave(); draw();
        return;
      }
    }
    hov = { x: px, y: py };
    hover(px, py);
  });
  plot.addEventListener('pointerup', e => {
    const d = drag;
    drag = null;
    plot.classList.remove('drag');
    if (d && !d.moved) {
      const [px, py] = loc(e), p = near(px, py);
      if (p) { Trump.unlock(); say(p); draw(); }
    }
  });
  plot.addEventListener('pointerleave', () => { if (!drag) leave(); });
  plot.addEventListener('pointercancel', () => { drag = null; plot.classList.remove('drag'); leave(); });
  plot.addEventListener('wheel', e => {
    if (!G) return;
    e.preventDefault();
    const [px] = loc(e);
    zoom(clamp((px - G.m.l) / G.iw, 0, 1), Math.exp(clamp(e.deltaY, -120, 120) * 0.0022));
  }, { passive: false });
  plot.addEventListener('keydown', e => {
    const span = OV.t1 - OV.t0;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      const dt = span * 0.12 * (e.key === 'ArrowLeft' ? -1 : 1);
      OV = { t0: OV.t0 + dt, t1: OV.t1 + dt }; clampOv(); custom(); draw(); e.preventDefault();
    } else if (e.key === '+' || e.key === '=') { zoom(0.5, 0.75); e.preventDefault(); }
    else if (e.key === '-' || e.key === '_') { zoom(0.5, 1 / 0.75); e.preventDefault(); }
  });
  const ro = new ResizeObserver(() => draw());
  ro.observe(plot);
  $('panel').addEventListener('click', () => { Trump.unlock(); if (hot) say(hot); });
  document.addEventListener('click', e => { const m = $('more'); if (m.open && !m.contains(e.target)) m.open = false; });

  /* ---------- реплей ---------- */
  // длительность: неделя 55 с … весь период 120 с, между ними по логарифму длины
  function dur() {
    const span = OV.t1 - OV.t0, a = Math.log(7 * D), b = Math.log(300 * D);
    return (55 + clamp((Math.log(span) - a) / (b - a), 0, 1) * 65) * 1000;
  }
  function speakable() {
    const P = POSTS.filter(p => p.ms >= OV.t0 && p.ms <= OV.t1);
    if (P.length <= 25) return new Set(P);
    return new Set(P.filter(p => p.r != null).sort((a, b) => Math.abs(b.r) - Math.abs(a.r)).slice(0, 10));
  }
  function chyron(e) {
    const c = document.querySelector('.chyron');
    if (!e) { c.classList.remove('on'); return; }
    $('ctag').textContent = 'Срочно';
    $('ctx').textContent = dm(e.ms) + ': ' + e.title + '. ' + (e.text || '');
    c.classList.add('on');
    clearTimeout(chyron.t);
    chyron.t = setTimeout(() => c.classList.remove('on'), 9000);
  }
  function btn() { playB.textContent = RP.on ? '❚❚ Пауза' : RP.t != null && RP.t < OV.t1 ? '▶ Дальше' : '▶ Реплей'; }
  function stopRp(reset) {
    if (!RP.on && RP.t == null) return;
    RP.on = false;
    Trump.busy = false;
    if (reset) { RP.t = null; chyron(null); }
    btn();
  }
  playB.addEventListener('click', () => {
    if (!S.length) return;
    if (RP.on) { RP.on = false; Trump.busy = false; btn(); return; }
    Trump.unlock();
    if (RP.t == null || RP.t >= OV.t1) {
      RP.t = OV.t0; RP.done = new Set(); RP.news = new Set(); RP.say = speakable();
      Trump.act('wave', true);
    }
    RP.on = true; RP.last = 0; RP.wait = performance.now() + 900;
    Trump.busy = true;
    leave(); btn();
    requestAnimationFrame(step);
  });
  function step(ts) {
    if (!RP.on) return;
    const dt = RP.last ? Math.min(0.1, (ts - RP.last) / 1000) : 0;
    RP.last = ts;
    const span = OV.t1 - OV.t0;
    if (!Trump.speaking && ts > RP.wait) {
      const prev = RP.t;
      RP.t = Math.min(OV.t1, RP.t + (span / dur()) * 1000 * dt);
      const p = POSTS.find(q => RP.say.has(q) && !RP.done.has(q) && q.ms > prev - 1 && q.ms <= RP.t);
      if (p) { RP.t = p.ms; RP.done.add(p); say(p); RP.wait = ts + 1000; }
      const e = NEWS.find(q => !RP.news.has(q) && q.ms > prev - 1 && q.ms <= RP.t);
      if (e) { RP.news.add(e); chyron(e); }
    }
    feel(ts);
    draw();
    if (RP.t >= OV.t1) { RP.on = false; Trump.busy = false; btn(); Trump.act(pick(['shrug', 'wave']), true); RP.t = null; setTimeout(draw, 0); return; }
    requestAnimationFrame(step);
  }
  // настроение по тому, что видит зритель: сдвиг цены за последние 2% периода в долях высоты графика
  const ACTS = { nervous: ['wipe', 'tie', 'headshake'], shock: ['facepalm', 'jump', 'phone'], pleased: ['nod', 'thumbs', 'wink'], joy: ['cheer', 'clap', 'dance'], uneasy: ['tie', 'wipe'] };
  function feel(ts) {
    if (!G) return;
    const span = OV.t1 - OV.t0, v = priceAt(RP.t), a = priceAt(RP.t - span * 0.02), b = priceAt(RP.t - span * 0.004);
    if (v == null || a == null) return;
    const k = (v - a) / (G.hi - G.lo), j = b == null ? 0 : (v - b) / (G.hi - G.lo);
    let m = 'calm';
    if (k > 0.16) m = 'shock'; else if (k > 0.06) m = 'nervous'; else if (k < -0.16) m = 'joy'; else if (k < -0.06) m = 'pleased';
    if (v < 70 && k < -0.03) m = 'uneasy';
    if (Math.abs(j) > 0.05) Trump.jolt(j > 0 ? 'up' : 'dn');
    const was = Trump.current;
    Trump.ease(m);
    if (Trump.current !== was && ACTS[Trump.current]) Trump.act(pick(ACTS[Trump.current]));
    Trump.look((G.y(v) - G.m.t) / G.ih, 3);
  }
}
