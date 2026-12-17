// Вкладки «Цены слова»: рейтинг фраз, игра «Угадай рынок», словарь рынка, календарь реакций.
// Данные и форматирование берём у основного скрипта страницы (window.CS).
(() => {
  const CS = window.CS;
  if (!CS) return;
  const $ = id => document.getElementById(id);
  const { nf, sg, dm, hm, cut, pct, money, tidy, inQ } = CS.fmt;
  const H = 15;            // реакцию считаем через 15 минут после фразы
  const TABS = ['overview', 'air', 'rating', 'game', 'words', 'calendar'];
  const tip = $('vtip');
  const el = (tag, cls, txt) => { const n = document.createElement(tag); if (cls) n.className = cls; if (txt != null) n.textContent = txt; return n; };
  const ru = p => tidy(p.text_ru);
  const orig = p => tidy(p.text).replace(/\s+/g, ' ');   // английский оригинал без ссылок
  const quote = (p, n) => ru(p) ? inQ(cut(ru(p).replace(/\s+/g, ' '), n)) : '“' + cut(orig(p), n) + '”';
  const when = ms => dm(ms) + ', ' + hm(ms) + ' МСК';
  const pad2 = n => String(n).padStart(2, '0');
  const mskD = ms => new Date(ms + 3 * 36e5);   // дата по Москве в полях UTC
  const msk = ms => { const d = mskD(ms); return { wd: (d.getUTCDay() + 6) % 7, h: d.getUTCHours(), m: d.getUTCMinutes() }; };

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
    const hr = el('div'); hr.append(el('div', 'hq', quote(top.p, 220)), el('div', 'hm', when(top.ms) + '. ' + sg(top.d) + '% за 15 минут, тебе ' + fmtMe(personal(top.b - top.a)) + ' в месяц на бензин. Нажмите, чтобы посмотреть по минутам'));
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
    const t = el('p', 'gt', quote(s.p, 260)), en = el('p', 'gen', ru(s.p) ? '“' + cut(orig(s.p), 140) + '”' : '');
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
      const t0 = performance.now(), S = CS.sound, pv = ser.pts.filter(x => x != null), dev = Math.max(...pv.map(x => Math.abs(x - ser.a)), ser.a * 0.0005);
      if (S && S.on()) S.toneOn('game');
      const step = now => {
        const q = Math.min(1, (now - t0) / 1400); drawGame(svg, ser, q);
        const k = Math.floor(ser.at + (ser.pts.length - 1 - ser.at) * q), pk = ser.pts[Math.min(k, ser.pts.length - 1)];
        if (S && pk != null) S.toneAt(0.5 + (pk - ser.a) / (2 * dev), false, ok ? 'maj' : 'min');
        if (q < 1) requestAnimationFrame(step); else { if (S) { S.toneOff('game'); S.sfx(ok ? 'sparkle' : 'wahwah', ok ? .9 : .7); } done(); }
      };
      requestAnimationFrame(step);
      function done() {
        res.replaceChildren(document.createTextNode((ok ? 'Угадали! ' : 'Мимо. ') + 'Нефть ' + (s.d > 0 ? 'подорожала' : 'подешевела') + ' на ' + nf(Math.abs(s.d)) + '%'));
        res.append(el('small', '', 'Цена фразы: ' + money(s.w) + ' в сутки для мира. Brent: ' + nf(s.a) + ' → ' + nf(s.b) + ' $ за баррель'));
        const nx = el('button', 'gn', G.k + 1 < G.rounds.length ? 'Следующая фраза →' : 'Итог'); nx.type = 'button';
        const see = el('button', 'gn', 'Смотреть по минутам'); see.type = 'button'; see.style.background = 'transparent'; see.style.color = 'var(--ink)'; see.style.border = '1px solid var(--axis)';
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
    if (CS.sound) CS.sound.sfx(sc >= Math.ceil(n * 0.5) ? 'fanfare' : 'wahwah', .8);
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
    const clean = (text || '').replace(/\S*https?:\/\/\S+|\S+\.(?:com|org|net|gov)\S*/g, ' ')
      .replace(/\b(?:united states|united kingdom|middle east|saudi arabia)\b/gi, m => m.replace(' ', '-'));   // как в update.py
    for (let w of clean.match(/[A-Za-z][A-Za-z'’-]*[A-Za-z]/g) || []) {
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
  const mskDay = ms => { const d = mskD(ms); return d.getUTCFullYear() + '-' + pad2(d.getUTCMonth() + 1) + '-' + pad2(d.getUTCDate()); };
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
        const key = yy + '-' + pad2(mm + 1) + '-' + pad2(d), arr = by.get(key);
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
  const OV = { series: null, t0: 0, t1: 0, rng: 'Всё', built: false, drag: null, hover: null, marks: [], mode: 'price', hits: [] };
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
    OV.enter = true;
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
        el('p', 'lead', 'Цена Brent с марта 2026 года. Круглые точки — фразы президента про нефть, войну и энергетику, ромбы внизу — события вокруг нефти без его участия: удары, Ормузский пролив, решения ОПЕК+, выпуск резервов. «Реплей» прокручивает видимый период, и президент реагирует на каждый скачок. Наведите на точку или ромб, чтобы прочитать, что случилось; клик по точке открывает её по минутам. График можно двигать мышью или пальцем, колесом мыши — менять масштаб.'));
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
      const vw = el('div', 'vw'); vw.setAttribute('role', 'tablist'); vw.setAttribute('aria-label', 'Вид графика');
      for (const [id, name, hint] of VIEWS) {
        const b = el('button', '', name); b.type = 'button'; b.dataset.v = id; b.setAttribute('role', 'tab'); b.title = hint;
        b.addEventListener('click', () => setView(id));
        vw.append(b);
      }
      bar.append(vw, rng, ro);
      const c = el('div', 'ovc'); c.id = 'ovc'; c.tabIndex = 0;
      c.setAttribute('aria-label', 'Обзорный график Brent. Стрелки двигают график, плюс и минус меняют масштаб.');
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); svg.id = 'ovs';
      const t = el('div', 'tip ovtip'); t.id = 'ovtip'; t.hidden = true;
      c.append(svg, t);
      const ex = el('div', 'ovx'); ex.id = 'ovx'; ex.setAttribute('aria-live', 'polite');
      box.append(bar, c);
      const note = el('p', 'note'); note.id = 'ovnote';
      const pl = el('button', 'btn ovpl', '▶ Реплей'); pl.type = 'button'; pl.id = 'ovpl';
      pl.addEventListener('click', () => toggleRp());
      bar.prepend(pl);
      const grid = el('div', 'ovgrid'), left = el('div', 'ovl'), right = el('div', 'ovr'); right.id = 'ovr';
      const bub = el('div', 'bubble ovb'); bub.id = 'ovb'; bub.setAttribute('aria-live', 'polite');
      const bsc = el('div', 'bsc'); bub.append(bsc); bsc.append(el('p', 'bt', 'Нажмите «Реплей»: президент заново проживёт выбранный период и отреагирует на каждый скачок нефти.'), el('p', 'bm', ''));
      right.append(bub);
      const below = el('div', 'ovbelow'); below.append(note, ex);
      left.append(box); grid.append(left, right, below);
      view.append(grid);
      bindOv(c);
      renderExplain();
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
      if (OV.mode !== 'price') { if (e.pointerType !== 'touch') { OV.hover = { x, y: e.clientY - g.r.top }; drawOv(); } return; }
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
      if (OV.mode !== 'price' && e.type === 'pointerup') {
        OV.drag = null;
        const g = geo(), x = e.clientX - g.r.left, y = e.clientY - g.r.top, hit = nearHit(x, y, e.pointerType === 'touch' ? 20 : 8);
        if (hit && hit.s && e.pointerType !== 'touch') openIn(hit.s);
        else { OV.hover = { x, y }; drawOv(); if (hit && hit.s && e.pointerType === 'touch') OV.tapped = hit; }
        return;
      }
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
      if (OV.mode !== 'price') return;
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
  function tickFmt(ms, step) {
    const d = mskD(ms);
    if (step >= 28 * 864e5) return MONF[d.getUTCMonth()] + (d.getUTCMonth() === 0 ? ' ' + d.getUTCFullYear() : '');
    if (step >= 864e5) return d.getUTCDate() + ' ' + MON[d.getUTCMonth()];
    const t = pad2(d.getUTCHours()) + ':' + pad2(d.getUTCMinutes());
    return t === '00:00' ? d.getUTCDate() + ' ' + MON[d.getUTCMonth()] : t;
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
    for (const b of document.querySelectorAll('.vw button')) b.setAttribute('aria-selected', String(b.dataset.v === OV.mode));
    if (OV.mode !== 'price') return drawAlt(c, svg);
    for (const b of document.querySelectorAll('.rng button')) b.setAttribute('aria-pressed', String(b.dataset.r === OV.rng));
    const W = c.clientWidth, Hh = c.clientHeight; if (!W || !Hh) return;
    const nar = W < 520, m = { l: 8, r: nar ? 46 : 58, t: 26, b: 30 }, iw = W - m.l - m.r, ih = Hh - m.t - m.b;
    const { pts, gap } = pickSeries(), S = stats();
    if (!pts.length) { svg.innerHTML = ''; $('ovro').textContent = 'Данные ещё загружаются.'; return; }
    const i0 = Math.max(0, lowerBound(pts, OV.t0) - 1), i1 = Math.min(pts.length, lowerBound(pts, OV.t1) + 1), vis = pts.slice(i0, i1);
    // пока котировки грузятся, окно периода может не задеть ни одной точки — тогда ждём следующей отрисовки
    if (!vis.length) { svg.innerHTML = ''; $('ovro').textContent = 'Данные ещё загружаются.'; return; }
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
    let tickR = -Infinity;   // подписи не налезают друг на друга на узком экране
    for (const t of tt.out) {
      const x = X(t); if (x < m.l + 18 || x > m.l + iw - 18) continue;
      h += '<line class="grid" x1="' + x + '" x2="' + x + '" y1="' + m.t + '" y2="' + (m.t + ih) + '"/>';
      const lbl = tickFmt(t, tt.step), hw = lbl.length * 3.6;
      if (x - hw < tickR + 8) continue; tickR = x + hw;
      h += '<text class="tick" x="' + x + '" y="' + (Hh - 8) + '" text-anchor="middle">' + lbl + '</text>';
    }
    let d = '', prev = null;
    const upto = RP.on || RP.t ? RP.t : Infinity;
    for (const [t, p] of vis) { if (t > upto) break; d += (prev != null && t - prev <= gap ? 'L' : 'M') + X(t).toFixed(1) + ',' + Y(p).toFixed(1); prev = t; }
    h += '<clipPath id="ovclip"><rect x="' + m.l + '" y="0" width="' + iw + '" height="' + (m.t + ih) + '"/></clipPath><path class="ln" clip-path="url(#ovclip)" d="' + d + '"/>';
    // фразы
    OV.marks = [];
    const r = inView.length > 150 ? 3.6 : inView.length > 50 ? 4.6 : 6;
    for (const s of inView) { if (s.ms > upto) continue; const p = priceAt(pts, s.ms); if (p == null) continue; const x = X(s.ms); if (x < m.l || x > m.l + iw) continue; OV.marks.push({ s, x, y: Y(p) }); }
    // подписи к двум самым дорогим фразам в окне, без наложений
    const big = upto < Infinity || iw < 220 ? [] : [...OV.marks].sort((p1, p2) => Math.abs(p2.s.w) - Math.abs(p1.s.w)).slice(0, nar ? 1 : 2), boxes = [];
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
        tip.replaceChildren(el('b', '', quote(mk.s.p, 150)), el('span', '', sg(mk.s.d) + '% за 15 минут, цена фразы ' + money(mk.s.w) + ' в сутки'), el('span', '', 'Тебе: ' + fmtMe(me) + ' в месяц на бензин'), el('span', 'tm', when(mk.s.ms) + '. Нажмите, чтобы открыть по минутам'));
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
  const pz = () => CS.puppet, snd = () => CS.sound;
  function toggleRp() {
    if (RP.on) { RP.on = false; btnRp(); snd().toneOff('ov'); return; }
    let fresh = false;
    const { pts } = pickSeries(); if (!pts.length) return;
    if (!RP.t || RP.t >= RP.to) {
      const first = pts[Math.max(0, lowerBound(pts, OV.t0))], lastP = pts[Math.min(pts.length - 1, lowerBound(pts, OV.t1 + 1) - 1)];
      RP.from = Math.max(OV.t0, first ? first[0] : OV.t0); RP.to = Math.min(OV.t1, lastP ? lastP[0] : OV.t1);
      RP.t = RP.from; RP.speed = (RP.to - RP.from) / rpDuration();
      RP.list = stats().filter(x => x.ms >= RP.from && x.ms <= RP.to).sort((a, b) => a.ms - b.ms);
      RP.k = 0; RP.ck = 0; RP.news = null; RP.cur = null; RP.pause = RP.list.length <= 25; RP.p0 = priceAt(pts, RP.from); RP.was = 0; RP.hold = 0;
      pz().on(); pz().moodTo('calm'); pz().act('wave', true); fresh = true;
    }
    if (snd().on()) { if (fresh) { snd().sfx('intro', .8); snd().hush(1700); } snd().toneOn('ov'); }
    RP.on = true; RP.last = performance.now(); btnRp(); requestAnimationFrame(stepRp);
  }
  // длительность реплея: чем длиннее период, тем дольше, но не бесконечно
  const RP_SEC = { 'День': 36, 'Неделя': 48, 'Месяц': 60, '3 месяца': 75, 'Всё': 90 };
  function rpDuration() {
    if (RP_SEC[OV.rng]) return RP_SEC[OV.rng] * 1000;
    const days = Math.max(1, (OV.t1 - OV.t0) / 864e5);
    return Math.min(90, Math.max(36, 36 + 54 * Math.log(days) / Math.log(270))) * 1000;
  }
  function stopRp() { if (!RP.on && !RP.t) return; RP.on = false; RP.t = 0; RP.cur = null; btnRp(); if (pz()) pz().hush(); if (snd()) snd().toneOff('ov'); }
  document.addEventListener('cs:sound', () => { if (RP.on && tab === 'overview') snd().toneOn('ov'); });
  function btnRp() { const b = $('ovpl'); if (b) b.textContent = RP.on ? '❚❚ Пауза' : (RP.t && RP.t < RP.to ? '▶ Дальше' : '▶ Реплей'); }
  function sayRp(s) {
    const b = $('ovb'); if (!b) return;
    const ps = b.querySelectorAll('p'); ps[0].textContent = quote(s.p, 400); b.querySelector('.bsc').scrollTop = 0;
    ps[1].textContent = when(s.ms) + '. Через 15 минут ' + sg(s.d) + '%, цена фразы ' + money(s.w) + ' в сутки, тебе ' + fmtMe(personal(s.b - s.a)) + ' в месяц на бензин.';
  }
  function stepRp(now) {
    if (!RP.on || tab !== 'overview') { snd().toneOff('ov'); return; }
    const dt = Math.min(100, now - RP.last); RP.last = now;
    const { pts } = pickSeries();
    if (now >= RP.hold && !(RP.pause && pz().speaking)) {
      const prevT = RP.t; RP.t = Math.min(RP.to, RP.t + dt * RP.speed);
      while (RP.k < RP.list.length && RP.list[RP.k].ms <= RP.t) {
        const s = RP.list[RP.k++]; RP.cur = s;
        if (RP.pause) { RP.t = Math.max(prevT, s.ms); RP.hold = now + 900; sayRp(s); pz().flash(); snd().sfx(s.ev.type === 'speech' ? 'applause' : 'pop', s.ev.type === 'speech' ? .35 : .9); pz().speak(s.p.text_ru || s.p.text); break; }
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
      if (strong && sgn && sgn !== RP.was && !pz().speaking && pz().scare && pz().scare()) RP.actT = now;   // чёрный лебедь врывается в телевизор
      if (sgn && now - RP.actT > 2600 && !pz().speaking) {
        const bad = (up && !low) || (dn && low);
        const n = bad ? pick(strong ? ['wind', 'facepalm', 'phone', 'jump'] : ['wind', 'headshake', 'wipe', 'tie', 'pound'])
                      : pick(strong ? ['cheer', 'dance', 'laugh', 'clap'] : ['nod', 'thumbs', 'fist', 'wink', 'brag']);
        if (pz().act(n)) RP.actT = now;
      }
      RP.was = sgn;
      const fr = (p - lo) / R; pz().scene(fr, p, RP.p0); pz().look(fr); snd().toneAt(fr, pz().speaking || now < RP.hold);
      const md2 = pz().mood, head = low ? 'НЕФТЯНИКИ ТЕРПЯТ УБЫТКИ' : { shock: 'СРОЧНО: НЕФТЬ ВЗЛЕТЕЛА', nervous: 'НЕФТЬ ДОРОЖАЕТ', angry: 'НЕФТЬ ДОРОЖАЕТ', joy: 'НЕФТЬ РУХНУЛА', pleased: 'НЕФТЬ ДЕШЕВЕЕТ', uneasy: 'НЕФТЬ ДОРОЖЕ, ЧЕМ В НАЧАЛЕ', smug: 'НЕФТЬ ДЕШЕВЛЕ, ЧЕМ В НАЧАЛЕ' }[md2] || 'РЫНОК ЖДЁТ';
      const d = mskD(RP.t);
      const news = RP.news && now < RP.news.until ? 'НОВОСТИ: ' + RP.news.e.title.toUpperCase() + '   •   ' : '';
      pz().ticker(news ? 'НОВОСТИ' : 'ОБЗОР', news + 'BRENT ' + nf(p) + ' $   •   ' + d.getUTCDate() + ' ' + MON[d.getUTCMonth()].toUpperCase() + ' ' + d.getUTCFullYear() + '   •   ' + head + (RP.p0 != null ? '   •   С НАЧАЛА ' + sg(pct(RP.p0, p)) + '%' : ''));
    }
    if (OV.mode === 'price' || RP.k !== RP.drawnK || now - RP.drawnT > 600) { RP.drawnK = RP.k; RP.drawnT = now; drawOv(); }
    if (RP.t >= RP.to && now >= RP.hold) { RP.on = false; btnRp(); snd().toneOff('ov'); drawOv(); return; }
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

  // ---------- другие виды той же истории: переключаются кнопками над графиком ----------
  const VIEWS = [
    ['price', 'Цена', 'Brent и все фразы во времени'],
    ['stack', 'Наложение', 'Все реакции совмещены в момент фразы'],
    ['topics', 'Темы', 'Реакция за 15 минут по темам постов'],
    ['clock', 'Часы', 'В какое время суток он пишет'],
    ['week', 'Неделя × час', 'Когда выходят посты: день недели и час'],
    ['sum', 'Сумма', 'Сколько в сумме стоили слова'],
    ['wall', 'Стена', 'Мини-графики самых дорогих фраз'],
    ['test', 'Проверка', 'Сравнение с обычными 15 минутами без фраз'],
  ];
  const TOPICS = [
    ['Иран и Ормуз', /\b(iran\w*|tehran|hormuz|khamenei|persian gulf|kharg)\b/i],
    ['ОПЕК и Саудовская Аравия', /\b(opec\w*|saudi\w*|arabia|mbs|riyadh|aramco)\b/i],
    ['Россия и Украина', /\b(russia\w*|ukrain\w*|putin|zelensk\w*|moscow)\b/i],
    ['Венесуэла', /\b(venezuela\w*|maduro|caracas)\b/i],
    ['Китай и пошлины', /\b(china|chinese|tariff\w*|xi jinping|beijing)\b/i],
    ['Война и армия', /\b(war|strike\w*|military|navy|bomb\w*|missile\w*|troops|ceasefire|attack\w*)\b/i],
    ['Цены и бензин', /\b(price\w*|gasoline|gas prices|inflation|cheap\w*|affordab\w*)\b/i],
    ['Бурение и добыча', /\b(drill\w*|pipeline\w*|lng|frack\w*|production|energy)\b/i],
  ];
  const topicOf = t => { for (const [n, re] of TOPICS) if (re.test(t || '')) return n; return 'Другое'; };
  const WD = ['пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'вс'];

  // объяснения к каждому виду — простыми словами
  const EXPLAIN = {
    stack: ['Наложение', [
      ['Что это', 'Все реакции рынка на слова Трампа, сложенные в одну картинку.'],
      ['Как читать', 'Каждая тонкая линия — одна фраза. Все линии сдвинуты так, что момент фразы у всех в одной точке («фраза» внизу), а цена в этот момент — на нуле. Дальше видно, куда ушла цена: выше нуля — нефть подорожала, ниже — подешевела. Красные линии — через 15 минут нефть была дороже, синие — дешевле. Толстая тёмная линия — среднее по всем фразам.'],
      ['Как понять', 'Если бы слова двигали рынок, толстая линия после фразы заметно уходила бы вверх или вниз. Если она держится около нуля — в среднем рынок на слова не реагирует.']]],
    topics: ['Темы', [
      ['Что это', 'Как рынок реагирует в зависимости от того, о чём пост.'],
      ['Как читать', 'Каждая строка — тема: Иран, ОПЕК, Россия и так далее. Каждая точка — один пост. Чем правее точка, тем сильнее нефть подорожала за 15 минут после поста, чем левее — тем сильнее подешевела, у центральной линии — почти не изменилась. Чёрная черта — средняя реакция по теме.'],
      ['Как понять', 'Тема «двигает рынок», если её точки и черта заметно сдвинуты в одну сторону. Тему определяем по ключевым словам в английском тексте поста.']]],
    clock: ['Часы', [
      ['Что это', 'Циферблат на 24 часа: в какое время суток выходят посты.'],
      ['Как читать', 'Каждая точка — пост. Её место на круге — время по Москве: полночь сверху, полдень снизу. Чем дальше от центра, тем пост новее. Чем крупнее точка, тем сильнее после него сдвинулась нефть. Красная — подорожала, синяя — подешевела.'],
      ['Как понять', 'Где точек гуще, в те часы он пишет чаще всего.']]],
    week: ['Неделя × час', [
      ['Что это', 'Календарь привычек: в какие дни и часы выходят посты.'],
      ['Как читать', 'Строки — дни недели, столбцы — часы по Москве. Чем ярче клетка, тем больше постов в этот час. Наведите на клетку — увидите, сколько там постов и какой из них был самым громким.'],
      ['Как понять', 'Яркие полосы — его привычное время. По выходным биржа закрыта, поэтому выходные посты без реакции рынка сюда не попадают.']]],
    sum: ['Сумма', [
      ['Что это', 'Копилка «цен фраз» за выбранный период.'],
      ['Как читать', 'У каждой фразы есть «цена»: на сколько за сутки подорожала бы или подешевела вся нефть мира, если бы цена через 15 минут после фразы так и осталась. Красная линия складывает только подорожания, синяя — только удешевления, третья — итог: одно минус другое.'],
      ['Как понять', 'Если тёмная линия выше нуля, в сумме его слова совпадали с ростом цен, ниже нуля — с падением.']]],
    wall: ['Стена', [
      ['Что это', 'Стена мониторов с самыми «дорогими» фразами периода.'],
      ['Как читать', 'В каждом окошке — цена нефти за полчаса до фразы и час после. Вертикальная линия — момент фразы. Сверху — начало фразы, под ним — её «цена» и дата. Красная линия — после фразы нефть подорожала, синяя — подешевела.'],
      ['Как понять', 'Сравните, что было до вертикальной линии и после: если цена резко изменилась прямо после неё, это и есть реакция на слова. Нажмите на окошко, чтобы открыть фразу по минутам.']]],
    test: ['Проверка', [
      ['Что это', 'Ответ на главный вопрос: двигают ли слова нефть сильнее, чем обычно.'],
      ['Как читать', 'Сплошные столбики — как часто нефть сдвигается на ту или иную величину за 15 минут после фраз. Пунктир — то же самое для обычных 15 минут перед фразами, когда никто ничего не говорил. Посередине (0%) — цена почти не изменилась, чем дальше от центра, тем сильнее движение.'],
      ['Как понять', 'Если бы слова двигали рынок, после фраз было бы больше сильных движений: сплошные столбики по краям были бы выше пунктира. Если картинки почти совпадают, в среднем слова двигают нефть не сильнее обычного.']]],
  };
  function renderExplain() {
    const box = $('ovx'); if (!box) return;
    const item = EXPLAIN[OV.mode];
    box.hidden = !item; if (!item) { box.replaceChildren(); return; }
    const [title, rows] = item;
    box.replaceChildren(el('h3', '', 'Как читать график «' + title + '»'));
    for (const [k, v] of rows) { const p = el('p'); p.append(el('span', 'k', k + '. '), document.createTextNode(v)); box.append(p); }
  }

  function setView(id) {
    stopRp(); OV.mode = id; OV.hover = null; OV.enter = true;
    const pl = $('ovpl'), tg = document.querySelector('.ovtg');
    if (pl) pl.hidden = false;
    if (tg) tg.hidden = id !== 'price';
    $('ovc').classList.toggle('alt', id !== 'price');
    const grid = document.querySelector('.ovgrid'); if (grid) grid.classList.toggle('altv', id !== 'price');   // на телефоне эти виды во всю ширину
    renderExplain();
    drawOv();
  }
  function nearHit(x, y, pad) {
    let best = null, bd = Infinity;
    for (const h of OV.hits) {
      if (h.w != null) { if (x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h) return h; continue; }
      const d = Math.hypot(h.x - x, h.y - y) - (h.r || 0); if (d < pad && d < bd) { bd = d; best = h; }
    }
    return best;
  }
  function inRange() { return stats().filter(s => s.ms >= OV.t0 && s.ms <= OV.t1); }
  function relSeries(s, from, to) {   // % от цены в момент фразы, минуты from..to
    const v = s.ev.prices.values, out = []; let last = null;
    for (let k = s.i + from - 10; k < s.i + from; k++) if (k >= 0 && v[k] != null) last = v[k];
    for (let k = from; k <= to; k++) { const x = v[s.i + k]; if (x != null) last = x; out.push(last == null ? null : (last / s.a - 1) * 100); }
    return out;
  }
  const qtl = (a, q) => { if (!a.length) return 0; const b = [...a].sort((x, y) => x - y), i = (b.length - 1) * q, lo = Math.floor(i); return b[lo] + (b[Math.min(lo + 1, b.length - 1)] - b[lo]) * (i - lo); };
  const mean = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0;
  const tone = d => Math.abs(d) < 0.05 ? 'var(--mid)' : d > 0 ? 'var(--up)' : 'var(--dn)';
  const yTicks = (lo, hi, n) => { const raw = (hi - lo) / n, p10 = 10 ** Math.floor(Math.log10(raw || 1)), st = [1, 2, 5, 10].map(k => k * p10).find(k => k >= raw) || 10 * p10, o = []; for (let v = Math.ceil(lo / st) * st; v <= hi + 1e-9; v += st) o.push(+v.toFixed(6)); return { o, st }; };
  // ---------- остальные виды обзора ----------
  // у каждого вида своя функция: получает общий контекст g и возвращает [содержимое svg, подпись под кнопками]
  const seriesPath = (r, fx, fy) => { let d = ''; r.forEach((v, j) => { if (v != null) d += (d ? 'L' : 'M') + fx(j).toFixed(1) + ',' + fy(v).toFixed(1); }); return d; };
  const ring = (x, y, r) => '<circle class="ring" cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="' + (r + 2) + '" fill="none" stroke="var(--acc)" stroke-width="3"/>';
  const ALT = {
    // наложение: все реакции с общей точкой «момент фразы»
    stack(g) {
      const { W, Hh, m, iw, ih, S, ent, cur, nar, tip, dl, axisY } = g;
      let h = '', ro = '';
      const F = -30, T = 90, ser = S.map(s => ({ s, r: relSeries(s, F, T) }));
      const all = ser.flatMap(x => x.r.filter(v => v != null)), lo0 = qtl(all, 0.02), hi0 = qtl(all, 0.98), pad = Math.max(0.05, (hi0 - lo0) * 0.08);
      const lo = Math.min(lo0, -0.1) - pad, hi = Math.max(hi0, 0.1) + pad;
      const X = k => m.l + (k - F) / (T - F) * iw, Y = v => m.t + (hi - Math.max(lo, Math.min(hi, v))) / (hi - lo) * ih;
      h += axisY(lo, hi, Y, v => sg(v, Math.abs(hi - lo) < 1 ? 2 : 1) + '%');
      for (const k of nar ? [-30, 0, 30, 60, 90] : [-30, -15, 0, 15, 30, 60, 90]) h += '<text class="tick" x="' + X(k) + '" y="' + (Hh - 10) + '" text-anchor="middle">' + (k === 0 ? 'фраза' : (k > 0 ? '+' : '−') + Math.abs(k) + ' мин') + '</text>';
      h += '<line class="axis" x1="' + m.l + '" x2="' + (m.l + iw) + '" y1="' + Y(0) + '" y2="' + Y(0) + '"/><line class="ql" x1="' + X(0) + '" x2="' + X(0) + '" y1="' + m.t + '" y2="' + (m.t + ih) + '"/>';
      h += '<rect x="' + X(0) + '" y="' + m.t + '" width="' + (X(15) - X(0)) + '" height="' + ih + '" class="spb"/>';
      const hv = OV.hover ? Math.round(F + (OV.hover.x - m.l) / iw * (T - F)) : null;
      let near = null, nd = 14;
      ser.forEach(({ s, r }, si) => {
        const d = seriesPath(r, j => X(F + j), Y);
        if (s === cur) { h += '<path class="en-l" pathLength="1" d="' + d + '" fill="none" style="stroke:var(--acc)" stroke-width="3"/>'; return; }
        h += '<path' + (ent ? ' class="en-l" pathLength="1"' : '') + ' d="' + d + '" fill="none" style="stroke:' + tone(s.d) + dl(si, ser.length) + '" stroke-width="1.2" opacity=".28"/>';
        if (hv != null && hv >= F && hv <= T) { const v = r[hv - F]; if (v != null) { const dd = Math.abs(Y(v) - OV.hover.y); if (dd < nd) { nd = dd; near = { s, r }; } } }
      });
      const avg = []; for (let j = 0; j <= T - F; j++) { const col = ser.map(x => x.r[j]).filter(v => v != null); avg.push(col.length ? mean(col) : null); }
      const d = seriesPath(avg, j => X(F + j), Y);
      h += '<path' + (ent ? ' class="en-l" pathLength="1" style="animation-delay:600ms"' : '') + ' d="' + d + '" fill="none" stroke="var(--paper)" stroke-width="7" stroke-linejoin="round"/><path class="ln' + (ent ? ' en-l" pathLength="1" style="animation-delay:600ms' : '') + '" d="' + d + '" stroke-width="3.4"/>';
      h += '<text class="lab" x="' + (X(T) - 4) + '" y="' + (Y(avg[avg.length - 1] || 0) - 10) + '" text-anchor="end">среднее</text>';
      if (near) {
        h += '<path d="' + seriesPath(near.r, j => X(F + j), Y) + '" fill="none" style="stroke:var(--acc)" stroke-width="2.6"/>';
        OV.hits.push({ s: near.s, x: OV.hover.x, y: OV.hover.y, r: 30 });
        tip.replaceChildren(el('b', '', quote(near.s.p, 140)), el('span', '', sg(near.s.d) + '% за 15 минут'), el('span', 'tm', when(near.s.ms) + '. Нажмите, чтобы открыть по минутам'));
        placeTip(tip, OV.hover.x, OV.hover.y, W);
      }
      const a15 = avg[15 - F], med = qtl(S.map(s => s.d), 0.5);
      ro = 'Фраз: ' + S.length + '. Через 15 минут нефть в среднем ' + (a15 >= 0 ? '+' : '−') + nf(Math.abs(a15 || 0)) + '%, медиана ' + sg(med) + '%. Подсвеченная полоса — первые 15 минут.';
      return [h, ro];
    },
    // темы: строка — тема, точка — пост
    topics(g) {
      const { W, Hh, m, S, cur, nar, dl, mark } = g;
      let h = '', ro = '';
      const groups = new Map(); for (const s of S) { const t = topicOf(s.p.text); if (!groups.has(t)) groups.set(t, []); groups.get(t).push(s); }
      const rows = [...groups].filter(([, a]) => a.length >= 2).sort((a, b) => b[1].length - a[1].length);
      const lw = nar ? 110 : 200, all = S.map(s => s.d), lim = Math.max(0.3, qtl(all.map(Math.abs), 0.97)) * 1.08;
      const X = d => lw + (Math.max(-lim, Math.min(lim, d)) + lim) / (2 * lim) * (W - lw - 16);
      const wts = rows.map(([, a]) => Math.max(1, a.length) ** 0.6), wsum = wts.reduce((x, y) => x + y, 0), avail = Hh - m.t - m.b;
      const rhs = wts.map(w0 => Math.max(36, avail * w0 / wsum)), sc = avail / rhs.reduce((x, y) => x + y, 0), tops = []; let acc = m.t;
      rhs.forEach((v, i) => { rhs[i] = v * sc; tops.push(acc); acc += rhs[i]; });
      for (const v of yTicks(-lim, lim, nar ? 4 : 6).o) h += '<line class="grid" x1="' + X(v) + '" x2="' + X(v) + '" y1="' + m.t + '" y2="' + (Hh - m.b) + '"/><text class="tick" x="' + X(v) + '" y="' + (Hh - 10) + '" text-anchor="middle">' + sg(v, 1) + '%</text>';
      h += '<line class="axis" x1="' + X(0) + '" x2="' + X(0) + '" y1="' + m.t + '" y2="' + (Hh - m.b) + '"/>';
      const r = nar ? 3.4 : 4.2;
      rows.forEach(([name, arr], ri) => {
        const rh = rhs[ri], cy = tops[ri] + rh / 2, mu = mean(arr.map(s => s.d));
        h += '<text class="cl" x="6" y="' + (cy - 3) + '">' + esc(name) + '</text><text class="cls" x="6" y="' + (cy + 13) + '">' + arr.length + ' ' + plural(arr.length, 'пост', 'поста', 'постов') + ', в среднем ' + sg(mu) + '%</text>';
        if (ri) h += '<line class="grid" x1="0" x2="' + W + '" y1="' + tops[ri] + '" y2="' + tops[ri] + '"/>';
        const placed = [];
        for (const s of [...arr].sort((a, b) => a.d - b.d)) {
          const x = X(s.d); let y = cy;
          for (let k = 0; k < 80; k++) { const off = (k % 2 ? 1 : -1) * Math.ceil(k / 2) * r * 1.9; const yy = cy + off; if (Math.abs(off) > rh / 2 - r) continue; if (!placed.some(p => Math.hypot(p[0] - x, p[1] - yy) < r * 2.05)) { y = yy; break; } }
          placed.push([x, y]); OV.hits.push({ s, x, y, r });
          h += '<circle' + mark(s) + ' cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="' + r + '" style="fill:' + tone(s.d) + dl(Math.abs(x - X(0)), W / 2, 600) + '" stroke="var(--line)" stroke-width="1.2"/>';
          if (s === cur) h += ring(x, y, r);
        }
        h += '<line x1="' + X(mu) + '" x2="' + X(mu) + '" y1="' + (cy - rh / 2 + 6) + '" y2="' + (cy + rh / 2 - 6) + '" stroke="var(--line)" stroke-width="2.5"/>';
      });
      const best = [...rows].filter(r0 => r0[1].length >= 5 && r0[0] !== 'Другое').sort((a, b) => Math.abs(mean(b[1].map(s => s.d))) - Math.abs(mean(a[1].map(s => s.d))))[0];
      ro = 'Каждая точка — пост, чёрная черта — средняя реакция темы за 15 минут.' + (best ? ' Сильнее всего в среднем двигает нефть тема «' + best[0] + '»: ' + sg(mean(best[1].map(s => s.d))) + '%.' : '');
      return [h, ro];
    },
    // часы: время суток и давность поста
    clock(g) {
      const { W, Hh, S, live, cur, dl, mark } = g;
      let h = '', ro = '';
      const cx = W / 2, cy = Hh / 2 + 4, R = Math.min(W, Hh) / 2 - 30, r0 = R * 0.3, t0 = live ? RP.from : Math.min(...S.map(s => s.ms)), t1 = live ? RP.to : Math.max(...S.map(s => s.ms));
      const ang = ms => { const t = msk(ms); return (t.h + t.m / 60) / 24 * 2 * Math.PI - Math.PI / 2; };
      for (const f of [0.33, 0.66, 1]) h += '<circle cx="' + cx + '" cy="' + cy + '" r="' + (r0 + (R - r0) * f) + '" fill="none" class="grid"/>';
      for (let hr = 0; hr < 24; hr += 3) { const a = hr / 24 * 2 * Math.PI - Math.PI / 2; h += '<line class="grid" x1="' + (cx + Math.cos(a) * r0) + '" y1="' + (cy + Math.sin(a) * r0) + '" x2="' + (cx + Math.cos(a) * R) + '" y2="' + (cy + Math.sin(a) * R) + '"/><text class="tick" x="' + (cx + Math.cos(a) * (R + 16)) + '" y="' + (cy + Math.sin(a) * (R + 16) + 4) + '" text-anchor="middle">' + pad2(hr) + ':00</text>'; }
      h += '<text class="cls" x="' + cx + '" y="' + (cy - 4) + '" text-anchor="middle">время</text><text class="cls" x="' + cx + '" y="' + (cy + 12) + '" text-anchor="middle">московское</text>';
      const order = [...S].sort((a, b) => Math.abs(a.d) - Math.abs(b.d));
      for (const s of order) {
        const rr = r0 + (R - r0) * (t1 > t0 ? (s.ms - t0) / (t1 - t0) : 1), a = ang(s.ms), x = cx + Math.cos(a) * rr, y = cy + Math.sin(a) * rr, rad = 3 + Math.min(1, Math.abs(s.d) / 1) * 8;
        OV.hits.push({ s, x, y, r: rad });
        h += '<circle' + mark(s) + ' cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="' + rad.toFixed(1) + '" style="fill:' + tone(s.d) + dl(s.ms - t0, t1 - t0, 900) + '" stroke="var(--line)" stroke-width="1.2" opacity=".9"/>';
        if (s === cur) h += ring(x, y, rad);
      }
      if (live) { const rr = r0 + (R - r0) * Math.min(1, (RP.t - t0) / Math.max(1, t1 - t0)), a = ang(RP.t); h += '<line x1="' + cx + '" y1="' + cy + '" x2="' + (cx + Math.cos(a) * rr).toFixed(1) + '" y2="' + (cy + Math.sin(a) * rr).toFixed(1) + '" stroke="var(--line)" stroke-width="3" stroke-linecap="round"/><circle cx="' + cx + '" cy="' + cy + '" r="5" fill="var(--line)"/>'; }
      const bins = new Array(8).fill(0); for (const s of S) bins[Math.floor(msk(s.ms).h / 3)]++;
      const bi = bins.indexOf(Math.max(...bins));
      ro = 'Точка — пост: угол — время суток, ближе к краю — новее, размер — сила реакции. Чаще всего он пишет с ' + pad2(bi * 3) + ':00 до ' + pad2(bi * 3 + 3) + ':00 по Москве (' + bins[bi] + ' из ' + S.length + ').';
      return [h, ro];
    },
    // неделя × час: когда выходят посты
    week(g) {
      const { W, Hh, m, S, ent, cur, nar, dl } = g;
      let h = '', ro = '';
      const grid = Array.from({ length: 7 }, () => Array.from({ length: 24 }, () => []));
      for (const s of S) { const t = msk(s.ms); grid[t.wd][t.h].push(s); }
      const mx = Math.max(1, ...grid.flat().map(a => a.length)), lw = 30, cw = (W - lw - 6) / 24, ch = Math.min(46, (Hh - m.t - 34) / 7);
      for (let hr = 0; hr < 24; hr += nar ? 6 : 3) h += '<text class="tick" x="' + (lw + cw * hr + cw / 2) + '" y="' + (m.t + ch * 7 + 18) + '" text-anchor="middle">' + pad2(hr) + '</text>';
      for (let d = 0; d < 7; d++) {
        h += '<text class="tick" x="' + (lw - 6) + '" y="' + (m.t + ch * d + ch / 2 + 4) + '" text-anchor="end">' + WD[d] + '</text>';
        for (let hr = 0; hr < 24; hr++) {
          const a = grid[d][hr], x = lw + cw * hr, y = m.t + ch * d, p = a.length ? 18 + Math.round(a.length / mx * 72) : 0;
          const hot = cur && a.includes(cur);
          h += '<rect' + (hot ? ' class="pop"' : ent && a.length ? ' class="en-p"' : '') + ' x="' + (x + 1) + '" y="' + (y + 1) + '" width="' + (cw - 2) + '" height="' + (ch - 2) + '" rx="3" style="fill:' + (a.length ? 'color-mix(in oklab, var(--acc) ' + p + '%, var(--paper))' : 'transparent') + (a.length ? dl(hr + d * 3, 40, 700) : '') + '" stroke="' + (hot ? 'var(--acc)' : a.length ? 'var(--line)' : 'rgba(22,38,64,.12)') + '" stroke-width="' + (hot ? 3 : 1) + '"/>';
          if (a.length) OV.hits.push({ x, y, w: cw, h: ch, s: a.length === 1 ? a[0] : null, lines: [[WD[d] + ', ' + pad2(hr) + ':00–' + pad2(hr + 1) + ':00'], [a.length + ' ' + plural(a.length, 'пост', 'поста', 'постов') + ', в среднем ' + sg(mean(a.map(s => s.d))) + '% за 15 минут'], [quote([...a].sort((p1, p2) => Math.abs(p2.d) - Math.abs(p1.d))[0].p, 90), 'tm']] });
        }
      }
      let bd = 0, bh = 0, bc = 0; grid.forEach((row, d) => row.forEach((a, hr) => { if (a.length > bc) { bc = a.length; bd = d; bh = hr; } }));
      const night = S.filter(s => msk(s.ms).h < 7).length;
      ro = 'Чем ярче клетка, тем больше постов в этот час. Пик — ' + WD[bd] + ' ' + pad2(bh) + ':00 (' + bc + '). С полуночи до 7 утра по Москве — ' + night + ' из ' + S.length + ' постов. По выходным биржа закрыта, поэтому выходные посты без реакции здесь не видны.';
      return [h, ro];
    },
    // сумма «цен фраз» нарастающим итогом
    sum(g) {
      const { W, Hh, m, iw, ih, S, live, ent, cur, tip, axisY } = g;
      let h = '', ro = '';
      const arr = [...S].sort((a, b) => a.ms - b.ms); let up = 0, dn = 0; const P = [[OV.t0, 0, 0, 0]];
      for (const s of arr) { if (s.w > 0) up += s.w; else dn += s.w; P.push([s.ms, up, dn, up + dn, s]); }
      if (live) P.push([RP.t, up, dn, up + dn]);
      const lo = Math.min(0, ...P.map(p => p[2])) * 1.08, hi = Math.max(0, ...P.map(p => p[1])) * 1.08 || 1;
      const X = t => m.l + (t - OV.t0) / (OV.t1 - OV.t0) * iw, Y = v => m.t + (hi - v) / (hi - lo) * ih;
      h += axisY(lo, hi, Y, v => (v / 1e9 >= 1 || v / 1e9 <= -1 ? nf(v / 1e9, 0) + ' млрд' : nf(v / 1e6, 0) + ' млн'), 6);
      const tt = timeTicks(OV.t0, OV.t1, Math.max(3, Math.floor(iw / 96)));
      for (const t of tt.out) { const x = X(t); if (x < m.l + 18 || x > m.l + iw - 18) continue; h += '<text class="tick" x="' + x + '" y="' + (Hh - 10) + '" text-anchor="middle">' + tickFmt(t, tt.step) + '</text>'; }
      h += '<line class="axis" x1="' + m.l + '" x2="' + (m.l + iw) + '" y1="' + Y(0) + '" y2="' + Y(0) + '"/>';
      const line = (k, style, wdt, k2) => { let d = ''; P.forEach((p, i) => { d += (i ? 'H' + X(p[0]).toFixed(1) + 'V' : 'M' + X(p[0]).toFixed(1) + ',') + Y(p[k]).toFixed(1); }); return '<path' + (ent ? ' class="en-l" pathLength="1"' : '') + ' d="' + d + '" fill="none" style="stroke:' + style + (ent ? ';animation-delay:' + k2 + 'ms;animation-duration:1.4s' : '') + '" stroke-width="' + wdt + '"/>'; };
      h += line(1, 'var(--up)', 2.4, 0) + line(2, 'var(--dn)', 2.4, 150) + line(3, 'var(--line)', 3.4, 300);
      const L = P[P.length - 1];
      if (live) { h += '<line class="xh" x1="' + X(RP.t) + '" x2="' + X(RP.t) + '" y1="' + m.t + '" y2="' + (m.t + ih) + '"/><circle class="hd" cx="' + X(RP.t) + '" cy="' + Y(L[3]) + '" r="6"/>'; if (cur) { const q = P.find(p => p[4] === cur); if (q) h += ring(X(q[0]), Y(q[3]), 5); } }
      h += '<text class="lab" x="' + (m.l + 8) + '" y="' + (Y(L[1]) + (Y(L[1]) < m.t + 20 ? 18 : -8)) + '" style="fill:var(--ink)">подорожания</text>';
      h += '<text class="lab" x="' + (m.l + 8) + '" y="' + (Y(L[2]) - 8) + '">удешевления</text>';
      if (OV.hover) {
        const t = OV.t0 + (OV.hover.x - m.l) / iw * (OV.t1 - OV.t0); let q = P[0]; for (const p of P) if (p[0] <= t) q = p;
        h += '<line class="xh" x1="' + X(q[0]) + '" x2="' + X(q[0]) + '" y1="' + m.t + '" y2="' + (m.t + ih) + '"/><circle class="hd" cx="' + X(q[0]) + '" cy="' + Y(q[3]) + '" r="5"/>';
        tip.replaceChildren(el('b', '', 'Итог: ' + money(q[3]) + ' в сутки'), el('span', '', 'подорожания ' + money(q[1]) + ', удешевления ' + money(q[2])), el('span', 'tm', q[4] ? 'последняя фраза: ' + quote(q[4].p, 80) + ', ' + dm(q[4].ms) : ''));
        placeTip(tip, X(q[0]), Y(q[3]), W);
        if (q[4]) OV.hits.push({ s: q[4], x: OV.hover.x, y: OV.hover.y, r: 40 });
      }
      ro = 'Если сложить «цену» всех фраз периода: подорожания ' + money(L[1]) + ', удешевления ' + money(L[2]) + ', итог ' + money(L[3]) + ' в сутки для мира. Тёмная линия — итог.';
      return [h, ro];
    },
    // стена мониторов с самыми дорогими фразами
    wall(g) {
      const { W, Hh, S, ent, cur, nar } = g;
      let h = '', ro = '';
      const cols = Math.max(2, Math.floor(W / (nar ? 170 : 230))), rows = Math.max(2, Math.floor((Hh - 8) / (nar ? 118 : 138))), n = cols * rows;
      const top = [...S].sort((a, b) => Math.abs(b.w) - Math.abs(a.w)).slice(0, n), cw = W / cols, ch = (Hh - 4) / rows;
      top.forEach((s, k) => {
        const x0 = (k % cols) * cw + 4, y0 = Math.floor(k / cols) * ch + 4, w = cw - 8, hh = ch - 8, r = relSeries(s, -30, 60);
        const vals = r.filter(v => v != null), lo = Math.min(0, ...vals), hi = Math.max(0, ...vals), pad = Math.max(0.02, (hi - lo) * 0.1);
        const gx = j => x0 + 8 + j / (r.length - 1) * (w - 16), gy = v => y0 + 40 + (hi + pad - v) / (hi - lo + 2 * pad) * (hh - 50);
        h += '<g' + (ent || s === cur ? ' class="' + (s === cur ? 'pop' : 'en-p') + '" style="animation-delay:' + (s === cur ? 0 : Math.round(k / top.length * 700)) + 'ms"' : '') + '>';
        h += '<rect x="' + x0 + '" y="' + y0 + '" width="' + w + '" height="' + hh + '" rx="10" fill="#0b1e2b" stroke="' + (s === cur ? 'var(--acc)' : 'var(--line)') + '" stroke-width="' + (s === cur ? 4 : 2) + '"/>';
        h += '<line x1="' + gx(30) + '" x2="' + gx(30) + '" y1="' + (y0 + 38) + '" y2="' + (y0 + hh - 6) + '" style="stroke:var(--acc)" stroke-width="1.5"/>';
        h += '<path d="' + seriesPath(r, gx, gy) + '" fill="none" style="stroke:' + (s.d >= 0 ? '#ff8a7a' : '#7fb8ff') + '" stroke-width="2"/>';
        h += '<text x="' + (x0 + 10) + '" y="' + (y0 + 17) + '" style="fill:#fbfbf6;stroke:none;font:600 12px var(--text)">' + esc(cut((ru(s.p) || orig(s.p)).replace(/\s+/g, ' '), Math.floor(w / 7.2))) + '</text>';
        h += '<text x="' + (x0 + 10) + '" y="' + (y0 + 32) + '" style="fill:#f0c75e;stroke:none;font:700 12px var(--text)">' + esc(money(s.w)) + ' · ' + dm(s.ms) + '</text></g>';
        OV.hits.push({ s, x: x0, y: y0, w, h: hh, lines: [[quote(s.p, 160)], [sg(s.d) + '% за 15 минут, цена фразы ' + money(s.w) + ' в сутки'], [when(s.ms) + '. Нажмите, чтобы открыть по минутам', 'tm']] });
      });
      ro = top.length + ' самых дорогих фраз периода: минутная цена за полчаса до и час после, вертикальная линия — момент фразы.';
      return [h, ro];
    },
    // проверка: движения после фраз против обычных 15 минут
    test(g) {
      const { Hh, m, iw, ih, S, ent, cur, nar, dl, axisY } = g;
      let h = '', ro = '';
      const after = [], before = [];
      for (const s of S) {
        after.push(s.d);
        const r = relSeries(s, -30, 0);
        if (r[0] != null && r[15] != null) before.push((1 + r[15] / 100) / (1 + r[0] / 100) * 100 - 100);
        if (r[15] != null && r[30] != null) before.push((1 + r[30] / 100) / (1 + r[15] / 100) * 100 - 100);
      }
      const lim = Math.max(0.5, qtl([...after, ...before].map(Math.abs), 0.97)), B = nar ? 16 : 24, bw = 2 * lim / B;
      const hist = a => { const o = new Array(B).fill(0); for (const v of a) o[Math.max(0, Math.min(B - 1, Math.floor((v + lim) / bw)))]++; return o.map(x => x / Math.max(1, a.length) * 100); };
      const ha = hist(after), hb = hist(before), top = Math.max(...ha, ...hb) * 1.12;
      const X = v => m.l + (v + lim) / (2 * lim) * iw, Y = v => m.t + (top - v) / top * ih;
      h += axisY(0, top, Y, v => nf(v, 0) + '%', 5);
      for (const v of yTicks(-lim, lim, nar ? 4 : 8).o) h += '<text class="tick" x="' + X(v) + '" y="' + (Hh - 10) + '" text-anchor="middle">' + sg(v, 1) + '%</text>';
      const cb = cur ? Math.max(0, Math.min(B - 1, Math.floor((cur.d + lim) / bw))) : -1;
      ha.forEach((v, j) => { const x = X(-lim + j * bw); h += '<rect' + (ent ? ' class="en-g"' : '') + ' x="' + (x + 1) + '" y="' + Y(v) + '" width="' + Math.max(1, X(-lim + (j + 1) * bw) - x - 2) + '" height="' + (m.t + ih - Y(v)) + '" rx="3" style="fill:color-mix(in oklab, var(--acc) ' + (j === cb ? 100 : 70) + '%, var(--paper))' + dl(Math.abs(j - B / 2), B / 2, 500) + '" stroke="var(--line)" stroke-width="' + (j === cb ? 3 : 1.2) + '"/>'; OV.hits.push({ x, y: m.t, w: X(-lim + (j + 1) * bw) - x, h: ih, lines: [['от ' + sg(-lim + j * bw, 2) + '% до ' + sg(-lim + (j + 1) * bw, 2) + '%'], ['после фраз: ' + nf(v, 1) + '% случаев'], ['обычные 15 минут: ' + nf(hb[j], 1) + '%', 'tm']] }); });
      let d = ''; hb.forEach((v, j) => { d += (j ? 'L' : 'M') + X(-lim + j * bw).toFixed(1) + ',' + Y(v).toFixed(1) + 'L' + X(-lim + (j + 1) * bw).toFixed(1) + ',' + Y(v).toFixed(1); });
      h += '<path d="' + d + '" fill="none" stroke="var(--line)" stroke-width="3" stroke-dasharray="7 5"/>';
      h += '<line class="axis" x1="' + m.l + '" x2="' + (m.l + iw) + '" y1="' + (m.t + ih) + '" y2="' + (m.t + ih) + '"/><line class="xh" x1="' + X(0) + '" x2="' + X(0) + '" y1="' + m.t + '" y2="' + (m.t + ih) + '"/>';
      const ma = mean(after.map(Math.abs)), mb = mean(before.map(Math.abs)), big = a => a.filter(v => Math.abs(v) >= 0.5).length / Math.max(1, a.length) * 100;
      h += '<text class="cl" x="' + (m.l + 10) + '" y="' + (m.t + 14) + '">■ 15 минут после фраз</text><text class="cl" x="' + (m.l + 10) + '" y="' + (m.t + 32) + '">- - обычные 15 минут до фраз</text>';
      ro = 'После фраз нефть в среднем сдвигается на ' + nf(ma, 2) + '% за 15 минут, в обычные 15 минут — на ' + nf(mb, 2) + '% (в ' + nf(ma / Math.max(1e-9, mb), 1) + ' раза ' + (ma >= mb ? 'больше' : 'меньше') + '). Движений сильнее 0,5%: ' + nf(big(after), 0) + '% против ' + nf(big(before), 0) + '%.';
      return [h, ro];
    },
  };

  function drawAlt(c, svg) {
    const W = c.clientWidth, Hh = c.clientHeight; if (!W || !Hh) return;
    const live = RP.t > 0, all0 = inRange(), S = live ? all0.filter(s => s.ms <= RP.t) : all0, nar = W < 520, tip = $('ovtip'); tip.hidden = true; OV.hits = [];
    // оживление: при смене вида элементы появляются по очереди, в реплее новая фраза «выстреливает»
    const ent = OV.enter && !RP.on; OV.enter = false;
    const cur = live && RP.cur && S.includes(RP.cur) ? RP.cur : null;
    const dl = (i, n, span = 700) => ent ? ';animation-delay:' + Math.round(i / Math.max(1, n) * span) + 'ms' : '';
    const mark = s => s === cur ? ' class="pop"' : ent ? ' class="en-p"' : '';
    const m = { l: nar ? 40 : 52, r: 14, t: 18, b: 34 }, iw = W - m.l - m.r, ih = Hh - m.t - m.b;
    const axisY = (lo, hi, Y, fmt, n) => { let o = ''; for (const v of yTicks(lo, hi, n || 5).o) o += '<line class="grid" x1="' + m.l + '" x2="' + (m.l + iw) + '" y1="' + Y(v) + '" y2="' + Y(v) + '"/><text class="tick" x="' + (m.l - 6) + '" y="' + (Y(v) + 4) + '" text-anchor="end">' + fmt(v) + '</text>'; return o; };
    if (!S.length) { svg.innerHTML = ''; $('ovro').textContent = live ? 'Реплей: фразы появятся по ходу времени.' : 'В выбранном периоде нет фраз с котировками.'; return; }
    const mode = OV.mode;
    let [h, ro] = ALT[mode]({ W, Hh, m, iw, ih, S, live, ent, cur, nar, tip, dl, axisY, mark });
    // подсказка для клеток и точек
    if (OV.hover && mode !== 'stack' && mode !== 'sum') {
      const hit = nearHit(OV.hover.x, OV.hover.y, 8);
      if (hit) {
        if (hit.w == null) h += '<circle cx="' + hit.x + '" cy="' + hit.y + '" r="' + (hit.r + 3) + '" fill="none" stroke="var(--acc)" stroke-width="3"/>';
        const lines = hit.lines || [[quote(hit.s.p, 150)], [sg(hit.s.d) + '% за 15 минут, цена фразы ' + money(hit.s.w) + ' в сутки'], [when(hit.s.ms) + '. Нажмите, чтобы открыть по минутам', 'tm']];
        tip.replaceChildren(...lines.map(([t, cl], k) => el(k ? 'span' : 'b', cl || '', t)));
        placeTip(tip, hit.w != null ? hit.x + hit.w / 2 : hit.x, hit.w != null ? hit.y + 10 : hit.y, W);
      }
    }
    svg.innerHTML = h;
    $('ovro').textContent = ro;
    $('ovnote').textContent = VIEWS.find(v => v[0] === mode)[2] + '. Учитываются фразы из выбранного периода (кнопки «День» … «Всё»). Реакция — изменение Brent за 15 минут после фразы.';
  }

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
