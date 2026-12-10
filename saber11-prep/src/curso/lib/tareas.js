// LOGICA DEL MURO DE TAREAS (pura, con pruebas en tareas.test.js)
export const CONFIRMACIONES_PARA_VALIDAR = 3
export const PESO_VOTO_MONITOR = 2   // un monitor vale por dos companeros

/** Lunes (fecha ISO yyyy-mm-dd) de la semana de `d`. */
export function lunesDe(d = new Date()) {
  const f = new Date(d); f.setHours(0, 0, 0, 0)
  const dia = (f.getDay() + 6) % 7           // lunes=0 ... domingo=6
  f.setDate(f.getDate() - dia)
  return f.toISOString().slice(0, 10)
}

export const hoyISO = (d = new Date()) => {
  const f = new Date(d); f.setMinutes(f.getMinutes() - f.getTimezoneOffset())
  return f.toISOString().slice(0, 10)
}

/** Dias que faltan para la entrega (negativo = ya paso). */
export function diasRestantes(fechaEntrega, hoy = hoyISO()) {
  const a = new Date(fechaEntrega + 'T00:00:00'), b = new Date(hoy + 'T00:00:00')
  return Math.round((a - b) / 86400000)
}

export function textoCuentaRegresiva(dias) {
  if (dias < 0) return `venció hace ${-dias} día${-dias === 1 ? '' : 's'}`
  if (dias === 0) return '¡es hoy!'
  if (dias === 1) return 'mañana'
  return `en ${dias} días`
}

/**
 * Estado de una tarea segun sus votos.
 * votos: [{estudiante_id, valor}]  monitores: Set de estudiante_id de la semana.
 */
export function evaluarVotos(votos, monitores = new Set()) {
  let confirmos = 0, niegos = 0
  for (const v of votos) {
    const peso = monitores.has(v.estudiante_id) ? PESO_VOTO_MONITOR : 1
    if (v.valor === 'confirmo') confirmos += peso; else niegos += peso
  }
  return {
    confirmos, niegos,
    validada: confirmos >= CONFIRMACIONES_PARA_VALIDAR,
    enDuda: niegos >= CONFIRMACIONES_PARA_VALIDAR && niegos > confirmos,
  }
}

/** Mensaje de error si no se puede publicar; null si se puede. */
export function validarNuevaTarea({ materia_id, descripcion, fecha_entrega }, existentes, hoy = hoyISO()) {
  if (!materia_id) return 'Elige la materia.'
  if (!descripcion || descripcion.trim().length < 3) return 'Escribe qué dejaron.'
  if (!fecha_entrega) return 'Elige para cuándo es.'
  if (fecha_entrega < hoy) return 'La fecha de entrega ya pasó.'
  if (existentes.some(t => t.materia_id === materia_id && t.fecha_entrega === fecha_entrega && !t.eliminada))
    return 'Ya hay una tarea de esa materia para ese día. Confírmala en vez de publicar otra.'
  return null
}

/** Ordena pendientes por fecha de entrega y deja el historial aparte. */
export function separarTareas(tareas, hoy = hoyISO()) {
  const vivas = tareas.filter(t => !t.eliminada)
  const pendientes = vivas.filter(t => t.fecha_entrega >= hoy).sort((a, b) => a.fecha_entrega.localeCompare(b.fecha_entrega))
  const historial = vivas.filter(t => t.fecha_entrega < hoy).sort((a, b) => b.fecha_entrega.localeCompare(a.fecha_entrega))
  return { pendientes, historial }
}
