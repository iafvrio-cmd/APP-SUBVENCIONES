# Notas para trabajar en este proyecto

- Idioma: todo en español (interfaz, código, comentarios, documentación).
- Interfaz: TODO EN MAYÚSCULAS, letra grande, botones grandes. Debe funcionar sin conexión y responder en menos de 3 segundos.
- Usuarios no técnicos: cualquier instalación o ajuste debe poder hacerse en un solo paso y explicarse con frases cortas.
- Base de datos: hoja de Google "APP SUBVENCIONES - DATOS" (pestañas AYUDAS, USUARIOS, REGISTRO, CONFIG). La hoja siempre debe poder usarse sola si la web falla.
- Servidor: Google Apps Script (`backend/`). Tras cambiarlo, regenerar `instalacion/CODIGO_COMPLETO.gs` con `node tools/empaquetar.js`.
- Al cambiar archivos de `web/`, subir `VERSION` en `web/sw.js` para que los móviles cojan la versión nueva.
- El repositorio es PÚBLICO: nunca subir PIN, NIF, correos, tokens de Telegram ni datos internos de las empresas. Esos datos viven en la hoja de Google.
- Zona: Arico y Granadilla de Abona (Tenerife, Canarias). Cultivos: pimiento, calabacín, berenjena, tomate, col, repollo, papa; a veces sandía, melón, cebolla.
