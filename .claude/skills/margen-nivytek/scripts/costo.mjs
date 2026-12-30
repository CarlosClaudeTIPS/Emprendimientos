#!/usr/bin/env node
// Costo en pesos de una oferta en dólares traída de Amazon (EE. UU.) a Colombia, con la regla de Nivytek.
// Uso: node costo.mjs <precioUSD> [--trm 3419.64] [--flete 8] [--iva 0.19] [--recargo 0.03] [--co 120000] [--json]
//   --co  precio al que se consigue en Colombia (opcional): aplica el tope del 88 %.
// Sin --trm lee trm.json del directorio actual si existe ({trm, recargo, iva, fleteUsd}).
import { readFileSync, existsSync } from 'node:fs';
const args = process.argv.slice(2); const usd = parseFloat(args[0]);
if (!(usd > 0)) { console.error('uso: node costo.mjs <precioUSD> [--trm N] [--flete USD] [--iva 0.19] [--recargo 0.03] [--co COP] [--json]'); process.exit(1); }
const opt = (k, d) => { const i = args.indexOf('--' + k); return i > 0 && args[i + 1] != null ? parseFloat(args[i + 1]) : d; };
const f = existsSync('trm.json') ? JSON.parse(readFileSync('trm.json', 'utf8')) : {};
const trm = opt('trm', f.trm ?? 3500), recargo = opt('recargo', f.recargo ?? 0.03), iva = opt('iva', f.iva ?? 0.19), flete = opt('flete', f.fleteUsd ?? 8), co = opt('co', 0);
// IVA del 19 % sobre el valor en aduana (producto + flete de referencia + ~1 % de seguro). Arancel 0 % hasta US$200 desde EE. UU.
const baseIva = usd + flete + usd * 0.01; const ivaUsd = usd > 200 ? NaN : baseIva * iva;
const costo = Math.round((usd + ivaUsd) * trm * (1 + recargo));
const r900 = (x) => Math.ceil(x / 1000) * 1000 - 100;
let sugerido = r900(costo + 30000), nota = 'costo + 30.000 (incluye los $10.000 de domicilio en Bogotá)';
if (co > 0) { const tope = Math.floor(co * 0.88 / 1000) * 1000 - 100; if (tope < sugerido) { sugerido = tope; nota = 'tope del 88 % del precio en Colombia'; } }
const ganancia = sugerido - costo; const sinMargen = co > 0 && ganancia < 15000; const comprarYa = !sinMargen && costo <= 160000 && ganancia >= 25000;
const out = { usd, trm, recargo, flete, iva, baseIvaUsd: +baseIva.toFixed(2), ivaUsd: +ivaUsd.toFixed(2), ivaPctSobreProducto: +(ivaUsd / usd * 100).toFixed(1), costo, sugerido, nota, ganancia, precioColombia: co || null, sinMargen, comprarYa, mayorA200: usd > 200 };
if (args.includes('--json')) { console.log(JSON.stringify(out, null, 2)); process.exit(0); }
const cop = (n) => '$' + Math.round(n).toLocaleString('es-CO');
console.log(`US$${usd} → costo ${cop(costo)}  (IVA ${iva * 100} % sobre US$${baseIva.toFixed(2)} = US$${ivaUsd.toFixed(2)}, ${out.ivaPctSobreProducto} % del producto; TRM ${trm} + ${recargo * 100} %)`);
if (usd > 200) console.log('⚠ Más de US$200: paga arancel del 10 % además del IVA; no está modelado aquí.');
console.log(`Precio sugerido ${cop(sugerido)} (${nota}) · ganancia ${cop(ganancia)}${co ? ` · en Colombia ${cop(co)}` : ''}`);
console.log(sinMargen ? '⛔ Sin margen frente al precio en Colombia.' : comprarYa ? '🛒 Cumple «Comprar ya» (costo ≤ 160.000 y ganancia ≥ 25.000).' : '📦 Solo por encargo (no cumple «Comprar ya»).');
