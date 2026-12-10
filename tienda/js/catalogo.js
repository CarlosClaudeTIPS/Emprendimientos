(function () {
  const T = window.Tienda;
  T.iniciar('catalogo', ({ catalogo }) => {
    const params = new URLSearchParams(location.search);
    const estado = {
      q: params.get('q') || '', cat: params.get('cat') || '', f: params.get('f') || '',
      min: '', max: '', nuevos: false, ofertas: false, disponibles: false, orden: 'relevancia'
    };
    if (estado.f === 'nuevos') estado.nuevos = true;
    if (estado.f === 'ofertas') estado.ofertas = true;
    const radioEntrega = () => { const r = T.$(`#f-entrega input[value="${['inmediata', 'encargo'].includes(estado.f) ? estado.f : ''}"]`); if (r) r.checked = true; };
    radioEntrega();

    const cats = catalogo.categorias.filter(c => c.visible !== false && T.visibles().some(p => p.categoria === c.id));
    T.$('#f-categorias').innerHTML = `<label><input type="radio" name="cat" value="" ${!estado.cat ? 'checked' : ''}> Todas</label>` +
      cats.map(c => `<label><input type="radio" name="cat" value="${T.esc(c.id)}" ${estado.cat === c.id ? 'checked' : ''}> ${T.esc(c.nombre)}</label>`).join('');
    T.$('#f-nuevos').checked = estado.nuevos; T.$('#f-ofertas').checked = estado.ofertas;
    const buscadores = T.$$('.buscador input'); buscadores.forEach(i => i.value = estado.q);

    const chips = () => {
      /* Pocos chips (Carlos, 10/12/2026): Todo / Entrega inmediata / Por encargo / Ofertas. Destacados, populares y novedades siguen por URL y en los filtros. */
      const def = [['', 'Todo'], ['inmediata', 'Entrega inmediata']].concat(T.visibles().some(T.esEncargo) ? [['encargo', 'Por encargo']] : []).concat([['ofertas', 'Ofertas']]);
      T.$('#chips').innerHTML = def.map(([k, t]) => `<a class="chip ${estado.f === k ? 'activo' : ''}" href="catalogo.html${k ? '?f=' + k : ''}${estado.cat ? (k ? '&' : '?') + 'cat=' + encodeURIComponent(estado.cat) : ''}">${t}</a>`).join('');
      const cr = T.$('#cat-chips'); if (cr) cr.innerHTML = T.railCategorias(estado.cat, { marcarTodo: true });
    };

    const aplicar = () => {
      let lista = T.visibles();
      if (estado.cat) lista = lista.filter(p => p.categoria === estado.cat);
      if (estado.f === 'destacados') lista = lista.filter(p => p.destacado);
      if (estado.f === 'populares') lista = lista.filter(p => p.popular);
      if (estado.f === 'encargo') lista = lista.filter(T.esEncargo);
      if (estado.f === 'inmediata') lista = lista.filter(p => p.disponible && !T.esEncargo(p));
      if (estado.nuevos) lista = lista.filter(p => p.nuevo);
      if (estado.ofertas) lista = lista.filter(p => p.oferta);
      if (estado.disponibles) lista = lista.filter(p => p.disponible);
      if (estado.min !== '' && !isNaN(estado.min)) lista = lista.filter(p => p.precio >= Number(estado.min));
      if (estado.max !== '' && !isNaN(estado.max)) lista = lista.filter(p => p.precio <= Number(estado.max));
      if (estado.q) lista = T.buscar(lista, estado.q);
      /* Auditoría 10/12/2026: «Novedades» y «Populares» no pueden quedar en blanco. Si ningún producto cumple, se muestran los 8 más recientes (o más relevantes) con un aviso. */
      let aviso = '';
      if (!lista.length && !estado.q && estado.f === 'nuevos' && estado.nuevos && !estado.cat) {
        lista = T.visibles().slice().sort((a, b) => (b.fechaCreacion || '').localeCompare(a.fechaCreacion || '')).slice(0, 8);
        aviso = 'No hay productos publicados en los últimos 30 días. Estos son los más recientes.';
      } else if (!lista.length && !estado.q && estado.f === 'populares' && !estado.cat) {
        lista = T.visibles().slice().sort(T.ordenRelevancia).slice(0, 8);
        aviso = 'Estos son los productos que más se piden.';
      }
      switch (estado.orden) {
        case 'precio-asc': lista = lista.slice().sort((a, b) => a.precio - b.precio); break;
        case 'precio-desc': lista = lista.slice().sort((a, b) => b.precio - a.precio); break;
        case 'nuevos': lista = lista.slice().sort((a, b) => (b.fechaCreacion || '').localeCompare(a.fechaCreacion || '')); break;
        case 'nombre': lista = lista.slice().sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')); break;
        default: if (!estado.q) lista = lista.slice().sort(T.ordenRelevancia);
      }
      const cat = T.categoria(estado.cat);
      T.$('#titulo-catalogo').textContent = estado.q ? `Resultados para “${estado.q}”` : cat ? cat.nombre : ({ nuevos: 'Novedades', ofertas: 'Ofertas', destacados: 'Destacados', populares: 'Populares', encargo: 'Por encargo', inmediata: 'Entrega inmediata' })[estado.f] || 'Catálogo';
      T.$('#sub-catalogo').textContent = aviso ? aviso : cat ? (cat.descripcion || '') : estado.f === 'encargo' ? T.TEXTO_ENCARGO : estado.f === 'inmediata' ? (() => { const f = T.proximaEntrega(); return `Lo tenemos en Bogotá: pide hoy y lo recibes el ${T.fechaDia(f)} a domicilio con envío gratis, o recógelo cualquier día.`; })() : '';
      T.$('#conteo').textContent = `${lista.length} producto${lista.length === 1 ? '' : 's'}`;
      T.renderGrid('#grid', lista, (estado.q ? 'No encontramos productos con esa búsqueda. Prueba con otra palabra o <a href="catalogo.html">mira todo el catálogo</a>.' : 'No hay productos con estos filtros.') + '<div style="margin-top:1.2rem;text-align:left">' + T.encuesta('¿Buscabas algo que no tenemos?') + '</div>');
      chips();
      if (estado.q) T.registrar('buscar', { q: estado.q.slice(0, 60) });
    };

    T.$('#f-categorias').addEventListener('change', (e) => { estado.cat = e.target.value; if (!['inmediata', 'encargo'].includes(estado.f)) estado.f = ''; aplicar(); });
    T.$('#f-entrega').addEventListener('change', (e) => { estado.f = e.target.value; aplicar(); });
    T.$('#f-min').addEventListener('input', (e) => { estado.min = e.target.value; aplicar(); });
    T.$('#f-max').addEventListener('input', (e) => { estado.max = e.target.value; aplicar(); });
    T.$('#f-nuevos').addEventListener('change', (e) => { estado.nuevos = e.target.checked; aplicar(); });
    T.$('#f-ofertas').addEventListener('change', (e) => { estado.ofertas = e.target.checked; aplicar(); });
    T.$('#f-disponibles').addEventListener('change', (e) => { estado.disponibles = e.target.checked; aplicar(); });
    T.$('#orden').addEventListener('change', (e) => { estado.orden = e.target.value; aplicar(); });
    T.$('#f-limpiar').addEventListener('click', () => { location.href = 'catalogo.html'; });
    /* Celular: los filtros abren como panel deslizable con capa oscura */
    const abrirFiltros = (ab) => { T.$('#filtros').classList.toggle('abierto', ab); T.$('#capa-filtros').classList.toggle('abierta', ab); document.body.style.overflow = ab ? 'hidden' : ''; };
    T.$('#btn-filtros').addEventListener('click', () => abrirFiltros(true));
    T.$('#cerrar-filtros').addEventListener('click', () => abrirFiltros(false));
    T.$('#capa-filtros').addEventListener('click', () => abrirFiltros(false));
    T.$('#f-aplicar').addEventListener('click', () => abrirFiltros(false));
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') abrirFiltros(false); });
    /* búsqueda en vivo sin recargar */
    T.$$('.buscador').forEach(f => f.addEventListener('submit', (e) => { e.preventDefault(); estado.q = f.querySelector('input').value.trim(); history.replaceState(null, '', 'catalogo.html' + (estado.q ? '?q=' + encodeURIComponent(estado.q) : '')); aplicar(); }));
    T.$$('.buscador input').forEach(i => i.addEventListener('input', () => { estado.q = i.value.trim(); aplicar(); }));
    aplicar();
  });
})();
