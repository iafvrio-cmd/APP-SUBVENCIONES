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
