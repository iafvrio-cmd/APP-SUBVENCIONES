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
