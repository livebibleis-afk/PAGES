/* Escarabajo con series de Fourier.
   Misma matemática que crear_contorno_escarabajo + np.fft.fft:
   curva de 2000 puntos, DFT normalizada, coeficientes ordenados por
   magnitud y reconstrucción z(t) = Σ c_k exp(i ω_k t), t en [0, 2π). */
(function () {
  "use strict";

  var N_LIST = [2, 8, 32, 128, 512, 2048];
  var NUM = 2000;
  var FRAMES = 110;
  var FRAME_MS = 30;
  var TWO_PI = Math.PI * 2;

  function crearContornoEscarabajo(num) {
    var x = new Float64Array(num);
    var y = new Float64Array(num);
    var theta = new Float64Array(num);
    var i, th, s, c;
    for (i = 0; i < num; i++) {
      th = (i * TWO_PI) / num;
      theta[i] = th;
      s = Math.sin(th);
      c = Math.cos(th);
      x[i] = 0.9 * s * (0.85 + 0.3 * c);
      y[i] = 1.35 * c;
    }
    var derecha = [1.1, 1.57, 2.04];
    var izquierda = [-1.1, -1.57, -2.04];
    var antenas = [0.25, -0.25];
    for (i = 0; i < num; i++) {
      th = theta[i];
      var j, d, g;
      for (j = 0; j < 3; j++) {
        d = envolver(th - derecha[j]);
        x[i] += 0.55 * Math.exp(-((d / 0.1) * (d / 0.1)));
        d = envolver(th - izquierda[j]);
        x[i] -= 0.55 * Math.exp(-((d / 0.1) * (d / 0.1)));
      }
      for (j = 0; j < 2; j++) {
        d = envolver(th - antenas[j]);
        g = Math.exp(-((d / 0.07) * (d / 0.07)));
        y[i] += 0.25 * g;
        x[i] += (antenas[j] > 0 ? 1 : -1) * 0.18 * g;
      }
    }
    return { x: x, y: y, theta: theta };
  }

  /* (delta + π) mod 2π − π, igual que en el guion de Python. */
  function envolver(delta) {
    var a = delta + Math.PI;
    a = a % TWO_PI;
    if (a < 0) a += TWO_PI;
    return a - Math.PI;
  }

  function dft(x, y) {
    var n = x.length;
    var re = new Float64Array(n);
    var im = new Float64Array(n);
    var k, t, ang, c, s, xr, yi;
    var paso = -TWO_PI / n;
    for (k = 0; k < n; k++) {
      var sumRe = 0;
      var sumIm = 0;
      var base = paso * k;
      for (t = 0; t < n; t++) {
        ang = base * t;
        c = Math.cos(ang);
        s = Math.sin(ang);
        xr = x[t];
        yi = y[t];
        sumRe += xr * c - yi * s;
        sumIm += xr * s + yi * c;
      }
      re[k] = sumRe / n;
      im[k] = sumIm / n;
    }
    return { re: re, im: im };
  }

  /* np.fft.fftfreq(n, d=1/n) → 0, 1, …, n/2−1, −n/2, …, −1 */
  function fftfreq(n) {
    var f = new Float64Array(n);
    var mitad = n >> 1;
    var k;
    for (k = 0; k < mitad; k++) f[k] = k;
    for (k = mitad; k < n; k++) f[k] = k - n;
    return f;
  }

  function ordenarPorMagnitud(re, im) {
    var n = re.length;
    var mag = new Float64Array(n);
    var idx = new Array(n);
    var i;
    for (i = 0; i < n; i++) {
      mag[i] = Math.hypot(re[i], im[i]);
      idx[i] = i;
    }
    idx.sort(function (a, b) {
      var d = mag[b] - mag[a];
      return d !== 0 ? d : a - b;
    });
    var sRe = new Float64Array(n);
    var sIm = new Float64Array(n);
    var sMag = new Float64Array(n);
    var freq0 = fftfreq(n);
    var sFreq = new Float64Array(n);
    for (i = 0; i < n; i++) {
      var k = idx[i];
      sRe[i] = re[k];
      sIm[i] = im[k];
      sMag[i] = mag[k];
      sFreq[i] = freq0[k];
    }
    return { re: sRe, im: sIm, mag: sMag, freq: sFreq };
  }

  function preparar() {
    var contorno = crearContornoEscarabajo(NUM);
    var crudo = dft(contorno.x, contorno.y);
    var serie = ordenarPorMagnitud(crudo.re, crudo.im);
    var accRe = new Float64Array(NUM);
    var accIm = new Float64Array(NUM);
    var paths = [];
    var errors = [];
    var termino = 0;
    var e, i, k, ang, c, s, dx, dy, nume, deno, nTerms, reP, imP;

    for (e = 0; e < N_LIST.length; e++) {
      nTerms = N_LIST[e] < NUM ? N_LIST[e] : NUM;
      for (; termino < nTerms; termino++) {
        var fr = serie.freq[termino];
        var cr = serie.re[termino];
        var ci = serie.im[termino];
        for (i = 0; i < NUM; i++) {
          ang = fr * contorno.theta[i];
          c = Math.cos(ang);
          s = Math.sin(ang);
          accRe[i] += cr * c - ci * s;
          accIm[i] += cr * s + ci * c;
        }
      }
      reP = new Float64Array(NUM);
      imP = new Float64Array(NUM);
      nume = 0;
      deno = 0;
      for (i = 0; i < NUM; i++) {
        reP[i] = accRe[i];
        imP[i] = accIm[i];
        dx = contorno.x[i] - accRe[i];
        dy = contorno.y[i] - accIm[i];
        nume += dx * dx + dy * dy;
        deno += contorno.x[i] * contorno.x[i] + contorno.y[i] * contorno.y[i];
      }
      paths.push({ re: reP, im: imP });
      errors.push((nume / deno) * 100);
    }

    return {
      num: NUM,
      x: contorno.x,
      y: contorno.y,
      theta: contorno.theta,
      re: serie.re,
      im: serie.im,
      mag: serie.mag,
      freq: serie.freq,
      NList: N_LIST,
      errors: errors,
      paths: paths
    };
  }

  var api = {
    preparar: preparar,
    NList: N_LIST,
    FRAMES: FRAMES,
    FRAME_MS: FRAME_MS
  };

  if (typeof module === "object" && module.exports) module.exports = api;

  if (typeof document === "undefined") return;

  var canvas = document.getElementById("lienzo");
  var ctx = canvas.getContext("2d", { alpha: false }) || canvas.getContext("2d");
  var playBtn = document.getElementById("play");
  var velInput = document.getElementById("vel");
  var velVal = document.getElementById("vel-val");
  var nVal = document.getElementById("nVal");
  var errVal = document.getElementById("errVal");
  var meta = document.getElementById("meta");
  var botones = document.querySelectorAll("[data-stage]");

  var modelo = null;
  var etapa = 0;
  var progreso = 0;
  var velocidad = 1;
  var reproduciendo = true;
  var ultimo = 0;
  var raf = 0;
  var etapaMostrada = -1;
  var cssW = 0;
  var cssH = 0;
  var escala = 1;
  var ox = 0;
  var oy = 0;

  function X(x) { return ox + x * escala; }
  function Y(y) { return oy - y * escala; }

  function formatoVelocidad(v) {
    var r = Math.round(v * 100) / 100;
    return String(r) + "×";
  }

  function leerConsulta() {
    var q = new URLSearchParams(location.search);
    var n = Number(q.get("n"));
    var idx = N_LIST.indexOf(n);
    if (idx >= 0) etapa = idx;
    if (q.get("p") !== null) {
      var p = Number(q.get("p"));
      if (isFinite(p)) progreso = Math.min(0.999999, Math.max(0, p));
    }
    var reducir = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (q.get("pausa") === "1" || (reducir && q.get("pausa") !== "0")) reproduciendo = false;
  }

  function syncTamano() {
    var dpr = Math.min(window.devicePixelRatio || 1, 3);
    var w = canvas.clientWidth;
    var h = canvas.clientHeight;
    if (h < 2 && w > 0) {
      canvas.style.height = w + "px";
      h = canvas.clientHeight;
    }
    var bw = Math.max(1, Math.round(w * dpr));
    var bh = Math.max(1, Math.round(h * dpr));
    if (canvas.width !== bw || canvas.height !== bh) {
      canvas.width = bw;
      canvas.height = bh;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    cssW = w;
    cssH = h;
    return dpr;
  }

  function grosor(puntos) {
    return Math.max(0.65, puntos * (100 / 72) * (cssW / 800));
  }

  function dibujar(t) {
    syncTamano();
    if (cssW < 2 || cssH < 2) return;

    escala = Math.min(cssW / 4.8, cssH / 4.4);
    ox = cssW / 2;
    oy = cssH / 2;

    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, cssW, cssH);
    ctx.lineJoin = "round";
    ctx.lineCap = "round";

    var x = modelo.x;
    var y = modelo.y;
    var num = modelo.num;
    ctx.beginPath();
    ctx.moveTo(X(x[0]), Y(y[0]));
    for (var i = 1; i < num; i++) ctx.lineTo(X(x[i]), Y(y[i]));
    ctx.closePath();
    ctx.setLineDash([grosor(3.7), grosor(1.6)]);
    ctx.lineWidth = grosor(1);
    ctx.strokeStyle = "#d3d3d3";
    ctx.stroke();
    ctx.setLineDash([]);

    var N = modelo.NList[etapa];
    var nTerminos = N < num ? N : num;
    var maxCirculos = N < 100 ? N : 100;
    var mostrar = N <= 128;
    var cx = 0;
    var cy = 0;
    var k, ang, c, s, vx, vy, nx, ny, radio;

    if (mostrar) {
      var lwCirculo = grosor(0.6);
      var lwRadio = grosor(0.8);
      for (k = 0; k < maxCirculos; k++) {
        ang = modelo.freq[k] * t;
        c = Math.cos(ang);
        s = Math.sin(ang);
        vx = modelo.re[k] * c - modelo.im[k] * s;
        vy = modelo.re[k] * s + modelo.im[k] * c;
        nx = cx + vx;
        ny = cy + vy;
        radio = modelo.mag[k] * escala;
        ctx.beginPath();
        ctx.lineWidth = lwCirculo;
        ctx.strokeStyle = "rgba(128,128,128,0.5)";
        ctx.arc(X(cx), Y(cy), Math.max(radio, 0.01), 0, TWO_PI);
        ctx.stroke();
        ctx.beginPath();
        ctx.lineWidth = lwRadio;
        ctx.strokeStyle = "#000000";
        ctx.moveTo(X(cx), Y(cy));
        ctx.lineTo(X(nx), Y(ny));
        ctx.stroke();
        cx = nx;
        cy = ny;
      }
    }

    var tx = cx;
    var ty = cy;
    if (N > maxCirculos) {
      tx = 0;
      ty = 0;
      for (k = 0; k < nTerminos; k++) {
        ang = modelo.freq[k] * t;
        c = Math.cos(ang);
        s = Math.sin(ang);
        tx += modelo.re[k] * c - modelo.im[k] * s;
        ty += modelo.re[k] * s + modelo.im[k] * c;
      }
    }

    var camino = modelo.paths[etapa];
    var pos = (t / TWO_PI) * num;
    var iMax = Math.floor(pos);
    if (iMax < 0) iMax = 0;
    if (iMax > num - 1) iMax = num - 1;

    ctx.beginPath();
    ctx.moveTo(X(camino.re[0]), Y(camino.im[0]));
    for (i = 1; i <= iMax; i++) ctx.lineTo(X(camino.re[i]), Y(camino.im[i]));
    var ex = X(tx);
    var ey = Y(ty);
    var lx = X(camino.re[iMax]);
    var ly = Y(camino.im[iMax]);
    if ((ex - lx) * (ex - lx) + (ey - ly) * (ey - ly) > 0.04) ctx.lineTo(ex, ey);
    if (iMax > 0) {
      ctx.lineWidth = grosor(1.6);
      ctx.strokeStyle = "#000000";
      ctx.stroke();
    }

    ctx.beginPath();
    ctx.fillStyle = "#000000";
    ctx.arc(ex, ey, Math.max(2, grosor(2.5)), 0, TWO_PI);
    ctx.fill();
  }

  function actualizarTexto() {
    if (!modelo || etapaMostrada === etapa) return;
    etapaMostrada = etapa;
    var N = modelo.NList[etapa];
    var texto = modelo.errors[etapa].toFixed(2);
    nVal.textContent = String(N);
    errVal.textContent = texto;
    meta.dataset.n = String(N);
    meta.dataset.error = texto;
    var b, i;
    for (i = 0; i < botones.length; i++) {
      b = botones[i];
      var activo = Number(b.getAttribute("data-stage")) === etapa;
      b.setAttribute("aria-pressed", activo ? "true" : "false");
    }
  }

  function dibujarFotograma() {
    if (!modelo) return;
    actualizarTexto();
    dibujar(progreso * TWO_PI);
  }

  function bucle(ahora) {
    raf = 0;
    if (!modelo) return;
    if (reproduciendo) {
      var dt = ahora - ultimo;
      if (dt < 0) dt = 0;
      if (dt > 48) dt = 48;
      ultimo = ahora;
      var duracion = (FRAMES * FRAME_MS) / velocidad;
      progreso += dt / duracion;
      while (progreso >= 1) {
        progreso -= 1;
        etapa = (etapa + 1) % N_LIST.length;
      }
    } else {
      ultimo = ahora;
    }
    dibujarFotograma();
    if (reproduciendo) raf = requestAnimationFrame(bucle);
  }

  function arrancarReloj() {
    ultimo = performance.now();
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    dibujarFotograma();
    if (reproduciendo) raf = requestAnimationFrame(bucle);
  }

  function fijarReproduccion(on) {
    reproduciendo = on;
    playBtn.textContent = on ? "Pausar" : "Reproducir";
    playBtn.setAttribute("aria-label", on ? "Pausar la animación" : "Reproducir la animación");
    arrancarReloj();
  }

  function saltar(indice) {
    etapa = indice;
    progreso = 0;
    etapaMostrada = -1;
    arrancarReloj();
  }

  function iniciar() {
    leerConsulta();
    playBtn.textContent = reproduciendo ? "Pausar" : "Reproducir";
    velocidad = Number(velInput.value) || 1;
    velVal.textContent = formatoVelocidad(velocidad);
    setTimeout(function () {
      modelo = preparar();
      document.documentElement.dataset.errores = modelo.errors
        .map(function (e) { return e.toFixed(2); })
        .join(",");
      document.documentElement.dataset.fourier = "listo";
      var estado = document.getElementById("estado");
      var cifras = document.getElementById("cifras");
      if (estado) estado.hidden = true;
      if (cifras) cifras.hidden = false;
      playBtn.disabled = false;
      var i;
      for (i = 0; i < botones.length; i++) botones[i].disabled = false;
      velInput.disabled = false;
      etapaMostrada = -1;
      arrancarReloj();
    }, 0);
  }

  playBtn.addEventListener("click", function () {
    if (!modelo) return;
    fijarReproduccion(!reproduciendo);
  });

  var bi;
  for (bi = 0; bi < botones.length; bi++) {
    botones[bi].addEventListener("click", function (ev) {
      if (!modelo) return;
      saltar(Number(ev.currentTarget.getAttribute("data-stage")));
    });
  }

  velInput.addEventListener("input", function () {
    velocidad = Number(velInput.value) || 1;
    velVal.textContent = formatoVelocidad(velocidad);
    velInput.setAttribute("aria-valuenow", String(velocidad));
    velInput.setAttribute("aria-valuetext", velVal.textContent);
  });

  document.addEventListener("keydown", function (ev) {
    if (ev.key !== " " || !modelo) return;
    var tag = ev.target && ev.target.tagName;
    if (tag === "INPUT" || tag === "BUTTON" || tag === "A") return;
    ev.preventDefault();
    fijarReproduccion(!reproduciendo);
  });

  document.addEventListener("visibilitychange", function () {
    ultimo = performance.now();
  });

  if (typeof ResizeObserver === "function") {
    var ro = new ResizeObserver(function () {
      if (modelo && !reproduciendo) dibujarFotograma();
    });
    ro.observe(canvas);
  } else {
    window.addEventListener("resize", function () {
      if (modelo && !reproduciendo) dibujarFotograma();
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", iniciar);
  } else {
    iniciar();
  }
})();
