# Notas para trabajar en este proyecto

- Idioma: todo en español (interfaz, código, comentarios, documentación).
- Interfaz: TODO EN MAYÚSCULAS, letra grande, botones grandes. Debe funcionar sin conexión y responder en menos de 3 segundos.
- Usuarios no técnicos: cualquier instalación o ajuste debe poder hacerse en un solo paso y explicarse con frases cortas.
- Base de datos: hoja de Google "APP SUBVENCIONES" (la que lleva el script) (pestañas AYUDAS, USUARIOS, REGISTRO, AJUSTES y 📖 LÉEME). La hoja siempre debe poder usarse sola si la web falla.
- Servidor: Google Apps Script, por partes en `apps-script/NN_Nombre.gs`. Tras cambiarlo, regenerar con `node tools/generar-fichero-unico.mjs`.
- ENTREGA DEL SERVIDOR: SIEMPRE como UN SOLO FICHERO `instalacion/APP-SUBVENCIONES.gs` (mismo formato que APP-TECNICO.gs del usuario): cabecera ═══ con "CÓMO INSTALARLO" y "DESPUÉS", secciones `/* === 00_Config.gs ===...=== */` de 82 caracteres, `VERSION_CODIGO` sellada al generar, menú `💶 APP-SUBVENCIONES` con pasos numerados, pestaña 📖 LÉEME, secretos en Propiedades del Script, ajustes no secretos en la pestaña AJUSTES, mensajes con `mostrar_()`. Mandar el fichero .gs al usuario, no otro formato.
- Al cambiar archivos de `web/`, subir `VERSION` en `web/sw.js` para que los móviles cojan la versión nueva.
- El repositorio es PÚBLICO: nunca subir PIN, NIF, correos, tokens de Telegram ni datos internos de las empresas. Esos datos viven en la hoja de Google.
- Zona: Arico y Granadilla de Abona (Tenerife, Canarias). Cultivos: pimiento, calabacín, berenjena, tomate, col, repollo, papa; a veces sandía, melón, cebolla.
- CAMBIOS EN LA HOJA: los hace Claude directamente con el conector de Google Sheets (buscar en Drive la hoja "APP SUBVENCIONES", la que lleva el script). No pedir al usuario que ejecute menús ni código para modificar la hoja.
- La app ya apunta al servidor publicado (`web/config.js`). Si se cambia el código del servidor, el usuario pega el .gs nuevo y crea una versión nueva de la implementación (la URL no cambia).
