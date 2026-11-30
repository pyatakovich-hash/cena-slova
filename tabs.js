// Вкладки «Цены слова»: рейтинг фраз, игра «Угадай рынок», словарь рынка, календарь реакций.
// Данные и форматирование берём у основного скрипта страницы (window.CS).
(() => {
  const CS = window.CS;
  if (!CS) return;
  const $ = id => document.getElementById(id);
  const { nf, sg, dm, hm, cut, pct, money } = CS.fmt;
  const H = 15;            // реакцию считаем через 15 минут после фразы
  const TABS = ['overview', 'air', 'rating', 'game', 'words', 'calendar'];
  const tip = $('vtip');
  const el = (tag, cls, txt) => { const n = document.createElement(tag); if (cls) n.className = cls; if (txt != null) n.textContent = txt; return n; };
  const ru = p => (p.text_ru || '').trim();
  const quote = (p, n) => ru(p) ? '«' + cut(ru(p).replace(/\s+/g, ' '), n) + '»' : '“' + cut((p.text || '').replace(/\s+/g, ' '), n) + '”';
  const when = ms => dm(ms) + ', ' + hm(ms) + ' МСК';

  // ---------- реакции по каждой фразе ----------
  let STATS = [], statsKey = '';
  function stats() {
    const evs = CS.events || [];
    const key = evs.length + ':' + (evs[0] && evs[0].id);
    if (key === statsKey) return STATS;
    statsKey = key; STATS = [];
    for (const ev of evs) {
      const v = ev.prices.values, st = Date.parse(ev.prices.start), step = (ev.prices.step || 60) * 1000;
      ev.phrases.forEach((p, j) => {
        const ms = Date.parse(p.time), i = Math.round((ms - st) / step);
        if (i < 0 || i >= v.length) return;
        let ia = i; while (ia >= 0 && v[ia] == null) ia--;
        if (ia < 0 || i - ia > 3) return;                 // в момент фразы торгов не было
        let k = Math.min(i + H, v.length - 1); while (k > i && v[k] == null) k--;
        if (k - i < H - 3) return;                         // через 15 минут цены нет
        const a = v[ia], b = v[k];
        STATS.push({ ev, j, p, ms, i, a, b, d: pct(a, b), w: (b - a) * CS.DEMAND });
      });
    }
    STATS.sort((x, y) => y.ms - x.ms);
    return STATS;
  }

  // цвет: синий — нефть дешевела, красный — дорожала, серый — почти без движения
  const CAP = 0.4;
  function tint(d, max = 72) {
    const t = Math.max(-1, Math.min(1, d / CAP)), p = Math.round(Math.abs(t) * max);
    return 'color-mix(in oklab, var(' + (t >= 0 ? '--up' : '--dn') + ') ' + p + '%, var(--mid))';
  }
  function showTip(target, lines) {
    tip.replaceChildren(...lines.map(([t, c], k) => el(k ? 'span' : 'b', c || '', t)));
    tip.hidden = false;
    const r = target.getBoundingClientRect(), tw = tip.offsetWidth, th = tip.offsetHeight;
    let x = r.left + r.width / 2 - tw / 2, y = r.top - th - 10;
    if (y < 8) y = r.bottom + 10;
    x = Math.max(8, Math.min(innerWidth - tw - 8, x));
    tip.style.left = x + 'px'; tip.style.top = y + 'px';
  }
  const hideTip = () => { tip.hidden = true; };
  addEventListener('scroll', hideTip, { passive: true });
  function hoverable(node, lines) {
    node.addEventListener('pointerenter', e => { if (e.pointerType !== 'touch') showTip(node, lines()); });
    node.addEventListener('click', hideTip);
    node.addEventListener('pointerleave', hideTip);
    node.addEventListener('focus', () => showTip(node, lines()));
    node.addEventListener('blur', hideTip);
  }
  const reaction = s => sg(s.d) + '% за 15 минут, цена фразы ' + money(s.w) + ' в сутки';
  function openIn(s) { hideTip(); go('air'); CS.open(s.ev.id, s.j); scrollTo({ top: 0, behavior: 'smooth' }); }
  function postList(box, title, items) {
    box.replaceChildren();
    if (!items.length) return;
    if (title) box.append(el('h3', '', title));
    const ul = el('ul', 'plist');
    for (const s of items) {
      const li = el('li'), b = el('button');
      b.type = 'button';
      b.append(el('span', 'q', quote(s.p, 170)), el('span', 'm', when(s.ms) + '. ' + reaction(s)));
      b.addEventListener('click', () => openIn(s));
      li.append(b); ul.append(li);
    }
    box.append(ul);
  }
  function empty(view, h, text) {
    view.replaceChildren(el('h2', '', h), el('p', 'lead', text));
  }

  // ---------- 1. Самые дорогие слова ----------
  function rating() {
    const view = $('v-rating'), S = stats().filter(s => Math.abs(s.w) > 0);
    if (!S.length) return empty(view, 'Самые дорогие слова', 'Данные ещё собираются.');
    const up = S.filter(s => s.w > 0).sort((a, b) => b.w - a.w).slice(0, 10);
    const dn = S.filter(s => s.w < 0).sort((a, b) => a.w - b.w).slice(0, 10);
    const top = [...S].sort((a, b) => Math.abs(b.w) - Math.abs(a.w))[0];
    const max = Math.max(...[...up, ...dn].map(s => Math.abs(s.w)));
    view.replaceChildren(
      el('h2', '', 'Самые дорогие слова'),
      el('p', 'lead', 'Цена фразы — на сколько за сутки подорожала бы или подешевела вся нефть мира, если бы цена через 15 минут после слов президента так и осталась. Считаем по каждой из ' + S.length + ' фраз с котировками.'));
    const hero = el('button', 'hero'); hero.type = 'button';
    const hl = el('div'); hl.append(el('div', 'hv', money(top.w)), el('div', 'hu', top.w > 0 ? 'в сутки: столько стоила миру самая дорогая фраза' : 'в сутки: столько миру сэкономила самая выгодная фраза'));
    const hr = el('div'); hr.append(el('div', 'hq', quote(top.p, 220)), el('div', 'hm', when(top.ms) + '. ' + sg(top.d) + '% за 15 минут, тебе ' + fmtMe(personal(top.b - top.a)) + ' в месяц на бензин. Нажмите, чтобы посмотреть в эфире'));
    hero.append(hl, hr); hero.addEventListener('click', () => openIn(top));
    const wrap = el('div', 'rk');
    for (const [list, cls, title] of [[up, 'up', 'После этих слов нефть дорожала'], [dn, 'dn', 'После этих — дешевела']]) {
      const col = el('div'), h = el('h3'), sw = el('i'); sw.style.background = 'var(--' + cls + ')';
      h.append(sw, title); col.append(h);
      const ol = el('ol');
      list.forEach((s, k) => {
        const li = el('li'), b = el('button'); b.type = 'button';
        const row = el('span', 'barrow'), bar = el('span', 'bar ' + cls);
        bar.style.width = Math.max(1.5, Math.abs(s.w) / max * 52) + '%';
        row.append(bar, el('span', 'val', money(s.w)), el('span', '', dm(s.ms)));
        b.append(el('span', 'n', String(k + 1)), el('span', 'q', quote(s.p, 120)), row);
        b.addEventListener('click', () => openIn(s));
        hoverable(b, () => [[quote(s.p, 200)], [sg(s.d) + '% за 15 минут: ' + nf(s.a) + ' → ' + nf(s.b) + ' $'], [when(s.ms), 'tm']]);
        li.append(b); ol.append(li);
      });
      if (!list.length) ol.append(el('li', 'note', 'Пока таких фраз нет.'));
      col.append(ol); wrap.append(col);
    }
    view.append(hero, wrap, el('p', 'note', 'Мировой спрос — 102,5 млн баррелей в сутки (прогноз МЭА на 2026 год). Это мысленный эксперимент: цена через 15 минут обычно не держится целые сутки, а нефть дорожает и дешевеет не только из-за слов президента.'));
  }

  // ---------- 2. Угадай рынок ----------
  const G = { rounds: [], k: 0, score: 0, marks: [], answered: false };
  function newGame() {
    const pool = stats().filter(s => Math.abs(s.d) >= 0.05);
    const a = [...pool];
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    Object.assign(G, { rounds: a.slice(0, Math.min(10, a.length)), k: 0, score: 0, marks: [], answered: false });
  }
  function game() {
    const view = $('v-game');
    if (!G.rounds.length) newGame();
    if (!G.rounds.length) return empty(view, 'Угадай рынок', 'Данные ещё собираются.');
    view.replaceChildren(el('h2', '', 'Угадай рынок'), el('p', 'lead', 'Президент только что это написал. Что будет с нефтью через 15 минут: подорожает или подешевеет? Слева на графике — полчаса до фразы.'));
    const box = el('div', 'game'); view.append(box);
    if (G.k >= G.rounds.length) return finish(box);
    const s = G.rounds[G.k];
    const top = el('div', 'gtop'), dots = el('div', 'gdots');
    G.rounds.forEach((_, k) => { const i = el('i', k === G.k ? 'cur' : (G.marks[k] ? 'ok' : ''), G.marks[k] == null ? '' : (G.marks[k] ? '✓' : '✗')); dots.append(i); });
    top.append(el('span', '', 'Фраза ' + (G.k + 1) + ' из ' + G.rounds.length + ', ' + when(s.ms)), dots);
    const t = el('p', 'gt', quote(s.p, 260)), en = el('p', 'gen', ru(s.p) ? '“' + cut((s.p.text || '').replace(/\s+/g, ' '), 140) + '”' : '');
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); svg.id = 'gc'; svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', 'Цена Brent за 30 минут до фразы');
    const btns = el('div', 'gbtns'), bu = el('button', 'gu', 'Подорожает ↑'), bd = el('button', 'gd', 'Подешевеет ↓');
    bu.type = bd.type = 'button'; btns.append(bu, bd);
    const res = el('p', 'gres'); res.setAttribute('aria-live', 'polite');
    box.append(top, t, en, svg, btns, res);
    const ser = series(s);
    drawGame(svg, ser, 0);
    const answer = up => {
      if (G.answered) return; G.answered = true;
      bu.disabled = bd.disabled = true;
      const ok = (s.d > 0) === up; G.marks[G.k] = ok; if (ok) G.score++;
      const t0 = performance.now();
      const step = now => { const q = Math.min(1, (now - t0) / 1400); drawGame(svg, ser, q); if (q < 1) requestAnimationFrame(step); else done(); };
      requestAnimationFrame(step);
      function done() {
        res.replaceChildren(document.createTextNode((ok ? 'Угадали! ' : 'Мимо. ') + 'Нефть ' + (s.d > 0 ? 'подорожала' : 'подешевела') + ' на ' + nf(Math.abs(s.d)) + '%'));
        res.append(el('small', '', 'Цена фразы: ' + money(s.w) + ' в сутки для мира. Brent: ' + nf(s.a) + ' → ' + nf(s.b) + ' $ за баррель'));
        const nx = el('button', 'gn', G.k + 1 < G.rounds.length ? 'Следующая фраза →' : 'Итог'); nx.type = 'button';
        const see = el('button', 'gn', 'Смотреть в эфире'); see.type = 'button'; see.style.background = 'transparent'; see.style.color = 'var(--ink)'; see.style.border = '1px solid var(--axis)';
        nx.addEventListener('click', () => { G.k++; G.answered = false; game(); });
        see.addEventListener('click', () => openIn(s));
        btns.replaceChildren(nx, see); nx.focus();
      }
    };
    bu.addEventListener('click', () => answer(true));
    bd.addEventListener('click', () => answer(false));
  }
  function series(s) {
    const v = s.ev.prices.values, from = Math.max(0, s.i - 30), to = s.i + H, out = [];
    let last = null;
    for (let i = from; i <= to && i < v.length; i++) { if (v[i] != null) last = v[i]; out.push(i <= s.i ? (v[i] ?? last) : (v[i] ?? last)); }
    return { pts: out, at: s.i - from, a: s.a, d: s.d };
  }
  function drawGame(svg, ser, q) {
    const W = svg.clientWidth || 700, Hh = svg.clientHeight || 220, m = { l: 8, r: 64, t: 14, b: 26 }, iw = W - m.l - m.r, ih = Hh - m.t - m.b;
    const n = ser.pts.length, dev = Math.max(...ser.pts.filter(x => x != null).map(x => Math.abs(x - ser.a)), ser.a * 0.0005) * 1.18;
    const lo = ser.a - dev, hi = ser.a + dev, x = i => m.l + i / (n - 1) * iw, y = p => m.t + (hi - p) / (hi - lo) * ih;
    let h = '<rect x="' + x(ser.at) + '" y="' + m.t + '" width="' + (x(n - 1) - x(ser.at)) + '" height="' + ih + '" fill="var(--wash)"/>';
    h += '<line x1="' + m.l + '" x2="' + (m.l + iw) + '" y1="' + y(ser.a) + '" y2="' + y(ser.a) + '" stroke="var(--axis)" stroke-dasharray="3 4"/>';
    h += '<text class="tick" x="' + (W - 4) + '" y="' + (y(ser.a) + 4) + '" text-anchor="end">' + nf(ser.a) + '</text>';
    h += '<text class="tick" x="' + x(0) + '" y="' + (Hh - 6) + '">−30 мин</text><text class="tick" x="' + x(ser.at) + '" y="' + (Hh - 6) + '" text-anchor="middle">фраза</text><text class="tick" x="' + x(n - 1) + '" y="' + (Hh - 6) + '" text-anchor="end">+15 мин</text>';
    let d = '';
    for (let i = 0; i <= ser.at; i++) if (ser.pts[i] != null) d += (d ? 'L' : 'M') + x(i).toFixed(1) + ',' + y(ser.pts[i]).toFixed(1);
    h += '<path d="' + d + '" fill="none" stroke="var(--ink)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>';
    if (q > 0) {
      const end = ser.at + (n - 1 - ser.at) * q, col = ser.d > 0 ? 'var(--up)' : 'var(--dn)';
      let f = 'M' + x(ser.at).toFixed(1) + ',' + y(ser.a).toFixed(1), lastY = y(ser.a);
      for (let i = ser.at + 1; i <= Math.floor(end); i++) if (ser.pts[i] != null) { lastY = y(ser.pts[i]); f += 'L' + x(i).toFixed(1) + ',' + lastY.toFixed(1); }
      h += '<path d="' + f + '" fill="none" stroke="' + col + '" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>';
      h += '<circle cx="' + x(Math.floor(end)) + '" cy="' + lastY + '" r="5" fill="' + col + '" stroke="var(--bg)" stroke-width="2"/>';
      if (q >= 1) h += '<text class="lab" x="' + (x(n - 1) + 8) + '" y="' + (lastY + 5) + '">' + sg(ser.d) + '%</text>';
    } else h += '<text x="' + ((x(ser.at) + x(n - 1)) / 2) + '" y="' + (m.t + ih / 2 + 14) + '" text-anchor="middle" style="font:600 40px var(--disp);fill:var(--mut);stroke:none">?</text>';
    h += '<circle cx="' + x(ser.at) + '" cy="' + y(ser.a) + '" r="6" class="qd"/>';
    svg.innerHTML = h;
  }
  function finish(box) {
    const n = G.rounds.length, sc = G.score;
    const verdict = sc >= Math.ceil(n * 0.8) ? 'Вы чувствуете рынок лучше, чем большинство трейдеров.' : sc >= Math.ceil(n * 0.5) ? 'Примерно как подброшенная монетка: за 15 минут нефть угадать трудно.' : 'Рынок сыграл против вас. Монетка угадала бы около половины.';
    const dots = el('div', 'gdots'); G.marks.forEach(ok => dots.append(el('i', ok ? 'ok' : '', ok ? '✓' : '✗')));
    const again = el('button', 'gn', 'Сыграть ещё'); again.type = 'button';
    again.addEventListener('click', () => { newGame(); game(); });
    const b = el('div', 'gbtns'); b.append(again);
    box.append(el('p', 'gfin', sc + ' из ' + n), dots, el('p', 'gres', verdict), b);
    again.focus();
  }

  // ---------- 3. Словарь рынка ----------
  const STOP0 = new Set('a about after all also am an and any are as at be been but by can could did do does for from get got had has have he her him his how i if in into is it its just like me more most much my no not now of on one only or our out over said she so some than that the their them then there these they this those to too up us very was we were what when which who will with would you your president donald trump j thank great big'.split(' '));
  let chosen = null;
  function tokens(text, stop) {
    const out = new Set();
    for (let w of (text || '').match(/[A-Za-z][A-Za-z'’-]*[A-Za-z]/g) || []) {
      w = w.toLowerCase().replace(/’/g, "'"); if (w.endsWith("'s")) w = w.slice(0, -2);
      if (w.length < 3 || stop.has(w) || w.startsWith('http')) continue;
      out.add(w);
    }
    return out;
  }
  function words() {
    const view = $('v-words'), W = CS.words || {}, S = stats().filter(s => s.ev.type === 'post');
    const stop = W.stop && W.stop.length ? new Set(W.stop) : STOP0, dict = W.ru || {};
    const agg = new Map();
    for (const s of S) for (const w of tokens(s.p.text, stop)) { if (!agg.has(w)) agg.set(w, []); agg.get(w).push(s); }
    const minN = Math.max(3, W.min || 3);
    let list = [...agg].filter(([, a]) => a.length >= minN).map(([w, a]) => ({ w, a, n: a.length, d: a.reduce((t, s) => t + s.d, 0) / a.length }));
    list.sort((x, y) => y.n - x.n); list = list.slice(0, 70);
    view.replaceChildren(el('h2', '', 'Словарь рынка'), el('p', 'lead', 'Слова из постов президента про нефть, войну и энергетику. Чем крупнее слово, тем чаще оно встречается. Цвет показывает, куда в среднем шла нефть в 15 минут после постов с этим словом. Слова выстроены от «дешевеющих» к «дорожающим». Нажмите на слово, чтобы увидеть посты.'));
    if (list.length < 3) { view.append(el('p', 'note', 'Пока слишком мало постов с котировками, словарь появится, когда данные соберутся.')); return; }
    list.sort((x, y) => x.d - y.d);
    const lg = el('div', 'legend'), gr = el('span', 'grad');
    lg.append(el('span', '', 'нефть дешевела'), gr, el('span', '', 'дорожала'), el('span', '', '(самый яркий цвет — от ±' + nf(CAP, 1) + '%)'));
    const cloud = el('div', 'cloud'), out = el('div');
    const nMax = Math.max(...list.map(x => x.n)), nMin = Math.min(...list.map(x => x.n));
    for (const it of list) {
      const b = el('button', '', dict[it.w] || it.w); b.type = 'button';
      b.style.fontSize = (15 + 27 * Math.sqrt((it.n - nMin) / Math.max(1, nMax - nMin))).toFixed(1) + 'px';
      b.style.background = tint(it.d, 68);
      b.setAttribute('aria-pressed', String(chosen === it.w));
      b.setAttribute('aria-label', (dict[it.w] || it.w) + ': ' + it.n + ' постов, в среднем ' + sg(it.d) + '%');
      hoverable(b, () => [[(dict[it.w] || it.w) + (dict[it.w] ? ' (' + it.w + ')' : '')], [it.n + ' ' + plural(it.n, 'пост', 'поста', 'постов') + ', в среднем ' + sg(it.d) + '% за 15 минут'], ['подорожала после ' + it.a.filter(s => s.d > 0).length + ', подешевела после ' + it.a.filter(s => s.d < 0).length, 'tm']]);
      b.addEventListener('click', () => {
        chosen = chosen === it.w ? null : it.w;
        for (const x of cloud.children) x.setAttribute('aria-pressed', String(x === b && chosen != null));
        postList(out, chosen ? 'Посты со словом «' + (dict[it.w] || it.w) + '»' : '', chosen ? it.a : []);
      });
      cloud.append(b);
      if (chosen === it.w) postList(out, 'Посты со словом «' + (dict[it.w] || it.w) + '»', it.a);
    }
    view.append(lg, cloud, out, el('p', 'note', 'Перевод слов машинный. Слова считаются по английскому оригиналу постов; служебные слова и шаблонные фразы отброшены.'));
  }
  const plural = (n, a, b, c) => { const m = n % 10, h = n % 100; return m === 1 && h !== 11 ? a : m >= 2 && m <= 4 && (h < 12 || h > 14) ? b : c; };

  // ---------- 4. Календарь ----------
  let day = null;
  const MONTHS = ['январь', 'февраль', 'март', 'апрель', 'май', 'июнь', 'июль', 'август', 'сентябрь', 'октябрь', 'ноябрь', 'декабрь'];
  const mskDay = ms => { const d = new Date(ms + 3 * 3600e3); return d.getUTCFullYear() + '-' + String(d.getUTCMonth() + 1).padStart(2, '0') + '-' + String(d.getUTCDate()).padStart(2, '0'); };
  function calendar() {
    const view = $('v-calendar'), S = stats();
    view.replaceChildren(el('h2', '', 'Календарь реакций'), el('p', 'lead', 'Каждая клетка — день. Цвет показывает, куда в среднем шла нефть в 15 минут после слов президента в этот день. Пустые клетки — дни без постов про нефть или с закрытой биржей. Нажмите на день, чтобы увидеть, что он говорил.'));
    if (!S.length) { view.append(el('p', 'note', 'Данные ещё собираются.')); return; }
    const by = new Map();
    for (const s of S) { const k = mskDay(s.ms); if (!by.has(k)) by.set(k, []); by.get(k).push(s); }
    const first = new Date(Math.min(...S.map(s => s.ms)) + 3 * 3600e3), now = new Date(Date.now() + 3 * 3600e3), today = mskDay(Date.now());
    const lg = el('div', 'legend'); lg.append(el('span', '', 'нефть дешевела'), el('span', 'grad'), el('span', '', 'дорожала'));
    const cal = el('div', 'cal'), out = el('div');
    let y = first.getUTCFullYear(), m = first.getUTCMonth();
    const end = now.getUTCFullYear() * 12 + now.getUTCMonth();
    const months = [];
    while (y * 12 + m <= end) { months.push([y, m]); m++; if (m > 11) { m = 0; y++; } }
    months.reverse();
    for (const [yy, mm] of months) {
      const box = el('div', 'month'), g = el('div', 'mg');
      box.append(el('h3', '', MONTHS[mm] + ' ' + yy));
      for (const w of ['пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'вс']) g.append(el('span', 'wd', w));
      const d0 = new Date(Date.UTC(yy, mm, 1)), off = (d0.getUTCDay() + 6) % 7, nd = new Date(Date.UTC(yy, mm + 1, 0)).getUTCDate();
      for (let i = 0; i < off; i++) g.append(el('span'));
      for (let d = 1; d <= nd; d++) {
        const key = yy + '-' + String(mm + 1).padStart(2, '0') + '-' + String(d).padStart(2, '0'), arr = by.get(key);
        let c;
        if (arr) {
          const mean = arr.reduce((t, s) => t + s.d, 0) / arr.length;
          c = el('button', 'd', String(d)); c.type = 'button';
          c.style.background = tint(mean, 80);
          c.setAttribute('aria-pressed', String(day === key));
          c.setAttribute('aria-label', d + ' ' + MONTHS[mm] + ': ' + arr.length + ' фраз, в среднем ' + sg(mean) + '%');
          const big = [...arr].sort((a, b) => Math.abs(b.d) - Math.abs(a.d))[0];
          hoverable(c, () => [[dm(arr[0].ms)], [arr.length + ' ' + plural(arr.length, 'фраза', 'фразы', 'фраз') + ', в среднем ' + sg(mean) + '% за 15 минут'], ['самая громкая: ' + quote(big.p, 90) + ' ' + sg(big.d) + '%', 'tm']]);
          c.addEventListener('click', () => {
            day = day === key ? null : key;
            for (const x of cal.querySelectorAll('button.d')) x.setAttribute('aria-pressed', String(x === c && day != null));
            postList(out, day ? dm(arr[0].ms) : '', day ? [...arr].sort((a, b) => a.ms - b.ms) : []);
            if (day) out.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
          });
          if (day === key) postList(out, dm(arr[0].ms), [...arr].sort((a, b) => a.ms - b.ms));
        } else c = el('span', 'd', String(d));
        if (key === today) c.classList.add('today');
        g.append(c);
      }
      box.append(g); cal.append(box);
    }
    const days = by.size, all = S.length, ups = S.filter(s => s.d > 0).length;
    view.append(lg, cal, out, el('p', 'note', 'Всего ' + all + ' ' + plural(all, 'фраза', 'фразы', 'фраз') + ' за ' + days + ' ' + plural(days, 'день', 'дня', 'дней') + '. После ' + ups + ' из них нефть за 15 минут подорожала, после ' + (all - ups) + ' — подешевела или не изменилась.'));
  }


  // ---------- события вокруг нефти и курс рубля ----------
  const CTX = { events: [], on: true }, RATE = { usd_rub: null, date: null };
  function loadJSON(id, url, done) {
    const emb = $(id);
    if (emb) { try { done(JSON.parse(emb.textContent)); } catch (e) {} return; }
    fetch(url + '?v=' + Math.floor(Date.now() / 36e5)).then(r => r.ok ? r.json() : null).then(j => { if (j) done(j); }).catch(() => {});
  }
  function loadExtras() {
    loadJSON('cs-context', 'data/context.json', j => {
      CTX.events = (j.events || []).map(e => ({ ...e, ms: Date.parse(e.date + 'T12:00:00Z') })).filter(e => !isNaN(e.ms)).sort((a, b) => a.ms - b.ms);
      if (tab === 'overview') drawOv();
    });
    loadJSON('cs-rates', 'data/rates.json', j => { if (j && j.usd_rub) { RATE.usd_rub = j.usd_rub; RATE.date = j.date; meUpdate(); } });
  }
  const host = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch (e) { return ''; } };

  // ---------- «Сколько это стоило тебе» ----------
  const L_PER_BBL = 159;   // литров в баррели: 1 $ за баррель ≈ 0,63 цента за литр бензина
  function liters() { try { const v = +localStorage.getItem('cs-liters'); return v > 0 ? v : 60; } catch (e) { return 60; } }
  function setLiters(v) { try { localStorage.setItem('cs-liters', String(v)); } catch (e) {} }
  function personal(dUsd) {   // изменение расходов на бензин за месяц при данном сдвиге Brent
    if (dUsd == null) return null;
    const usd = liters() * dUsd / L_PER_BBL;
    return { usd, rub: RATE.usd_rub ? usd * RATE.usd_rub : null };
  }
  function fmtMe(p) {
    if (!p) return '';
    if (p.rub != null) { const a = Math.abs(p.rub); return (p.rub >= 0 ? '+' : '−') + nf(a, a < 10 ? 1 : 0) + ' ₽'; }
    const a = Math.abs(p.usd) * 100; return (p.usd >= 0 ? '+' : '−') + nf(a, a < 10 ? 1 : 0) + ' ¢';
  }
  function meBuild() {
    const under = document.querySelector('#v-air .under'); if (!under || $('me')) return;
    const box = el('div', 'me'); box.id = 'me';
    const lab = el('label', 'mel'); lab.append(document.createTextNode('Сколько это стоило тебе? Заправляю в месяц'));
    const inp = document.createElement('input'); inp.type = 'number'; inp.id = 'meL'; inp.min = '1'; inp.max = '3000'; inp.step = '5'; inp.inputMode = 'numeric'; inp.value = String(liters());
    lab.append(inp, document.createTextNode('литров'));
    const r = el('p', 'mer'); r.id = 'meR'; r.setAttribute('aria-live', 'polite');
    const n = el('p', 'men', 'В России цены на бензин регулируются и не идут за Brent напрямую, поэтому считаем как для американской заправки: каждый доллар за баррель — около 0,63 цента на литр. Рубли по курсу ЦБ.');
    n.id = 'meN';
    box.append(lab, r, n); under.after(box);
    inp.addEventListener('input', () => { const v = Math.round(+inp.value); if (v > 0 && v <= 3000) { setLiters(v); meUpdate(); } });
  }
  function meUpdate() {
    meBuild();
    const r = $('meR'); if (!r) return;
    const d = CS.delta(), p = personal(d);
    if (!p) { r.textContent = 'Для этой фразы нет цены через 15 минут: биржа не торговала.'; return; }
    const up = p.usd >= 0, year = p.rub != null ? p.rub * 12 : p.usd * 12;
    r.replaceChildren(document.createTextNode('Если бы цена через 15 минут после фразы так и осталась, твой бензин за месяц ' + (up ? 'подорожал' : 'подешевел') + ' бы на '),
      el('b', '', fmtMe(p).replace(/^[+−]/, '')), document.createTextNode(', за год — на ' + fmtMe({ usd: p.usd * 12, rub: p.rub != null ? year : null }).replace(/^[+−]/, '') + '.'));
    const nEl = $('meN'); if (nEl && RATE.date) nEl.textContent = 'В России цены на бензин регулируются и не идут за Brent напрямую, поэтому считаем как для американской заправки: каждый доллар за баррель — около 0,63 цента на литр. Курс ЦБ на ' + RATE.date + ': ' + nf(RATE.usd_rub, 2) + ' ₽ за доллар.';
  }
  document.addEventListener('cs:show', meUpdate);

  // ---------- 0. Обзор: вся нефть и все фразы, с масштабом как на бирже ----------
  const RANGES = [['День', 864e5], ['Неделя', 7 * 864e5], ['Месяц', 30 * 864e5], ['3 месяца', 91 * 864e5], ['Всё', 0]];
  const MON = ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
  const MONF = ['январь', 'февраль', 'март', 'апрель', 'май', 'июнь', 'июль', 'август', 'сентябрь', 'октябрь', 'ноябрь', 'декабрь'];
  const OV = { series: null, t0: 0, t1: 0, rng: 'Всё', built: false, drag: null, hover: null, marks: [] };
  function loadSeries() {
    const emb = $('cs-brent');
    if (emb) { try { setSeries(JSON.parse(emb.textContent)); } catch (e) {} return; }
    fetch('data/brent.json?v=' + Math.floor(Date.now() / 9e5)).then(r => r.ok ? r.json() : null).then(j => { if (j) setSeries(j); }).catch(() => {});
  }
  function setSeries(j) {
    const conv = a => (a || []).map(([m, p]) => [m * 6e4, p]);
    OV.series = { h1: conv(j.h1), m5: conv(j.m5), src: j.source || 'Yahoo Finance, фьючерс Brent (BZ=F)' };
    if (OV.built) { setRange(OV.rng); }
  }
  function fallbackSeries() {
    // пока ряда нет — соединяем цены в моменты фраз
    const pts = stats().map(s => [s.ms, s.a]).sort((a, b) => a[0] - b[0]);
    return pts;
  }
  function extent() {
    const h = OV.series && OV.series.h1.length ? OV.series.h1 : fallbackSeries();
    const S = stats();
    const lo = Math.min(h.length ? h[0][0] : Infinity, ...S.map(s => s.ms)), hi = Math.max(h.length ? h[h.length - 1][0] : 0, ...S.map(s => s.ms));
    return [lo, hi];
  }
  function pickSeries() {
    const span = OV.t1 - OV.t0, ser = OV.series;
    if (ser && ser.m5.length && span <= 8 * 864e5 && ser.m5[0][0] <= OV.t0 + span * 0.05) return { pts: ser.m5, gap: 40 * 6e4 };
    if (ser && ser.h1.length) return { pts: ser.h1, gap: 5 * 36e5 };
    return { pts: fallbackSeries(), gap: Infinity };
  }
  function lowerBound(a, t) { let l = 0, h = a.length; while (l < h) { const m = (l + h) >> 1; if (a[m][0] < t) l = m + 1; else h = m; } return l; }
  function priceAt(pts, t) { const i = lowerBound(pts, t + 1) - 1; return i >= 0 ? pts[i][1] : (pts[0] ? pts[0][1] : null); }
  function setRange(name) {
    stopRp();
    OV.rng = name;
    const [lo, hi] = extent(), r = RANGES.find(x => x[0] === name);
    if (!r || !r[1]) { OV.t0 = lo - (hi - lo) * 0.01; OV.t1 = hi + (hi - lo) * 0.02; }
    else { OV.t1 = hi + r[1] * 0.03; OV.t0 = OV.t1 - r[1]; }
    drawOv();
  }
  function overview() {
    const view = $('v-overview');
    if (!OV.built) {
      OV.built = true;
      view.replaceChildren(el('h2', '', 'Нефть и слова президента'),
        el('p', 'lead', 'Цена Brent с марта 2026 года. Розовые точки — фразы президента про нефть, войну и энергетику, тёмные ромбы внизу — события вокруг нефти без его участия: удары, Ормузский пролив, решения ОПЕК+, выпуск резервов. «Реплей» прокручивает видимый период, и президент реагирует на каждый скачок. Наведите на точку или ромб, чтобы прочитать, что случилось; клик по точке открывает эфир. График можно двигать мышью или пальцем, колесом мыши — менять масштаб.'));
      const box = el('div', 'ov'), bar = el('div', 'ovbar'), rng = el('div', 'rng');
      rng.setAttribute('role', 'group'); rng.setAttribute('aria-label', 'Период');
      for (const [name] of RANGES) {
        const b = el('button', '', name); b.type = 'button'; b.dataset.r = name;
        b.addEventListener('click', () => setRange(name));
        rng.append(b);
      }
      const tg = el('button', 'ovtg'); tg.type = 'button'; tg.setAttribute('aria-pressed', 'true');
      tg.append(el('i'), document.createTextNode('События'));
      tg.title = 'Показать события вокруг нефти: войну, Ормуз, ОПЕК+, выпуск резервов';
      tg.addEventListener('click', () => { CTX.on = !CTX.on; tg.setAttribute('aria-pressed', String(CTX.on)); drawOv(); });
      rng.append(tg);
      const ro = el('p', 'ovro'); ro.id = 'ovro'; ro.setAttribute('aria-live', 'polite');
      bar.append(rng, ro);
      const c = el('div', 'ovc'); c.id = 'ovc'; c.tabIndex = 0;
      c.setAttribute('aria-label', 'Обзорный график Brent. Стрелки двигают график, плюс и минус меняют масштаб.');
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); svg.id = 'ovs';
      const t = el('div', 'tip ovtip'); t.id = 'ovtip'; t.hidden = true;
      c.append(svg, t); box.append(bar, c);
      const note = el('p', 'note'); note.id = 'ovnote';
      const pl = el('button', 'btn ovpl', '▶ Реплей'); pl.type = 'button'; pl.id = 'ovpl';
      pl.addEventListener('click', () => toggleRp());
      bar.prepend(pl);
      const grid = el('div', 'ovgrid'), left = el('div', 'ovl'), right = el('div', 'ovr'); right.id = 'ovr';
      const bub = el('div', 'bubble ovb'); bub.id = 'ovb'; bub.setAttribute('aria-live', 'polite');
      const bsc = el('div', 'bsc'); bub.append(bsc); bsc.append(el('p', 'bt', 'Нажмите «Реплей»: президент заново проживёт выбранный период и отреагирует на каждый скачок нефти.'), el('p', 'bm', ''));
      right.append(bub);
      left.append(box); grid.append(left, right);
      view.append(grid, note);
      bindOv(c);
      setRange(OV.rng);
    } else drawOv();
  }
  function zoomAt(frac, f) {
    const [lo, hi] = extent(), full = (hi - lo) * 1.05, span = Math.min(full, Math.max(3 * 36e5, (OV.t1 - OV.t0) * f));
    const at = OV.t0 + (OV.t1 - OV.t0) * frac;
    OV.t0 = at - span * frac; OV.t1 = OV.t0 + span; clampOv(); OV.rng = ''; drawOv();
  }
  function clampOv() {
    const [lo, hi] = extent(), span = OV.t1 - OV.t0, pad = span * 0.04;
    if (OV.t0 < lo - pad) { OV.t0 = lo - pad; OV.t1 = OV.t0 + span; }
    if (OV.t1 > hi + pad) { OV.t1 = hi + pad; OV.t0 = OV.t1 - span; }
  }
  function bindOv(c) {
    const geo = () => { const r = c.getBoundingClientRect(); return { r, l: 8, iw: r.width - 8 - 58 }; };
    c.addEventListener('pointerdown', e => {
      OV.drag = { x: e.clientX, t0: OV.t0, t1: OV.t1, moved: false, id: e.pointerId };
    });
    c.addEventListener('pointermove', e => {
      const g = geo(), x = e.clientX - g.r.left;
      if (OV.drag && e.pointerId === OV.drag.id) {
        const dx = e.clientX - OV.drag.x;
        if (Math.abs(dx) > 4) { OV.drag.moved = true; c.classList.add('drag'); try { c.setPointerCapture(e.pointerId); } catch (_) {} }
        if (OV.drag.moved) {
          stopRp();
          const span = OV.drag.t1 - OV.drag.t0, dt = -dx / g.iw * span;
          OV.t0 = OV.drag.t0 + dt; OV.t1 = OV.drag.t1 + dt; clampOv(); OV.rng = ''; OV.hover = null; drawOv(); return;
        }
      }
      if (e.pointerType === 'touch') return;
      OV.hover = { x, y: e.clientY - g.r.top }; drawOv();
    });
    const end = e => {
      if (!OV.drag) return;
      const was = OV.drag.moved; OV.drag = null; c.classList.remove('drag');
      if (!was && e.type === 'pointerup') {
        const g = geo(), x = e.clientX - g.r.left, y = e.clientY - g.r.top;
        const rad = e.pointerType === 'touch' ? 22 : 12, m = nearMark(x, y, rad), cm = m ? null : nearCtx(x, y, rad);
        if (m) openIn(m.s);
        else if (cm && e.pointerType !== 'touch') window.open(cm.e.url, '_blank', 'noopener');
        else if (cm) { OV.hover = { x: cm.x, y: cm.y }; drawOv(); }
        else if (e.pointerType === 'touch') { OV.hover = { x, y }; drawOv(); }
      }
    };
    c.addEventListener('pointerup', end); c.addEventListener('pointercancel', end);
    c.addEventListener('pointerleave', () => { if (!OV.drag) { OV.hover = null; drawOv(); } });
    c.addEventListener('wheel', e => {
      e.preventDefault(); stopRp();
      const g = geo(), frac = Math.max(0, Math.min(1, (e.clientX - g.r.left - g.l) / g.iw));
      zoomAt(frac, e.deltaY > 0 ? 1.18 : 1 / 1.18);
    }, { passive: false });
    c.addEventListener('keydown', e => {
      const span = OV.t1 - OV.t0;
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { const d = (e.key === 'ArrowLeft' ? -1 : 1) * span * 0.12; OV.t0 += d; OV.t1 += d; clampOv(); OV.rng = ''; drawOv(); e.preventDefault(); }
      else if (e.key === '+' || e.key === '=') { zoomAt(0.5, 1 / 1.4); e.preventDefault(); }
      else if (e.key === '-' || e.key === '_') { zoomAt(0.5, 1.4); e.preventDefault(); }
    });
    new ResizeObserver(() => { if (tab === 'overview') drawOv(); }).observe(c);
  }
  function nearCtx(x, y, rad) {
    let best = null, bd = rad * rad;
    for (const m of OV.cmarks || []) { const d = (m.x - x) ** 2 + (m.y - y) ** 2; if (d < bd) { bd = d; best = m; } }
    return best;
  }
  function nearMark(x, y, rad) {
    let best = null, bd = rad * rad;
    for (const m of OV.marks) { const d = (m.x - x) ** 2 + (m.y - y) ** 2; if (d < bd) { bd = d; best = m; } }
    return best;
  }
  const mskD = ms => new Date(ms + 3 * 36e5);
  function tickFmt(ms, step) {
    const d = mskD(ms);
    if (step >= 28 * 864e5) return MONF[d.getUTCMonth()] + (d.getUTCMonth() === 0 ? ' ' + d.getUTCFullYear() : '');
    if (step >= 864e5) return d.getUTCDate() + ' ' + MON[d.getUTCMonth()];
    const hm = String(d.getUTCHours()).padStart(2, '0') + ':' + String(d.getUTCMinutes()).padStart(2, '0');
    return hm === '00:00' ? d.getUTCDate() + ' ' + MON[d.getUTCMonth()] : hm;
  }
  function timeTicks(t0, t1, maxN) {
    const steps = [36e5, 3 * 36e5, 6 * 36e5, 12 * 36e5, 864e5, 2 * 864e5, 7 * 864e5, 14 * 864e5, 30 * 864e5, 91 * 864e5];
    const step = steps.find(s => (t1 - t0) / s <= maxN) || steps[steps.length - 1], out = [];
    if (step >= 30 * 864e5) {            // по месяцам: первое число месяца
      const d = mskD(t0); let y = d.getUTCFullYear(), m = d.getUTCMonth() + 1, k = Math.round(step / (30 * 864e5));
      for (;;) { if (m > 11) { m -= 12; y++; } const t = Date.UTC(y, m, 1) - 3 * 36e5; if (t > t1) break; if (m % k === 0 || k === 1) out.push(t); m++; }
    } else if (step >= 7 * 864e5) {      // по понедельникам
      const d = mskD(t0), dow = (d.getUTCDay() + 6) % 7;
      let t = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - dow + 7) - 3 * 36e5;
      for (; t <= t1; t += step) out.push(t);
    } else {
      const base = Date.UTC(2026, 0, 1) - 3 * 36e5;
      for (let t = base + Math.ceil((t0 - base) / step) * step; t <= t1; t += step) out.push(t);
    }
    return { out, step };
  }
  function drawOv() {
    const c = $('ovc'), svg = $('ovs');
    if (!c || tab !== 'overview') return;
    for (const b of document.querySelectorAll('.rng button')) b.setAttribute('aria-pressed', String(b.dataset.r === OV.rng));
    const W = c.clientWidth, Hh = c.clientHeight; if (!W || !Hh) return;
    const nar = W < 520, m = { l: 8, r: nar ? 46 : 58, t: 26, b: 30 }, iw = W - m.l - m.r, ih = Hh - m.t - m.b;
    const { pts, gap } = pickSeries(), S = stats();
    if (!pts.length) { svg.innerHTML = ''; $('ovro').textContent = 'Данные ещё загружаются.'; return; }
    const i0 = Math.max(0, lowerBound(pts, OV.t0) - 1), i1 = Math.min(pts.length, lowerBound(pts, OV.t1) + 1), vis = pts.slice(i0, i1);
    const inView = S.filter(s => s.ms >= OV.t0 && s.ms <= OV.t1);
    const ys = vis.map(p => p[1]).concat(inView.map(s => priceAt(pts, s.ms)).filter(v => v != null));
    let lo = Math.min(...ys), hi = Math.max(...ys); const pd = Math.max((hi - lo) * 0.1, 0.05); lo -= pd; hi += pd;
    const X = t => m.l + (t - OV.t0) / (OV.t1 - OV.t0) * iw, Y = p => m.t + (hi - p) / (hi - lo) * ih;
    let h = '';
    const yt = (() => { const raw = (hi - lo) / (nar ? 4 : 6), p10 = 10 ** Math.floor(Math.log10(raw)), st = [1, 2, 5, 10].map(k => k * p10).find(k => k >= raw) || 10 * p10, o = []; for (let v = Math.ceil(lo / st) * st; v <= hi; v += st) o.push(+v.toFixed(6)); return { o, st }; })();
    const dg = yt.st < 0.1 ? 2 : yt.st < 1 ? 1 : 0;
    for (const p of yt.o) h += '<line class="grid" x1="' + m.l + '" x2="' + (m.l + iw) + '" y1="' + Y(p) + '" y2="' + Y(p) + '"/><text class="tick" x="' + (W - 4) + '" y="' + (Y(p) + 4) + '" text-anchor="end">' + nf(p, dg) + '</text>';
    h += '<line class="axis" x1="' + m.l + '" x2="' + (m.l + iw) + '" y1="' + (m.t + ih) + '" y2="' + (m.t + ih) + '"/>';
    const tt = timeTicks(OV.t0, OV.t1, Math.max(3, Math.floor(iw / (nar ? 78 : 96))));
    for (const t of tt.out) { const x = X(t); if (x < m.l + 18 || x > m.l + iw - 18) continue; h += '<line class="grid" x1="' + x + '" x2="' + x + '" y1="' + m.t + '" y2="' + (m.t + ih) + '"/><text class="tick" x="' + x + '" y="' + (Hh - 8) + '" text-anchor="middle">' + tickFmt(t, tt.step) + '</text>'; }
    let d = '', prev = null;
    const upto = RP.on || RP.t ? RP.t : Infinity;
    for (const [t, p] of vis) { if (t > upto) break; d += (prev != null && t - prev <= gap ? 'L' : 'M') + X(t).toFixed(1) + ',' + Y(p).toFixed(1); prev = t; }
    h += '<clipPath id="ovclip"><rect x="' + m.l + '" y="0" width="' + iw + '" height="' + (m.t + ih) + '"/></clipPath><path class="ln" clip-path="url(#ovclip)" d="' + d + '"/>';
    // фразы
    OV.marks = [];
    const r = inView.length > 150 ? 3.6 : inView.length > 50 ? 4.6 : 6;
    for (const s of inView) { if (s.ms > upto) continue; const p = priceAt(pts, s.ms); if (p == null) continue; const x = X(s.ms); if (x < m.l || x > m.l + iw) continue; OV.marks.push({ s, x, y: Y(p) }); }
    // подписи к двум самым дорогим фразам в окне, без наложений
    const big = upto < Infinity ? [] : [...OV.marks].sort((p1, p2) => Math.abs(p2.s.w) - Math.abs(p1.s.w)).slice(0, nar ? 1 : 2), boxes = [];
    for (const mk of big) {
      const q = quote(mk.s.p, nar ? 26 : 40), sub = dm(mk.s.ms) + ', ' + money(mk.s.w) + ' в сутки';
      const w = Math.max(q.length * 7, sub.length * 6.4), right = mk.x < m.l + iw * 0.55, ax = mk.x + (right ? 8 : -8), anc = right ? 'start' : 'end';
      const x0 = right ? ax : ax - w, x1 = right ? ax + w : ax;
      let placed = null;
      for (const up of (mk.y > m.t + 70 ? [true, false] : [false, true])) {
        const ly = up ? mk.y - 46 : mk.y + 46, y0 = (up ? ly - 8 : ly) - 13, y1 = (up ? ly + 8 : ly + 16) + 4;
        if (y0 < 0 || y1 > m.t + ih) continue;
        if (boxes.some(bx => x0 < bx[2] && x1 > bx[0] && y0 < bx[3] && y1 > bx[1])) continue;
        placed = { up, ly }; boxes.push([x0, y0, x1, y1]); break;
      }
      if (!placed) continue;
      const { up, ly } = placed;
      h += '<line class="ql" x1="' + mk.x + '" x2="' + mk.x + '" y1="' + mk.y + '" y2="' + (up ? ly + 12 : ly - 16) + '"/>';
      h += '<text class="cl" x="' + ax + '" y="' + (up ? ly - 8 : ly) + '" text-anchor="' + anc + '">' + esc(q) + '</text>';
      h += '<text class="cls" x="' + ax + '" y="' + (up ? ly + 8 : ly + 16) + '" text-anchor="' + anc + '">' + esc(sub) + '</text>';
    }
    OV.cmarks = [];
    if (CTX.on) for (const e of CTX.events) {
      if (e.ms < OV.t0 || e.ms > OV.t1 || e.ms > upto) continue;
      const x = X(e.ms), y = m.t + ih - 10; if (x < m.l || x > m.l + iw) continue;
      OV.cmarks.push({ e, x, y });
      h += '<line class="cxl" x1="' + x.toFixed(1) + '" x2="' + x.toFixed(1) + '" y1="' + m.t + '" y2="' + (y - 7) + '"/>';
      const on = RP.news && RP.news.e === e && performance.now() < RP.news.until;
      h += '<rect class="cxd' + (on ? ' on' : '') + '" x="' + (x - 6).toFixed(1) + '" y="' + (y - 6) + '" width="12" height="12" transform="rotate(45 ' + x.toFixed(1) + ' ' + y + ')"/>';
    }
    for (const mk of OV.marks) h += '<circle class="qd" cx="' + mk.x.toFixed(1) + '" cy="' + mk.y.toFixed(1) + '" r="' + (RP.cur === mk.s ? r + 4 : r) + '"/>';
    if (upto < Infinity && upto >= OV.t0) { const pv = priceAt(pts, upto); if (pv != null) h += '<line class="xh" x1="' + X(upto) + '" x2="' + X(upto) + '" y1="' + m.t + '" y2="' + (m.t + ih) + '"/><circle class="hd" cx="' + X(upto).toFixed(1) + '" cy="' + Y(pv).toFixed(1) + '" r="6.5"/>'; }
    OV.lohi = [lo, hi];
    // курсор
    const tip = $('ovtip'); tip.hidden = true;
    if (OV.hover && !RP.on) {
      const mk = nearMark(OV.hover.x, OV.hover.y, 12), cm = mk ? null : nearCtx(OV.hover.x, OV.hover.y, 12);
      if (cm) {
        h += '<rect class="cxd on" x="' + (cm.x - 8) + '" y="' + (cm.y - 8) + '" width="16" height="16" transform="rotate(45 ' + cm.x + ' ' + cm.y + ')"/>';
        tip.replaceChildren(el('b', '', cm.e.title), el('span', '', cm.e.text), el('span', 'tm', dm(cm.e.ms) + ', ' + cm.e.kind + '. Источник: ' + host(cm.e.url) + ', нажмите, чтобы открыть'));
        placeTip(tip, cm.x, cm.y - 6, W);
      } else if (mk) {
        h += '<circle class="hd" cx="' + mk.x + '" cy="' + mk.y + '" r="' + (r + 3) + '"/>';
        const me = personal(mk.s.b - mk.s.a);
        tip.replaceChildren(el('b', '', quote(mk.s.p, 150)), el('span', '', sg(mk.s.d) + '% за 15 минут, цена фразы ' + money(mk.s.w) + ' в сутки'), el('span', '', 'Тебе: ' + fmtMe(me) + ' в месяц на бензин'), el('span', 'tm', when(mk.s.ms) + '. Нажмите, чтобы открыть эфир'));
        placeTip(tip, mk.x, mk.y, W);
      } else if (OV.hover.x >= m.l && OV.hover.x <= m.l + iw) {
        const t = OV.t0 + (OV.hover.x - m.l) / iw * (OV.t1 - OV.t0), k = lowerBound(pts, t + 1) - 1;
        if (k >= 0 && t - pts[k][0] <= gap) {
          const [pt, pv] = pts[k], x = X(pt), y = Y(pv);
          h += '<line class="xh" x1="' + x + '" x2="' + x + '" y1="' + m.t + '" y2="' + (m.t + ih) + '"/><circle class="hd" cx="' + x + '" cy="' + y + '" r="5"/>';
          tip.replaceChildren(el('b', '', nf(pv) + ' $'), el('span', 'tm', when(pt)));
          placeTip(tip, x, y, W);
        }
      }
    }
    svg.innerHTML = h;
    const first = vis.find(p => p[0] >= OV.t0) || vis[0], last = [...vis].reverse().find(p => p[0] <= Math.min(OV.t1, upto)) || vis[vis.length - 1];
    $('ovro').textContent = 'Brent ' + nf(last[1]) + ' $ на ' + when(last[0]) + '. За видимый период ' + sg(pct(first[1], last[1])) + '%, фраз: ' + (upto < Infinity ? inView.filter(x => x.ms <= upto).length : inView.length) + '.';
    const src = OV.series && OV.series.h1.length ? OV.series.src + (pts === (OV.series && OV.series.m5) ? ', 5-минутные бары' : ', часовые бары') : 'пока ряд не загрузился, линия соединяет цены в моменты фраз';
    $('ovnote').textContent = 'Котировки: ' + src + '. Время московское. Точки фраз стоят на цене в момент публикации.';
  }
  // ---------- реплей всей истории: от 36 секунд (день) до 90 (всё), президент реагирует на скачки ----------
  const RP = { on: false, t: 0, from: 0, to: 0, speed: 0, last: 0, hold: 0, list: [], k: 0, cur: null, pause: false, sigT: 0, actT: 0, tickT: 0, was: 0, p0: null };
  const pz = () => CS.puppet;
  function toggleRp() {
    if (RP.on) { RP.on = false; btnRp(); return; }
    const { pts } = pickSeries(); if (!pts.length) return;
    if (!RP.t || RP.t >= RP.to) {
      const first = pts[Math.max(0, lowerBound(pts, OV.t0))], lastP = pts[Math.min(pts.length - 1, lowerBound(pts, OV.t1 + 1) - 1)];
      RP.from = Math.max(OV.t0, first ? first[0] : OV.t0); RP.to = Math.min(OV.t1, lastP ? lastP[0] : OV.t1);
      RP.t = RP.from; RP.speed = (RP.to - RP.from) / rpDuration();
      RP.list = stats().filter(x => x.ms >= RP.from && x.ms <= RP.to).sort((a, b) => a.ms - b.ms);
      RP.k = 0; RP.ck = 0; RP.news = null; RP.cur = null; RP.pause = RP.list.length <= 25; RP.p0 = priceAt(pts, RP.from); RP.was = 0; RP.hold = 0;
      pz().on(); pz().moodTo('calm'); pz().act('wave', true);
    }
    RP.on = true; RP.last = performance.now(); btnRp(); requestAnimationFrame(stepRp);
  }
  // длительность реплея: чем длиннее период, тем дольше, но не бесконечно
  const RP_SEC = { 'День': 36, 'Неделя': 48, 'Месяц': 60, '3 месяца': 75, 'Всё': 90 };
  function rpDuration() {
    if (RP_SEC[OV.rng]) return RP_SEC[OV.rng] * 1000;
    const days = Math.max(1, (OV.t1 - OV.t0) / 864e5);
    return Math.min(90, Math.max(36, 36 + 54 * Math.log(days) / Math.log(270))) * 1000;
  }
  function stopRp() { if (!RP.on && !RP.t) return; RP.on = false; RP.t = 0; RP.cur = null; btnRp(); if (pz()) pz().hush(); }
  function btnRp() { const b = $('ovpl'); if (b) b.textContent = RP.on ? '❚❚ Пауза' : (RP.t && RP.t < RP.to ? '▶ Дальше' : '▶ Реплей'); }
  function sayRp(s) {
    const b = $('ovb'); if (!b) return;
    const ps = b.querySelectorAll('p'); ps[0].textContent = quote(s.p, 400); b.querySelector('.bsc').scrollTop = 0;
    ps[1].textContent = when(s.ms) + '. Через 15 минут ' + sg(s.d) + '%, цена фразы ' + money(s.w) + ' в сутки, тебе ' + fmtMe(personal(s.b - s.a)) + ' в месяц на бензин.';
  }
  function stepRp(now) {
    if (!RP.on || tab !== 'overview') return;
    const dt = Math.min(100, now - RP.last); RP.last = now;
    const { pts } = pickSeries();
    if (now >= RP.hold && !(RP.pause && pz().speaking)) {
      const prevT = RP.t; RP.t = Math.min(RP.to, RP.t + dt * RP.speed);
      while (RP.k < RP.list.length && RP.list[RP.k].ms <= RP.t) {
        const s = RP.list[RP.k++]; RP.cur = s;
        if (RP.pause) { RP.t = Math.max(prevT, s.ms); RP.hold = now + 900; sayRp(s); pz().flash(); pz().speak(s.p.text_ru || s.p.text); break; }
        if (now - RP.sigT > 900) { sayRp(s); RP.sigT = now; }
      }
    }
    while (CTX.on && RP.ck < CTX.events.length && CTX.events[RP.ck].ms <= RP.t) {
      const e = CTX.events[RP.ck++]; if (e.ms >= RP.from) RP.news = { e, until: now + 3200 };
    }
    // реакция: насколько заметно цена сдвинулась за последние 1/40 видимого периода
    const [lo, hi] = OV.lohi || [0, 1], R = Math.max(1e-6, hi - lo), win = (RP.to - RP.from) / 40;
    const p = priceAt(pts, RP.t), pb = priceAt(pts, RP.t - win);
    if (p != null && pb != null && now - RP.tickT > 200) {
      RP.tickT = now;
      const rel = (p - pb) / R, lr = RP.p0 != null ? (p - RP.p0) / R : 0, low = p < CS.FLOOR;
      const up = rel >= 0.12, dn = rel <= -0.12, strong = Math.abs(rel) >= 0.25, sgn = up ? 1 : dn ? -1 : 0;
      let md;
      if (low) md = dn ? (strong ? 'shock' : 'nervous') : up ? 'pleased' : 'uneasy';
      else md = up ? (strong ? 'shock' : 'nervous') : dn ? (strong ? 'joy' : 'pleased') : lr > 0.35 ? 'uneasy' : lr < -0.35 ? 'smug' : 'calm';
      pz().ease(md);
      if (sgn && sgn !== RP.was) pz().jolt(up ? 'up' : 'dn');
      if (sgn && now - RP.actT > 2600 && !pz().speaking) {
        const bad = (up && !low) || (dn && low);
        const n = bad ? pick(strong ? ['wind', 'facepalm', 'phone', 'jump'] : ['wind', 'headshake', 'wipe', 'tie', 'pound'])
                      : pick(strong ? ['cheer', 'dance', 'laugh', 'clap'] : ['nod', 'thumbs', 'fist', 'wink', 'brag']);
        if (pz().act(n)) RP.actT = now;
      }
      RP.was = sgn;
      const fr = (p - lo) / R; pz().scene(fr, p, RP.p0); pz().look(fr);
      const md2 = pz().mood, head = low ? 'НЕФТЯНИКИ ТЕРПЯТ УБЫТКИ' : { shock: 'СРОЧНО: НЕФТЬ ВЗЛЕТЕЛА', nervous: 'НЕФТЬ ДОРОЖАЕТ', angry: 'НЕФТЬ ДОРОЖАЕТ', joy: 'НЕФТЬ РУХНУЛА', pleased: 'НЕФТЬ ДЕШЕВЕЕТ', uneasy: 'НЕФТЬ ДОРОЖЕ, ЧЕМ В НАЧАЛЕ', smug: 'НЕФТЬ ДЕШЕВЛЕ, ЧЕМ В НАЧАЛЕ' }[md2] || 'РЫНОК ЖДЁТ';
      const d = mskD(RP.t);
      const news = RP.news && now < RP.news.until ? 'НОВОСТИ: ' + RP.news.e.title.toUpperCase() + '   •   ' : '';
      pz().ticker(news ? 'НОВОСТИ' : 'ОБЗОР', news + 'BRENT ' + nf(p) + ' $   •   ' + d.getUTCDate() + ' ' + MON[d.getUTCMonth()].toUpperCase() + ' ' + d.getUTCFullYear() + '   •   ' + head + (RP.p0 != null ? '   •   С НАЧАЛА ' + sg(pct(RP.p0, p)) + '%' : ''));
    }
    drawOv();
    if (RP.t >= RP.to && now >= RP.hold) { RP.on = false; btnRp(); return; }
    requestAnimationFrame(stepRp);
  }
  const pick = a => a[Math.floor(Math.random() * a.length)];
  // телевизор с президентом переезжает в обзор и обратно в эфир
  let tvHome = null;
  function mountTV(toOverview) {
    const tv = $('tv'); if (!tv) return;
    if (toOverview) { if (!tvHome) tvHome = { parent: tv.parentNode, next: tv.nextElementSibling }; const r = $('ovr'); if (r && tv.parentNode !== r) r.append(tv); }
    else if (tvHome && tv.parentNode !== tvHome.parent) tvHome.parent.insertBefore(tv, tvHome.next);
  }
  { const tvEl = $('tv'); if (tvEl) tvEl.addEventListener('click', e => { if (tab === 'overview') { e.stopImmediatePropagation(); toggleRp(); } }, true); }
  function placeTip(tip, x, y, W) {
    tip.hidden = false;
    const tw = tip.offsetWidth, th = tip.offsetHeight;
    let left = x + 14; if (left + tw > W) left = x - tw - 14; if (left < 0) left = 0;
    tip.style.left = left + 'px'; tip.style.top = Math.max(0, y - th - 12) + 'px';
  }
  const esc = t => String(t).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));

  // ---------- переключение вкладок ----------
  const RENDER = { overview, rating, game, words, calendar };
  let tab = 'overview';
  function go(t, fromHash) {
    if (!TABS.includes(t)) t = 'air';
    tab = t; document.body.dataset.tab = t; hideTip();
    for (const b of document.querySelectorAll('#tabs [data-tab]')) b.setAttribute('aria-selected', String(b.dataset.tab === t));
    for (const id of TABS) { const v = $('v-' + id); if (v) v.hidden = id !== t; }
    if (t !== 'overview') { if (RP.on) { RP.on = false; btnRp(); } if (CS.puppet) CS.puppet.off(); }
    if (t !== 'air') { CS.pause(); RENDER[t](); } else requestAnimationFrame(() => CS.redraw());
    if (t === 'overview') mountTV(true); else if (t === 'air') mountTV(false);
    if (!fromHash) try { history.replaceState(null, '', t === 'air' ? (CS.current ? '#' + encodeURIComponent(CS.current) : location.pathname + location.search) : '#/' + t); } catch (_) {}
  }
  for (const b of document.querySelectorAll('#tabs [data-tab]')) b.addEventListener('click', () => go(b.dataset.tab));
  $('tabs').addEventListener('keydown', e => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    const k = TABS.indexOf(tab) + (e.key === 'ArrowRight' ? 1 : -1), t = TABS[(k + TABS.length) % TABS.length];
    go(t); document.querySelector('#tabs [data-tab="' + t + '"]').focus();
  });
  const fromHash = () => { const h = decodeURIComponent(location.hash.slice(1)); if (h[0] === '/') go(h.slice(1), true); };
  addEventListener('hashchange', fromHash);
  document.addEventListener('cs:data', () => { statsKey = ''; if (tab === 'game' && G.rounds.length) return; if (tab !== 'air') RENDER[tab](); });
  loadSeries();
  loadExtras();
  meUpdate();
  document.addEventListener('cs:words', () => { if (tab === 'words') words(); });
  let rz = 0;
  addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { const s = $('gc'); if (tab === 'game' && s && G.rounds[G.k]) drawGame(s, series(G.rounds[G.k]), G.answered ? 1 : 0); }, 150); });
  const h0 = decodeURIComponent(location.hash.slice(1));
  if (h0 && h0[0] !== '/') go('air', true); else if (!h0) go('overview', true); else fromHash();
})();
