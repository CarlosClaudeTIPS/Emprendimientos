import temasJson from '../../content/temas.json'

// ─── Temas y subtemas (área → tema → subtema) ────────────────────────────────
// La taxonomía de contenidos vive en content/temas.json (versionada en git).
// Es un eje distinto de las competencias ICFES (competencia M1, M2…), que
// siguen en cada pregunta: una pregunta tiene subtema_id Y competencia.
// El área es la prueba (content/taxonomia.json); no hay tabla aparte.

export const TEMAS = temasJson.temas.map(t => ({ ...t, subtemas: t.subtemas.map(s => ({ ...s, tema_id: t.id, prueba: t.prueba })) }))
export const SUBTEMAS = TEMAS.flatMap(t => t.subtemas)
const temaPorIdMapa = Object.fromEntries(TEMAS.map(t => [t.id, t]))
const subtemaPorIdMapa = Object.fromEntries(SUBTEMAS.map(s => [s.id, s]))

export const temaPorId = (id) => temaPorIdMapa[id] ?? null
export const subtemaPorId = (id) => subtemaPorIdMapa[id] ?? null
export const temasDe = (prueba) => TEMAS.filter(t => t.prueba === prueba)
export const nombreTema = (id) => temaPorIdMapa[id]?.nombre ?? id
export const nombreSubtema = (id) => subtemaPorIdMapa[id]?.nombre ?? id

// Tema y área de una pregunta, por herencia del subtema. null si está sin clasificar.
export function clasificacionDe(pregunta) {
  const s = pregunta?.subtema_id ? subtemaPorIdMapa[pregunta.subtema_id] : null
  if (!s) return null
  return { subtema_id: s.id, tema_id: s.tema_id, prueba: s.prueba }
}

// Subtemas adicionales que cruza la pregunta: etiquetas "tema:<subtema_id>".
export const subtemasSecundarios = (pregunta) => (pregunta?.etiquetas ?? []).filter(e => e.startsWith('tema:')).map(e => e.slice(5)).filter(id => subtemaPorIdMapa[id])

// ¿La pregunta pertenece (principal o secundariamente) a alguno de estos subtemas?
export function perteneceA(pregunta, subtemaIds) {
  const ids = new Set(subtemaIds)
  if (pregunta?.subtema_id && ids.has(pregunta.subtema_id)) return 'principal'
  if (subtemasSecundarios(pregunta).some(id => ids.has(id))) return 'secundario'
  return null
}

export const subtemasDeTema = (temaId) => temaPorIdMapa[temaId]?.subtemas.map(s => s.id) ?? []
export const NOMBRE_DIFICULTAD = { 1: 'baja', 2: 'media', 3: 'alta' }
