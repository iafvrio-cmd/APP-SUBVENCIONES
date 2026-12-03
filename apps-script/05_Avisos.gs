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
