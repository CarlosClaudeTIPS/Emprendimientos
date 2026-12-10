/* Construye el sitio completo para Vercel en dist/:
     /            portal de la marca, una puerta por sección (portal/site)
     /icfes/      app ICFES (saber11-prep, construida con Vite)
     /docentes/   apoyo docente (estático)
     /tienda/     tienda (estática)
   Uso: npm run build   (Vercel lo ejecuta solo en cada push a main) */
import { rmSync, cpSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { execSync } from "node:child_process";
const run = (cmd, cwd) => execSync(cmd, { stdio: "inherit", cwd });
// Instala las dependencias del ICFES si faltan o si cambió su package-lock (Vercel reutiliza node_modules entre builds).
const huella = createHash("sha1").update(readFileSync("saber11-prep/package-lock.json")).digest("hex");
const marca = "saber11-prep/node_modules/.lock-sha1";
if (!existsSync("saber11-prep/node_modules") || !existsSync(marca) || readFileSync(marca, "utf8") !== huella) {
  run("npm ci --no-audit --no-fund", "saber11-prep");
  writeFileSync(marca, huella);
}
run("node portal/build.mjs");
rmSync("dist", { recursive: true, force: true });
cpSync("portal/dist", "dist", { recursive: true });
console.log("Sitio completo en dist/: portal, icfes, docentes y tienda");
