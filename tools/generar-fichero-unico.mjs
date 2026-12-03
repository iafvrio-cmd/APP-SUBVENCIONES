// Junta apps-script/*.gs en UN solo fichero para pegar en Google Apps Script:
//   instalacion/APP-SUBVENCIONES.gs
// Uso: node tools/generar-fichero-unico.mjs
import fs from 'node:fs';
import path from 'node:path';

const CARPETA = 'apps-script';
const SALIDA = 'instalacion/APP-SUBVENCIONES.gs';
const ANCHO = 82;

const ahora = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Atlantic/Canary', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit'
}).format(new Date()).replace(',', '');

const cabecera = `/**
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
`;

const ficheros = fs.readdirSync(CARPETA).filter((f) => f.endsWith('.gs')).sort();
const partes = ficheros.map((f) => {
  let codigo = fs.readFileSync(path.join(CARPETA, f), 'utf8');
  // Lo que sólo sirve para probar en Node no va a Apps Script.
  codigo = codigo.replace(/\nif \(typeof module !== 'undefined'\) \{[\s\S]*?\n\}\n?$/, '\n');
  if (f === '00_Config.gs') codigo = codigo.replace(/var VERSION_CODIGO = '[^']*';/, `var VERSION_CODIGO = '${ahora}';`);
  const titulo = `/* === ${f} `;
  const linea = titulo + '='.repeat(ANCHO - titulo.length - 3) + ' */';
  return linea + '\n\n' + codigo.trim() + '\n';
});

fs.mkdirSync(path.dirname(SALIDA), { recursive: true });
fs.writeFileSync(SALIDA, cabecera + '\n' + partes.join('\n\n'));
console.log(`${SALIDA} · ${ficheros.length} partes · versión ${ahora}`);
