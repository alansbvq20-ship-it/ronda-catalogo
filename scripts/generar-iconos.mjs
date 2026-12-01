// Genera los íconos PNG de la app a partir de la marca (carpeta marca/):
//   public/icons/icon-192.png, icon-512.png, icon-maskable-512.png y public/apple-touch-icon.png
//
// Uso:  node scripts/generar-iconos.mjs
//
// No instala nada: dibuja cada ícono en una página y le saca una foto con Edge o Chrome (DevTools).
// El "maskable" lleva el mate más chico, con margen de seguridad: Android lo recorta en círculo o cuadrado redondeado.

import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";

const raiz = path.resolve(import.meta.dirname, "..");
const icono = pathToFileURL(path.join(raiz, "marca/icono-ronda.svg")).href;
const FONDO = "#22341F"; // el mismo verde del ícono, para que el margen del maskable no se note

/** tamaño final, archivo y cuánto del lado ocupa el dibujo (1 = todo; menos = margen alrededor) */
const iconos = [
  { size: 192, file: "public/icons/icon-192.png", scale: 1 },
  { size: 512, file: "public/icons/icon-512.png", scale: 1 },
  { size: 512, file: "public/icons/icon-maskable-512.png", scale: 0.74 }, // zona segura: ~80% central
  { size: 180, file: "public/apple-touch-icon.png", scale: 1 },
];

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

const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "iconos-"));
const puerto = 9400 + Math.floor(Math.random() * 400);
const proceso = spawn(navegador, ["--headless=new", "--disable-gpu", `--remote-debugging-port=${puerto}`, `--user-data-dir=${path.join(tmp, "perfil")}`, "about:blank"], { stdio: "ignore" });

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

  for (const { size, file, scale } of iconos) {
    const lado = Math.round(size * scale);
    const html = `<!doctype html><style>*{margin:0}body{width:${size}px;height:${size}px;background:${FONDO};display:grid;place-items:center;overflow:hidden}img{width:${lado}px;height:${lado}px}</style><img src="${icono}">`;
    const archivo = path.join(tmp, "icono.html");
    fs.writeFileSync(archivo, html);
    await enviar("Emulation.setDeviceMetricsOverride", { width: size, height: size, deviceScaleFactor: 1, mobile: false });
    await enviar("Page.navigate", { url: pathToFileURL(archivo).href });
    await esperar(700);
    const foto = await enviar("Page.captureScreenshot", { format: "png", clip: { x: 0, y: 0, width: size, height: size, scale: 1 } });
    const destino = path.join(raiz, file);
    fs.writeFileSync(destino, Buffer.from(foto.result.data, "base64"));
    console.log(`Listo: ${file} (${size}x${size})`);
  }
  ws.close();
} finally {
  proceso.kill();
  await esperar(300);
  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch { /* Windows: el navegador aún suelta archivos; es una carpeta temporal */ }
}
