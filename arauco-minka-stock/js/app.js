/* Obra Arauco Minka – Stock · sin framework, sin build. */
(function () {
  'use strict';

  var LS_DATA = 'arauco.data.v1';
  var LS_PEND = 'arauco.pending.v1';
  var LS_CFG = 'arauco.cfg.v1';
  var TZ = 'America/Lima';

  /* Datos iniciales (copia de la nota de Notion del 07/12/2026) para que la página funcione sin conexión. */
  var DEFAULT_DATA = {
    stock: [
      { material: 'Piedra', cantidad: 21, unidad: 'bolsas', detalle: '9+3+4+2+3', actualizado: '07/12/2026 08:50' },
      { material: 'Arena gruesa', cantidad: 64, unidad: 'bolsas', detalle: '31+30+19\u221212\u22122\u22122', actualizado: '07/12/2026 08:50' },
      { material: 'Arena fina', cantidad: 40, unidad: 'bolsas', detalle: '24+16 (pasadas de arena gruesa)', actualizado: '07/12/2026 08:50' },
      { material: 'Cemento Sol', cantidad: 15, unidad: '', detalle: '', actualizado: '07/12/2026 08:50' },
      { material: 'Cemento APU', cantidad: 6, unidad: 'und', detalle: '', actualizado: '07/12/2026 08:50' },
      { material: 'Ladrillo', cantidad: 42, unidad: 'und', detalle: '(8\u00d74)+10', actualizado: '07/12/2026 08:50' }
    ],
    faltantes: [
      { tipo: 'Material', item: 'Clavos de 3"', cantidad: '2 kg', nota: '', comprado: false },
      { tipo: 'Material', item: 'Ladrillo', cantidad: '', nota: 'C\u00edrculo del centro y lado derecho de asientos; cantidad pendiente por sacar', comprado: false },
      { tipo: 'Herramienta', item: 'Rastrillo', cantidad: '', nota: '', comprado: false },
      { tipo: 'Herramienta', item: 'Disco de corte grande de 7"', cantidad: '', nota: '', comprado: false },
      { tipo: 'Herramienta', item: 'Disco para fierro de 4"', cantidad: '', nota: '', comprado: false }
    ]
  };

  /* ---------------- utilidades ---------------- */
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function norm(s) { return String(s || '').trim().toLowerCase(); }

  function limaParts(d) {
    d = d || new Date();
    var f = new Intl.DateTimeFormat('es-PE', { timeZone: TZ, day: '2-digit', month: '2-digit', year: 'numeric',
      hour: '2-digit', minute: '2-digit', hour12: false });
    var o = {};
    f.formatToParts(d).forEach(function (p) { o[p.type] = p.value; });
    if (o.hour === '24') o.hour = '00';
    return { fecha: o.day + '/' + o.month + '/' + o.year, hora: o.hour + ':' + o.minute };
  }

  function fmtQty(n) {
    var x = Number(n);
    if (!isFinite(x)) return String(n);
    return (Math.round(x * 100) / 100).toLocaleString('es-PE', { maximumFractionDigits: 2 });
  }
  function clean(s) { return String(s || '').replace(/[*_~`]/g, '').replace(/\s+/g, ' ').trim(); }

  /* ---------------- texto para WhatsApp ---------------- */
  /* *negrita* para títulos, una línea por ítem con •, fecha dd/mm/aaaa hora Lima. */
  function buildWhatsAppText(data, when) {
    var t = limaParts(when);
    var L = [];
    L.push('\uD83E\uDDF1 *OBRA ARAUCO MINKA \u2013 STOCK*');
    L.push('\uD83D\uDCC5 ' + t.fecha + ' \u00B7 ' + t.hora);
    L.push('');
    function falt(tipo, titulo) {
      var items = data.faltantes.filter(function (f) { return f.tipo === tipo && !f.comprado; });
      L.push(titulo);
      if (!items.length) L.push('\u2022 Nada pendiente \u2705');
      items.forEach(function (f) {
        var s = '\u2022 ' + clean(f.item);
        if (f.cantidad) s += ' (' + clean(f.cantidad) + ')';
        if (f.nota) s += ' \u2013 ' + clean(f.nota);
        L.push(s);
      });
      L.push('');
    }
    falt('Material', '\uD83D\uDED2 *FALTAN \u2013 MATERIALES*');
    falt('Herramienta', '\uD83D\uDEE0\uFE0F *FALTAN \u2013 HERRAMIENTAS*');
    L.push('\uD83D\uDCE6 *STOCK*');
    if (!data.stock.length) L.push('\u2022 Sin datos');
    data.stock.forEach(function (s) {
      L.push('\u2022 ' + clean(s.material) + ': ' + fmtQty(s.cantidad) + (s.unidad ? ' ' + clean(s.unidad) : ''));
    });
    return L.join('\n');
  }

  /* ---------------- operaciones (se aplican en local y se envían a la hoja) ---------------- */
  function applyOp(d, op) {
    var i, s, f;
    if (op.action === 'adjust') {
      for (i = 0; i < d.stock.length; i++) if (norm(d.stock[i].material) === norm(op.material)) { s = d.stock[i]; break; }
      var t = limaParts();
      if (!s) {
        d.stock.push({ material: op.material, cantidad: op.delta, unidad: op.unidad || '', detalle: String(op.delta), actualizado: t.fecha + ' ' + t.hora });
      } else {
        var cur = Number(s.cantidad) || 0;
        s.detalle = (s.detalle || String(cur)) + (op.delta > 0 ? '+' : '\u2212') + Math.abs(op.delta);
        s.cantidad = cur + op.delta;
        s.actualizado = t.fecha + ' ' + t.hora;
      }
    } else if (op.action === 'set') {
      for (i = 0; i < d.stock.length; i++) if (norm(d.stock[i].material) === norm(op.material)) { s = d.stock[i]; break; }
      if (s) { s.detalle = 'Ajuste manual: ' + s.cantidad + ' \u2192 ' + op.cantidad; s.cantidad = op.cantidad; var t2 = limaParts(); s.actualizado = t2.fecha + ' ' + t2.hora; }
    } else if (op.action === 'addFaltante') {
      var dup = d.faltantes.some(function (x) { return x.tipo === op.tipo && norm(x.item) === norm(op.item) && !x.comprado; });
      if (!dup) d.faltantes.push({ tipo: op.tipo, item: op.item, cantidad: op.cantidad || '', nota: op.nota || '', comprado: false });
    } else if (op.action === 'toggle') {
      for (i = 0; i < d.faltantes.length; i++) {
        f = d.faltantes[i];
        if (norm(f.item) === norm(op.item) && (!op.tipo || f.tipo === op.tipo)) { f.comprado = op.comprado; break; }
      }
    }
    return d;
  }

  /* ---------------- Node: solo exporta funciones puras para pruebas ---------------- */
  if (typeof window === 'undefined') {
    module.exports = { buildWhatsAppText: buildWhatsAppText, applyOp: applyOp, DEFAULT_DATA: DEFAULT_DATA, limaParts: limaParts };
    return;
  }

  /* ---------------- estado ---------------- */
  var cfg = load(LS_CFG, { api: '', key: '' });
  var state = load(LS_DATA, null) || { data: clone(DEFAULT_DATA), syncedAt: null, origen: 'local' };
  var pending = load(LS_PEND, []);
  var step = 1;
  var busy = false;

  function load(k, def) { try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : def; } catch (e) { return def; } }
  function save() {
    try {
      localStorage.setItem(LS_DATA, JSON.stringify(state));
      localStorage.setItem(LS_PEND, JSON.stringify(pending));
      localStorage.setItem(LS_CFG, JSON.stringify(cfg));
    } catch (e) { /* modo privado: se ignora */ }
  }
  var $ = function (id) { return document.getElementById(id); };

  function h(tag, attrs, kids) {
    var el = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === 'class') el.className = attrs[k];
      else if (k === 'text') el.textContent = attrs[k];
      else if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2), attrs[k]);
      else el.setAttribute(k, attrs[k]);
    });
    (kids || []).forEach(function (c) { if (c) el.appendChild(c); });
    return el;
  }

  var toastTimer;
  function toast(msg, ms) {
    var t = $('toast'); t.textContent = msg; t.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { t.classList.remove('show'); }, ms || 2600);
  }

  /* ---------------- pintar ---------------- */
  function isPending(kind, key) {
    return pending.some(function (o) {
      return (kind === 's' && (o.action === 'adjust' || o.action === 'set') && norm(o.material) === norm(key));
    });
  }

  function render() {
    var d = state.data;
    renderChecklist($('listMateriales'), 'Material');
    renderChecklist($('listHerramientas'), 'Herramienta');
    var cards = $('cards'); cards.textContent = '';
    if (!d.stock.length) cards.appendChild(h('p', { class: 'empty', text: 'Sin materiales en stock.' }));
    d.stock.forEach(function (s) {
      var q = h('button', { class: 'qty', type: 'button', 'aria-label': 'Cambiar cantidad de ' + s.material, onclick: function () { setQty(s); } }, [
        h('b', { text: fmtQty(s.cantidad) }), h('small', { text: s.unidad || 'unid.' })
      ]);
      cards.appendChild(h('div', { class: 'card' + (isPending('s', s.material) ? ' pend' : '') }, [
        h('div', { class: 'name', text: s.material }),
        h('div', { class: 'detail', text: s.detalle || '' }),
        h('div', { class: 'ctrl' }, [
          h('button', { class: 'minus', type: 'button', 'aria-label': 'Restar ' + step, text: '\u2212', onclick: function () { adjust(s.material, -step); } }),
          q,
          h('button', { class: 'plus', type: 'button', 'aria-label': 'Sumar ' + step, text: '+', onclick: function () { adjust(s.material, step); } })
        ]),
        h('div', { class: 'upd', text: s.actualizado ? 'Actualizado: ' + s.actualizado : '' })
      ]));
    });
    $('waPreview').textContent = buildWhatsAppText(d);
    $('btnOpenWa').href = 'https://wa.me/?text=' + encodeURIComponent(buildWhatsAppText(d));
    renderStatus();
  }

  function renderChecklist(ul, tipo) {
    ul.textContent = '';
    var items = state.data.faltantes.filter(function (f) { return f.tipo === tipo; });
    if (!items.length) { ul.appendChild(h('li', { class: 'empty', text: 'Nada pendiente.' })); return; }
    items.forEach(function (f) {
      var cb = h('input', { type: 'checkbox' });
      cb.checked = !!f.comprado;
      cb.addEventListener('change', function () { toggle(f, cb.checked); });
      var txt = f.item + (f.cantidad ? ' (' + f.cantidad + ')' : '');
      ul.appendChild(h('li', { class: f.comprado ? 'done' : '' }, [
        h('label', {}, [cb, h('span', {}, [h('span', { class: 't', text: txt }), f.nota ? h('span', { class: 'n', text: f.nota }) : null])])
      ]));
    });
  }

  function renderStatus() {
    var el = $('status'), parts = [], warn = false;
    if (!cfg.api) { parts.push('Modo local (sin API)'); warn = true; }
    else if (state.syncedAt) { var t = limaParts(new Date(state.syncedAt)); parts.push('Última sincronización: ' + t.fecha + ' ' + t.hora); }
    else { parts.push('Sin sincronizar todavía'); warn = true; }
    if (!navigator.onLine) { parts.push('sin internet'); warn = true; }
    if (pending.length) { parts.push('\u23F3 ' + pending.length + ' cambio' + (pending.length > 1 ? 's' : '') + ' por enviar' + (cfg.key ? '' : ' (falta la clave)')); warn = true; }
    el.textContent = parts.join(' \u00B7 '); el.className = 'status' + (warn ? ' warn' : '');
  }

  /* ---------------- acciones del usuario ---------------- */
  function newId() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }

  function doOp(op) {
    op.opId = newId();
    applyOp(state.data, op);
    if (cfg.api) pending.push(op);
    save(); render();
    if (cfg.api && cfg.key && navigator.onLine) sync(true);
  }

  function adjust(material, delta) {
    var nota = $('movNota').value.trim();
    doOp({ action: 'adjust', material: material, delta: delta, nota: nota });
    $('movNota').value = '';
    if (navigator.vibrate) navigator.vibrate(15);
  }
  function setQty(s) {
    var v = window.prompt('Cantidad nueva de ' + s.material + ':', s.cantidad);
    if (v === null) return;
    var n = Number(String(v).replace(',', '.'));
    if (!isFinite(n) || String(v).trim() === '') { toast('Número no válido'); return; }
    doOp({ action: 'set', material: s.material, cantidad: n, nota: $('movNota').value.trim() });
    $('movNota').value = '';
  }
  function toggle(f, val) { doOp({ action: 'toggle', tipo: f.tipo, item: f.item, comprado: val }); }

  /* ---------------- red ---------------- */
  function withTimeout(ms) { var c = new AbortController(); var id = setTimeout(function () { c.abort(); }, ms); return { signal: c.signal, done: function () { clearTimeout(id); } }; }

  function apiRead() {
    var url = cfg.api + (cfg.api.indexOf('?') < 0 ? '?' : '&') + 'action=read&t=' + Date.now();
    var to = withTimeout(20000);
    return fetch(url, { signal: to.signal, cache: 'no-store' })
      .then(function (r) { to.done(); return r.json(); })
      .catch(function () { to.done(); return jsonp(url); });   // respaldo JSONP si el navegador bloquea fetch
  }
  function jsonp(url) {
    return new Promise(function (resolve, reject) {
      var cb = 'araucoCb' + Date.now(), s = document.createElement('script');
      var timer = setTimeout(function () { cleanup(); reject(new Error('timeout')); }, 20000);
      function cleanup() { clearTimeout(timer); delete window[cb]; if (s.parentNode) s.parentNode.removeChild(s); }
      window[cb] = function (data) { cleanup(); resolve(data); };
      s.onerror = function () { cleanup(); reject(new Error('jsonp')); };
      s.src = url + '&callback=' + cb;
      document.head.appendChild(s);
    });
  }
  function apiWrite(op) {
    var body = JSON.stringify(Object.assign({ key: cfg.key }, op));
    var to = withTimeout(30000);
    // sin cabecera Content-Type: va como text/plain (petición simple, sin bloqueo CORS)
    return fetch(cfg.api, { method: 'POST', body: body, signal: to.signal, redirect: 'follow' })
      .then(function (r) { to.done(); return r.json(); })
      .catch(function (e) { to.done(); throw e; });
  }

  function sync(quiet) {
    if (busy) return Promise.resolve();
    if (!cfg.api) { if (!quiet) { toast('Pega la dirección de la API en Ajustes'); openSettings(); } return Promise.resolve(); }
    busy = true; $('btnSync').disabled = true; $('btnSync').textContent = '\u23F3 Sincronizando…';
    var fresh = null, errMsg = '';
    function flush() {
      if (!pending.length || !cfg.key) return Promise.resolve();
      var op = pending[0];
      return apiWrite(op).then(function (r) {
        if (r && r.ok) { fresh = r.data; pending.shift(); save(); return flush(); }
        var m = (r && r.error) || 'error';
        if (/clave/i.test(m)) { errMsg = m; return; }            // clave mal: detener y avisar
        pending.shift(); save(); errMsg = m; return flush();       // error de datos: descartar esa operación
      });
    }
    return flush().then(function () {
      if (errMsg && /clave/i.test(errMsg)) return;
      return fresh ? null : apiRead().then(function (r) { if (r && r.ok) fresh = r; else throw new Error((r && r.error) || 'respuesta inválida'); });
    }).then(function () {
      if (fresh) {
        var d = { stock: fresh.stock, faltantes: fresh.faltantes };
        pending.forEach(function (op) { applyOp(d, op); });
        state = { data: d, syncedAt: Date.now(), origen: 'hoja' };
        save();
      }
      render();
      if (errMsg) toast('\u26A0\uFE0F ' + errMsg, 4500);
      else if (!quiet) toast('\u2705 Sincronizado');
    }).catch(function () {
      render();
      toast('Sin conexión: se muestran los datos guardados', 3500);
    }).then(function () {
      busy = false; $('btnSync').disabled = false; $('btnSync').textContent = '\uD83D\uDD04 Sincronizar';
    });
  }

  /* ---------------- copiar / compartir ---------------- */
  function legacyCopy(text) {
    var ta = document.createElement('textarea');
    ta.value = text; ta.setAttribute('readonly', '');
    ta.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:1px;opacity:0;font-size:16px';
    document.body.appendChild(ta);
    ta.contentEditable = 'true'; ta.readOnly = false;     // iOS Safari lo exige para poder seleccionar
    var range = document.createRange(); range.selectNodeContents(ta);
    var sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(range);
    ta.setSelectionRange(0, text.length);
    var ok = false;
    try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
    sel.removeAllRanges(); document.body.removeChild(ta);
    return ok;
  }
  function showManualCopy(text) {
    var dlg = $('dlgCopy'); $('copyArea').value = text;
    if (dlg.showModal) dlg.showModal(); else dlg.setAttribute('open', '');
    $('copyArea').focus(); $('copyArea').select(); $('copyArea').setSelectionRange(0, text.length);
  }
  function copyWhatsApp() {
    var text = buildWhatsAppText(state.data);
    function fallback() {
      if (legacyCopy(text)) toast('\u2705 Copiado. Pégalo en WhatsApp', 3500);
      else showManualCopy(text);
    }
    if (navigator.clipboard && window.isSecureContext && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { toast('\u2705 Copiado. Pégalo en WhatsApp', 3500); }, fallback);
    } else fallback();
  }
  function shareText() {
    var text = buildWhatsAppText(state.data);
    if (navigator.share) navigator.share({ text: text }).catch(function () {});
    else copyWhatsApp();
  }

  /* ---------------- ajustes ---------------- */
  function openSettings() {
    $('cfgApi').value = cfg.api || ''; $('cfgKey').value = cfg.key || '';
    var d = $('dlgSettings'); if (d.showModal) d.showModal(); else d.setAttribute('open', '');
  }

  /* ---------------- arranque ---------------- */
  function init() {
    $('btnSync').addEventListener('click', function () { sync(false); });
    $('btnCopy').addEventListener('click', copyWhatsApp);
    if (navigator.share) { $('btnShare').hidden = false; $('btnShare').addEventListener('click', shareText); }
    $('btnSettings').addEventListener('click', openSettings);
    $('copyClose').addEventListener('click', function () { $('dlgCopy').close(); });
    $('formSettings').addEventListener('submit', function (e) {
      var v = e.submitter && e.submitter.value;
      if (v === 'save') {
        cfg.api = $('cfgApi').value.trim(); cfg.key = $('cfgKey').value.trim(); save();
        setTimeout(function () { sync(false); }, 50);
      }
    });
    $('cfgReset').addEventListener('click', function () {
      if (window.confirm('¿Borrar los datos guardados en este teléfono? (La hoja de Google no se toca)')) {
        localStorage.removeItem(LS_DATA); localStorage.removeItem(LS_PEND); localStorage.removeItem(LS_CFG); location.reload();
      }
    });
    Array.prototype.forEach.call(document.querySelectorAll('.chip'), function (b) {
      b.addEventListener('click', function () {
        step = Number(b.getAttribute('data-step'));
        Array.prototype.forEach.call(document.querySelectorAll('.chip'), function (x) { x.classList.toggle('on', x === b); });
        render();
      });
    });
    $('formFaltante').addEventListener('submit', function (e) {
      e.preventDefault();
      var item = $('fItem').value.trim(); if (!item) return;
      doOp({ action: 'addFaltante', tipo: $('fTipo').value, item: item, cantidad: $('fCant').value.trim(), nota: $('fNota').value.trim() });
      e.target.reset(); toast('Faltante agregado');
    });
    $('formStock').addEventListener('submit', function (e) {
      e.preventDefault();
      var m = $('sMat').value.trim(), q = Number($('sCant').value);
      if (!m || !isFinite(q) || q === 0) { toast('Revisa material y cantidad'); return; }
      doOp({ action: 'adjust', material: m, delta: q, unidad: $('sUni').value.trim(), nota: 'Material nuevo / ingreso' });
      e.target.reset(); toast('Stock agregado');
    });
    window.addEventListener('online', function () { renderStatus(); sync(true); });
    window.addEventListener('offline', renderStatus);
    document.addEventListener('visibilitychange', function () { if (!document.hidden && cfg.api) sync(true); });
    render();
    // URL de la API opcional por defecto (se rellena al publicar): window.ARAUCO_API_URL
    if (!cfg.api && window.ARAUCO_API_URL) { cfg.api = window.ARAUCO_API_URL; save(); }
    if (cfg.api) sync(true);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
