/* APP SUBVENCIONES · aplicación web (funciona sin conexión)
 * Datos: hoja de Google a través de Google Apps Script (instalacion/APP-SUBVENCIONES.gs).
 * Todo se guarda también en el móvil: si no hay cobertura se sigue trabajando
 * y los cambios se envían solos al volver la conexión. */
(function () {
  'use strict';

  /* ------------------------------------------------------------ ESTADO */
  var CFG = window.APP_CONFIG || {};
  var LS = {
    get: function (k, d) { try { var v = localStorage.getItem('sv_' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem('sv_' + k, JSON.stringify(v)); } catch (e) { /* lleno */ } },
    del: function (k) { localStorage.removeItem('sv_' + k); }
  };
  var S = {
    servidor: CFG.SERVIDOR || LS.get('servidor', ''),
    demo: LS.get('demo', false),
    sesion: LS.get('sesion', null),
    ayudas: LS.get('ayudas', []),
    cola: LS.get('cola', []),
    usuarios: LS.get('usuarios', []),
    ultimaSync: LS.get('ultimaSync', 0),
    ultimaBusqueda: LS.get('ultimaBusqueda', ''),
    sincronizando: false,
    filtro: { texto: '', tema: 'TODAS', ver: 'UTILES' },
    segmento: 'INTERESA'
  };

  var ESTADOS = ['NUEVA', 'VISTA', 'INTERESA', 'EN PREPARACIÓN', 'PRESENTADA', 'CONCEDIDA', 'DENEGADA', 'DESCARTADA'];
  var MIAS = ['INTERESA', 'EN PREPARACIÓN', 'PRESENTADA', 'CONCEDIDA', 'DENEGADA'];
  var TEMAS = {
    'RIEGO': '💧', 'INVERNADERO': '🏡', 'MAQUINARIA': '🚜', 'ENERGÍA': '☀️', 'DIGITALIZACIÓN': '📡',
    'CONTRATACIÓN': '👷', 'EXPORTACIÓN': '🚢', 'AGRÍCOLA': '🫑', 'EMPRESAS': '🏢'
  };
  // Cultivos de la finca: pimiento, berenjena, tomate, calabacín, col/repollo, papa, sandía, melón, cebolla.
  var CULTIVOS = ['🫑', '🍆', '🍅', '🥒', '🥬', '🥔', '🍉', '🍈', '🧅'];
  var COLS = ['codigo', 'titulo', 'organismo', 'nivel', 'publicada', 'inicio', 'fin', 'textoPlazo', 'abierta', 'presupuesto',
    'beneficiarios', 'tipo', 'temas', 'encaje', 'motivo', 'urlBdns', 'urlBases', 'estado', 'empresa', 'notas',
    'detectada', 'actualizada', 'actualizadaPor'];

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var vista = $('#vista');

  function esc(t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function norm(t) { return String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''); }
  function hoyISO() { var d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); }
  function fecha(iso) { return iso && /^\d{4}-\d\d-\d\d/.test(iso) ? iso.slice(0, 10).split('-').reverse().join('/') : (iso || ''); }
  function dias(iso) { if (!iso) return null; return Math.round((new Date(iso.slice(0, 10) + 'T12:00:00') - new Date(hoyISO() + 'T12:00:00')) / 864e5); }
  function euros(n) { n = Number(String(n).replace(',', '.')); return isFinite(n) && n > 0 ? n.toLocaleString('es-ES', { maximumFractionDigits: 0 }) + ' €' : '—'; }
  function hora(ms) { return ms ? new Date(ms).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' }) : '—'; }
  function iconoTema(a) {
    var t = String(a.temas || '').split(',').map(function (x) { return x.trim(); }).filter(Boolean);
    var concreto = t.filter(function (x) { return x !== 'AGRÍCOLA' && x !== 'EMPRESAS'; })[0];
    if (concreto) return TEMAS[concreto] || '🌱';
    if (t.indexOf('AGRÍCOLA') >= 0) { var h = 0; for (var i = 0; i < a.codigo.length; i++) h += a.codigo.charCodeAt(i); return CULTIVOS[h % CULTIVOS.length]; }
    return TEMAS[t[0]] || '🌱';
  }
  function aviso(txt, ms) {
    var el = $('#aviso'); el.textContent = txt; el.hidden = false;
    clearTimeout(aviso.t); aviso.t = setTimeout(function () { el.hidden = true; }, ms || 2600);
  }
  function vibrar(ms) { if (navigator.vibrate) navigator.vibrate(ms || 12); }

  /* ------------------------------------------------------------ SERVIDOR */
  function api(accion, datos, espera) {
    if (S.demo) return Promise.reject(new Error('MODO DEMOSTRACIÓN'));
    if (!S.servidor) return Promise.reject(new Error('FALTA LA DIRECCIÓN DEL SERVIDOR'));
    var cuerpo = Object.assign({ action: accion, token: S.sesion && S.sesion.token }, datos || {});
    var ctrl = window.AbortController ? new AbortController() : null;
    var t = ctrl && setTimeout(function () { ctrl.abort(); }, espera || 25000);
    return fetch(S.servidor, { method: 'POST', body: JSON.stringify(cuerpo), signal: ctrl && ctrl.signal, redirect: 'follow' })
      .then(function (r) { return r.json(); })
      .then(function (r) {
        clearTimeout(t);
        if (!r.ok) {
          if (/SESION CADUCADA/.test(r.error)) { salir(true); }
          throw new Error(r.error || 'ERROR DEL SERVIDOR');
        }
        return r;
      }, function (e) { clearTimeout(t); throw e; });
  }

  function aObjetos(filas) {
    return filas.map(function (f) { var o = {}; COLS.forEach(function (c, i) { o[c] = f[i] == null ? '' : String(f[i]); }); return o; });
  }

  function aplicarCola() {
    S.cola.forEach(function (c) {
      var a = S.ayudas.filter(function (x) { return x.codigo === c.codigo; })[0];
      if (!a) return;
      ['estado', 'empresa', 'notas'].forEach(function (k) { if (c[k] !== undefined) a[k] = c[k]; });
    });
  }

  function sincronizar(silencioso) {
    if (S.demo || !S.sesion || S.sincronizando) return Promise.resolve();
    if (!navigator.onLine) { pintarRed(); return Promise.resolve(); }
    S.sincronizando = true; pintarRed();
    var enviados = S.cola.slice();
    var paso = enviados.length ? api('guardar', { cambios: enviados }) : Promise.resolve();
    return paso.then(function () {
      S.cola = S.cola.filter(function (c) { return enviados.indexOf(c) < 0; });
      LS.set('cola', S.cola);
      return api('datos');
    }).then(function (r) {
      S.ayudas = aObjetos(r.ayudas || []);
      aplicarCola();
      S.ultimaSync = Date.now(); S.ultimaBusqueda = r.ultimaBusqueda || '';
      LS.set('ayudas', S.ayudas); LS.set('ultimaSync', S.ultimaSync); LS.set('ultimaBusqueda', S.ultimaBusqueda);
      S.sincronizando = false; pintarRed(); refrescar();
    }).catch(function (e) {
      S.sincronizando = false; pintarRed();
      if (!silencioso) aviso(e.message === 'Failed to fetch' ? 'SIN CONEXIÓN CON EL SERVIDOR' : e.message);
    });
  }

  /** Cambia una ayuda: se ve al momento, se guarda en el móvil y se envía cuando haya cobertura. */
  function cambiar(codigo, cambios, mensaje) {
    var a = S.ayudas.filter(function (x) { return x.codigo === codigo; })[0];
    if (!a) return;
    Object.keys(cambios).forEach(function (k) { a[k] = cambios[k]; });
    a.actualizadaPor = S.sesion ? S.sesion.nombre : '';
    S.cola.push(Object.assign({ codigo: codigo, ts: Date.now() }, cambios));
    LS.set('cola', S.cola); LS.set('ayudas', S.ayudas);
    if (mensaje) aviso(mensaje);
    pintarRed(); contarNuevas();
    clearTimeout(cambiar.t); cambiar.t = setTimeout(function () { sincronizar(true); }, 800);
  }

  function pintarRed() {
    var el = $('#estado-red');
    var pend = S.cola.length;
    el.classList.toggle('off', !navigator.onLine);
    if (S.demo) el.textContent = 'DEMOSTRACIÓN';
    else if (!navigator.onLine) el.textContent = 'SIN COBERTURA' + (pend ? ' · ' + pend + ' PENDIENTES' : ' · TODO GUARDADO');
    else if (S.sincronizando) el.textContent = 'SINCRONIZANDO…';
    else if (pend) el.textContent = pend + ' CAMBIOS POR ENVIAR';
    else el.textContent = S.ultimaSync ? 'AL DÍA · ' + hora(S.ultimaSync) : '';
  }

  /* ------------------------------------------------------------ CONSULTAS */
  function utiles() { return S.ayudas.filter(function (a) { return a.encaje !== 'NO' && a.estado !== 'DESCARTADA'; }); }
  function nuevas() {
    return utiles().filter(function (a) { return a.estado === 'NUEVA'; })
      .sort(function (a, b) { return (a.encaje === 'ENCAJA' ? 0 : 1) - (b.encaje === 'ENCAJA' ? 0 : 1) || (a.publicada < b.publicada ? 1 : -1); });
  }
  function contarNuevas() {
    var n = nuevas().length, g = $('#cuenta-nuevas');
    g.hidden = !n; g.textContent = n > 99 ? '99+' : n;
    if (navigator.setAppBadge) { n ? navigator.setAppBadge(n).catch(function () {}) : navigator.clearAppBadge().catch(function () {}); }
  }

  /* ------------------------------------------------------------ RUTAS */
  var rutas = { radar: vRadar, buscar: vBuscar, plazos: vPlazos, mias: vMias, ajustes: vAjustes };
  function ir(ruta) { if (location.hash !== '#/' + ruta) location.hash = '#/' + ruta; else refrescar(); }
  function rutaActual() { var r = (location.hash || '').replace('#/', '').split('/')[0]; return rutas[r] ? r : 'radar'; }

  function refrescar() {
    if (!S.sesion) { vLogin(); return; }
    $('#menu').hidden = false;
    var r = rutaActual();
    $$('#menu button').forEach(function (b) { b.classList.toggle('activo', b.dataset.ir === r); });
    var cambiaRuta = refrescar.ultima !== r;
    var pintar = function () {
      if (cambiaRuta) window.scrollTo(0, 0);
      if (r !== 'radar') pararRadar();
      vista.innerHTML = '';
      var cont = document.createElement('div'); cont.className = 'entra'; vista.appendChild(cont);
      rutas[r](cont);
    };
    if (document.startViewTransition && cambiaRuta) document.startViewTransition(pintar); else pintar();
    refrescar.ultima = r;
    contarNuevas(); pintarRed();
  }

  /* ------------------------------------------------------------ LOGIN */
  function vLogin() {
    $('#menu').hidden = true;
    pararRadar();
    if (!S.servidor && !S.demo) return vConfigurar();
    var pin = '';
    vista.innerHTML = '<div class="login entra">' +
      '<div class="logos"><img src="img/logo-rio.png" alt="FRUTAS Y VERDURAS RÍO"><img src="img/logo-salitrero.png" alt="HORTALIZAS EL SALITRERO"></div>' +
      '<div class="titulo-login">SUBVENCIONES</div><div class="sub">TECLEA TU PIN<span class="solo-ordenador"> (TAMBIÉN CON EL TECLADO)</span></div>' +
      '<div class="puntos" id="puntos"><i></i><i></i><i></i><i></i></div>' +
      '<div class="teclado" id="teclado"></div></div>';
    $('#teclado').innerHTML = [1, 2, 3, 4, 5, 6, 7, 8, 9, '', 0, '⌫'].map(function (k) {
      return '<button class="' + (k === '' ? 'vacio-t' : '') + '" data-k="' + k + '" aria-label="' + (k === '⌫' ? 'BORRAR' : k) + '">' + k + '</button>';
    }).join('');
    function pintarPin() { $$('#puntos i').forEach(function (i, n) { i.classList.toggle('lleno', n < pin.length); }); }
    function fallo(err) {
      $('.login').classList.remove('cargando');
      pin = ''; pintarPin(); vibrar([60, 40, 60]);
      var p = $('#puntos'); p.classList.remove('error'); void p.offsetWidth; p.classList.add('error');
      aviso(err.message === 'Failed to fetch' ? 'HACE FALTA COBERTURA PARA ENTRAR LA PRIMERA VEZ' : err.message);
    }
    function entrar(sesion) {
      document.onkeydown = null;
      S.sesion = sesion; LS.set('sesion', sesion); LS.set('ultimoNombre', sesion.nombre);
      aviso('HOLA, ' + sesion.nombre); ir('radar'); sincronizar();
    }
    function pulsar(k) {
      if ($('.login').classList.contains('cargando')) return;
      vibrar(8);
      var b = $('#teclado button[data-k="' + k + '"]');
      if (b) { b.classList.add('pulsado'); setTimeout(function () { b.classList.remove('pulsado'); }, 150); }
      if (k === '⌫') pin = pin.slice(0, -1); else if (pin.length < 4) pin += k;
      pintarPin();
      if (pin.length === 4) {
        $('.login').classList.add('cargando');
        loginConPin(pin).then(entrar, fallo);
      }
    }
    $('#teclado').onclick = function (e) {
      var b = e.target.closest('button'); if (!b || b.classList.contains('vacio-t')) return;
      pulsar(b.dataset.k);
    };
    // En el ordenador también vale el teclado: números (arriba o teclado numérico),
    // Retroceso o Supr para borrar y Esc para empezar de nuevo.
    document.onkeydown = function (e) {
      if (S.sesion || !$('#teclado') || e.ctrlKey || e.metaKey || e.altKey) return;
      if (/^[0-9]$/.test(e.key)) { e.preventDefault(); pulsar(e.key); }
      else if (e.key === 'Backspace' || e.key === 'Delete') { e.preventDefault(); pulsar('⌫'); }
      else if (e.key === 'Escape') { pin = ''; pintarPin(); }
    };
  }

  /* Entra sólo con el PIN. Si el servidor todavía es la versión anterior
     (la que pedía el nombre), prueba con cada nombre. Se quitará más adelante. */
  function loginConPin(pin) {
    return api('ping').then(function (r) {
      var antiguo = !r.version || r.version <= '2026-12-03 08:38';
      if (!antiguo) return api('login', { pin: pin }).then(function (x) { return x.sesion; });
      return api('usuarios').then(function (u) {
        // Primero el último que entró en este móvil, para no gastar intentos de los demás.
        var ultimo = LS.get('ultimoNombre', '');
        var nombres = (u.usuarios || []).slice().sort(function (x, y) { return (y === ultimo) - (x === ultimo); });
        var probar = function (i) {
          if (i >= nombres.length) return Promise.reject(new Error('PIN INCORRECTO'));
          return api('login', { nombre: nombres[i], pin: pin }).then(function (x) { return x.sesion; }, function (err) {
            if (!/PIN INCORRECTO/.test(err.message)) throw err;
            return probar(i + 1);
          });
        };
        return probar(0);
      });
    });
  }

  function vConfigurar() {
    vista.innerHTML = '<div class="login entra">' +
      '<div class="logos"><img src="img/logo-rio.png" alt=""><img src="img/logo-salitrero.png" alt=""></div>' +
      '<div class="titulo-login">PUESTA EN MARCHA</div>' +
      '<p class="sub">PEGA AQUÍ LA DIRECCIÓN DEL SERVIDOR (TERMINA EN /exec). SOLO SE HACE UNA VEZ.</p>' +
      '<input id="url" class="campo-url" placeholder="https://script.google.com/macros/s/.../exec" inputmode="url" autocomplete="off">' +
      '<p><button id="guardar-url" class="boton ancho">GUARDAR</button></p>' +
      '<p><button id="ver-demo" class="boton sec ancho">VER DEMOSTRACIÓN</button></p></div>';
    $('#guardar-url').onclick = function () {
      var u = $('#url').value.trim();
      if (!/^https:\/\/script\.google\.com\/.+\/exec$/.test(u)) { aviso('LA DIRECCIÓN NO PARECE CORRECTA'); return; }
      S.servidor = u; LS.set('servidor', u); vLogin();
    };
    $('#ver-demo').onclick = entrarDemo;
  }

  function entrarDemo() {
    fetch('demo.json').then(function (r) { return r.json(); }).then(function (d) {
      S.demo = true; LS.set('demo', true);
      S.ayudas = aObjetos(d.ayudas); S.ultimaBusqueda = d.ultimaBusqueda; S.ultimaSync = Date.now();
      S.sesion = { token: 'demo', nombre: 'INVITADO' }; LS.set('sesion', S.sesion); LS.set('ayudas', S.ayudas);
      ir('radar');
    }).catch(function () { aviso('NO SE PUDO CARGAR LA DEMOSTRACIÓN'); });
  }

  function salir(caducada) {
    S.sesion = null; LS.del('sesion');
    if (S.demo) { S.demo = false; LS.del('demo'); S.ayudas = []; LS.del('ayudas'); }
    if (caducada) aviso('LA SESIÓN HA CADUCADO. VUELVE A ENTRAR.');
    location.hash = ''; refrescar();
  }

  /* ------------------------------------------------------------ RADAR */
  var radar = { raf: 0, puntos: [] };
  function pararRadar() { cancelAnimationFrame(radar.raf); radar.raf = 0; }

  function vRadar(c) {
    var lista = nuevas();
    var todas = utiles();
    var ultima = S.ultimaBusqueda ? fecha(S.ultimaBusqueda.slice(0, 10)) : '—';
    c.innerHTML =
      '<div class="rejilla-escritorio"><div>' +
      '<h1>RADAR DE AYUDAS</h1><div class="sub">ÚLTIMO BARRIDO: ' + esc(ultima) + ' · ' + todas.length + ' AYUDAS EN SEGUIMIENTO</div>' +
      '<div class="radar-caja"><canvas id="radar"></canvas><div class="radar-centro"><div class="grande num">' + lista.length + '</div>' +
      '<div class="peq">' + (lista.length === 1 ? 'NUEVA' : 'NUEVAS') + '</div></div></div>' +
      '<div class="leyenda"><span><i style="background:#82AF4A"></i>ENCAJA</span><span><i style="background:#FFB504"></i>REVISAR</span><span><i style="background:#4893BD"></i>EN SEGUIMIENTO</span></div>' +
      '</div><div><h2>NOVEDADES</h2><div id="mazo-zona"></div></div></div>';
    pintarMazo();
    iniciarRadar();
  }

  function iniciarRadar() {
    pararRadar();
    var cv = $('#radar'); if (!cv) return;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var tam = cv.clientWidth; cv.width = tam * dpr; cv.height = tam * dpr;
    var ctx = cv.getContext('2d'); ctx.scale(dpr, dpr);
    var R = tam / 2 - 6, cx = tam / 2, cy = tam / 2;
    // Cada ayuda es un punto: las nuevas cerca del centro, las antiguas hacia fuera.
    radar.puntos = utiles().slice(0, 60).map(function (a) {
      var h = 0; for (var i = 0; i < a.codigo.length; i++) h = (h * 31 + a.codigo.charCodeAt(i)) % 3600;
      var ang = h / 3600 * Math.PI * 2;
      var edad = Math.max(0, -(dias(a.publicada) || 0));
      var r = a.estado === 'NUEVA' ? 0.28 + Math.min(edad, 60) / 60 * 0.4 : 0.72 + (h % 20) / 100;
      var color = a.estado === 'NUEVA' ? (a.encaje === 'ENCAJA' ? '#82AF4A' : '#FFB504') : '#4893BD';
      return { a: a, ang: ang, x: cx + Math.cos(ang) * r * R, y: cy + Math.sin(ang) * r * R, color: color, brillo: 0 };
    });
    var reducido = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    var t0 = performance.now();
    function dibujar(t) {
      var barrido = reducido ? 0 : ((t - t0) / 3200 * Math.PI * 2) % (Math.PI * 2);
      ctx.clearRect(0, 0, tam, tam);
      var g = ctx.createRadialGradient(cx, cy, 0, cx, cy, R);
      g.addColorStop(0, 'rgba(59,121,54,.35)'); g.addColorStop(1, 'rgba(6,19,14,.75)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(130,175,74,.25)'; ctx.lineWidth = 1;
      [0.25, 0.5, 0.75, 1].forEach(function (k) { ctx.beginPath(); ctx.arc(cx, cy, R * k, 0, Math.PI * 2); ctx.stroke(); });
      ctx.beginPath(); ctx.moveTo(cx - R, cy); ctx.lineTo(cx + R, cy); ctx.moveTo(cx, cy - R); ctx.lineTo(cx, cy + R); ctx.stroke();
      if (!reducido) {
        var cono = ctx.createConicGradient ? ctx.createConicGradient(barrido - 0.9, cx, cy) : null;
        if (cono) {
          cono.addColorStop(0, 'rgba(255,181,4,0)'); cono.addColorStop(0.14, 'rgba(255,181,4,.38)'); cono.addColorStop(0.1401, 'rgba(255,181,4,0)');
          ctx.fillStyle = cono; ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.fill();
        }
        ctx.strokeStyle = 'rgba(255,211,107,.9)'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(barrido) * R, cy + Math.sin(barrido) * R); ctx.stroke();
      }
      radar.puntos.forEach(function (p) {
        var dif = (barrido - ((p.ang + Math.PI * 2) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
        if (dif < 0.08) p.brillo = 1;
        p.brillo = Math.max(reducido ? 1 : 0.35, p.brillo - 0.008);
        ctx.globalAlpha = p.brillo; ctx.fillStyle = p.color; ctx.shadowColor = p.color; ctx.shadowBlur = 14 * p.brillo;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.a.estado === 'NUEVA' ? 6 : 4, 0, Math.PI * 2); ctx.fill();
        if (p.a.estado === 'NUEVA') { ctx.globalAlpha = p.brillo * 0.5; ctx.lineWidth = 1.5; ctx.strokeStyle = p.color;
          ctx.beginPath(); ctx.arc(p.x, p.y, 6 + (1 - p.brillo) * 16, 0, Math.PI * 2); ctx.stroke(); }
        ctx.globalAlpha = 1; ctx.shadowBlur = 0;
      });
      if (!reducido && !document.hidden) radar.raf = requestAnimationFrame(dibujar);
    }
    radar.raf = requestAnimationFrame(dibujar);
    cv.onclick = function (e) {
      var r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
      var cerca = radar.puntos.filter(function (p) { return Math.hypot(p.x - x, p.y - y) < 22; })[0];
      if (cerca) abrirFicha(cerca.a.codigo);
    };
  }

  /* ---------- Mazo de tarjetas ---------- */
  function pintarMazo() {
    var zona = $('#mazo-zona'); if (!zona) return;
    var lista = nuevas();
    if (!lista.length) {
      zona.innerHTML = '<div class="vacio cristal"><span class="grande">🌄</span>NO HAY AYUDAS NUEVAS.<br>EL RADAR SIGUE VIGILANDO CADA MAÑANA.</div>';
      return;
    }
    var tres = lista.slice(0, 3).reverse();
    zona.innerHTML = '<div class="mazo" id="mazo">' + tres.map(function (a, i) {
      var pos = tres.length - 1 - i;
      return '<article class="carta ' + (pos ? 'detras-' + pos : 'arriba') + '" data-c="' + esc(a.codigo) + '">' +
        '<div class="sello si">INTERESA</div><div class="sello no">DESCARTAR</div>' +
        '<div class="icono-tema">' + iconoTema(a) + '</div>' +
        '<div class="titulo">' + esc(a.titulo) + '</div><div class="org">' + esc(a.organismo) + '</div>' +
        '<div class="pie">' + chips(a) + '</div></article>';
    }).join('') + '</div>' +
      '<div class="acciones-mazo"><button class="redondo no" id="b-no" aria-label="DESCARTAR">✕</button>' +
      '<button class="redondo ver" id="b-ver" aria-label="VER FICHA">⤢</button>' +
      '<button class="redondo si" id="b-si" aria-label="ME INTERESA">★</button></div>' +
      '<div class="pista">DESLIZA → INTERESA · ← DESCARTAR · TOCA PARA VER</div>';
    var carta = $('.carta.arriba');
    var cod = carta.dataset.c;
    $('#b-no').onclick = function () { lanzar(carta, -1); };
    $('#b-si').onclick = function () { lanzar(carta, 1); };
    $('#b-ver').onclick = function () { abrirFicha(cod); };
    arrastrable(carta);
  }

  function lanzar(carta, dir) {
    var cod = carta.dataset.c;
    vibrar(20);
    carta.style.transform = 'translateX(' + dir * 130 + '%) rotate(' + dir * 24 + 'deg)';
    carta.style.opacity = '0';
    setTimeout(function () {
      cambiar(cod, { estado: dir > 0 ? 'INTERESA' : 'DESCARTADA' }, dir > 0 ? '★ GUARDADA EN MIS AYUDAS' : 'DESCARTADA');
      pintarMazo(); iniciarRadar();
      var n = $('.radar-centro .grande'); if (n) n.textContent = nuevas().length;
    }, 280);
  }

  function arrastrable(carta) {
    var x0 = 0, y0 = 0, dx = 0, activo = false, movido = false;
    var si = $('.sello.si', carta), no = $('.sello.no', carta);
    carta.addEventListener('pointerdown', function (e) { activo = true; movido = false; x0 = e.clientX; y0 = e.clientY; dx = 0; carta.setPointerCapture(e.pointerId); carta.classList.add('arrastrando'); });
    carta.addEventListener('pointermove', function (e) {
      if (!activo) return;
      dx = e.clientX - x0; var dy = e.clientY - y0;
      if (Math.abs(dx) > 6) movido = true;
      carta.style.transform = 'translate(' + dx + 'px,' + dy * 0.2 + 'px) rotate(' + dx / 18 + 'deg)';
      si.style.opacity = Math.max(0, Math.min(1, dx / 110)); no.style.opacity = Math.max(0, Math.min(1, -dx / 110));
    });
    function soltar() {
      if (!activo) return; activo = false; carta.classList.remove('arrastrando');
      if (Math.abs(dx) > 110) return lanzar(carta, dx > 0 ? 1 : -1);
      carta.style.transform = ''; si.style.opacity = 0; no.style.opacity = 0;
      if (!movido) abrirFicha(carta.dataset.c);
    }
    carta.addEventListener('pointerup', soltar);
    carta.addEventListener('pointercancel', soltar);
  }

  function chips(a) {
    var out = [];
    out.push('<span class="chip ' + esc(a.encaje) + '">' + (a.encaje === 'ENCAJA' ? '✓ ENCAJA' : a.encaje === 'REVISAR' ? '◆ REVISAR' : '✕ NO ENCAJA') + '</span>');
    var d = dias(a.fin);
    if (a.fin && d !== null && d >= 0) out.push('<span class="chip ' + (d <= 7 ? 'urgente' : d <= 30 ? 'pronto' : '') + '">◷ ' + (d === 0 ? 'ÚLTIMO DÍA' : 'QUEDAN ' + d + ' DÍAS') + '</span>');
    if (a.abierta === 'SÍ') out.push('<span class="chip abierta">● ABIERTA</span>');
    if (a.estado && a.estado !== 'NUEVA' && a.estado !== 'VISTA') out.push('<span class="chip">' + esc(a.estado) + '</span>');
    if (a.empresa) out.push('<span class="chip">' + esc(a.empresa) + '</span>');
    return out.join('');
  }

  function itemHTML(a, i) {
    return '<button class="item" style="--i:' + (i % 20) + '" data-c="' + esc(a.codigo) + '"><span class="icono-tema">' + iconoTema(a) + '</span>' +
      '<span><span class="titulo">' + esc(a.titulo) + '</span><span class="org" style="display:block">' + esc(a.organismo) + '</span>' +
      '<span class="fila">' + chips(a) + '</span></span></button>';
  }
  function enlazarItems(c) { c.addEventListener('click', function (e) { var b = e.target.closest('.item, .plazo'); if (b) abrirFicha(b.dataset.c); }); }

  /* ------------------------------------------------------------ BUSCAR */
  function vBuscar(c) {
    var temas = ['TODAS'].concat(Object.keys(TEMAS));
    c.innerHTML = '<h1>BUSCAR</h1><div class="buscador"><input id="q" type="search" placeholder="RIEGO, PLACAS, TRACTOR…" autocomplete="off" value="' + esc(S.filtro.texto) + '"></div>' +
      '<div class="filtros" id="f-tema">' + temas.map(function (t) { return '<button data-t="' + t + '" class="' + (S.filtro.tema === t ? 'activo' : '') + '">' + (TEMAS[t] ? TEMAS[t] + ' ' : '') + t + '</button>'; }).join('') + '</div>' +
      '<div class="filtros" id="f-ver">' + [['UTILES', 'ÚTILES'], ['ENCAJA', '✓ ENCAJAN'], ['ABIERTAS', '● ABIERTAS'], ['TODO', 'TODO (TAMBIÉN DESCARTADAS)']].map(function (v) {
        return '<button data-v="' + v[0] + '" class="' + (S.filtro.ver === v[0] ? 'activo' : '') + '">' + v[1] + '</button>'; }).join('') + '</div>' +
      '<div class="sub" id="n-res"></div><div id="res"></div>';
    var q = $('#q', c);
    function filtrar() {
      var palabras = norm(S.filtro.texto).split(/\s+/).filter(Boolean);
      var lista = S.ayudas.filter(function (a) {
        if (S.filtro.ver === 'UTILES' && (a.encaje === 'NO' || a.estado === 'DESCARTADA')) return false;
        if (S.filtro.ver === 'ENCAJA' && a.encaje !== 'ENCAJA') return false;
        if (S.filtro.ver === 'ABIERTAS' && !(a.abierta === 'SÍ' || (a.fin && dias(a.fin) >= 0))) return false;
        if (S.filtro.tema !== 'TODAS' && String(a.temas).indexOf(S.filtro.tema) < 0) return false;
        if (!palabras.length) return true;
        var txt = norm([a.titulo, a.organismo, a.temas, a.notas, a.codigo, a.empresa].join(' '));
        return palabras.every(function (p) { return txt.indexOf(p) >= 0; });
      }).sort(function (a, b) { return a.publicada < b.publicada ? 1 : -1; });
      $('#n-res', c).textContent = lista.length + ' RESULTADOS';
      $('#res', c).innerHTML = lista.length ? lista.slice(0, 150).map(itemHTML).join('') : '<div class="vacio"><span class="grande">🥔</span>NADA POR AQUÍ. PRUEBA OTRA PALABRA.</div>';
    }
    q.oninput = function () { S.filtro.texto = q.value; filtrar(); };
    $('#f-tema', c).onclick = function (e) { var b = e.target.closest('button'); if (!b) return; S.filtro.tema = b.dataset.t; $$('#f-tema button', c).forEach(function (x) { x.classList.toggle('activo', x === b); }); filtrar(); };
    $('#f-ver', c).onclick = function (e) { var b = e.target.closest('button'); if (!b) return; S.filtro.ver = b.dataset.v; $$('#f-ver button', c).forEach(function (x) { x.classList.toggle('activo', x === b); }); filtrar(); };
    enlazarItems($('#res', c));
    filtrar();
    if (matchMedia('(min-width: 900px)').matches) q.focus();
  }

  /* ------------------------------------------------------------ PLAZOS */
  function anillo(d) {
    var max = 60, k = Math.max(0, Math.min(1, d / max)), col = d <= 7 ? '#FF5A4E' : d <= 30 ? '#FFB504' : '#82AF4A';
    var L = 2 * Math.PI * 32;
    return '<div class="anillo"><svg viewBox="0 0 74 74"><circle cx="37" cy="37" r="32" stroke="rgba(255,255,255,.12)" stroke-width="6" fill="none"/>' +
      '<circle cx="37" cy="37" r="32" stroke="' + col + '" stroke-opacity=".25" stroke-width="12" fill="none" stroke-linecap="round" stroke-dasharray="' + (L * k).toFixed(1) + ' ' + L.toFixed(1) + '"/>' +
      '<circle cx="37" cy="37" r="32" stroke="' + col + '" stroke-width="6" fill="none" stroke-linecap="round" stroke-dasharray="' + (L * k).toFixed(1) + ' ' + L.toFixed(1) + '"/></svg>' +
      '<div><b class="num">' + d + '</b><small>' + (d === 1 ? 'DÍA' : 'DÍAS') + '</small></div></div>';
  }
  function vPlazos(c) {
    var lista = S.ayudas.filter(function (a) { var d = dias(a.fin); return a.fin && d !== null && d >= 0 && a.estado !== 'DESCARTADA' && a.encaje !== 'NO'; })
      .sort(function (a, b) { return a.fin < b.fin ? -1 : 1; });
    var sinFecha = utiles().filter(function (a) { return !a.fin && MIAS.indexOf(a.estado) >= 0; });
    c.innerHTML = '<h1>PLAZOS</h1><div class="sub">LO QUE CIERRA ANTES, PRIMERO</div><div class="linea-tiempo" id="pl">' +
      (lista.length ? lista.map(function (a, i) {
        return '<button class="plazo" style="--i:' + i + '" data-c="' + esc(a.codigo) + '">' + anillo(dias(a.fin)) +
          '<span><span class="titulo" style="font-weight:900;font-size:15px;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden">' + esc(a.titulo) + '</span>' +
          '<span class="org" style="display:block;font-size:11px;color:var(--texto-3);font-weight:700;margin-top:4px">CIERRA EL ' + fecha(a.fin) + ' · ' + esc(a.organismo) + '</span></span></button>';
      }).join('') : '<div class="vacio"><span class="grande">🍅</span>NINGÚN PLAZO ABIERTO AHORA MISMO.</div>') + '</div>' +
      (sinFecha.length ? '<h2>EN SEGUIMIENTO SIN FECHA DE CIERRE</h2><div id="sf">' + sinFecha.map(itemHTML).join('') + '</div>' : '');
    enlazarItems(c);
  }

  /* ------------------------------------------------------------ MIS AYUDAS */
  function vMias(c) {
    var cuenta = {}; MIAS.forEach(function (e) { cuenta[e] = 0; });
    S.ayudas.forEach(function (a) { if (cuenta[a.estado] !== undefined) cuenta[a.estado]++; });
    c.innerHTML = '<h1>MIS AYUDAS</h1><div class="segmentos" id="seg">' + MIAS.map(function (e) {
      return '<button data-e="' + e + '" class="' + (S.segmento === e ? 'activo' : '') + '"><b class="num">' + cuenta[e] + '</b>' + e + '</button>'; }).join('') +
      '</div><div id="lista-mias"></div>';
    function pintar() {
      var l = S.ayudas.filter(function (a) { return a.estado === S.segmento; });
      $('#lista-mias', c).innerHTML = l.length ? l.map(itemHTML).join('') :
        '<div class="vacio"><span class="grande">🫑</span>' + (S.segmento === 'INTERESA' ? 'DESLIZA A LA DERECHA EN EL RADAR LAS QUE OS INTERESEN.' : 'NINGUNA EN ' + S.segmento + '.') + '</div>';
    }
    $('#seg', c).onclick = function (e) { var b = e.target.closest('button'); if (!b) return; S.segmento = b.dataset.e; $$('#seg button', c).forEach(function (x) { x.classList.toggle('activo', x === b); }); pintar(); };
    enlazarItems($('#lista-mias', c));
    pintar();
  }

  /* ------------------------------------------------------------ AJUSTES */
  function vAjustes(c) {
    c.innerHTML = '<h1>MÁS</h1><div class="lista-ajustes">' +
      '<div class="cristal"><div class="sub">USUARIO</div><div style="font-size:22px;font-weight:900">' + esc(S.sesion.nombre) + '</div></div>' +
      '<div class="cristal"><div class="sub">DATOS</div><div style="font-weight:800">' + S.ayudas.length + ' AYUDAS GUARDADAS EN ESTE MÓVIL · ' + S.cola.length + ' CAMBIOS POR ENVIAR</div>' +
      '<div class="sub" style="margin-top:6px">ÚLTIMA SINCRONIZACIÓN: ' + hora(S.ultimaSync) + '</div></div>' +
      '<button class="boton ancho" id="a-sync">⟳ SINCRONIZAR AHORA</button>' +
      '<button class="boton sec ancho" id="a-buscar">◎ BUSCAR AYUDAS NUEVAS AHORA</button>' +
      '<button class="boton sec ancho" id="a-salir">SALIR</button>' +
      '<div class="sub" style="text-align:center;margin-top:10px">VERSIÓN ' + esc(CFG.VERSION || '') + ' · DATOS: BASE DE DATOS NACIONAL DE SUBVENCIONES</div></div>';
    $('#a-sync', c).onclick = function () { sincronizar().then(function () { aviso('SINCRONIZADO'); }); };
    $('#a-buscar', c).onclick = function (e) {
      var b = e.currentTarget; b.disabled = true; b.textContent = 'BUSCANDO… (PUEDE TARDAR 1 MINUTO)';
      api('buscarAhora', {}, 330000).then(function (r) { aviso(r.nuevas + ' AYUDAS NUEVAS'); return sincronizar(); })
        .catch(function (err) { aviso(err.message); }).then(function () { b.disabled = false; b.textContent = '◎ BUSCAR AYUDAS NUEVAS AHORA'; });
    };
    $('#a-salir', c).onclick = function () { salir(); };
  }

  /* ------------------------------------------------------------ FICHA */
  function abrirFicha(codigo) {
    var a = S.ayudas.filter(function (x) { return x.codigo === codigo; })[0];
    if (!a) return;
    if (a.estado === 'NUEVA') cambiar(codigo, { estado: 'VISTA' });
    var hoja = $('#hoja');
    var pasos = ['VISTA', 'INTERESA', 'EN PREPARACIÓN', 'PRESENTADA', 'CONCEDIDA', 'DENEGADA', 'DESCARTADA'];
    function pintar() {
      var idx = pasos.indexOf(a.estado);
      $('#hoja-contenido').innerHTML =
        '<div class="ficha-cabeza"><div class="icono-tema">' + iconoTema(a) + '</div><div><div class="fila" style="margin:0 0 6px">' + chips(a) + '</div>' +
        '<h1>' + esc(a.titulo) + '</h1><div class="sub">' + esc(a.organismo) + '</div></div></div>' +
        (a.motivo ? '<div class="motivo">' + esc(a.motivo) + '</div>' : '') +
        '<dl class="datos">' +
        dato('PLAZO DESDE', a.inicio ? fecha(a.inicio) : '—') + dato('PLAZO HASTA', a.fin ? fecha(a.fin) : '—') +
        (a.textoPlazo ? dato('PLAZO SEGÚN LA CONVOCATORIA', a.textoPlazo.split(' / ').filter(function (x, i, l) { return l.indexOf(x) === i; }).join(' / '), true) : '') +
        dato('DINERO TOTAL', euros(a.presupuesto)) + dato('PUBLICADA', fecha(a.publicada)) +
        dato('QUIÉN PUEDE PEDIRLA', a.beneficiarios || '—', true) + dato('TIPO', a.tipo || '—', true) +
        dato('CÓDIGO BDNS', a.codigo) + dato('ÚLTIMO CAMBIO', (a.actualizadaPor || '—')) + '</dl>' +
        '<h2>¿EN QUÉ PUNTO ESTÁ?</h2><div class="pasos" id="pasos">' + pasos.map(function (p, i) {
          var cls = (p === a.estado ? 'sel ' : '') + (i < idx && idx <= 4 ? 'hecho ' : '') + (p === 'DESCARTADA' || p === 'DENEGADA' ? 'malo' : '');
          return '<button data-p="' + p + '" class="' + cls + '">' + (i < idx && idx <= 4 ? '✓ ' : '') + p + '</button>'; }).join('') + '</div>' +
        '<h2>¿PARA QUÉ EMPRESA?</h2><div class="empresas" id="emp">' +
        [['RÍO', 'img/logo-rio.png'], ['SALITRERO', 'img/logo-salitrero.png'], ['LAS DOS', '']].map(function (e) {
          var dibujo = e[1] ? '<img src="' + e[1] + '" alt="">' :
            '<span class="dos-logos"><img src="img/logo-rio.png" alt=""><img src="img/logo-salitrero.png" alt=""></span>';
          return '<button data-e="' + e[0] + '" class="' + (a.empresa === e[0] ? 'sel' : '') + '">' + dibujo + e[0] + '</button>'; }).join('') + '</div>' +
        '<h2>NOTAS DEL EQUIPO</h2><textarea class="campo" id="notas" placeholder="Apuntes, documentos que faltan, a quién llamar...">' + esc(a.notas) + '</textarea>' +
        '<div class="enlaces"><a class="boton" target="_blank" rel="noopener" href="' + esc(a.urlBdns) + '">VER CONVOCATORIA ↗</a>' +
        (a.urlBases ? '<a class="boton sec" target="_blank" rel="noopener" href="' + esc(a.urlBases) + '">BASES ↗</a>' : '<button class="boton sec" data-cerrar>CERRAR</button>') + '</div>';
      $('#pasos').onclick = function (e) { var b = e.target.closest('button'); if (!b) return; vibrar(); cambiar(a.codigo, { estado: b.dataset.p }, 'ESTADO: ' + b.dataset.p); pintar(); };
      $('#emp').onclick = function (e) { var b = e.target.closest('button'); if (!b) return; vibrar(); cambiar(a.codigo, { empresa: a.empresa === b.dataset.e ? '' : b.dataset.e }); pintar(); };
      $('#notas').onchange = function () { cambiar(a.codigo, { notas: this.value }, 'NOTA GUARDADA'); };
    }
    function dato(t, v, ancho) { return '<div class="dato' + (ancho ? ' ancho' : '') + '"><dt>' + t + '</dt><dd>' + esc(v) + '</dd></div>'; }
    pintar();
    hoja.hidden = false; hoja.classList.remove('cerrando');
    document.body.style.overflow = 'hidden';
    history.pushState({ ficha: codigo }, '');
  }
  function cerrarFicha(desdeHistorial) {
    var hoja = $('#hoja'); if (hoja.hidden) return;
    var n = $('#notas'); if (n && document.activeElement === n) n.blur();
    hoja.classList.add('cerrando');
    setTimeout(function () { hoja.hidden = true; hoja.classList.remove('cerrando'); document.body.style.overflow = ''; refrescar(); }, 280);
    if (!desdeHistorial && history.state && history.state.ficha) history.back();
  }
  $('#hoja').addEventListener('click', function (e) { if (e.target.closest('[data-cerrar]')) cerrarFicha(); });
  window.addEventListener('popstate', function () { cerrarFicha(true); });
  // Deslizar hacia abajo para cerrar la ficha.
  (function () {
    var panel = $('.hoja-panel'), y0 = null;
    panel.addEventListener('touchstart', function (e) { y0 = panel.scrollTop <= 0 ? e.touches[0].clientY : null; }, { passive: true });
    panel.addEventListener('touchmove', function (e) { if (y0 === null) return; var dy = e.touches[0].clientY - y0; if (dy > 0) panel.style.transform = 'translateY(' + dy + 'px)'; }, { passive: true });
    panel.addEventListener('touchend', function (e) {
      if (y0 === null) return; var dy = e.changedTouches[0].clientY - y0; panel.style.transform = ''; y0 = null;
      if (dy > 120) cerrarFicha();
    });
  })();

  /* ------------------------------------------------------------ FONDO */
  function sembrarCultivos() {
    var caja = $('#cultivos'); if (!caja || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches)) return;
    var html = '';
    for (var i = 0; i < 12; i++) {
      html += '<span style="left:' + (Math.random() * 96).toFixed(1) + '%;animation-duration:' + (26 + Math.random() * 30).toFixed(1) + 's;animation-delay:-' + (Math.random() * 50).toFixed(1) +
        's;--dx:' + (Math.random() * 120 - 60).toFixed(0) + 'px;--rot:' + (Math.random() * 360 - 180).toFixed(0) + 'deg;font-size:' + (18 + Math.random() * 18).toFixed(0) + 'px">' + CULTIVOS[i % CULTIVOS.length] + '</span>';
    }
    caja.innerHTML = html;
  }

  /* ------------------------------------------------------------ ARRANQUE */
  $('#menu').addEventListener('click', function (e) { var b = e.target.closest('button'); if (b) { vibrar(6); ir(b.dataset.ir); } });
  window.addEventListener('hashchange', refrescar);
  window.addEventListener('online', function () { aviso('CONEXIÓN RECUPERADA · ENVIANDO CAMBIOS'); sincronizar(true); });
  window.addEventListener('offline', function () { pintarRed(); aviso('SIN COBERTURA · SE SIGUE GUARDANDO TODO EN EL MÓVIL'); });
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden) { if (Date.now() - S.ultimaSync > 5 * 60000) sincronizar(true); if (rutaActual() === 'radar' && $('#radar')) iniciarRadar(); }
  });
  setInterval(function () { if (!document.hidden && S.cola.length) sincronizar(true); }, 60000);
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(function () {});

  sembrarCultivos();
  aplicarCola();
  refrescar();
  if (S.sesion) sincronizar(true);
})();
