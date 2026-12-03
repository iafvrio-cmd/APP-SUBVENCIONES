/**
 * ═══════════════════════════════════════════════════════════════════════════
 *  APP-SUBVENCIONES — Ayudas y subvenciones
 *  Backend completo en un solo fichero
 * ═══════════════════════════════════════════════════════════════════════════
 *
 *  CÓMO INSTALARLO
 *
 *  1. Abre tu hoja de cálculo y ve a  Extensiones → Apps Script.
 *  2. Borra lo que haya en el fichero que sale por defecto (Código.gs).
 *  3. Pega TODO este fichero ahí dentro.
 *  4. Guarda (el icono del disquete o Ctrl+S).
 *  5. Vuelve a la hoja de cálculo y recárgala (F5).
 *  6. Aparece el menú  💶 APP-SUBVENCIONES.  Pulsa "1. Crear/actualizar estructura".
 *
 *  Google pedirá permisos la primera vez: hoja de cálculo, conexión externa
 *  (para buscar ayudas y para Telegram) y correo (para los avisos). Como el
 *  script es tuyo y no está verificado sale un aviso; entra por
 *  Configuración avanzada → Ir a (nombre del proyecto).  Es normal.
 *
 *  DESPUÉS
 *
 *  · Implementar → Nueva implementación → ⚙ Aplicación web
 *      Ejecutar como: Yo  ·  Quién tiene acceso: Cualquier usuario
 *    Copia la URL que termina en /exec: es la que usa la app del móvil.
 *    (También sale en el menú → Ver la dirección de la app.)
 *  · Menú → 2. Configurar avisos (correo y Telegram)
 *  · Menú → 3. Buscar ayudas nuevas ahora  (si no quieres esperar a mañana)
 *  · Menú → Ver estado de la configuración  (dice qué falta, si falta algo)
 *
 *  Los usuarios se dan de alta en la pestaña USUARIOS: NOMBRE y un PIN de 4
 *  números. El PIN se oculta solo en cuanto se escribe.
 *
 *  Las instrucciones completas quedan en la hoja  📖 LÉEME  que crea el paso 1.
 *
 *  AL PEGAR UNA VERSIÓN NUEVA
 *
 *  Pega, guarda, menú → 1. Crear/actualizar estructura, y luego
 *  Implementar → Gestionar implementaciones → ✏ → Versión: Nueva → Implementar.
 *  Así la URL no cambia y los móviles siguen funcionando.
 *
 *  NOTA SOBRE EL MANIFIESTO
 *
 *  No hace falta tocar appsscript.json: Apps Script deduce los permisos que
 *  necesita la primera vez que autorizas. Si quieres fijar la zona horaria,
 *  está en el engranaje (Configuración del proyecto) → Zona horaria →
 *  Atlantic/Canary.
 *
 *  ─────────────────────────────────────────────────────────────────────────
 *  Este fichero se genera con  node tools/generar-fichero-unico.mjs
 *  No lo edites a mano: edita los ficheros de apps-script/ y vuelve a generarlo.
 *  ─────────────────────────────────────────────────────────────────────────
 */

/* === 00_Config.gs =========================================================== */

/**
 * APP-SUBVENCIONES — Configuración central
 *
 * Los secretos (token de Telegram, la sal de los PIN, las sesiones) NO se
 * guardan en la hoja: viven en las Propiedades del Script. El token se mete
 * desde el menú "💶 APP-SUBVENCIONES > 2. Configurar avisos".
 *
 * Lo que no es secreto (a quién mandar el correo, a qué hora buscar) va en la
 * pestaña AJUSTES, para poder cambiarlo sin tocar el código.
 */

/**
 * Cuándo se generó este código.
 *
 * Lo sella `tools/generar-fichero-unico.mjs` al construir APP-SUBVENCIONES.gs.
 * Sirve para contestar sin adivinar: ¿está pegada la versión nueva o la de
 * antes? Sale en "Ver estado de la configuración".
 */
var VERSION_CODIGO = '2026-12-03 09:17';

var NOMBRE_APP = 'APP-SUBVENCIONES';
var NOMBRE_MENU = '💶 APP-SUBVENCIONES';

var HOJAS = {
  AYUDAS: 'AYUDAS',
  USUARIOS: 'USUARIOS',
  REGISTRO: 'REGISTRO',
  AJUSTES: 'AJUSTES',
  LEEME: '📖 LÉEME'
};

/**
 * Cabeceras de cada hoja: EN MAYÚSCULAS y con nombres de persona, para que la
 * hoja se pueda leer, filtrar y ordenar a mano si la web falla.
 */
var CABECERAS = {
  AYUDAS: ['CODIGO', 'TITULO', 'ORGANISMO', 'NIVEL', 'PUBLICADA', 'INICIO PLAZO', 'FIN PLAZO',
           'TEXTO PLAZO', 'ABIERTA', 'PRESUPUESTO', 'BENEFICIARIOS', 'TIPO', 'TEMAS', 'ENCAJE',
           'MOTIVO', 'URL BDNS', 'URL BASES', 'ESTADO', 'EMPRESA', 'NOTAS', 'DETECTADA',
           'ACTUALIZADA', 'ACTUALIZADA POR'],
  USUARIOS: ['NOMBRE', 'PIN', 'ACTIVO'],
  REGISTRO: ['FECHA', 'USUARIO', 'ACCIÓN', 'DETALLE'],
  AJUSTES: ['CLAVE', 'VALOR', 'PARA QUÉ SIRVE']
};

/** Ajustes de partida. Sólo se escriben los que falten: lo cambiado se respeta. */
var SEMILLA_AJUSTES = [
  ['AVISAR_EMAIL', '', 'CORREOS QUE RECIBEN EL AVISO DIARIO, SEPARADOS POR COMAS. VACÍO = EL DUEÑO DE LA HOJA.'],
  ['HORA_BUSQUEDA', 7, 'HORA DE LA BÚSQUEDA DIARIA (0-23). DESPUÉS: MENÚ > 1. CREAR/ACTUALIZAR ESTRUCTURA.'],
  ['DIAS_PRIMERA_BUSQUEDA', 60, 'LA PRIMERA BÚSQUEDA MIRA ESTOS DÍAS HACIA ATRÁS.'],
  ['ULTIMA_BUSQUEDA', '', 'FECHA DE LA ÚLTIMA BÚSQUEDA AUTOMÁTICA. NO TOCAR.']
];

/** Estados por los que pasa una ayuda en la app. */
var ESTADOS = ['NUEVA', 'VISTA', 'INTERESA', 'EN PREPARACIÓN', 'PRESENTADA', 'CONCEDIDA', 'DENEGADA', 'DESCARTADA'];

/** Campos que se pueden cambiar desde la app, y su columna en AYUDAS. */
var EDITABLES = { estado: 'ESTADO', empresa: 'EMPRESA', notas: 'NOTAS' };

var DIAS_SESION = 90;
// Se entra sólo con el PIN, así que los fallos se cuentan para todos juntos:
// tras INTENTOS_MAX PIN incorrectos seguidos, nadie entra durante MINUTOS_BLOQUEO
// y se avisa por correo/Telegram.
var INTENTOS_MAX = 10;
var MINUTOS_BLOQUEO = 30;

var PROP = {
  TELEGRAM_TOKEN: 'TELEGRAM_TOKEN',
  TELEGRAM_CHAT: 'TELEGRAM_CHAT',
  TELEGRAM_ERROR: 'TELEGRAM_ULTIMO_ERROR',
  SAL: 'SAL_DE_LOS_PIN',
  SHEET_ID: 'SPREADSHEET_ID'
};

function props_() {
  return PropertiesService.getScriptProperties();
}

function getProp_(clave, porDefecto) {
  var v = props_().getProperty(clave);
  return (v === null || v === '') ? (porDefecto === undefined ? '' : porDefecto) : v;
}

function setProp_(clave, valor) {
  props_().setProperty(clave, String(valor));
}

/**
 * Libro de datos. Si el script está enlazado a la hoja usa esa;
 * si no (al llamarlo como aplicación web), la guardada en SPREADSHEET_ID.
 */
function libro_() {
  var activo = SpreadsheetApp.getActiveSpreadsheet();
  if (activo) return activo;
  var id = getProp_(PROP.SHEET_ID);
  if (!id) throw new Error('No hay hoja enlazada. Ejecuta el menú 1. Crear/actualizar estructura.');
  return SpreadsheetApp.openById(id);
}

function zonaHoraria_() {
  try {
    return libro_().getSpreadsheetTimeZone() || 'Atlantic/Canary';
  } catch (e) {
    return 'Atlantic/Canary';
  }
}

/** Lee un ajuste no secreto de la hoja AJUSTES, con caché por ejecución. */
var _cacheAjustes = null;
function ajuste_(clave, porDefecto) {
  if (_cacheAjustes === null) {
    _cacheAjustes = {};
    var h = libro_().getSheetByName(HOJAS.AJUSTES);
    if (h && h.getLastRow() > 1) {
      h.getRange(2, 1, h.getLastRow() - 1, 2).getValues().forEach(function (f) {
        _cacheAjustes[String(f[0]).trim()] = f[1];
      });
    }
  }
  var v = _cacheAjustes[clave];
  return (v === undefined || v === '') ? porDefecto : v;
}

function guardarAjuste_(clave, valor) {
  var h = hoja_(HOJAS.AJUSTES, true);
  var n = h.getLastRow();
  var claves = n > 1 ? h.getRange(2, 1, n - 1, 1).getValues().map(function (f) { return String(f[0]).trim(); }) : [];
  var i = claves.indexOf(clave);
  if (i >= 0) h.getRange(i + 2, 2).setNumberFormat('@').setValue(String(valor));
  else h.appendRow([clave, String(valor), '']);
  _cacheAjustes = null;
}

/**
 * Enseña un mensaje al usuario.
 *
 * SpreadsheetApp.getUi() sólo existe cuando se lanza desde la hoja abierta.
 * Desde el editor de Apps Script revienta aunque el trabajo esté hecho, así
 * que siempre se escribe en el registro y el diálogo se intenta aparte.
 */
function mostrar_(titulo, mensaje) {
  console.log('=== ' + titulo + ' ===\n' + mensaje);
  try {
    var ui = SpreadsheetApp.getUi();
    ui.alert(titulo, mensaje, ui.ButtonSet.OK);
  } catch (e) {
    // Sin interfaz disponible. Con el registro basta.
  }
}

/** Interfaz para las opciones que necesitan respuesta del usuario. */
function interfaz_() {
  try {
    return SpreadsheetApp.getUi();
  } catch (e) {
    throw new Error('Esta opción hay que lanzarla desde el menú ' + NOMBRE_MENU +
                    ' de la hoja de cálculo, no desde el editor de Apps Script.');
  }
}


/* === 01_Datos.gs ============================================================ */

/**
 * Lectura y escritura de las hojas.
 */

function hoja_(nombre, crearSiFalta) {
  var lb = libro_();
  var h = lb.getSheetByName(nombre);
  if (!h && crearSiFalta) h = lb.insertSheet(nombre);
  if (!h) throw new Error('Falta la pestaña ' + nombre + '. Ejecuta el menú 1. Crear/actualizar estructura.');
  return h;
}

function escribirCabecera_(h, titulos) {
  h.getRange(1, 1, 1, titulos.length).setValues([titulos]);
  h.setFrozenRows(1);
  h.getRange(1, 1, 1, titulos.length)
   .setFontWeight('bold').setBackground('#195036').setFontColor('#ffffff')
   .setHorizontalAlignment('center').setWrap(true);
}

/** Fecha y hora en formato ISO (UTC). Así la app y la hoja comparan igual. */
function iso_(d) {
  return (d || new Date()).toISOString();
}

/** Deja constancia de quién hizo qué en la pestaña REGISTRO. */
function registrar_(usuario, accion, detalle) {
  var h = libro_().getSheetByName(HOJAS.REGISTRO);
  if (h) h.appendRow([iso_(), usuario, accion, detalle]);
}

/** Filas de AYUDAS tal y como se ven (texto), sin la cabecera. */
function leerAyudas_() {
  var h = libro_().getSheetByName(HOJAS.AYUDAS);
  if (!h || h.getLastRow() < 2) return [];
  return h.getRange(2, 1, h.getLastRow() - 1, CABECERAS.AYUDAS.length).getDisplayValues()
    .filter(function (f) { return f[0]; });
}

function columnaAyudas_(titulo) {
  return CABECERAS.AYUDAS.indexOf(titulo) + 1;
}


/* === 02_Buscador.gs ========================================================= */

/**
 * Buscador de subvenciones.
 *
 * Consulta la Base de Datos Nacional de Subvenciones (BDNS, infosubvenciones.es),
 * se queda con lo que puede interesar a una explotación agrícola y a una
 * comercializadora de Tenerife y lo clasifica por temas.
 *
 * Este archivo no depende de Google: se puede probar en un ordenador con
 * tools/probar-buscador.js. En Google Apps Script usa UrlFetchApp (ver 04_Ayudas.gs).
 */

var BDNS_API = 'https://www.infosubvenciones.es/bdnstrans/api';
var BDNS_WEB = 'https://www.infosubvenciones.es/bdnstrans/GE/es/convocatorias/';

// Regiones de la BDNS: 78 = Canarias, 86 = Tenerife.
var REGIONES_PROPIAS = [78, 86];

// Organismos locales que nos tocan (el resto de ayuntamientos son para sus vecinos).
var LOCALES_PROPIOS = ['CABILDO INSULAR DE TENERIFE', 'ARICO', 'GRANADILLA DE ABONA', 'SANTA CRUZ DE TENERIFE'];

// Temas. Cada palabra se busca sin tildes y en minúsculas dentro del título.
var TEMAS = {
  'RIEGO': ['riego', 'regadi', 'hidric', 'desalaci', 'balsa', 'estanque', 'agua de riego', 'pozos', 'galerias de agua', 'sobrecoste agua'],
  'INVERNADERO': ['invernadero', 'cultivo protegido', 'cultivos protegidos', 'malla'],
  'MAQUINARIA': ['maquinaria', 'tractor', 'equipos agricolas', 'renovacion del parque'],
  'ENERGÍA': ['fotovolta', 'solar', 'renovable', 'autoconsumo', 'almacenamiento energ', 'bateria', 'eficiencia energetica', 'energia'],
  'DIGITALIZACIÓN': ['digitaliz', 'kit digital', 'tecnologi', 'innovacion', 'ciberseg', 'agricultura de precision', 'tic '],
  'CONTRATACIÓN': ['contratacion', 'empleo', 'desemplead', 'insercion laboral', 'trabajadores'],
  'EXPORTACIÓN': ['exportaci', 'internacionaliz', 'comercio exterior', 'mercados exteriores'],
  'AGRÍCOLA': ['agrari', 'agricol', 'agricult', 'explotacion', 'hortaliz', 'hortofrut', 'fruta', 'agroalimentari',
               'posei', 'desarrollo rural', 'feader', 'pepac', 'productores', 'comercializacion', 'cooperativ',
               'seguros agrarios', 'jovenes agricultores', 'sector primario', 'platano', 'tomate', 'papa'],
  'EMPRESAS': ['pyme', 'pymes', 'empresas', 'autonom', 'emprend', 'industria', 'comercio minorista']
};

// Si el título tiene alguna de estas palabras, no nos interesa.
var EXCLUIR = ['nominativa', 'olimpiada', 'universidad', 'museo', 'cultural', 'deport', 'festej', 'fiesta',
  'becas', 'estudiantes', 'alumnado', 'vivienda', 'alquiler', 'patrimonio historico', 'pesca', 'acuicultura',
  'ganaderia', 'ganadero', 'ong', 'cooperacion internacional', 'humanitari', 'asociacion', 'federacion',
  'premio', 'congreso', 'galerias de arte', 'doctores', 'doctoras', 'jornadas', 'catedra', 'convenio', 'transporte de viajeros', 'descuento del',
  'colegio', 'centro educativo', 'vicerrector', 'predoctoral', 'erasmus', 'ceuta', 'melilla', 'marruecos', 'parroquia', 'comedor', 'emergencia social', 'dependencia', 'discapacidad'];

// Palabras de búsqueda para las ayudas estatales (en Canarias se revisa todo).
var BUSQUEDAS_ESTADO = ['agricola', 'agrario', 'agricultores', 'riego', 'regadio', 'invernadero', 'maquinaria agricola',
  'explotaciones agrarias', 'hortofruticola', 'agroalimentaria', 'fotovoltaica', 'autoconsumo', 'almacenamiento energetico',
  'digitalizacion pymes', 'kit digital', 'contratacion', 'exportacion', 'internacionalizacion', 'seguros agrarios'];

function sinTildes_(t) {
  return String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
}

/** Devuelve los temas que aparecen en un texto. */
function temasDe_(texto) {
  var t = ' ' + sinTildes_(texto) + ' ';
  var out = [];
  Object.keys(TEMAS).forEach(function (tema) {
    if (TEMAS[tema].some(function (p) { return t.indexOf(p) >= 0; })) out.push(tema);
  });
  return out;
}

function excluido_(texto) {
  var t = ' ' + sinTildes_(texto) + ' ';
  return EXCLUIR.some(function (p) { return t.indexOf(p) >= 0; });
}

/** ¿El organismo nos toca? Estado, Canarias, o local propio. */
function organoPropio_(c) {
  var n1 = String(c.nivel1 || '').toUpperCase();
  var n2 = String(c.nivel2 || '').toUpperCase();
  if (n1 === 'ESTADO') return true;
  // OTROS = cámaras de comercio, universidades, fundaciones... solo si son de Canarias o Tenerife.
  if (n1 === 'OTROS') return /TENERIFE|CANARIA/.test(n2 + ' ' + String(c.nivel3 || '').toUpperCase());
  if (n1 === 'AUTONOMICA') return n2 === 'CANARIAS';
  if (n1 === 'LOCAL') return LOCALES_PROPIOS.some(function (l) { return n2.indexOf(l) >= 0; });
  return false;
}

function fechaBdns_(d) { // Date -> dd/mm/aaaa
  return ('0' + d.getDate()).slice(-2) + '/' + ('0' + (d.getMonth() + 1)).slice(-2) + '/' + d.getFullYear();
}

/** Busca convocatorias publicadas desde `desde` (Date). `http(url)` devuelve el JSON. */
function buscarListado_(http, desde) {
  var vistos = {};
  var lista = [];
  function anadir(arr) {
    arr.forEach(function (c) {
      if (vistos[c.numeroConvocatoria]) return;
      vistos[c.numeroConvocatoria] = true;
      lista.push(c);
    });
  }
  function paginas(params) {
    for (var p = 0; p < 10; p++) {
      var url = BDNS_API + '/convocatorias/busqueda?vpd=GE&pageSize=50&order=fechaRecepcion&direccion=desc&page=' + p +
        '&fechaDesde=' + encodeURIComponent(fechaBdns_(desde)) + params;
      var r = http(url);
      if (!r || !r.content) break;
      anadir(r.content);
      if (r.last || r.content.length < 50) break;
    }
  }
  REGIONES_PROPIAS.forEach(function (reg) { paginas('&regiones=' + reg); });
  BUSQUEDAS_ESTADO.forEach(function (q) { paginas('&descripcion=' + encodeURIComponent(q)); });
  return lista;
}

/** Primer filtro, solo con el título y el organismo. */
function preseleccionar_(lista) {
  return lista.filter(function (c) {
    if (!organoPropio_(c)) return false;
    if (excluido_(c.descripcion)) return false;
    var temas = temasDe_(c.descripcion);
    // Hace falta algún tema concreto; "EMPRESAS" solo vale si viene de Canarias/Tenerife.
    var concretos = temas.filter(function (t) { return t !== 'EMPRESAS'; });
    if (concretos.length) return true;
    return temas.length > 0 && String(c.nivel1).toUpperCase() !== 'ESTADO';
  });
}

/**
 * Mira la ficha completa y decide si encaja.
 * ENCAJA: abierta o por abrir, concurrencia, para empresas.
 * REVISAR: falta algún dato (sin fechas, tipo dudoso).
 * NO: concesión directa, ya cerrada o solo para particulares/entidades sin actividad.
 */
function evaluar_(c, ficha, hoy) {
  var motivos = [];
  var tipo = String(ficha.tipoConvocatoria || '');
  var benef = (ficha.tiposBeneficiarios || []).map(function (b) { return String(b.descripcion || '').toUpperCase(); });
  var fin = ficha.fechaFinSolicitud ? new Date(ficha.fechaFinSolicitud + 'T23:59:59') : null;
  var resultado = 'ENCAJA';

  var directa = /concesi[oó]n directa/i.test(tipo);
  var paraEmpresas = benef.length === 0 || benef.some(function (b) {
    return b.indexOf('PYME') >= 0 || b.indexOf('GRAN EMPRESA') >= 0 ||
      (b.indexOf('QUE DESARROLLAN ACTIVIDAD') >= 0 && b.indexOf('NO DESARROLLAN') < 0);
  });
  var agricola = temasDe_(c.descripcion).indexOf('AGRÍCOLA') >= 0;
  if (directa && paraEmpresas && agricola) {
    // Ayudas al sector (gasóleo, fertilizantes...) que a veces se cobran sin pedirlas.
    resultado = 'REVISAR'; motivos.push('AYUDA DIRECTA AL SECTOR AGRÍCOLA: COMPROBAR SI SE COBRA DE OFICIO O HAY QUE PEDIRLA');
  } else if (directa) { resultado = 'NO'; motivos.push('CONCESIÓN DIRECTA A UNA ENTIDAD CONCRETA'); }
  if (fin && fin < hoy) { resultado = 'NO'; motivos.push('PLAZO CERRADO EL ' + ficha.fechaFinSolicitud.split('-').reverse().join('/')); }
  if (!paraEmpresas) { resultado = 'NO'; motivos.push('NO ES PARA EMPRESAS: ' + benef.join(', ')); }
  if (resultado !== 'NO') {
    if (!fin && !ficha.abierto) { resultado = 'REVISAR'; motivos.push('SIN FECHA DE PLAZO EN LA BDNS, MIRAR LAS BASES'); }
    var sectores = (ficha.sectores || []).map(function (s) { return s.codigo; });
    if (sectores.length && sectores.indexOf('A') < 0 && sectores.indexOf('G') < 0) {
      resultado = 'REVISAR'; motivos.push('SECTORES DE LA AYUDA: ' + (ficha.sectores || []).map(function (s) { return s.descripcion; }).join(', '));
    }
    if (ficha.abierto) motivos.unshift('ABIERTA AHORA');
    if (resultado === 'ENCAJA' && !motivos.length) motivos.push('ABIERTA O POR ABRIR, PARA EMPRESAS Y EN NUESTRA ZONA');
  }
  return {
    codigo: String(c.numeroConvocatoria),
    titulo: String(c.descripcion || '').trim(),
    organismo: [c.nivel2, c.nivel3].filter(Boolean).join(' · '),
    nivel: c.nivel1,
    publicada: c.fechaRecepcion,
    inicioPlazo: ficha.fechaInicioSolicitud || '',
    finPlazo: ficha.fechaFinSolicitud || '',
    textoPlazo: [ficha.textInicio, ficha.textFin].filter(Boolean).join(' / '),
    abierta: !!ficha.abierto,
    presupuesto: ficha.presupuestoTotal || '',
    beneficiarios: benef.join(', '),
    tipo: tipo,
    temas: temasDe_(c.descripcion + ' ' + (ficha.descripcionFinalidad || '')).join(', '),
    encaje: resultado,
    motivo: motivos.join('. '),
    urlBdns: BDNS_WEB + c.numeroConvocatoria,
    urlBases: ficha.urlBasesReguladoras || ''
  };
}

/** Búsqueda completa. Devuelve las convocatorias evaluadas (ENCAJA y REVISAR primero). */
function buscarSubvenciones_(http, desde, hoy, yaConocidas) {
  yaConocidas = yaConocidas || {};
  var candidatas = preseleccionar_(buscarListado_(http, desde)).filter(function (c) {
    return !yaConocidas[String(c.numeroConvocatoria)];
  });
  var out = [];
  candidatas.forEach(function (c) {
    var ficha = http(BDNS_API + '/convocatorias?vpd=GE&numConv=' + c.numeroConvocatoria) || {};
    out.push(evaluar_(c, ficha, hoy));
  });
  var orden = { 'ENCAJA': 0, 'REVISAR': 1, 'NO': 2 };
  out.sort(function (a, b) { return orden[a.encaje] - orden[b.encaje] || (a.publicada < b.publicada ? 1 : -1); });
  return out;
}


/* === 03_Usuarios.gs ========================================================= */

/**
 * Usuarios y PIN.
 *
 * Cada persona tiene su PIN y se entra SÓLO con el PIN: el PIN dice quién es.
 * Por eso dos personas no pueden tener el mismo PIN ("Ver estado" lo avisa).
 *
 * El PIN se escribe en la pestaña USUARIOS y se cambia solo por su versión
 * cifrada (empieza por #), así nadie lo ve después en la hoja.
 */

function sal_() {
  var s = getProp_(PROP.SAL);
  if (!s) { s = Utilities.getUuid(); setProp_(PROP.SAL, s); }
  return s;
}

function hashPin_(pin) {
  var b = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, sal_() + '|' + String(pin).trim());
  return '#' + Utilities.base64Encode(b);
}

/** Cambia los PIN escritos a mano por su versión cifrada. Devuelve cuántos. */
function protegerPins_() {
  var h = libro_().getSheetByName(HOJAS.USUARIOS);
  if (!h || h.getLastRow() < 2) return 0;
  var r = h.getRange(2, 2, h.getLastRow() - 1, 1);
  var v = r.getValues();
  var cambiados = 0;
  v.forEach(function (f) {
    if (f[0] !== '' && String(f[0]).charAt(0) !== '#') { f[0] = hashPin_(f[0]); cambiados++; }
  });
  if (cambiados) r.setNumberFormat('@').setValues(v);
  return cambiados;
}

/** Se ejecuta sola al escribir en la hoja: oculta el PIN en cuanto se teclea. */
function onEdit(e) {
  if (e && e.range && e.range.getSheet().getName() === HOJAS.USUARIOS && e.range.getColumn() <= 2) {
    protegerPins_();
  }
}

function usuarios_() {
  var h = libro_().getSheetByName(HOJAS.USUARIOS);
  if (!h || h.getLastRow() < 2) return [];
  return h.getRange(2, 1, h.getLastRow() - 1, 3).getValues()
    .filter(function (f) { return f[0] && String(f[2]).toUpperCase().trim() !== 'NO'; })
    .map(function (f) { return { nombre: String(f[0]).toUpperCase().trim(), pin: String(f[1]) }; });
}

function login_(nombre, pin) {
  protegerPins_();
  var cache = CacheService.getScriptCache();
  var fallos = Number(cache.get('FALLOS_PIN') || 0);
  if (fallos >= INTENTOS_MAX) throw new Error('DEMASIADOS INTENTOS. ESPERA ' + MINUTOS_BLOQUEO + ' MINUTOS.');

  // El nombre ya no hace falta; si llega (app antigua), tiene que cuadrar.
  nombre = String(nombre || '').toUpperCase().trim();
  var cifrado = hashPin_(pin);
  var u = usuarios_().filter(function (x) {
    return x.pin && x.pin === cifrado && (!nombre || x.nombre === nombre);
  })[0];

  if (!u) {
    cache.put('FALLOS_PIN', String(fallos + 1), MINUTOS_BLOQUEO * 60);
    if (fallos + 1 >= INTENTOS_MAX) avisarBloqueo_();
    throw new Error('PIN INCORRECTO');
  }
  cache.remove('FALLOS_PIN');

  var token = Utilities.getUuid();
  setProp_('SESION_' + token, JSON.stringify({ nombre: u.nombre, caduca: Date.now() + DIAS_SESION * 864e5 }));
  registrar_(u.nombre, 'ENTRA EN LA APP', '');
  return { token: token, nombre: u.nombre };
}

/** Nombres de las personas que comparten PIN (no debería haber ninguna). */
function pinsRepetidos_() {
  var vistos = {}, repetidos = [];
  usuarios_().forEach(function (u) {
    if (!u.pin) return;
    if (vistos[u.pin]) repetidos.push(vistos[u.pin] + ' y ' + u.nombre);
    else vistos[u.pin] = u.nombre;
  });
  return repetidos;
}

function usuarioDeToken_(token) {
  var raw = token && getProp_('SESION_' + token);
  if (!raw) throw new Error('SESION CADUCADA');
  var s = JSON.parse(raw);
  if (s.caduca < Date.now()) {
    props_().deleteProperty('SESION_' + token);
    throw new Error('SESION CADUCADA');
  }
  return s.nombre;
}

/** Borra las sesiones caducadas (se llama en la búsqueda diaria). */
function limpiarSesiones_() {
  var todas = props_().getProperties();
  Object.keys(todas).forEach(function (k) {
    if (k.indexOf('SESION_') !== 0) return;
    try { if (JSON.parse(todas[k]).caduca < Date.now()) props_().deleteProperty(k); } catch (e) { props_().deleteProperty(k); }
  });
}


/* === 04_Ayudas.gs =========================================================== */

/**
 * Ayudas: guardar los cambios de la app y la búsqueda diaria.
 */

function fila_(a, ahora) {
  return [a.codigo, a.titulo, a.organismo, a.nivel, a.publicada, a.inicioPlazo, a.finPlazo, a.textoPlazo,
    a.abierta ? 'SÍ' : 'NO', a.presupuesto, a.beneficiarios, a.tipo, a.temas, a.encaje, a.motivo, a.urlBdns, a.urlBases,
    a.encaje === 'NO' ? 'DESCARTADA' : 'NUEVA', '', '', iso_(ahora), iso_(ahora), 'BUSCADOR'];
}

/**
 * Apunta en la hoja los cambios que llegan del móvil.
 * Si alguien cambió la misma ayuda después que este móvil, gana el más reciente.
 */
function guardarCambios_(usuario, cambios) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var h = hoja_(HOJAS.AYUDAS);
    var n = Math.max(h.getLastRow() - 1, 1);
    var codigos = h.getRange(2, 1, n, 1).getDisplayValues().map(function (f) { return f[0]; });
    var colAct = columnaAyudas_('ACTUALIZADA');
    var hechos = 0;
    (cambios || []).forEach(function (c) {
      var i = codigos.indexOf(String(c.codigo));
      if (i < 0) return;
      var fila = i + 2;
      var actual = Date.parse(h.getRange(fila, colAct).getDisplayValue());
      if (actual && c.ts && actual > c.ts) return;
      Object.keys(EDITABLES).forEach(function (k) {
        if (c[k] === undefined) return;
        var val = String(c[k]).slice(0, 5000);
        if (k === 'estado' && ESTADOS.indexOf(val) < 0) return;
        h.getRange(fila, columnaAyudas_(EDITABLES[k])).setValue(val);
        registrar_(usuario, 'CAMBIA ' + EDITABLES[k], c.codigo + ': ' + val.slice(0, 200));
      });
      h.getRange(fila, colAct, 1, 2).setNumberFormat('@').setValues([[iso_(new Date(c.ts || Date.now())), usuario]]);
      hechos++;
    });
    return hechos;
  } finally {
    lock.releaseLock();
  }
}

/** Pide una dirección de la BDNS y devuelve el JSON (o null si falla 3 veces). */
function httpJson_(url) {
  for (var i = 0; i < 3; i++) {
    try {
      var r = UrlFetchApp.fetch(url, { muteHttpExceptions: true, headers: { Accept: 'application/json' } });
      if (r.getResponseCode() === 200) return JSON.parse(r.getContentText());
    } catch (e) {
      // reintento
    }
    Utilities.sleep(1500);
  }
  return null;
}

/**
 * Busca ayudas nuevas, las apunta en AYUDAS y avisa.
 * La lanza sola el disparador cada mañana; también desde el menú y la app.
 */
function buscarDiario() {
  var hoy = new Date();
  var ultima = ajuste_('ULTIMA_BUSQUEDA', '');
  var tUltima = ultima instanceof Date ? ultima.getTime() : Date.parse(ultima);
  var diasAtras = Number(ajuste_('DIAS_PRIMERA_BUSQUEDA', 60)) || 60;
  var desde = tUltima ? new Date(tUltima - 3 * 864e5) : new Date(hoy.getTime() - diasAtras * 864e5);

  var conocidas = {};
  leerAyudas_().forEach(function (f) { conocidas[f[0]] = true; });

  var nuevas = buscarSubvenciones_(httpJson_, desde, hoy, conocidas);
  var ahora = new Date();
  if (nuevas.length) {
    var h = hoja_(HOJAS.AYUDAS);
    var filas = nuevas.map(function (a) { return fila_(a, ahora); });
    h.getRange(h.getLastRow() + 1, 1, filas.length, CABECERAS.AYUDAS.length).setNumberFormat('@').setValues(filas);
  }
  guardarAjuste_('ULTIMA_BUSQUEDA', iso_(ahora));
  registrar_('BUSCADOR', 'BÚSQUEDA DIARIA', nuevas.length + ' NUEVAS');
  limpiarSesiones_();
  avisar_(nuevas.filter(function (a) { return a.encaje !== 'NO'; }));
  return nuevas.length;
}

/** Menú: buscar ya mismo y decir qué ha salido. */
function buscarAhora() {
  var n = buscarDiario();
  mostrar_(NOMBRE_APP, n ? n + ' convocatorias nuevas apuntadas en la pestaña AYUDAS.' : 'No hay convocatorias nuevas desde la última búsqueda.');
}


/* === 05_Avisos.gs =========================================================== */

/**
 * Avisos de ayudas nuevas: por correo y por Telegram.
 *
 * El correo va a lo que diga AJUSTES > AVISAR_EMAIL (vacío = el dueño de la hoja).
 * Telegram sólo si se ha configurado el bot desde el menú.
 */

function textoAviso_(lista) {
  if (!lista.length) return '';
  var t = 'SUBVENCIONES NUEVAS: ' + lista.length + '\n\n';
  lista.slice(0, 15).forEach(function (a) {
    t += (a.encaje === 'ENCAJA' ? '✅ ' : '🔎 ') + String(a.titulo).toUpperCase().slice(0, 160) + '\n';
    t += '   ' + String(a.organismo).toUpperCase().slice(0, 80) + '\n';
    if (a.finPlazo) t += '   PLAZO HASTA: ' + a.finPlazo.split('-').reverse().join('/') + '\n';
    t += '   ' + a.urlBdns + '\n\n';
  });
  if (lista.length > 15) t += '... Y ' + (lista.length - 15) + ' MÁS EN LA APP.\n';
  return t;
}

function correosDeAviso_() {
  var c = String(ajuste_('AVISAR_EMAIL', '') || '').trim();
  if (c) return c;
  try { return Session.getEffectiveUser().getEmail(); } catch (e) { return ''; }
}

/** Saca el ID del grupo aunque se pegue la dirección de Telegram Web entera. */
function idDeChat_(texto) {
  var m = String(texto || '').match(/-?\d{5,}/);
  return m ? m[0] : String(texto || '').trim();
}

function enviarTelegram_(texto) {
  var tk = getProp_(PROP.TELEGRAM_TOKEN);
  var chat = getProp_(PROP.TELEGRAM_CHAT);
  if (!tk || !chat) return { enviado: false, motivo: 'Telegram sin configurar' };
  var fallos = [];
  chat.split(',').forEach(function (c) {
    var r = UrlFetchApp.fetch('https://api.telegram.org/bot' + tk + '/sendMessage', {
      method: 'post', muteHttpExceptions: true,
      payload: { chat_id: c.trim(), text: texto.slice(0, 4000), disable_web_page_preview: 'true' }
    });
    if (r.getResponseCode() !== 200) fallos.push(c.trim() + ': ' + r.getContentText().slice(0, 200));
  });
  setProp_(PROP.TELEGRAM_ERROR, fallos.join(' | '));
  return fallos.length ? { enviado: false, motivo: fallos.join(' | ') } : { enviado: true };
}

function avisar_(lista) {
  var texto = textoAviso_(lista);
  if (!texto) return;
  var correos = correosDeAviso_();
  if (correos) MailApp.sendEmail(correos, NOMBRE_APP + ': ' + lista.length + ' AYUDAS NUEVAS', texto);
  enviarTelegram_(texto);
}

/** Avisa de que alguien está probando PIN: la entrada queda cerrada un rato. */
function avisarBloqueo_() {
  var texto = '⚠️ APP-SUBVENCIONES\n' + INTENTOS_MAX + ' PIN INCORRECTOS SEGUIDOS. LA ENTRADA QUEDA CERRADA ' +
    MINUTOS_BLOQUEO + ' MINUTOS. SI NO HABÉIS SIDO VOSOTROS, AVISAD A JOSÉ.';
  registrar_('SERVIDOR', 'BLOQUEO POR PIN', INTENTOS_MAX + ' FALLOS');
  try {
    var correos = correosDeAviso_();
    if (correos) MailApp.sendEmail(correos, NOMBRE_APP + ': ENTRADA BLOQUEADA', texto);
    enviarTelegram_(texto);
  } catch (e) {
    console.error(e);
  }
}

/** Menú: manda un aviso de prueba por correo y por Telegram. */
function probarAvisos() {
  var texto = '💶 APP-SUBVENCIONES\nAVISO DE PRUEBA. SI LEES ESTO, LOS AVISOS FUNCIONAN.';
  var correos = correosDeAviso_();
  if (correos) MailApp.sendEmail(correos, NOMBRE_APP + ': AVISO DE PRUEBA', texto);
  var tg = enviarTelegram_(texto);
  mostrar_(NOMBRE_APP, [
    'Correo: ' + (correos ? '✅ enviado a ' + correos : '❌ sin correo configurado'),
    'Telegram: ' + (tg.enviado ? '✅ enviado' : '— ' + tg.motivo)
  ].join('\n'));
}


/* === 06_Api.gs ============================================================== */

/**
 * API HTTP del backend: es lo que llama la app del móvil.
 *
 * Todo va por POST con el cuerpo en JSON y "action" diciendo qué se quiere.
 * Salvo ping y usuarios, todas las acciones piden la sesión (token) que se
 * consigue al entrar con el PIN.
 */

function json_(obj) {
  var salida = ContentService.createTextOutput(JSON.stringify(obj));
  salida.setMimeType(ContentService.MimeType.JSON);
  return salida;
}

function doGet(e) {
  try {
    var accion = (e && e.parameter && e.parameter.action) || 'ping';
    if (accion === 'ping') {
      asegurarDisparadorSiFalta_();
      return json_({ ok: true, servicio: NOMBRE_APP, version: VERSION_CODIGO, hora: iso_() });
    }
    return atender_(e.parameter || {});
  } catch (err) {
    console.error(err);
    return json_({ ok: false, error: String(err.message || err) });
  }
}

function doPost(e) {
  var cuerpo = {};
  try {
    if (e && e.postData && e.postData.contents) cuerpo = JSON.parse(e.postData.contents);
  } catch (err) {
    return json_({ ok: false, error: 'JSON inválido' });
  }
  return atender_(cuerpo);
}

function atender_(p) {
  try {
    asegurarDisparadorSiFalta_();
    switch (p.action) {
      case 'ping':
        return json_({ ok: true, servicio: NOMBRE_APP, version: VERSION_CODIGO, hora: iso_() });

      case 'usuarios':
        return json_({ ok: true, usuarios: usuarios_().map(function (u) { return u.nombre; }) });

      case 'login':
        return json_({ ok: true, sesion: login_(p.nombre, p.pin) });

      // Todo lo que la app necesita guardar en el móvil para funcionar sin cobertura.
      case 'datos':
        usuarioDeToken_(p.token);
        return json_({ ok: true, columnas: CABECERAS.AYUDAS, ayudas: leerAyudas_(),
          ultimaBusqueda: String(ajuste_('ULTIMA_BUSQUEDA', '')), hora: Date.now() });

      // Los cambios hechos en el móvil (estado, empresa, notas).
      case 'guardar':
        return json_({ ok: true, guardados: guardarCambios_(usuarioDeToken_(p.token), p.cambios) });

      case 'buscarAhora':
        registrar_(usuarioDeToken_(p.token), 'PIDE BÚSQUEDA', '');
        return json_({ ok: true, nuevas: buscarDiario() });

      default:
        return json_({ ok: false, error: 'Acción desconocida: ' + p.action });
    }
  } catch (err) {
    console.error(err);
    return json_({ ok: false, error: String(err.message || err) });
  }
}


/* === 07_Instalacion.gs ====================================================== */

/**
 * Instalación: menú, pestañas, disparador diario y configuración.
 *
 * Es idempotente: se puede ejecutar tantas veces como haga falta. Sólo añade
 * lo que falta y nunca borra datos.
 */

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu(NOMBRE_MENU)
    .addItem('1. Crear/actualizar estructura', 'crearEstructura')
    .addItem('2. Configurar avisos (correo y Telegram)', 'configurar')
    .addItem('3. Buscar ayudas nuevas ahora', 'buscarAhora')
    .addSeparator()
    .addItem('Probar los avisos', 'probarAvisos')
    .addItem('Ver la dirección de la app (URL)', 'verDireccion')
    .addItem('Ver estado de la configuración', 'verEstado')
    .addToUi();
}

function crearEstructura() {
  var lb = libro_();

  // Las hojas de la primera versión tenían los ajustes en CONFIG.
  var vieja = lb.getSheetByName('CONFIG');
  if (vieja && !lb.getSheetByName(HOJAS.AJUSTES)) vieja.setName(HOJAS.AJUSTES);

  Object.keys(CABECERAS).forEach(function (k) {
    var h = hoja_(HOJAS[k], true);
    var vacia = h.getLastRow() === 0 ||
      h.getRange(1, 1, 1, Math.max(h.getLastColumn(), 1)).getDisplayValues()[0].join('').trim() === '';
    if (vacia) escribirCabecera_(h, CABECERAS[k]);
  });
  hoja_(HOJAS.AYUDAS).getRange('A:W').setNumberFormat('@');

  _cacheAjustes = null;
  var puestos = 0;
  SEMILLA_AJUSTES.forEach(function (f) {
    if (!existeAjuste_(f[0])) {
      hoja_(HOJAS.AJUSTES).appendRow(f);
      puestos++;
    }
  });
  _cacheAjustes = null;

  var pins = protegerPins_();
  crearLeeme_();
  var hora = asegurarDisparador_();
  if (!getProp_(PROP.SHEET_ID)) setProp_(PROP.SHEET_ID, lb.getId());

  mostrar_(NOMBRE_APP,
    'Estructura creada.\n\n' +
    '· Pestañas: AYUDAS, USUARIOS, REGISTRO, AJUSTES y 📖 LÉEME\n' +
    '· ' + leerAyudas_().length + ' ayudas en la hoja\n' +
    (puestos ? '· ' + puestos + ' ajustes de partida añadidos\n' : '') +
    (pins ? '· ' + pins + ' PIN ocultados\n' : '') +
    '· Búsqueda automática cada día a las ' + hora + ':00\n\n' +
    'Siguiente paso: Implementar → Nueva implementación → Aplicación web\n' +
    '(Ejecutar como: Yo · Quién tiene acceso: Cualquier usuario).\n' +
    'Después: menú "2. Configurar avisos".');
}

function existeAjuste_(clave) {
  var h = libro_().getSheetByName(HOJAS.AJUSTES);
  if (!h || h.getLastRow() < 2) return false;
  return h.getRange(2, 1, h.getLastRow() - 1, 1).getValues().some(function (f) { return String(f[0]).trim() === clave; });
}

/** Deja un único disparador diario para buscarDiario. Devuelve la hora. */
function asegurarDisparador_() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'buscarDiario') ScriptApp.deleteTrigger(t);
  });
  var hora = Math.max(0, Math.min(23, Number(ajuste_('HORA_BUSQUEDA', 7)) || 7));
  ScriptApp.newTrigger('buscarDiario').timeBased().everyDays(1).atHour(hora).inTimezone(zonaHoraria_()).create();
  return hora;
}

/**
 * Si falta la búsqueda diaria, la pone sola.
 *
 * Se llama en cada petición de la app, así nadie tiene que acordarse de usar
 * el menú. Para no mirar los disparadores en cada petición, se apunta en la
 * caché durante 6 horas que ya está comprobado.
 */
function asegurarDisparadorSiFalta_() {
  try {
    var cache = CacheService.getScriptCache();
    if (cache.get('DISPARADOR_OK')) return;
    if (!hayDisparador_()) {
      asegurarDisparador_();
      registrar_('SERVIDOR', 'ACTIVA LA BÚSQUEDA DIARIA', 'A LAS ' + ajuste_('HORA_BUSQUEDA', 7) + ':00');
    }
    cache.put('DISPARADOR_OK', '1', 21600);
  } catch (e) {
    console.error('No se pudo poner la búsqueda diaria: ' + e);
  }
}

function hayDisparador_() {
  return ScriptApp.getProjectTriggers().some(function (t) { return t.getHandlerFunction() === 'buscarDiario'; });
}

function configurar() {
  var ui = interfaz_();

  var r0 = ui.prompt('Avisos — correo',
    'Correos que reciben el aviso diario, separados por comas.\n' +
    'Ahora: ' + correosDeAviso_() + '\n\nDéjalo vacío para no cambiarlo.', ui.ButtonSet.OK_CANCEL);
  if (r0.getSelectedButton() !== ui.Button.OK) return;
  if (r0.getResponseText().trim()) guardarAjuste_('AVISAR_EMAIL', r0.getResponseText().trim());

  var r1 = ui.prompt('Telegram — token del bot',
    'Pega el token que te dio @BotFather (formato 123456789:AA...).\n' +
    'Déjalo vacío para no cambiarlo (o si todavía no hay bot).', ui.ButtonSet.OK_CANCEL);
  if (r1.getSelectedButton() !== ui.Button.OK) return;
  if (r1.getResponseText().trim()) setProp_(PROP.TELEGRAM_TOKEN, r1.getResponseText().trim());

  var r2 = ui.prompt('Telegram — ID del grupo o persona',
    'Puedes pegar la dirección de Telegram Web entera: de\n' +
    'web.telegram.org/k/#-5487407711 se queda con -5487407711.\n' +
    'Varios, separados por comas.\n\nDéjalo vacío para no cambiarlo.', ui.ButtonSet.OK_CANCEL);
  if (r2.getSelectedButton() !== ui.Button.OK) return;
  if (r2.getResponseText().trim()) {
    setProp_(PROP.TELEGRAM_CHAT, r2.getResponseText().split(',').map(idDeChat_).join(','));
  }

  probarAvisos();
}

/** Enseña la dirección de la aplicación web, para pasársela a la app. */
function verDireccion() {
  var url = '';
  try { url = ScriptApp.getService().getUrl(); } catch (e) { url = ''; }
  mostrar_(NOMBRE_APP, url
    ? 'Dirección de la app (pégala en la app la primera vez):\n\n' + url
    : 'Todavía no está publicada.\n\nImplementar → Nueva implementación → Aplicación web\n' +
      '(Ejecutar como: Yo · Quién tiene acceso: Cualquier usuario).');
}

function verEstado() {
  var ayudas = leerAyudas_();
  var cuenta = {};
  ayudas.forEach(function (f) {
    var est = f[columnaAyudas_('ESTADO') - 1] || '—';
    cuenta[est] = (cuenta[est] || 0) + 1;
  });
  var usuarios = usuarios_();
  var sinPin = usuarios.filter(function (u) { return !u.pin; }).map(function (u) { return u.nombre; });
  var repetidos = pinsRepetidos_();
  var url = '';
  try { url = ScriptApp.getService().getUrl(); } catch (e) { url = ''; }

  var lineas = [
    'Versión del código: ' + VERSION_CODIGO,
    'Hoja de datos: ' + libro_().getName(),
    'Aplicación web: ' + (url ? '✅ publicada' : '❌ sin publicar (Implementar → Nueva implementación)'),
    'Búsqueda diaria: ' + (hayDisparador_() ? '✅ a las ' + ajuste_('HORA_BUSQUEDA', 7) + ':00' : '❌ apagada (menú 1)'),
    'Última búsqueda: ' + (ajuste_('ULTIMA_BUSQUEDA', '') || '— todavía ninguna'),
    'Correo de avisos: ' + (correosDeAviso_() || '❌ sin configurar'),
    'Telegram: ' + (getProp_(PROP.TELEGRAM_TOKEN) && getProp_(PROP.TELEGRAM_CHAT) ? '✅ configurado' : '— sin configurar'),
    'Último fallo de Telegram: ' + (getProp_(PROP.TELEGRAM_ERROR) || '—'),
    '',
    'Usuarios activos: ' + usuarios.length + (sinPin.length ? ' (⚠️ sin PIN: ' + sinPin.join(', ') + ')' : ''),
    'PIN repetidos: ' + (repetidos.length ? '⚠️ ' + repetidos.join(' · ') + ' (cada persona necesita uno distinto)' : '✅ ninguno'),
    'Ayudas en la hoja: ' + ayudas.length
  ];
  Object.keys(cuenta).sort().forEach(function (k) { lineas.push('  · ' + k + ': ' + cuenta[k]); });
  mostrar_(NOMBRE_APP + ' — Estado', lineas.join('\n'));
}

/** La pestaña 📖 LÉEME: lo justo para usar la hoja sin preguntar a nadie. */
function crearLeeme_() {
  var h = hoja_(HOJAS.LEEME, true);
  var texto = [
    ['📖 APP-SUBVENCIONES — CÓMO FUNCIONA ESTA HOJA'],
    [''],
    ['Esta hoja es la base de datos de la app. Si la web falla, aquí está todo.'],
    [''],
    ['PESTAÑAS'],
    ['AYUDAS: una fila por convocatoria. ESTADO, EMPRESA y NOTAS se cambian desde la app o aquí a mano.'],
    ['USUARIOS: quién entra en la app. NOMBRE y un PIN de 4 números, DISTINTO para cada persona: en la app se entra sólo con el PIN. El PIN se oculta solo. NO en ACTIVO para quitar a alguien.'],
    ['REGISTRO: quién cambió qué y cuándo. No hace falta tocarla.'],
    ['AJUSTES: correo de los avisos y hora de la búsqueda. ULTIMA_BUSQUEDA no se toca.'],
    [''],
    ['QUÉ PASA SOLO'],
    ['Cada mañana se buscan ayudas nuevas en la Base de Datos Nacional de Subvenciones (Estado, Canarias, Cabildo de Tenerife, Arico y Granadilla).'],
    ['Las nuevas se apuntan en AYUDAS como NUEVA y llega un aviso por correo (y por Telegram si está configurado).'],
    ['ENCAJA = abierta y para empresas. REVISAR = falta un dato o es una ayuda directa al sector. NO = cerrada o para otra entidad.'],
    [''],
    ['MENÚ ' + NOMBRE_MENU],
    ['1. Crear/actualizar estructura: después de pegar código nuevo o cambiar la hora en AJUSTES.'],
    ['2. Configurar avisos: correos y bot de Telegram.'],
    ['3. Buscar ayudas nuevas ahora: no hace falta esperar a mañana.'],
    ['Ver estado de la configuración: dice si todo está en marcha y qué falta.'],
    [''],
    ['Versión del código: ' + VERSION_CODIGO]
  ];
  h.clear();
  h.getRange(1, 1, texto.length, 1).setValues(texto).setWrap(true).setVerticalAlignment('top');
  h.setColumnWidth(1, 900);
  h.getRange(1, 1).setFontSize(16).setFontWeight('bold').setFontColor('#195036');
  [5, 11, 16].forEach(function (f) { h.getRange(f, 1).setFontWeight('bold').setFontColor('#195036'); });
}
