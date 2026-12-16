# Salto de páginas para Shodan (extensión Chrome / Edge)

Añade un campo **«Ir a página»** a los paginadores del tipo `67 de 196` con botones `<` y `>`.
Está pensada para los listados de Shodan, donde la URL no cambia al pasar de página y no puedes ir directamente a la página que quieres.
Solo se activa en las páginas de Shodan; en el resto de webs no hace nada.

## Instalación

1. Abre `chrome://extensions` (o `edge://extensions`).
2. Activa el **Modo desarrollador**.
3. Pulsa **Cargar descomprimida** y elige esta carpeta (`salto-paginas`).
4. Recarga la página del listado en Shodan.

Junto al paginador aparecerá: `[ Pág. ] [Ir] ☐ Directo`.

## Uso

Escribe el número de página y pulsa **Ir** o Enter. Mientras salta, el botón cambia a **Parar** por si quieres cortarlo.

- **Modo normal (clics automáticos):** pulsa `>` o `<` por ti. Espera solo lo justo a que cambie el contador antes del siguiente clic, sin pausas fijas. Es el modo más fiable.
- **Modo Directo** (marca la casilla): pulsa `>` una sola vez, pero cambia la petición que Shodan manda al servidor para pedir directamente la página destino (`page`, `pageIndex`, `offset`, `start`, `skip`…). El salto es instantáneo. Si Shodan no usa un parámetro reconocible, vuelve sola a los clics automáticos.
  En algunos listados el contador puede seguir mostrando la página siguiente aunque se vean los datos de la página destino. En ese caso la extensión te lo indica.

## Archivos

- `manifest.json`: configuración de la extensión (Manifest V3).
- `content.js`: detecta el paginador, dibuja el campo y hace los saltos.
- `interceptor.js`: se ejecuta en la propia página y reescribe la petición en el modo Directo.
- `content.css`: estilos del campo.

## Probarla con la página de ejemplo

En la carpeta `demo` hay un `demo.html` que imita el paginador (`661 - 670 de 1954` · `< 67 de 196 >`).
Para que la extensión funcione en ese archivo local:

1. En `chrome://extensions`, pulsa **Detalles** en «Salto de páginas para Shodan».
2. Activa **Permitir acceso a las URL de archivo**.
3. Abre `demo.html` con doble clic. Escribe una página en el campo y pulsa **Ir**.

En la demo solo funciona el modo normal (clics automáticos), porque la página no hace peticiones a ningún servidor. El modo Directo solo se puede probar en Shodan.
