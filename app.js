// Эфир: график минутной цены Brent вокруг фразы, Трамп в телевизоре и его реакции. Звук — в sound.js, остальные вкладки — в tabs.js.
const $ = id => document.getElementById(id);
const pad = n => String(n).padStart(2, '0');
const MON = ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
const mskT = ms => {
  const d = new Date(ms + 3 * 3600e3);
  return { h: d.getUTCHours(), m: d.getUTCMinutes(), D: d.getUTCDate(), M: d.getUTCMonth() };
};
const hm = ms => {
  const t = mskT(ms);
  return pad(t.h) + ':' + pad(t.m);
};
const dm = ms => {
  const t = mskT(ms);
  return t.D + ' ' + MON[t.M];
};
const nf = (v, d = 2) => v.toLocaleString('ru-RU', { minimumFractionDigits: d, maximumFractionDigits: d });
const sg = (v, d = 2) => (v > 0 ? '+' : v < 0 ? '−' : '') + nf(Math.abs(v), d);
const pct = (a, b) => (b / a - 1) * 100;
const cut = (s, n) => (s.length > n ? s.slice(0, n).replace(/\s+\S*$/, '') + '…' : s);
// ссылки внутри постов в пузыре и подписях не читаются: убираем их, а пост из одной ссылки показываем доменом
const tidy = s => {
  const t = (s || '').replace(/\s*https?:\/\/\S+/g, '').replace(/[\s:–—-]+$/, '').trim();
  const m = t ? null : (s || '').match(/https?:\/\/(?:www\.)?([^/\s]+)/);
  return t || (m ? m[1] : '');
};
// цитата в «ёлочках»; кавычки внутри становятся “верхними лапками”, чтобы не было «««
const inQ = t => '«' + t.replace(/«/g, '“').replace(/»/g, '”') + '»';
const SRC = {
  histdata: 'HistData, CFD на Brent (BCO/USD)',
  dukascopy: 'Dukascopy, CFD на Brent',
  yahoo: 'Yahoo Finance, фьючерс BZ=F'
};
const DEMAND = 102.45e6; // мировой спрос на нефть, баррелей в сутки: прогноз МЭА на 2026 год
const HEAD = {
  bored: 'РЫНОК СПИТ: ЦЕНА НЕ МЕНЯЕТСЯ',
  calm: 'РЫНОК ЖДЁТ',
  pleased: 'НЕФТЬ ДЕШЕВЕЕТ, ПРЕЗИДЕНТ ДОВОЛЕН',
  joy: 'ОБВАЛ ЦЕН! ПРЕЗИДЕНТ ТАНЦУЕТ',
  smug: 'ПРЕЗИДЕНТ ПРИПИСЫВАЕТ УСПЕХ СЕБЕ',
  uneasy: 'В СТУДИИ НАПРЯЖЕНИЕ',
  nervous: 'НЕФТЬ ДОРОЖАЕТ, ПРЕЗИДЕНТ НЕРВНИЧАЕТ',
  shock: 'СРОЧНО: СКАЧОК ЦЕН',
  angry: 'РЫНОК НЕ ПОВЕРИЛ ПРЕЗИДЕНТУ'
};
const LIPS = {
  bored: 'M140,189 Q160,186 180,189',
  angry: 'M128,188 L192,188',
  calm: 'M128,184 Q160,194 192,184',
  pleased: 'M122,182 Q160,206 198,182',
  uneasy: 'M130,191 Q160,181 190,191',
  nervous: 'M126,188 Q143,180 160,188 Q177,196 194,186',
  shock: '',
  joy: '',
  smug: 'M130,187 Q152,193 168,186 Q180,180 194,177'
};
const FLOOR = 70; // ниже этой цены Brent американским сланцевым компаниям невыгодно бурить
const sel = $('ev'),
  ms = $('ms'),
  mf = $('mf'),
  tip = $('tip'),
  pres = $('pres'),
  jaw = $('jaw'),
  lip = $('lip'),
  pl = $('pl'),
  snd = $('snd');
let EVS = [],
  E = null,
  picked = false,
  play = 0,
  playing = false,
  lastT = 0,
  hov = null,
  speech = null,
  spoken = new Set(),
  focusJ = 0,
  restI = 0,
  geo = null,
  mood = 'calm',
  AC = null,
  master = null,
  embedded = false;

function prep(ev) {
  const st = Date.parse(ev.prices.start),
    step = (ev.prices.step || 60) * 1000,
    v = ev.prices.values.map(x => (x == null ? null : +x)),
    N = v.length;
  const ph = (ev.phrases || [])
    .map(p => ({ ...p, ms: Date.parse(p.time), i: Math.round((Date.parse(p.time) - st) / step) }))
    .filter(p => p.i >= 0 && p.i < N);
  const i0 = ev.span ? Math.round((Date.parse(ev.span.start) - st) / step) : ph.length ? ph[0].i : 0,
    R = [];
  for (let i = 1; i <= i0; i++) if (v[i] != null && v[i - 1] != null) R.push(pct(v[i - 1], v[i]));
  let sd = 0.05;
  if (R.length >= 5) {
    const mu = R.reduce((a, b) => a + b, 0) / R.length;
    sd = Math.sqrt(R.reduce((a, b) => a + (b - mu) ** 2, 0) / R.length);
  }
  sd = Math.max(sd, 0.02);
  let last = -1;
  for (let i = N - 1; i >= 0; i--)
    if (v[i] != null) {
      last = i;
      break;
    }
  const sp = ev.span ? [Math.round((Date.parse(ev.span.start) - st) / step), Math.round((Date.parse(ev.span.end) - st) / step)] : null;
  const a0 = sp ? Math.max(0, sp[0]) : ph.length ? ph[0].i : 0;
  const f = new Array(N).fill(null),
    run = new Array(N).fill(0);
  let pv = null;
  for (let i = 0; i < N; i++) {
    if (v[i] != null) {
      run[i] = pv != null && Math.abs(v[i] - pv) < 1e-9 && i ? run[i - 1] + 1 : 0;
      pv = v[i];
    } else run[i] = i ? run[i - 1] + 1 : 0;
    f[i] = pv;
  }
  const vv = v.filter(x => x != null),
    RG = vv.length ? Math.max(...vv) - Math.min(...vv) : 0;
  return { ...ev, st, step, v, f, run, N, ph, sd, last, sp, a0, RG };
}
const near = i => {
  if (!E) return null;
  for (let k = Math.min(Math.floor(i), E.N - 1); k >= 0; k--) if (E.v[k] != null) return E.v[k];
  return null;
};
// скачок: либо необычно для этой минуты (z), либо заметно глазом — за 3 минуты цена прошла 18% высоты графика
function jumpAt(k) {
  const f = E.f;
  if (k < 3 || f[k] == null || f[k - 3] == null || !E.RG) return 0;
  if (Math.abs(pct(f[k - 3], f[k])) < 0.05) return 0;
  const r = (f[k] - f[k - 3]) / E.RG;
  return Math.abs(r) >= 0.18 ? r : 0;
}
function sig(k) {
  const z = zAt(k),
    j = jumpAt(k),
    up = z > 3 || j > 0,
    dn = z < -3 || j < 0;
  return { up: up && !dn, dn: dn && !up, strong: Math.abs(z) > 5 || Math.abs(j) >= 0.35 };
}
function moodAt(i) {
  const k = Math.max(0, Math.min(E.N - 1, Math.round(i))),
    f = E.f;
  if (f[k] == null) return k >= E.a0 ? 'bored' : 'calm';
  if (E.run[k] >= 8) return 'bored';
  const s = sig(k),
    a = f[E.a0],
    lvl = a != null && k > E.a0 ? pct(a, f[k]) : 0,
    zc = lvl / (E.sd * Math.sqrt(Math.max(4, k - E.a0))),
    low = f[k] < FLOOR;
  const lr = a != null && k > E.a0 && E.RG ? (f[k] - a) / E.RG : 0;
  if (low) {
    if (s.dn && s.strong) return 'shock';
    if (s.dn || f[k] < FLOOR - 5) return 'nervous';
    if (s.up) return 'pleased';
    return 'uneasy';
  }
  const ph = E.ph.filter(p => p.i <= k).pop(),
    since = ph ? k - ph.i : 99;
  if (s.up) return s.strong ? 'shock' : since <= 6 ? 'angry' : 'nervous';
  if (s.dn) return s.strong ? 'joy' : 'pleased';
  if (lvl > 1.5 || (lvl > 0.2 && zc > 1) || (lr > 0.4 && lvl > 0.1)) return 'uneasy';
  if (lvl < -1.5 || (lvl < -0.2 && zc < -1) || (lr < -0.4 && lvl < -0.1)) return 'smug';
  return 'calm';
}
function restIndex() {
  if (!E.ph.length) return Math.max(E.last, 0);
  const a = E.ph[0].i,
    b = Math.min(E.last, E.ph[E.ph.length - 1].i + 15);
  let best = Math.min(a, Math.max(E.last, 0)),
    bz = -1;
  for (let k = a + 1; k <= b; k++) {
    const v = E.f;
    if (v[k] == null || v[k - 2] == null || E.run[k] >= 8) continue;
    const z = Math.abs(pct(v[k - 2], v[k]));
    if (z > bz) {
      bz = z;
      best = k;
    }
  }
  return best;
}
function ticks(lo, hi, n) {
  const raw = (hi - lo) / n,
    p = 10 ** Math.floor(Math.log10(raw)),
    st = [1, 2, 5, 10].map(k => k * p).find(k => k >= raw) || 10 * p,
    out = [];
  for (let x = Math.ceil(lo / st) * st; x <= hi + 1e-9; x += st) out.push(+x.toFixed(6));
  return { out, st };
}
function draw() {
  const W = ms.clientWidth,
    H = ms.clientHeight;
  if (!W || !H || !E || E.last < 0) return;
  const nar = W < 520,
    m = { l: 6, r: nar ? 46 : 56, t: 18, b: 30 },
    iw = W - m.l - m.r,
    ih = H - m.t - m.b;
  const vals = E.v.filter(x => x != null);
  let lo = Math.min(...vals),
    hi = Math.max(...vals);
  const pd = Math.max((hi - lo) * 0.1, 0.05);
  lo -= pd;
  hi += pd;
  const x = i => m.l + (i / (E.N - 1)) * iw,
    y = p => m.t + ((hi - p) / (hi - lo)) * ih;
  geo = { x, m, W, iw };
  const T = ticks(lo, hi, nar ? 4 : 6),
    dg = T.st < 0.1 ? 2 : T.st < 1 ? 1 : 0;
  let h = '';
  const sa = E.sp ? E.sp[0] : E.type === 'speech' && E.ph.length > 1 ? E.ph[0].i : null,
    sb = E.sp ? E.sp[1] : sa != null ? E.ph[E.ph.length - 1].i : null;
  if (sa != null)
    h +=
      '<rect class="spb" x="' +
      x(Math.max(0, sa)) +
      '" y="' +
      m.t +
      '" width="' +
      (x(Math.min(E.N - 1, sb)) - x(Math.max(0, sa))) +
      '" height="' +
      ih +
      '"/><text class="tick" x="' +
      (x(Math.max(0, sa)) + 6) +
      '" y="' +
      (m.t + 16) +
      '">речь</text>';
  for (const p of T.out)
    h +=
      '<line class="grid" x1="' +
      m.l +
      '" x2="' +
      (m.l + iw) +
      '" y1="' +
      y(p) +
      '" y2="' +
      y(p) +
      '"/><text class="tick" x="' +
      (W - 4) +
      '" y="' +
      (y(p) + 4) +
      '" text-anchor="end">' +
      nf(p, dg) +
      '</text>';
  h += '<line class="axis" x1="' + m.l + '" x2="' + (m.l + iw) + '" y1="' + (m.t + ih) + '" y2="' + (m.t + ih) + '"/>';
  const every = (E.N > 150 ? 30 : 15) * (nar ? 2 : 1);
  let tR = -1e9;
  for (let i = 0; i < E.N; i++) {
    const t = E.st + i * E.step,
      q = mskT(t);
    if ((q.h * 60 + q.m) % every === 0 && x(i) > 24 && x(i) < m.l + iw - 20) {
      const xi = x(i);
      if (xi - 19 < tR + 8) continue;
      tR = xi + 19;
      h += '<text class="tick" x="' + xi + '" y="' + (H - 8) + '" text-anchor="middle">' + hm(t) + '</text>';
    }
  }
  let d = '',
    pen = false;
  const lim = Math.min(Math.floor(play), E.N - 1);
  for (let i = 0; i <= lim; i++) {
    const v = E.v[i];
    if (v == null) {
      pen = false;
      continue;
    }
    d += (pen ? 'L' : 'M') + x(i).toFixed(1) + ',' + y(v).toFixed(1);
    pen = true;
  }
  if (play % 1 && lim + 1 < E.N && E.v[lim] != null && E.v[lim + 1] != null)
    d += 'L' + x(play).toFixed(1) + ',' + y(E.v[lim] + (E.v[lim + 1] - E.v[lim]) * (play - lim)).toFixed(1);
  h += '<path class="ln" d="' + d + '"/>';
  E.ph.forEach((p, j) => {
    if (p.i > play) return;
    const v = E.v[p.i] ?? near(p.i);
    if (v == null) return;
    const cx = x(p.i),
      cy = y(v);
    h +=
      '<line class="ql" x1="' +
      cx +
      '" x2="' +
      cx +
      '" y1="' +
      (cy + 7) +
      '" y2="' +
      (m.t + ih) +
      '"/><circle class="qd" cx="' +
      cx +
      '" cy="' +
      cy +
      '" r="' +
      (j === focusJ ? 7 : 5) +
      '"/>';
  });
  const ph = Math.min(play, E.last),
    pv = near(ph);
  if (pv != null) {
    if (playing || play < E.last) h += '<line class="xh" x1="' + x(ph) + '" x2="' + x(ph) + '" y1="' + m.t + '" y2="' + (m.t + ih) + '"/>';
    const r = x(ph) > W - m.r - 80;
    h +=
      '<circle class="hd" cx="' +
      x(ph) +
      '" cy="' +
      y(pv) +
      '" r="6.5"/><text class="lab" x="' +
      (r ? x(ph) - 9 : x(ph) + 9) +
      '" y="' +
      (y(pv) - 11) +
      '" text-anchor="' +
      (r ? 'end' : 'start') +
      '">' +
      nf(pv) +
      '</text>';
  }
  if (hov != null && E.v[hov] != null)
    h +=
      '<line class="xh" x1="' +
      x(hov) +
      '" x2="' +
      x(hov) +
      '" y1="' +
      m.t +
      '" y2="' +
      (m.t + ih) +
      '"/><circle class="hd" cx="' +
      x(hov) +
      '" cy="' +
      y(E.v[hov]) +
      '" r="5"/>';
  ms.innerHTML = h;
  showTip();
  const li = hov != null ? hov : ph,
    lv = hov != null ? E.v[hov] : pv;
  if (lv != null) {
    lookAt((lv - lo) / (hi - lo), playing || hov != null ? -4 : -2);
    scene((lv - lo) / (hi - lo), lv, li >= E.a0 ? E.v[E.a0] : null);
  }
  if (Math.round(li) !== crawl.k) {
    crawl.k = Math.round(li);
    crawl();
  }
}
function showTip() {
  if (hov == null || !geo || E.v[hov] == null) {
    tip.hidden = true;
    return;
  }
  const t = E.st + hov * E.step,
    a = E.v[E.a0];
  tip.replaceChildren();
  const add = (tag, txt, c) => {
    const n = document.createElement(tag);
    n.textContent = txt;
    if (c) n.className = c;
    tip.appendChild(n);
  };
  add('b', nf(E.v[hov]) + ' $');
  if (a != null)
    add('span', hov >= E.a0 ? sg(pct(a, E.v[hov])) + (E.sp ? '% с начала речи' : '% после фразы') : E.sp ? 'до речи' : 'до фразы');
  add('span', dm(t) + ', ' + hm(t) + ' МСК', 'tm');
  tip.hidden = false;
  const tx = geo.x(hov),
    tw = tip.offsetWidth;
  tip.style.left = (tx + 14 + tw > geo.W ? Math.max(0, tx - 14 - tw) : tx + 14) + 'px';
}
function bubble(j) {
  const p = E.ph[j];
  if (!p) return;
  const ru = tidy(p.text_ru),
    en = tidy(p.text);
  $('bt').textContent = ru ? inQ(cut(ru, 230)) : '“' + cut(en, 230) + '”';
  $('bub').querySelector('.bsc').scrollTop = 0;
  $('be').textContent = ru && en ? '“' + cut(en, 160) + '”' : '';
  $('be').hidden = !(ru && en);
  const bm = $('bm');
  bm.replaceChildren(
    document.createTextNode(
      (E.type === 'speech' ? 'Выступление' : 'Truth Social') +
        ', ' +
        dm(p.ms) +
        ', ' +
        hm(p.ms) +
        ' МСК' +
        (ru && p.tr && p.tr !== 'llm' ? ', машинный перевод' : '')
    )
  );
  const url = p.url || E.url;
  if (url && /^https:\/\//.test(url)) {
    const a = document.createElement('a');
    a.href = url;
    a.textContent = 'источник';
    a.target = '_blank';
    a.rel = 'noopener';
    bm.append('. ', a);
  }
}
function readout() {
  const ro = $('ro');
  if (!E.ph.length) {
    ro.textContent = '';
    return;
  }
  const i0 = E.a0,
    a = E.v[i0],
    parts = [];
  for (const [k, l] of [
    [5, '5 мин'],
    [15, '15 мин'],
    [60, 'час']
  ]) {
    const b = E.v[i0 + k];
    if (a != null && b != null) parts.push(sg(pct(a, b)) + '% за ' + l);
  }
  const w = worth();
  ro.textContent =
    (parts.length
      ? (E.sp ? 'С начала речи: ' : 'После фразы: ') + parts.join(', ')
      : a == null
        ? 'В момент фразы рынок был закрыт'
        : 'Данные после фразы ещё собираются') + (w != null ? '. Цена фразы: ' + money(w) + ' в сутки для мира' : '');
}
let moodT = 0;
function setMood(md) {
  if (md !== mood) {
    mood = md;
    moodT = performance.now();
    pres.dataset.mood = md;
    crawl();
    if (playing || EXT) {
      if (md === 'shock') sfx('gasp', 0.8, 5000);
      else if (md === 'joy') sfx('applause', 0.5, 6000);
    }
  }
}
const JUMPY = new Set(['nervous', 'angry', 'shock', 'pleased', 'joy']);
function easeMood(md) {
  const t = performance.now() - moodT;
  if (md === mood) return;
  if (t > 2400 || (JUMPY.has(md) && t > (JUMPY.has(mood) ? 1500 : 600))) setMood(md);
}
let joltT = 0;
function jolt(dir) {
  const t = performance.now();
  if (act || t - joltT < 1200 || RMQ.matches) return;
  joltT = t;
  pres.classList.remove('jolt-up', 'jolt-dn');
  void pres.getBoundingClientRect();
  pres.classList.add('jolt-' + dir);
  setTimeout(() => pres.classList.remove('jolt-' + dir), 550);
}
function worth() {
  const i0 = E.a0,
    a = E.v[i0];
  if (a == null) return null;
  let k = Math.min(i0 + 15, E.last);
  while (k > i0 && E.v[k] == null) k--;
  return k > i0 ? (E.v[k] - a) * DEMAND : null;
}
function money(x) {
  const m = Math.abs(x) / 1e6;
  return (x > 0 ? '+' : '−') + (m >= 1000 ? nf(m / 1000, 1) + ' млрд' : nf(Math.round(m), 0) + ' млн') + ' $';
}
let crawlKey = '',
  EXT = false;
function crawl() {
  if (EXT || !E || E.last < 0) return;
  const k = Math.round(Math.min(hov != null ? hov : play, E.last)),
    v = E.v[k] ?? near(k),
    a = E.v[E.a0],
    w = worth();
  const low = v != null && v < FLOOR,
    parts = [];
  if (v != null) parts.push('BRENT ' + nf(v) + ' $');
  if (v != null && a != null && k >= E.a0) parts.push((E.sp ? 'С НАЧАЛА РЕЧИ ' : 'ПОСЛЕ ФРАЗЫ ') + sg(pct(a, v)) + '%');
  parts.push(mood === 'bored' && E.v[k] == null ? 'БИРЖА НА ПЕРЕРЫВЕ' : low ? 'НЕФТЯНИКИ ТЕРПЯТ УБЫТКИ' : HEAD[mood] || HEAD.calm);
  if (w != null) parts.push('ЦЕНА ФРАЗЫ ' + money(w) + ' В СУТКИ ДЛЯ МИРА');
  const txt = parts.join('   •   ') + '   •   ';
  if (txt === crawlKey) return;
  crawlKey = txt;
  $('ctx').textContent = txt + txt;
  $('ctag').textContent = playing ? 'РЕПЛЕЙ' : E.state === 'pending' ? 'ЭФИР' : 'АРХИВ';
}
const GAL = 42,
  FUELK = 1.67,
  TANK = 50 / 3.785; // галлонов в баррели; налоги+переработка+доставка, $ за галлон; бак 50 л
function scene(frac, v, a) {
  pres.style.setProperty('--pump', (2.8 - 1.9 * Math.max(0, Math.min(1, frac))).toFixed(2) + 's');
  if (v != null) {
    $('monP').textContent = nf(v);
    $('monC').textContent = a != null ? sg(pct(a, v), 1) + '%' : '';
  }
  if (v != null) {
    const g = v / GAL + FUELK,
      c = Math.floor(g * 1000) % 10;
    $('fuelP').innerHTML = nf(Math.floor(g * 100) / 100) + '<sup>' + c + '</sup>';
    if (a != null) {
      const dc = ((v - a) / GAL) * 100;
      $('fuelD').textContent =
        (Math.abs(dc) < 0.05 ? '± 0' : sg(dc, 1)) +
        ' ¢ с момента фразы, бак 50 л ' +
        (Math.abs(dc * TANK) < 0.5 ? '± 0' : sg(dc * TANK, 0)) +
        ' ¢';
    } else $('fuelD').textContent = '1 $ за баррель ≈ 2,4 ¢ за галлон';
  }
}
let scareT = -1e9;
function scare() {
  const t = performance.now(),
    el = document.getElementById('scare'),
    tv = document.getElementById('tv');
  if (!el || t - scareT < 12000) return false;
  scareT = t;
  el.classList.remove('on');
  tv.classList.remove('shook');
  void el.offsetWidth;
  el.classList.add('on');
  tv.classList.add('shook');
  sfx('scare', 1);
  setTimeout(() => {
    el.classList.remove('on');
    tv.classList.remove('shook');
  }, 1150);
  setTimeout(() => {
    setMood('shock');
    doAct('jump', true);
    sfx('gasp', 0.8);
  }, 280);
  return true;
}
function flash() {
  pres.classList.remove('flash');
  void pres.getBoundingClientRect();
  pres.classList.add('flash');
  setTimeout(() => pres.classList.remove('flash'), 900);
}
let VOICE = null,
  BUF = {},
  decoding = null,
  cur = null;
const ACT = {
  wind: 3000,
  yawn: 2200,
  pound: 1700,
  thumbs: 1500,
  cheer: 1600,
  dance: 2400,
  laugh: 1800,
  brag: 1800,
  wink: 1100,
  relief: 1900,
  wave: 1600,
  glance: 1400,
  point: 1800,
  watch: 2000,
  sip: 2200,
  nod: 1200,
  headshake: 1300,
  fist: 1400,
  clap: 1600,
  wipe: 2200,
  tie: 1800,
  phone: 2600,
  facepalm: 1800,
  jump: 900,
  shrug: 1500
};
const HEADONLY = new Set(['glance', 'nod', 'headshake', 'wink', 'yawn']),
  RMQ = matchMedia('(prefers-reduced-motion: reduce)');
const IDLE = {
  bored: ['yawn', 'watch', 'yawn', 'glance'],
  angry: ['pound', 'headshake', 'phone'],
  calm: ['glance', 'watch', 'sip', 'point'],
  pleased: ['nod', 'thumbs', 'wink', 'glance', 'fist'],
  joy: ['dance', 'laugh', 'cheer', 'clap'],
  smug: ['wink', 'brag', 'sip', 'watch'],
  uneasy: ['tie', 'sip', 'glance', 'watch'],
  nervous: ['wipe', 'tie', 'headshake', 'point'],
  shock: ['facepalm', 'phone', 'wipe', 'headshake']
};
let act = null,
  actEnd = 0,
  lastA = {},
  nextIdle = performance.now() + 2500,
  windSeen = false,
  shockSeen = false,
  joySeen = false,
  lastMin = -1,
  stressAt = -99;
const pick = a => a[Math.floor(Math.random() * a.length)];
function stopAct() {
  if (act) {
    pres.classList.remove('act-' + act);
    act = null;
  }
}
function doAct(n, force) {
  const t = performance.now();
  if (RMQ.matches || !ACT[n]) return false;
  if (!force && act && t < actEnd) return false;
  if (!force && lastA[n] && t - lastA[n] < 3200) return false;
  if (speech && !HEADONLY.has(n)) return false;
  stopAct();
  void pres.getBoundingClientRect();
  act = n;
  actEnd = t + ACT[n];
  lastA[n] = t;
  pres.classList.add('act-' + n);
  nextIdle = t + ACT[n] + 3500 + Math.random() * 3500;
  if (n === 'laugh' && !speech) {
    const c = laughClip();
    if (c) voice(c, false);
  }
  return true;
}
function zAt(k) {
  const v = E.f;
  if (k < 2 || v[k] == null || v[k - 2] == null) return 0;
  return pct(v[k - 2], v[k]) / (E.sd * Math.SQRT2);
}
let reactT = 0;
function react(k) {
  const s = sig(k),
    ph = E.ph.filter(p => p.i <= k).pop(),
    since = ph ? k - ph.i : 99;
  const low = E.f[k] != null && E.f[k] < FLOOR,
    tn = performance.now();
  if (s.up || s.dn) jolt(s.up ? 'up' : 'dn');
  if (!(s.up || s.dn) && mood !== 'bored' && !low) return; // без сигнала не тратим паузу между реакциями
  if (tn - reactT < (s.up || s.dn ? 2200 : 3500)) return;
  reactT = tn;
  if (mood === 'bored') {
    if (Math.random() < 0.35) doAct(pick(['yawn', 'watch', 'yawn', 'sip']));
    return;
  }
  if ((s.up && !low) || (s.dn && low)) stressAt = k;
  if (s.strong && (s.up || s.dn) && scare()) return;
  if (s.up && s.strong && !low) {
    if (!shockSeen) {
      shockSeen = true;
      doAct('jump', true);
    } else doAct(since <= 6 ? pick(['facepalm', 'phone', 'wind']) : pick(['phone', 'wipe', 'headshake', 'wind']));
  } else if (low && s.dn) doAct(pick(['wipe', 'tie', 'phone', 'headshake', 'facepalm']));
  else if (s.up && !low && !windSeen && doAct('wind')) windSeen = true;
  else if (s.up && !low)
    doAct(since <= 6 ? pick(['pound', 'wind', 'headshake', 'phone']) : pick(['wind', 'headshake', 'wipe', 'tie', 'point']));
  else if (((s.dn && !low) || (s.up && low)) && k - stressAt <= 8 && doAct('relief')) stressAt = -99;
  else if (s.dn && s.strong) {
    if (!joySeen) {
      joySeen = true;
      doAct('cheer', true);
    } else doAct(pick(['dance', 'laugh', 'clap', 'cheer']));
  } else if (s.dn) doAct(pick(['nod', 'thumbs', 'fist', 'wink', 'brag']));
  else if (low && Math.random() < 0.3) doAct(pick(['wipe', 'tie', 'watch', 'glance']));
  else if (since >= 3 && since <= 5 && Math.abs(zAt(k)) < 1) doAct('shrug');
  else if (mood === 'smug' && Math.random() < 0.25) doAct(pick(['wink', 'brag', 'sip']));
  else if (Math.random() < 0.12) doAct(pick(['glance', 'point']));
}
let nextDart = 0;
function actTick(t) {
  if (act && t >= actEnd) stopAct();
  if (E && !playing && hov == null && t > nextDart) {
    lookAt(0.5 + (Math.random() - 0.5) * 0.8, -2 + (Math.random() - 0.5) * 6);
    nextDart = t + 1200 + Math.random() * 2600;
  }
  if (E && !playing && !speech && hov == null && t > nextIdle) {
    doAct(pick(IDLE[mood] || IDLE.calm));
    nextIdle = t + 5000 + Math.random() * 4000;
  }
}
function lookAt(frac, dx) {
  const ty = Math.max(-3.5, Math.min(3.5, (0.5 - frac) * 7));
  for (const g of pres.querySelectorAll('.look')) g.style.transform = 'translate(' + dx + 'px,' + ty.toFixed(1) + 'px)';
}
fetch('audio/voice.json')
  .then(r => (r.ok ? r.json() : null))
  .then(j => {
    if (j && Array.isArray(j.clips)) VOICE = j;
  })
  .catch(() => {});
const soundOn = () => snd.getAttribute('aria-pressed') === 'true';
function ac() {
  try {
    if (!AC) {
      AC = new (window.AudioContext || window.webkitAudioContext)();
      master = AC.createGain();
      master.gain.value = 0.9;
      master.connect(AC.destination);
    }
    if (AC.state !== 'running') AC.resume();
  } catch (e) {
    AC = null;
  }
  if (AC) {
    decodeAll();
    sfxLoad();
  }
  return AC;
}
function decodeAll() {
  if (decoding || !AC || !VOICE) return decoding;
  decoding = Promise.all(
    VOICE.clips.map(c =>
      fetch(c.file)
        .then(r => r.arrayBuffer())
        .then(b => new Promise((ok, no) => AC.decodeAudioData(b, ok, no)))
        .then(buf => {
          BUF[c.file] = buf;
        })
        .catch(() => {})
    )
  );
  return decoding;
}
function pickClip(text) {
  if (!VOICE) return null;
  const words = (text || '').trim().split(/\s+/).filter(Boolean).length,
    want = Math.max(4, Math.min(14, Math.round(words * 0.9)));
  const vm = mood === 'smug' ? 'calm' : mood;
  let pool = VOICE.clips.filter(c => c.mood === vm);
  if (!pool.length) pool = VOICE.clips.filter(c => c.mood === 'calm');
  pool.sort((a, b) => Math.abs(a.n - want) - Math.abs(b.n - want));
  return pool[Math.random() < 0.7 || pool.length < 2 ? 0 : 1];
}
function plan(text) {
  const words = (text || '').match(/[\p{L}\p{N}']+/gu) || ['бла'],
    syl = [];
  let t = 0.05;
  for (const w of words.slice(0, 12)) {
    const n = Math.min(3, Math.max(1, (w.match(/[aeiouyаеёиоуыэюя]/gi) || []).length));
    for (let k = 0; k < n; k++) {
      syl.push([t, t + 0.13]);
      t += 0.17;
    }
    t += 0.06;
  }
  return { syl, dur: t + 0.1 };
}
function speak(text) {
  if (act && !HEADONLY.has(act)) stopAct();
  voice(pickClip(text) || plan(text), true);
}
function laughClip() {
  if (!VOICE) return null;
  const l = VOICE.clips.filter(c => c.mood === 'laugh');
  return l.length ? pick(l) : null;
}
function voice(clip, phrase) {
  if (!clip) return;
  if (cur) {
    try {
      cur.stop();
    } catch (e) {}
    cur = null;
  }
  const now = performance.now() / 1000;
  const sp = { t0: now, syl: clip.syl, end: now + clip.dur + 0.1, clip, phrase };
  speech = sp;
  if (!clip.file || !soundOn() || !ac()) return;
  const start = () => {
    const b = BUF[clip.file];
    if (!b || speech !== sp) return false;
    const s = AC.createBufferSource();
    s.buffer = b;
    s.connect(master);
    s.start();
    cur = s;
    sp.t0 = performance.now() / 1000;
    sp.end = sp.t0 + clip.dur + 0.1;
    return true;
  };
  if (!start()) {
    sp.t0 = now + 30;
    sp.end = now + 30.5;
    const fallback = setTimeout(() => {
      if (speech === sp && sp.t0 > now + 1) {
        sp.t0 = performance.now() / 1000;
        sp.end = sp.t0 + clip.dur + 0.1;
      }
    }, 700);
    (decodeAll() || Promise.resolve()).then(() => {
      if (start()) clearTimeout(fallback);
    });
  }
}
function frame(now) {
  let open = 0;
  if (speech) {
    if (now >= speech.end) speech = null;
    else {
      const t = now - speech.t0;
      for (const s of speech.syl)
        if (t >= s[0] && t <= s[1]) {
          open = Math.sin(Math.PI * Math.min(1, ((t - s[0]) / (s[1] - s[0])) * 1.1));
          break;
        }
    }
  }
  let d = open * (mood === 'shock' ? 17 : 12);
  if (!speech && mood === 'shock') d = 14;
  if (!speech && mood === 'joy') d = 8;
  if (!speech && mood === 'angry') d = 4;
  if (!speech && act === 'yawn') {
    const q = 1 - (actEnd - performance.now()) / ACT.yawn;
    d = 18 * Math.max(0, Math.sin(Math.PI * Math.min(1, Math.max(0, (q - 0.12) / 0.7))));
  }
  jaw.style.transform = 'translateY(' + d.toFixed(1) + 'px)';
  lip.setAttribute('d', LIPS[mood] || 'M160,186 L160,186');
  lip.style.opacity = d > 2 ? 0 : 1;
  pres.classList.toggle('talk', !!(speech && speech.phrase));
  pres.classList.toggle('arm', !!(speech && speech.phrase));
  pres.classList.toggle('live', playing);
}
function updBtn() {
  pl.textContent = playing ? '❚❚ Пауза' : play >= E?.last ? '▶ Реплей' : '▶ Дальше';
}
function tick(ts) {
  const now = ts / 1000;
  if (playing && E) {
    const dt = lastT ? Math.min(0.1, now - lastT) : 0;
    lastT = now;
    if (!speech || !speech.phrase) {
      const near = E.ph.some(p => play >= p.i - 2 && play <= p.i + 30),
        prev = play;
      play = Math.min(E.last, play + dt * (near ? 1.5 : 3.4));
      const j = E.ph.findIndex((p, k) => !spoken.has(k) && prev <= p.i && play >= p.i);
      if (j >= 0) {
        play = E.ph[j].i;
        spoken.add(j);
        focusJ = j;
        bubble(j);
        flash();
        setMood(moodAt(play));
        sfx(E.type === 'speech' ? 'applause' : 'pop', E.type === 'speech' ? 0.35 : 0.9);
        speak(E.ph[j].text_ru || E.ph[j].text);
      }
      const c15 = E.a0 + 15;
      if (prev < c15 && play >= c15) {
        const w = worth();
        if (w != null && Math.abs(w) >= 1e9) sfx('cash', 0.8);
      }
      if (play >= E.last && !(speech && speech.phrase)) {
        playing = false;
        updBtn();
      }
    }
    if (hov == null) easeMood(moodAt(play));
    if (toneWant === 'air') {
      const k = Math.floor(play),
        p = E.f[k];
      if (p != null) {
        if (E.flo == null) {
          const fv = E.f.filter(x => x != null);
          E.flo = Math.min(...fv);
          E.fhi = Math.max(...fv);
        }
        toneAt((p - E.flo) / Math.max(1e-6, E.fhi - E.flo), !!(speech && speech.phrase));
      }
    }
    const mn = Math.floor(play);
    if (mn !== lastMin) {
      lastMin = mn;
      if (!(speech && speech.phrase)) react(mn);
    }
    draw();
  } else {
    lastT = 0;
    if (toneWant === 'air') toneOff();
  }
  frame(now);
  actTick(ts);
  requestAnimationFrame(tick);
}
function show(ev) {
  E = prep(ev);
  spoken = new Set();
  playing = false;
  hov = null;
  speech = null;
  $('empty').hidden = E.last >= 0;
  if (E.last < 0) $('empty').textContent = 'Котировок для этого заявления пока нет';
  play = Math.max(E.last, 0);
  restI = restIndex();
  focusJ = 0;
  if (E.type === 'speech' && E.ph.length > 1) {
    let bz = -1;
    E.ph.forEach((p, j) => {
      const a = E.v[p.i],
        b = E.v[Math.min(p.i + 5, E.N - 1)];
      if (a != null && b != null && Math.abs(pct(a, b)) > bz) {
        bz = Math.abs(pct(a, b));
        focusJ = j;
      }
    });
    restI = Math.min(E.ph[focusJ].i + 2, Math.max(E.last, 0));
  }
  bubble(focusJ);
  setMood(E.last >= 0 ? moodAt(restI) : 'calm');
  readout();
  $('meta').textContent = 'Brent, $ за баррель, время московское. Котировки: ' + (SRC[E.prices.source] || E.prices.source) + '.';
  updBtn();
  draw();
  document.dispatchEvent(new CustomEvent('cs:show'));
}
function label(e) {
  const t = Date.parse(e.phrases[0].time),
    txt = e.title || tidy(e.phrases[0].text_ru || e.phrases[0].text);
  return dm(t) + ', ' + hm(t) + ': ' + cut(txt.replace(/\s+/g, ' '), 52);
}
async function load(first) {
  let data;
  try {
    const emb = $('cs-data');
    if (emb) {
      data = JSON.parse(emb.textContent);
      embedded = true;
    } else {
      const r = await fetch('data/events.json?v=' + Math.floor(Date.now() / 6e4), { cache: 'no-store' });
      if (!r.ok) throw new Error(r.status);
      data = await r.json();
    }
  } catch (e) {
    if (first) {
      $('meta').textContent = 'Не удалось загрузить данные. Обновите страницу чуть позже.';
    }
    return;
  }
  const list = (data.events || [])
    .filter(
      e => e.prices && Array.isArray(e.prices.values) && e.prices.values.some(v => v != null) && e.phrases && e.phrases.length && !e.closed
    )
    .sort((a, b) => Date.parse(b.phrases[0].time) - Date.parse(a.phrases[0].time));
  if (!list.length) {
    if (first) {
      $('meta').textContent = 'Данные ещё собираются: первый запуск обновления занимает несколько минут.';
    }
    return;
  }
  const cur = E && E.id,
    changed = list.length !== EVS.length || list[0].id !== (EVS[0] && EVS[0].id);
  EVS = list;
  CS.words = data.words || CS.words;
  if (first || changed) {
    sel.replaceChildren(
      ...EVS.map(e => {
        const o = document.createElement('option');
        o.value = e.id;
        o.textContent = label(e);
        return o;
      })
    );
  }
  const hh = decodeURIComponent(location.hash.slice(1)),
    want = first ? (hh && hh[0] !== '/' ? hh : null) : cur;
  const pick = (want && EVS.find(e => e.id === want)) || (!picked || !cur ? EVS[0] : EVS.find(e => e.id === cur)) || EVS[0];
  sel.value = pick.id;
  if (first || pick.id !== cur || !playing) show(pick);
  if (first || changed) document.dispatchEvent(new CustomEvent('cs:data'));
}
function openEv(id, j) {
  const e = EVS.find(v => v.id === id);
  if (!e) return;
  picked = true;
  sel.value = id;
  show(e);
  if (j != null && E.ph[j]) {
    focusJ = j;
    bubble(j);
    restI = Math.min(E.ph[j].i + 2, Math.max(E.last, 0));
    setMood(moodAt(restI));
    draw();
  }
  try {
    history.replaceState(null, '', '#' + encodeURIComponent(id));
  } catch (_) {}
}
const CS = (window.CS = {
  get events() {
    return EVS;
  },
  get current() {
    return E && E.id;
  },
  words: null,
  DEMAND,
  FLOOR,
  fmt: { nf, sg, dm, hm, cut, pct, money, tidy, inQ },
  open: openEv,
  delta() {
    if (!E) return null;
    const w = worth();
    return w == null ? null : w / DEMAND;
  },
  pause() {
    if (playing) {
      playing = false;
      updBtn();
    }
    if (cur) {
      try {
        cur.stop();
      } catch (e) {}
      cur = null;
    }
    speech = null;
    toneOff();
  },
  redraw() {
    draw();
  },
  sound: {
    on: () => soundOn(),
    sfx: (n, g, gap) => sfx(n, g, gap),
    toneOn: o => toneOn(o || 'ov'),
    toneAt: (fr, q, m) => toneAt(fr, q, m),
    toneOff: o => {
      if (!o || toneWant === o) toneOff();
    },
    hush: ms => {
      toneHush = performance.now() + ms;
    },
    // состояние звука для проверки tests/smoke.py
    get state() {
      return {
        bufs: Object.keys(SBUF).length,
        tone: !!gGain,
        want: toneWant,
        ac: AC && AC.state,
        fr: +gFr.toFixed(2),
        quiet: gQuiet,
        mode: gFeel()[0],
        beat: gFeel()[1],
        style: gStyle,
        music,
        last: Object.keys(lastSfx)
      };
    }
  },
  // управление президентом из других вкладок (обзорный реплей)
  puppet: {
    scare: () => scare(),
    on() {
      EXT = true;
    },
    off() {
      EXT = false;
      crawlKey = '';
      crawl();
    },
    moodTo: m => setMood(m),
    ease: m => easeMood(m),
    act: (n, f) => doAct(n, f),
    speak: t => {
      if (soundOn()) ac();
      speak(t);
    },
    flash: () => flash(),
    jolt: d => jolt(d),
    scene: (fr, v, a) => scene(fr, v, a),
    look: fr => lookAt(fr, -4),
    ticker(tag, txt) {
      $('ctag').textContent = tag;
      $('ctx').textContent = txt + '   •   ' + txt + '   •   ';
    },
    hush() {
      if (cur) {
        try {
          cur.stop();
        } catch (e) {}
        cur = null;
      }
      speech = null;
    },
    get speaking() {
      return !!(speech && speech.phrase);
    },
    get mood() {
      return mood;
    }
  }
});
sel.addEventListener('change', () => {
  picked = true;
  const e = EVS.find(v => v.id === sel.value);
  if (e) {
    try {
      history.replaceState(null, '', '#' + encodeURIComponent(e.id));
    } catch (_) {}
    show(e);
  }
});
pl.addEventListener('click', () => {
  if (!E || E.last < 0) return;
  if (playing) {
    playing = false;
    updBtn();
    return;
  }
  if (soundOn()) ac();
  if (play >= E.last) {
    play = 0;
    spoken = new Set();
  }
  hov = null;
  playing = true;
  lastT = 0;
  shockSeen = false;
  windSeen = false;
  joySeen = false;
  stressAt = -99;
  lastMin = Math.floor(play);
  doAct('wave', true);
  if (soundOn()) {
    sfx('intro', 0.8);
    toneHush = performance.now() + 1700;
    toneOn('air');
  }
  updBtn();
});
{
  const mb = document.getElementById('mus') || document.createElement('button'),
    lbl = () => {
      mb.textContent = 'Музыка: ' + (music === 'techno' ? 'техно' : 'гитара');
    };
  lbl();
  mb.addEventListener('click', () => {
    setMusic(music === 'techno' ? 'guitar' : 'techno');
    lbl();
  });
}
snd.addEventListener('click', () => {
  const on = !soundOn(),
    w = toneWant;
  snd.setAttribute('aria-pressed', String(on));
  snd.textContent = on ? 'Звук' : 'Без звука';
  if (on) {
    ac();
    if (playing) toneOn('air');
    document.dispatchEvent(new CustomEvent('cs:sound'));
  } else {
    if (cur) {
      try {
        cur.stop();
      } catch (e) {}
      cur = null;
    }
    toneOff();
    toneWant = w;
  }
});
$('tv').addEventListener('click', () => {
  if (!E || !E.ph.length) return;
  if (soundOn()) ac();
  const p = E.ph[focusJ];
  speak(p.text_ru || p.text);
});
mf.addEventListener('pointermove', ev => {
  if (!geo || !E) return;
  const r = ms.getBoundingClientRect();
  let i = Math.round(((ev.clientX - r.left - geo.m.l) / geo.iw) * (E.N - 1));
  i = Math.max(0, Math.min(Math.floor(Math.min(play, E.last)), i));
  const was = hov;
  hov = E.v[i] == null ? null : i;
  if (hov != null && !speech) {
    const m0 = mood;
    setMood(moodAt(hov));
    if (mood !== m0 && hov !== was && Math.random() < 0.6) react(hov);
  }
  draw();
});
mf.addEventListener('pointerenter', () => {
  if (!playing) doAct('glance');
});
mf.addEventListener('pointerleave', () => {
  hov = null;
  if (E && !playing) setMood(moodAt(restI));
  draw();
});
mf.addEventListener('keydown', ev => {
  if (!E) return;
  if (ev.key === 'ArrowLeft' || ev.key === 'ArrowRight') {
    ev.preventDefault();
    let i = hov == null ? Math.floor(Math.min(play, E.last)) : hov;
    do {
      i += ev.key === 'ArrowRight' ? 1 : -1;
    } while (i > 0 && i < E.last && E.v[i] == null);
    hov = Math.max(0, Math.min(E.last, i));
    if (E.v[hov] == null) hov = null;
    else setMood(moodAt(hov));
    draw();
  } else if (ev.key === 'Escape') {
    hov = null;
    setMood(moodAt(restI));
    draw();
  }
});
const ro = new ResizeObserver(() => draw());
ro.observe(ms);
if (document.fonts) document.fonts.ready.then(() => draw());
try {
  const w = $('cs-words');
  if (w) CS.words = JSON.parse(w.textContent);
} catch (e) {}
if (!CS.words && !$('cs-data'))
  fetch('data/words.json?v=' + Math.floor(Date.now() / 36e5))
    .then(r => (r.ok ? r.json() : null))
    .then(j => {
      if (j) {
        CS.words = j;
        document.dispatchEvent(new CustomEvent('cs:words'));
      }
    })
    .catch(() => {});
load(true).then(() => {
  if (!embedded) setInterval(() => load(false), 5 * 60 * 1000);
});
requestAnimationFrame(tick);
