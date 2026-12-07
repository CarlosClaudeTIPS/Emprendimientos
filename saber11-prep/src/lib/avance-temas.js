import { TEMAS, subtemaPorId, temaPorId, subtemasDeTema } from './temas'
import { listarPreguntas, mezclar, grupoTexto } from './banco'

// ─── Avance por tema y selección de preguntas por subtema ───────────────────
// Una sola fuente de cálculo para Explorar, Mi avance › Temas, Mis errores y el panel docente,
// de modo que el porcentaje que ve el estudiante en un sitio coincida con el de los demás.

export const MIN_INTENTOS = 3 // con menos intentos no se colorea: «pocos datos»

// Semáforo: verde ≥ 75 %, amarillo 50-74 %, rojo < 50 %; gris sin datos; pocos si hay 1-2 intentos.
export function semaforo(precision, intentos) {
  if (!intentos) return 'gris'
  if (intentos < MIN_INTENTOS) return 'pocos'
  if (precision >= 75) return 'verde'
  if (precision >= 50) return 'amarillo'
  return 'rojo'
}
export const COLOR_SEMAFORO = { verde: '#34D399', amarillo: '#FBBF24', rojo: '#F87171', pocos: '#94A3B8', gris: '#475569' }
export const NOMBRE_SEMAFORO = { verde: 'bien', amarillo: 'regular', rojo: 'flojo', pocos: 'pocos datos', gris: 'sin datos' }

// Subtema de un intento: el guardado; si es viejo (antes de la migración 011), el de la pregunta.
export const subtemaDeIntento = (i, porId) => i.subtema_id ?? porId?.[i.pregunta_id]?.subtema_id ?? null

function acumular(c, i) {
  c.intentos++; if (i.correcta) c.aciertos++
  if (!c.ultimo || i.fecha > c.ultimo) c.ultimo = i.fecha
  c.estudiantes?.add(i.estudiante_id)
}
function cerrar(c) {
  c.precision = c.intentos ? Math.round(c.aciertos / c.intentos * 100) : null
  c.semaforo = semaforo(c.precision, c.intentos)
  if (c.estudiantes) c.estudiantes = c.estudiantes.size
  return c
}

// Resumen completo: [{ ...tema, subtemas: [{ ...subtema, intentos, aciertos, precision, semaforo, ultimo, disponibles, nuevas }], intentos, …}]
// `preguntas`: las aprobadas (para contar disponibles); `vistas`: ids ya respondidas por el estudiante (para contar nuevas).
export function resumirPorTema(intentos, preguntas = [], { vistas = new Set(), porId = null, conEstudiantes = false } = {}) {
  const nuevo = () => ({ intentos: 0, aciertos: 0, ultimo: null, disponibles: 0, nuevas: 0, estudiantes: conEstudiantes ? new Set() : undefined })
  const porSub = new Map(), porTema = new Map()
  for (const t of TEMAS) { porTema.set(t.id, nuevo()); for (const s of t.subtemas) porSub.set(s.id, nuevo()) }
  for (const p of preguntas) {
    const c = porSub.get(p.subtema_id); if (!c) continue
    c.disponibles++; if (!vistas.has(p.id)) c.nuevas++
    const t = porTema.get(subtemaPorId(p.subtema_id).tema_id); t.disponibles++; if (!vistas.has(p.id)) t.nuevas++
  }
  for (const i of intentos) {
    const sid = subtemaDeIntento(i, porId); const c = porSub.get(sid); if (!c) continue
    acumular(c, i); acumular(porTema.get(subtemaPorId(sid).tema_id), i)
  }
  return TEMAS.map(t => cerrar({ ...t, ...porTema.get(t.id), subtemas: t.subtemas.map(s => cerrar({ ...s, tema_id: t.id, prueba: t.prueba, ...porSub.get(s.id) })) }))
}

// Los n subtemas más flojos: mínimo de intentos, con preguntas disponibles, peor acierto primero.
export function subtemasDebiles(resumen, n = 3) {
  return resumen.flatMap(t => t.subtemas).filter(s => s.intentos >= MIN_INTENTOS && s.disponibles > 0 && s.precision < 75)
    .sort((a, b) => a.precision - b.precision || b.intentos - a.intentos).slice(0, n)
}

// Acierto por competencia dentro de una prueba (segundo eje del mapa).
export function resumirPorCompetencia(intentos, prueba) {
  const m = new Map()
  for (const i of intentos) { if (i.prueba !== prueba || !i.competencia) continue; if (!m.has(i.competencia)) m.set(i.competencia, { id: i.competencia, intentos: 0, aciertos: 0, ultimo: null }); acumular(m.get(i.competencia), i) }
  return [...m.values()].map(cerrar)
}

// Acierto cruzado tema × competencia de una prueba (celdas con intentos).
export function cruceTemaCompetencia(intentos, prueba, porId = null) {
  const m = new Map()
  for (const i of intentos) {
    if (i.prueba !== prueba) continue
    const sid = subtemaDeIntento(i, porId); const tid = subtemaPorId(sid)?.tema_id; if (!tid || !i.competencia) continue
    const k = `${tid}|${i.competencia}`; if (!m.has(k)) m.set(k, { tema_id: tid, competencia: i.competencia, intentos: 0, aciertos: 0, ultimo: null })
    acumular(m.get(k), i)
  }
  return [...m.values()].map(cerrar)
}

// ─── Selección para una sesión por tema ─────────────────────────────────────
// Reglas: reparto en partes iguales entre los subtemas elegidos; primero las no vistas; si no alcanzan,
// se completan con vistas (las más antiguas ya salen al final por `mezclar` + prioridad); las preguntas
// cuyo vínculo con el subtema es secundario (etiqueta tema:) entran al final. Sin repetir dentro de la sesión.
export async function elegirPorSubtemas({ subtemas, n = 5, dificultad = null, competencia = null, vistas = new Set(), usuario = null }) {
  const ids = [...new Set(subtemas)]
  const filtro = { usuario }; if (dificultad) filtro.dificultad = dificultad; if (competencia) filtro.competencia = competencia
  const todas = await listarPreguntas(filtro)
  const porSub = ids.map(sid => {
    const principal = todas.filter(p => p.subtema_id === sid)
    const secundaria = todas.filter(p => p.subtema_id !== sid && (p.etiquetas ?? []).includes(`tema:${sid}`))
    const orden = (l) => [...mezclar(l.filter(p => !vistas.has(p.id))), ...mezclar(l.filter(p => vistas.has(p.id)))]
    return [...orden(principal), ...orden(secundaria)]
  })
  const elegidas = [], usadas = new Set()
  // Ronda a ronda, una pregunta de cada subtema, hasta llenar n.
  for (let ronda = 0; elegidas.length < n; ronda++) {
    let alguna = false
    for (const lista of porSub) {
      if (elegidas.length >= n) break
      const p = lista.find(q => !usadas.has(q.id)); if (!p) continue
      usadas.add(p.id); elegidas.push(p); alguna = true
    }
    if (!alguna) break
  }
  // Las que comparten texto van juntas para no leer el mismo texto dos veces separadas.
  return elegidas.sort((a, b) => (grupoTexto(a) ?? '').localeCompare(grupoTexto(b) ?? ''))
}

// Acierto por subtema de una ronda ya respondida (pantalla de resultado).
export function resumenDeRonda(intentos, porId = null) {
  const m = new Map()
  for (const i of intentos) {
    const sid = subtemaDeIntento(i, porId); if (!sid) continue
    if (!m.has(sid)) m.set(sid, { subtema_id: sid, nombre: subtemaPorId(sid)?.nombre ?? sid, tema: temaPorId(subtemaPorId(sid)?.tema_id)?.nombre ?? '', intentos: 0, aciertos: 0, ultimo: null, fallidas: [] })
    const c = m.get(sid); acumular(c, i); if (!i.correcta) c.fallidas.push(i.pregunta_id)
  }
  return [...m.values()].map(cerrar).sort((a, b) => a.precision - b.precision)
}

export { subtemasDeTema }
