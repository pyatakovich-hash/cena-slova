// Трамп у трибуны: настроение (data-mood), жесты (классы act-*), голос «бла-бла» с движением рта.
// Рисунок — <svg id="pres"> в index.html, анимации — trump.css. Снаружи управляется через window.Trump.
{
  const pres = document.getElementById('pres'),
    jaw = document.getElementById('jaw'),
    lip = document.getElementById('lip'),
    snd = document.getElementById('snd');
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
  const ACT = { wave: 1600, glance: 1400, point: 1800, watch: 2000, sip: 2200, nod: 1200, headshake: 1300, fist: 1400, clap: 1600,
    wipe: 2200, tie: 1800, phone: 2600, facepalm: 1800, jump: 900, shrug: 1500, thumbs: 1500, cheer: 1600, dance: 2400, laugh: 1800,
    brag: 1800, wink: 1100, relief: 1900, pound: 1700, yawn: 2200 };
  const HEADONLY = new Set(['glance', 'nod', 'headshake', 'wink', 'yawn']),
    RMQ = matchMedia('(prefers-reduced-motion: reduce)'),
    JUMPY = new Set(['nervous', 'angry', 'shock', 'pleased', 'joy']);
  const IDLE = {
    calm: ['glance', 'watch', 'sip', 'point'],
    pleased: ['nod', 'thumbs', 'wink', 'glance'],
    joy: ['laugh', 'clap', 'cheer'],
    uneasy: ['tie', 'sip', 'glance', 'watch'],
    nervous: ['wipe', 'tie', 'headshake'],
    shock: ['facepalm', 'wipe', 'headshake'],
    smug: ['wink', 'brag', 'sip']
  };
  const pick = a => a[Math.floor(Math.random() * a.length)];
  let mood = 'calm', moodT = 0, act = null, actEnd = 0, lastA = {}, joltT = 0, speech = null, busy = false,
    nextIdle = performance.now() + 4000, nextDart = 0;
  let AC = null, master = null, VOICE = null, BUF = {}, decoding = null, cur = null;

  const soundOn = () => snd && snd.getAttribute('aria-pressed') === 'true';
  if (snd) {
    try { if (localStorage.getItem('cs-sound') === 'off') snd.setAttribute('aria-pressed', 'false'); } catch (e) {}
    snd.addEventListener('click', () => {
      const on = !soundOn();
      snd.setAttribute('aria-pressed', String(on));
      try { localStorage.setItem('cs-sound', on ? 'on' : 'off'); } catch (e) {}
      if (!on && cur) { try { cur.stop(); } catch (e) {} cur = null; }
      if (on) ac();
    });
  }
  const vEl = document.querySelector('script[data-src="audio/voice.json"]');
  (vEl ? Promise.resolve(JSON.parse(vEl.textContent)) : fetch('audio/voice.json').then(r => (r.ok ? r.json() : null)))
    .then(j => { if (j && Array.isArray(j.clips)) VOICE = j; }).catch(() => {});

  function ac() {
    try {
      if (!AC) {
        AC = new (window.AudioContext || window.webkitAudioContext)();
        master = AC.createGain();
        master.gain.value = 0.9;
        master.connect(AC.destination);
      }
      if (AC.state !== 'running') AC.resume();
    } catch (e) { AC = null; }
    if (AC) decodeAll();
    return AC;
  }
  function decodeAll() {
    if (decoding || !AC || !VOICE) return decoding;
    decoding = Promise.all(VOICE.clips.map(c => fetch(c.file).then(r => r.arrayBuffer())
      .then(b => new Promise((ok, no) => AC.decodeAudioData(b, ok, no))).then(buf => { BUF[c.file] = buf; }).catch(() => {})));
    return decoding;
  }
  function setMood(m) {
    if (m === mood) return;
    mood = m;
    moodT = performance.now();
    pres.dataset.mood = m;
  }
  // настроение меняется не чаще раза в 2,4 с, резкие (шок, радость) могут перебить спокойное раньше
  function ease(m) {
    const t = performance.now() - moodT;
    if (m !== mood && (t > 2400 || (JUMPY.has(m) && t > (JUMPY.has(mood) ? 1500 : 600)))) setMood(m);
  }
  function stopAct() { if (act) { pres.classList.remove('act-' + act); act = null; } }
  function doAct(n, force) {
    const t = performance.now();
    if (RMQ.matches || !ACT[n]) return false;
    if (!force && act && t < actEnd) return false;
    if (!force && lastA[n] && t - lastA[n] < 3200) return false;
    if (speech && speech.phrase && !HEADONLY.has(n)) return false;
    stopAct();
    void pres.getBoundingClientRect();
    act = n; actEnd = t + ACT[n]; lastA[n] = t;
    pres.classList.add('act-' + n);
    nextIdle = t + ACT[n] + 4000 + Math.random() * 4000;
    return true;
  }
  function jolt(dir) {
    const t = performance.now();
    if (act || t - joltT < 1200 || RMQ.matches) return;
    joltT = t;
    pres.classList.remove('jolt-up', 'jolt-dn');
    void pres.getBoundingClientRect();
    pres.classList.add('jolt-' + dir);
    setTimeout(() => pres.classList.remove('jolt-' + dir), 550);
  }
  function look(frac, dx = -4) {
    const ty = Math.max(-3.5, Math.min(3.5, (0.5 - frac) * 7));
    for (const g of pres.querySelectorAll('.look')) g.style.transform = 'translate(' + dx + 'px,' + ty.toFixed(1) + 'px)';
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
  // без записей рот двигается по слогам текста
  function plan(text) {
    const words = (text || '').match(/[\p{L}\p{N}']+/gu) || ['бла'], syl = [];
    let t = 0.05;
    for (const w of words.slice(0, 12)) {
      const n = Math.min(3, Math.max(1, (w.match(/[aeiouyаеёиоуыэюя]/gi) || []).length));
      for (let k = 0; k < n; k++) { syl.push([t, t + 0.13]); t += 0.17; }
      t += 0.06;
    }
    return { syl, dur: t + 0.1 };
  }
  function speak(text) {
    if (act && !HEADONLY.has(act)) stopAct();
    const clip = pickClip(text) || plan(text);
    if (cur) { try { cur.stop(); } catch (e) {} cur = null; }
    const now = performance.now() / 1000, sp = { t0: now, syl: clip.syl, end: now + clip.dur + 0.1, phrase: true };
    speech = sp;
    if (!clip.file || !soundOn() || !ac()) return;
    const start = () => {
      const b = BUF[clip.file];
      if (!b || speech !== sp) return false;
      const s = AC.createBufferSource();
      s.buffer = b; s.connect(master); s.start(); cur = s;
      sp.t0 = performance.now() / 1000; sp.end = sp.t0 + clip.dur + 0.1;
      return true;
    };
    if (!start()) {
      sp.t0 = now + 30; sp.end = now + 30.5;
      const fb = setTimeout(() => { if (speech === sp && sp.t0 > now + 1) { sp.t0 = performance.now() / 1000; sp.end = sp.t0 + clip.dur + 0.1; } }, 700);
      (decodeAll() || Promise.resolve()).then(() => { if (start()) clearTimeout(fb); });
    }
  }
  function frame(ts) {
    const now = ts / 1000;
    let open = 0;
    if (speech) {
      if (now >= speech.end) speech = null;
      else {
        const t = now - speech.t0;
        for (const s of speech.syl)
          if (t >= s[0] && t <= s[1]) { open = Math.sin(Math.PI * Math.min(1, ((t - s[0]) / (s[1] - s[0])) * 1.1)); break; }
      }
    }
    let d = open * (mood === 'shock' ? 17 : 12);
    if (!speech && mood === 'shock') d = 14;
    if (!speech && mood === 'joy') d = 8;
    jaw.style.transform = 'translateY(' + d.toFixed(1) + 'px)';
    lip.setAttribute('d', LIPS[mood] || 'M160,186 L160,186');
    lip.style.opacity = d > 2 ? 0 : 1;
    const talk = !!(speech && speech.phrase);
    pres.classList.toggle('talk', talk);
    pres.classList.toggle('arm', talk);
    pres.classList.toggle('live', busy);
    if (act && ts >= actEnd) stopAct();
    if (!busy && !speech && ts > nextDart) { look(0.5 + (Math.random() - 0.5) * 0.8, -2 + (Math.random() - 0.5) * 6); nextDart = ts + 1400 + Math.random() * 2600; }
    if (!busy && !speech && ts > nextIdle) { doAct(pick(IDLE[mood] || IDLE.calm)); nextIdle = ts + 6000 + Math.random() * 5000; }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  window.Trump = {
    mood: m => setMood(m),
    ease,
    act: (n, f) => doAct(n, f),
    jolt,
    look,
    speak,
    unlock: () => { if (soundOn()) ac(); },
    hush() { if (cur) { try { cur.stop(); } catch (e) {} cur = null; } speech = null; },
    set busy(v) { busy = !!v; },
    get speaking() { return !!(speech && speech.phrase); },
    get current() { return mood; }
  };
}
