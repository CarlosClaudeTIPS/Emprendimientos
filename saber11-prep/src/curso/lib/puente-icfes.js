// PUENTE ICFES → MI CURSO: al terminar una práctica del Saber 11, el estudiante
// la registra como bloque ICFES de Mi curso. La RPC terminar_bloque (o su versión
// local) decide si da el punto: 5 o más preguntas, 70 % o más de aciertos y tope
// semanal del curso. Aquí solo se arma el bloque y se evita enviarlo dos veces.
import { datos } from './datos.js'

const LS_ENVIADOS = 'micurso.practicas_enviadas'
const MAX_RECORDADAS = 300

export const MIN_PREGUNTAS = 5
export const MIN_PORCENTAJE = 70

// Arma el bloque a partir de una sesión de práctica terminada. null si no aplica.
export function bloqueDesdeSesion(sesion) {
  if (!sesion || sesion.estado !== 'terminada' || !sesion.resultado) return null
  const ids = sesion.pregunta_ids ?? []
  if (!ids.length) return null
  const r = sesion.resultado
  const porPrueba = (r.por_prueba ?? []).filter(x => x.total > 0)
  // Área: la prueba dominante; si la práctica mezcla varias (simulacro), se llama Simulacro.
  let area = 'Práctica Saber 11'
  if (porPrueba.length === 1) area = porPrueba[0].nombre ?? porPrueba[0].id
  else if (porPrueba.length > 1) area = sesion.tipo === 'simulacro' ? 'Simulacro Saber 11' : 'Práctica mixta'
  return {
    area,
    tema: sesion.titulo ?? null,
    preguntas: ids,
    aciertos: r.aciertos ?? 0,
    es_repaso: false,
    valor: 1,
  }
}

// ¿Cumple la regla del punto? (misma regla que la RPC, para avisar al estudiante sin esperar al servidor)
export function cumpleRegla(bloque) {
  if (!bloque || bloque.preguntas.length < MIN_PREGUNTAS) return false
  return bloque.aciertos / bloque.preguntas.length * 100 >= MIN_PORCENTAJE
}

function leerEnviadas(almacen) {
  try { return JSON.parse(almacen.getItem(LS_ENVIADOS) ?? '[]') } catch { return [] }
}
function recordarEnviada(almacen, id) {
  try {
    const lista = leerEnviadas(almacen).filter(x => x !== id)
    lista.push(id)
    almacen.setItem(LS_ENVIADOS, JSON.stringify(lista.slice(-MAX_RECORDADAS)))
  } catch {}
}
function olvidarEnviada(almacen, id) {
  try { almacen.setItem(LS_ENVIADOS, JSON.stringify(leerEnviadas(almacen).filter(x => x !== id))) } catch {}
}

// Registra la práctica en Mi curso una sola vez por sesión.
// Devuelve { enviado: true, punto } cuando la envió, { enviado: false } si ya estaba o no aplica.
// La sesión se marca como enviada ANTES de llamar al servidor (dos efectos simultáneos, p. ej. React en
// modo estricto, no la duplican); si el envío falla se desmarca para reintentar después.
const enVuelo = new Map()   // sesion.id → promesa del envío en curso (quien pregunte mientras tanto recibe el mismo resultado)

export async function registrarPracticaEnMiCurso(token, sesion, { api = datos, almacen = globalThis.localStorage } = {}) {
  const bloque = bloqueDesdeSesion(sesion)
  if (!token || !bloque) return { enviado: false }
  if (enVuelo.has(sesion.id)) return enVuelo.get(sesion.id)
  if (almacen && leerEnviadas(almacen).includes(sesion.id)) return { enviado: false, repetida: true }
  if (almacen) recordarEnviada(almacen, sesion.id)
  const envio = (async () => {
    try {
      const res = await api.terminarBloque(token, bloque)
      return { enviado: true, punto: !!res?.punto, bloque }
    } catch (e) {
      if (almacen) olvidarEnviada(almacen, sesion.id)
      throw e
    } finally { enVuelo.delete(sesion.id) }
  })()
  enVuelo.set(sesion.id, envio)
  return envio
}
