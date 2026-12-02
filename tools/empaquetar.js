// Junta el código del servidor en UN solo archivo para pegarlo en Google Apps Script.
// Uso: node tools/empaquetar.js
const fs = require('fs');
const partes = ['backend/Codigo.gs', 'backend/Buscador.gs'].map((f) =>
  '// ======================= ' + f + ' =======================\n' +
  fs.readFileSync(f, 'utf8').replace(/\nif \(typeof module !== 'undefined'\) \{[\s\S]*?\n\}\n?$/, '\n'));
const cabecera = '/* APP SUBVENCIONES · CÓDIGO COMPLETO DEL SERVIDOR\n' +
  ' * NO EDITAR AQUÍ: se genera con  node tools/empaquetar.js  a partir de la carpeta backend/.\n' +
  ' * Copiar TODO este texto y pegarlo en Extensiones > Apps Script de la hoja "APP SUBVENCIONES - DATOS". */\n\n';
fs.writeFileSync('instalacion/CODIGO_COMPLETO.gs', cabecera + partes.join('\n'));
console.log('instalacion/CODIGO_COMPLETO.gs', fs.statSync('instalacion/CODIGO_COMPLETO.gs').size, 'bytes');
