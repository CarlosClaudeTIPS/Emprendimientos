(function () {
  const T = window.Tienda;
  T.iniciar('inicio', ({ config, catalogo }) => {
    const n = config.negocio || {};
    const temp = T.temporada(config);
    const h = Object.assign({}, config.portada || {}, (temp && temp.portada) || {});
    const visAntes = T.visibles();
    const collage = h.collage ? visAntes.filter(p => p.disponible && (p.imagenes || [])[0]).sort(T.ordenRelevancia).slice(0, 4) : [];
    T.$('#hero').innerHTML = `
      <div>
        ${h.etiqueta ? `<span class="hero-etiqueta">${T.esc(h.etiqueta)}</span>` : ''}
        <h1>${T.oro(h.titulo || n.eslogan || 'Bienvenido')}</h1>
        <p>${T.esc(h.subtitulo || n.descripcion || '')}</p>
        <div class="hero-acciones">
          <a class="btn btn-acento" href="catalogo.html">Explorar todos los productos</a>
          <a class="btn btn-contorno" href="catalogo.html?f=ofertas">Ver ofertas</a>
        </div>
      </div>
      ${collage.length === 4 ? `<div class="hero-collage">${collage.map(p => `<a href="${T.esc(T.urlProducto ? T.urlProducto(p) : 'p/' + p.slug + '.html')}"><img src="${T.esc(T.ruta(p.imagenes[0]))}" alt="${T.esc(p.nombre)}" loading="eager" width="200" height="200"></a>`).join('')}</div>` : h.imagen ? `<div class="hero-imagen"><picture><source type="image/webp" srcset="${T.esc(T.ruta(h.imagen.replace(/\.png$/, '.webp')))}"><img src="${T.esc(T.ruta(h.imagen))}" alt="Productos de la tienda Nivytek" width="380" height="380" fetchpriority="high"></picture></div>` : ''}`;

    const vis = T.visibles();
    const conteo = (id) => vis.filter(p => p.categoria === id).length;
    /* Fila «Explora por categoría» justo debajo del hero: visible siempre, también en celular y con la guía de regalos activa */
    (() => {
      const hero = T.$('#hero'); if (!hero || T.$('#cat-rapidas')) return;
      const sec = document.createElement('section'); sec.className = 'seccion seccion-cat-rapidas'; sec.id = 'cat-rapidas';
      sec.innerHTML = `<div class="contenedor"><div class="seccion-cabecera"><div><h2>Explora por categoría</h2></div><a href="catalogo.html">Ver todo →</a></div><div class="cat-rail cat-rail-grande">${T.railCategorias('', { todas: false })}</div></div>`;
      const heroSec = hero.closest('section') || hero; heroSec.insertAdjacentElement('afterend', sec);
    })();
    T.$('#categorias').classList.add('rail', 'rail-cat');
    T.$$('#destacados, #populares, #nuevos, #ofertas, #recomendados, #sec-vistos .grid-productos').forEach(g => g.classList.add('rail'));
    T.$('#categorias').innerHTML = catalogo.categorias.filter(c => c.visible !== false && conteo(c.id) > 0).map(c => `
      <a class="tarjeta-categoria aparece" href="catalogo.html?cat=${encodeURIComponent(c.id)}">
        <span class="icono">${T.icono(c.icono, 'svg:etiqueta')}</span><strong>${T.esc(c.nombre)}</strong>
        <span>${conteo(c.id)} producto${conteo(c.id) === 1 ? '' : 's'}</span></a>`).join('') ||
      '<div class="vacio" style="grid-column:1/-1">Aún no hay categorías con productos.</div>';

    /* Guía de regalos de temporada: reemplaza la rejilla de categorías */
    if (temp && temp.regalos && (temp.regalos.items || []).length) {
      const g = temp.regalos; const cab = T.$('#sec-categorias .seccion-cabecera');
      if (cab) cab.innerHTML = `<div><h2>${T.oro(g.titulo || '¿Para quién es el regalo?')}</h2><p>${T.esc(g.subtitulo || '')}</p></div><a href="catalogo.html">Ver todo →</a>`;
      const comprables = vis.filter(p => p.disponible && (p.imagenes || [])[0]);
      const tiles = g.items.map(it => {
        let lista = comprables.filter(p => p.categoria === it.categoria);
        if (it.soloCombos) { const k = lista.filter(p => /^combo-/.test(String(p.id))); if (k.length) lista = k; }
        const prod = (it.producto && comprables.find(p => p.id === it.producto)) || lista.sort(T.ordenRelevancia)[0];
        if (!prod) return '';
        const min = Math.min(...lista.map(p => p.precio).filter(Boolean), prod.precio);
        const href = it.producto ? (T.urlProducto ? T.urlProducto(prod) : 'p/' + prod.slug + '.html') : `catalogo.html?cat=${encodeURIComponent(it.categoria)}`;
        return `<a class="regalo aparece" href="${T.esc(href)}"><span class="regalo-img"><img src="${T.esc(T.ruta(prod.imagenes[0]))}" alt="${T.esc(prod.nombre)}" loading="lazy" width="300" height="300"></span><strong>${T.esc(it.titulo)}</strong><span class="regalo-desde">${T.esc(it.desde || 'Desde')} ${T.formatoPrecio(min)}</span></a>`;
      }).join('');
      if (tiles) { const c = T.$('#categorias'); c.className = 'grid-regalos'; c.innerHTML = tiles; }
    }
    if (temp && temp.pasos) {
      const cab = T.$('#sec-pasos .seccion-cabecera div');
      if (cab) cab.innerHTML = `${temp.pasos.cabecera ? `<span class="cabecera-mini">${T.esc(temp.pasos.cabecera)}</span>` : ''}<h2>${T.oro(temp.pasos.titulo || 'Cómo comprar')}</h2><p>${T.esc(temp.pasos.nota || '')}</p>`;
    }
    const seccion = (idSec, idGrid, lista) => {
      const s = T.$(idSec); if (!lista.length) { s.hidden = true; return; }
      s.hidden = false; T.renderGrid(idGrid, lista.slice(0, 8));
    };
    /* En la portada solo lo que se puede pedir. Un vendido vuelve a salir si tiene «recompra: true» (se repone y se vende bien). */
    const comprable = p => p.disponible || p.recompra === true;
    seccion('#sec-destacados', '#destacados', vis.filter(p => p.destacado && comprable(p)).sort(T.ordenRelevancia));
    seccion('#sec-populares', '#populares', vis.filter(p => p.popular && comprable(p)));
    seccion('#sec-nuevos', '#nuevos', vis.filter(p => p.nuevo && comprable(p)).sort((a, b) => (b.fechaCreacion || '').localeCompare(a.fechaCreacion || '')));
    seccion('#sec-ofertas', '#ofertas', vis.filter(p => p.oferta && p.disponible).sort(T.ordenRelevancia));
    if (catalogo.ofertasActualizadas && T.$('#ofertas-sub')) {
      const f = new Date(catalogo.ofertasActualizadas + 'T12:00:00');
      const txt = isNaN(f) ? catalogo.ofertasActualizadas : f.toLocaleDateString('es-CO', { day: 'numeric', month: 'long' });
      T.$('#ofertas-sub').textContent = `Ofertas que conseguimos en el exterior; cambian a diario y se actualizan automáticamente. Pide hoy y la separamos. Actualizado el ${txt}.`;
    }
    const mostrados = new Set([...T.$$('.tarjeta')].map(t => t.dataset.id));
    seccion('#sec-recomendados', '#recomendados', vis.filter(p => p.disponible && !mostrados.has(p.id)).slice(0, 4));

    T.$('#confianza').innerHTML = (config.confianza || []).map(c => `
      <div class="confianza-item"><span class="icono">${T.icono(c.icono, 'svg:escudo')}</span>
        <div><strong>${T.esc(c.titulo)}</strong><span>${c.texto ? T.esc(c.texto) : '<em class="pendiente">Información pendiente de confirmar por el negocio.</em>'}</span></div></div>`).join('');

    T.renderVistos('#sec-vistos');
    T.$('#encuesta-inicio').innerHTML = T.encuesta('¿Qué te gustaría encontrar en la tienda?');
    T.$('#pasos').innerHTML = (config.pasosCompra || []).map((p, i) => `<div class="paso aparece"><span class="paso-num">${i + 1}</span><strong>${T.esc(p.titulo)}</strong><span>${T.esc(p.texto)}</span></div>`).join('');
    if (!(config.pasosCompra || []).length) T.$('#sec-pasos').hidden = true;
    const faqs = T.faqs(); const dest = faqs.filter(q => q.destacada);
    T.$('#faq-inicio').innerHTML = T.renderFaq((dest.length ? dest : faqs).slice(0, 5));
    if (!faqs.length) T.$('#sec-faq').hidden = true;

    const wa = config.whatsapp || {};
    const atajo = (txt, msg, ev) => `<button class="btn btn-whatsapp btn-sm" data-msg="${T.esc(msg)}" data-ev="${ev}">${T.ico.wa} ${txt}</button>`;
    T.$('#atajos-wa').innerHTML = atajo('Consultar envíos', wa.mensajeEnvios, 'envios') + atajo('Métodos de pago', wa.mensajePagos, 'pagos') + atajo('Hablar con nosotros', wa.mensajeGeneral, 'general');
    T.$('#atajos-wa').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) T.abrirWA(b.dataset.msg, 'whatsapp_click', { origen: b.dataset.ev }); });
  });
})();
