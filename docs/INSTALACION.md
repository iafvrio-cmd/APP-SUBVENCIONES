# INSTALACIÓN DEL SERVIDOR (UNA SOLA VEZ, 5 MINUTOS)

Esto lo hace **una persona, una vez**, con la cuenta de Google dueña de la hoja.
Después nadie tiene que tocar nada: la búsqueda de ayudas se hace sola cada mañana.

## PASO ÚNICO: PEGAR EL CÓDIGO Y PUBLICARLO

1. Abre la hoja de Google **APP SUBVENCIONES - DATOS**.
2. Arriba, pulsa **Extensiones → Apps Script**. Se abre una pestaña nueva.
3. Borra todo lo que aparezca escrito y **pega el contenido entero** del archivo
   [`instalacion/CODIGO_COMPLETO.gs`](../instalacion/CODIGO_COMPLETO.gs).
   Pulsa el icono del disquete (**Guardar**).
4. Arriba, en el desplegable de funciones, elige **INSTALAR** y pulsa **▶ Ejecutar**.
   - Google pedirá permiso: **Revisar permisos → elige tu cuenta → Configuración avanzada →
     Ir a APP SUBVENCIONES (no seguro) → Permitir**. Es normal: el código es vuestro.
5. Arriba a la derecha: **Implementar → Nueva implementación**.
   - En el engranaje ⚙ elige **Aplicación web**.
   - **Ejecutar como:** Yo.
   - **Quién tiene acceso:** Cualquier usuario.
   - Pulsa **Implementar** y **copia la URL** que termina en `/exec`.
6. Manda esa URL a José (o pégala en la app la primera vez que se abre). **Listo.**

## QUÉ HACE SOLO A PARTIR DE AHÍ

- **Cada mañana a las 7:00** busca ayudas nuevas en la Base de Datos Nacional de Subvenciones
  (Estado, Gobierno de Canarias, Cabildo de Tenerife, Arico y Granadilla), las apunta en la
  pestaña **AYUDAS** y avisa por correo (y por Telegram cuando se configure).
- Los **PIN** que se escriben en la pestaña **USUARIOS** se ocultan solos al momento.
- Si la web se cae, **todo está en la hoja**: pestaña AYUDAS (estado, empresa y notas de cada ayuda)
  y pestaña REGISTRO (quién cambió qué y cuándo).

## TAREAS HABITUALES (SIN PROGRAMAR NADA)

| QUIERO… | QUÉ HAGO |
|---|---|
| Añadir una persona | Pestaña USUARIOS: escribir NOMBRE y PIN de 4 números. El PIN se oculta solo. |
| Quitar a una persona | Pestaña USUARIOS: escribir NO en la columna ACTIVO. |
| Cambiar quién recibe el correo diario | Pestaña CONFIG: fila AVISAR_EMAIL, correos separados por comas. |
| Buscar ayudas ya mismo | Menú **SUBVENCIONES → BUSCAR AYUDAS NUEVAS AHORA** (o en la app: MÁS → BUSCAR). |
| Cambiar la hora de la búsqueda | Pestaña CONFIG: HORA_BUSQUEDA. Después menú SUBVENCIONES → INSTALAR. |

## SI SE ACTUALIZA EL CÓDIGO

Repetir los pasos 2 y 3 (pegar el código nuevo y guardar) y luego
**Implementar → Gestionar implementaciones → ✏ Editar → Versión: Nueva → Implementar**.
Así la URL no cambia y los móviles siguen funcionando.
