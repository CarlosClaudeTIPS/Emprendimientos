/* ============================================================
   Tienda digital — núcleo compartido (sin dependencias)
   Carga config.json + catalogo.json, construye encabezado/pie,
   enlaces de WhatsApp, carrito, tarjetas y analítica.
   ============================================================ */
(function () {
  'use strict';

  const T = window.Tienda = window.Tienda || {};
  const BASE = (document.querySelector('base') && document.querySelector('base').getAttribute('href')) || '';
  const LS = {
    carrito: 'tienda_carrito',
    borradorCatalogo: 'tienda_borrador_catalogo',
    borradorConfig: 'tienda_borrador_config',
    previsualizar: 'tienda_previsualizar',
    metricas: 'tienda_metricas'
  };
  T.LS = LS;

  /* ---------- Utilidades ---------- */
  const $ = (sel, ctx) => (ctx || document).querySelector(sel);
  const $$ = (sel, ctx) => Array.from((ctx || document).querySelectorAll(sel));
  T.$ = $; T.$$ = $$;

  T.esc = (s) => String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

  T.formatoPrecio = (n) => {
    if (n == null || isNaN(n)) return '';
    return '$' + Math.round(Number(n)).toLocaleString('es-CO');
  };

  T.descuento = (p) => {
    if (!p.precioAnterior || p.precioAnterior <= p.precio) return 0;
    return Math.round((1 - p.precio / p.precioAnterior) * 100);
  };

  T.slug = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

  T.leerLS = (k, def) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : def; } catch (e) { return def; } };
  T.guardarLS = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* sin almacenamiento */ } };

  T.param = (k) => new URLSearchParams(location.search).get(k);

  T.ruta = (rel) => BASE + rel;

  T.toast = (msg) => {
    let t = $('.toast');
    if (!t) { t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
    t.textContent = msg; t.classList.add('visible');
    clearTimeout(t._tm); t._tm = setTimeout(() => t.classList.remove('visible'), 2200);
  };

  /* ---------- Carga de datos ---------- */
  T.previsualizando = () => T.param('preview') === '1' || T.leerLS(LS.previsualizar, false) === true;

  T.cargar = async function () {
    if (T.datos) return T.datos;
    const [cfgRes, catRes, slugRes] = await Promise.all([
      fetch(T.ruta('data/config.json'), { cache: 'no-cache' }),
      fetch(T.ruta('data/catalogo.json'), { cache: 'no-cache' }),
      fetch(T.ruta('data/slugs.json'), { cache: 'no-cache' }).catch(() => null)
    ]);
    let config = await cfgRes.json();
    let catalogo = await catRes.json();
    /* Nombre de la página estática de cada producto (p/<slug>.html); lo genera scripts/generar-paginas.mjs */
    T.slugs = {}; try { if (slugRes && slugRes.ok) T.slugs = await slugRes.json(); } catch (e) { /* sin slugs: se usa el id */ }
    T.modoBorrador = false;
    if (T.previsualizando()) {
      const bc = T.leerLS(LS.borradorCatalogo, null);
      const bcfg = T.leerLS(LS.borradorConfig, null);
      if (bc) { catalogo = bc; T.modoBorrador = true; }
      if (bcfg) { config = bcfg; T.modoBorrador = true; }
    }
    /* Productos por encargo: salen de la pestaña "Publicado en tienda" del
       Google Sheet "Catálogo Nivytek (tienda)" y se publican en data/encargo.json.
       Si el archivo falta o falla, la tienda sigue funcionando sin ellos. */
    let enc = null;
    const csvVitrina = (config.vitrina || {}).csv;
    if (csvVitrina) {
      try {
        /* Máximo 4 s: si Google no responde (pestaña sin publicar, sin internet), la tienda no se queda esperando */
        const ctl = new AbortController(); const tiempo = setTimeout(() => ctl.abort(), 4000);
        const r = await fetch(csvVitrina, { cache: 'no-cache', signal: ctl.signal }).finally(() => clearTimeout(tiempo));
        const txt = r.ok ? await r.text() : '';
        /* Si la pestaña no está publicada en la web, Google devuelve HTML: se ignora y se usa la copia local */
        if (txt && !/^\s*</.test(txt) && /^id,/i.test(txt.trim())) { const filas = T.leerCSV(txt); if (filas.length) enc = { productos: filas }; }
      } catch (e) { /* la hoja no respondió: se usa la copia local */ }
    }
    let local = null;
    try {
      const encRes = await fetch(T.ruta('data/encargo.json'), { cache: 'no-cache' });
      if (encRes.ok) local = await encRes.json();
    } catch (e) { /* sin copia local */ }
    if (!enc) enc = local;
    /* Fotos mejoradas guardadas en la tienda: tienen prioridad sobre la URL externa de la hoja */
    if (enc && local && local !== enc) {
      const fotos = Object.fromEntries((local.productos || []).filter(p => p.foto && !/^https?:/.test(p.foto)).map(p => [p.id, p.foto]));
      (enc.productos || []).forEach(p => { if (fotos[p.id]) p.foto = fotos[p.id]; });
    }
    if (enc) T.agregarEncargo(catalogo, enc);
    /* Combos (kits) de la pestaña "Combos" de la hoja; se arman a partir de los productos que ya están en el catálogo */
    try { const cRes = await fetch(T.ruta('data/combos.json'), { cache: 'no-cache' }); if (cRes.ok) T.agregarCombos(catalogo, await cRes.json()); } catch (e) { /* sin combos */ }
    try { const rRes = await fetch(T.ruta('data/resenas.json'), { cache: 'no-cache' }); if (rRes.ok) T.agregarResenas(catalogo, await rRes.json()); } catch (e) { /* sin reseñas */ }
    catalogo.productos = (catalogo.productos || []).map(T.normalizarProducto).map(p => Object.assign(p, { slug: p.slug || T.slugs[p.id] || String(p.id).replace(/^ya-/, '') }));
    catalogo.categorias = (catalogo.categorias || []).slice().sort((a, b) => (a.orden || 0) - (b.orden || 0));
    T.datos = { config, catalogo };
    T.aplicarMarca(config);
    T.analitica(config);
    return T.datos;
  };

  /* Categorías de la hoja de ofertas -> categorías de la tienda */
  T.CATEGORIAS_ENCARGO = {
    'hogar y cocina': { id: 'hogar', nombre: 'Hogar y cocina', icono: 'svg:casa' },
    'tecnología': { id: 'tecnologia', nombre: 'Tecnología y gadgets', icono: 'svg:enchufe' },
    'cuidado personal': { id: 'cuidado-personal', nombre: 'Cuidado personal', icono: 'svg:hoja' },
    'cuidado personal y belleza': { id: 'cuidado-personal', nombre: 'Cuidado personal', icono: 'svg:hoja' },
    'moda y accesorios': { id: 'moda', nombre: 'Moda y accesorios', icono: 'svg:bolso' },
    'carro y moto': { id: 'carro-moto', nombre: 'Carro y moto', icono: 'svg:etiqueta' },
    'bebés y niños': { id: 'bebes-ninos', nombre: 'Bebés y niños', icono: 'svg:etiqueta' },
    'mascotas': { id: 'mascotas', nombre: 'Mascotas', icono: 'svg:etiqueta' },
    'deporte': { id: 'deporte', nombre: 'Deporte', icono: 'svg:etiqueta' },
    'videojuegos': { id: 'videojuegos', nombre: 'Videojuegos', icono: 'svg:etiqueta' },
    'herramientas': { id: 'herramientas', nombre: 'Herramientas', icono: 'svg:etiqueta' },
    'oficina y estudio': { id: 'oficina', nombre: 'Oficina y estudio', icono: 'svg:etiqueta' },
    'navidad y fiestas': { id: 'navidad', nombre: 'Navidad y fiestas', icono: 'svg:estrella' }
  };

  /* CSV publicado de la pestaña "Vitrina (pública)" -> lista de objetos por encabezado */
  T.leerCSV = (txt) => {
    const filas = []; let fila = [], campo = '', q = false;
    for (let i = 0; i < txt.length; i++) {
      const c = txt[i];
      if (q) { if (c === '"') { if (txt[i + 1] === '"') { campo += '"'; i++; } else q = false; } else campo += c; }
      else if (c === '"') q = true;
      else if (c === ',') { fila.push(campo); campo = ''; }
      else if (c === '\n') { fila.push(campo); filas.push(fila); fila = []; campo = ''; }
      else if (c !== '\r') campo += c;
    }
    if (campo || fila.length) { fila.push(campo); filas.push(fila); }
    const enc = (filas.shift() || []).map(h => h.trim());
    return filas.map(f => Object.fromEntries(enc.map((h, i) => [h, (f[i] || '').trim()])))
      .map(o => Object.assign(o, { nombre: o.nombre, precio: String(o.precio || '').replace(/[^\d]/g, '') }))
      .filter(o => o.id);
  };

  T.agregarEncargo = (catalogo, enc) => {
    catalogo.ofertasActualizadas = (enc && enc.actualizado) || '';
    const lista = (enc && Array.isArray(enc.productos)) ? enc.productos : [];
    catalogo.productos = catalogo.productos || [];
    catalogo.categorias = catalogo.categorias || [];
    lista.forEach((e, i) => {
      const estado = String(e.estado || '').toLowerCase();
      const precio = Number(e.precio) || 0;
      if (!e.id || !e.nombre || !precio || estado.startsWith('oculto')) return;
      if (catalogo.productos.some(p => p.id === e.id)) return;
      const clave = String(e.categoria || '').trim().toLowerCase();
      const c = T.CATEGORIAS_ENCARGO[clave] || { id: 'otros', nombre: 'Otros', icono: 'svg:estrella' };
      if (!catalogo.categorias.some(x => x.id === c.id)) {
        catalogo.categorias.push({ id: c.id, nombre: c.nombre, icono: c.icono, descripcion: '', orden: 50 + catalogo.categorias.length, visible: true });
      }
      const agotado = estado.startsWith('agotado');
      const enStock = String(e.modalidad || '').toLowerCase().startsWith('disponible ya');
      const unidades = parseInt(e.unidades, 10);
      /* Descripción completa (columna de la hoja). Formato:
         "Marca: X" -> especificaciones; párrafos -> descripción; "- ..." -> beneficios;
         secciones "Cómo se usa:", "Precauciones:", "Ingredientes clave: ...", "Incluye:". */
      const lineas = String(e.descripcionLarga || '').split(/\r?\n/).map(l => l.trim()).filter(Boolean);
      const especificaciones = {}; const beneficios = []; const parrafos = [];
      const instrucciones = []; const precauciones = []; const incluye = [];
      let seccion = '';
      lineas.forEach(l => {
        const m = l.match(/^(marca|ingredientes clave|contenido|c[oó]mo se usa|precauciones|contraindicaciones|incluye)\s*:\s*(.*)$/i);
        if (m) {
          const k = m[1].toLowerCase(); const v = m[2].trim();
          if (k === 'marca') { especificaciones.Marca = v.replace(/\s*\(verificar[^)]*\)/i, '').trim(); seccion = ''; }
          else if (k.startsWith('ingredientes')) { if (v) especificaciones['Ingredientes clave'] = v; seccion = ''; }
          else if (k === 'contenido') { if (v) especificaciones.Contenido = v; seccion = ''; }
          else { seccion = k.startsWith('c') && k.includes('usa') ? 'uso' : k === 'incluye' ? 'incluye' : 'prec'; if (v) (seccion === 'uso' ? instrucciones : seccion === 'incluye' ? incluye : precauciones).push(v); }
          return;
        }
        const viñeta = /^[-•]\s*/.test(l); const txt = l.replace(/^[-•]\s*/, '');
        if (seccion === 'uso') instrucciones.push(txt);
        else if (seccion === 'prec') precauciones.push(txt);
        else if (seccion === 'incluye') incluye.push(txt);
        else if (viñeta) beneficios.push(txt);
        else parrafos.push(txt);
      });
      const guia = String(e.guia || '').trim();
      const textoGuia = /^gu[ií]a/i.test(guia) ? `Con tu compra te enviamos por WhatsApp una ${guia.toLowerCase()} en español.` : '';
      catalogo.productos.push({
        id: e.id, nombre: e.nombre, categoria: c.id, precio,
        imagenes: (e.fotos && e.fotos.length) ? e.fotos : (e.foto ? [e.foto] : []), descripcionCorta: e.descripcion || '',
        descripcion: parrafos.join('\n'), beneficios, especificaciones, instrucciones, precauciones,
        incluye: textoGuia ? incluye.concat([textoGuia.replace(/^Con tu compra te enviamos por WhatsApp una /, '').replace(/\.$/, '').replace(/^./, c => c.toUpperCase())]) : incluye,
        guia: textoGuia,
        modalidad: enStock ? 'stock' : 'encargo',
        consultar: estado.startsWith('consultar'),
        disponible: !agotado, visible: true, nuevo: T.esReciente(e.publicado), destacado: !agotado, orden: 500 + i,
        oferta: !agotado && !enStock, // «Ofertas de hoy»: lo que traemos por encargo cambia a diario (Carlos, 29/11/2026)
        stock: enStock ? (agotado ? 0 : (unidades > 0 ? unidades : null)) : null,
        fechaCreacion: e.publicado || '', ofertaHasta: e.ofertaHasta || ''
      });
    });
  };
  /* Combos: cada kit es un producto más. Precio de la hoja; fotos, stock y disponibilidad se derivan de sus componentes. */
  /* Opiniones de compradores (data/resenas.json): { resenas: { <id>: { calificacion, opiniones, fuente, consultado, destacan:[], critican:[] } } }.
     Son calificaciones públicas de la tienda donde se consiguió el producto (normalmente Amazon EE. UU.), resumidas en español.
     No se copian reseñas textuales ni se enlaza a la tienda de origen. Solo se muestra si hay calificación. */
  T.agregarResenas = (catalogo, datos) => {
    const r = (datos && datos.resenas) || {};
    catalogo.productos.forEach(p => {
      const x = r[p.id];
      if (x && Number(x.calificacion) > 0) p.resenas = { calificacion: Number(x.calificacion), opiniones: Number(x.opiniones) || 0, fuente: x.fuente || 'Amazon Estados Unidos', consultado: x.consultado || '', destacan: x.destacan || [], critican: x.critican || [] };
    });
    // combos: la calificación de cada componente por separado (no se promedian)
    catalogo.productos.filter(p => p.esCombo).forEach(k => {
      k.resenasComponentes = (k.componentes || []).map(id => catalogo.productos.find(p => p.id === id)).filter(p => p && p.resenas).map(p => ({ id: p.id, nombre: p.nombre, resenas: p.resenas }));
      // solo cuando TODOS los componentes tienen calificación: promedio simple y total de calificaciones sumadas
      if (k.resenasComponentes.length && k.resenasComponentes.length === (k.componentes || []).length) {
        const cs = k.resenasComponentes; const prom = cs.reduce((a, c) => a + c.resenas.calificacion, 0) / cs.length;
        k.resenasResumen = { promedio: Math.round(prom * 10) / 10, total: cs.reduce((a, c) => a + (c.resenas.opiniones || 0), 0), fuente: cs[0].resenas.fuente };
      } else k.resenasComponentes = [];
    });
  };
  T.numOpiniones = (n) => n >= 1000 ? `más de ${T.formatoNumero(Math.floor(n / 1000) * 1000)}` : String(n);
  T.formatoNumero = (n) => Number(n).toLocaleString('es-CO');
  T.estrellas = (cal) => `<span class="estrellas" style="--cal:${(Math.max(0, Math.min(5, cal)) / 5 * 100).toFixed(1)}%" aria-label="${String(cal).replace('.', ',')} de 5 estrellas"><span>★★★★★</span><span class="estrellas-llenas">★★★★★</span></span>`;
  T.opinionesCortas = (n) => n >= 1000 ? `${Math.floor(n / 1000)} mil+` : String(n);
  T.lineaResenas = (p, compacta) => (p.esCombo && p.resenasResumen) ? `<span class="resenas-linea" title="Promedio de las calificaciones de los productos del combo en ${T.esc(p.resenasResumen.fuente)}">${T.estrellas(p.resenasResumen.promedio)} <b>${String(p.resenasResumen.promedio).replace('.', ',')}</b> <span>${compacta ? `(${T.opinionesCortas(p.resenasResumen.total)})` : `· promedio de sus ${p.resenasComponentes.length} productos · ${T.numOpiniones(p.resenasResumen.total)} calificaciones en total`}</span></span>` : p.resenas ? `<span class="resenas-linea" title="Calificación de compradores en ${T.esc(p.resenas.fuente)}">${T.estrellas(p.resenas.calificacion)} <b>${String(p.resenas.calificacion).replace('.', ',')}</b>${p.resenas.opiniones ? (compacta ? ` <span>(${T.opinionesCortas(p.resenas.opiniones)})</span>` : ` · ${T.numOpiniones(p.resenas.opiniones)} opiniones`) : ''}</span>` : '';
  T.bloqueResenas = (p) => {
    if (p.esCombo) {
      const cs = p.resenasComponentes || []; if (!cs.length) return '';
      const fuente = cs[0].resenas.fuente; const fechas = Array.from(new Set(cs.map(c => c.resenas.consultado).filter(Boolean)));
      return `<div class="bloque resenas-bloque"><h2>Lo que dicen los compradores de cada producto</h2>
      <div class="resenas-cabecera">${T.estrellas(p.resenasResumen.promedio)}<strong>${String(p.resenasResumen.promedio).replace('.', ',')} de 5</strong><span>promedio de los ${cs.length} productos · ${T.numOpiniones(p.resenasResumen.total)} compradores calificaron estos productos en total</span></div>
      <p style="color:var(--texto-suave);margin:0 0 .8rem">El combo lo armamos nosotros; abajo va la calificación de cada producto por separado.</p>
      ${cs.map(c => `<div class="resenas-comp"><a href="${T.urlProducto(T.producto(c.id) || { id: c.id, slug: c.id })}">${T.esc(c.nombre)}</a><div class="resenas-cabecera">${T.estrellas(c.resenas.calificacion)}<strong>${String(c.resenas.calificacion).replace('.', ',')} de 5</strong>${c.resenas.opiniones ? `<span>${T.numOpiniones(c.resenas.opiniones)} calificaciones</span>` : ''}</div>${c.resenas.destacan.length ? `<p class="resenas-mini"><b>Destacan:</b> ${T.esc(c.resenas.destacan.join(' · '))}</p>` : ''}${c.resenas.critican.length ? `<p class="resenas-mini"><b>Critican:</b> ${T.esc(c.resenas.critican.join(' · '))}</p>` : ''}</div>`).join('')}
      <p class="nota-legal">Calificaciones públicas de compradores en ${T.esc(fuente)}${fechas.length ? `, consultadas el ${T.esc(fechas.join(' y '))}` : ''}. No reproducimos reseñas textuales.</p></div>`;
    }
    const r = p.resenas; if (!r) return '';
    const lista = (t, arr, cls) => arr && arr.length ? `<div class="resenas-col ${cls}"><h3>${t}</h3><ul>${arr.map(x => `<li>${T.esc(x)}</li>`).join('')}</ul></div>` : '';
    return `<div class="bloque resenas-bloque"><h2>Lo que dicen los compradores</h2>
      <div class="resenas-cabecera">${T.estrellas(r.calificacion)}<strong>${String(r.calificacion).replace('.', ',')} de 5</strong>${r.opiniones ? `<span>${T.numOpiniones(r.opiniones)} compradores lo calificaron</span>` : ''}</div>
      <div class="resenas-cols">${lista('Lo que más destacan', r.destacan, 'bien')}${lista('Lo que algunos critican', r.critican, 'mal')}</div>
      <p class="nota-legal">Calificación pública de compradores en ${T.esc(r.fuente)}${r.consultado ? `, consultada el ${T.esc(r.consultado)}` : ''}. Resumen en español elaborado por ${T.esc((T.datos && T.datos.config && T.datos.config.negocio && T.datos.config.negocio.nombre) || 'Nivytek')}; no reproducimos reseñas textuales.</p>
    </div>`;
  };

  T.agregarCombos = (catalogo, datos) => {
    const lista = (datos && Array.isArray(datos.combos)) ? datos.combos : [];
    catalogo.productos = catalogo.productos || [];
    lista.forEach((k, i) => {
      if (!k.id || !k.nombre || !k.publicado || !(Number(k.precio) > 0)) return;
      if (catalogo.productos.some(p => p.id === k.id)) return;
      const comps = (k.componentes || []).map(id => catalogo.productos.find(p => p.id === id)).filter(Boolean);
      if (comps.length < 2) return;
      const n = (p) => T.normalizarProducto(p);
      const todosStock = comps.every(p => n(p).modalidad !== 'encargo');
      const stocks = comps.map(p => n(p).stock).filter(s => s != null);
      const disponible = comps.every(p => n(p).disponible !== false);
      const suma = comps.reduce((s, p) => s + (Number(p.precio) || 0), 0);
      const cat = comps[0].categoria;
      const nombres = comps.map(p => p.nombre);
      const imagenes = k.imagenes && k.imagenes.length ? k.imagenes : comps.map(p => (p.imagenes && p.imagenes[0]) || (p.foto || '')).filter(Boolean);
      catalogo.productos.push({
        id: k.id, nombre: k.nombre, categoria: cat, precio: Number(k.precio), precioAnterior: suma > Number(k.precio) ? suma : null, oferta: suma > Number(k.precio),
        imagenes, descripcionCorta: k.descripcionCorta || '', descripcion: k.descripcion || '',
        beneficios: (k.beneficios && k.beneficios.length) ? k.beneficios : [`Ahorras ${T.formatoPrecio(suma - Number(k.precio))} frente a comprarlos por separado`].concat(comps.flatMap(p => (p.beneficios || []).slice(0, 1))),
        especificaciones: Object.assign({ Incluye: nombres.join(' + ') }, k.especificaciones || {}),
        incluye: nombres, instrucciones: k.instrucciones || [], precauciones: (k.precauciones && k.precauciones.length) ? k.precauciones : Array.from(new Set(comps.flatMap(p => (p.precauciones || []).slice(0, 2)))),
        preguntas: k.preguntas || [], relacionados: comps.map(p => p.id), palabrasClave: ['combo', 'kit', 'rutina'].concat(comps.flatMap(p => p.palabrasClave || [])),
        modalidad: todosStock ? 'stock' : 'encargo', esCombo: true, componentes: comps.map(p => p.id),
        guia: todosStock ? '' : 'Este kit mezcla productos de entrega inmediata con otros por encargo: te confirmamos la fecha de entrega por WhatsApp.',
        disponible, visible: true, nuevo: T.esReciente(datos.actualizado), destacado: disponible, popular: false, orden: 300 + i,
        stock: stocks.length ? Math.min.apply(null, stocks) : null, fechaCreacion: datos.actualizado || ''
      });
    });
  };
  T.esCombo = (p) => !!p.esCombo;
  T.esEncargo = (p) => p.modalidad === 'encargo';
  T.TEXTO_ENCARGO = 'Por encargo: llega en máximo 15 días. Lo separas con $20.000 o el 10% del valor.';

  /* ---------- Entrega estimada, pagos, etiquetas y preguntas por ficha (mejoras de conversión, 10/12/2026) ----------
     Todo sale de config.entrega / config.mediosPago / config.politicas: no se inventa ningún plazo ni medio de pago. */
  T.DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
  T.MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  T.cfgEntrega = () => ((T.datos && T.datos.config) || {}).entrega || {};
  /* Fecha de hoy en Bogotá (la tienda se ve desde cualquier zona horaria y se construye en un servidor) */
  T.hoyBogota = () => { try { const d = new Date(new Date().toLocaleString('en-US', { timeZone: 'America/Bogota' })); d.setHours(0, 0, 0, 0); return d; } catch (e) { const d = new Date(); d.setHours(0, 0, 0, 0); return d; } };
  T.sumarDias = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
  T.fechaDia = (d) => `${T.DIAS[d.getDay()]} ${d.getDate()}`;                // «jueves 11»
  T.fechaLarga = (d) => `${T.DIAS[d.getDay()]} ${d.getDate()} de ${T.MESES[d.getMonth()]}`; // «jueves 11 de diciembre»
  /* Próximo día de domicilio (lunes o jueves) estrictamente después de `desde` */
  T.proximaEntrega = (desde) => {
    const dias = T.cfgEntrega().diasDomicilio || [1, 4];
    let d = T.sumarDias(desde || T.hoyBogota(), 1);
    for (let i = 0; i < 8 && !dias.includes(d.getDay()); i++) d = T.sumarDias(d, 1);
    return d;
  };
  T.fechaNavidad = () => { const t = T.temporada(); const n = T.cfgEntrega().navidad; if (!t || t.tema !== 'navidad' || !n) return null; const d = new Date(n + 'T00:00:00'); return isNaN(d) ? null : d; };
  /* Entrega estimada del producto: {fecha, texto, corto, antesNavidad} o null si no aplica (agotado) */
  T.entrega = (p) => {
    if (!p.disponible) return null;
    const hoy = T.hoyBogota();
    if (T.esEncargo(p)) {
      const f = T.sumarDias(hoy, T.cfgEntrega().diasEncargo || 15);
      return { fecha: f, encargo: true, texto: `Por encargo: llega a más tardar el ${T.fechaLarga(f)}`, corto: `Llega máx. el ${f.getDate()} de ${T.MESES[f.getMonth()].slice(0, 3)}` };
    }
    const f = T.proximaEntrega(hoy); const nav = T.fechaNavidad();
    const antesNavidad = !!(nav && f <= nav);
    return { fecha: f, encargo: false, antesNavidad, texto: `Pide hoy y lo recibes el ${T.fechaDia(f)}`, corto: `Lo recibes el ${T.fechaDia(f)}` };
  };
  T.lineaEntrega = (p) => {
    const e = T.entrega(p); if (!e) return '';
    const c = T.cfgEntrega(); const ciudad = c.ciudad || 'Bogotá';
    if (e.encargo) return `<p class="linea-entrega encargo">${T.icoCat.reloj}<span><b>${T.esc(e.texto)}</b> (máximo ${c.diasEncargo || 15} días). Te confirmamos por WhatsApp si la oferta sigue activa antes de que separes.</span></p>`;
    return `<p class="linea-entrega">${T.icoCat.camion}<span><b>${T.esc(e.texto)}</b> a domicilio en ${T.esc(ciudad)}, con envío gratis${e.antesNavidad ? ' · <b class="antes-navidad">llega antes de Navidad</b>' : ''}${c.recogida ? `. O recógelo cualquier día ${T.esc(c.recogida)}` : ''}.</span></p>`;
  };
  /* Medios de pago junto al botón (config.mediosPago) */
  T.mediosPago = () => {
    const m = ((T.datos && T.datos.config) || {}).mediosPago || []; if (!m.length) return '';
    return `<div class="medios-pago"><span>Pagas al confirmar:</span>${m.map(x => `<b>${T.esc(x.nombre)}${x.nota ? ` <small>${T.esc(x.nota)}</small>` : ''}</b>`).join('')}</div>`;
  };
  /* Ahorro frente al precio anterior (en combos, frente a comprar por separado) */
  T.lineaAhorro = (p) => {
    const d = T.descuento(p); if (d <= 0) return '';
    return `<span class="precio-descuento">Ahorras ${T.formatoPrecio(p.precioAnterior - p.precio)} (${d} %)${p.esCombo ? ' frente a comprar por separado' : ''}</span>`;
  };
  /* Compatibilidad / para quién es: solo si la ficha ya trae ese dato en especificaciones */
  T.lineaCompat = (p) => {
    const e = p.especificaciones || {}; const v = e.Compatibilidad || e['Compatible con'] || e.Compatible || p.paraQuien; if (!v) return '';
    return `<p class="compat">${T.icoCat.enchufe}<span><b>Compatible con:</b> ${T.esc(v)}</span></p>`;
  };
  /* Barra superior: envío gratis + fecha límite para recibir antes de Navidad (derivada de los días de domicilio) */
  T.barraAviso = () => {
    const c = T.cfgEntrega(); const ciudad = c.ciudad || 'Bogotá'; const hoy = T.hoyBogota(); const nav = T.fechaNavidad();
    let txt = `${T.icoCat.camion}<span><b>Envío gratis</b> a domicilio en ${T.esc(ciudad)}</span>`;
    if (nav && hoy <= nav) {
      // última entrega a domicilio que cae en o antes del 24: hay que pedir hasta el día anterior
      let ult = new Date(nav); const dias = c.diasDomicilio || [1, 4];
      for (let i = 0; i < 8 && !dias.includes(ult.getDay()); i++) ult = T.sumarDias(ult, -1);
      const limite = T.sumarDias(ult, -1);
      if (hoy <= limite) txt += `<span class="sep">·</span><span>Pide hasta el <b>${T.esc(T.fechaDia(limite))} de ${T.MESES[limite.getMonth()]}</b> y lo recibes el ${T.esc(T.fechaDia(ult))}, <b class="oro">antes de Navidad</b></span>`;
      else txt += `<span class="sep">·</span><span>Recogida en ${T.esc(ciudad)} todos los días ${T.esc(c.recogida || '')}</span>`;
    } else txt += `<span class="sep">·</span><span>Pagas solo después de confirmar</span>`;
    return `<div class="barra-aviso"><div class="contenedor">${txt}</div></div>`;
  };
  /* Preguntas por ficha (2–3): entrega, originalidad (solo si la propia ficha lo dice), garantía legal y pago. */
  T.faqsProducto = (p) => {
    const c = T.cfgEntrega(); const ciudad = c.ciudad || 'Bogotá'; const out = []; const e = T.entrega(p);
    const pagos = ((T.datos && T.datos.config) || {}).mediosPago || [];
    const txtPagos = pagos.map(x => x.nombre + (x.nota ? ` (${x.nota})` : '')).join(', ');
    if (e && !e.encargo) out.push({ p: '¿Cuándo lo recibo?', r: `Si lo confirmas hoy, te lo entregamos el ${T.fechaLarga(e.fecha)} a domicilio en ${ciudad} sin costo de envío (entregamos los ${(c.diasDomicilio || [1, 4]).map(d => T.DIAS[d]).join(' y ')}). ${c.recogida ? `También puedes recogerlo cualquier día ${c.recogida}.` : ''} A otras ciudades va por transportadora con pago previo; el costo lo asume el comprador y te lo cotizamos antes.` });
    else if (e && e.encargo) out.push({ p: '¿Cuánto tarda por encargo?', r: `${T.TEXTO_ENCARGO} Si lo separas hoy, llegaría a más tardar el ${T.fechaLarga(e.fecha)}. Antes de que separes te confirmamos por WhatsApp si la oferta sigue activa.` });
    const texto = [p.nombre, p.descripcionCorta, p.descripcion].join('. ');
    const frase = (texto.match(/[^.!?\n]*\b(original(?:es)?|sellad[oa]s?|nuev[oa]s? en (?:su )?caja)\b[^.!?\n]*/i) || [])[0];
    if (frase) out.push({ p: '¿Es original y nuevo?', r: `Sí. Como dice la ficha: «${frase.trim().replace(/^[-•\s]+/, '')}». Revísalo al recibirlo: si algo no coincide, escríbenos ese mismo día.` });
    out.push({ p: '¿Tiene garantía?', r: 'Sí: todo producto nuevo tiene la garantía legal por defectos de fábrica (Ley 1480 de 2011). Si llega dañado, revísalo al recibirlo y escríbenos ese mismo día con fotos; nosotros gestionamos el reclamo.' });
    if (out.length < 3 && txtPagos) out.push({ p: '¿Cómo pago?', r: `${txtPagos}. Pagas solo después de que te confirmemos disponibilidad y total; para envíos a otras ciudades el pago es antes del despacho.` });
    return out.slice(0, 3);
  };

  T.normalizarProducto = (p) => Object.assign({
    precioAnterior: null, disponible: true, nuevo: false, oferta: false, destacado: false, popular: false,
    visible: true, orden: 0, imagenes: [], video: '', descripcionCorta: '', descripcion: '', problema: '',
    beneficios: [], especificaciones: {}, incluye: [], instrucciones: [], precauciones: [], preguntas: [],
    variantes: [], palabrasClave: [], relacionados: [], fechaCreacion: '', stock: null
  }, p, { precio: Number(p.precio) || 0, precioAnterior: p.precioAnterior ? Number(p.precioAnterior) : null, stock: (p.stock === '' || p.stock == null) ? null : Math.max(0, Math.round(Number(p.stock)) || 0) });

  /* «Nuevo» solo si se publicó en los últimos 30 días (fecha real; sin fecha, no es nuevo) */
  T.esReciente = (fecha) => { const d = fecha ? new Date(fecha) : null; return !!(d && !isNaN(d) && Date.now() - d.getTime() < 30 * 24 * 3600 * 1000); };
  T.vendido = (p) => !p.disponible && p.stock === 0 && !T.esEncargo(p);
  T.textoStock = (p) => (p.disponible && p.stock != null && p.stock > 0) ? (p.stock === 1 ? 'Queda 1 unidad' : `Quedan ${p.stock} unidades`) : '';
  // Orden por defecto ("Relevancia"): disponibles, destacados, y dentro de cada categoría primero los combos y luego los productos individuales (regla de Carlos, 10/11/2026)
  T.ordenRelevancia = (a, b) => {
    const rc = (p) => { const c = T.categoria(p.categoria); return c && c.orden != null ? c.orden : 999; };
    return (b.disponible - a.disponible) || (b.destacado - a.destacado) || (rc(a) - rc(b)) || ((b.esCombo ? 1 : 0) - (a.esCombo ? 1 : 0)) || ((a.orden || 0) - (b.orden || 0));
  };
  T.visibles = () => T.datos.catalogo.productos.filter(p => p.visible !== false).sort((a, b) => (a.orden || 0) - (b.orden || 0));
  T.categoria = (id) => T.datos.catalogo.categorias.find(c => c.id === id);
  /* Fila de categorías (chips con ícono y conteo) para portada, catálogo y menú del celular. Carlos, 29/11/2026: en el celular siempre debe verse cómo buscar por categoría. */
  T.railCategorias = (activa, opciones) => {
    const o = opciones || {}; const vis = T.visibles();
    const cats = T.datos.catalogo.categorias.filter(c => c.visible !== false && vis.some(p => p.categoria === c.id));
    if (!cats.length) return '';
    const chip = (href, ico, txt, n, act) => `<a class="cat-chip${act ? ' activo' : ''}" href="${T.esc(href)}">${ico}<span>${T.esc(txt)}</span>${n != null && o.conteo !== false ? `<small>${n}</small>` : ''}</a>`;
    return (o.todas === false ? '' : chip(T.ruta('catalogo.html'), T.icono('svg:etiqueta', 'svg:etiqueta'), 'Todo', null, !activa && o.marcarTodo)) +
      cats.map(c => chip(T.ruta('catalogo.html?cat=' + encodeURIComponent(c.id)), T.icono(c.icono, 'svg:etiqueta'), c.nombre, vis.filter(p => p.categoria === c.id).length, activa === c.id)).join('');
  };
  T.producto = (id) => T.datos.catalogo.productos.find(p => p.id === id);

  /* Temporada (Navidad, etc.): activa mientras config.temporada.activo y la fecha no pase de `hasta`. */
  T.temporada = (config) => {
    const t = (config || (T.datos && T.datos.config) || {}).temporada;
    if (!t || t.activo === false) return null;
    if (t.hasta && new Date().toISOString().slice(0, 10) > t.hasta) return null;
    return t;
  };
  /* «*palabras*» → <em class="oro">palabras</em> (resaltado dorado del tema). */
  T.oro = (txt) => T.esc(txt).replace(/\*([^*]+)\*/g, '<em class="oro">$1</em>');
  T.aplicarMarca = (config) => {
    const m = config.marca || {};
    const r = document.documentElement.style;
    const temp = T.temporada(config);
    if (temp) document.documentElement.setAttribute('data-tema', temp.tema || 'navidad');
    if (m.colorPrimario) {
      r.setProperty('--primario', m.colorPrimario);
      r.setProperty('--primario-oscuro', T.oscurecer(m.colorPrimario, 14));
      r.setProperty('--primario-claro', T.aclarar(m.colorPrimario, 82));
    }
    if (m.colorAcento) {
      r.setProperty('--acento', m.colorAcento);
      r.setProperty('--acento-oscuro', T.oscurecer(m.colorAcento, 10));
    }
  };

  function hexRgb(h) { h = h.replace('#', ''); if (h.length === 3) h = h.split('').map(c => c + c).join(''); const n = parseInt(h, 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
  function rgbHex(r, g, b) { return '#' + [r, g, b].map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join(''); }
  T.oscurecer = (hex, pct) => { const [r, g, b] = hexRgb(hex); const f = 1 - pct / 100; return rgbHex(r * f, g * f, b * f); };
  T.aclarar = (hex, pct) => { const [r, g, b] = hexRgb(hex); const f = pct / 100; return rgbHex(r + (255 - r) * f, g + (255 - g) * f, b + (255 - b) * f); };

  /* ---------- URL del producto y compartir ---------- */
  T.urlProducto = (p, absoluta) => {
    const cfg = T.datos.config.sitio || {};
    const rel = cfg.paginasEstaticas !== false ? ('p/' + encodeURIComponent(p.slug || p.id) + '.html') : ('producto.html?p=' + encodeURIComponent(p.id));
    if (!absoluta) return T.ruta(rel);
    const base = new URL(T.ruta(rel), location.href);
    return base.href;
  };

  T.imagenProducto = (p, i) => {
    const src = (p.imagenes && p.imagenes[i || 0]) || 'img/sin-imagen.svg';
    return /^https?:\/\//.test(src) ? src : T.ruta(src);
  };

  /* <picture> con WebP + JPG de respaldo para las fotos guardadas en img/productos/<slug>/N.jpg */
  T.picture = (p, i, attrs, alt) => {
    const src = T.imagenProducto(p, i);
    attrs = attrs || '';
    const alt_ = T.esc(alt == null ? (p.nombre || '') : alt);
    if (!/(^|\/)img\/productos\/[^/]+\/\d+\.jpg$/.test(src)) return `<img src="${T.esc(src)}" alt="${alt_}" ${attrs}>`;
    /* Tamaño pequeño (tarjetas, carrito, buscador) si el atributo width es ≤ 400; la galería usa la imagen completa */
    const w = Number((attrs.match(/width="(\d+)"/) || [])[1]) || 0;
    const chica = w && w <= 400;
    const base = src.replace(/\.jpg$/, '');
    const webp = chica ? `${base}-400.webp 400w, ${base}.webp 1200w` : `${base}.webp`;
    const jpg = chica ? `${base}-400.jpg 400w, ${base}.jpg 1200w` : '';
    const sizes = chica ? ` sizes="${w <= 200 ? '(max-width: 700px) 45vw, 240px' : '(max-width: 700px) 50vw, 300px'}"` : '';
    return `<picture><source type="image/webp" srcset="${T.esc(webp)}"${sizes}><img src="${T.esc(chica ? base + '-400.jpg' : src)}"${jpg ? ` srcset="${T.esc(jpg)}"${sizes}` : ''} alt="${alt_}" ${attrs}></picture>`;
  };

  /* ---------- WhatsApp ---------- */
  T.numeroWA = () => String((T.datos.config.whatsapp || {}).numero || '').replace(/\D/g, '');
  T.hayWA = () => T.numeroWA().length >= 10;

  T.enlaceWA = (mensaje) => {
    const num = T.numeroWA();
    const txt = encodeURIComponent(mensaje || '');
    return num ? `https://wa.me/${num}?text=${txt}` : '#';
  };

  T.plantilla = (txt, vars) => String(txt || '').replace(/\{(\w+)\}/g, (m, k) => (vars[k] != null ? vars[k] : ''));

  T.mensajeProducto = (p, variantes, tipo, cantidad, opciones) => {
    const wa = T.datos.config.whatsapp || {};
    const tpl = T.esEncargo(p)
      ? (!p.disponible ? 'Hola, vi que {nombre} está agotado. ¿Me avisan cuando vuelva?\n{enlace}'
        : tipo === 'disponibilidad' || p.consultar ? 'Hola, ¿sigue disponible por encargo {nombre} ({precio})?\n{variantes}{enlace}'
        : 'Hola, quiero pedir por encargo {nombre} ({precio}). ¿Me confirman si la oferta sigue activa para separarlo?\n{variantes}{enlace}')
      : tipo === 'interes' ? (wa.mensajeInteres || 'Hola, vi que el producto {nombre} ya se vendió. Me interesa si consiguen otro. {enlace}') : tipo === 'disponibilidad' ? wa.mensajeDisponibilidad : wa.mensajeProducto;
    let vTxt = variantes && Object.keys(variantes).length
      ? Object.entries(variantes).map(([k, v]) => `${k}: ${v}`).join(', ') + '\n' : '';
    if (cantidad && cantidad > 1) vTxt = `Cantidad: ${cantidad}\n` + vTxt;
    const extra = T.textoOpcionesPedido(opciones); if (extra) vTxt += extra + '\n';
    const plantillaFinal = tpl || 'Hola, estoy interesado en {nombre}. {enlace}';
    const enlace = T.urlProducto(p, true);
    let txt = T.plantilla(plantillaFinal, { nombre: p.nombre, precio: T.formatoPrecio(p.precio), enlace, variantes: vTxt }).trim();
    /* Si la plantilla de config no trae {variantes} o {enlace}, igual van al final: cantidad, entrega y pago nunca se pierden (10/12/2026) */
    if (vTxt && !/\{variantes\}/.test(plantillaFinal)) txt += '\n' + vTxt.trim();
    if (!/\{enlace\}/.test(plantillaFinal)) txt += '\n' + enlace;
    return txt;
  };

  T.mensajeSugerencia = (texto) => T.plantilla((T.datos.config.whatsapp || {}).mensajeSugerencia || 'Hola, me gustaría que tuvieran en la tienda: {texto}', { texto });
  /* Cuadro "¿Qué te gustaría encontrar?" reutilizable */
  T.encuesta = (titulo) => `<div class="encuesta"><strong>${T.esc(titulo || '¿Qué te gustaría encontrar en la tienda?')}</strong><p>Cuéntanos qué producto buscas y lo tenemos en cuenta para traerlo.</p><form class="encuesta-form"><label class="visualmente-oculto" for="enc-${Math.random().toString(36).slice(2, 7)}">Producto que te gustaría</label><input type="text" maxlength="140" placeholder="Ej.: audífonos inalámbricos, control de PS5…" required><button class="btn btn-whatsapp btn-sm" type="submit">${T.ico.wa} Enviar</button></form></div>`;
  document.addEventListener('submit', (e) => { const f = e.target.closest('.encuesta-form'); if (!f || !T.datos) return; e.preventDefault(); const v = f.querySelector('input').value.trim(); if (!v) return; if (T.abrirWA(T.mensajeSugerencia(v), 'sugerencia', { texto: v.slice(0, 60) })) f.reset(); });

  T.abrirWA = (mensaje, evento, extra) => {
    if (!T.hayWA()) { T.toast('El número de WhatsApp aún no está configurado (admin → Configuración).'); return false; }
    T.registrar(evento || 'whatsapp_click', extra || {});
    const pp = extra && extra.producto && T.producto(extra.producto);
    T.pixel('Contact', pp ? T.datosPixel(pp) : { content_name: (extra && extra.origen) || evento || 'whatsapp' });
    window.open(T.enlaceWA(mensaje), '_blank', 'noopener');
    return true;
  };

  /* ---------- Analítica (GA4 / Meta Pixel / contador local) ---------- */
  T.analitica = (config) => {
    const a = config.analitica || {};
    if (a.ga4 && !window.gtag) {
      const s = document.createElement('script'); s.async = true; s.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(a.ga4);
      document.head.appendChild(s);
      window.dataLayer = window.dataLayer || [];
      window.gtag = function () { window.dataLayer.push(arguments); };
      window.gtag('js', new Date()); window.gtag('config', a.ga4);
    }
    const pixelId = String((window.TIENDA_CONFIG || {}).META_PIXEL_ID || a.metaPixel || '').trim();
    if (pixelId && !window.fbq) {
      /* Carga estándar de Meta Pixel */
      !function (f, b, e, v, n, t, s) { if (f.fbq) return; n = f.fbq = function () { n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments); }; if (!f._fbq) f._fbq = n; n.push = n; n.loaded = !0; n.version = '2.0'; n.queue = []; t = b.createElement(e); t.async = !0; t.src = v; s = b.getElementsByTagName(e)[0]; s.parentNode.insertBefore(t, s); }(window, document, 'script', 'https://connect.facebook.net/en_US/fbevents.js');
      window.fbq('init', pixelId); window.fbq('track', 'PageView');
    }
  };

  /* Evento estándar de Meta Pixel (ViewContent, AddToCart, Contact...). No hace nada si el píxel no está cargado. */
  T.pixel = (evento, datos) => { try { if (window.fbq) window.fbq('track', evento, datos || {}); } catch (e) { } };
  T.datosPixel = (p, cantidad) => ({ content_ids: [p.id], content_name: p.nombre, content_type: 'product', value: Number(p.precio) * (cantidad || 1), currency: 'COP' });

  T.registrar = (evento, datos) => {
    datos = datos || {};
    try { if (window.gtag) window.gtag('event', evento, datos); } catch (e) { }
    try { if (window.fbq) window.fbq('trackCustom', evento, datos); } catch (e) { }
    /* contador local (solo este navegador) para ver en el panel admin */
    const m = T.leerLS(LS.metricas, {});
    const clave = evento + (datos.producto ? ':' + datos.producto : '');
    m[clave] = (m[clave] || 0) + 1;
    T.guardarLS(LS.metricas, m);
  };

  /* ---------- Carrito ---------- */
  const MAX_CANT = 99;
  T.carrito = {
    items: T.leerLS(LS.carrito, []),
    /* Sanea lo que venga del almacenamiento local: productos inexistentes/ocultos y cantidades fuera de rango */
    sanear() {
      if (!T.datos) return;
      const antes = JSON.stringify(this.items);
      this.items = (Array.isArray(this.items) ? this.items : []).filter(i => { const p = i && T.producto(i.id); return p && p.visible !== false && p.disponible; })
        .map(i => ({ clave: i.clave || this.clave(i.id, i.variantes), id: i.id, variantes: (i.variantes && typeof i.variantes === 'object') ? i.variantes : {}, cantidad: Math.min(MAX_CANT, Math.max(1, Math.round(Number(i.cantidad)) || 1)) }));
      if (JSON.stringify(this.items) !== antes) this.guardar();
    },
    guardar() { T.guardarLS(LS.carrito, this.items); T.renderContador(); },
    clave(id, variantes) { return id + '|' + JSON.stringify(variantes || {}); },
    agregar(p, variantes, cant) {
      const k = this.clave(p.id, variantes);
      const ex = this.items.find(i => i.clave === k);
      if (!p.disponible) { T.toast('Este producto está agotado por ahora.'); return; }
      cant = Math.min(MAX_CANT, Math.max(1, Math.round(Number(cant)) || 1));
      const tope = p.stock != null ? Math.min(MAX_CANT, p.stock) : MAX_CANT;
      if (ex && ex.cantidad + cant > tope) { T.toast(`Solo hay ${tope} unidad${tope === 1 ? '' : 'es'} disponible${tope === 1 ? '' : 's'}.`); ex.cantidad = tope; this.guardar(); return; }
      if (ex) ex.cantidad = Math.min(tope, ex.cantidad + cant);
      else this.items.push({ clave: k, id: p.id, variantes: variantes || {}, cantidad: Math.min(tope, cant) });
      this.guardar(); T.registrar('add_to_cart', { producto: p.id }); T.pixel('AddToCart', T.datosPixel(p, cant));
      T.toast('Agregado al carrito');
    },
    cambiar(k, delta) {
      const it = this.items.find(i => i.clave === k); if (!it) return;
      const p = T.producto(it.id);
      const tope = (p && p.stock != null) ? Math.min(MAX_CANT, p.stock) : MAX_CANT;
      if (delta > 0 && it.cantidad + delta > tope) { T.toast(`Solo hay ${tope} unidad${tope === 1 ? '' : 'es'} disponible${tope === 1 ? '' : 's'}.`); it.cantidad = tope; this.guardar(); T.renderCarrito(); return; }
      it.cantidad = Math.min(tope, it.cantidad + delta); if (it.cantidad <= 0) this.items = this.items.filter(i => i.clave !== k);
      this.guardar(); T.renderCarrito();
    },
    quitar(k) { this.items = this.items.filter(i => i.clave !== k); this.guardar(); T.renderCarrito(); },
    vaciar() { this.items = []; this.guardar(); T.renderCarrito(); },
    total() { return this.items.reduce((s, i) => { const p = T.producto(i.id); return s + (p ? p.precio * i.cantidad : 0); }, 0); },
    cantidad() { return this.items.reduce((s, i) => s + i.cantidad, 0); },
    mensaje(opciones) {
      const wa = T.datos.config.whatsapp || {};
      const lineas = this.items.map(i => {
        const p = T.producto(i.id); if (!p) return '';
        const v = Object.keys(i.variantes).length ? ' (' + Object.entries(i.variantes).map(([k, val]) => `${k}: ${val}`).join(', ') + ')' : '';
        return `• ${i.cantidad} x ${p.nombre}${v} — ${T.formatoPrecio(p.precio)}\n  ${T.urlProducto(p, true)}`;
      }).filter(Boolean).join('\n');
      const extra = T.textoOpcionesPedido(opciones);
      return T.plantilla(wa.mensajeCarrito || 'Hola, quiero pedir:\n{items}\nTotal: {total}', { items: lineas + (extra ? '\n' + extra : ''), total: T.formatoPrecio(this.total()) });
    }
  };

  /* ---------- Opciones del pedido (dónde lo recibe y cómo paga) para el mensaje de WhatsApp ---------- */
  T.selectoresPedido = (prefijo) => {
    const c = T.cfgEntrega(); const pagos = (T.datos.config.mediosPago || []);
    const ent = c.opciones || []; if (!ent.length && !pagos.length) return '';
    const op = (arr) => arr.map(x => `<option>${T.esc(x)}</option>`).join('');
    return `<div class="opciones-pedido">
      ${ent.length ? `<label>¿Dónde lo recibes?<select id="${prefijo}-entrega"><option value="">Elegir…</option>${op(ent)}</select></label>` : ''}
      ${pagos.length ? `<label>¿Cómo pagas?<select id="${prefijo}-pago"><option value="">Elegir…</option>${op(pagos.map(x => x.nombre + (x.nota ? ` (${x.nota})` : '')))}</select></label>` : ''}
      <label class="op-ciudad" id="${prefijo}-ciudad-wrap" hidden>¿En qué ciudad?<input id="${prefijo}-ciudad" type="text" maxlength="60" placeholder="Ej.: Medellín"></label>
    </div>`;
  };
  T.leerOpcionesPedido = (prefijo) => {
    const v = (id) => { const el = $('#' + prefijo + '-' + id); return el ? String(el.value || '').trim() : ''; };
    return { entrega: v('entrega'), pago: v('pago'), ciudad: v('ciudad') };
  };
  T.textoOpcionesPedido = (o) => {
    if (!o) return '';
    const l = [];
    if (o.entrega) l.push(`Entrega: ${o.entrega}${/otra ciudad/i.test(o.entrega) && o.ciudad ? ` — ${o.ciudad}` : ''}`);
    if (o.pago) l.push(`Pago: ${o.pago}`);
    return l.join('\n');
  };
  /* Mostrar el campo de ciudad solo cuando se elige «Otra ciudad» */
  document.addEventListener('change', (e) => {
    const s = e.target; if (!s || !/-entrega$/.test(s.id || '')) return;
    const w = $('#' + s.id.replace(/-entrega$/, '-ciudad-wrap')); if (w) w.hidden = !/otra ciudad/i.test(s.value || '');
  });

  T.renderContador = () => {
    const n = T.carrito.cantidad();
    $$('.contador').forEach(c => { c.textContent = n || ''; if (!n) c.setAttribute('data-cero', ''); else c.removeAttribute('data-cero'); });
  };

  T.renderCarrito = () => {
    const lista = $('#carrito-lista'); if (!lista) return;
    const items = T.carrito.items;
    if (!items.length) {
      lista.innerHTML = '<div class="vacio">Tu carrito está vacío.<br><a href="' + T.ruta('catalogo.html') + '">Explorar el catálogo</a></div>';
    } else {
      lista.innerHTML = items.map(i => {
        const p = T.producto(i.id); if (!p) return '';
        const v = Object.entries(i.variantes).map(([k, val]) => `${T.esc(k)}: ${T.esc(val)}`).join(' · ');
        return `<div class="carrito-item">
          ${T.picture(p, 0, 'loading="lazy" width="64" height="64"')}
          <div><strong>${T.esc(p.nombre)}</strong>${v ? `<small>${v}</small>` : ''}<small>${T.formatoPrecio(p.precio)}</small>
            <button class="quitar" data-quitar="${T.esc(i.clave)}">Quitar</button></div>
          <div class="cantidad"><button data-menos="${T.esc(i.clave)}" aria-label="Menos">−</button><span>${i.cantidad}</span><button data-mas="${T.esc(i.clave)}" aria-label="Más">+</button></div>
        </div>`;
      }).join('');
    }
    const tot = $('#carrito-total'); if (tot) tot.textContent = T.formatoPrecio(T.carrito.total());
    const btn = $('#carrito-enviar'); if (btn) btn.classList.toggle('deshabilitado', !items.length);
  };

  T.abrirCarrito = (abrir) => {
    const c = $('#carrito'), capa = $('#capa');
    if (!c) return;
    c.classList.toggle('abierto', abrir); capa.classList.toggle('abierta', abrir);
    c.setAttribute('aria-hidden', abrir ? 'false' : 'true');
    if (abrir) { c.removeAttribute('inert'); T.renderCarrito(); setTimeout(() => $('#cerrar-carrito').focus(), 50); }
    else { c.setAttribute('inert', ''); const b = $('#btn-carrito'); if (b && c.contains(document.activeElement)) b.focus(); }
  };

  /* ---------- Iconos ---------- */
  T.ico = {
    wa: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M17.5 14.4c-.3-.1-1.8-.9-2-1-.3-.1-.5-.1-.7.1-.2.3-.8 1-.9 1.2-.2.2-.3.2-.6.1-.3-.1-1.3-.5-2.4-1.5-.9-.8-1.5-1.8-1.7-2.1-.2-.3 0-.5.1-.6l.5-.6c.1-.2.2-.3.3-.5.1-.2 0-.4 0-.5-.1-.1-.7-1.6-.9-2.2-.2-.6-.5-.5-.7-.5h-.6c-.2 0-.5.1-.8.4-.3.3-1 1-1 2.5s1.1 2.9 1.2 3.1c.1.2 2.1 3.2 5.1 4.5.7.3 1.3.5 1.7.6.7.2 1.4.2 1.9.1.6-.1 1.8-.7 2-1.4.2-.7.2-1.3.2-1.4-.1-.2-.3-.2-.6-.4zM12 2C6.5 2 2 6.5 2 12c0 1.8.5 3.5 1.3 5L2 22l5.2-1.4c1.4.8 3.1 1.2 4.8 1.2 5.5 0 10-4.5 10-10S17.5 2 12 2zm0 18.2c-1.5 0-3-.4-4.3-1.2l-.3-.2-3.1.8.8-3-.2-.3C4 15 3.7 13.5 3.7 12c0-4.6 3.7-8.3 8.3-8.3s8.3 3.7 8.3 8.3-3.7 8.2-8.3 8.2z"/></svg>',
    carrito: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/><path d="M1 1h4l2.7 13.4a2 2 0 0 0 2 1.6h9.7a2 2 0 0 0 2-1.6L23 6H6"/></svg>',
    buscar: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>',
    menu: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg>',
    cerrar: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>',
    mas: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
    fb: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M22 12a10 10 0 1 0-11.6 9.9v-7H7.9V12h2.5V9.8c0-2.5 1.5-3.9 3.8-3.9 1.1 0 2.2.2 2.2.2v2.5h-1.3c-1.2 0-1.6.8-1.6 1.6V12h2.8l-.4 2.9h-2.3v7A10 10 0 0 0 22 12z"/></svg>',
    ig: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="1" fill="currentColor"/></svg>',
    tiktok: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M16.5 3c.3 2.3 1.6 3.7 3.9 3.9v3.3c-1.4 0-2.7-.4-3.9-1.2v6.5a5.7 5.7 0 1 1-5.7-5.7c.4 0 .7 0 1 .1v3.4a2.4 2.4 0 1 0 1.4 2.2V3h3.3z"/></svg>',
    enlace: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1.5 1.5"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1.5-1.5"/></svg>',
    compartir: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4"/></svg>',
    tienda: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 9l1.5-5h15L21 9M3 9h18v11H3zM3 9a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0"/></svg>'
  };


  /* Iconos de línea para categorías/confianza. En los datos: "svg:casa" o un emoji/texto. */
  const L = (d) => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>';
  T.icoCat = {
    casa: L('<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>'),
    enchufe: L('<path d="M9 2v6M15 2v6M6 8h12v4a6 6 0 0 1-12 0zM12 18v4"/>'),
    hoja: L('<path d="M5 21c0-9 4-15 15-16-1 11-7 15-15 16zM5 21c3-5 7-9 11-11"/>'),
    bolso: L('<path d="M4 8h16l-1 12H5zM9 8V6a3 3 0 0 1 6 0v2"/>'),
    estrella: L('<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3 6.4 20.2l1.1-6.2L3 9.6l6.2-.9z"/>'),
    etiqueta: L('<path d="M3 3h8l10 10-8 8L3 11zM7.5 7.5h.01"/>'),
    camion: L('<path d="M3 6h11v10H3zM14 10h4l3 3v3h-7zM7 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM17 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4z"/>'),
    tarjeta: L('<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 10h18M7 15h4"/>'),
    chat: L('<path d="M4 5h16v11H8l-4 4z"/>'),
    escudo: L('<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/>'),
    reloj: L('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),
    regalo: L('<path d="M3 9h18v4H3zM5 13h14v8H5zM12 9v12M12 9c-3 0-5-1-5-3s2-3 5 0c3-3 5-2 5 0s-2 3-5 3"/>'),
    herramienta: L('<path d="M14.7 6.3a4 4 0 0 0 5 5L13 18a2 2 0 0 1-3 0l-1-1a2 2 0 0 1 0-3l6.7-6.7z"/>'),
    corazon: L('<path d="M12 21s-7-4.5-9-9a5 5 0 0 1 9-3 5 5 0 0 1 9 3c-2 4.5-9 9-9 9z"/>')
  };
  T.icono = (v, def) => {
    v = v || def || '';
    if (typeof v === 'string' && v.startsWith('svg:')) return T.icoCat[v.slice(4)] || T.icoCat.etiqueta;
    return T.esc(v);
  };

  /* ---------- Encabezado y pie ---------- */
  T.renderEncabezado = (activa) => {
    const cfg = T.datos.config, n = cfg.negocio || {};
    const el = $('#encabezado'); if (!el) return;
    const buscador = (id) => `<form class="buscador" role="search" action="${T.ruta('catalogo.html')}" method="get">
        ${T.ico.buscar}<label class="visualmente-oculto" for="${id}">Buscar productos</label>
        <input id="${id}" type="search" name="q" placeholder="Buscar productos…" autocomplete="off">
        <button type="submit" aria-label="Buscar">${T.ico.buscar}</button></form>`;
    /* el elemento activo depende también del filtro de la URL (ofertas / novedades) */
    const f = T.param('f');
    if (activa === 'catalogo' && f === 'ofertas') activa = 'ofertas';
    else if (activa === 'catalogo' && f === 'nuevos') activa = 'nuevos';
    const act = (k) => activa === k ? 'class="activo" aria-current="page"' : '';
    const enlaces = `<a href="${T.ruta('index.html')}" ${act('inicio')}>Inicio</a>
        <a href="${T.ruta('catalogo.html')}" ${act('catalogo')}>Catálogo</a>
        <a href="${T.ruta('catalogo.html?f=ofertas')}" ${act('ofertas')}>Ofertas</a>
        <a href="${T.ruta('catalogo.html?f=nuevos')}" ${act('nuevos')}>Novedades</a>
        <a href="${T.ruta('preguntas.html')}" ${act('preguntas')}>Preguntas</a>`;
    const avisos = [];
    // Aviso solo para el dueño (en el computador o en la vista previa del panel), nunca para los clientes.
    const esLocal = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) || location.protocol === 'file:';
    if (!T.hayWA() && (esLocal || T.modoBorrador)) avisos.push(`<div class="aviso-config" role="status"><span>Falta configurar el número de WhatsApp: los botones de pedido no funcionarán. Hazlo en <a href="${T.ruta('admin.html')}">el panel de administración</a>.</span></div>`);
    if (T.modoBorrador) avisos.push(`<div class="aviso-demo" role="status"><span>Estás viendo el <strong>borrador local</strong> del panel admin. <a href="#" id="salir-preview">Salir de la vista previa</a></span></div>`);
    else if ((cfg.sitio || {}).avisoDemo) avisos.push(`<div class="aviso-demo" role="status"><span>Catálogo de demostración: los productos marcados (DEMO) son ejemplos y no están a la venta.</span><button type="button" data-cerrar-aviso aria-label="Cerrar aviso">✕</button></div>`);
    if (avisos.length && !T.leerLS('tienda_avisos_cerrados', false)) {
      const caja = document.createElement('div'); caja.className = 'avisos-fijos'; caja.innerHTML = avisos.join('');
      document.body.appendChild(caja);
      caja.addEventListener('click', (e) => { if (e.target.closest('[data-cerrar-aviso]')) { e.target.closest('div').remove(); } });
    }
    el.innerHTML = `${T.barraAviso()}
      <div class="contenedor">
        <div class="encabezado-barra">
          <button class="icono-btn solo-movil" id="btn-menu" aria-label="Abrir menú" aria-expanded="false">${T.ico.menu}</button>
          <a class="logo" href="${T.ruta('index.html')}">${n.logo ? `<img src="${T.esc(T.ruta(n.logo))}" alt="Nivytek" width="32" height="32">` : T.ico.tienda}<span class="logo-texto"${(T.temporada() || {}).etiqueta ? ` data-temporada="${T.esc(T.temporada().etiqueta)}"` : ''}>${T.esc(n.nombre || 'Mi Tienda')}</span></a>
          <nav class="nav" aria-label="Principal">${enlaces}</nav>
          ${buscador('buscar-escritorio')}
          <button class="icono-btn" id="btn-carrito" aria-label="Abrir carrito">${T.ico.carrito}<span class="contador"></span></button>
        </div>
        <div class="menu-movil" id="menu-movil">${buscador('buscar-movil')}${enlaces}<div class="menu-categorias"><span class="menu-titulo">Ver por categoría</span><div class="cat-rail">${T.railCategorias('', { conteo: true })}</div></div></div>
      </div>`;
    $('#btn-menu').addEventListener('click', () => {
      const m = $('#menu-movil'); const ab = m.classList.toggle('abierto');
      $('#btn-menu').setAttribute('aria-expanded', ab ? 'true' : 'false');
    });
    $('#btn-carrito').addEventListener('click', () => T.abrirCarrito(true));
    const sp = $('#salir-preview'); if (sp) sp.addEventListener('click', (e) => { e.preventDefault(); T.guardarLS(LS.previsualizar, false); location.href = location.pathname; });
    T.renderContador();
  };

  T.renderPie = () => {
    const cfg = T.datos.config, n = cfg.negocio || {}, r = cfg.redes || {};
    const el = $('#pie'); if (!el) return;
    const redes = [
      r.facebook && `<a href="${T.esc(r.facebook)}" target="_blank" rel="noopener" aria-label="Facebook">${T.ico.fb}</a>`,
      r.instagram && `<a href="${T.esc(r.instagram)}" target="_blank" rel="noopener" aria-label="Instagram">${T.ico.ig}</a>`,
      r.tiktok && `<a href="${T.esc(r.tiktok)}" target="_blank" rel="noopener" aria-label="TikTok">${T.ico.tiktok}</a>`,
      r.marketplace && `<a href="${T.esc(r.marketplace)}" target="_blank" rel="noopener" aria-label="Facebook Marketplace">${T.ico.tienda}</a>`
    ].filter(Boolean).join('');
    const cats = T.datos.catalogo.categorias.filter(c => c.visible !== false && T.visibles().some(p => p.categoria === c.id)).map(c => `<li><a href="${T.ruta('catalogo.html?cat=' + encodeURIComponent(c.id))}">${T.esc(c.nombre)}</a></li>`).join('');
    const contacto = [
      T.hayWA() ? `<li><a href="${T.enlaceWA((cfg.whatsapp || {}).mensajeGeneral)}" target="_blank" rel="noopener">WhatsApp: +${T.numeroWA()}</a></li>` : '<li class="pendiente">WhatsApp: pendiente de configurar</li>',
      n.ciudad ? `<li>${T.esc(n.ciudad)}</li>` : '',
      n.horario ? `<li>${T.esc(n.horario)}</li>` : ''
    ].join('');
    el.innerHTML = `<div class="contenedor">
      <div class="pie-grid">
        <div><a class="logo" href="${T.ruta('index.html')}" style="color:#fff">${n.logo ? `<img src="${T.esc(T.ruta(n.logo))}" alt="Nivytek" width="32" height="32">` : ''}<span>${T.esc(n.nombre || 'Mi Tienda')}</span></a>
          <p style="margin-top:.6rem;font-size:.92rem">${T.esc(n.descripcion || '')}</p>
          ${redes ? `<div class="pie-redes">${redes}</div>` : ''}</div>
        <div><h3 class="pie-titulo">Categorías</h3><ul>${cats}</ul></div>
        <div><h3 class="pie-titulo">Ayuda</h3><ul>
          <li><a href="${T.ruta('preguntas.html')}">Preguntas frecuentes</a></li>
          <li><a href="${T.ruta('politicas.html#entregas')}">Entregas</a></li>
          <li><a href="${T.ruta('politicas.html#pagos')}">Pagos</a></li>
          <li><a href="${T.ruta('politicas.html#cambios')}">Cambios y garantías</a></li>
          <li><a href="${T.ruta('politicas.html#privacidad')}">Privacidad y datos</a></li></ul></div>
        <div><h3 class="pie-titulo">Contacto</h3><ul>${contacto}</ul></div>
      </div>
      <div class="pie-bajo"><span>© ${new Date().getFullYear()} ${T.esc(n.nombre || '')}. Todos los derechos reservados.</span>
        <span>Abrir WhatsApp no confirma una compra ni garantiza inventario disponible.</span></div>
    </div>`;
  };

  T.renderGlobales = () => {
    /* botón flotante, carrito y capa */
    const cfg = T.datos.config;
    if (!$('#carrito')) {
      const wrap = document.createElement('div');
      wrap.innerHTML = `<div class="capa" id="capa"></div>
        <aside class="carrito" id="carrito" aria-hidden="true" inert aria-label="Carrito">
          <div class="carrito-cabecera"><h2>Tu pedido</h2><button class="icono-btn" id="cerrar-carrito" aria-label="Cerrar">${T.ico.cerrar}</button></div>
          <div class="carrito-lista" id="carrito-lista"></div>
          <div class="carrito-pie">
            <div class="carrito-total"><span>Total estimado</span><span id="carrito-total">$0</span></div>
            ${T.selectoresPedido('car')}
            <button class="btn btn-whatsapp btn-bloque" id="carrito-enviar">${T.ico.wa} Enviar pedido por WhatsApp</button>
            <button class="btn btn-suave btn-sm" id="carrito-vaciar">Vaciar carrito</button>
            <p class="nota-legal">El total es estimado. En Bogotá el domicilio ya va incluido; a otras ciudades te cotizamos el envío. Te confirmamos disponibilidad y valor final por WhatsApp.</p>
          </div>
        </aside>
        <a class="wa-flotante" id="wa-flotante" href="${T.enlaceWA((cfg.whatsapp || {}).mensajeGeneral)}" target="_blank" rel="noopener" aria-label="Escribir por WhatsApp">${T.ico.wa}<span>WhatsApp</span></a>`;
      document.body.appendChild(wrap);
      $('#capa').addEventListener('click', () => T.abrirCarrito(false));
      $('#cerrar-carrito').addEventListener('click', () => T.abrirCarrito(false));
      $('#carrito-vaciar').addEventListener('click', () => T.carrito.vaciar());
      $('#carrito-enviar').addEventListener('click', () => { if (T.carrito.items.length) { T.pixel('InitiateCheckout', { value: T.carrito.total(), currency: 'COP', num_items: T.carrito.cantidad(), content_ids: T.carrito.items.map(i => i.id) }); T.abrirWA(T.carrito.mensaje(T.leerOpcionesPedido('car')), 'whatsapp_carrito', { items: T.carrito.cantidad() }); } });
      $('#carrito-lista').addEventListener('click', (e) => {
        const b = e.target.closest('button'); if (!b) return;
        if (b.dataset.mas) T.carrito.cambiar(b.dataset.mas, 1);
        else if (b.dataset.menos) T.carrito.cambiar(b.dataset.menos, -1);
        else if (b.dataset.quitar) T.carrito.quitar(b.dataset.quitar);
      });
      $('#wa-flotante').addEventListener('click', (e) => { if (!T.hayWA()) { e.preventDefault(); T.toast('El número de WhatsApp aún no está configurado.'); } else { T.registrar('whatsapp_click', { origen: 'flotante' }); T.pixel('Contact', { content_name: 'flotante' }); } });
    }
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') T.abrirCarrito(false); });
  };

  /* ---------- Tarjeta de producto ---------- */
  // Cinta "Envío gratis en Bogotá" sobre la foto (el precio ya incluye el domicilio en Bogotá; regla de Carlos 9/11/2026)
  T.cintaEnvio = (p) => p.disponible ? `<span class="cinta-envio">${T.icoCat.camion}<b>Envío gratis</b><span class="cinta-lugar"> en Bogotá</span></span>` : '';
  T.tarjeta = (p) => {
    const cat = T.categoria(p.categoria);
    const d = T.descuento(p);
    const etiquetas = [
      !p.disponible && `<span class="etiqueta etiqueta-agotado">${T.vendido(p) ? 'Vendido' : 'Agotado'}</span>`,
      p.disponible && p.oferta && d > 0 && `<span class="etiqueta etiqueta-oferta">-${d}%</span>`,
      p.disponible && p.oferta && d === 0 && '<span class="etiqueta etiqueta-oferta">Oferta</span>',
      T.esEncargo(p) && '<span class="etiqueta etiqueta-encargo">Por encargo</span>',
      p.nuevo && !T.esEncargo(p) && '<span class="etiqueta etiqueta-nuevo">Nuevo</span>',
      p.popular && '<span class="etiqueta etiqueta-popular">Popular</span>',
      p.disponible && !T.esEncargo(p) && p.stock === 1 && '<span class="etiqueta etiqueta-stock">Última unidad</span>',
      (() => { const t = T.temporada(); if (!t || !p.disponible || T.esEncargo(p)) return ''; const kit = /^combo-/.test(String(p.id)) || /^Kit /.test(p.nombre || ''); return `<span class="etiqueta etiqueta-regalo">🎁 ${T.esc(kit ? (t.etiquetaKit || 'Kit de regalo') : (t.etiquetaRegalo || 'Regalo listo'))}</span>`; })()
    ].filter(Boolean).join('');
    const url = T.urlProducto(p);
    return `<article class="tarjeta aparece ${p.disponible ? '' : 'agotada'}" data-id="${T.esc(p.id)}">
      <a class="tarjeta-imagen" href="${url}" tabindex="-1" aria-hidden="true">
        ${T.picture(p, 0, 'loading="lazy" width="400" height="400"')}
        ${p.imagenes && p.imagenes[1] ? T.picture(p, 1, 'class="img-hover" loading="lazy" width="400" height="400"', p.nombre + ', segunda foto') : ''}
        ${T.cintaEnvio(p)}
      </a>
      <div class="etiquetas">${etiquetas}</div>
      <div class="tarjeta-cuerpo">
        ${cat ? `<span class="tarjeta-categoria-txt">${T.esc(cat.nombre)}</span>` : ''}
        <h3 class="tarjeta-titulo"><a href="${url}">${T.esc(p.nombre)}</a></h3>
        ${T.lineaResenas(p, true)}
        ${p.descripcionCorta ? `<p class="tarjeta-desc">${T.esc(p.descripcionCorta)}</p>` : ''}
        <div class="precio"><span class="precio-actual">${T.formatoPrecio(p.precio)}</span>${d > 0 ? `<span class="precio-anterior">${T.formatoPrecio(p.precioAnterior)}</span>` : ''}</div>
        ${T.textoStock(p) ? `<span class="stock-txt">${T.textoStock(p)}</span>` : ''}
        ${(() => { const e = T.entrega(p); return e ? `<span class="stock-txt entrega-txt">${e.encargo ? T.icoCat.reloj : T.icoCat.camion}${T.esc(e.corto)}${e.antesNavidad ? ' · antes de Navidad' : ''}</span>` : ''; })()}
        ${p.guia ? '<span class="stock-txt">Incluye guía en español</span>' : ''}
        <div class="tarjeta-acciones">
          ${p.disponible
            ? `<button class="btn btn-whatsapp" data-wa="${T.esc(p.id)}">${T.ico.wa} Pedir</button>
               <button class="icono-btn" data-carrito="${T.esc(p.id)}" aria-label="Agregar al carrito" title="Agregar al carrito">${T.ico.mas}</button>`
            : `<button class="btn btn-suave" data-wa-disp="${T.esc(p.id)}">${T.ico.wa} ${T.vendido(p) ? '¿Otro igual u otro color?' : T.esEncargo(p) ? 'Avísame cuando vuelva' : 'Avísame'}</button>`}
        </div>
      </div>
    </article>`;
  };

  T.renderGrid = (contenedor, productos, vacioTxt) => {
    const el = typeof contenedor === 'string' ? $(contenedor) : contenedor; if (!el) return;
    if (!productos.length) { el.innerHTML = `<div class="vacio" style="grid-column:1/-1">${vacioTxt || 'No hay productos para mostrar.'}</div>`; return; }
    el.innerHTML = productos.map(T.tarjeta).join('');
  };

  /* Delegación global: botones de tarjeta */
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-wa],[data-carrito],[data-wa-disp]'); if (!b || !T.datos) return;
    e.preventDefault();
    if (b.dataset.wa) { const p = T.producto(b.dataset.wa); if (p) T.abrirWA(T.mensajeProducto(p), 'whatsapp_click', { producto: p.id, origen: 'tarjeta' }); }
    else if (b.dataset.carrito) {
      const p = T.producto(b.dataset.carrito); if (!p) return;
      if (p.variantes && p.variantes.length) { location.href = T.urlProducto(p) + (T.datos.config.sitio.paginasEstaticas ? '?' : '&') + 'carrito=1'; return; }
      T.carrito.agregar(p, {}, 1);
    }
    else if (b.dataset.waDisp) { const p = T.producto(b.dataset.waDisp); if (p) T.abrirWA(T.mensajeProducto(p, null, T.vendido(p) ? 'interes' : 'disponibilidad'), 'whatsapp_click', { producto: p.id, origen: T.vendido(p) ? 'interes' : 'disponibilidad' }); }
  });

  /* ---------- Búsqueda / filtros ---------- */
  T.buscar = (productos, q) => {
    q = T.slug(q || '').replace(/-/g, ' ').trim();
    if (!q) return productos;
    const terminos = q.split(/\s+/);
    return productos.map(p => {
      const cat = T.categoria(p.categoria);
      const txt = T.slug([p.nombre, p.descripcionCorta, p.descripcion, (p.palabrasClave || []).join(' '), cat && cat.nombre].join(' ')).replace(/-/g, ' ');
      const nombre = T.slug(p.nombre).replace(/-/g, ' ');
      let score = 0;
      for (const t of terminos) { if (nombre.includes(t)) score += 3; else if (txt.includes(t)) score += 1; else return null; }
      return { p, score };
    }).filter(Boolean).sort((a, b) => b.score - a.score).map(x => x.p);
  };


  /* ---------- Portada: hero, franja de confianza y texto de ofertas (lo usan inicio.js y generar-paginas.mjs) ---------- */
  T.heroHTML = (h, n, vis) => {
    /* Collage: los ids de portada.collageIds (config); si faltan, los 4 disponibles con foto de más relevancia */
    let collage = [];
    if (h.collage) {
      const ids = h.collageIds || [];
      collage = ids.map(id => vis.find(p => p.id === id)).filter(p => p && p.disponible && (p.imagenes || [])[0]);
      if (collage.length < 4) collage = collage.concat(vis.filter(p => p.disponible && (p.imagenes || [])[0] && !collage.includes(p)).sort(T.ordenRelevancia)).slice(0, 4);
    }
    return `<div>
        ${h.etiqueta ? `<span class="hero-etiqueta">${T.esc(h.etiqueta)}</span>` : ''}
        <h1>${T.oro(h.titulo || n.eslogan || 'Bienvenido')}</h1>
        <p>${T.esc(h.subtitulo || n.descripcion || '')}</p>
        <div class="hero-acciones">
          <a class="btn btn-acento" href="${T.ruta('catalogo.html?f=inmediata')}">Ver lo que hay para entregar ya</a>
          <a class="btn btn-contorno" href="${T.ruta('catalogo.html')}">Todo el catálogo</a>
        </div>
      </div>
      ${collage.length === 4 ? `<div class="hero-collage">${collage.map(p => `<a href="${T.esc(T.urlProducto(p))}">${T.picture(p, 0, 'loading="eager" fetchpriority="high" width="200" height="200"')}</a>`).join('')}</div>` : h.imagen ? `<div class="hero-imagen"><picture><source type="image/webp" srcset="${T.esc(T.ruta(h.imagen.replace(/\.png$/, '.webp')))}"><img src="${T.esc(T.ruta(h.imagen))}" alt="Productos de la tienda Nivytek" width="380" height="380" fetchpriority="high"></picture></div>` : ''}`;
  };
  T.confianzaHTML = (config) => (config.confianza || []).map(c => `<div class="confianza-item"><span class="icono">${T.icono(c.icono, 'svg:escudo')}</span><div><strong>${T.esc(c.titulo)}</strong><span>${T.esc(T.resumen(c.texto || '', 90))}</span></div></div>`).join('');
  T.textoOfertas = (catalogo) => {
    let txt = 'Lo traemos del exterior en máximo 15 días. Cambian a diario.';
    if (catalogo.ofertasActualizadas) { const f = new Date(catalogo.ofertasActualizadas + 'T12:00:00'); txt += ` Actualizado el ${isNaN(f) ? catalogo.ofertasActualizadas : f.toLocaleDateString('es-CO', { day: 'numeric', month: 'long' })}.`; }
    return txt;
  };

  /* ---------- Preguntas frecuentes (reutilizable) ---------- */
  T.faqs = () => (T.datos.config.preguntasFrecuentes || []).filter(q => q.p && q.r);
  /* Resumen corto de una política para la ficha (primeras frases hasta ~n caracteres; el texto completo está en politicas.html) */
  T.resumen = (txt, n) => { const t = String(txt || '').replace(/\s+/g, ' ').trim(); n = n || 150; if (t.length <= n) return t; let fin = -1; const re = /[.;](?=\s+[A-ZÁÉÍÓÚÑ¿«])/g; let m; while ((m = re.exec(t)) && m.index < n) fin = m.index; return fin > 40 ? t.slice(0, fin + 1) : t.slice(0, n).replace(/\s+\S*$/, '') + '…'; };
  T.renderFaq = (lista) => lista.map(q => `<details class="faq"><summary>${T.esc(q.p)}</summary><p>${T.esc(q.r).replace(/\n/g, '<br>')}</p></details>`).join('');


  /* ---------- Vistos recientemente ---------- */
  T.vistos = {
    lista() { return T.leerLS('tienda_vistos', []).filter(id => { const p = T.producto(id); return p && p.visible !== false; }); },
    agregar(id) { const l = T.leerLS('tienda_vistos', []).filter(x => x !== id); l.unshift(id); T.guardarLS('tienda_vistos', l.slice(0, 12)); }
  };
  T.renderVistos = (sel, excluir) => {
    const sec = $(sel); if (!sec) return;
    const lista = T.vistos.lista().filter(id => id !== excluir).map(T.producto).slice(0, 8);
    if (!lista.length) { sec.hidden = true; return; }
    sec.hidden = false; T.renderGrid(sec.querySelector('.grid-productos'), lista);
  };

  /* ---------- Autocompletado del buscador ---------- */
  T.autocompletar = () => {
    $$('.buscador').forEach(form => {
      const input = form.querySelector('input'); if (!input || form.dataset.ac) return; form.dataset.ac = '1';
      const caja = document.createElement('div'); caja.className = 'sugerencias'; caja.hidden = true; form.appendChild(caja);
      const cerrar = () => { caja.hidden = true; };
      const render = () => {
        const q = input.value.trim();
        if (q.length < 2) { cerrar(); return; }
        const prods = T.buscar(T.visibles(), q).slice(0, 5);
        const cats = T.datos.catalogo.categorias.filter(c => c.visible !== false && T.slug(c.nombre).includes(T.slug(q))).slice(0, 2);
        if (!prods.length && !cats.length) { caja.innerHTML = `<div class="sug-vacio">Sin resultados para “${T.esc(q)}”. <a href="${T.ruta('catalogo.html')}">Ver todo el catálogo</a></div>`; caja.hidden = false; return; }
        caja.innerHTML = cats.map(c => `<a class="sug sug-cat" href="${T.ruta('catalogo.html?cat=' + encodeURIComponent(c.id))}"><span class="sug-ico">${T.icono(c.icono, 'svg:etiqueta')}</span><span>Categoría: <strong>${T.esc(c.nombre)}</strong></span></a>`).join('') +
          prods.map(p => `<a class="sug" href="${T.urlProducto(p)}">${T.picture(p, 0, 'loading="lazy" width="40" height="40"')}<span><strong>${T.esc(p.nombre)}</strong><small>${T.formatoPrecio(p.precio)}${p.disponible ? '' : ' · Agotado'}</small></span></a>`).join('') +
          `<a class="sug sug-todos" href="${T.ruta('catalogo.html?q=' + encodeURIComponent(q))}">Ver todos los resultados para “${T.esc(q)}” →</a>`;
        caja.hidden = false;
      };
      input.addEventListener('input', render);
      input.addEventListener('focus', render);
      input.addEventListener('keydown', (e) => { if (e.key === 'Escape') cerrar(); });
      document.addEventListener('click', (e) => { if (!form.contains(e.target)) cerrar(); });
    });
  };

  /* ---------- Barra de navegación inferior (móvil) ---------- */
  T.renderBarraInferior = (activa) => {
    if ($('.barra-inferior')) return;
    const cfg = T.datos.config;
    const nav = document.createElement('nav'); nav.className = 'barra-inferior'; nav.setAttribute('aria-label', 'Navegación móvil');
    const it = (href, ico, txt, k, extra) => `<a href="${href}" class="${activa === k ? 'activo' : ''}" ${extra || ''}>${ico}<span>${txt}</span></a>`;
    nav.innerHTML = it(T.ruta('index.html'), T.icoCat.casa, 'Inicio', 'inicio') +
      it(T.ruta('catalogo.html'), T.ico.tienda, 'Catálogo', 'catalogo') +
      `<a href="catalogo.html" id="bi-buscar">${T.ico.buscar}<span>Buscar</span></a>` +
      `<a href="#carrito" id="bi-carrito">${T.ico.carrito}<span class="contador"></span><span>Carrito</span></a>` +
      `<a href="${T.enlaceWA((cfg.whatsapp || {}).mensajeGeneral)}" id="bi-wa" class="bi-wa" target="_blank" rel="noopener">${T.ico.wa}<span>WhatsApp</span></a>`;
    document.body.appendChild(nav); document.body.classList.add('con-barra-inferior');
    $('#bi-buscar').addEventListener('click', (e) => { e.preventDefault(); const m = $('#menu-movil'); if (m) { m.classList.add('abierto'); window.scrollTo({ top: 0, behavior: 'smooth' }); const i = m.querySelector('input'); if (i) setTimeout(() => i.focus(), 250); } });
    $('#bi-carrito').addEventListener('click', (e) => { e.preventDefault(); T.abrirCarrito(true); });
    $('#bi-wa').addEventListener('click', (e) => { if (!T.hayWA()) { e.preventDefault(); T.toast('El número de WhatsApp aún no está configurado.'); } else { T.registrar('whatsapp_click', { origen: 'barra-inferior' }); T.pixel('Contact', { content_name: 'barra-inferior' }); } });
    T.renderContador();
  };

  /* ---------- Arranque común ---------- */
  T.iniciar = async (activa, fn) => {
    try {
      await T.cargar();
      T.carrito.sanear();
      if (!$('link[rel="canonical"]')) { const l = document.createElement('link'); l.rel = 'canonical'; l.href = location.origin + location.pathname + (location.pathname.endsWith('producto.html') && T.param('p') ? '?p=' + encodeURIComponent(T.param('p')) : ''); document.head.appendChild(l); }
      T.renderEncabezado(activa);
      T.renderGlobales();
      T.renderBarraInferior(activa);
      T.autocompletar();
      if (fn) await fn(T.datos);
      T.renderPie();
    } catch (err) {
      console.error(err);
      const m = $('main') || document.body;
      m.innerHTML = '<div class="contenedor"><div class="vacio" style="margin:2rem 0"><h1 style="font-size:1.3rem">No pudimos cargar el catálogo</h1><p>Revisa tu conexión e inténtalo de nuevo. Si el problema continúa, escríbenos por WhatsApp.</p><button class="btn btn-primario" onclick="location.reload()">Reintentar</button><p class="nota-legal" style="margin-top:1rem">Detalle técnico: ' + T.esc(err.message) + (location.protocol === 'file:' ? ' (la tienda debe abrirse desde un servidor, no con doble clic)' : '') + '</p></div></div>';
    }
  };
})();
