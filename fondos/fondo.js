/*!
 * Fondo animado intercambiable — Exel
 * Uso: <script src="https://livebibleis-afk.github.io/PAGES/fondos/fondo.js" defer></script>
 * Opcional en la misma etiqueta:
 *   data-fondo="oceano|selva|andes|ninguno"  fondo por defecto (oceano)
 *   data-oscuro="0.55"                        intensidad del velo oscuro (0 a 0.9)
 *   data-lado="izquierda|derecha"             lado del botón selector (izquierda)
 * Basado en los mundos Jardín Abisal, Selva Tropical y Andes del Perú.
 * Ligero: WebGL de un solo shader, resolución reducida, ~30 fps, se pausa
 * cuando la pestaña no está visible y respeta "reducir movimiento".
 */
(function () {
  'use strict';
  if (window.__fondoExel) return;
  window.__fondoExel = true;

  var script = document.currentScript || (function () {
    var s = document.querySelectorAll('script[src*="fondo.js"]');
    return s[s.length - 1];
  })();
  var cfg = (script && script.dataset) || {};
  var CLAVE = 'fondoExel.tema';
  var CLAVE_PAUSA = 'fondoExel.pausa';
  var TEMAS = [
    { id: 'oceano', emoji: '🌊', nombre: 'Océano', css: 'linear-gradient(180deg,#0b6f8f 0%,#03303f 45%,#02131c 100%)' },
    { id: 'selva', emoji: '🌴', nombre: 'Selva', css: 'linear-gradient(180deg,#1f4a2c 0%,#0b2416 50%,#04120a 100%)' },
    { id: 'andes', emoji: '🏔️', nombre: 'Andes', css: 'linear-gradient(180deg,#1b2a44 0%,#8a5a5a 55%,#ffb55a 75%,#3a2c20 100%)' },
    { id: 'ninguno', emoji: '⏸️', nombre: 'Sin fondo', css: '' }
  ];
  var IDX = { oceano: 0, selva: 1, andes: 2 };
  var oscuro = parseFloat(cfg.oscuro);
  if (!(oscuro >= 0 && oscuro <= 0.9)) oscuro = 0.55;
  var lado = cfg.lado === 'derecha' ? 'right' : 'left';
  var reduceMov = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function leer(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function guardar(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }

  var tema = leer(CLAVE) || cfg.fondo || 'oceano';
  if (!TEMAS.some(function (t) { return t.id === tema; })) tema = 'oceano';
  var pausado = leer(CLAVE_PAUSA);
  pausado = pausado === null ? reduceMov : pausado === '1';

  // ---------- Estilos ----------
  var css = '' +
    'html.fondo-exel-on{background-color:#05080f}' +
    'html.fondo-exel-on body{background-color:transparent!important;background-image:none!important}' +
    '#fondo-exel{position:fixed;inset:0;z-index:-1;pointer-events:none;overflow:hidden;background:#05080f}' +
    '#fondo-exel canvas,#fondo-exel .fe-grad{position:absolute;inset:0;width:100%;height:100%;display:block}' +
    '#fondo-exel .fe-velo{position:absolute;inset:0;background:radial-gradient(120% 90% at 50% 40%,rgba(5,8,15,VEL1) 0%,rgba(5,8,15,VEL2) 100%)}' +
    '#fondo-exel-ui{position:fixed;bottom:calc(16px + env(safe-area-inset-bottom,0px));' + lado + ':16px;z-index:2147483000;font:500 14px/1.2 system-ui,-apple-system,"Segoe UI",Inter,sans-serif;color:#e2e8f0}' +
    '#fondo-exel-ui button{font:inherit;color:inherit;cursor:pointer;-webkit-tap-highlight-color:transparent}' +
    '#fondo-exel-ui .fe-btn{width:46px;height:46px;border-radius:50%;border:1px solid rgba(255,255,255,.18);background:rgba(10,14,26,.72);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);font-size:22px;display:flex;align-items:center;justify-content:center;box-shadow:0 6px 20px rgba(0,0,0,.35)}' +
    '#fondo-exel-ui .fe-menu{position:absolute;bottom:56px;' + lado + ':0;min-width:190px;padding:6px;border-radius:14px;border:1px solid rgba(255,255,255,.14);background:rgba(10,14,26,.9);backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);box-shadow:0 12px 30px rgba(0,0,0,.45);display:none}' +
    '#fondo-exel-ui.abierto .fe-menu{display:block}' +
    '#fondo-exel-ui .fe-tit{padding:6px 10px 4px;font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:#94a3b8}' +
    '#fondo-exel-ui .fe-op{display:flex;align-items:center;gap:10px;width:100%;padding:10px;border:0;border-radius:10px;background:transparent;text-align:left}' +
    '#fondo-exel-ui .fe-op:hover,#fondo-exel-ui .fe-op:focus-visible{background:rgba(255,255,255,.08);outline:none}' +
    '#fondo-exel-ui .fe-op[aria-checked="true"]{background:rgba(99,102,241,.25)}' +
    '#fondo-exel-ui .fe-sep{height:1px;margin:4px 6px;background:rgba(255,255,255,.1)}';
  css = css.replace('VEL1', (oscuro * 0.85).toFixed(2)).replace('VEL2', Math.min(0.95, oscuro + 0.2).toFixed(2));

  // ---------- Shader ----------
  var VS = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
  var FS = [
    'precision mediump float;',
    'uniform vec2 R;uniform float T;uniform int M;',
    'float h1(float n){return fract(sin(n)*43758.5453);}',
    'float h2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}',
    'float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);',
    ' return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}',
    'float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<4;i++){v+=a*ns(p);p*=2.03;a*=.5;}return v;}',
    // ---------- OCÉANO ----------
    'vec3 oceano(vec2 uv,vec2 p){',
    ' float ax=R.x/R.y*.5;',
    ' vec3 c=mix(vec3(.004,.05,.08),vec3(.04,.42,.56),pow(uv.y,1.4));',
    ' c+=vec3(.2,.6,.7)*exp(-length(p-vec2(0.,1.15))*1.6)*.5;',
    ' float ry=0.;for(int i=0;i<6;i++){float fi=float(i);',
    '  float x=p.x-(1.-uv.y)*(.18+.12*h1(fi*2.))*(h1(fi)>.5?1.:-1.)+.08*sin(T*.11+fi*2.1);',
    '  float w=.03+.05*h1(fi*3.);float cx=(h1(fi*5.)-.5)*2.*ax;',
    '  ry+=smoothstep(w,0.,abs(x-cx))*(.5+.5*sin(T*.3+fi*4.));}',
    ' c+=vec3(.35,.8,.9)*ry*.22*smoothstep(.1,1.,uv.y);',
    ' vec2 q=p*4.;q+=vec2(fbm(q+T*.12),fbm(q-T*.1))*1.5;',
    ' float ca=pow(1.-abs(sin(q.x*2.1+q.y*1.2)),10.)+pow(1.-abs(sin(q.y*2.3-q.x*.9)),10.);',
    ' c+=vec3(.4,.95,1.)*ca*.045*smoothstep(.55,1.,uv.y);',
    ' float fl=.13+.07*fbm(vec2(p.x*2.5,3.));',
    ' for(int L=0;L<2;L++){float fL=float(L);',
    '  for(int i=0;i<8;i++){float fi=float(i)+fL*10.;float x0=(h1(fi*3.1)-.5)*2.*ax;',
    '   float base=fl-.03+fL*-.04;float top=base+.28+.38*h1(fi*7.3)-fL*.1;float yy=uv.y;float t=clamp((yy-base)/(top-base),0.,1.);',
    '   float sw=sin(yy*6.+T*(.7+.3*h1(fi))+fi)*.05*t+sin(T*.4+fi)*.03*t;',
    '   float leaf=.5+.5*sin(yy*55.+fi);float w=(.010+.008*leaf)*(1.-.5*t)*(1.+fL*.6);',
    '   float m=smoothstep(w,w*.3,abs(p.x-x0-sw))*step(yy,top)*step(base,yy);',
    '   vec3 kc=mix(vec3(.08,.45,.32),vec3(.25,.85,.6),h1(fi*1.7)*.6+.3*t);kc=mix(kc,vec3(.02,.12,.1),fL*.5);',
    '   c=mix(c,kc,m*(.75+.2*fL));}}',
    ' c=mix(c,mix(vec3(.05,.13,.13),vec3(.18,.26,.22),fbm(p*20.)),smoothstep(fl+.008,fl-.008,uv.y));',
    ' for(int i=0;i<8;i++){float fi=float(i);float sp=.025+.035*h1(fi*5.);float dir=h1(fi*9.)>.5?1.:-1.;',
    '  float W=ax+.3;float x=mod(T*sp*dir+h1(fi*2.)*4.,2.*W)-W;float y=.3+.45*h1(fi*4.)+.03*sin(T*.6+fi);',
    '  vec2 d=p-vec2(x,y);d.x*=dir;d/=.7+.8*h1(fi*6.);d.y+=.006*sin(T*6.+d.x*80.);',
    '  float body=length(d*vec2(1.,2.4))-.03;',
    '  vec2 e=d+vec2(.038,0.);float tail=max(abs(e.y)-(-e.x)*.9,max(e.x,-e.x-.022));',
    '  float f=smoothstep(.003,0.,min(body,tail));',
    '  c=mix(c,mix(vec3(.02,.12,.18),vec3(.95,.6,.3),.15*step(.6,h1(fi*11.))),f*.8);}',
    ' vec2 g=vec2(p.x*11.,uv.y*6.-T*.22);vec2 id=floor(g);vec2 f=fract(g)-.5;',
    ' f.x+=.15*sin(T*2.+id.y*3.+id.x);float bh=h2(id);float br=.06+.07*h2(id+3.);float dl=length(f);',
    ' float bub=(smoothstep(.025,0.,abs(dl-br))*.5+smoothstep(br,0.,dl)*.12+smoothstep(.03,0.,length(f-vec2(-br*.35,br*.35)))*.5)*step(.9,bh);',
    ' c+=vec3(.7,.95,1.)*bub*.6;',
    ' return c;}',
    // ---------- SELVA ----------
    'vec3 selva(vec2 uv,vec2 p){',
    ' float ax=R.x/R.y*.5;',
    ' vec3 c=mix(vec3(.03,.1,.05),vec3(.36,.56,.34),pow(uv.y,1.3));',
    ' c+=vec3(.5,.6,.3)*exp(-length(p-vec2(-.2,1.1))*1.8)*.45;',
    ' float lg=step(.75,h1(floor(T/7.)*1.37))*exp(-fract(T/7.)*7.*5.)*(.7+.3*sin(T*45.));',
    ' for(int k=0;k<3;k++){float fk=float(k);float n=(2.2+fk*1.1)/ax;',
    '  float x=p.x*n+fk*7.3+T*.01*(fk+1.);float id=floor(x);float fx=fract(x)-.5;',
    '  float on=step(.3,h1(id+fk*11.));float w=(.06+.1*h1(id*3.+fk))*on*(1.+.25*fk);',
    '  float lean=(h1(id*7.+fk)-.5)*.25;fx+=(h1(id*5.)-.5)*.5-lean*(uv.y-.5)*n*.3;',
    '  float tr=smoothstep(w,w*.5,abs(fx))*smoothstep(.95-fk*.1,.55,uv.y);',
    '  float lv=fbm(vec2(p.x*(3.+fk*2.)+fk*4.,p.y*(4.+fk)+fk*9.)+vec2(sin(T*.3+fk)*.05,0.));',
    '  float cn=smoothstep(.5,.62,lv+(uv.y-(.78-fk*.06))*1.4);',
    '  vec3 tc=mix(vec3(.2,.34,.24),vec3(.03,.08,.04),fk/2.);',
    '  vec3 lc=mix(vec3(.22,.45,.22),vec3(.05,.17,.06),fk/2.)*(.7+.6*lv);',
    '  c=mix(c,tc*(.8+.4*fbm(vec2(fx*8.,uv.y*30.))),tr*(.6+.2*fk));',
    '  c=mix(c,lc,cn*(.75+.1*fk));',
    '  c=mix(c,vec3(.45,.62,.5),smoothstep(.45,.0,abs(uv.y-.3))*(.12-.04*fk)*fbm(vec2(p.x*2.+T*.03,fk)));}',
    ' float sh=0.;for(int i=0;i<4;i++){float fi=float(i);float x=p.x+(1.-uv.y)*.35-(h1(fi)-.5)*1.6*ax;',
    '  sh+=smoothstep(.06+.04*h1(fi*2.),0.,abs(x))*(.6+.4*sin(T*.25+fi*3.));}',
    ' c+=vec3(.7,.85,.45)*sh*.12*uv.y;',
    ' for(int i=0;i<7;i++){float fi=float(i);float x0=(h1(fi*4.7)-.5)*2.*ax;float L=.25+.4*h1(fi);',
    '  float sw=sin(T*.5+fi)*.04*(1.-uv.y);float m=smoothstep(.005,.0,abs(p.x-x0-sw))*step(1.-L,uv.y);',
    '  c=mix(c,vec3(.06,.16,.07),m*.85);}',
    ' float fe=.06+.08*fbm(vec2(p.x*4.,2.))+.07*pow(abs(sin(p.x*45.+3.*fbm(vec2(p.x*3.,5.))+.15*sin(T*.7))),4.);',
    ' c=mix(c,mix(vec3(.02,.06,.02),vec3(.1,.26,.08),smoothstep(fe-.08,fe,uv.y)),smoothstep(fe+.004,fe-.004,uv.y));',
    ' for(int i=0;i<5;i++){float fi=float(i);float W=ax+.2;',
    '  vec2 pos=vec2(mod(T*(.04+.03*h1(fi))+h1(fi*3.)*3.,2.*W)-W,.25+.4*h1(fi*7.)+.04*sin(T*1.3+fi*2.));',
    '  vec2 d=p-pos;float wing=abs(sin(T*9.+fi*3.));d.x/=.25+wing*.75;',
    '  float m=smoothstep(.012,.006,length(d*vec2(1.,1.6)));',
    '  vec3 bc=fi<2.?vec3(.95,.2,.15):(fi<4.?vec3(.25,.6,1.):vec3(1.,.8,.2));c=mix(c,bc,m*.9);}',
    ' float r=0.;for(int k=0;k<2;k++){float fk=float(k);vec2 q=vec2(p.x+p.y*.15,p.y)*vec2(45.+fk*35.,2.5+fk);',
    '  q.y+=T*(3.5+fk*2.);vec2 id=floor(q);vec2 f=fract(q);f.y+=h2(id)*.7;',
    '  r+=step(.72,h2(id+fk))*smoothstep(.09,0.,abs(f.x-.5))*smoothstep(.0,.1,f.y)*smoothstep(.6,.25,f.y)*(1.-fk*.4);}',
    ' c+=vec3(.75,.85,.85)*r*.28;',
    ' c+=vec3(.75,.8,.95)*lg*.55*(.4+uv.y);',
    ' return c;}',
    // ---------- ANDES ----------
    'float rnoise(vec2 p){float v=0.,a=.55;for(int i=0;i<4;i++){float n=1.-abs(ns(p)*2.-1.);v+=a*n*n;p*=2.1;a*=.48;}return v;}',
    'vec3 andes(vec2 uv,vec2 p){',
    ' float ax=R.x/R.y*.5;',
    ' vec3 c=mix(vec3(1.,.62,.32),vec3(.85,.5,.48),smoothstep(.3,.55,uv.y));',
    ' c=mix(c,vec3(.11,.17,.3),smoothstep(.5,1.,uv.y));',
    ' vec2 sp=vec2(.3*ax*2.,.5);float sd=length(p-sp);',
    ' c=mix(c,vec3(1.,.93,.75),smoothstep(.055,.045,sd));c+=vec3(1.,.7,.35)*exp(-sd*5.)*.45;',
    ' float cl=fbm(vec2(p.x*1.3+T*.01,p.y*3.5));c=mix(c,mix(vec3(1.,.78,.65),vec3(.55,.42,.55),smoothstep(.6,.9,uv.y)),smoothstep(.55,.85,cl)*smoothstep(.5,.75,uv.y)*.7);',
    ' for(int k=0;k<4;k++){float fk=float(k);float x=p.x+T*.004*(fk+1.)+fk*3.7;',
    '  float base=.4-fk*.1;float amp=.34-fk*.07;',
    '  float hh=base+amp*rnoise(vec2(x*(1.1+fk*.5),fk*5.));',
    '  float m=smoothstep(hh+.0025,hh-.0025,uv.y);',
    '  vec3 rock=k==0?vec3(.58,.52,.62):(k==1?vec3(.42,.34,.38):vec3(.22,.17,.14));',
    '  float sh=fbm(vec2(x*9.,uv.y*6.));rock*=.75+.5*sh;',
    '  float snow=smoothstep(base+amp*.45,base+amp*.65,uv.y)*step(fk,1.5)*smoothstep(.35,.55,sh+.2);',
    '  vec3 col=mix(rock,vec3(1.,.94,.9),snow*.95);',
    '  col=mix(col,vec3(1.,.7,.5),.18*(1.-fk/3.));',
    '  if(k==3){float st=step(.5,fract(uv.y*70.+.5*sin(p.x*5.)));col=mix(vec3(.18,.28,.1),vec3(.26,.38,.14),st)*(.7+.4*sh);}',
    '  c=mix(c,col,m);',
    '  float mist=fbm(vec2(p.x*1.8+T*.02*(fk+1.),fk*7.));',
    '  c=mix(c,vec3(1.,.85,.75),smoothstep(.07,.0,abs(uv.y-base+.01))*smoothstep(.45,.8,mist)*.4*step(fk,1.5));}',
    ' for(int i=0;i<4;i++){float fi=float(i);float a=T*(.05+.03*h1(fi))+fi*1.7;',
    '  vec2 cen=vec2((h1(fi*3.)-.5)*1.4*ax,.6+.18*h1(fi*5.));vec2 pos=cen+vec2(cos(a)*.3,sin(a)*.05);',
    '  vec2 d=p-pos;d/=.8+.6*h1(fi*8.);d.x*=sign(-sin(a))+.0001;float ex=abs(d.x);',
    '  float fl=.01*sin(T*.8+fi);float wy=ex*(.18+fl*10.)-ex*ex*2.5;',
    '  float th=.006*(1.-ex/.075)+.001;float m=smoothstep(th,th*.4,abs(d.y-wy))*step(ex,.075);',
    '  m=max(m,smoothstep(.007,.003,length(d*vec2(.6,1.6))));',
    '  c=mix(c,vec3(.05,.04,.05),m*.9);}',
    ' return c;}',
    'void main(){vec2 uv=gl_FragCoord.xy/R;vec2 p=(gl_FragCoord.xy-.5*vec2(R.x,0.))/R.y;vec3 c;',
    ' if(M==0)c=oceano(uv,p);else if(M==1)c=selva(uv,p);else c=andes(uv,p);',
    ' gl_FragColor=vec4(c,1.);}'
  ].join('\n');

  // ---------- DOM ----------
  var capa, canvas, grad, gl, prog, uR, uT, uM, raf = 0, t0 = 0, tAcum = 0, ultimo = 0, okGL = false, ui, menu, btn;
  var cuadros = 0, FPS = 30, PASO = 1000 / FPS;

  function crearCapa() {
    var st = document.createElement('style');
    st.id = 'fondo-exel-css';
    st.textContent = css;
    document.head.appendChild(st);
    capa = document.createElement('div');
    capa.id = 'fondo-exel';
    capa.setAttribute('aria-hidden', 'true');
    grad = document.createElement('div');
    grad.className = 'fe-grad';
    canvas = document.createElement('canvas');
    var velo = document.createElement('div');
    velo.className = 'fe-velo';
    capa.appendChild(grad);
    capa.appendChild(canvas);
    capa.appendChild(velo);
    document.body.insertBefore(capa, document.body.firstChild);
    initGL();
  }

  function initGL() {
    try {
      gl = canvas.getContext('webgl', { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'low-power', preserveDrawingBuffer: false });
    } catch (e) { gl = null; }
    if (!gl) { canvas.style.display = 'none'; return; }
    function sh(tipo, src) {
      var s = gl.createShader(tipo); gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { console.warn('fondo.js shader:', gl.getShaderInfoLog(s)); return null; }
      return s;
    }
    var v = sh(gl.VERTEX_SHADER, VS), f = sh(gl.FRAGMENT_SHADER, FS);
    if (!v || !f) { canvas.style.display = 'none'; return; }
    prog = gl.createProgram(); gl.attachShader(prog, v); gl.attachShader(prog, f); gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { canvas.style.display = 'none'; return; }
    gl.useProgram(prog);
    var b = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    var loc = gl.getAttribLocation(prog, 'p');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    uR = gl.getUniformLocation(prog, 'R'); uT = gl.getUniformLocation(prog, 'T'); uM = gl.getUniformLocation(prog, 'M');
    canvas.addEventListener('webglcontextlost', function (e) { e.preventDefault(); okGL = false; parar(); canvas.style.display = 'none'; });
    okGL = true;
    medir();
  }

  function medir() {
    if (!okGL) return;
    // Resolución reducida: ~0.5 px de render por px CSS (máx. ~0.75 en pantallas densas), tope de píxeles.
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var esc = Math.min(0.75, 0.5 * dpr);
    var w = Math.max(1, Math.round(window.innerWidth * esc));
    var h = Math.max(1, Math.round(window.innerHeight * esc));
    var max = 520000;
    if (w * h > max) { var k = Math.sqrt(max / (w * h)); w = Math.round(w * k); h = Math.round(h * k); }
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; gl.viewport(0, 0, w, h); }
  }

  function dibujar() {
    if (!okGL || tema === 'ninguno') return;
    gl.uniform2f(uR, canvas.width, canvas.height);
    gl.uniform1f(uT, tAcum / 1000 + 20);
    gl.uniform1i(uM, IDX[tema]);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function bucle(ahora) {
    raf = requestAnimationFrame(bucle);
    if (ahora - ultimo < PASO - 2) return;
    var dt = Math.min(ahora - ultimo, 100);
    ultimo = ahora;
    tAcum += dt;
    cuadros++;
    dibujar();
  }
  function arrancar() {
    if (raf || !okGL || pausado || tema === 'ninguno' || document.hidden) return;
    ultimo = performance.now();
    raf = requestAnimationFrame(bucle);
  }
  function parar() { if (raf) cancelAnimationFrame(raf); raf = 0; }

  function aplicar() {
    var on = tema !== 'ninguno';
    document.documentElement.classList.toggle('fondo-exel-on', on);
    capa.style.display = on ? '' : 'none';
    var t = TEMAS.filter(function (x) { return x.id === tema; })[0];
    grad.style.background = t.css;
    if (on) {
      if (!tAcum) tAcum = 4000 + Math.random() * 30000;
      medir(); dibujar();
    }
    parar(); arrancar();
    actualizarUI();
  }

  // ---------- Selector ----------
  function crearUI() {
    ui = document.createElement('div');
    ui.id = 'fondo-exel-ui';
    btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'fe-btn';
    btn.setAttribute('aria-haspopup', 'true');
    btn.setAttribute('aria-expanded', 'false');
    menu = document.createElement('div');
    menu.className = 'fe-menu';
    menu.setAttribute('role', 'menu');
    var tit = document.createElement('div');
    tit.className = 'fe-tit';
    tit.textContent = 'Fondo animado';
    menu.appendChild(tit);
    TEMAS.forEach(function (t) {
      var o = document.createElement('button');
      o.type = 'button'; o.className = 'fe-op'; o.setAttribute('role', 'menuitemradio'); o.dataset.tema = t.id;
      o.textContent = t.emoji + '  ' + t.nombre;
      o.addEventListener('click', function () { tema = t.id; guardar(CLAVE, tema); aplicar(); cerrar(); });
      menu.appendChild(o);
    });
    var sep = document.createElement('div'); sep.className = 'fe-sep'; menu.appendChild(sep);
    var pp = document.createElement('button');
    pp.type = 'button'; pp.className = 'fe-op fe-pp'; pp.setAttribute('role', 'menuitem');
    pp.addEventListener('click', function () { pausado = !pausado; guardar(CLAVE_PAUSA, pausado ? '1' : '0'); parar(); arrancar(); actualizarUI(); cerrar(); });
    menu.appendChild(pp);
    ui.appendChild(menu);
    ui.appendChild(btn);
    btn.addEventListener('click', function (e) { e.stopPropagation(); ui.classList.contains('abierto') ? cerrar() : abrir(); });
    document.addEventListener('click', function (e) { if (!ui.contains(e.target)) cerrar(); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') cerrar(); });
    document.body.appendChild(ui);
  }
  function abrir() { ui.classList.add('abierto'); btn.setAttribute('aria-expanded', 'true'); }
  function cerrar() { ui.classList.remove('abierto'); btn.setAttribute('aria-expanded', 'false'); }
  function actualizarUI() {
    var t = TEMAS.filter(function (x) { return x.id === tema; })[0];
    btn.textContent = t.id === 'ninguno' ? '🎨' : t.emoji;
    btn.title = 'Cambiar fondo (actual: ' + t.nombre + ')';
    btn.setAttribute('aria-label', btn.title);
    Array.prototype.forEach.call(menu.querySelectorAll('[data-tema]'), function (o) {
      o.setAttribute('aria-checked', o.dataset.tema === tema ? 'true' : 'false');
    });
    var pp = menu.querySelector('.fe-pp');
    pp.textContent = pausado ? '▶️  Animar' : '⏯️  Pausar animación';
    pp.style.display = tema === 'ninguno' || !okGL ? 'none' : '';
  }

  function iniciar() {
    crearCapa();
    crearUI();
    aplicar();
    var to;
    window.addEventListener('resize', function () { clearTimeout(to); to = setTimeout(function () { medir(); dibujar(); }, 150); });
    document.addEventListener('visibilitychange', function () { document.hidden ? parar() : arrancar(); });
    window.FondoExel = {
      poner: function (id) { if (IDX[id] !== undefined || id === 'ninguno') { tema = id; guardar(CLAVE, id); aplicar(); } },
      pausar: function (v) { pausado = v !== false; parar(); arrancar(); actualizarUI(); },
      tema: function () { return tema; },
      cuadros: function () { return cuadros; }
    };
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar);
  else iniciar();
})();
