// Genera la guía en PDF (A4) a partir de guia.html y la deja en la carpeta de la extensión.
// Uso: node generar-pdf.js
// Comprueba además que ningún contenido llega al pie de su página.
const path = require("path");
const { chromium } = require(process.env.PLAYWRIGHT || "/opt/node-tools/node_modules/playwright");
const CHROME = process.env.CHROME || "/opt/pw-browsers/chromium-1243/chrome-linux64/chrome";
const SALIDA = path.join(__dirname, "..", "buscador-referencias", "Guia_Rapida_BuscadorReferencias.pdf");

(async () => {
  const navegador = await chromium.launch({ executablePath: CHROME });
  const pagina = await navegador.newPage();
  await pagina.goto("file://" + path.join(__dirname, "guia.html"));
  await pagina.waitForTimeout(500);

  // Margen libre (mm) entre el contenido de cada página y su pie: negativo = se solapa.
  const margenes = await pagina.evaluate(() =>
    [...document.querySelectorAll(".pagina")].map((pg, i) => {
      const pie = pg.querySelector(".pie-pagina");
      const limite = pie ? pie.getBoundingClientRect().top : pg.getBoundingClientRect().bottom;
      const fondo = Math.max(...[...pg.children].filter((c) => c !== pie).map((c) => c.getBoundingClientRect().bottom));
      return { pagina: i + 1, libre_mm: Math.round((limite - fondo) / 3.78) };
    })
  );
  console.log(margenes.map((m) => `p${m.pagina}: ${m.libre_mm} mm`).join(" | "));
  const solapadas = margenes.filter((m) => m.libre_mm < 0);
  if (solapadas.length) console.error("¡Contenido sobre el pie en las páginas:", solapadas.map((m) => m.pagina).join(", "));

  await pagina.pdf({ path: SALIDA, format: "A4", printBackground: true, margin: { top: 0, right: 0, bottom: 0, left: 0 } });
  await navegador.close();
  console.log("PDF:", SALIDA);
  process.exit(solapadas.length ? 1 : 0);
})();
