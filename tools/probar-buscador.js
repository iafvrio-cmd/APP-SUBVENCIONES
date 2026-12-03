// Prueba el buscador en un ordenador: node tools/probar-buscador.js 2026-09-01 salida.json
const { execFileSync } = require('child_process');
const fs = require('fs');
const B = require('../apps-script/02_Buscador.gs');
const desde = new Date((process.argv[2] || new Date(Date.now() - 7 * 864e5).toISOString().slice(0, 10)) + 'T00:00:00');
const http = (url) => {
  for (let i = 0; i < 3; i++) {
    try { return JSON.parse(execFileSync('curl', ['-s', '-m', '40', url], { maxBuffer: 1 << 26 }).toString()); }
    catch (e) { /* reintento */ }
  }
  return null;
};
const res = B.buscarSubvenciones_(http, desde, new Date());
fs.writeFileSync(process.argv[3] || 'resultado.json', JSON.stringify(res, null, 1));
const c = (k) => res.filter((r) => r.encaje === k).length;
console.log(`TOTAL ${res.length} · ENCAJA ${c('ENCAJA')} · REVISAR ${c('REVISAR')} · NO ${c('NO')}`);
