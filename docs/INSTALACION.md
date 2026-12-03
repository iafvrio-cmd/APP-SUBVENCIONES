# INSTALACIÓN DEL SERVIDOR (UNA SOLA VEZ, 5 MINUTOS)

Todo el servidor va en **un solo fichero**: [`instalacion/APP-SUBVENCIONES.gs`](../instalacion/APP-SUBVENCIONES.gs).
Las instrucciones están también al principio del propio fichero.

1. Abre la hoja de cálculo y ve a **Extensiones → Apps Script**.
2. Borra lo que haya en el fichero que sale por defecto (Código.gs).
3. Pega **TODO** el fichero `APP-SUBVENCIONES.gs` ahí dentro.
4. Guarda (el icono del disquete o **Ctrl+S**).
5. Vuelve a la hoja de cálculo y recárgala (**F5**).
6. Aparece el menú **💶 APP-SUBVENCIONES**. Pulsa **1. Crear/actualizar estructura**.
   - Google pedirá permisos la primera vez. Sale un aviso porque el script es vuestro y no está
     verificado: entra por **Configuración avanzada → Ir a (nombre del proyecto)**. Es normal.

## DESPUÉS

- **Implementar → Nueva implementación → ⚙ Aplicación web.**
  Ejecutar como: **Yo** · Quién tiene acceso: **Cualquier usuario**.
  Copia la URL que termina en `/exec`: es la que usa la app del móvil
  (también sale en el menú → **Ver la dirección de la app**).
- Menú → **2. Configurar avisos (correo y Telegram)**.
- Menú → **Ver estado de la configuración**: dice qué falta, si falta algo.

## TAREAS HABITUALES (SIN PROGRAMAR NADA)

| QUIERO… | QUÉ HAGO |
|---|---|
| Añadir una persona | Pestaña USUARIOS: NOMBRE y un PIN de 4 números DISTINTO al de los demás (en la app se entra sólo con el PIN). |
| Quitar a una persona | Pestaña USUARIOS: NO en la columna ACTIVO. |
| Cambiar quién recibe el correo | Menú → 2. Configurar avisos (o AJUSTES → AVISAR_EMAIL). |
| Buscar ayudas ya mismo | Menú → 3. Buscar ayudas nuevas ahora (o en la app: MÁS → BUSCAR). |
| Cambiar la hora de la búsqueda | AJUSTES → HORA_BUSQUEDA y luego menú → 1. Crear/actualizar estructura. |

## AL PEGAR UNA VERSIÓN NUEVA

Pega, guarda, menú → **1. Crear/actualizar estructura**, y luego
**Implementar → Gestionar implementaciones → ✏ → Versión: Nueva → Implementar**.
Así la URL no cambia y los móviles siguen funcionando.
