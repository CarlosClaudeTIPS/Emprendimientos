#!/usr/bin/env node
/**
 * Genera "Administración Nivytek": página privada (artefacto compartido con quien Carlos invite)
 * con inventario, costos y ganancia, combos, por encargo, vendidos, el Ranking de ofertas para
 * decidir qué traer, registro de pedidos y vista por cliente. Las decisiones (publicar, precio,
 * descuento) y los pedidos se guardan en la base de datos del artefacto; la rutina las aplica a la hoja.
 * Uso: node scripts/inventario-artefacto.mjs <salida.html> [costos.json] [ranking.json] [candidatos.json] [combos-sugeridos.json]
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const raiz = dirname(dirname(fileURLToPath(import.meta.url)));
const salida = process.argv[2] || join(raiz, '..', 'inventario.html');
const costosPath = process.argv[3] || '';
const rankingPath = process.argv[4] || '';
const candidatosPath = process.argv[5] || '';
const leer = (f) => JSON.parse(readFileSync(join(raiz, f), 'utf8'));
const config = leer('data/config.json');
const catalogo = leer('data/catalogo.json');
const encargo = leer('data/encargo.json');
const combos = existsSync(join(raiz, 'data/combos.json')) ? leer('data/combos.json') : { combos: [] };
const pendientes = existsSync(join(raiz, 'data/encargo-pendientes.json')) ? leer('data/encargo-pendientes.json') : { productos: [] };
const privado = costosPath && existsSync(costosPath) ? JSON.parse(readFileSync(costosPath, 'utf8')) : { costos: {} };
const ranking = rankingPath && existsSync(rankingPath) ? JSON.parse(readFileSync(rankingPath, 'utf8')) : { filas: [] };
const candidatos = candidatosPath && existsSync(candidatosPath) ? JSON.parse(readFileSync(candidatosPath, 'utf8')) : [];
const sugeridosPath = process.argv[6] || '';
const sugeridos = sugeridosPath && existsSync(sugeridosPath) ? JSON.parse(readFileSync(sugeridosPath, 'utf8')) : [];
const costoDe = (id) => { const c = (privado.costos || {})[id]; return typeof c === 'number' ? c : null; };
/* Dólar del día (TRM certificada por la Superfinanciera, vía datos.gov.co) + 3 % de costos de compra (regla de Carlos, 7/12/2026).
 * trm.json vive junto a ranking.json: {trm, vigencia, recargo}. El costo de cada oferta en USD se recalcula aquí con ese factor;
 * la hoja guarda el costo del día en que se anotó, el panel siempre muestra el de hoy. */
const trmPath = rankingPath ? join(dirname(rankingPath), 'trm.json') : '';
const trm = trmPath && existsSync(trmPath) ? JSON.parse(readFileSync(trmPath, 'utf8')) : { trm: 3500, recargo: 0.03, vigencia: 'fija (sin trm.json)' };
const recargo = trm.recargo ?? 0.03; const factorUsd = trm.trm * (1 + recargo);
const trmTxt = `dólar a $${Math.round(trm.trm).toLocaleString('es-CO')} (TRM ${String(trm.vigencia || '').replace(/</g, '')}) + ${Math.round(recargo * 100)} % de costos de compra`;
const costoRk = (r) => r.precioOferta > 0 ? Math.round(r.precioOferta * factorUsd) : (r.costo || null);
/* Precio sugerido: lo que diga la hoja (col. N); si no, costo + 30.000 redondeado a .900, y nunca más del 88 % del precio en Colombia cuando se conoce */
const sugeridoRk = (r) => { if (r.sugerido) return r.sugerido; const c = costoRk(r); if (!c) return null; let sg = Math.ceil((c + 30000) / 1000) * 1000 - 100; if (r.precioCo) { const tope = Math.floor(r.precioCo * 0.88 / 1000) * 1000 - 100; if (tope < sg && tope > c + 10000) sg = tope; } return sg; };

/* Fotos externas (Amazon, Telegram) → data: URI. El visor de artefactos bloquea imágenes de otros sitios (CSP),
 * así que se incrustan en miniatura (Amazon _AC_UL200_). Si una no baja, la tarjeta queda "sin imagen". */
const cacheImg = new Map();
async function incrustar(url) {
  if (!url || /^data:/.test(url)) return url || '';
  const u = String(url).replace(/\._[A-Z0-9_,]+_\.(jpg|jpeg|png|webp)/i, '._AC_UL200_.$1').split('?')[0];
  if (cacheImg.has(u)) return cacheImg.get(u);
  let d = '';
  try {
    const r = await fetch(u, { headers: { 'user-agent': 'Mozilla/5.0', accept: 'image/*' }, signal: AbortSignal.timeout(15000) });
    if (r.ok) { const b = Buffer.from(await r.arrayBuffer()); if (b.length && b.length <= 400000) d = 'data:' + (r.headers.get('content-type') || 'image/jpeg').split(';')[0] + ';base64,' + b.toString('base64'); }
  } catch (e) { d = ''; }
  cacheImg.set(u, d); return d;
}
async function incrustarTodo(lista, campo) { for (let i = 0; i < lista.length; i += 8) await Promise.all(lista.slice(i, i + 8).map(async (x) => { x[campo] = await incrustar(x[campo]); })); }
await incrustarTodo(ranking.filas || [], 'imagen');
await incrustarTodo(candidatos, 'foto');
await incrustarTodo(pendientes.productos || [], 'foto');


const noop = () => { };
const el = () => ({ style: {}, classList: { add: noop, remove: noop, toggle: noop }, setAttribute: noop, removeAttribute: noop, appendChild: noop, addEventListener: noop, querySelector: () => null, querySelectorAll: () => [], innerHTML: '' });
const sb = { console, setTimeout, clearTimeout, URL, URLSearchParams, encodeURIComponent, decodeURIComponent, Math, Date, JSON, Number, String, Object, Array, Promise, isNaN, parseInt,
  location: { href: 'https://tienda.nivytek.com/', origin: 'https://tienda.nivytek.com', pathname: '/', search: '', hostname: 'tienda.nivytek.com', protocol: 'https:' },
  localStorage: { getItem: () => null, setItem: noop, removeItem: noop }, navigator: {},
  document: Object.assign(el(), { documentElement: { style: { setProperty: noop } }, head: el(), body: el(), createElement: el, getElementsByTagName: () => [el()] }) };
sb.window = sb; vm.runInNewContext(readFileSync(join(raiz, 'js/app.js'), 'utf8'), sb);
const T = sb.Tienda; T.slugs = leer('data/slugs.json');
T.agregarEncargo(catalogo, encargo); T.agregarCombos(catalogo, combos);
catalogo.productos = catalogo.productos.map(T.normalizarProducto);
T.datos = { config, catalogo };

const dataUri = (ruta) => { if (!ruta) return ''; const f = join(raiz, ruta.replace(/\.jpg$/, '-400.webp')); return existsSync(f) ? 'data:image/webp;base64,' + readFileSync(f).toString('base64') : ''; };
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const precio = (n) => n == null ? '—' : '$' + Math.round(Number(n) || 0).toLocaleString('es-CO');
const slug = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
const hoy = new Date().toLocaleDateString('es-CO', { timeZone: 'America/Bogota', day: 'numeric', month: 'long', year: 'numeric' });

const items = catalogo.productos.filter(p => p.visible !== false).map(p => {
  const estado = T.vendido(p) ? 'vendido' : !p.disponible ? 'agotado' : p.esCombo ? 'combo' : p.modalidad === 'encargo' ? 'encargo' : 'stock';
  const costo = p.esCombo ? (p.componentes.every(c => costoDe(c) != null) ? p.componentes.reduce((s, c) => s + costoDe(c), 0) : null) : costoDe(p.id);
  return { id: p.id, nombre: p.nombre, cat: (T.categoria(p.categoria) || {}).nombre || 'Otros', precio: p.precio, costo, unidades: p.stock, estado, foto: dataUri((p.imagenes || [])[0] || ''), url: 'https://tienda.nivytek.com/p/' + (p.slug || (T.slugs || {})[p.id] || String(p.id).replace(/^ya-/, '')) + '.html', componentes: p.esCombo ? p.incluye : null, descuento: p.esCombo ? ((combos.combos.find(k => k.id === p.id) || {}).descuento || 10) : null,
    partes: p.esCombo ? p.componentes.map(c => { const q = catalogo.productos.find(x => x.id === c) || {}; return { id: c, nombre: q.nombre || c, precio: q.precio || 0 }; }) : null };
}).concat((pendientes.productos || []).map(p => ({ id: p.id, nombre: p.nombre, cat: p.categoria || 'Otros', precio: Number(String(p.precio).replace(/\D/g, '')), costo: costoDe(p.id), unidades: null, estado: 'pendiente', foto: p.foto || '', url: '', componentes: null })));

const E = { stock: ['En stock', 'ok'], combo: ['Combo', 'combo'], encargo: ['Por encargo', 'enc'], pendiente: ['Por encargo · sin publicar', 'pend'], vendido: ['Vendido', 'off'], agotado: ['Agotado', 'off'] };
const enStock = items.filter(f => f.estado === 'stock');
const unidades = enStock.reduce((s, f) => s + (f.unidades || 0), 0);
const valor = enStock.reduce((s, f) => s + (f.unidades || 0) * f.precio, 0);
const invertido = enStock.reduce((s, f) => s + (f.unidades || 0) * (f.costo || 0), 0);
const resumen = [['Unidades en stock', unidades], ['Valor a precio de venta', precio(valor)], ['Costo del inventario', precio(invertido)], ['Ganancia si se vende todo', precio(valor - invertido)], ['Combos publicados', items.filter(f => f.estado === 'combo').length], ['Vendidos', items.filter(f => f.estado === 'vendido').length]];

/* Calificación de Amazon (estrellas, opiniones, comprados el mes pasado) por producto: resenas-rk.json, alimentado desde la pestaña
 * «Opiniones» de la hoja (la llena Carlos o su chat con Chrome; la rutina no abre Amazon). Clave: id publicado o primeros 40 caracteres del nombre. */
const opPath = rankingPath ? join(dirname(rankingPath), 'resenas-rk.json') : '';
const opiniones = opPath && existsSync(opPath) ? (JSON.parse(readFileSync(opPath, 'utf8')).opiniones || {}) : {};
const claveOp = (n) => String(n || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim().slice(0, 40);
const opinionDe = (id, nombre) => opiniones[id] || opiniones[claveOp(nombre)] || Object.values(opiniones).find(o => claveOp(o.producto) === claveOp(nombre)) || null;
const fmtMiles = (n) => Number(n).toLocaleString('es-CO');
const opinionHtml = (o) => o ? `<span class="opin">⭐ <b>${esc(String(o.estrellas))}</b>${o.opiniones ? ` · ${fmtMiles(o.opiniones)} opiniones` : ''}${o.comprados ? ` · ${esc(o.comprados)}` : ''}<small> (${esc(o.fuente || 'Amazon')}${o.fecha ? ', ' + esc(o.fecha) : ''})</small></span>` : `<span class="opin sin">⭐ Calificación: sin dato (anótala en la pestaña «Opiniones» de la hoja)</span>`;
/* Carpetas de Drive por producto (drive-carpetas.json, privado) para el botón «Fotos en Drive» */
const dcPath = rankingPath ? join(dirname(rankingPath), 'drive-carpetas.json') : '';
const driveCarp = dcPath && existsSync(dcPath) ? JSON.parse(readFileSync(dcPath, 'utf8')) : { raiz: '1NhJyb8LRwfW-bAzQYVpe-cJkBGmqlo45', carpetas: {} };
const driveDe = (id) => (driveCarp.carpetas || {})[id] ? 'https://drive.google.com/drive/folders/' + driveCarp.carpetas[id] : '';
const ENLACES = [['📁 Drive: Fotos tienda Nivytek', 'https://drive.google.com/drive/folders/' + driveCarp.raiz], ['📋 Control fotos (hoja)', 'https://docs.google.com/spreadsheets/d/1m1vI1PVkYpc2KIuLPcT_rlCTLbAcxF7hPgxuHE19x5s/edit#gid=1247927642'], ['🗂 Publicado en tienda (hoja)', 'https://docs.google.com/spreadsheets/d/1m1vI1PVkYpc2KIuLPcT_rlCTLbAcxF7hPgxuHE19x5s/edit'], ['⭐ Opiniones (hoja de ofertas)', 'https://docs.google.com/spreadsheets/d/1-H2GxsV-VQvNfkviPzt4o9isKisANDwe8iSypy6SLaw/edit#gid=2074847203'], ['📊 Ranking de ofertas (hoja)', 'https://docs.google.com/spreadsheets/d/1-H2GxsV-VQvNfkviPzt4o9isKisANDwe8iSypy6SLaw/edit'], ['🛍 Tienda', 'https://tienda.nivytek.com/']];
/* Pestaña Fotos del panel: copia de 'Control fotos' (control-fotos.json, lo refresca la rutina) + archivos de Drive ya publicados que se pueden borrar */
const cfPath = rankingPath ? join(dirname(rankingPath), 'control-fotos.json') : '';
const controlFotos = cfPath && existsSync(cfPath) ? JSON.parse(readFileSync(cfPath, 'utf8')) : { filas: [], borrables: [] };
const fotoDeId = (id) => { const q = catalogo.productos.find(x => x.id === id); return q ? dataUri((q.imagenes || [])[0] || '') : ''; };
const fuentesPath = rankingPath ? join(dirname(rankingPath), 'fuentes.json') : '';
const fuentes = fuentesPath && existsSync(fuentesPath) ? (JSON.parse(readFileSync(fuentesPath, 'utf8')).fuentes || {}) : {};
/* Fecha en que cada ficha entró a la tienda (publicados.json, sacado del historial de git de tienda/p/<slug>.html) */
const publicadosPath = rankingPath ? join(dirname(rankingPath), 'publicados.json') : '';
const publicados = publicadosPath && existsSync(publicadosPath) ? (JSON.parse(readFileSync(publicadosPath, 'utf8')).porSlug || {}) : {};
const fechaPub = (f) => publicados[String(f.url || '').split('/').pop().replace(/\.html$/, '')] || '';
/* Datos de la oferta de un producto publicado: fila del Ranking (AA «Publicado … · id») y, si no, link de compra de la col. Q de 'Publicado en tienda' (fuentes.json) */
const fuenteDe = (id) => { const r = ranking.filas.find(r => String(r.publicado || '').includes('· ' + id)) || ranking.filas.find(r => String(r.publicado || '').includes(id)); const q = fuentes[id]; if (!r && !q) return null; return Object.assign({ producto: '' }, r || {}, q && q.link ? { linkCompra: q.link, validaHasta: q.validaHasta } : {}, q && q.precioCo && !(r && r.precioCo) ? { precioCo: q.precioCo, precioCoFuente: q.precioCoFuente || '' } : {}, q && q.precioCoNota && !(r && r.precioCo) ? { precioCoNota: q.precioCoNota } : {}, { enRanking: !!r }); };
/* Por encargo: si el costo guardado (col. S, lo último verificado) supera en más del 15 % el costo de la oferta original (US$ × TRM + 3 %),
 * la tarjeta sale en gris con la subida; si el margen quedó corto (< $25.000) pide actualizar el precio (Carlos, 7/12/2026) */
const subidaDe = (f) => { if (f.estado !== 'encargo' && f.estado !== 'pendiente') return null; const o = fuenteDe(f.id); if (!o || !(o.precioOferta > 0) || f.costo == null) return null; const co = Math.round(o.precioOferta * factorUsd); if (f.costo <= co * 1.15) return null; const margen = (f.precio || 0) - f.costo; return { co, pct: Math.round((f.costo / co - 1) * 100), margen, sug: Math.ceil((f.costo + 40000) / 1000) * 1000 - 100, urgente: margen < 25000 }; };
const fila = (f) => `<article class="it${subidaDe(f) ? ' subio' : ''}" data-estado="${f.estado}" data-cat="${esc(f.cat)}" data-txt="${esc((f.nombre + ' ' + f.cat).toLowerCase())}">
  <div class="foto">${f.foto ? `<img src="${f.foto}" alt="${esc(f.nombre)}" loading="lazy" width="120" height="120">` : '<span class="sinfoto">sin foto</span>'}</div>
  <div class="info"><span class="cat">${esc(f.cat)}${driveDe(f.id) ? ` · <a class="drv" href="${driveDe(f.id)}" target="_blank" rel="noopener">📁 Fotos en Drive</a>` : ''}</span><h3>${f.url ? `<a href="${esc(f.url)}" target="_blank" rel="noopener">${esc(f.nombre)}</a>` : esc(f.nombre)}</h3>${(f.estado === 'encargo' || f.estado === 'pendiente') ? opinionHtml(opinionDe(f.id, (fuenteDe(f.id) || {}).producto || f.nombre)) : ''}
  ${f.partes ? `<ul class="partes">${f.partes.map(x => `<li><span>${esc(x.nombre)}</span><b>${precio(x.precio)}</b></li>`).join('')}<li class="suma"><span>Por separado</span><b class="p-suma" data-suma="${f.partes.reduce((s, x) => s + x.precio, 0)}">${precio(f.partes.reduce((s, x) => s + x.precio, 0))}</b></li><li class="suma"><span>En combo (<span class="p-desc">${f.descuento}</span> % menos)</span><b class="p-combo">${precio(f.precio)}</b></li></ul>` : f.componentes ? `<p class="comp">Incluye: ${esc(f.componentes.join(' + '))}</p>` : ''}
  <div class="meta"><span class="pill ${E[f.estado][1]}">${E[f.estado][0]}</span>${f.estado === 'combo' && f.partes ? pillModalidad(f.partes.map(x => x.id)) : ''}<span class="precio">${precio(f.precio)}</span><span class="uni">${f.unidades != null ? (f.unidades === 1 ? '1 unidad' : f.unidades + ' unidades') : (f.estado === 'stock' ? 'unidades sin dato' : f.estado === 'vendido' ? '0 unidades' : 'llega en máx. 15 días')}</span>
  <span class="costo">Costo ${precio(f.costo)}${f.costo != null ? ` · Ganancia <b>${precio(f.precio - f.costo)}</b>` : ''}</span>${fechaPub(f) ? `<span class="pub">Publicado el ${esc(fechaPub(f))}</span>` : ''}</div>
  ${(f.estado === 'encargo' || f.estado === 'pendiente') ? (o => { const mp = String(fechaPub(f)).match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/); const dp = mp ? new Date(mp[3], mp[2] - 1, mp[1]) : null; const diasP = dp ? Math.round((ahora - dp) / 864e5) : null; const mo = String((o || {}).validaHasta || (o || {}).porque || '').match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/); const doo = mo ? new Date(mo[3], mo[2] - 1, mo[1]) : null; const diasO = doo ? Math.round((ahora - doo) / 864e5) : null; const viejo = (diasO != null && diasO > 30) || (diasP != null && diasP > 30); return (diasP != null || diasO != null) ? `<p class="sube${viejo ? ' viejo' : ''}">${viejo ? '⏰ ' : '📅 '}${diasP != null ? `Lleva ${diasP} días publicado (desde el ${esc(mp[0])})` : ''}${diasO != null ? `${diasP != null ? ' · ' : ''}oferta del ${esc(mo[0])}, hace ${diasO} días` : ''}.${viejo ? ' <b>Oferta vieja: comprueba el precio con el link antes de ofrecerlo; si no sigue, desmarca «Publicado» para bajarlo.</b>' : ''}</p>` : ''; })(fuenteDe(f.id)) : ''}
  ${(f.estado === 'encargo' || f.estado === 'pendiente') ? (o => { const sug = o && (o.sugerido || o.precioOferta > 0) ? sugeridoRk(Object.assign({}, o, { costo: f.costo })) : (f.costo != null ? Math.ceil((f.costo + 40000) / 1000) * 1000 - 100 : null); const co = o && o.precioOferta > 0 ? Math.round(o.precioOferta * factorUsd) : null; return `<div class="meta rkdatos"><span class="precio">Precio sugerido ${precio(sug)}</span><span class="costo">${co ? `Costo con la oferta ${precio(co)} <small>(US$${esc(String(o.precioOferta))} × $${Math.round(trm.trm).toLocaleString('es-CO')} + ${Math.round(recargo * 100)} %)</small>` : (o && o.enRanking ? 'Costo con la oferta: sin dato en el Ranking' : `Costo según la hoja ${precio(f.costo)} <small>(no viene del Ranking, sin precio en dólares)</small>`)}${o && o.precioCo ? ` · En Colombia ~${precio(o.precioCo)}${o.precioCoFuente ? ` <small title="${esc(o.precioCoFuente)}">(${esc(String(o.precioCoFuente).split(',')[0].slice(0, 40))})</small>` : ''}` : (o && o.precioCoNota ? ` · <small>Sin comparable en Colombia</small>` : ' · <b class="pend-co">Precio en Colombia: buscándolo ahora</b>')}${o && o.puntaje ? ` · puntaje ${o.puntaje}` : ''}</span></div>`; })(fuenteDe(f.id)) : ''}
  ${(sb => sb ? `<p class="sube">📈 Subió de precio: con la oferta costaba ${precio(sb.co)}, lo último verificado es ${precio(f.costo)} (+${sb.pct} %).${sb.urgente ? ` <b>⚠ Actualiza el precio: quedan ${precio(sb.margen)} de ganancia; sugerido ${precio(sb.sug)}.</b> La rutina lo sube sola en la pasada de las 8 si no lo cambias antes.` : ` La ganancia sigue bien (${precio(sb.margen)}), no hace falta cambiar el precio.`}</p>` : '')(subidaDe(f))}
  ${f.estado === 'combo' ? `<div class="decision" data-tipo="combo" data-key="cb-${esc(f.id)}" data-nombre="${esc(f.nombre)}"><label><input type="checkbox" class="d-pub" checked> Publicado</label><label>Descuento %<input type="number" class="d-desc" min="0" max="20" value="${f.descuento}"></label><span class="d-estado"></span></div>` : ''}
  ${(f.estado === 'pendiente' || f.estado === 'encargo') ? (o => o ? `<div class="verif">${o.link ? `<a class="btn-ver" href="${esc(o.link)}" target="_blank" rel="noopener">🔗 Abrir la oferta${o.canal ? ` (${esc(o.canal)})` : ''}</a>` : ''}${o.linkCompra && o.linkCompra !== o.link ? `<a class="btn-ver" href="${esc(o.linkCompra)}" target="_blank" rel="noopener">🛒 Ver el producto (link de compra)</a>` : ''}<a class="btn-ver sec" href="https://www.amazon.com/s?k=${encodeURIComponent(o.producto || f.nombre)}" target="_blank" rel="noopener">🔎 Buscar en Amazon</a><span class="uni">${o.precioOferta ? `Oferta: US$${esc(String(o.precioOferta))}` : ''}${o.cupon ? ` · cupón <b>${esc(o.cupon)}</b>` : ''}${o.validaHasta ? ` · oferta del ${esc(o.validaHasta)}` : ''}${o.estado ? ` · ${esc(o.estado)}` : ''}</span></div>${condHtml(o)}` : `<div class="verif"><a class="btn-ver sec" href="https://www.amazon.com/s?k=${encodeURIComponent(f.nombre)}" target="_blank" rel="noopener">🔎 Buscar en Amazon</a><span class="uni"><b class="pend-co">Sin link de la oferta en la hoja (col. Q)</b></span></div>`)(fuenteDe(f.id)) : ''}
  ${f.estado === 'stock' || f.estado === 'agotado' || f.estado === 'vendido' ? `<div class="decision" data-tipo="stock" data-key="st-${esc(f.id)}" data-nombre="${esc(f.nombre)}"><span class="modal"><label><input type="radio" name="e-${esc(f.id)}" class="d-est" value="disponible"${f.estado === 'stock' ? ' checked' : ''}> Disponible</label><label><input type="radio" name="e-${esc(f.id)}" class="d-est" value="agotado"${f.estado === 'agotado' ? ' checked' : ''}> Agotado (vienen más)</label><label><input type="radio" name="e-${esc(f.id)}" class="d-est" value="vendido"${f.estado === 'vendido' ? ' checked' : ''}> Vendido todo</label></span><label>Unidades ahora<input type="number" class="d-uni" min="0" value="${f.unidades ?? ''}"></label><label>En camino<input type="number" class="d-camino" min="0" value="${f.enCamino ?? ''}" placeholder="0"></label><span class="d-estado"></span></div>` : ''}
  ${f.estado === 'pendiente' || f.estado === 'encargo' ? `<div class="decision" data-tipo="catalogo" data-key="ct-${esc(f.id)}" data-nombre="${esc(f.nombre)}"><label><input type="checkbox" class="d-pub"${f.estado === 'encargo' ? ' checked' : ''}> ${f.estado === 'encargo' ? 'Publicado en la tienda (desmarca para bajarlo)' : 'Publicar en la tienda'}</label><button type="button" class="d-quitar" title="Lo baja de la tienda y lo saca de esta pestaña para siempre (queda Oculto en la hoja)">✕ Quitar</button>${f.estado === 'encargo' || f.estado === 'pendiente' ? `<label>Precio en la tienda $<input type="number" class="d-precio" min="0" step="100" value="${f.precio ?? ''}">${subidaDe(f) && subidaDe(f).urgente ? `<button type="button" class="usar-sug" data-sug="${subidaDe(f).sug}">poner ${precio(subidaDe(f).sug)}</button>` : ''}</label>` : ''}<span class="d-estado"></span></div>` : ''}</div>
</article>`;
const seccion = (id, titulo, lista, vacio) => `<section id="sec-${id}" class="sec" data-sec="${id}"><h2>${esc(titulo)}</h2>${lista.length ? `<div class="lista">${lista.map(fila).join('\n')}</div>` : `<p class="vacio">${esc(vacio)}</p>`}</section>`;

/* Cuidado de la piel: ofertas leídas de los canales públicos de Telegram (candidatos.json, privado) */
const cdFila = (c) => `<article class="it rk" data-txt="${esc((c.titulo + ' ' + c.canal).toLowerCase())}">
  <div class="foto">${c.foto ? `<img src="${esc(c.foto)}" alt="" loading="lazy" width="120" height="120" referrerpolicy="no-referrer">` : '<span class="sinfoto">sin imagen</span>'}</div>
  <div class="info"><span class="cat">${esc(c.canal)} · ${esc(c.fecha)}${c.cupon ? ` · cupón <b>${esc(c.cupon)}</b>` : ''}</span><h3>${esc(c.titulo)}</h3>
  <div class="meta"><span class="precio">Sugerido ${precio(c.sugerido)}</span><span class="costo">Costo ${precio(c.costo)} (US$${c.precioLista} sin descuento${c.precioOferta !== c.precioLista ? `, oferta US$${c.precioOferta}` : ''}) · Ganancia <b>${precio(c.ganancia)}</b></span>
  ${c.link ? `<a class="lnk" href="${esc(c.link)}" target="_blank" rel="noopener">Ver oferta</a>` : ''}</div></div>
</article>`;
const secPiel = `<section id="sec-piel" class="sec" data-sec="piel"><h2>Cuidado de la piel: ofertas recientes en Telegram</h2>
<p class="aviso">Ofertas de cuidado de la piel y el cuerpo vistas en los canales públicos (ClubGratis, ReviuDescuentos, DescuentosHome, DescuentosTech) en las últimas tres semanas. El costo usa el precio sin descuento con el ${trmTxt}; el sugerido deja unos $30.000 por unidad. Para traer alguno, dímelo o anótalo en la pestaña de su categoría en la hoja.</p>
${candidatos.length ? `<div class="lista">${candidatos.map(cdFila).join('\n')}</div>` : '<p class="vacio">Sin candidatos todavía.</p>'}</section>`;

/* Modalidad de un combo: todo disponible ya o lleva algo por encargo (pregunta de Carlos, 29/11/2026) */
const modalidadDe = (ids) => { const enc = ids.map(id => catalogo.productos.find(x => x.id === id)).filter(Boolean).filter(q => q.modalidad === 'encargo'); return enc.length ? { txt: 'Lleva por encargo: ' + enc.map(q => q.nombre.split(':')[0].slice(0, 40)).join(', '), clase: 'enc' } : { txt: 'Todo disponible ya', clase: 'ok' }; };
const pillModalidad = (ids) => { if (!ids.length) return ''; const m = modalidadDe(ids); return `<span class="pill ${m.clase}">${esc(m.txt)}</span>`; };

/* Ideas de combos: parejas de productos publicados que se venden juntos, por reglas de compatibilidad (Carlos, 29/11/2026) */
const etiquetar = (p) => { const n = (p.nombre || '').toLowerCase(), c = (T.categoria(p.categoria) || {}).id || ''; const t = new Set();
  if (/limpiador|cleanser|gel limpiador/.test(n)) t.add('limpiador'); if (/protector solar|spf|fps/.test(n)) t.add('protector'); if (/vitamina c/.test(n)) t.add('vitc');
  if (/pm|noche|hidratante facial|loción hidratante facial|crema hidratante/.test(n) && !/corporal/.test(n)) t.add('hidratante'); if (/azelaico|poros|exosome|exfol|salicílico|glicólico/.test(n)) t.add('tratamiento');
  if (/retinol/.test(n)) t.add('retinol'); if (/corporal|essentially|loción.*500|body/.test(n)) t.add('corporal'); if (/secador/.test(n)) t.add('secador'); if (/plancha|alisadora|moldeador|rizador/.test(n)) t.add('plancha');
  if (/cargador.*carro|carro/.test(n)) t.add('carro'); else if (/cargador|cable/.test(n)) t.add('cargador'); if (/cámara|camara/.test(n)) t.add('camara'); if (/rastreador|airtag|tag|buscar/.test(n)) t.add('rastreador');
  if (/tira|luces|led/.test(n)) t.add('luces'); if (/control|mando|dualsense|xbox/.test(n)) t.add('control'); if (/botella|termo|vaso|stanley/.test(n)) t.add('botella'); if (/licuadora|blast/.test(n)) t.add('licuadora');
  if (/echo|alexa|parlante/.test(n)) t.add('parlante'); t.add('cat:' + c); return t; };
const REGLAS = [
  [['limpiador', 'hidratante'], 'Limpieza e hidratación'], [['limpiador', 'protector'], 'Limpieza y sol'], [['hidratante', 'protector'], 'Hidratación y sol'], [['vitc', 'hidratante'], 'Día y noche'], [['vitc', 'protector'], 'Luminosidad y sol'],
  [['tratamiento', 'limpiador'], 'Piel limpia sin granitos'], [['tratamiento', 'protector'], 'Tratamiento y sol'], [['tratamiento', 'hidratante'], 'Tratamiento y calma'], [['corporal', 'limpiador'], 'Cuerpo y rostro'], [['corporal', 'hidratante'], 'Hidratación total'], [['corporal', 'protector'], 'Cuerpo y sol'],
  [['secador', 'plancha'], 'Peinado completo'], [['cargador', 'camara'], 'Casa conectada'], [['cargador', 'rastreador'], 'Nunca más sin carga ni llaves'], [['luces', 'control'], 'Setup gamer'], [['luces', 'camara'], 'Casa inteligente'],
  [['control', 'control'], 'Pareja gamer'], [['carro', 'cargador'], 'Carga en casa y en el carro'], [['carro', 'rastreador'], 'Carro y llaves siempre ubicados'], [['botella', 'licuadora'], 'Batidos para llevar'], [['parlante', 'luces'], 'Ambiente con Alexa'], [['parlante', 'cargador'], 'Rincón inteligente']];
const INCOMPATIBLES = [['retinol', 'tratamiento'], ['retinol', 'vitc'], ['vitc', 'tratamiento'], ['protector', 'protector'], ['limpiador', 'limpiador']];
const publicadosIdeas = catalogo.productos.filter(p => p.visible !== false && p.disponible && !p.esCombo && !T.vendido(p)).map(p => ({ id: p.id, nombre: p.nombre, categoria: p.categoria, precio: p.precio, costo: costoDe(p.id), imagenes: p.imagenes, origen: 'tienda' }));
/* También lo que Carlos podría comprar: ofertas del ranking vigentes, no publicadas, con puntaje ≥ 70 y costo conocido (precio = sugerido de la hoja o costo + 30.000) */
const catIdRk = (nombre) => { const c = catalogo.categorias.find(x => x.nombre === nombre || slug(x.nombre) === slug(nombre)); return c ? c.id : slug(nombre); };
const ofertasIdeas = (ranking.filas || []).filter(r => !r.publicado && (r.puntaje || 0) >= 70 && (costoRk(r) || 0) > 0 && !/vencid|subió|ya no/i.test(r.estado || '')).sort((a, b) => (b.puntaje || 0) - (a.puntaje || 0)).slice(0, 40)
  .map(r => ({ id: 'rk-' + r.fila, nombre: r.producto, categoria: catIdRk(r.categoria || ''), precio: sugeridoRk(r), costo: costoRk(r), imagenes: [], foto: r.imagen || '', origen: 'oferta', oferta: r }));
const poolIdeas = publicadosIdeas.concat(ofertasIdeas);
const yaExisten = new Set(combos.combos.map(k => k.componentes.slice().sort().join('|')).concat(sugeridos.map(k => String(k.componentes || '').split(/\s*,\s*/).sort().join('|'))));
const ideas = [];
for (let i = 0; i < poolIdeas.length; i++) for (let j = i + 1; j < poolIdeas.length; j++) {
  const a = poolIdeas[i], b = poolIdeas[j], ta = etiquetar(a), tb = etiquetar(b);
  if (a.origen === 'oferta' && b.origen === 'oferta' && a.oferta.producto.slice(0, 25) === b.oferta.producto.slice(0, 25)) continue;
  if (INCOMPATIBLES.some(([x, y]) => (ta.has(x) && tb.has(y)) || (ta.has(y) && tb.has(x)))) continue;
  const regla = REGLAS.find(([[x, y]]) => (ta.has(x) && tb.has(y)) || (ta.has(y) && tb.has(x)) && x !== y) || REGLAS.find(([[x, y]]) => x === y && ta.has(x) && tb.has(y));
  if (!regla) continue;
  const clave = [a.id, b.id].sort().join('|'); if (yaExisten.has(clave)) continue;
  const suma = (a.precio || 0) + (b.precio || 0), ca = a.costo, cb = b.costo, costo = ca != null && cb != null ? ca + cb : null;
  let desc = 10; if (costo != null) { desc = 5; for (let d = 20; d >= 5; d--) { if (Math.floor(suma * (1 - d / 100) / 1000) * 1000 - 100 - costo >= 50000) { desc = d; break; } } }
  const precioC = Math.floor(suma * (1 - desc / 100) / 1000) * 1000 - 100;
  ideas.push({ nombre: regla[1], ids: [a.id, b.id], partes: [a, b], suma, descuento: desc, precio: precioC, costo, ganancia: costo != null ? precioC - costo : null, fotos: [a.origen === 'oferta' ? a.foto : dataUri((a.imagenes || [])[0] || ''), b.origen === 'oferta' ? b.foto : dataUri((b.imagenes || [])[0] || '')], comprar: [a, b].filter(x => x.origen === 'oferta') });
}
ideas.sort((x, y) => (y.ganancia || 0) - (x.ganancia || 0));
{ const veces = {}; const sel = []; for (const c of ideas) { if (c.ids.every(id => (veces[id] || 0) < 3)) { sel.push(c); c.ids.forEach(id => { veces[id] = (veces[id] || 0) + 1; }); } } ideas.length = 0; ideas.push(...sel); }
const ideaFila = (c, k) => `<article class="it idea" data-estado="idea" data-cat="Combos" data-txt="${esc((c.nombre + ' ' + c.partes.map(p => p.nombre).join(' ')).toLowerCase())}" data-componentes="${esc(JSON.stringify(c.partes.map(p => p.nombre)))}" data-nombre="${esc(c.nombre)}">
  <div class="foto fotos2">${c.fotos.map((f, i) => f ? `<img src="${f}" alt="${esc(c.partes[i].nombre)}" loading="lazy" width="60" height="60">` : '<span class="sinfoto">?</span>').join('')}</div>
  <div class="info"><span class="cat">Idea de combo</span><h3>${esc(c.nombre)}</h3><p class="comp">${c.partes.map(p => esc(p.nombre)).join(' <b>+</b> ')}</p>
  <ul class="partes"><li class="suma"><span>Por separado</span><b class="p-suma" data-suma="${c.suma}">${precio(c.suma)}</b></li><li class="suma"><span>En combo (<span class="p-desc">${c.descuento}</span> % menos)</span><b class="p-combo">${precio(c.precio)}</b></li></ul>
  <div class="meta">${c.comprar.length ? `<span class="pill ya">💰 Habría que comprar: ${esc(c.comprar.map(x => x.nombre.slice(0, 38) + (x.oferta.precioOferta ? ` (US$${x.oferta.precioOferta})` : '')).join(' · '))}</span>` : ''}${pillModalidad(c.ids.filter(id => !/^rk-/.test(id)))}<span class="costo">${c.costo != null ? `Costo ${precio(c.costo)} · Ganancia <b>${precio(c.ganancia)}</b>` : 'Costo sin dato'}</span></div>
  ${c.comprar.length ? `<div class="verif">${c.comprar.map(x => `${x.oferta.link ? `<a class="btn-ver" href="${esc(x.oferta.link)}" target="_blank" rel="noopener">🔗 ${esc(x.nombre.slice(0, 30))}…${x.oferta.canal ? ` (${esc(x.oferta.canal)})` : ''}</a>` : ''}${x.oferta.cupon ? `<span class="uni">cupón <b>${esc(x.oferta.cupon)}</b></span>` : ''}`).join('')}</div>` : ''}
  <div class="decision idea-dec" data-comprar="${esc(JSON.stringify(c.comprar.map(x => ({ nombre: x.nombre, fila: x.oferta.fila, precio: x.precio }))))}"><label>Descuento %<input type="number" class="d-desc" min="0" max="20" value="${c.descuento}"></label>${c.comprar.length ? `<button type="button" class="idea-btn" data-pub="1">Publicar por encargo (productos + combo)</button><span class="uni">Marca Publicar en las ofertas (precio sugerido, por encargo) y crea el combo en la próxima pasada.</span>` : `<button type="button" class="idea-btn" data-pub="0">Guardar como sugerido</button><button type="button" class="idea-btn sec" data-pub="1">Publicar ya</button>`}<span class="d-estado"></span></div></div>
</article>`;

/* Combos sugeridos: filas de la pestaña Combos con Publicar = FALSE, nombre y sin "Publicado" en J */
const fotosDe = (ids) => ids.map(id => { const q = catalogo.productos.find(x => x.id === id); return q ? dataUri((q.imagenes || [])[0] || '') : ''; });
const sgFila = (c) => { const ids = String(c.componentes || '').split(/\s*,\s*/).filter(Boolean), fotos = fotosDe(ids); return `<article class="it" data-estado="sugerido" data-cat="Combos" data-txt="${esc((c.nombre + ' ' + c.lleva).toLowerCase())}">
  <div class="foto fotos2">${fotos.some(Boolean) ? fotos.map((f, i) => f ? `<img src="${f}" alt="${esc(ids[i])}" loading="lazy" width="60" height="60">` : '').join('') : '<span class="sinfoto">combo</span>'}</div>
  <div class="info"><span class="cat">Combo sugerido</span><h3>${esc(c.nombre)}</h3><p class="comp">Incluye: ${esc(c.lleva)}</p>
  <ul class="partes"><li class="suma"><span>Por separado</span><b class="p-suma" data-suma="${c.suma}">${precio(c.suma)}</b></li><li class="suma"><span>En combo (<span class="p-desc">${c.descuento}</span> % menos)</span><b class="p-combo">${precio(c.precio)}</b></li></ul>
  <div class="meta"><span class="pill pend">Sugerido · sin publicar</span>${pillModalidad(String(c.componentes || '').split(/\s*,\s*/))}<span class="costo">Costo ${precio(c.costo)} · Ganancia <b>${precio(c.ganancia)}</b>${c.unidades != null ? ` · ${c.unidades} ${c.unidades === 1 ? 'unidad' : 'unidades'} disponibles` : ''}</span></div>
  <div class="decision" data-tipo="combo" data-key="cb-${esc(c.id)}" data-nombre="${esc(c.nombre)}"><label><input type="checkbox" class="d-pub"> Publicar</label><label>Descuento %<input type="number" class="d-desc" min="0" max="20" value="${c.descuento}"></label><span class="d-estado"></span></div></div>
</article>`; };

/* Ranking: ofertas candidatas */
const catsRk = [...new Set(ranking.filas.map(r => r.categoria).filter(Boolean))].sort();
/* «Comprar ya»: oferta reciente (publicada o verificada en los últimos 4 días), buena ganancia y costo moderado → conviene invertir y tenerlo en stock; el resto va por encargo */
const ahora = new Date(); const diasDesde = (txt) => { const m = String(txt || '').match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/) || String(txt || '').match(/(\d{4})-(\d{2})-(\d{2})/); if (!m) return 999; const d = m[0].includes('-') ? new Date(m[1], m[2] - 1, m[3]) : new Date(m[3], m[2] - 1, m[1]); return (ahora - d) / 864e5; };
const comprarYa = (r) => { if (r.precioCo && sugeridoRk(r) && sugeridoRk(r) >= r.precioCo * 0.95) return false; const c = costoRk(r) || 0; const sug = sugeridoRk(r) || 0; const gan = sug - c; const rec = Math.min(diasDesde(r.estado), diasDesde(r.porque)); return !r.publicado && (r.puntaje || 0) >= 75 && gan >= 25000 && c > 0 && c <= 160000 && rec <= 4 && !/vencid|subió|ya no/i.test(r.estado || ''); };
const fechaRk = (r) => { const m = String(r.estado || '').match(/Nuevo (\d{4})-(\d{2})-(\d{2})/) || String(r.estado || '').match(/(\d{4})-(\d{2})-(\d{2})/); return m ? new Date(m[1], m[2] - 1, m[3]) : null; };
const nuevasRk = ranking.filas.filter(r => { const d = fechaRk(r); return d && (ahora - d) / 864e5 <= 2.5 && !r.publicado; }).sort((a, b) => (fechaRk(b) - fechaRk(a)) || ((b.puntaje || 0) - (a.puntaje || 0)));
const sugeridoDe = sugeridoRk;
/* Sin margen (Carlos, 8/12/2026: «en Colombia vende a 30.000 y me lo sugieres a 65.000, no tiene sentido»): si el precio sugerido no queda por debajo del precio en Colombia (con al menos 5 % de aire), la oferta no sirve para revender */
const sinMargen = (r) => { const sg = sugeridoDe(r), co = r.precioCo; return !!(co && sg && sg >= co * 0.95); };
const sinMargenHtml = (r) => sinMargen(r) ? `<p class="cond sinm">⛔ Sin margen: en Colombia se consigue a ~${precio(r.precioCo)}${r.precioCoFuente ? ` (${esc(String(r.precioCoFuente).split(',')[0].slice(0, 40))})` : ''} y aquí habría que cobrar ${precio(sugeridoDe(r))} para ganar algo (costo ${precio(costoRk(r))}). No vale la pena traerla; la rutina la deja en 0 puntos en la hoja.</p>` : '';
const condHtml = (o) => { if (!o || (!o.postCond && !o.cupon)) return ''; const c = o.cupon ? `🎟️ Cupón <b>${esc(o.cupon)}</b>: escríbelo en Amazon al pagar; sin él el precio es otro` : '⚠️ Sin código publicado'; return `<p class="cond ${o.cupon ? 'cup' : 'sin'}">${c}${o.postCond && !(o.cupon && /^Con código/.test(o.postCond)) ? ` · ${esc(o.postCond)}` : ''}${o.postTg ? ` · <a href="${esc(o.postTg)}" target="_blank" rel="noopener">ver la publicación del canal${o.postFecha ? ` (${esc(o.postFecha)})` : ''}</a>` : ''}</p>`; };
const edadRk = (r) => { const d = fechaRk(r); const e = d ? (ahora - d) / 864e5 : Math.min(diasDesde(r.estado), diasDesde(r.porque)); return e < 999 ? Math.floor(e) : null; };
const edadHtml = (r) => { const e = edadRk(r); if (e == null) return '<p class="edad sinf">📅 Sin fecha de publicación en la hoja: compruébala en Amazon antes de comprar</p>'; const uv = r.ultimaVez ? ` · última vez vista en el canal: ${esc(r.ultimaVez)}${r.vecesVista > 1 ? ` (${r.vecesVista} veces)` : ''}` : ''; if (e > 7) return `<p class="edad vieja">⏳ Publicada hace ${e} días${uv}. Más de una semana: casi seguro ya venció o cambió de precio. Compruébala en Amazon antes de comprar; la rutina no puede abrir Amazon desde la nube.</p>`; return `<p class="edad">📅 Publicada hace ${e === 0 ? 'menos de un día' : e + (e === 1 ? ' día' : ' días')}${uv}. Aun así, confírmala en Amazon: los códigos vencen en horas.</p>`; };
const rkFila = (r) => `<article class="it rk${comprarYa(r) ? ' ya' : ''}" data-cat="${esc(r.categoria)}" data-modo="${comprarYa(r) ? 'comprar' : 'encargo'}" data-costo="${costoRk(r) || 0}" data-txt="${esc((r.producto + ' ' + r.categoria + ' ' + r.porque).toLowerCase())}" data-puntaje="${r.puntaje || 0}">
  <div class="foto"><b class="punt">${r.puntaje ?? ''}</b>${r.imagen ? `<img src="${esc(r.imagen)}" alt="" loading="lazy" width="120" height="120" referrerpolicy="no-referrer">` : '<span class="sinfoto">sin imagen</span>'}</div>
  <div class="info"><span class="cat">${comprarYa(r) ? '<b class="pill ya">💰 Comprar ya · se vende rápido</b> · ' : ''}${esc(r.categoria)} · puesto ${r.puesto ?? ''}${r.semaforo ? ` · <span class="sem sem-${esc(r.semaforo.toLowerCase())}">${esc(r.semaforo)}</span>` : ''}</span><h3>${esc(r.producto)}</h3>${opinionHtml(opinionDe('', r.producto))}
  <p class="comp">${esc(r.porque)}</p>
  <div class="meta"><span class="precio">Precio sugerido ${precio(sugeridoDe(r))}${!r.sugerido && sugeridoDe(r) ? (r.precioCo ? ' <small>(costo + 30.000, sin pasar del 88 % del precio en Colombia)</small>' : ' <small>(costo + 30.000)</small>') : ''}</span><span class="costo">Costo ${precio(costoRk(r))}${r.precioOferta > 0 ? ` <small>(US$${esc(String(r.precioOferta))} × $${Math.round(trm.trm).toLocaleString('es-CO')} + ${Math.round(recargo * 100)} %)</small>` : ''}${sugeridoDe(r) && costoRk(r) ? ` · Ganancia <b>${precio(sugeridoDe(r) - costoRk(r))}</b>` : ''}${r.precioCo ? ` · En Colombia ~${precio(r.precioCo)}${r.precioCoFuente ? ` <small title="${esc(r.precioCoFuente)}">(${esc(String(r.precioCoFuente).split(',')[0].slice(0, 40))})</small>` : ''}` : (r.precioCoNota ? ` · <small>Sin comparable en Colombia (buscado ${esc(ranking.actualizado || '')})</small>` : ' · <b class="pend-co">Precio en Colombia: buscándolo ahora</b>')}</span>
  ${r.publicado ? `<span class="pill pend">${esc(r.publicado)}</span>` : ''}</div>
  <div class="verif">${r.link ? `<a class="btn-ver" href="${esc(r.link)}" target="_blank" rel="noopener">🔗 Abrir la oferta${r.canal ? ` (${esc(r.canal)})` : ''}</a>` : ''}<a class="btn-ver sec" href="https://www.amazon.com/s?k=${encodeURIComponent(r.producto)}" target="_blank" rel="noopener">🔎 Buscar en Amazon</a><span class="uni">${r.precioOferta ? `Oferta: US$${esc(String(r.precioOferta))}` : ''}${r.cupon ? ` · cupón <b>${esc(r.cupon)}</b>` : ''}${r.estado ? ` · ${esc(r.estado)}` : ''}</span></div>${condHtml(r)}${sinMargenHtml(r)}${edadHtml(r)}
  <div class="decision" data-tipo="ranking" data-key="rk-${slug(r.producto)}" data-fila="${r.fila}" data-nombre="${esc(r.producto)}"><label class="paso">1. Precio en la tienda $<input type="number" class="d-precio" min="0" step="100" value="${r.ofrezco ?? ''}" placeholder="${sugeridoDe(r) ?? ''}"><button type="button" class="usar-sug" data-sug="${sugeridoDe(r) ?? ''}" title="Usar el precio sugerido">usar ${precio(sugeridoDe(r))}</button></label><span class="paso">2. Mándala a:</span><span class="modal"><button type="button" class="d-ir" data-mod="encargo" title="Se publica en la tienda por encargo (llega en máximo 15 días)">📦 Por encargo</button><button type="button" class="d-ir comprar" data-mod="disponible" title="La compras tú y se vende desde stock; queda en la pestaña Comprar">🛒 Comprar</button><button type="button" class="d-vencida" title="Probaste la oferta o el código en Amazon y ya no sirve: la rutina la marca como vencida y la saca del Ranking">❌ No sirve</button><input type="radio" name="m-${slug(r.producto)}" class="d-mod" value="encargo" checked hidden><input type="radio" name="m-${slug(r.producto)}" class="d-mod" value="disponible" hidden><label class="d-uni-l" hidden>Unidades<input type="number" class="d-uni" min="1" value="1"></label><label class="d-pub-l"><input type="checkbox" class="d-pub"${r.publicar ? ' checked' : ''}${!(r.ofrezco || r.publicar) ? ' disabled' : ''}> publicar</label></span><span class="d-estado"></span></div></div>
</article>`;

const cats = [...new Set(items.filter(f => f.estado !== 'vendido' && f.estado !== 'agotado').map(f => f.cat))].sort();
const opcionesPorCat = JSON.stringify(Object.fromEntries(cats.map(c => [c, items.filter(f => f.cat === c && f.estado !== 'vendido' && f.estado !== 'agotado').map(f => ({ n: f.nombre, p: f.precio }))])));

const esEncargo = (id) => { const q = catalogo.productos.find(x => x.id === id); return !!(q && q.modalidad === 'encargo'); };
const combosEnc = items.filter(f => f.estado === 'combo' && f.partes && f.partes.some(x => esEncargo(x.id)));
const sugeridosEnc = sugeridos.filter(c => String(c.componentes || '').split(/\s*,\s*/).some(esEncargo));
const esPiel = (c) => (c.partes || []).some(x => /cuidado|belleza|piel/.test(String(x.categoria || '')));
const ideasEnc = ideas.slice(0, 24).filter(c => c.ids.some(id => /^rk-/.test(id) || esEncargo(id))).sort((a, b) => Number(esPiel(b)) - Number(esPiel(a)));

const html = `<title>Administración Nivytek</title>
<meta name="claude:viewport-fit-sides" content="cover">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;600;800&display=swap">
<style>
/* Panel operativo: resumen, pestañas, filtro por categoría, una tarjeta por referencia, decisiones y pedidos guardados */
:root{--bg:#f6f7f9;--card:#ffffff;--fg:#1d2433;--muted:#5b6474;--line:#dfe3ea;--accent:#1e3a5f;--ok:#166534;--okbg:#dcfce7;--enc:#92400e;--encbg:#fef3c7;--combo:#5b21b6;--combobg:#ede9fe;--off:#6b7280;--offbg:#e5e7eb;--pend:#1d4ed8;--pendbg:#dbeafe;--btn:#1e3a5f;--btnfg:#ffffff;--rojo:#b91c1c}
@media (prefers-color-scheme: dark){:root:not([data-theme="light"]){--bg:#0f141b;--card:#171e28;--fg:#e8ecf2;--muted:#9aa4b2;--line:#2a3340;--accent:#9bbcf0;--ok:#86efac;--okbg:#14301f;--enc:#fcd34d;--encbg:#3a2a08;--combo:#c4b5fd;--combobg:#2a1f4a;--off:#9ca3af;--offbg:#2a2f38;--pend:#93c5fd;--pendbg:#172a4a;--btn:#9bbcf0;--btnfg:#0f141b;--rojo:#fca5a5;color-scheme:dark}}
:root[data-theme="dark"]{--bg:#0f141b;--card:#171e28;--fg:#e8ecf2;--muted:#9aa4b2;--line:#2a3340;--accent:#9bbcf0;--ok:#86efac;--okbg:#14301f;--enc:#fcd34d;--encbg:#3a2a08;--combo:#c4b5fd;--combobg:#2a1f4a;--off:#9ca3af;--offbg:#2a2f38;--pend:#93c5fd;--pendbg:#172a4a;--btn:#9bbcf0;--btnfg:#0f141b;--rojo:#fca5a5;color-scheme:dark}
body{background:var(--bg);color:var(--fg);font-family:"Plus Jakarta Sans",system-ui,sans-serif;padding-left:max(16px,env(safe-area-inset-left,0px));padding-right:max(16px,env(safe-area-inset-right,0px));padding-block:20px 48px;font-size:15px;line-height:1.45}
.wrap{max-width:960px;margin:0 auto}
h1{font-size:1.6rem;font-weight:800;margin:0;text-wrap:balance}
h2{font-size:1.1rem;font-weight:800;margin:0 0 .6rem}
.sub{color:var(--muted);margin:.2rem 0 1.2rem}
.resumen{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin-bottom:1.2rem}
.resumen div{background:var(--card);border:1px solid var(--line);border-radius:10px;padding:10px 12px}
.resumen b{display:block;font-size:1.25rem;font-weight:800;font-variant-numeric:tabular-nums}
.resumen span{font-size:.76rem;color:var(--muted)}
.tabs{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:1rem;position:sticky;top:env(safe-area-inset-top,0px);background:var(--bg);padding-block:8px;z-index:5}
.tabs a{padding:.4rem .85rem;border:1px solid var(--line);border-radius:999px;background:var(--card);color:var(--fg);font-size:.85rem;font-weight:600;text-decoration:none}
.tabs a[aria-current="page"]{background:var(--accent);color:var(--bg);border-color:var(--accent)}
.filtros{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:1rem}
.filtros input,.filtros select{flex:1 1 180px;min-width:0;padding:.55rem .8rem;border:1px solid var(--line);border-radius:999px;background:var(--card);color:var(--fg);font:inherit}
.sec{display:none}.sec.activa{display:block}
.lista{display:grid;gap:10px}
.it{display:grid;grid-template-columns:88px 1fr;gap:12px;background:var(--card);border:1px solid var(--line);border-radius:12px;padding:10px}
.it[hidden]{display:none}
.foto{width:88px;height:88px;border-radius:8px;background:#fff;display:grid;place-items:center;overflow:hidden;align-content:center}
.foto img{width:100%;height:100%;object-fit:contain}
.sinfoto{font-size:.7rem;color:#6b7280}
.punt{font-size:1.6rem;font-weight:800;color:#1e3a5f}
.info{min-width:0}
.cat{font-size:.7rem;text-transform:uppercase;letter-spacing:.05em;color:var(--muted);font-weight:600}
.pill.ya{background:#fff3c4;color:#7a4b00;border:1px solid #f0c94f}.it.ya{border-color:#e9b949;box-shadow:0 0 0 2px #fff3c4 inset}.sem{padding:0 .4rem;border-radius:4px;font-weight:700}.sem-verde{background:var(--okbg);color:var(--ok)}.sem-amarillo{background:var(--encbg);color:var(--enc)}.sem-rojo{background:var(--offbg);color:var(--rojo)}
h3{margin:.1rem 0 .25rem;font-size:1rem;font-weight:600;line-height:1.3}
h3 a{color:inherit;text-decoration:none}h3 a:hover{text-decoration:underline}
.comp{margin:0 0 .3rem;font-size:.82rem;color:var(--muted)}
.meta{display:flex;flex-wrap:wrap;gap:6px 14px;align-items:center}
.pill{font-size:.75rem;font-weight:700;padding:.15rem .6rem;border-radius:999px}
.pill.ok{color:var(--ok);background:var(--okbg)}.pill.enc{color:var(--enc);background:var(--encbg)}.pill.combo{color:var(--combo);background:var(--combobg)}.pill.off{color:var(--off);background:var(--offbg)}.pill.pend{color:var(--pend);background:var(--pendbg)}
.precio{font-weight:800;font-variant-numeric:tabular-nums}.paso{font-weight:600}.usar-sug{margin-left:.3rem;font-size:.75rem;padding:.1rem .45rem;border:1px solid var(--accent);border-radius:999px;background:transparent;color:var(--accent);cursor:pointer}.pend-co{color:#b45309;font-weight:600}.chips{display:inline-flex;flex-wrap:wrap;gap:.3rem;align-items:center}.chips-t{font-size:.85rem;color:#555}.chip{display:inline-flex;align-items:center;gap:.25rem;border:1px solid var(--accent);border-radius:999px;padding:.15rem .6rem;font-size:.85rem;cursor:pointer;background:#fff}.chip:has(input:checked){background:var(--accent);color:#fff}.chip input{margin:0}.opin{display:block;font-size:.85rem;color:#444;margin:.1rem 0 .25rem}.opin b{color:#b45309}.opin.sin{color:#999}.enlaces{display:flex;flex-wrap:wrap;gap:.4rem;margin:.4rem 0 .8rem}.enlaces a{font-size:.82rem;border:1px solid #d4d4d8;border-radius:999px;padding:.2rem .65rem;background:#fff;text-decoration:none;color:var(--accent)}.enlaces a:hover{background:var(--accent);color:#fff}.drv{font-weight:600}iframe.drive{width:100%;height:420px;border:1px solid #d4d4d8;border-radius:8px;background:#fff}.mini{width:48px;height:48px;object-fit:cover;border-radius:6px}.borrables li{margin:.2rem 0}tr.debe td{background:#fff7ed}button.wa{background:#16a34a;color:#fff;border:0;border-radius:6px;padding:.25rem .5rem;margin-right:.3rem;cursor:pointer}.d-nota{width:100%;min-width:160px}.pub{color:#555;font-size:.85em;white-space:nowrap}.d-ir{border:1px solid var(--accent);background:#fff;color:var(--accent);border-radius:999px;padding:.25rem .7rem;font-weight:600;cursor:pointer}.d-ir.comprar{border-color:#16a34a;color:#15803d}.d-ir.activo{background:var(--accent);color:#fff}.d-ir.comprar.activo{background:#16a34a;color:#fff}.d-pub-l{font-size:.8rem;color:#666}.d-quitar{border:1px solid #dc2626;background:#fff;color:#dc2626;border-radius:999px;padding:.2rem .6rem;cursor:pointer;font-weight:600}.d-quitar:hover{background:#dc2626;color:#fff}article.clon .decision{display:none}.sube.viejo{border-left-color:#dc2626;background:#fef2f2}details.viejas summary{color:#666;font-weight:600}.rkdatos{margin-top:.2rem;padding-top:.2rem;border-top:1px dashed #d4d4d8}.it.subio{background:#e9e9ec;border-color:#c9c9cf}.it.subio .foto img{filter:grayscale(1);opacity:.7}.it.subio h3 a{color:#555}.sube{margin:.3rem 0 0;font-size:.85rem;color:#444;background:#fff;border-left:3px solid #b45309;padding:.3rem .5rem;border-radius:4px}
.uni,.costo{font-size:.85rem;color:var(--muted)}.costo{flex-basis:100%}
.lnk{font-size:.85rem;color:var(--accent)}.foto.fotos2{display:grid;grid-template-columns:1fr 1fr;gap:2px;background:#fff}.foto.fotos2 img{width:100%;height:100%;object-fit:contain}.idea-dec{display:flex;flex-wrap:wrap;gap:.5rem;align-items:center}.idea-btn{padding:.45rem .8rem;border-radius:999px;border:0;background:var(--accent);color:#fff;font-weight:700;cursor:pointer;font-size:.85rem}.idea-btn.sec{background:transparent;border:1px solid var(--accent);color:var(--accent)}.it.idea{border-style:dashed}.recordatorio{position:fixed;right:1rem;bottom:1rem;max-width:min(560px,92vw);background:#fff8e1;border:2px solid #e9b949;border-radius:12px;padding:.8rem 1rem;box-shadow:0 8px 30px rgba(0,0,0,.18);z-index:50;font-size:.9rem}.recordatorio pre{white-space:pre-wrap;font:inherit;font-size:.82rem;background:#fff;border:1px solid #eee;border-radius:8px;padding:.5rem;max-height:40vh;overflow:auto;margin:.5rem 0}.recordatorio button{padding:.4rem .8rem;border-radius:999px;border:0;background:var(--accent);color:#fff;font-weight:700;cursor:pointer}.recordatorio button.sec{background:transparent;color:var(--accent);border:1px solid var(--accent)}.verif{display:flex;flex-wrap:wrap;gap:.4rem .6rem;align-items:center;margin-top:.45rem}.btn-ver{display:inline-flex;align-items:center;gap:.3rem;padding:.45rem .8rem;border-radius:999px;background:var(--accent);color:#fff;font-weight:700;font-size:.85rem;text-decoration:none}.btn-ver.sec{background:transparent;border:1px solid var(--accent);color:var(--accent)}.verif .uni{flex-basis:100%}.cond.sinm{background:#fde8e8;color:#8a1c1c;border-left:3px solid #c0392b}.cond.sinm b{color:#8a1c1c}
.cond{margin:.4rem 0 0;padding:.45rem .7rem;border-radius:8px;font-size:.85rem;line-height:1.35}.cond.cup{background:#fff8e1;border:1px solid #e9b949}.cond.sin{background:#f3f4f6;border:1px solid #d1d5db}.cond a{color:var(--accent)}.edad{margin:.35rem 0 0;font-size:.82rem;color:#374151}.edad.vieja{color:#9a3412;background:#fff7ed;border:1px solid #fdba74;border-radius:8px;padding:.4rem .7rem}.edad.sinf{color:#6b7280}.d-vencida{background:transparent;border:1px solid #dc2626;color:#dc2626;border-radius:999px;padding:.35rem .7rem;font-size:.85rem;cursor:pointer;margin-left:.3rem}.aviso.vieja-av{background:#fff7ed;border-left:4px solid #f97316}
.it[data-estado="vendido"] .foto,.it[data-estado="agotado"] .foto{filter:grayscale(1);opacity:.7}
.vacio{color:var(--muted);background:var(--card);border:1px dashed var(--line);border-radius:12px;padding:1rem}
.decision{display:flex;flex-wrap:wrap;gap:8px 16px;align-items:center;margin-top:.5rem;padding-top:.5rem;border-top:1px dashed var(--line);font-size:.85rem}
.decision label{display:inline-flex;align-items:center;gap:.35rem}
.decision input[type=number]{width:110px;padding:.3rem .5rem;border:1px solid var(--line);border-radius:8px;background:var(--bg);color:var(--fg);font:inherit;font-variant-numeric:tabular-nums}
.decision input[type=checkbox]{width:18px;height:18px}
.d-estado{font-size:.78rem;color:var(--muted)}.d-estado.ok{color:var(--ok)}
.partes{list-style:none;margin:.2rem 0 .4rem;padding:0;font-size:.85rem;display:grid;gap:2px}
.partes li{display:flex;justify-content:space-between;gap:8px;border-bottom:1px dotted var(--line);padding:.15rem 0}
.partes li span{color:var(--muted);min-width:0}.partes li.suma span{color:var(--fg);font-weight:600}.partes li.suma b{font-size:1rem}
.partes li button{font:inherit;font-size:.75rem;background:none;border:1px solid var(--line);border-radius:6px;color:var(--muted);cursor:pointer;margin-left:6px}
details.nuevo{margin-bottom:1rem}details.nuevo summary{cursor:pointer;font-weight:700;color:var(--accent);margin-bottom:.5rem}
form.pedido{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:8px;background:var(--card);border:1px solid var(--line);border-radius:12px;padding:12px;margin-bottom:1rem}
form.pedido label{display:grid;gap:3px;font-size:.78rem;color:var(--muted)}
form.pedido input,form.pedido select{padding:.5rem .6rem;border:1px solid var(--line);border-radius:8px;background:var(--bg);color:var(--fg);font:inherit;min-width:0}
form.pedido button{grid-column:1/-1;padding:.6rem;border:0;border-radius:999px;background:var(--btn);color:var(--btnfg);font:inherit;font-weight:700;cursor:pointer}
form.pedido button:disabled{opacity:.5}
table{width:100%;border-collapse:collapse;font-size:.88rem;font-variant-numeric:tabular-nums}
.tabla{overflow-x:auto;background:var(--card);border:1px solid var(--line);border-radius:12px;margin-bottom:1rem}
th,td{text-align:left;padding:.5rem .6rem;border-bottom:1px solid var(--line);vertical-align:top}
th{font-size:.72rem;text-transform:uppercase;letter-spacing:.05em;color:var(--muted)}
td select{font:inherit;background:var(--bg);color:var(--fg);border:1px solid var(--line);border-radius:6px;padding:.2rem}
td button{font:inherit;font-size:.78rem;background:none;border:1px solid var(--line);border-radius:6px;color:var(--muted);cursor:pointer;padding:.15rem .5rem}
.estado-db{font-size:.8rem;color:var(--muted);margin:.4rem 0}
.aviso{background:var(--pendbg);color:var(--pend);border-radius:10px;padding:.6rem .8rem;font-size:.85rem;margin-bottom:.8rem}
:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.pie{margin-top:1.5rem;font-size:.8rem;color:var(--muted)}
.actualizar{background:var(--card);border:1px solid var(--line);border-radius:10px;padding:.7rem .8rem;margin-bottom:.8rem;display:flex;flex-wrap:wrap;gap:.6rem .9rem;align-items:center}
.actualizar button{background:var(--btn);color:var(--btnfg);border:0;border-radius:8px;padding:.55rem .9rem;font:inherit;font-weight:600;min-height:44px;cursor:pointer}
.actualizar details{flex-basis:100%;font-size:.85rem}.actualizar textarea{display:block;width:100%;max-width:420px;margin:.3rem 0;font:inherit;padding:.4rem;border:1px solid var(--line);border-radius:8px;background:var(--bg);color:var(--fg)}
.modal{display:flex;flex-wrap:wrap;gap:.4rem .8rem;font-size:.85rem}.modal input[type=number]{width:70px;margin-left:.3rem}
@media (max-width:420px){.it{grid-template-columns:68px 1fr}.foto{width:68px;height:68px}}
</style>
<div class="wrap">
<h1>Administración Nivytek</h1>
<p class="sub">Actualizado el ${esc(hoy)} · ${items.length} referencias en la tienda · ${ranking.filas.length} ofertas en el ranking · costos con ${trmTxt}</p>
<nav class="enlaces" aria-label="Enlaces">${ENLACES.map(([t, u]) => `<a href="${u}" target="_blank" rel="noopener">${t}</a>`).join('')}</nav>
<div class="actualizar"><button type="button" id="btn-actualizar">🔄 Actualizar: buscar ofertas nuevas en Telegram</button><span class="estado-db" id="act-estado">Cargando…</span>
<details><summary>Canales que se revisan</summary><label>Canales públicos de Telegram (uno por línea, el nombre que va después de t.me/)<textarea id="canales" rows="4" placeholder="promocajita&#10;DescuentosTech"></textarea></label><button type="button" id="btn-canales">Guardar canales</button><span class="estado-db" id="can-estado"></span></details></div>
<div class="resumen">${resumen.map(([t, v]) => `<div><b>${esc(v)}</b><span>${esc(t)}</span></div>`).join('')}</div>
<nav class="tabs" aria-label="Secciones">${[['inventario', 'Inventario'], ['combos', 'Combos'], ['encargo', 'Por encargo'], ['comprar', 'Comprar'], ['ranking', 'Ranking de ofertas'], ['piel', 'Cuidado de la piel'], ['vendidos', 'Vendidos'], ['fotos', 'Fotos (Drive)'], ['pedidos', 'Pedidos'], ['clientes', 'Clientes']].map(([k, t]) => `<a href="#${k}" data-tab="${k}">${t}</a>`).join('')}</nav>
<div class="filtros" id="filtros"><select id="f-cat" aria-label="Categoría"><option value="">Todas las categorías</option></select><select id="f-modo" aria-label="Modo" hidden><option value="">Comprar ya y por encargo</option><option value="comprar">💰 Solo «Comprar ya» (invertir, oferta vigente)</option><option value="encargo">Solo para ofrecer por encargo</option></select><span id="f-costo-l" class="chips" hidden><span class="chips-t">Gastar hasta:</span>${[[0, 'Sin tope'], [25000, '$25.000'], [50000, '$50.000'], [75000, '$75.000'], [100000, '$100.000'], [150000, '$150.000']].map(([v, t], i) => `<label class="chip"><input type="radio" name="f-costo" value="${v}"${i === 0 ? ' checked' : ''}> ${t}</label>`).join('')}</span><input id="q" type="search" placeholder="Buscar" aria-label="Buscar"></div>
<p class="aviso sec" data-sec="inventario">En cada producto puedes cambiar las unidades, marcarlo <b>Agotado (vienen más)</b> o <b>Vendido todo</b> y anotar cuántas vienen en camino; se guarda solo y la rutina lo pasa a la hoja «Publicado en tienda» y a la tienda en su próxima pasada (8 am / 8 pm, o al instante con «Actualizar»). Lo mismo aplica en las pestañas Vendidos.</p>
${seccion('inventario', 'En stock (entrega inmediata)', items.filter(f => f.estado === 'stock'), 'No hay productos en stock.')}
<section id="sec-combos" class="sec" data-sec="combos"><h2>Combos publicados</h2><p class="aviso">Cambia el descuento o desmarca «Publicado» y la rutina lo aplica en la hoja y en la tienda en su próxima pasada (8 am y 8 pm, o al instante con el botón «Actualizar» de arriba).</p><details class="nuevo"><summary>Armar un combo nuevo</summary>
<form class="pedido" id="f-combo">
  <label>Nombre del combo<input type="text" id="c-nombre" maxlength="70" placeholder="Ej. Rutina de mañana" required></label>
  <label>Categoría<select id="c-cat"><option value="">Elige…</option>${cats.map(c => `<option>${esc(c)}</option>`).join('')}</select></label>
  <label>Agregar producto<select id="c-prod" disabled><option value="">Primero la categoría</option></select></label>
  <label>Descuento %<input type="number" id="c-desc" min="0" max="20" value="10"></label>
  <ul class="partes" id="c-partes" style="grid-column:1/-1"></ul>
  <button type="submit" id="c-guardar">Publicar este combo</button>
</form><p class="estado-db" id="c-estado"></p></details>
${items.filter(f => f.estado === 'combo').length ? `<div class="lista">${items.filter(f => f.estado === 'combo').map(fila).join('\n')}</div>` : '<p class="vacio">No hay combos publicados.</p>'}
${ideas.length ? `<h2 style="margin-top:1.2rem">Ideas de combos: cosas que se venden juntas</h2><p class="aviso">Parejas armadas automáticamente con lo que ya está publicado y con las ofertas del ranking que podrías comprar (marcadas 💰), por compatibilidad: rutinas de piel que no se pelean, cargador con cámara o rastreadores, luces con control, etc. El descuento viene calculado para dejar unos $50.000 y nunca pasa del 20 % (regla de Carlos); cámbialo si quieres. «Guardar como sugerido» lo deja en la pestaña Combos de la hoja sin publicar; «Publicar ya» lo sube a la tienda en la próxima pasada. Cada tarjeta dice si todo está disponible ya o si lleva algo por encargo.</p><div class="lista">${ideas.slice(0, 24).map(ideaFila).join('\n')}</div>` : ''}
${sugeridos.length ? `<h2 style="margin-top:1.2rem">Combos sugeridos (sin publicar)</h2><p class="aviso">Armados con lo que ya tienes para dejar entre $50.000 y $60.000. Marca «Publicar» y la rutina arma la ficha y lo sube en su próxima pasada; el descuento se puede cambiar.</p><div class="lista">${sugeridos.map(sgFila).join('\n')}</div>` : ''}</section>
<section id="sec-encargo" class="sec" data-sec="encargo"><h2>Por encargo (llegan en máximo 15 días)</h2><p class="aviso">Aquí están los productos que <b>ya están publicados</b> en la tienda bajo la modalidad por encargo (vienen de la hoja «Publicado en tienda»), por eso no cambian al pulsar «Actualizar». Las <b>ofertas nuevas</b> de Telegram aparecen en la pestaña <a href="#ranking">Ranking de ofertas</a>, en el bloque 🆕 de arriba; cuando marcas una para publicar, la rutina la pasa a esta pestaña. Las tarjetas <b>en gris</b> son productos cuya oferta original ya subió de precio (lo último verificado cuesta más del 15 % que la oferta): si la ganancia quedó corta, la tarjeta te pide actualizar el precio y la rutina lo sube sola a las 8 si no lo haces antes. Cada tarjeta trae los mismos datos que en el Ranking (precio sugerido, costo con el dólar de hoy, precio en Colombia, oferta, cupón) y <b>siempre</b> el link para entrar a comprobar el precio antes de comprar; puedes cambiar el precio de la tienda desde la misma tarjeta. El botón <b>✕ Quitar</b> lo baja de la tienda y lo saca de aquí para siempre (la rutina lo pone «Oculto» en la hoja); la rutina además quita sola lo que lleve más de 30 días sin volver a verse la oferta. Flujo: en Ranking escribes el precio y pulsas «📦 Por encargo»; la rutina lo publica y desde entonces aparece aquí para seguirlo.</p>${items.some(f => f.estado === 'encargo' || f.estado === 'pendiente') ? `<div class="lista">${items.filter(f => f.estado === 'encargo' || f.estado === 'pendiente').map(fila).join('\n')}</div>` : '<p class="vacio">Nada por encargo todavía.</p>'}
<h2 style="margin-top:1.2rem">Combos para pedir varias cosas a la vez</h2><p class="aviso">Combos publicados, sugeridos e ideas que llevan al menos un producto por encargo: al pedirlos se encargan todas las piezas juntas. Los que son todo stock están en la pestaña Combos.</p>
${combosEnc.length || sugeridosEnc.length || ideasEnc.length ? `<div class="lista">${combosEnc.map(fila).concat(sugeridosEnc.map(sgFila), ideasEnc.map(ideaFila)).join('\n')}</div>` : '<p class="vacio">Ningún combo lleva productos por encargo.</p>'}</section>
<section id="sec-comprar" class="sec" data-sec="comprar"><h2>Comprar (lo que vas a comprar tú para vender desde stock)</h2><p class="aviso">Aquí caen las ofertas del Ranking a las que les diste <b>🛒 Comprar</b>: las compras tú, llegan a tu casa y se venden con entrega inmediata. Cuando te lleguen, en <a href="#inventario">Inventario</a> pones las unidades. Para sacar una de aquí, en el Ranking pásala a «📦 Por encargo» o desmarca «publicar». Abajo, lo que la rutina sugiere comprar ya (ofertas vigentes de los últimos 4 días con buena ganancia y costo moderado).</p><h3>Elegidas por ti</h3><div class="lista" id="comprar-elegidos"><p class="vacio" id="comprar-vacio">Todavía no has mandado nada aquí. En el Ranking, escribe el precio y pulsa «🛒 Comprar».</p></div>${ranking.filas.filter(comprarYa).length ? `<h3 style="margin-top:1.2rem">💰 La rutina sugiere comprar ya (${ranking.filas.filter(comprarYa).length})</h3><div class="lista">${ranking.filas.filter(comprarYa).sort((a, b) => (b.puntaje || 0) - (a.puntaje || 0)).map(rkFila).join('\n')}</div>` : ''}</section>
<section id="sec-ranking" class="sec" data-sec="ranking"><h2>Ranking de ofertas (última semana, de mayor a menor puntaje)</h2><p class="aviso vieja-av"><b>La rutina no puede comprobar en Amazon si una oferta o un código siguen vigentes</b> (Amazon bloquea el acceso desde la nube). Lo que sí hace: muestra la fecha del post, cuándo fue la última vez que el canal volvió a publicar la misma oferta y manda abajo, plegadas, las de más de 7 días. Antes de comprar, abre la oferta y prueba el código; si ya no sirve, márcala con ❌ en la tarjeta (botón «No sirve») y deja de aparecer.</p><p class="aviso">Arriba, en «Gastar hasta», marca cuánto estás dispuesto a gastar hoy por unidad y el Ranking solo muestra las ofertas cuyo costo (dólar de hoy + 3 %) no pase de eso; la elección se recuerda en este navegador. <span id="f-costo-n"></span></p><p class="aviso">Cada tarjeta muestra la calificación de Amazon (⭐ estrellas, opiniones y «comprados el mes pasado») cuando está anotada en la pestaña <b>Opiniones</b> de la hoja de ofertas (columnas: Producto, Estrellas, Opiniones, Comprados el mes pasado). La rutina no puede abrir Amazon desde la nube: anótalas tú o tu otro chat con Chrome y en la siguiente pasada aparecen aquí.</p><p class="aviso"><b>El precio en US$ es el que publicó el canal ese día, no el de Amazon hoy.</b> Si la tarjeta dice «Cupón», el precio solo sale escribiendo ese código en Amazon al pagar; si dice «Oferta Prime», era para miembros de Amazon Prime; si dice «Sin código», el canal publicó el precio tal cual y puede haber vencido. El botón «Abrir la oferta» lleva al producto en Amazon y el link «ver la publicación del canal» muestra el mensaje original de Telegram para comprobarlo.</p><p class="aviso">Las tarjetas con «💰 Comprar ya» son ofertas vigentes (de los últimos 4 días), con buena ganancia y costo moderado: conviene comprarlas de una con inversión propia y venderlas desde stock (marca «Ya lo tengo» al publicar). Las demás se ofrecen por encargo. Usa el filtro de arriba para ver solo unas u otras. Los botones «Abrir la oferta» y «Buscar en Amazon» sirven para confirmar precio y cupón antes de comprar.</p>
<p class="aviso">Cada oferta trae el costo con el ${trmTxt}, el precio al que se consigue en Colombia (la rutina lo busca sí o sí en cada oferta nueva) y un <b>precio sugerido</b>. Para decidir: 1) escribe el precio de la tienda (o pulsa «usar sugerido»), 2) pulsa <b>📦 Por encargo</b> (se publica en la tienda por encargo) o <b>🛒 Comprar</b> (la compras tú y pasa a la pestaña <a href="#comprar">Comprar</a>). Sin precio no se puede. La rutina (8 am y 8 pm, o al instante con el botón «Actualizar» de arriba) lo pasa a la hoja, trae las fotos y arma la ficha.</p>${nuevasRk.length ? `<h2 id="nuevas">🆕 Ofertas nuevas de los canales (últimas 48 horas): ${nuevasRk.length}</h2><p class="aviso">Recién sacadas de Telegram, de la más reciente a la más antigua. Cada una trae el link de la oferta y el cupón si lo hay.</p><div class="lista">${nuevasRk.map(rkFila).join('\n')}</div><h2 style="margin-top:1.2rem">Todas las ofertas, de mayor a menor puntaje</h2>` : ''}${(() => { const edad = (r) => { const d = fechaRk(r); return d ? (ahora - d) / 864e5 : (Math.min(diasDesde(r.estado), diasDesde(r.porque)) < 999 ? Math.min(diasDesde(r.estado), diasDesde(r.porque)) : 999); }; const sinM = ranking.filas.filter(r => sinMargen(r) && !r.publicado).sort((a, b) => (b.puntaje || 0) - (a.puntaje || 0)); const vig = ranking.filas.filter(r => !sinM.includes(r) && edad(r) <= 7 && !/vencid|ya no|sin margen/i.test(r.estado || '')).sort((a, b) => (b.puntaje || 0) - (a.puntaje || 0)); const viejas = ranking.filas.filter(r => !vig.includes(r) && !sinM.includes(r)).sort((a, b) => (b.puntaje || 0) - (a.puntaje || 0)); return (vig.length ? `<div class="lista">${vig.map(rkFila).join('\n')}</div>` : '<p class="vacio">Sin ofertas vigentes.</p>') + (sinM.length ? `<details class="nuevo viejas sinm"><summary>⛔ Sin margen (${sinM.length}): en Colombia se consiguen igual o más barato que lo que habría que cobrar. No las sugiero; están aquí solo para que veas por qué.</summary><div class="lista">${sinM.map(rkFila).join('\n')}</div></details>` : '') + (viejas.length ? `<details class="nuevo viejas"><summary>Ofertas de más de 7 días (${viejas.length}): casi seguro vencidas o con otro precio. Están aquí solo por si quieres revisarlas en Amazon; arriba solo van las de la última semana.</summary><div class="lista">${viejas.map(rkFila).join('\n')}</div></details>` : ''); })()}</section>
${secPiel}
${seccion('vendidos', 'Vendidos y agotados', items.filter(f => f.estado === 'vendido' || f.estado === 'agotado'), 'Todavía no hay ventas registradas en la tienda.')}
<section id="sec-fotos" class="sec" data-sec="fotos"><h2>Fotos de los productos (control del Drive)</h2>
<p class="aviso">Todo el control de fotos está aquí, sin salir del panel. <b>Cómo funciona:</b> 1) marca «Mejorar» en el producto y escribe qué arreglar; 2) tu otro chat (con Chrome) lee la pestaña «Control fotos» de la hoja, mejora las fotos y las sube a la carpeta del producto en Drive como 1.jpg, 2.jpg… (nunca sueltas en la raíz) y pone «Listas en Drive»; 3) la rutina las publica a las 8 am / 8 pm, aquí aparece «Publicadas <fecha>» y el archivo pasa a la lista <b>«Se pueden borrar del Drive»</b> de abajo: al otro día las borras tú (yo no borro nada de tu Drive). Las fotos de Drive que lleguen sueltas en la raíz no se publican: se anotan aquí como «archivo suelto».</p>
<p class="aviso">La carpeta de Drive no se puede mostrar incrustada dentro de este panel (el visor bloquea páginas de otros sitios), pero no hace falta: esta tabla es la misma información de la pestaña «Control fotos» y cada fila tiene el botón 📁 a su carpeta. Lo que marques aquí la rutina lo pasa a la hoja para que tu otro chat lo vea.</p>
<div class="tabla"><table><thead><tr><th>Foto</th><th>Producto</th><th>Fotos hoy</th><th>Estado</th><th>Mejorar</th><th>Qué arreglar</th><th>Actualizado</th><th>Carpeta</th></tr></thead><tbody>${(controlFotos.filas || []).map(r => `<tr class="decision" data-tipo="fotos" data-key="ft-${esc(r.id)}" data-nombre="${esc(r.producto)}"><td>${fotoDeId(r.id) ? `<img class="mini" src="${fotoDeId(r.id)}" alt="">` : ''}</td><td><b>${esc(r.producto)}</b><br><small>${esc(r.id)}</small></td><td>${r.fotos ?? ''}</td><td>${esc(r.estado)}</td><td><input type="checkbox" class="d-mejorar"${/^s[ií]$/i.test(r.mejorar || '') ? ' checked' : ''}></td><td><input type="text" class="d-nota" value="${esc(r.notas || '')}" placeholder="p. ej. fondo blanco, quitar texto"></td><td>${esc(r.fecha || '')}</td><td>${driveDe(r.id) ? `<a class="btn-ver sec" href="${driveDe(r.id)}" target="_blank" rel="noopener">📁 Abrir</a>` : ''}<span class="d-estado"></span></td></tr>`).join('')}</tbody></table></div>
<h2 style="margin-top:1.2rem">Se pueden borrar del Drive (ya están publicadas en la tienda)</h2>${(controlFotos.borrables || []).length ? `<ul class="borrables">${controlFotos.borrables.map(b => `<li><b>${esc(b.archivo)}</b> · publicada el ${esc(b.publicada)} · ${esc(b.donde || '')}</li>`).join('')}</ul>` : '<p class="vacio">Nada pendiente de borrar.</p>'}</section>
<section id="sec-pedidos" class="sec" data-sec="pedidos"><h2>Pedidos</h2><p class="aviso">Cobros: en cada pedido con saldo hay un botón <b>💬 Recordar</b> que arma el mensaje de recordatorio y abre WhatsApp. Si el pedido tiene celular, abre el chat directo con el texto listo; si solo tiene el nombre del contacto, WhatsApp te pide elegir el chat y el mensaje ya queda copiado para pegarlo. El panel no puede enviar mensajes solo: WhatsApp no deja mandar sin que tú des el último clic.</p>
<p class="estado-db" id="db-estado">Cargando pedidos…</p>
<form class="pedido" id="f-pedido">
  <label>Fecha<input type="date" id="p-fecha" required></label>
  <label>Cliente<input type="text" id="p-cliente" list="clientes-lista" maxlength="60" placeholder="Nombre" required><datalist id="clientes-lista"></datalist></label>
  <label>Celular o nombre en tu WhatsApp<input type="text" id="p-contacto" maxlength="60" placeholder="p. ej. 3001234567 o «profe Sandra»"></label>
  <label>Categoría<select id="p-cat" required><option value="">Elige…</option>${cats.map(c => `<option>${esc(c)}</option>`).join('')}<option value="otro">Otro</option></select></label>
  <label>Producto<select id="p-producto" required disabled><option value="">Primero la categoría</option></select></label>
  <label id="l-otro" hidden>Cuál<input type="text" id="p-otro" maxlength="80"></label>
  <label>Cantidad<input type="number" id="p-cant" min="1" value="1" required></label>
  <label>Total de la venta<input type="number" id="p-total" min="0" step="100" placeholder="En pesos (si lo sabes)"></label>
  <label>Debe (saldo pendiente)<input type="number" id="p-debe" min="0" step="100" placeholder="0 si pagó todo"></label>
  <label>Nota<input type="text" id="p-nota" maxlength="120" placeholder="p. ej. pagó en dos cuotas"></label>
  <label>Entrega<select id="p-entrega"><option>Recogida</option><option>Domicilio Bogotá</option><option>Envío nacional</option></select></label>
  <label>Estado<select id="p-estado"><option>Pedido</option><option>Pagado</option><option>Entregado</option><option>Cancelado</option></select></label>
  <button type="submit" id="p-guardar">Guardar pedido</button>
</form>
<div class="tabla"><table><thead><tr><th>Fecha</th><th>Cliente</th><th>Producto</th><th>Cant.</th><th>Total</th><th>Debe</th><th>Entrega</th><th>Estado</th><th></th></tr></thead><tbody id="pedidos-tbody"><tr><td colspan="9" class="estado-db">Sin pedidos todavía.</td></tr></tbody></table></div>
<p class="estado-db" id="pedidos-total"></p>
</section>
<section id="sec-clientes" class="sec" data-sec="clientes"><h2>Clientes</h2><p class="estado-db">Se arma solo con los pedidos registrados.</p><div class="tabla"><table><thead><tr><th>Cliente</th><th>Pedidos</th><th>Total comprado</th><th>Debe</th><th>Último pedido</th><th>Qué ha comprado</th></tr></thead><tbody id="clientes-tbody"><tr><td colspan="6" class="estado-db">Sin pedidos todavía.</td></tr></tbody></table></div></section>
<p class="pie">La rutina de la tienda actualiza esta página a las 8 am y a las 8 pm (y cuando pulsas «Actualizar») y aplica las decisiones que marquen aquí. Los enlaces de la tienda abren la ficha pública en tienda.nivytek.com. Costos, ganancias y pedidos solo los ven las personas con acceso a esta página.</p>
</div>
<script>
(function(){
  var OPC=${opcionesPorCat};
  var tabs=document.querySelectorAll('.tabs a'),secs=document.querySelectorAll('.sec'),q=document.getElementById('q'),fc=document.getElementById('f-cat'),filtros=document.getElementById('filtros');var fm=document.getElementById('f-modo'),fcol=document.getElementById('f-costo-l'),fcos=document.querySelectorAll('input[name="f-costo"]');function costoMax(){var r=document.querySelector('input[name="f-costo"]:checked');return r?Number(r.value)||0:0;}try{var g=localStorage.getItem('f-costo');if(g){fcos.forEach(function(r){r.checked=r.value===g;});}}catch(e){}
  function esc(s){return String(s==null?'':s).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})}
  var fmt=function(n){return '$'+Math.round(Number(n)||0).toLocaleString('es-CO')};
  function catsDe(sec){var s={};sec.querySelectorAll('.it[data-cat]').forEach(function(it){s[it.dataset.cat]=1});return Object.keys(s).sort();}
  function mostrar(){var h=(location.hash||'#inventario').slice(1);var sec=document.getElementById('sec-'+h);if(!sec){h='inventario';sec=document.getElementById('sec-inventario');}
    tabs.forEach(function(a){a.setAttribute('aria-current',a.dataset.tab===h?'page':'false')});secs.forEach(function(s){s.classList.toggle('activa',s.dataset.sec===h)});
    var conFiltro=!!sec.querySelector('.it[data-cat]');filtros.hidden=!conFiltro;fm.hidden=!sec.querySelector('.it[data-modo]');fcol.hidden=!sec.querySelector('.it[data-costo]');
    if(conFiltro){var cur=fc.value;fc.innerHTML='<option value="">Todas las categorías</option>'+catsDe(sec).map(function(c){return '<option'+(c===cur?' selected':'')+'>'+esc(c)+'</option>'}).join('');}
    filtrar();}
  function filtrar(){var v=q.value.trim().toLowerCase(),c=fc.value,m=fm.value,mx=costoMax();try{localStorage.setItem('f-costo',String(mx));}catch(e){}document.querySelectorAll('.sec.activa .it[data-cat]').forEach(function(it){it.hidden=(!!c&&it.dataset.cat!==c)||(!!v&&(it.dataset.txt||'').indexOf(v)<0)||(!!m&&it.dataset.modo&&it.dataset.modo!==m)||(!!mx&&it.dataset.costo!=null&&(Number(it.dataset.costo)||0)>mx);});var n=document.querySelectorAll('.sec.activa .it[data-costo]:not([hidden])').length,r=document.getElementById('f-costo-n');if(r)r.textContent=mx?n+' ofertas hasta '+fmt(mx)+' de costo':'';}
  window.addEventListener('hashchange',mostrar);mostrar();q.addEventListener('input',filtrar);fc.addEventListener('change',filtrar);fm.addEventListener('change',filtrar);fcos.forEach(function(r){r.addEventListener('change',filtrar);});
  /* base de datos compartida */
  var db=null,puedeEscribir=false,est=document.getElementById('db-estado');
  var timer=setTimeout(function(){if(!db){est.textContent='No se pudo conectar con el registro (inicia sesión en claude.ai o vuelve a abrir la página).';}},10000);
  function marcar(dec,txt,ok){var s=dec.querySelector('.d-estado');s.textContent=txt;s.classList.toggle('ok',!!ok);}
  function guardarDecision(dec){if(!db||!puedeEscribir)return;var pr=dec.querySelector('.d-precio'),pb=dec.querySelector('.d-pub');if(pr&&pb&&pb.checked&&!(Number(pr.value)>0)){pb.checked=false;marcar(dec,'Primero escribe el precio de la tienda (paso 1) y después marca Publicar.');return;}var data={tipo:dec.dataset.tipo,nombre:dec.dataset.nombre,publicar:pb?pb.checked:true,aplicado:false,cuando:Date.now()};var mj=dec.querySelector('.d-mejorar');if(mj){data.mejorar=mj.checked;var nt=dec.querySelector('.d-nota');data.notas=nt?nt.value.trim():'';}var ee=dec.querySelector('.d-est:checked');if(ee){data.estado=ee.value;var ue=dec.querySelector('.d-uni');data.unidades=Number(ue&&ue.value)||0;var ca=dec.querySelector('.d-camino');data.enCamino=Number(ca&&ca.value)||0;if(data.estado!=='disponible')data.unidades=0;}
    var p=dec.querySelector('.d-precio');if(p)data.precio=Number(p.value)||null;var m=dec.querySelector('.d-mod:checked');if(m&&!ee){data.modalidad=m.value;var u=dec.querySelector('.d-uni');data.unidades=m.value==='disponible'?(Number(u&&u.value)||1):null;}var d=dec.querySelector('.d-desc');if(d)data.descuento=Number(d.value);if(dec.dataset.fila)data.fila=Number(dec.dataset.fila);if(dec.dataset.quitar==='1')data.quitar=true;
    marcar(dec,'Guardando…');db.collection('decisiones').doc(dec.dataset.key).set(data).then(function(){
      if(data.publicar&&(data.tipo==='ranking'||data.tipo==='catalogo')){marcar(dec,'Guardado. Avisando a la rutina…',true);avisarPublicar(dec,data);}else if(data.tipo==='stock'||data.quitar||(data.tipo==='catalogo'&&!data.publicar)){marcar(dec,'Guardado. Avisando a la rutina para que lo aplique ya…',true);avisarAplicar(dec,data);}else marcar(dec,data.tipo==='fotos'?(data.mejorar?'Guardado: la rutina lo marca «Pedidas: mejorar» en la hoja y tu otro chat lo verá.':'Guardado.'):data.tipo==='stock'?'Guardado: la rutina lo pasa a la hoja y a la tienda en su próxima pasada (8 am / 8 pm, o pulsa Actualizar).':'Guardado: la rutina lo aplica en su próxima pasada.',true);
    }).catch(function(e){marcar(dec,'No se pudo guardar: '+(e&&e.message||e));});}
  /* Existencias, bajar o quitar: también despiertan la rutina de una (sin esperar la pasada de las 8) */
  function avisarAplicar(dec,data){
    var id=dec.dataset.key.replace(/^(ct|st)-/,'');
    var texto=(data.quitar?'QUITAR YA':data.tipo==='stock'?'EXISTENCIAS YA':'BAJAR YA')+' ('+data.tipo+'): '+data.nombre+' · id '+id+(data.estado?' · '+data.estado+' · unidades '+(data.unidades||0)+(data.enCamino?' · en camino '+data.enCamino:''):'')+'. Carlos lo marcó en el panel: aplícalo ahora en la hoja y en la tienda (sin esperar la pasada).';
    if(!(window.claude&&window.claude.use))return;
    window.claude.use('comments').then(function(cm){if(!cm||!cm.canSendToClaude)return;return cm.sendToClaude(texto)}).then(function(){marcar(dec,'Guardado y avisado: la rutina lo aplica en unos minutos.',true)}).catch(function(){});
  }
  /* Ranking → Comprar: copia la tarjeta a la pestaña Comprar */
  function aComprar(dec,precioTxt){
    var art=dec.closest('article');var cont=document.getElementById('comprar-elegidos');if(!art||!cont)return;
    var ya=cont.querySelector('[data-clon="'+dec.dataset.key+'"]');if(ya)ya.remove();
    var c=art.cloneNode(true);c.setAttribute('data-clon',dec.dataset.key);c.classList.add('clon');
    var d2=c.querySelector('.decision');if(d2){var p=document.createElement('p');p.className='sube';p.innerHTML='🛒 Elegido para comprar · precio en la tienda $'+(precioTxt||'')+'. La rutina lo publica como «Disponible ya» cuando le digas que llegó (Inventario → unidades). Para quitarlo de aquí: en el Ranking, «📦 Por encargo» o desmarca «publicar».';d2.parentNode.insertBefore(p,d2);}
    cont.appendChild(c);var v=document.getElementById('comprar-vacio');if(v)v.hidden=true;
  }
  function quitarDeComprar(key){var cont=document.getElementById('comprar-elegidos');if(!cont)return;var ya=cont.querySelector('[data-clon="'+key+'"]');if(ya)ya.remove();var v=document.getElementById('comprar-vacio');if(v&&!cont.querySelector('[data-clon]'))v.hidden=false;}
  function pintarBotones(dec){var m=dec.querySelector('.d-mod:checked');var pb=dec.querySelector('.d-pub');dec.querySelectorAll('.d-ir').forEach(function(b){b.classList.toggle('activo',!!(m&&pb&&pb.checked&&b.dataset.mod===m.value));});}
  /* Publicar de una: manda un comentario a Claude para que la rutina arranque ya (espera ~3 min por fotos) y recuerda el prompt del otro chat */
  var elegidos=[];
  function avisarPublicar(dec,data){
    var id=data.tipo==='catalogo'?dec.dataset.key.replace(/^ct-/,''):'';
    if(!elegidos.some(function(x){return x.key===dec.dataset.key}))elegidos.push({key:dec.dataset.key,nombre:data.nombre,id:id,tipo:data.tipo});
    pintarRecordatorio();
    var texto='PUBLICAR YA ('+data.tipo+'): '+data.nombre+(id?' · id '+id:'')+(data.precio?' · precio '+data.precio:'')+(data.modalidad?' · '+data.modalidad:'')+'. Carlos pulsó Publicar en el panel: publícalo en la tienda YA, sin esperar nada (si hay fotos en su carpeta del Drive úsalas; si no, la del link de compra).';
    if(!(window.claude&&window.claude.use)){marcar(dec,'Guardado: la rutina lo aplica en su próxima pasada.',true);return;}
    window.claude.use('comments').then(function(cm){
      if(!cm||!cm.canSendToClaude){marcar(dec,'Guardado: la rutina lo aplica en su próxima pasada (sin aviso directo en esta vista).',true);return;}
      return cm.canSendToClaude().then(function(ok){
        if(ok!=='available'){marcar(dec,'Guardado: la rutina lo aplica en su próxima pasada (aviso directo no disponible: '+ok+').',true);return;}
        return cm.anchorFor(dec).then(function(a){return cm.sendToClaude({anchor:a,text:texto})}).then(function(){marcar(dec,'Guardado y avisado: la rutina lo publica en unos minutos (espera 3 min por fotos). Recuerda el prompt del otro chat ↓',true);});
      });
    }).catch(function(e){marcar(dec,'Guardado; el aviso directo falló ('+(e&&e.code||e&&e.message||e)+'): la rutina lo aplica en su próxima pasada.',true);});
  }
  function pintarRecordatorio(){
    var box=document.getElementById('recordatorio');if(!box){box=document.createElement('div');box.id='recordatorio';box.className='recordatorio';document.body.appendChild(box);}
    if(!elegidos.length){box.hidden=true;return;}
    var NL=String.fromCharCode(10);var lineas=elegidos.map(function(x){return '- '+x.nombre+(x.id?' → archivos '+x.id+'_1.jpg, '+x.id+'_2.jpg…':' → el id (enc-…) sale en el panel, pestaña Por encargo, cuando la rutina lo publique')});
    var prompt='Sube a la carpeta de Google Drive «Fotos tienda Nivytek» (id 1NhJyb8LRwfW-bAzQYVpe-cJkBGmqlo45) más fotos del producto (Amazon: galería del listado, y mis propias fotos si las tengo), nombradas <id>_<n>.jpg (1 = principal), para:'+NL+lineas.join(NL)+NL+'No repitas fotos ni subas publicidad de marca. La rutina de la tienda las publica sola y anota en «_PUBLICADAS - ya se pueden borrar.txt» cuáles ya usó; esas sí puedes borrarlas.';
    box.hidden=false;box.innerHTML='<b>📸 Recuerda mandar este prompt al otro chat (fotos)</b><pre></pre><div><button type="button" id="rec-copiar">Copiar prompt</button> <button type="button" id="rec-cerrar" class="sec">Listo</button></div>';
    box.querySelector('pre').textContent=prompt;
    document.getElementById('rec-copiar').onclick=function(){navigator.clipboard&&navigator.clipboard.writeText(prompt).then(function(){document.getElementById('rec-copiar').textContent='Copiado ✓'});};
    document.getElementById('rec-cerrar').onclick=function(){elegidos=[];box.hidden=true;};
  }
  document.querySelectorAll('.decision').forEach(function(dec){var pr=dec.querySelector('.d-precio'),pb=dec.querySelector('.d-pub');function habilitar(){if(pr&&pb)pb.disabled=!(Number(pr.value)>0)&&!pb.checked;}if(pr){pr.addEventListener('input',habilitar);habilitar();}var us=dec.querySelector('.usar-sug');if(us)us.addEventListener('click',function(){if(us.dataset.sug){pr.value=us.dataset.sug;habilitar();guardarDecision(dec);}});
    dec.querySelectorAll('.d-ir').forEach(function(b){b.addEventListener('click',function(){if(pr&&!(Number(pr.value)>0)){marcar(dec,'Primero escribe el precio de la tienda (paso 1) o pulsa «usar …».');pr.focus();return;}var r=dec.querySelector('.d-mod[value="'+b.dataset.mod+'"]');if(r)r.checked=true;var l=dec.querySelector('.d-uni-l');if(l)l.hidden=b.dataset.mod!=='disponible';if(pb){pb.disabled=false;pb.checked=true;}pintarBotones(dec);guardarDecision(dec);if(b.dataset.mod==='disponible')aComprar(dec,pr?pr.value:'');else quitarDeComprar(dec.dataset.key);});});
    var vz=dec.querySelector('.d-vencida');if(vz)vz.addEventListener('click',function(){if(!db||!puedeEscribir)return;if(!confirm('¿Marcar «'+dec.dataset.nombre+'» como vencida (el código o el precio ya no sirven)? La rutina la saca del Ranking.'))return;db.collection('decisiones').doc('venc-'+dec.dataset.key).set({tipo:'vencida',nombre:dec.dataset.nombre,fila:Number(dec.dataset.fila)||null,publicar:false,aplicado:false,cuando:Date.now()}).then(function(){var art=dec.closest('article');if(art)art.hidden=true;}).catch(function(e){marcar(dec,'No se pudo guardar: '+(e&&e.message||e));});});
    var qt=dec.querySelector('.d-quitar');if(qt)qt.addEventListener('click',function(){if(!confirm('¿Quitar «'+dec.dataset.nombre+'» de la tienda y de Por encargo para siempre?'))return;if(pb)pb.checked=false;dec.dataset.quitar='1';guardarDecision(dec);var art=dec.closest('article');if(art)art.hidden=true;});dec.querySelectorAll('input').forEach(function(i){i.addEventListener('change',function(){var l=dec.querySelector('.d-uni-l');if(l){var m=dec.querySelector('.d-mod:checked');l.hidden=!(m&&m.value==='disponible');}guardarDecision(dec)});});});
  /* actualizar ofertas de los canales: guarda la solicitud y despierta la sesión de la rutina con un comentario a Claude */
  function avisarActualizar(){
    var texto='ACTUALIZAR OFERTAS YA: Carlos pulsó el botón «Actualizar» del panel. Revisa los 6 canales de Telegram (PARTE -1), agrega las ofertas nuevas a las pestañas por categoría, reconstruye ranking.json y vuelve a publicar el panel (5b). Al terminar pon pendiente:false.';
    if(!(window.claude&&window.claude.use))return;
    window.claude.use('comments').then(function(cm){
      if(!cm||!cm.canSendToClaude)return;
      return cm.canSendToClaude().then(function(ok){if(ok!=='available'){ae.textContent+=' (sin aviso directo: la rutina lo atiende a las 8 am o 8 pm).';return;}
        return cm.anchorFor(ba).then(function(a){return cm.sendToClaude({anchor:a,text:texto})}).then(function(){ae.textContent='Avisado. En unos 10 a 15 minutos esta página se vuelve a publicar con las ofertas nuevas: recárgala.';});});
    }).catch(function(e){ae.textContent+=' (el aviso directo falló: '+(e&&e.code||e&&e.message||e)+'; la rutina lo atiende a las 8 am o 8 pm).';});
  }
  var ba=document.getElementById('btn-actualizar'),ae=document.getElementById('act-estado'),ta=document.getElementById('canales'),bc=document.getElementById('btn-canales'),ce2=document.getElementById('can-estado');
  function fechaCorta(ms){return ms?new Date(ms).toLocaleString('es-CO',{timeZone:'America/Bogota',day:'numeric',month:'short',hour:'numeric',minute:'2-digit'}):''}
  function pintarSolicitud(v){if(!v){ae.textContent='Nunca se ha actualizado desde aquí.';return;}ae.textContent=v.pendiente?'Solicitado el '+fechaCorta(v.cuando)+'. Revisando los canales: en unos 10 a 15 minutos esta página se vuelve a publicar con lo nuevo (recárgala).':(v.ultima?'Última actualización: '+fechaCorta(v.ultima)+(v.nuevas!=null?' · '+v.nuevas+' ofertas nuevas':''):'')+(v.error?' · '+v.error:'');ba.disabled=!!v.pendiente||!puedeEscribir;}
  ba.addEventListener('click',function(){if(!db||!puedeEscribir)return;ba.disabled=true;db.collection('solicitudes').doc('actualizar-ranking').set({pendiente:true,cuando:Date.now()},{merge:true}).then(function(){ae.textContent='Solicitado. Revisando los canales de Telegram…';avisarActualizar();}).catch(function(e){ae.textContent='No se pudo solicitar: '+(e&&e.message||e);ba.disabled=false;});});
  bc.addEventListener('click',function(){if(!db||!puedeEscribir)return;var NL=String.fromCharCode(10);var lista=ta.value.split(NL).map(function(x){return x.trim().replace(/^https?:[/][/]t[.]me[/](s[/])?/,'').replace(/^@/,'')}).filter(Boolean);
    db.collection('solicitudes').doc('canales').set({telegram:lista,cuando:Date.now()}).then(function(){ce2.textContent='Guardado: '+lista.length+' canales.';}).catch(function(e){ce2.textContent='No se pudo guardar: '+(e&&e.message||e);});});
  function precioCombo(suma,desc){return Math.floor(suma*(1-desc/100)/1000)*1000-100}
  document.querySelectorAll('.it[data-estado="combo"],.it[data-estado="sugerido"]').forEach(function(it){var d=it.querySelector('.d-desc');if(!d)return;d.addEventListener('input',function(){var suma=Number(it.querySelector('.p-suma').dataset.suma);it.querySelector('.p-desc').textContent=d.value;it.querySelector('.p-combo').textContent=fmt(precioCombo(suma,Number(d.value)||0));});});
  /* combo nuevo */
  var cc=document.getElementById('c-cat'),cp=document.getElementById('c-prod'),cd=document.getElementById('c-desc'),cl=document.getElementById('c-partes'),cf=document.getElementById('f-combo'),ce=document.getElementById('c-estado'),partes=[];
  cc.addEventListener('change',function(){var c=cc.value;cp.disabled=!c;cp.innerHTML='<option value="">Elige…</option>'+((OPC[c]||[]).map(function(o){return '<option value="'+esc(o.n)+'" data-precio="'+o.p+'">'+esc(o.n)+'</option>'}).join(''));});
  cp.addEventListener('change',function(){var o=cp.options[cp.selectedIndex];if(!o||!o.value)return;if(!partes.some(function(x){return x.n===o.value}))partes.push({n:o.value,p:Number(o.dataset.precio)||0});cp.value='';pintarPartes();});
  cd.addEventListener('input',pintarPartes);
  function pintarPartes(){var suma=partes.reduce(function(s,x){return s+x.p},0);cl.innerHTML=partes.map(function(x,i){return '<li><span>'+esc(x.n)+'<button type="button" data-q="'+i+'">quitar</button></span><b>'+fmt(x.p)+'</b></li>'}).join('')+(partes.length?'<li class="suma"><span>Por separado</span><b>'+fmt(suma)+'</b></li><li class="suma"><span>En combo ('+(Number(cd.value)||0)+' % menos)</span><b>'+fmt(precioCombo(suma,Number(cd.value)||0))+'</b></li>':'<li><span>Agrega al menos 2 productos</span></li>');}
  cl.addEventListener('click',function(e){var b=e.target.closest('button[data-q]');if(b){partes.splice(Number(b.dataset.q),1);pintarPartes();}});
  cf.addEventListener('submit',function(e){e.preventDefault();if(!db||!puedeEscribir){ce.textContent='Sin permiso para guardar.';return;}if(partes.length<2){ce.textContent='Agrega al menos 2 productos.';return;}
    var nombre=document.getElementById('c-nombre').value.trim(),suma=partes.reduce(function(s,x){return s+x.p},0),desc=Number(cd.value)||0;
    db.collection('decisiones').doc('cbn-'+nombre.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,'-').slice(0,50)).set({tipo:'combo-nuevo',nombre:nombre,componentes:partes.map(function(x){return x.n}),suma:suma,descuento:desc,precio:precioCombo(suma,desc),publicar:true,aplicado:false,cuando:Date.now()})
      .then(function(){ce.textContent='Guardado. La rutina arma la ficha y lo publica en su próxima pasada (8 am y 8 pm, o pulsa «Actualizar» arriba).';partes=[];pintarPartes();cf.reset();cd.value=10;}).catch(function(err){ce.textContent='No se pudo guardar: '+(err&&err.message||err);});});
  pintarPartes();
  /* ideas de combos: guardar como sugerido (A FALSE en la hoja) o publicar ya */
  document.querySelectorAll('.it.idea').forEach(function(it){var d=it.querySelector('.d-desc');d.addEventListener('input',function(){var suma=Number(it.querySelector('.p-suma').dataset.suma);it.querySelector('.p-desc').textContent=d.value;it.querySelector('.p-combo').textContent=fmt(precioCombo(suma,Number(d.value)||0));});
    it.querySelectorAll('.idea-btn').forEach(function(b){b.addEventListener('click',function(){var est=it.querySelector('.d-estado');if(!db||!puedeEscribir){est.textContent='Sin permiso para guardar.';return;}
      var nombre=it.dataset.nombre,comps=JSON.parse(it.dataset.componentes),suma=Number(it.querySelector('.p-suma').dataset.suma),desc=Math.min(20,Number(d.value)||0),pub=b.dataset.pub==='1';est.textContent='Guardando…';
      var comprar=JSON.parse(it.querySelector('.idea-dec').dataset.comprar||'[]');
      Promise.all(comprar.map(function(o){return db.collection('decisiones').doc('rk-'+o.nombre.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,'-').slice(0,50)).set({tipo:'ranking',nombre:o.nombre,fila:o.fila,publicar:true,precio:o.precio,modalidad:'encargo',unidades:null,aplicado:false,cuando:Date.now()});})).then(function(){return db.collection('decisiones').doc('cbn-'+(nombre+' '+comps.join(' ')).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,'-').slice(0,60)).set({tipo:'combo-nuevo',nombre:nombre,componentes:comps,suma:suma,descuento:desc,precio:precioCombo(suma,desc),publicar:pub,aplicado:false,cuando:Date.now()})
      ;}).then(function(){est.textContent=comprar.length?'Guardado: la rutina publica los productos por encargo y luego el combo (próxima pasada).':pub?'Guardado: la rutina lo publica en su próxima pasada.':'Guardado: quedará en la hoja como combo sugerido (sin publicar).';est.classList.add('ok');}).catch(function(err){est.textContent='No se pudo guardar: '+(err&&err.message||err);});});});});
  function pintarDecisiones(snap){snap.docs.forEach(function(d){var v=d.data();document.querySelectorAll('.decision[data-key="'+d.id+'"]').forEach(function(dec){if(dec.closest('article.clon'))return;
    if(v.quitar||(v.tipo==='catalogo'&&v.publicar===false&&dec.dataset.key.indexOf('ct-enc-')===0&&v.aplicado)){var art=dec.closest('article');if(art)art.hidden=true;return;}
    var pub=dec.querySelector('.d-pub');if(pub)pub.checked=!!v.publicar;var p=dec.querySelector('.d-precio');if(p&&v.precio)p.value=v.precio;if(p&&pub)pub.disabled=!(Number(p.value)>0)&&!pub.checked;if(v.modalidad){var r=dec.querySelector('.d-mod[value="'+v.modalidad+'"]');if(r)r.checked=true;var l=dec.querySelector('.d-uni-l');if(l)l.hidden=v.modalidad!=='disponible';var u=dec.querySelector('.d-uni');if(u&&v.unidades)u.value=v.unidades;}var ds=dec.querySelector('.d-desc');if(ds&&v.descuento!=null)ds.value=v.descuento;var mj2=dec.querySelector('.d-mejorar');if(mj2&&v.mejorar!=null)mj2.checked=!!v.mejorar;var nt2=dec.querySelector('.d-nota');if(nt2&&v.notas)nt2.value=v.notas;if(v.estado){var re=dec.querySelector('.d-est[value="'+v.estado+'"]');if(re)re.checked=true;var ue=dec.querySelector('.d-uni');if(ue&&v.unidades!=null)ue.value=v.unidades;var ca=dec.querySelector('.d-camino');if(ca&&v.enCamino!=null)ca.value=v.enCamino;}
    if(v.tipo==='ranking'){pintarBotones(dec);if(v.publicar&&v.modalidad==='disponible')aComprar(dec,v.precio||'');else quitarDeComprar(dec.dataset.key);}
    marcar(dec,v.aplicado?'Aplicado en la hoja':'Guardado: la rutina lo aplica en unos minutos (o en la pasada de las 8).',!!v.aplicado);});});}
  /* pedidos */
  var tb=document.getElementById('pedidos-tbody'),tot=document.getElementById('pedidos-total'),form=document.getElementById('f-pedido'),btn=document.getElementById('p-guardar'),ctb=document.getElementById('clientes-tbody'),dl=document.getElementById('clientes-lista');
  var pc=document.getElementById('p-cat'),pp=document.getElementById('p-producto'),po=document.getElementById('p-otro'),lo=document.getElementById('l-otro'),total=document.getElementById('p-total'),cant=document.getElementById('p-cant');
  function hoyBogota(){return new Date(Date.now()-5*3600e3).toISOString().slice(0,10)}
  document.getElementById('p-fecha').value=hoyBogota();
  pc.addEventListener('change',function(){var c=pc.value;lo.hidden=c!=='otro';pp.disabled=!c||c==='otro';pp.required=c!=='otro';
    pp.innerHTML='<option value="">Elige…</option>'+((OPC[c]||[]).map(function(o){return '<option value="'+esc(o.n)+'" data-precio="'+o.p+'">'+esc(o.n)+'</option>'}).join(''));});
  function sugerir(){var o=pp.options[pp.selectedIndex];if(o&&o.dataset.precio)total.value=Number(o.dataset.precio)*(Number(cant.value)||1);}
  pp.addEventListener('change',sugerir);cant.addEventListener('input',sugerir);
  var col=null;
  function pintar(docs){
    var suma=0,clientes={};
    var deuda=0;
    if(!docs.length){tb.innerHTML='<tr><td colspan="9" class="estado-db">Sin pedidos todavía.</td></tr>';tot.textContent='';ctb.innerHTML='<tr><td colspan="6" class="estado-db">Sin pedidos todavía.</td></tr>';return;}
    tb.innerHTML=docs.map(function(d){var p=d.data();var db_=p.estado==='Cancelado'||p.estado==='Pagado'?0:(Number(p.debe)||0);if(p.estado!=='Cancelado'){suma+=Number(p.total)||0;deuda+=db_;var k=String(p.cliente||'').trim().toLowerCase();var c=clientes[k]||(clientes[k]={nombre:p.cliente,n:0,total:0,debe:0,ultimo:'',prods:[]});c.n++;c.total+=Number(p.total)||0;c.debe+=db_;if(p.fecha>c.ultimo)c.ultimo=p.fecha;c.prods.push(p.producto);}
      return '<tr'+(db_?' class="debe"':'')+'><td>'+esc(p.fecha)+'</td><td>'+esc(p.cliente)+(p.contacto?'<br><small>WhatsApp: '+esc(p.contacto)+'</small>':'')+(p.nota?'<br><small>'+esc(p.nota)+'</small>':'')+'</td><td>'+esc(p.producto)+'</td><td>'+esc(p.cantidad)+'</td><td>'+(p.total==null||p.total===''?'—':fmt(p.total))+'</td><td>'+(db_?'<b>'+fmt(db_)+'</b>':'—')+'</td><td>'+esc(p.entrega)+'</td><td>'+(puedeEscribir?'<select data-id="'+d.id+'">'+['Pedido','Pagado','Entregado','Cancelado'].map(function(e){return '<option'+(e===p.estado?' selected':'')+'>'+e+'</option>'}).join('')+'</select>':esc(p.estado))+'</td><td>'+(db_?'<button type="button" class="wa" data-wa="'+d.id+'" data-nombre="'+esc(p.cliente)+'" data-contacto="'+esc(p.contacto||'')+'" data-debe="'+db_+'" data-producto="'+esc(p.producto)+'">💬 Recordar</button>':'')+(puedeEscribir?'<button type="button" data-borrar="'+d.id+'">Borrar</button>':'')+'</td></tr>';}).join('');
    tot.textContent='Total vendido (sin cancelados): '+fmt(suma)+' · '+docs.length+' pedido'+(docs.length===1?'':'s')+(deuda?' · Te deben: '+fmt(deuda)+' (al marcar un pedido como Pagado deja de contar)':'');
    var lista=Object.keys(clientes).map(function(k){return clientes[k]}).sort(function(a,b){return b.total-a.total});
    ctb.innerHTML=lista.map(function(c){return '<tr'+(c.debe?' class="debe"':'')+'><td>'+esc(c.nombre)+'</td><td>'+c.n+'</td><td>'+fmt(c.total)+'</td><td>'+(c.debe?'<b>'+fmt(c.debe)+'</b>':'—')+'</td><td>'+esc(c.ultimo)+'</td><td>'+esc(c.prods.join(', '))+'</td></tr>'}).join('')||'<tr><td colspan="6" class="estado-db">Sin clientes todavía.</td></tr>';
    dl.innerHTML=lista.map(function(c){return '<option value="'+esc(c.nombre)+'">'}).join('');
  }
  if(window.claude&&window.claude.use){window.claude.use('db').then(function(d){
    clearTimeout(timer);if(!d){est.textContent='Registro no disponible en esta vista.';btn.disabled=true;return;}
    db=d;col=db.collection('pedidos');
    window.claude.use('user').then(function(u){puedeEscribir=!!(u&&(u.isOwner()||u.canEdit()||u.can('data.write')!==false));btn.disabled=!puedeEscribir;est.textContent=puedeEscribir?'Registra cada venta aquí; se guarda para los dos.':'Solo lectura: pide acceso de edición para registrar pedidos.';
      document.querySelectorAll('.decision input').forEach(function(i){i.disabled=!puedeEscribir});});
    col.orderBy('fecha','desc').limit(300).onSnapshot(function(snap){pintar(snap.docs);},function(e){est.textContent='Error al leer pedidos: '+(e&&e.message||e);});
    db.collection('decisiones').limit(500).onSnapshot(pintarDecisiones,function(){});
    db.collection('solicitudes').doc('actualizar-ranking').onSnapshot(function(d){pintarSolicitud(d.exists?d.data():null)},function(){ae.textContent='';});
    db.collection('solicitudes').doc('canales').onSnapshot(function(d){if(d.exists&&!ta.value)ta.value=(d.data().telegram||[]).join(String.fromCharCode(10));},function(){});
  });}else{clearTimeout(timer);est.textContent='Registro no disponible en esta vista.';btn.disabled=true;}
  form.addEventListener('submit',function(e){e.preventDefault();if(!col||!puedeEscribir)return;btn.disabled=true;
    var prod=pc.value==='otro'?(po.value.trim()||'Otro producto'):pp.value;
    col.add({fecha:document.getElementById('p-fecha').value,cliente:document.getElementById('p-cliente').value.trim(),contacto:document.getElementById('p-contacto').value.trim(),categoria:pc.value,producto:prod,cantidad:Number(cant.value)||1,total:total.value===''?null:Number(total.value),entrega:document.getElementById('p-entrega').value,debe:Number(document.getElementById('p-debe').value)||0,nota:document.getElementById('p-nota').value.trim(),estado:document.getElementById('p-estado').value,creado:Date.now()})
      .then(function(){form.reset();document.getElementById('p-fecha').value=hoyBogota();pp.innerHTML='<option value="">Primero la categoría</option>';pp.disabled=true;lo.hidden=true;est.textContent='Pedido guardado.';}).catch(function(err){est.textContent='No se pudo guardar: '+(err&&err.message||err);}).finally(function(){btn.disabled=false;});});
  tb.addEventListener('change',function(e){var s=e.target.closest('select[data-id]');if(s&&col)col.doc(s.dataset.id).update({estado:s.value}).catch(function(err){est.textContent='No se pudo actualizar: '+(err&&err.message||err);});});
  tb.addEventListener('click',function(e){var w=e.target.closest('button[data-wa]');if(w){var nom=(w.dataset.nombre||'').split('(')[0].trim();var msg='Hola '+nom+', te escribe Carlos de Nivytek. Te recuerdo que queda un saldo pendiente de '+fmt(Number(w.dataset.debe))+' por '+w.dataset.producto+'. ¿Cuándo te queda bien ponerte al día? Gracias.';var tel=(w.dataset.contacto||'').replace(/\D/g,'');if(tel.length===10)tel='57'+tel;try{navigator.clipboard&&navigator.clipboard.writeText(msg);}catch(x){}window.open(tel.length>=12?'https://wa.me/'+tel+'?text='+encodeURIComponent(msg):'https://wa.me/?text='+encodeURIComponent(msg),'_blank');est.textContent=tel.length>=12?'Se abrió el chat de WhatsApp con el mensaje listo: solo dale enviar.':'Se abrió WhatsApp con el mensaje listo (también quedó copiado): elige el contacto «'+(w.dataset.contacto||nom)+'» y pégalo o envíalo.';return;}var b=e.target.closest('button[data-borrar]');if(!b||!col)return;if(b.dataset.confirmar){col.doc(b.dataset.borrar).delete().catch(function(err){est.textContent='No se pudo borrar: '+(err&&err.message||err);});}else{b.dataset.confirmar='1';b.textContent='¿Seguro? Borrar';}});
})();
</script>
`;
writeFileSync(salida, html);
console.log(`Fotos incrustadas: ${[...cacheImg.values()].filter(Boolean).length} de ${cacheImg.size} · `, `Administración: ${items.length} referencias, ${ranking.filas.length} ofertas → ${salida}`);
