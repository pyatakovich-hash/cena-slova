// Вкладки «Цены слова»: рейтинг фраз, игра «Угадай рынок», словарь рынка, календарь реакций.
// Данные и форматирование берём у основного скрипта страницы (window.CS).
(() => {
  const CS = window.CS;
  if (!CS) return;
  const $ = id => document.getElementById(id);
  const { nf, sg, dm, hm, cut, pct, money } = CS.fmt;
  const H = 15;            // реакцию считаем через 15 минут после фразы
  const TABS = ['air', 'rating', 'game', 'words', 'calendar'];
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
    const hr = el('div'); hr.append(el('div', 'hq', quote(top.p, 220)), el('div', 'hm', when(top.ms) + '. ' + sg(top.d) + '% за 15 минут. Нажмите, чтобы посмотреть в эфире'));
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

  // ---------- переключение вкладок ----------
  const RENDER = { rating, game, words, calendar };
  let tab = 'air';
  function go(t, fromHash) {
    if (!TABS.includes(t)) t = 'air';
    tab = t; document.body.dataset.tab = t; hideTip();
    for (const b of document.querySelectorAll('#tabs [data-tab]')) b.setAttribute('aria-selected', String(b.dataset.tab === t));
    for (const id of TABS) { const v = $('v-' + id); if (v) v.hidden = id !== t; }
    if (t !== 'air') { CS.pause(); RENDER[t](); }
    else requestAnimationFrame(() => CS.redraw());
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
  document.addEventListener('cs:words', () => { if (tab === 'words') words(); });
  let rz = 0;
  addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { const s = $('gc'); if (tab === 'game' && s && G.rounds[G.k]) drawGame(s, series(G.rounds[G.k]), G.answered ? 1 : 0); }, 150); });
  document.body.dataset.tab = 'air';
  fromHash();
})();
