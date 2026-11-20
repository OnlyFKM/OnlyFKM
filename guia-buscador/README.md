# Fuentes de la guía rápida

Fuentes de `buscador-referencias/Guia_Rapida_BuscadorReferencias.pdf`.

- `guia.html`: contenido y diseño de la guía (A4, plantilla de guía rápida de Telefónica).
- `imagenes/`: portada, logo y capturas. `portal.png` es una captura del portal real con las marcas en rojo;
  el resto las genera `capturar.js` a partir de la extensión.
- `capturar.js`: vuelve a hacer las capturas de la extensión (`LANGUAGE=es node capturar.js <carpeta temporal>`).
- `generar-pdf.js`: genera el PDF en la carpeta de la extensión y avisa si algún contenido llega al pie de página
  (`node generar-pdf.js`).

Ambos scripts usan Playwright y Chromium (rutas por defecto del entorno de Claude Code; se cambian con las variables
`PLAYWRIGHT` y `CHROME`).
