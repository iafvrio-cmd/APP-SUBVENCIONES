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
