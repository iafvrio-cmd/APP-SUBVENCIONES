# APP SUBVENCIONES

Aplicación web para **Frutas y Verduras Río SLU** (producción agrícola) y **Hortalizas El Salitrero SL**
(comercialización), en Arico (Tenerife). Vigila cada día las subvenciones nuevas, avisa al equipo y lleva
el seguimiento de plazos y solicitudes.

- **Se usa desde el iPhone o el ordenador**: es una web que se instala en la pantalla de inicio
  (Safari → Compartir → Añadir a pantalla de inicio).
- **Funciona sin cobertura**: todo queda guardado en el móvil y se envía solo al volver la conexión.
- **Rápida**: los datos están en el propio móvil; buscar es instantáneo.
- **La base de datos es una hoja de Google**: si la web falla, todo se puede ver y editar en la hoja.

## PARTES

| Carpeta | Qué es |
|---|---|
| `web/` | La aplicación (HTML, CSS y JavaScript, sin dependencias). Se publica en GitHub Pages. |
| `backend/` | El servidor en Google Apps Script: usuarios con PIN, lectura y escritura de la hoja, búsqueda diaria y avisos. |
| `instalacion/CODIGO_COMPLETO.gs` | Todo el servidor en un solo archivo para pegar en Apps Script. Se genera con `node tools/empaquetar.js`. |
| `docs/INSTALACION.md` | Guía de instalación paso a paso (una sola vez). |
| `tools/` | Utilidades: probar el buscador desde un ordenador y empaquetar el servidor. |

## DE DÓNDE SALEN LAS AYUDAS

De la **Base de Datos Nacional de Subvenciones** (BDNS, infosubvenciones.es), donde publican Estado,
Gobierno de Canarias, Cabildo de Tenerife y ayuntamientos. El buscador (`backend/Buscador.gs`):

1. Revisa todo lo publicado para Canarias y Tenerife, y busca por temas en lo estatal.
2. Se queda con lo que toca a la zona (Estado, Canarias, Cabildo de Tenerife, Arico, Granadilla).
3. Clasifica por temas: riego, invernadero, maquinaria, energía, digitalización, contratación, exportación, agrícola.
4. Mira la ficha de cada convocatoria y la marca como **ENCAJA** (abierta, para empresas),
   **REVISAR** (falta algún dato o es una ayuda directa al sector) o **NO** (cerrada, para otra entidad o para particulares).

Probar el buscador en un ordenador con Node.js:

```bash
node tools/probar-buscador.js 2026-11-01 resultado.json
```

## DISEÑO

Todo en mayúsculas, letra grande y contraste alto para leer al sol. Estética "Teide al amanecer" con los
colores de las dos empresas (verdes y azul de Río, ámbar de Salitrero) y los cultivos de la finca.
Pantalla principal: radar de ayudas nuevas y tarjetas que se deslizan (derecha = interesa, izquierda = descartar).
