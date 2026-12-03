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
var VERSION_CODIGO = 'sin generar';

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
