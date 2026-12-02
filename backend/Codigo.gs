/**
 * APP SUBVENCIONES · SERVIDOR (Google Apps Script)
 *
 * Va pegado dentro de la hoja de Google "APP SUBVENCIONES - DATOS".
 * La hoja es la base de datos: si la web se cae, todo se puede ver ahí.
 *
 * INSTALACIÓN: menú SUBVENCIONES > INSTALAR (una sola vez). Ver docs/INSTALACION.md
 */

var HOJA_AYUDAS = 'AYUDAS';
var HOJA_USUARIOS = 'USUARIOS';
var HOJA_REGISTRO = 'REGISTRO';
var HOJA_CONFIG = 'CONFIG';

var COLUMNAS = ['CODIGO', 'TITULO', 'ORGANISMO', 'NIVEL', 'PUBLICADA', 'INICIO PLAZO', 'FIN PLAZO', 'TEXTO PLAZO',
  'ABIERTA', 'PRESUPUESTO', 'BENEFICIARIOS', 'TIPO', 'TEMAS', 'ENCAJE', 'MOTIVO', 'URL BDNS', 'URL BASES',
  'ESTADO', 'EMPRESA', 'NOTAS', 'DETECTADA', 'ACTUALIZADA', 'ACTUALIZADA POR'];
// Campos que se pueden cambiar desde la app.
var EDITABLES = { estado: 'ESTADO', empresa: 'EMPRESA', notas: 'NOTAS' };
var ESTADOS = ['NUEVA', 'VISTA', 'INTERESA', 'EN PREPARACIÓN', 'PRESENTADA', 'CONCEDIDA', 'DENEGADA', 'DESCARTADA'];

var DIAS_SESION = 90;
var INTENTOS_MAX = 5;

/* ---------------------------------------------------------------- MENÚ */

function onOpen() {
  SpreadsheetApp.getUi().createMenu('SUBVENCIONES')
    .addItem('INSTALAR (SOLO LA PRIMERA VEZ)', 'INSTALAR')
    .addItem('BUSCAR AYUDAS NUEVAS AHORA', 'buscarDiario')
    .addItem('PROBAR AVISO', 'probarAviso')
    .addToUi();
}

/** Crea las pestañas, protege los PIN y programa la búsqueda diaria a las 7:00. */
function INSTALAR() {
  var ss = SpreadsheetApp.getActive();
  hoja_(HOJA_AYUDAS, COLUMNAS);
  hoja_(HOJA_USUARIOS, ['NOMBRE', 'PIN', 'ACTIVO']);
  hoja_(HOJA_REGISTRO, ['FECHA', 'USUARIO', 'ACCIÓN', 'DETALLE']);
  var cfg = hoja_(HOJA_CONFIG, ['CLAVE', 'VALOR', 'PARA QUÉ SIRVE']);
  [['ULTIMA_BUSQUEDA', '', 'FECHA DE LA ÚLTIMA BÚSQUEDA AUTOMÁTICA. NO TOCAR.'],
   ['AVISAR_EMAIL', Session.getEffectiveUser().getEmail(), 'CORREOS QUE RECIBEN EL AVISO DIARIO, SEPARADOS POR COMAS'],
   ['TELEGRAM_TOKEN', '', 'TOKEN DEL BOT DE TELEGRAM (CUANDO SE CREE)'],
   ['TELEGRAM_CHAT', '', 'ID DEL GRUPO O PERSONA DE TELEGRAM QUE RECIBE LOS AVISOS'],
   ['HORA_BUSQUEDA', 7, 'HORA DE LA BÚSQUEDA DIARIA (0-23)']].forEach(function (f) {
    if (config_(f[0]) === null) cfg.appendRow(f);
  });
  protegerPins_();
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'buscarDiario') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('buscarDiario').timeBased().everyDays(1).atHour(Number(config_('HORA_BUSQUEDA')) || 7).create();
  ss.toast('INSTALADO. AHORA: IMPLEMENTAR > NUEVA IMPLEMENTACIÓN > APLICACIÓN WEB.', 'APP SUBVENCIONES', 15);
}

function hoja_(nombre, cabecera) {
  var ss = SpreadsheetApp.getActive();
  var h = ss.getSheetByName(nombre) || ss.insertSheet(nombre);
  if (h.getLastRow() === 0) {
    h.appendRow(cabecera);
    h.getRange(1, 1, 1, cabecera.length).setFontWeight('bold').setBackground('#1F4E3D').setFontColor('#FFFFFF');
    h.setFrozenRows(1);
  }
  return h;
}

/* -------------------------------------------------------------- CONFIG */

function config_(clave) {
  var h = SpreadsheetApp.getActive().getSheetByName(HOJA_CONFIG);
  if (!h) return null;
  var v = h.getDataRange().getValues();
  for (var i = 1; i < v.length; i++) if (v[i][0] === clave) return v[i][1];
  return null;
}

function guardarConfig_(clave, valor) {
  var h = SpreadsheetApp.getActive().getSheetByName(HOJA_CONFIG);
  var v = h.getDataRange().getValues();
  for (var i = 1; i < v.length; i++) if (v[i][0] === clave) { h.getRange(i + 1, 2).setValue(valor); return; }
  h.appendRow([clave, valor, '']);
}

/* ------------------------------------------------------- USUARIOS / PIN */

function sal_() {
  var p = PropertiesService.getScriptProperties();
  var s = p.getProperty('SAL');
  if (!s) { s = Utilities.getUuid(); p.setProperty('SAL', s); }
  return s;
}

function hashPin_(pin) {
  var b = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, sal_() + '|' + String(pin).trim());
  return '#' + Utilities.base64Encode(b);
}

/** Cambia los PIN escritos a mano por su versión cifrada (empiezan por #). */
function protegerPins_() {
  var h = SpreadsheetApp.getActive().getSheetByName(HOJA_USUARIOS);
  if (!h || h.getLastRow() < 2) return;
  var r = h.getRange(2, 2, h.getLastRow() - 1, 1);
  var v = r.getValues();
  var cambio = false;
  v.forEach(function (f) {
    if (f[0] !== '' && String(f[0]).charAt(0) !== '#') { f[0] = hashPin_(f[0]); cambio = true; }
  });
  if (cambio) r.setNumberFormat('@').setValues(v);
}

/** Se ejecuta sola al escribir en la hoja: oculta el PIN en cuanto se teclea. */
function onEdit(e) {
  if (e && e.range && e.range.getSheet().getName() === HOJA_USUARIOS && e.range.getColumn() <= 2) protegerPins_();
}

function usuarios_() {
  var h = SpreadsheetApp.getActive().getSheetByName(HOJA_USUARIOS);
  if (!h || h.getLastRow() < 2) return [];
  return h.getRange(2, 1, h.getLastRow() - 1, 3).getValues()
    .filter(function (f) { return f[0] && String(f[2]).toUpperCase() !== 'NO'; })
    .map(function (f) { return { nombre: String(f[0]).toUpperCase().trim(), pin: String(f[1]) }; });
}

function login_(nombre, pin) {
  protegerPins_();
  nombre = String(nombre || '').toUpperCase().trim();
  var cache = CacheService.getScriptCache();
  var claveIntentos = 'INTENTOS_' + nombre;
  var intentos = Number(cache.get(claveIntentos) || 0);
  if (intentos >= INTENTOS_MAX) throw new Error('DEMASIADOS INTENTOS. ESPERA 15 MINUTOS.');
  var u = usuarios_().filter(function (x) { return x.nombre === nombre; })[0];
  if (!u || u.pin !== hashPin_(pin)) {
    cache.put(claveIntentos, String(intentos + 1), 900);
    throw new Error('PIN INCORRECTO');
  }
  cache.remove(claveIntentos);
  var token = Utilities.getUuid();
  PropertiesService.getScriptProperties().setProperty('TOKEN_' + token,
    JSON.stringify({ nombre: nombre, caduca: Date.now() + DIAS_SESION * 864e5 }));
  registrar_(nombre, 'ENTRA EN LA APP', '');
  return { token: token, nombre: nombre };
}

function usuarioDeToken_(token) {
  var raw = token && PropertiesService.getScriptProperties().getProperty('TOKEN_' + token);
  if (!raw) throw new Error('SESION CADUCADA');
  var s = JSON.parse(raw);
  if (s.caduca < Date.now()) { PropertiesService.getScriptProperties().deleteProperty('TOKEN_' + token); throw new Error('SESION CADUCADA'); }
  return s.nombre;
}

function registrar_(usuario, accion, detalle) {
  var h = SpreadsheetApp.getActive().getSheetByName(HOJA_REGISTRO);
  if (h) h.appendRow([new Date(), usuario, accion, detalle]);
}

/* ------------------------------------------------------------- AYUDAS */

function leerAyudas_() {
  var h = SpreadsheetApp.getActive().getSheetByName(HOJA_AYUDAS);
  if (!h || h.getLastRow() < 2) return [];
  var v = h.getRange(2, 1, h.getLastRow() - 1, COLUMNAS.length).getDisplayValues();
  return v.filter(function (f) { return f[0]; });
}

function iso_(d) { return (d || new Date()).toISOString(); }

function fila_(a, ahora) {
  return [a.codigo, a.titulo, a.organismo, a.nivel, a.publicada, a.inicioPlazo, a.finPlazo, a.textoPlazo,
    a.abierta ? 'SÍ' : 'NO', a.presupuesto, a.beneficiarios, a.tipo, a.temas, a.encaje, a.motivo, a.urlBdns, a.urlBases,
    a.encaje === 'NO' ? 'DESCARTADA' : 'NUEVA', '', '', iso_(ahora), iso_(ahora), 'BUSCADOR'];
}

function guardarCambios_(usuario, cambios) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var h = SpreadsheetApp.getActive().getSheetByName(HOJA_AYUDAS);
    var codigos = h.getRange(2, 1, Math.max(h.getLastRow() - 1, 1), 1).getDisplayValues().map(function (f) { return f[0]; });
    var colAct = COLUMNAS.indexOf('ACTUALIZADA') + 1;
    var hechos = 0;
    (cambios || []).forEach(function (c) {
      var i = codigos.indexOf(String(c.codigo));
      if (i < 0) return;
      var fila = i + 2;
      var actual = Date.parse(h.getRange(fila, colAct).getDisplayValue());
      // Si alguien lo cambió después que este móvil, gana el cambio más reciente.
      if (actual && c.ts && actual > c.ts) return;
      Object.keys(EDITABLES).forEach(function (k) {
        if (c[k] === undefined) return;
        var val = String(c[k]).slice(0, 5000);
        if (k === 'estado' && ESTADOS.indexOf(val) < 0) return;
        h.getRange(fila, COLUMNAS.indexOf(EDITABLES[k]) + 1).setValue(val);
        registrar_(usuario, 'CAMBIA ' + EDITABLES[k], c.codigo + ': ' + val.slice(0, 200));
      });
      h.getRange(fila, colAct, 1, 2).setNumberFormat('@').setValues([[iso_(new Date(c.ts || Date.now())), usuario]]);
      hechos++;
    });
    return hechos;
  } finally { lock.releaseLock(); }
}

/* -------------------------------------------------- BÚSQUEDA DIARIA */

function httpJson_(url) {
  for (var i = 0; i < 3; i++) {
    try {
      var r = UrlFetchApp.fetch(url, { muteHttpExceptions: true, headers: { Accept: 'application/json' } });
      if (r.getResponseCode() === 200) return JSON.parse(r.getContentText());
    } catch (e) { /* reintento */ }
    Utilities.sleep(1500);
  }
  return null;
}

/** Busca ayudas nuevas, las apunta en la pestaña AYUDAS y avisa. Se ejecuta sola cada mañana. */
function buscarDiario() {
  var hoy = new Date();
  var ultima = config_('ULTIMA_BUSQUEDA');
  var tUltima = ultima instanceof Date ? ultima.getTime() : Date.parse(ultima);
  var desde = tUltima ? new Date(tUltima - 3 * 864e5) : new Date(hoy.getTime() - 60 * 864e5);
  var conocidas = {};
  leerAyudas_().forEach(function (f) { conocidas[f[0]] = true; });
  var nuevas = buscarSubvenciones_(httpJson_, desde, hoy, conocidas);
  var ahora = new Date();
  if (nuevas.length) {
    var h = SpreadsheetApp.getActive().getSheetByName(HOJA_AYUDAS);
    var filas = nuevas.map(function (a) { return fila_(a, ahora); });
    h.getRange(h.getLastRow() + 1, 1, filas.length, COLUMNAS.length).setNumberFormat('@').setValues(filas);
  }
  guardarConfig_('ULTIMA_BUSQUEDA', iso_(ahora));
  registrar_('BUSCADOR', 'BÚSQUEDA DIARIA', nuevas.length + ' NUEVAS');
  avisar_(nuevas.filter(function (a) { return a.encaje !== 'NO'; }));
  return nuevas.length;
}

/* -------------------------------------------------------------- AVISOS */

function textoAviso_(lista) {
  if (!lista.length) return '';
  var t = 'SUBVENCIONES NUEVAS: ' + lista.length + '\n\n';
  lista.slice(0, 15).forEach(function (a) {
    t += (a.encaje === 'ENCAJA' ? '✅ ' : '🔎 ') + a.titulo.toUpperCase().slice(0, 160) + '\n';
    t += '   ' + a.organismo.toUpperCase().slice(0, 80) + '\n';
    if (a.finPlazo) t += '   PLAZO HASTA: ' + a.finPlazo.split('-').reverse().join('/') + '\n';
    t += '   ' + a.urlBdns + '\n\n';
  });
  if (lista.length > 15) t += '... Y ' + (lista.length - 15) + ' MÁS EN LA APP.\n';
  return t;
}

function avisar_(lista) {
  var texto = textoAviso_(lista);
  if (!texto) return;
  var correos = String(config_('AVISAR_EMAIL') || '').trim();
  if (correos) MailApp.sendEmail(correos, 'APP SUBVENCIONES: ' + lista.length + ' AYUDAS NUEVAS', texto);
  var tk = String(config_('TELEGRAM_TOKEN') || '').trim();
  var chat = String(config_('TELEGRAM_CHAT') || '').trim();
  if (tk && chat) {
    chat.split(',').forEach(function (c) {
      UrlFetchApp.fetch('https://api.telegram.org/bot' + tk + '/sendMessage', {
        method: 'post', muteHttpExceptions: true,
        payload: { chat_id: c.trim(), text: texto.slice(0, 4000), disable_web_page_preview: 'true' }
      });
    });
  }
}

function probarAviso() {
  avisar_([{ encaje: 'ENCAJA', titulo: 'AVISO DE PRUEBA DE LA APP SUBVENCIONES', organismo: 'PRUEBA',
    finPlazo: '', urlBdns: 'https://www.infosubvenciones.es' }]);
  SpreadsheetApp.getActive().toast('AVISO DE PRUEBA ENVIADO', 'APP SUBVENCIONES', 8);
}

/* ------------------------------------------------------------ API WEB */

function respuesta_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function doGet(e) { return atender_(e && e.parameter || {}); }

function doPost(e) {
  var datos = {};
  try { datos = JSON.parse(e.postData.contents); } catch (err) { /* vacío */ }
  return atender_(datos);
}

function atender_(p) {
  try {
    switch (p.accion) {
      case 'usuarios': return respuesta_({ ok: true, usuarios: usuarios_().map(function (u) { return u.nombre; }) });
      case 'login': return respuesta_({ ok: true, sesion: login_(p.nombre, p.pin) });
      case 'datos': {
        usuarioDeToken_(p.token);
        return respuesta_({ ok: true, columnas: COLUMNAS, ayudas: leerAyudas_(),
          ultimaBusqueda: String(config_('ULTIMA_BUSQUEDA') || ''), hora: Date.now() });
      }
      case 'guardar': {
        var u = usuarioDeToken_(p.token);
        return respuesta_({ ok: true, guardados: guardarCambios_(u, p.cambios) });
      }
      case 'buscarAhora': {
        var u2 = usuarioDeToken_(p.token);
        registrar_(u2, 'PIDE BÚSQUEDA', '');
        return respuesta_({ ok: true, nuevas: buscarDiario() });
      }
      case 'ping': return respuesta_({ ok: true, hora: Date.now() });
      default: return respuesta_({ ok: false, error: 'ACCIÓN DESCONOCIDA' });
    }
  } catch (err) {
    return respuesta_({ ok: false, error: String(err && err.message || err) });
  }
}
