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
