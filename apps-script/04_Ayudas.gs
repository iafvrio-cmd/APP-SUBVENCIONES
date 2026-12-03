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
