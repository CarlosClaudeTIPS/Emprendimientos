import { mezclar } from './banco'

// ─── Presentación de una pregunta con opciones mezcladas ─────────────────────
// Decisión: la `clave` original (A-D del archivo) es la identidad de la opción y es lo que
// guardan los intentos (`opcion`) para que el análisis de distractores siga siendo comparable.
// Al mostrar, se reordenan las opciones y se les asignan letras nuevas; cada opción mostrada lleva
// `clave_original`, y la pregunta presentada lleva `orden_opciones` (claves originales en el orden
// mostrado), que el intento guarda para poder reconstruir exactamente lo que vio el estudiante.

export const LETRAS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H']

// Explicaciones que nombran letras («la opción B», «descarta A y C») dejarían de tener sentido
// si se mezclan; esas preguntas se muestran en su orden original hasta que se corrijan los textos.
const REF_LETRA = /(opci[oó]n(es)?\s+[A-D]\b|\bla\s+[A-D]\b|respuesta\s+[A-D]\b|\b[A-D]\s+(es|no es|ser[ií]a)\b|\b[A-D]\s+[yo]\s+[A-D]\b|\(?\b[A-D]\)\s)/
export function refiereLetras(p) {
  const textos = [p.explicacion ?? '', ...(p.opciones ?? []).map(o => o.explicacion ?? '')]
  return textos.some(t => REF_LETRA.test(t))
}

const FIJAS = /\b(anteriores|ninguna de las|todas las|solo (i|ii|iii)\b|\b(i|ii|iii) y (ii|iii)\b)/i
export function sePuedeMezclar(p) {
  if (!p || !Array.isArray(p.opciones) || p.opciones.length < 2) return false
  if (p.opciones_fijas) return false
  if (p.tipo === 'dos_afirmaciones') return false
  if (p.prueba === 'ingles' && /^parte_[1-4]$/.test(p.componente ?? '')) return false // listas de palabras, letreros, diálogos y cloze: orden del formato ICFES
  if (p.opciones.some(o => FIJAS.test(o.texto ?? ''))) return false
  if (refiereLetras(p)) return false
  return true
}

// Semilla entera estable a partir de un texto (sesión + pregunta), para reproducir el mismo orden.
export function semillaDe(texto) {
  let h = 2166136261
  for (let i = 0; i < texto.length; i++) { h ^= texto.charCodeAt(i); h = Math.imul(h, 16777619) }
  return h >>> 0 || 1
}

// Devuelve la pregunta lista para mostrar. `orden`: claves originales ya decididas (al revisar un intento).
export function presentar(p, { semilla = null, orden = null } = {}) {
  if (!p) return p
  const original = p.opciones ?? []
  let secuencia
  if (Array.isArray(orden) && orden.length === original.length && orden.every(c => original.some(o => o.clave === c))) secuencia = orden
  else if (semilla != null && sePuedeMezclar(p)) secuencia = mezclar(original.map(o => o.clave), semilla)
  else return { ...p, opciones: original.map(o => ({ ...o, clave_original: o.clave })), orden_opciones: null, mezclada: false }
  const opciones = secuencia.map((c, i) => ({ ...original.find(o => o.clave === c), clave: LETRAS[i], clave_original: c }))
  const mezclada = secuencia.some((c, i) => c !== original[i].clave)
  return { ...p, opciones, orden_opciones: mezclada ? secuencia : null, mezclada }
}

// Letra mostrada que corresponde a una clave original (para revisar intentos).
export const letraDe = (vista, claveOriginal) => vista.opciones.find(o => (o.clave_original ?? o.clave) === claveOriginal)?.clave ?? claveOriginal ?? null
