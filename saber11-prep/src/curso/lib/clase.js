// LOGICA PURA DE LA FASE 6: calendario, termometro, temporizador, imagenes (pruebas en clase.test.js)
import { hoyISO } from './tareas.js'

export const TIPOS_EVAL = { quiz: 'Quiz', evaluacion: 'Evaluación', entrega: 'Entrega', otro: 'Otro' }

/**
 * Une tareas y evaluaciones en un calendario agrupado por dia (solo desde hoy).
 * Devuelve [{ fecha, items:[{tipo, titulo, materia, origen, validada}], choque:boolean }]
 */
export function calendarioUnificado(tareas, evaluaciones, nombreMateria, hoy = hoyISO()) {
  const items = [
    ...tareas.filter(t => !t.eliminada).map(t => ({ id: 't-' + t.id, fecha: t.fecha_entrega, tipo: 'tarea', titulo: t.descripcion, materia: nombreMateria(t.materia_id), validada: t.validada, origen: 'tarea' })),
    ...evaluaciones.map(e => ({ id: 'e-' + e.id, fecha: e.fecha, tipo: e.tipo, titulo: e.titulo, materia: nombreMateria(e.materia_id), validada: e.validada, origen: 'evaluacion', raw: e })),
  ].filter(i => i.fecha >= hoy)
  const porDia = new Map()
  for (const i of items) (porDia.get(i.fecha) ?? porDia.set(i.fecha, []).get(i.fecha)).push(i)
  return [...porDia.entries()].sort((a, b) => a[0].localeCompare(b[0]))
    .map(([fecha, items]) => ({ fecha, items, choque: items.filter(i => i.tipo === 'quiz' || i.tipo === 'evaluacion').length >= 2 || items.length >= 3 }))
}

export function fechaBonita(iso) {
  return new Date(iso + 'T00:00:00').toLocaleDateString('es-CO', { weekday: 'long', day: 'numeric', month: 'long' })
}

/** Termometro: porcentaje por opcion a partir de los conteos. */
export function resumenTermometro(e) {
  const total = (e.claro ?? 0) + (e.mas_o_menos ?? 0) + (e.no_claro ?? 0)
  const pct = (n) => (total ? Math.round((n / total) * 100) : 0)
  return { total, claro: pct(e.claro ?? 0), mas_o_menos: pct(e.mas_o_menos ?? 0), no_claro: pct(e.no_claro ?? 0),
    lectura: total === 0 ? 'Sin respuestas aún' : pct(e.no_claro ?? 0) >= 40 ? 'Conviene repasar el tema' : pct(e.claro ?? 0) >= 70 ? 'Quedó claro para la mayoría' : 'A medias: vale la pena un repaso corto' }
}

export const POMODORO_SEG = 25 * 60
// Evidencia del bloque: lo que iba a hacer (antes) y lo que hizo (despues). Sin esto no hay punto.
export const MIN_PLAN = 10, MIN_RESULTADO = 20
export function validarBloqueEstudio(plan, resultado) {
  if ((plan ?? '').trim().length < MIN_PLAN) return 'Escribe qué vas a hacer en estos 25 minutos (mínimo 10 letras).'
  if ((resultado ?? '').trim().length < MIN_RESULTADO) return 'Cuenta qué hiciste en el bloque (mínimo 20 letras). Sin eso no hay punto.'
  if (plan.trim().toLowerCase() === resultado.trim().toLowerCase()) return 'Copiar el plan no cuenta: di qué lograste.'
  return null
}
export const formatoMMSS = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`

/** Reduce una imagen a maximo `max` px de lado y JPEG con calidad `q`. Devuelve Blob. (Navegador) */
export async function comprimirImagen(file, max = 1024, q = 0.7) {
  const bitmap = await createImageBitmap(file)
  const escala = Math.min(1, max / Math.max(bitmap.width, bitmap.height))
  const c = document.createElement('canvas'); c.width = Math.round(bitmap.width * escala); c.height = Math.round(bitmap.height * escala)
  c.getContext('2d').drawImage(bitmap, 0, 0, c.width, c.height)
  return new Promise(r => c.toBlob(r, 'image/jpeg', q))
}
export const blobADataURL = (b) => new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(b) })
