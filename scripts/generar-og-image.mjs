// Genera public/og-image.jpg (1200x630): la imagen que se ve al compartir la tienda por WhatsApp, Instagram, etc.
//
// Uso:  node scripts/generar-og-image.mjs
//
// No necesita instalar nada: dibuja una página HTML y le saca una foto con Edge o Chrome (el que tengas
// instalado) por el protocolo DevTools. Usa las mismas fuentes de la tienda (están en node_modules).
//
// Para usar tu logo: poné el archivo en public/ (por ejemplo public/logo.png) y completá LOGO abajo.
// Con LOGO, la imagen muestra tu logo en lugar de la ilustración del mate.

import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";

const LOGO = null; // ej.: "public/logo.png"
const COLORES = { fondo: "#16231A", panel: "#22341F", crema: "#F7F2E8", oro: "#C9A66B", cobre: "#C08A5B" };

const raiz = path.resolve(import.meta.dirname, "..");
const fuente = (pkg, archivo) => pathToFileURL(path.join(raiz, "node_modules/@fontsource-variable", pkg, "files", archivo)).href;

// Ilustración simple de un mate con bombilla (mismo dibujo que el favicon, más grande)
const mate = `
<svg viewBox="0 0 64 64" width="330" height="330" xmlns="http://www.w3.org/2000/svg">
  <path d="M41 6l4 1.5-8 28-4-1.5z" fill="${COLORES.oro}"/>
  <rect x="18" y="25" width="28" height="5" rx="2" fill="${COLORES.crema}"/>
  <path d="M19 30h26c2 8 5 13 5 20 0 6-8 9-18 9s-18-3-18-9c0-7 3-12 5-20z" fill="${COLORES.crema}"/>
  <path d="M24 38c0 6 2 10 8 11" fill="none" stroke="${COLORES.cobre}" stroke-width="2" stroke-linecap="round" opacity=".55"/>
</svg>`;
const dibujo = LOGO
  ? `<img src="${pathToFileURL(path.join(raiz, LOGO)).href}" style="width:330px;height:330px;object-fit:contain" />`
  : mate;

const html = `<!doctype html><meta charset="utf-8"><style>
  @font-face { font-family: "Cormorant"; src: url("${fuente("cormorant-garamond", "cormorant-garamond-latin-wght-normal.woff2")}"); font-weight: 300 700; }
  @font-face { font-family: "Jost"; src: url("${fuente("jost", "jost-latin-wght-normal.woff2")}"); font-weight: 100 900; }
  * { margin: 0; box-sizing: border-box; }
  body { width: 1200px; height: 630px; background: ${COLORES.fondo}; color: ${COLORES.crema}; overflow: hidden; position: relative;
         display: flex; align-items: center; padding: 0 100px; gap: 70px; }
  .marco { position: absolute; inset: 28px; border: 2px solid ${COLORES.oro}; opacity: .55; }
  .circulo { width: 400px; height: 400px; border-radius: 50%; background: ${COLORES.panel}; display: grid; place-items: center; flex: none; }
  h1 { font-family: "Cormorant"; font-weight: 600; font-size: 190px; line-height: 1; letter-spacing: 2px; }
  h1 span { color: ${COLORES.oro}; }
  .regla { width: 120px; height: 3px; background: ${COLORES.oro}; margin: 22px 0 26px; }
  p { font-family: "Jost"; font-weight: 400; font-size: 38px; letter-spacing: 6px; text-transform: uppercase; color: ${COLORES.crema}; opacity: .88; line-height: 1.35; }
</style>
<div class="marco"></div>
<div class="circulo">${dibujo}</div>
<div><h1>Ronda<span>.</span></h1><div class="regla"></div><p>Mates, yerbas<br>y accesorios</p></div>`;

// ---- Buscar Edge o Chrome ----
const candidatos = [
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
];
const navegador = candidatos.find((c) => fs.existsSync(c));
if (!navegador) throw new Error("No encontré Edge ni Chrome. Instalá uno o agregá su ruta en 'candidatos'.");

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "og-"));
const archivoHtml = path.join(tmp, "og.html");
fs.writeFileSync(archivoHtml, html);

const puerto = 9400 + Math.floor(Math.random() * 400);
const proceso = spawn(navegador, ["--headless=new", "--disable-gpu", `--remote-debugging-port=${puerto}`, `--user-data-dir=${path.join(tmp, "perfil")}`, "about:blank"], { stdio: "ignore" });
const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

try {
  let paginas = [];
  for (let i = 0; i < 60 && !paginas.some((t) => t.type === "page"); i++) {
    try { paginas = await (await fetch(`http://127.0.0.1:${puerto}/json`)).json(); } catch { /* todavía no arrancó */ }
    await esperar(250);
  }
  const ws = new WebSocket(paginas.find((t) => t.type === "page").webSocketDebuggerUrl);
  await new Promise((r) => (ws.onopen = r));
  let n = 0;
  const espera = new Map();
  ws.onmessage = (m) => { const d = JSON.parse(m.data); espera.get(d.id)?.(d); };
  const enviar = (method, params = {}) => new Promise((r) => { const id = ++n; espera.set(id, r); ws.send(JSON.stringify({ id, method, params })); });

  await enviar("Emulation.setDeviceMetricsOverride", { width: 1200, height: 630, deviceScaleFactor: 1, mobile: false });
  await enviar("Page.navigate", { url: pathToFileURL(archivoHtml).href });
  await esperar(1500);
  await enviar("Runtime.evaluate", { expression: "document.fonts.ready", awaitPromise: true });

  // Menos de 300 KB: baja la calidad hasta que entre
  let calidad = 92, bytes;
  do {
    const foto = await enviar("Page.captureScreenshot", { format: "jpeg", quality: calidad, clip: { x: 0, y: 0, width: 1200, height: 630, scale: 1 } });
    bytes = Buffer.from(foto.result.data, "base64");
    calidad -= 6;
  } while (bytes.length > 290 * 1024 && calidad > 40);

  const destino = path.join(raiz, "public/og-image.jpg");
  fs.writeFileSync(destino, bytes);
  console.log(`Listo: ${destino} (1200x630, ${(bytes.length / 1024).toFixed(0)} KB)`);
  ws.close();
} finally {
  proceso.kill();
  await esperar(300);
  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch { /* Windows: el navegador aún suelta archivos; es una carpeta temporal */ }
}
