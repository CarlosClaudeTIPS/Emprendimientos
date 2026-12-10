(function () {
  const T = window.Tienda;
  /* Portada corta (Carlos, 10/12/2026: «hay mucha vaina»): hero → categorías → una sola rejilla de lo que hay en Bogotá →
     por encargo (4) → franja de confianza → preguntas + WhatsApp. Nada de destacados/populares/novedades/vistos/pasos. */
  T.iniciar('inicio', ({ config, catalogo }) => {
    const n = config.negocio || {};
    const temp = T.temporada(config);
    const h = Object.assign({}, config.portada || {}, (temp && temp.portada) || {});
    const vis = T.visibles();
    const ocultos = (config.portada || {}).ocultarEnPortada || [];
    const comprable = p => (p.disponible || p.recompra === true) && !ocultos.includes(p.id);
    T.$('#hero').innerHTML = T.heroHTML(h, n, vis);
    T.$('#categorias').innerHTML = T.railCategorias('', { todas: false });
    const stock = vis.filter(p => comprable(p) && !T.esEncargo(p)).sort(T.ordenRelevancia);
    const encargo = vis.filter(p => p.disponible && T.esEncargo(p)).sort(T.ordenRelevancia);
    if (stock.length) T.renderGrid('#destacados', stock.slice(0, 8)); else T.$('#sec-destacados').hidden = true;
    const so = T.$('#sec-ofertas');
    if (encargo.length) { so.hidden = false; T.renderGrid('#ofertas', encargo.slice(0, 4)); if (T.$('#ofertas-sub')) T.$('#ofertas-sub').textContent = T.textoOfertas(catalogo); } else so.hidden = true;
    T.$('#confianza').innerHTML = T.confianzaHTML(config);
    const faqs = T.faqs(); const dest = faqs.filter(q => q.destacada);
    T.$('#faq-inicio').innerHTML = T.renderFaq((dest.length ? dest : faqs).slice(0, 3));
    if (!faqs.length) T.$('#faq-inicio').hidden = true;
    const wa = config.whatsapp || {};
    const atajo = (txt, msg, ev) => `<button class="btn btn-whatsapp btn-sm" data-msg="${T.esc(msg)}" data-ev="${ev}">${T.ico.wa} ${txt}</button>`;
    T.$('#atajos-wa').innerHTML = atajo('Consultar envíos', wa.mensajeEnvios, 'envios') + atajo('Métodos de pago', wa.mensajePagos, 'pagos') + atajo('Hablar con nosotros', wa.mensajeGeneral, 'general');
    T.$('#atajos-wa').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) T.abrirWA(b.dataset.msg, 'whatsapp_click', { origen: b.dataset.ev }); });
  });
})();
