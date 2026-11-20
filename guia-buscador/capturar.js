// Genera las capturas de la extensión que usa la guía (imagenes/*.png).
// Uso: LANGUAGE=es node capturar.js <carpeta temporal>
// Necesita Playwright y Chromium (en el entorno de Claude Code: /opt/node-tools y /opt/pw-browsers).
// portal.png (listado de amenazas del portal real, con las marcas en rojo) no se genera aquí: es una captura del usuario.
const fs = require("fs");
const path = require("path");
const { chromium } = require(process.env.PLAYWRIGHT || "/opt/node-tools/node_modules/playwright");
const CHROME = process.env.CHROME || "/opt/pw-browsers/chromium-1243/chrome-linux64/chrome";

const GUIA = __dirname;
const EXTENSION = path.join(GUIA, "..", "buscador-referencias");
const IMAGENES = path.join(GUIA, "imagenes");
const TMP = process.argv[2];
const marco = "outline:3px solid #e0262f!important;outline-offset:2px!important;border-radius:4px";

// Copia de la extensión con (o sin) el permiso sobre el portal ya concedido.
function copiaExtension(nombre, conPermiso) {
  const destino = path.join(TMP, nombre);
  fs.rmSync(destino, { recursive: true, force: true });
  fs.cpSync(EXTENSION, destino, { recursive: true, filter: (f) => !f.endsWith(".pdf") });
  if (conPermiso) {
    const m = JSON.parse(fs.readFileSync(path.join(destino, "manifest.json"), "utf8"));
    m.host_permissions = ["https://cybersecurity.telefonica.com/*", "https://*.telefonica.com/*"];
    fs.writeFileSync(path.join(destino, "manifest.json"), JSON.stringify(m, null, 2));
  }
  return destino;
}

async function lanzar(ext) {
  const ctx = await chromium.launchPersistentContext("", {
    headless: true, executablePath: CHROME, deviceScaleFactor: 2, locale: "es-ES",
    args: ["--headless=new", `--disable-extensions-except=${ext}`, `--load-extension=${ext}`, "--lang=es-ES"]
  });
  let [sw] = ctx.serviceWorkers();
  if (!sw) sw = await ctx.waitForEvent("serviceworker");
  return { ctx, id: sw.url().split("/")[2] };
}

(async () => {
  // Ventana de la extensión con referencias pegadas (incluida una de caso, que se convierte en su amenaza).
  let { ctx, id } = await lanzar(copiaExtension("ext_permiso", true));
  let p = await ctx.newPage();
  await p.setViewportSize({ width: 444, height: 600 });
  await p.goto(`chrome-extension://${id}/popup.html`);
  await p.waitForTimeout(400);
  await p.fill("#texto", "CARR-D-213114\nA28046316-D-132-0001\nCAF-D-17317\nILUNION-D-36116\nXYZ-D-1");
  await p.waitForTimeout(300);
  await p.addStyleTag({ content: `body{padding:14px!important} #texto,#lista,#abrir{${marco}}` });
  await p.screenshot({ path: path.join(IMAGENES, "popup.png"), fullPage: true });

  // Configuración: modo de búsqueda y pasos.
  p = await ctx.newPage();
  await p.setViewportSize({ width: 1000, height: 6000 });
  await p.goto(`chrome-extension://${id}/options.html`);
  await p.waitForTimeout(500);
  await p.addStyleTag({ content: `.barra{position:static!important} #caja-enlace,#caja-pasos > table:first-of-type{${marco}}` });
  const h1 = await p.locator("h1").boundingBox();
  const finPasos = await p.locator("#anadirPaso").boundingBox();
  await p.screenshot({ path: path.join(IMAGENES, "opciones.png"),
    clip: { x: 0, y: h1.y - 10, width: 1000, height: finPasos.y + finPasos.height - h1.y + 20 } });

  // Clientes filtrados por "carr".
  await p.addStyleTag({ content: "#caja-enlace,#caja-pasos > table{outline:none!important}" });
  await p.setViewportSize({ width: 1000, height: 1400 });
  await p.fill("#filtro", "carr");
  await p.waitForTimeout(200);
  await p.addStyleTag({ content: `#clientes tr:not([hidden]){${marco}}` });
  await p.locator("fieldset", { has: p.locator("legend", { hasText: "Clientes" }) }).screenshot({ path: path.join(IMAGENES, "clientes.png") });

  // Casillas "clic real" y "una a una".
  await p.setViewportSize({ width: 1000, height: 6000 });
  await p.addStyleTag({ content: `#clientes tr{outline:none!important} label:has(#clicReal),label:has(#enSecuencia){${marco}}` });
  const c1 = await p.locator("#esperaEntrePasosMs").boundingBox();
  const c2 = await p.locator("#enSecuencia").boundingBox();
  await p.screenshot({ path: path.join(IMAGENES, "casillas.png"), clip: { x: 0, y: c1.y - 40, width: 1000, height: c2.y - c1.y + 70 } });

  // Página de extensiones con el modo de desarrollador activado.
  p = await ctx.newPage();
  await p.setViewportSize({ width: 1200, height: 450 });
  await p.goto("chrome://extensions");
  await p.waitForTimeout(800);
  await p.evaluate(() => {
    const toggle = document.querySelector("extensions-manager").shadowRoot
      .querySelector("extensions-toolbar").shadowRoot.querySelector("#devMode");
    if (!toggle.checked) toggle.click();
  });
  await p.waitForTimeout(800);
  await p.evaluate((marco) => {
    const m = document.querySelector("extensions-manager");
    const tb = m.shadowRoot.querySelector("extensions-toolbar").shadowRoot;
    for (const el of [tb.querySelector("#loadUnpacked"), tb.querySelector("#devMode")]) if (el) el.style.cssText += ";" + marco;
    const item = m.shadowRoot.querySelector("extensions-item-list").shadowRoot.querySelector("extensions-item");
    if (item) item.style.cssText += ";" + marco;
    // Tapa el texto promocional de la columna lateral (cambia con cada versión de Chrome y sale cortado).
    const tapa = document.createElement("div");
    tapa.style.cssText = "position:fixed;left:0;top:212px;width:258px;height:250px;background:#fff;z-index:99999";
    document.body.append(tapa);
  }, marco);
  await p.waitForTimeout(300);
  await p.screenshot({ path: path.join(IMAGENES, "extensiones.png") });
  await ctx.close();

  // Ventana de la extensión sin el permiso: botón "Permitir acceso".
  ({ ctx, id } = await lanzar(copiaExtension("ext_sin_permiso", false)));
  p = await ctx.newPage();
  await p.setViewportSize({ width: 444, height: 300 });
  await p.goto(`chrome-extension://${id}/popup.html`);
  await p.waitForTimeout(400);
  await p.fill("#texto", "CAF-D-17317");
  await p.addStyleTag({ content: `body{padding:14px!important} #portal{${marco}}` });
  await p.screenshot({ path: path.join(IMAGENES, "permiso.png"), fullPage: true });
  await ctx.close();
})();
