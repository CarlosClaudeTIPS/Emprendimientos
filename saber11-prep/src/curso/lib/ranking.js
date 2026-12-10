// LOGICA PURA DE TABLA DE POSICIONES, INSIGNIAS Y META COLECTIVA (pruebas en ranking.test.js)

/**
 * Ordena por puntos (desc) y nombre. Puesto con empates: competicion estandar (1,1,3).
 * Devuelve { top:[{puesto,nombre,total,estudiante_id}], mio:{puesto,total}|null, totalCurso }
 * NUNCA devuelve la lista completa: solo el Top N y el puesto propio.
 */
export function tablaPosiciones(lista, topN = 3, miId = null) {
  const orden = [...lista].sort((a, b) => b.total - a.total || a.nombre.localeCompare(b.nombre, 'es'))
  let puesto = 0
  const conPuesto = orden.map((e, i) => {
    if (i === 0 || e.total < orden[i - 1].total) puesto = i + 1
    return { ...e, puesto }
  })
  // Solo entran al Top quienes tienen puntos: asi nunca se ve quien va de ultimo
  const top = conPuesto.filter(e => e.total > 0).slice(0, Math.max(1, topN)).map(({ puesto, nombre, total, estudiante_id }) => ({ puesto, nombre, total, estudiante_id }))
  const yo = miId ? conPuesto.find(e => e.estudiante_id === miId) : null
  return { top, mio: yo ? { puesto: yo.puesto, total: yo.total } : null, totalCurso: orden.reduce((a, e) => a + e.total, 0), participantes: orden.length }
}

export function textoMiPuesto(mio) {
  if (!mio) return null
  return `Vas en el puesto ${mio.puesto} con ${mio.total} punto${mio.total === 1 ? '' : 's'}.`
}

/** Progreso de la meta colectiva: { pct 0-100, faltan } */
export function metaColectiva(totalCurso, meta) {
  const m = Math.max(0, Number(meta) || 0)
  if (!m) return { pct: 0, faltan: 0, cumplida: false, meta: 0 }
  const pct = Math.min(100, Math.round((totalCurso / m) * 100))
  return { pct, faltan: Math.max(0, m - totalCurso), cumplida: totalCurso >= m, meta: m }
}

/** Catalogo de insignias. Las que dependen de ICFES/temporizador se activan en fases 5 y 6. */
export const INSIGNIAS = {
  primer_punto:   { nombre: 'Primer punto', emoji: '🌱', desc: 'Ganaste tu primer punto positivo.' },
  cinco_puntos:   { nombre: 'Cinco en la bolsa', emoji: '✋', desc: 'Llegaste a 5 puntos.' },
  diez_puntos:    { nombre: 'Doble dígito', emoji: '🔟', desc: 'Llegaste a 10 puntos.' },
  avisador:       { nombre: 'Avisador', emoji: '📣', desc: 'Tres tareas tuyas validadas por el curso.' },
  confirmador:    { nombre: 'Ojo de halcón', emoji: '🦅', desc: 'Confirmaste 10 tareas de tus compañeros.' },
  subio_puesto:   { nombre: 'En ascenso', emoji: '📈', desc: 'Subiste de puesto en la tabla.' },
  bloques_semana: { nombre: 'Semana completa', emoji: '🧠', desc: 'Completaste todos los bloques ICFES de la semana.' },
  mes_puntual:    { nombre: 'Un mes al día', emoji: '🗓️', desc: 'Un mes avisando o confirmando tareas sin fallar una semana.' },
}

/**
 * Calcula que insignias le corresponden hoy a un estudiante.
 * ctx: { total, tareasValidadas, confirmaciones, puestoAnterior, puestoActual, semanasActivasSeguidas }
 */
export function insigniasGanadas(ctx) {
  const g = []
  if (ctx.total >= 1) g.push('primer_punto')
  if (ctx.total >= 5) g.push('cinco_puntos')
  if (ctx.total >= 10) g.push('diez_puntos')
  if (ctx.tareasValidadas >= 3) g.push('avisador')
  if (ctx.confirmaciones >= 10) g.push('confirmador')
  if (ctx.puestoAnterior && ctx.puestoActual && ctx.puestoActual < ctx.puestoAnterior) g.push('subio_puesto')
  if ((ctx.semanasActivasSeguidas ?? 0) >= 4) g.push('mes_puntual')
  return g
}

/** Texto del resumen diario de push: "Para mañana: taller de Español y traer materiales de Tecnología". */
export function textoResumen(tareas) {
  if (!tareas.length) return null
  const partes = tareas.map(t => `${t.descripcion.replace(/\.$/, '')} de ${t.materia}`)
  const lista = partes.length === 1 ? partes[0] : partes.slice(0, -1).join(', ') + ' y ' + partes.at(-1)
  return `Para mañana: ${lista}`
}
