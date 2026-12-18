// Нефть на стекле (WebGL) и поведение интерфейса: тема, плавающая навигация, сегменты периодов,
// блики на стекле от курсора и прокрутки, появление блоков. Данные и график здесь не трогаются.
(() => {
  const root = document.documentElement, $ = id => document.getElementById(id);
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');

  /* ---------- тема ---------- */
  const THEMES = {
    // фон, цвет нефти, ключевой свет, холодный блик, светлая тема (0/1), янтарная жидкость (0/1)
    obsidian: { bg: [0.031, 0.035, 0.043], oil: [0.010, 0.011, 0.014], key: [1.0, 1.0, 1.0], rim: [0.549, 0.682, 1.0], warm: [1.0, 0.706, 0.369], light: 0, amber: 0 },
    ice: { bg: [0.957, 0.961, 0.969], oil: [0.016, 0.018, 0.022], key: [1.0, 1.0, 1.0], rim: [0.0, 0.478, 1.0], warm: [0.86, 0.89, 0.92], light: 1, amber: 0 },
    amber: { bg: [0.067, 0.051, 0.035], oil: [0.85, 0.50, 0.16], key: [1.0, 0.92, 0.78], rim: [1.0, 0.77, 0.47], warm: [1.0, 0.77, 0.47], light: 0, amber: 1 }
  };
  let theme = root.dataset.theme in THEMES ? root.dataset.theme : 'obsidian';
  const themeBtns = document.querySelectorAll('.themes button');
  function setTheme(t, save) {
    theme = t; root.dataset.theme = t;
    for (const b of themeBtns) b.setAttribute('aria-checked', String(b.dataset.th === t));
    const meta = document.querySelector('meta[name=theme-color]');
    if (meta) meta.content = getComputedStyle(root).getPropertyValue('--bg').trim() || '#08090b';
    if (save) try { localStorage.setItem('cs-theme', t); } catch (e) {}
    if (gl) frame(performance.now(), true);
    for (const f of blots) f();
  }
  for (const b of themeBtns) b.addEventListener('click', () => setTheme(b.dataset.th, true));

  /* ---------- WebGL: вязкая чёрная нефть растекается по дымчатому стеклу ---------- */
  const cv = $('oil');
  let gl = null, prog = null, U = {}, raf = 0, visible = true, mouse = [0.62, 0.38], mouseT = [0.62, 0.38], t0 = performance.now();
  const VS = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
  const blots = [];
  const FS = `precision highp float;
uniform vec2 uRes;uniform float uT;uniform vec2 uM;uniform float uS;uniform vec4 uLay;
uniform vec3 uBg;uniform vec3 uOil;uniform vec3 uKey;uniform vec3 uRim;uniform vec3 uWarm;uniform float uLight;uniform float uAmber;uniform float uCut;
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float nz(vec2 p){vec2 i=floor(p),f=fract(p),u=f*f*(3.-2.*f);
  return mix(mix(h21(i),h21(i+vec2(1,0)),u.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),u.x),u.y);}
float fbm(vec2 p){float v=0.,a=.5;mat2 r=mat2(.8,.6,-.6,.8);for(int i=0;i<4;i++){v+=a*nz(p);p=r*p*2.03;a*=.5;}return v;}
// толщина нефти: несколько вязких капель, искажённых медленным течением
float field(vec2 p){
  float t=uT;
  vec2 w=p+.42*(vec2(fbm(p*1.15+vec2(0.,t*.022)),fbm(p*1.15+vec2(4.7,-t*.018)))-.5);
  vec2 c=uLay.xy;float s=uLay.z;
  float f=0.;
  f+=1.00/(1.+dot((w-c-vec2(.00,.02*sin(t*.05)))/s,(w-c-vec2(.00,.02*sin(t*.05)))/s)*5.5);
  f+=.62/(1.+dot((w-c-vec2(-.30,-.20+.03*cos(t*.04))*s/.42)/s,(w-c-vec2(-.30,-.20+.03*cos(t*.04))*s/.42)/s)*16.);
  f+=.55/(1.+dot((w-c-vec2(.26,.24)*s/.42)/s,(w-c-vec2(.26,.24)*s/.42)/s)*20.);
  f+=.40/(1.+dot((w-c-vec2(.36,-.30+.02*sin(t*.06))*s/.42)/s,(w-c-vec2(.36,-.30+.02*sin(t*.06))*s/.42)/s)*38.);
  // мелкие капли
  vec2 g=p*7.;vec2 id=floor(g);float r=h21(id);
  float zone=smoothstep(1.55,.75,length((p-c)/s*vec2(1.,1.25)))*step(c.x-s*.55,p.x)*step(c.y-s*.75,p.y);
  if(r>.84){vec2 q=fract(g)-.5-.22*(vec2(h21(id+3.1),h21(id+7.7))-.5);f+=.62*smoothstep(.15,.0,length(q))*zone;}
  return f;
}
// купол вязкой капли: крутой край (поверхностное натяжение) и плавная выпуклая середина
float height(vec2 p){float f=field(p);float e=smoothstep(.60,.74,f);return e*(.35+.65*(1.-exp(-(f-.6)*2.2)));}
vec3 env(vec3 r,vec3 L){
  // студийный свет: большой софтбокс, длинная полоса и холодный контровой блик
  float soft=smoothstep(.80,.985,dot(r,L));
  float strip=smoothstep(.07,.0,abs(r.y-.32-.15*uS))*smoothstep(.2,.9,r.z)*(.6+.4*sin(r.x*3.+uT*.05));
  float rim=smoothstep(.55,.95,dot(r,normalize(vec3(.9,-.25,.35))));
  vec3 base=mix(uBg*.6,uBg+.08,smoothstep(-1.,1.,r.y));
  return base+uKey*(soft*2.2+strip*.9)+uRim*rim*.7;
}
void main(){
  vec2 uv=gl_FragCoord.xy/uRes;float A=uRes.x/uRes.y;vec2 p=vec2(uv.x*A,uv.y);
  vec2 par=(uM-.5)*vec2(.025,.018);p+=par;
  float e=1.5/uRes.y;
  float h=height(p),hx=height(p+vec2(e,0.)),hy=height(p+vec2(0.,e));
  vec3 n=normalize(vec3(-(hx-h)/e*.055,-(hy-h)/e*.055,1.));
  vec3 L=normalize(vec3((uM.x-.5)*1.6-.35,(.5-uM.y)*1.2+.55,.85));
  vec3 V=vec3(0.,0.,1.);vec3 r=reflect(-V,n);
  // стекло: дымчатая поверхность, мягкий световой градиент и тень от нефти
  vec3 glass=uBg;
  vec2 cc=uLay.xy;
  // дымчатое стекло светлее вокруг капли, чтобы чёрная нефть читалась; по стеклу скользит мягкий блик
  glass+=mix(vec3(.055,.06,.07),vec3(-.03),uLight)*smoothstep(1.25,.0,length((p-cc)/uLay.z*vec2(.8,1.)))*.9;
  float sweep=smoothstep(.22,0.,abs(uv.x*.8+uv.y*.55-.95-uS*.6+.05*sin(uT*.03)));
  glass+=mix(uRim*.05,vec3(.03),uLight)*sweep;
  glass+=uRim*.02*fbm(p*2.+uT*.01)*(1.-uLight);
  float sh=smoothstep(.20,.66,field(p+vec2(.012,-.02)));
  glass*=1.-sh*mix(.45,.12,uLight);
  // нефть
  float fres=.04+.96*pow(1.-n.z,4.);
  vec3 refl=env(r,L);
  float film=fbm(p*3.2+vec2(uT*.012,-uT*.009)+n.xy*2.);
  vec3 iri=.5+.5*cos(6.2831*(film*1.6+vec3(0.,.33,.67)));
  vec3 oil=uOil*(1.-uAmber)+uAmber*mix(uOil*.25,uOil*1.15,clamp(1.-h*.9,0.,1.)+.25*fbm(p*5.+uT*.01));
  vec3 spec=refl*mix(vec3(1.),iri,(.18+.6*fres)*(1.-uAmber*.6));
  vec3 col=oil+spec*mix(.10,1.,fres);
  col+=iri*fres*.10*(1.-uAmber);
  float hs=pow(max(dot(r,L),0.),180.);col+=uKey*hs*2.5;
  float m=smoothstep(.0,.06,h);
  col=mix(glass,col,m);
  // мягкая граница капли: поверхностное натяжение даёт светлый мениск
  float men=smoothstep(.0,.05,h)*smoothstep(.16,.04,h);col+=uKey*men*mix(.10,.05,uLight);
  // зерно против полос градиента
  col+=(h21(gl_FragCoord.xy+fract(uT))-.5)/255.*2.;
  // отдельная клякса (uCut=1): вокруг нефти прозрачно, остаётся только мягкая тень
  if(uCut>.5){float vg=smoothstep(.5,.33,max(abs(uv.x-.5),abs(uv.y-.5)));float a=(m+(1.-m)*sh*mix(.08,.26,uLight))*vg;gl_FragColor=vec4(col*m*vg,a);return;}
  gl_FragColor=vec4(col,1.);
}`;
  function initGL() {
    if (!cv) return;
    try { gl = cv.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'low-power', preserveDrawingBuffer: false }); } catch (e) { gl = null; }
    if (!gl) { cv.classList.add('nogl'); return; }
    const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { console.warn(gl.getShaderInfoLog(s)); return null; } return s; };
    const v = sh(gl.VERTEX_SHADER, VS), f = sh(gl.FRAGMENT_SHADER, FS);
    if (!v || !f) { gl = null; return; }
    prog = gl.createProgram(); gl.attachShader(prog, v); gl.attachShader(prog, f); gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { gl = null; return; }
    gl.useProgram(prog);
    const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    for (const k of ['uRes', 'uT', 'uM', 'uS', 'uLay', 'uBg', 'uOil', 'uKey', 'uRim', 'uWarm', 'uLight', 'uAmber']) U[k] = gl.getUniformLocation(prog, k);
    cv.addEventListener('webglcontextlost', e => { e.preventDefault(); cancelAnimationFrame(raf); gl = null; });
    resize();
  }
  let scale = 0.7;
  function resize() {
    if (!gl) return;
    const r = cv.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(2, Math.round(r.width * dpr * scale)), h = Math.max(2, Math.round(r.height * dpr * scale));
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; gl.viewport(0, 0, w, h); }
    frame(performance.now(), true);
  }
  let last = 0, slow = 0;
  function frame(now, once) {
    if (!gl) return;
    if (!once) {
      raf = requestAnimationFrame(frame);
      if (!visible || document.hidden) return;
      if (now - last < 33) return;              // не чаще 30 кадров в секунду
      const dt = now - last; last = now;
      // если кадр слишком тяжёлый, рисуем в меньшем разрешении
      if (dt > 70 && ++slow > 20 && scale > 0.45) { scale -= 0.1; slow = 0; resize(); }
    }
    mouse[0] += (mouseT[0] - mouse[0]) * 0.06; mouse[1] += (mouseT[1] - mouse[1]) * 0.06;
    const T = THEMES[theme], A = cv.width / cv.height, portrait = A < 0.9;
    // капля справа от заголовка на широком экране, сверху на телефоне
    const lay = portrait ? [A * 0.52, 0.60, 0.26] : [A * 0.78, 0.55, Math.min(0.42, 0.28 + 0.08 * A)];
    gl.uniform2f(U.uRes, cv.width, cv.height);
    gl.uniform1f(U.uT, reduce.matches ? 12 : (now - t0) / 1000);
    gl.uniform2f(U.uM, mouse[0], mouse[1]);
    gl.uniform1f(U.uS, Math.min(1, scrollY / innerHeight));
    gl.uniform4f(U.uLay, lay[0], lay[1], lay[2], 0);
    gl.uniform3fv(U.uBg, T.bg); gl.uniform3fv(U.uOil, T.oil); gl.uniform3fv(U.uKey, T.key); gl.uniform3fv(U.uRim, T.rim); gl.uniform3fv(U.uWarm, T.warm);
    gl.uniform1f(U.uLight, T.light); gl.uniform1f(U.uAmber, T.amber);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  initGL();
  if (gl) {
    if (!reduce.matches) raf = requestAnimationFrame(frame);
    new IntersectionObserver(es => { visible = es[0].isIntersecting; }).observe(cv);
    addEventListener('resize', resize);
    addEventListener('pointermove', e => { mouseT = [e.clientX / innerWidth, e.clientY / innerHeight]; if (reduce.matches) frame(performance.now(), true); }, { passive: true });
  }

  /* ---------- ещё несколько клякс той же нефти на странице (мораль, «Разделы»): свой маленький холст
     с прозрачным фоном, рисуется только когда виден ---------- */
  function blot(el, k) {
    const c = document.createElement('canvas'); el.appendChild(c);
    let g = null;
    try { g = c.getContext('webgl', { antialias: false, alpha: true, premultipliedAlpha: true, powerPreference: 'low-power' }); } catch (e) {}
    if (!g) { el.classList.add('nogl'); return; }
    const sh = (type, src) => { const o = g.createShader(type); g.shaderSource(o, src); g.compileShader(o); return g.getShaderParameter(o, g.COMPILE_STATUS) ? o : null; };
    const v = sh(g.VERTEX_SHADER, VS), f = sh(g.FRAGMENT_SHADER, FS); if (!v || !f) return;
    const pr = g.createProgram(); g.attachShader(pr, v); g.attachShader(pr, f); g.linkProgram(pr);
    if (!g.getProgramParameter(pr, g.LINK_STATUS)) return;
    g.useProgram(pr);
    const b = g.createBuffer(); g.bindBuffer(g.ARRAY_BUFFER, b); g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW);
    const lc = g.getAttribLocation(pr, 'p'); g.enableVertexAttribArray(lc); g.vertexAttribPointer(lc, 2, g.FLOAT, false, 0, 0);
    const u = {}; for (const n of ['uRes', 'uT', 'uM', 'uS', 'uLay', 'uBg', 'uOil', 'uKey', 'uRim', 'uWarm', 'uLight', 'uAmber', 'uCut']) u[n] = g.getUniformLocation(pr, n);
    const size = parseFloat(el.dataset.blot) || 0.3, seed = 40 + k * 23;
    let on = false, last = 0, id = 0;
    const draw = now => {
      const T = THEMES[theme], A = c.width / c.height, r = el.getBoundingClientRect();
      g.uniform2f(u.uRes, c.width, c.height); g.uniform1f(u.uT, seed + (reduce.matches ? 0 : (now - t0) / 1000));
      g.uniform2f(u.uM, mouse[0], mouse[1]); g.uniform1f(u.uS, Math.max(0, Math.min(1, 1 - r.top / innerHeight)));
      g.uniform4f(u.uLay, A * 0.5, 0.5, size, 0); g.uniform1f(u.uCut, 1);
      g.uniform3fv(u.uBg, T.bg); g.uniform3fv(u.uOil, T.oil); g.uniform3fv(u.uKey, T.key); g.uniform3fv(u.uRim, T.rim); g.uniform3fv(u.uWarm, T.warm);
      g.uniform1f(u.uLight, T.light); g.uniform1f(u.uAmber, T.amber);
      g.clearColor(0, 0, 0, 0); g.clear(g.COLOR_BUFFER_BIT); g.drawArrays(g.TRIANGLES, 0, 3);
    };
    const fit = () => {
      const r = el.getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, 2) * 0.8;
      const w = Math.max(2, Math.round(r.width * d)), h = Math.max(2, Math.round(r.height * d));
      if (c.width !== w || c.height !== h) { c.width = w; c.height = h; g.viewport(0, 0, w, h); }
      draw(performance.now());
    };
    const loop = now => { if (!on) { id = 0; return; } id = requestAnimationFrame(loop); if (document.hidden || now - last < 33) return; last = now; draw(now); };
    new IntersectionObserver(es => { on = es[0].isIntersecting && !reduce.matches; if (es[0].isIntersecting) draw(performance.now()); if (on && !id) id = requestAnimationFrame(loop); }, { rootMargin: '80px' }).observe(el);
    new ResizeObserver(fit).observe(el);
    c.addEventListener('webglcontextlost', e => { e.preventDefault(); on = false; });
    blots.push(() => draw(performance.now()));
  }
  document.querySelectorAll('.blot').forEach(blot);

  /* ---------- сказка: по маршруту слева плывёт танкер. Маршрут петляет от буйка к буйку (буёк = глава),
     пройденная часть закрашена, впереди пунктир. При прокрутке вверх танкер разворачивается ---------- */
  const story = document.querySelector('.story'), route = story && story.querySelector('.route');
  const mainEl = document.querySelector('main'), lastEl = document.querySelector('#method') || mainEl;
  let R = null, lastY = scrollY, dir = 1, wolfy = null;
  function layRoute() {
    if (!route) return;
    const svg = route.querySelector('.rt'), w = route.offsetWidth, hs = story.offsetHeight, cx = w / 2;
    if (!w || !hs) return;
    // после сказки маршрут уходит в поле слева от графика и тянется до конца страницы
    const sr = story.getBoundingClientRect(), rr = route.getBoundingClientRect(), lr = lastEl.getBoundingClientRect();
    const h = Math.max(hs, Math.round(lr.bottom - sr.top - 10));
    // в поле у графика волк чуть мельче (класс tail), чтобы не заходить на карточки
    const wf = route.querySelector('.wolf'), xt = cx + (Math.max((wf ? wf.offsetWidth * 0.72 : 28) / 2 + 1, sr.left / 2) - (rr.left + cx));
    route.style.height = h + 'px';
    svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
    const chs = [...story.querySelectorAll('.ch')];
    // буёк стоит на уровне первой строки текста главы; offsetTop не учитывает сдвиг из анимации появления
    const topIn = el => { let y = 0; while (el && el !== story) { y += el.offsetTop; el = el.offsetParent; } return y; };
    const nodes = chs.map(c => { const f = c.querySelector('.fable'); return topIn(f) + Math.min(30, f.offsetHeight / 2); });
    const n = nodes.length, y0 = Math.max(0, nodes[0] - 90), y1 = h - 4, A = w * 0.36, stops = [y0, ...nodes];
    const ta = nodes[n - 1] + 60, tb = Math.max(ta + 80, hs);
    const ease = t => t * t * (3 - 2 * t);
    // между соседними буйками маршрут делает один изгиб, по очереди влево и вправо
    const X = y => {
      if (y <= nodes[0]) return cx;
      for (let i = 1; i < stops.length - 1; i++) {
        const a = stops[i], b = stops[i + 1];
        if (y <= b) return cx + (i % 2 ? A : -A) * Math.sin(Math.PI * (y - a) / (b - a));
      }
      if (y <= ta) return cx;
      if (y <= tb) return cx + (xt - cx) * ease((y - ta) / (tb - ta));
      return xt;
    };
    let d = '';
    for (let y = y0; y <= Math.min(y1, tb + 6); y += 6) d += (d ? 'L' : 'M') + X(y).toFixed(1) + ',' + y.toFixed(1);
    d += 'L' + X(y1).toFixed(1) + ',' + y1;
    svg.querySelector('.rt-plan').setAttribute('d', d);
    svg.querySelector('.rt-done').setAttribute('d', d);
    svg.querySelector('.rt-buoys').innerHTML = nodes.map(y => `<circle cx="${cx}" cy="${y.toFixed(1)}" r="5.5"/>`).join('');
    // узкий пролив — у третьей главы, где волки перегородили дорогу к морю
    if (nodes[2] != null) route.style.setProperty('--sy3', nodes[2] + 'px');
    R = { X, y0, y1, nodes, chs, buoys: [...svg.querySelectorAll('.rt-buoys circle')], clip: svg.querySelector('.rtc'),
          ship: route.querySelector('.ship'), turn: route.querySelector('.ship-r'), wolf: route.querySelector('.wolf'), tb };
  }
  // у третьей главы танкер взрывается: вспышка, кольцо и брызги нефти, дальше по маршруту бежит волк
  function boom(x, y) {
    // при «уменьшить движение» взрыв всё равно виден: звезда просто появляется и гаснет, без искр
    const b = document.createElement('div'); b.className = reduce.matches ? 'boom calm' : 'boom'; b.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
    // взрыв как 💥: неровная звезда в три слоя (оранжевый, золотой, светлая середина) и искры
    const st = '0.0,-47.0 5.9,-20.1 21.6,-33.7 18.9,-16.4 44.6,-20.4 18.8,-2.7 37.6,5.4 21.8,10.0 34.8,30.1 11.9,18.5 12.1,41.3 -0.0,20.0 -14.1,48.0 -14.1,21.9 -29.5,25.5 -19.1,8.7 -44.5,6.4 -22.8,-3.3 -43.7,-19.9 -14.4,-12.4 -22.2,-34.5 -6.8,-23.0';
    let h = `<svg viewBox="-50 -50 100 100"><polygon class="b1" points="${st}"/><polygon class="b2" points="${st}" transform="scale(.66) rotate(8)"/><polygon class="b3" points="${st}" transform="scale(.34) rotate(-6)"/></svg>`;
    for (let i = 0; i < 12; i++) {
      const a = Math.random() * 2 * Math.PI, r = 46 + Math.random() * 50;
      h += `<u style="--dx:${(Math.cos(a) * r).toFixed(1)}px;--dy:${(Math.sin(a) * r - 8).toFixed(1)}px;--d:${(Math.random() * 0.1).toFixed(2)}s"></u>`;
    }
    b.innerHTML = h; route.appendChild(b); setTimeout(() => b.remove(), 1600);
  }
  function sail() {
    if (!R) return;
    // в самом низу страницы волк догоняет конец маршрута
    const rest = document.documentElement.scrollHeight - innerHeight - scrollY;
    const push = (innerHeight * 0.45 - 40) * Math.max(0, Math.min(1, 1 - rest / innerHeight));
    const a = innerHeight * 0.55 + push - story.getBoundingClientRect().top, y = Math.max(R.y0, Math.min(R.y1, a));
    const x = R.X(y), k = (R.X(Math.min(R.y1, y + 4)) - R.X(Math.max(R.y0, y - 4))) / 8;
    R.clip.setAttribute('height', y.toFixed(1));
    const tr = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
    R.ship.style.transform = tr;
    if (R.wolf) R.wolf.style.transform = tr;
    route.classList.toggle('tail', y > R.tb - 40);
    // нос смотрит по ходу движения: вниз по маршруту или, если листают вверх, назад
    R.turn.style.transform = `rotate(${(-Math.atan(k) * 180 / Math.PI + (dir < 0 ? 180 : 0)).toFixed(1)}deg)`;
    R.buoys.forEach((c, i) => c.classList.toggle('on', a >= R.nodes[i] - 2));
    R.chs.forEach((c, i) => c.classList.toggle('on', a >= R.nodes[i] - 2));
    const w = R.nodes[2] != null && a >= R.nodes[2] - 2;
    if (w !== wolfy) {
      if (wolfy === false && w) boom(R.X(R.nodes[2]), R.nodes[2]);
      wolfy = w; route.classList.toggle('wolfy', w);
    }
  }
  if (route) {
    layRoute();
    const re = () => { layRoute(); sail(); };
    new ResizeObserver(re).observe(story);
    if (mainEl) new ResizeObserver(re).observe(mainEl);
    addEventListener('resize', re);
    document.fonts && document.fonts.ready.then(re);
  }

  /* ---------- прокрутка: навигация компактнее, блики и переливы смещаются ---------- */
  const nav = $('nav');
  let ticking = false;
  function onScroll() {
    if (ticking) return; ticking = true;
    requestAnimationFrame(() => {
      ticking = false;
      const y = scrollY;
      if (nav) nav.classList.toggle('compact', y > 40);
      root.style.setProperty('--sy', Math.min(3, y / innerHeight).toFixed(3));
      if (Math.abs(y - lastY) > 2) { dir = y > lastY ? 1 : -1; lastY = y; }
      sail();
      if (reduce.matches && gl) frame(performance.now(), true);
    });
  }
  addEventListener('scroll', onScroll, { passive: true }); onScroll();

  /* ---------- стекло отвечает на курсор: блик и яркость контура ---------- */
  document.addEventListener('pointermove', e => {
    const g = e.target.closest && e.target.closest('.glass');
    if (!g) return;
    const r = g.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
    g.style.setProperty('--mx', (x * 100).toFixed(1) + '%');
    g.style.setProperty('--my', (y * 100 - 30).toFixed(1) + '%');
    g.style.setProperty('--rim-a', (Math.atan2(y - 0.5, x - 0.5) * 180 / Math.PI + 90).toFixed(0) + 'deg');
  }, { passive: true });

  /* ---------- сегменты (периоды графика, вкладки разделов): подложка переезжает под выбранную кнопку ---------- */
  for (const seg of document.querySelectorAll('.seg')) {
    let thumb = seg.querySelector('.thumb');
    if (!thumb) { thumb = document.createElement('span'); thumb.className = 'thumb'; thumb.setAttribute('aria-hidden', 'true'); seg.prepend(thumb); }
    const place = () => {
      const b = seg.querySelector('button[aria-pressed=true],button[aria-selected=true]');
      if (!b || !b.offsetWidth) { thumb.style.opacity = '0'; return; }
      thumb.style.left = b.offsetLeft + 'px'; thumb.style.width = b.offsetWidth + 'px'; thumb.style.opacity = '1';
    };
    new MutationObserver(place).observe(seg, { attributes: true, subtree: true, attributeFilter: ['aria-pressed', 'aria-selected'] });
    addEventListener('resize', place); document.fonts && document.fonts.ready.then(place); place();
  }

  /* ---------- реплей: большая кнопка на первом экране управляет той же кнопкой у графика ---------- */
  const play = $('play'), cta = $('cta');
  function sync() {
    const on = /Пауза/.test(play.textContent), more = /Дальше/.test(play.textContent);
    document.body.classList.toggle('rp', on);
    if (cta) cta.querySelector('.ct').textContent = on ? 'Пауза' : more ? 'Смотреть дальше' : 'Реплей с Трампом';
  }
  if (play) { new MutationObserver(sync).observe(play, { childList: true, characterData: true, subtree: true }); sync(); }
  if (cta) cta.addEventListener('click', () => {
    const was = /Пауза/.test(play.textContent);
    play.click();
    if (!was) $('chart').scrollIntoView({ behavior: reduce.matches ? 'auto' : 'smooth', block: 'start' });
  });

  /* ---------- разделы (lab.html): карточки, которые строит tabs.js, получают то же стекло ---------- */
  if ($('tabs')) {
    const CARDS = '#v-air>section:first-child,#bub,#tv,.ov,.ovx,.ovb,.rk>div,.game,.cloud,.cal,.hero,.site-about .card';
    let q = 0;
    const tag = () => { q = 0; for (const e of document.querySelectorAll(CARDS)) if (!e.classList.contains('glass')) e.classList.add('glass'); };
    new MutationObserver(() => { if (!q) q = requestAnimationFrame(tag); }).observe(document.body, { childList: true, subtree: true });
    tag();
  }

  /* ---------- блоки плавно появляются ---------- */
  const rv = document.querySelectorAll('[data-reveal]');
  if ('IntersectionObserver' in window && !reduce.matches) {
    const io = new IntersectionObserver(es => { for (const e of es) if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }, { rootMargin: '0px 0px -8% 0px' });
    rv.forEach(e => io.observe(e));
  } else rv.forEach(e => e.classList.add('in'));

  setTheme(theme, false);
})();
