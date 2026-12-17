// Звук: эффекты и музыка, которая играет график во время реплея (техно или гитара).
// Настоящие записи CC0, список и исходники — audio/sfx/README.md. Использует AC, master, ac(), soundOn() и mood из app.js.
// звуковые эффекты и музыка, которая играет график (техно или гитара): настоящие записи CC0, список в audio/sfx/README.md
const GS = [
  ['G2', 43],
  ['C3', 48],
  ['E3', 52],
  ['Gs3', 56],
  ['C4', 60],
  ['E4', 64],
  ['Gs4', 68],
  ['C5', 72],
  ['E5', 76],
  ['Gs5', 80]
];
const TK = ['kick', 'kick2', 'hat', 'open', 'clap', 'crash', 'rim', 'bass', 'sub', 'pluck'].map(n => 't-' + n);
const SFXN = ['intro', 'pop', 'applause', 'gasp', 'wahwah', 'cash', 'sparkle', 'fanfare', 'scare', ...GS.map(g => 'g-' + g[0]), ...TK],
  SBUF = {},
  lastSfx = {};
let music = (() => {
  try {
    return localStorage.getItem('cs-music') || 'techno';
  } catch (e) {
    return 'techno';
  }
})();
let sfxBus = null,
  sfxLoading = null,
  toneWant = null,
  toneHush = 0,
  gTimer = 0,
  gNext = 0,
  gBeat = 0,
  gFr = 0.5,
  gQuiet = false,
  gMode = null,
  gGain = null,
  gStyle = '';
function sfxLoad() {
  if (sfxLoading || !AC) return sfxLoading;
  sfxBus = AC.createGain();
  sfxBus.gain.value = 0.6;
  sfxBus.connect(master);
  sfxLoading = Promise.all(
    SFXN.map(n =>
      fetch('audio/sfx/' + n + '.mp3')
        .then(r => r.arrayBuffer())
        .then(b => new Promise((ok, no) => AC.decodeAudioData(b, ok, no)))
        .then(buf => {
          SBUF[n] = buf;
        })
        .catch(() => {})
    )
  );
  return sfxLoading;
}
function sfx(n, g = 1, gap = 0) {
  if (!soundOn() || !ac()) return;
  const t = performance.now();
  if (gap && t - (lastSfx[n] || 0) < gap) return;
  lastSfx[n] = t;
  const b = SBUF[n];
  if (!b) {
    sfxLoad();
    return;
  }
  const src = AC.createBufferSource(),
    v = AC.createGain();
  v.gain.value = g;
  src.buffer = b;
  src.connect(v);
  v.connect(sfxBus);
  src.start();
}
// одна нота гитары: ближайший сэмпл, сдвинутый на 0–2 полутона
function gNote(midi, g, at) {
  let best = GS[0];
  for (const x of GS) if (Math.abs(x[1] - midi) < Math.abs(best[1] - midi)) best = x;
  const b = SBUF['g-' + best[0]];
  if (!b || !gGain) return;
  const src = AC.createBufferSource(),
    v = AC.createGain();
  src.buffer = b;
  src.playbackRate.value = 2 ** ((midi - best[1]) / 12);
  v.gain.setValueAtTime(g, at);
  v.gain.setTargetAtTime(0, at + 0.9, 0.25);
  src.connect(v);
  v.connect(gGain);
  src.start(at);
  src.stop(at + 2.2);
}
// лад и темп — от настроения Трампа: доволен — мажор, нервничает — минор и быстрее
const SCALE = { maj: [0, 2, 4, 7, 9], min: [0, 3, 5, 7, 10] };
function gFeel() {
  const m = gMode || (['uneasy', 'nervous', 'angry', 'shock'].includes(mood) ? 'min' : 'maj');
  const beat = { shock: 0.17, nervous: 0.21, angry: 0.21, joy: 0.22, uneasy: 0.26, bored: 0.4 }[gMode ? '' : mood] || 0.28;
  return [m, beat];
}
function gTick() {
  if (!AC || !gGain) return;
  while (gNext < AC.currentTime + 0.15) {
    const [m, beat] = gFeel(),
      sc = SCALE[m],
      k = gBeat++ % 4;
    const idx = Math.round(Math.max(0, Math.min(1, gFr)) * 9),
      midi = 60 + 12 * Math.floor(idx / 5) + sc[idx % 5];
    if (!gQuiet && performance.now() >= toneHush) {
      if (k === 0) gNote(48, 0.42, gNext);
      else if (k === 2) gNote(m === 'min' ? 43 : 55, 0.3, gNext);
      gNote(midi, k === 0 ? 0.6 : 0.45, gNext);
    }
    gNext += beat;
  }
}
// техно: живые сэмплы драм-машины, бас и плак. Цена — высота плака, настроение — темп и сколько слоёв играет
// dur — обрезать ноту (для катящегося баса), bus — куда подать (бас идёт через перегруз)
function hit(n, g, at, rate = 1, dur = 0, bus = null) {
  const b = SBUF[n];
  if (!b || !gGain) return;
  const src = AC.createBufferSource(),
    v = AC.createGain();
  src.buffer = b;
  src.playbackRate.value = rate;
  v.gain.setValueAtTime(g, at);
  src.connect(v);
  v.connect(bus || gGain);
  src.start(at);
  if (dur) {
    v.gain.setValueAtTime(g, at + dur);
    v.gain.linearRampToValueAtTime(0, at + dur + 0.025);
    src.stop(at + dur + 0.04);
  }
}
// жирный хардовый бас: синт-бас через перегруз и фильтр плюс чистый саб снизу
function bassBus() {
  const drive = AC.createGain(),
    sh = AC.createWaveShaper(),
    lp = AC.createBiquadFilter(),
    out = AC.createGain(),
    c = new Float32Array(2048);
  for (let i = 0; i < 2048; i++) {
    const x = i / 1023.5 - 1;
    c[i] = Math.tanh(3.5 * x) / Math.tanh(3.5);
  }
  sh.curve = c;
  sh.oversample = '4x';
  drive.gain.value = 1.8;
  lp.type = 'lowpass';
  lp.frequency.value = 1200;
  lp.Q.value = 1.1;
  out.gain.value = 0.7;
  drive.connect(sh);
  sh.connect(lp);
  lp.connect(out);
  out.connect(gGain);
  return { in: drive, lp };
}
const T_BPM = { bored: 118, calm: 122, pleased: 124, smug: 124, joy: 126, uneasy: 126, nervous: 130, angry: 132, shock: 136 };
const T_LVL = { bored: 0, calm: 1, pleased: 1, smug: 1, joy: 2, uneasy: 2, nervous: 3, angry: 3, shock: 4 };
const T_PL = [
  [0, 3, 6, 10, 12],
  [0, 2, 3, 6, 8, 10, 11, 14]
];
function tTick() {
  if (!AC || !gGain) return;
  while (gNext < AC.currentTime + 0.12) {
    const md = gMode ? (gMode === 'min' ? 'nervous' : 'pleased') : mood,
      lvl = T_LVL[md] ?? 1,
      st = 60 / (T_BPM[md] || 124) / 4;
    const k = gBeat % 16,
      bar = Math.floor(gBeat / 16),
      t = gNext,
      q = gQuiet || performance.now() < toneHush;
    gBeat++;
    const minor = gMode ? gMode === 'min' : ['uneasy', 'nervous', 'angry', 'shock'].includes(md);
    if (lvl > 0 && k % 4 === 0) {
      hit('t-kick', 0.9, t);
      if (lvl >= 2) hit('t-kick2', 0.45 + 0.1 * lvl, t);
    }
    if (k % 4 === 2) hit('t-open', lvl ? 0.3 : 0.2, t);
    if (lvl >= 2 || k % 2 === 0) hit('t-hat', k % 2 ? 0.14 : 0.22, t);
    if (lvl >= 2 && (k === 4 || k === 12)) hit('t-clap', 0.5, t);
    if (lvl >= 3 && [3, 7, 11, 14].includes(k)) hit('t-rim', 0.3, t);
    if (lvl >= 4 && k === 0 && bar % 2 === 0) hit('t-crash', 0.3, t);
    // бас: на слабую долю, а когда напряжённо — «катится» тремя нотами между бочками
    const B = gGain._bass;
    if (B) {
      B.lp.frequency.setTargetAtTime(900 + lvl * 450, t, 0.2);
    }
    if (lvl > 0 && (k % 4 === 2 || (lvl >= 2 && k % 4 !== 0))) {
      const oct = lvl >= 4 && (k === 10 || k === 14) ? 2 : 1,
        acc = k % 4 === 2,
        d = lvl >= 2 ? st * 0.85 : st * 1.8;
      if (B) hit('t-bass', acc ? 0.9 : 0.65, t, oct, d, B.in);
      hit('t-sub', acc ? 0.8 : 0.55, t, 1.3348 * oct, d);
    }
    if (!q && T_PL[lvl >= 3 ? 1 : 0].includes(k)) {
      const sc = SCALE[minor ? 'min' : 'maj'],
        idx = Math.round(Math.max(0, Math.min(1, gFr)) * 9),
        semi = 12 * Math.floor(idx / 5) + sc[idx % 5] - 12;
      hit('t-pluck', 0.42, t, 2 ** (semi / 12));
    }
    gNext += st;
  }
}
function toneOn(owner) {
  return; // музыка реплея выключена: на сайте звучит только голос и эффекты
  toneWant = owner || 'air';
  if (gGain || !soundOn() || !ac()) return;
  sfxLoad();
  gStyle = music;
  gGain = AC.createGain();
  gGain.gain.value = gStyle === 'techno' ? 0.75 : 0.9;
  // мягкий лимитер, чтобы бочка, бас и хлопок вместе не перегружали динамики телефона
  const lim = AC.createDynamicsCompressor();
  lim.threshold.value = -12;
  lim.knee.value = 8;
  lim.ratio.value = 6;
  lim.attack.value = 0.004;
  lim.release.value = 0.18;
  gGain.connect(lim);
  lim.connect(sfxBus);
  gGain._lim = lim;
  if (gStyle === 'techno') gGain._bass = bassBus();
  gNext = AC.currentTime + 0.05;
  gBeat = 0;
  clearInterval(gTimer);
  gTimer = setInterval(gStyle === 'techno' ? tTick : gTick, 40);
}
function setMusic(m) {
  music = m;
  try {
    localStorage.setItem('cs-music', m);
  } catch (e) {}
  const w = toneWant;
  if (gGain && gStyle !== m) {
    toneOff();
    if (w) toneOn(w);
  }
}
// fr: где цена между минимумом и максимумом графика (0..1); quiet: тише, пока Трамп говорит; mode: 'maj'/'min' вместо настроения
function toneAt(fr, quiet, mode) {
  gFr = fr;
  gMode = mode || null;
  const q = !!quiet;
  if (q !== gQuiet && gGain && gStyle === 'techno') gGain.gain.setTargetAtTime(q ? 0.3 : 0.75, AC.currentTime, 0.15);
  gQuiet = q;
}
function toneOff() {
  toneWant = null;
  gMode = null;
  clearInterval(gTimer);
  gTimer = 0;
  if (!gGain) return;
  const g = gGain;
  gGain = null;
  g.gain.setTargetAtTime(0, AC.currentTime, 0.15);
  setTimeout(() => {
    try {
      g.disconnect();
      g._lim.disconnect();
    } catch (e) {}
  }, 1500);
}
