// GET /api/preguntas?subtema=porcentajes,pitagoras&dificultad=2&n=10&semilla=123
// GET /api/preguntas?tema=algebra&n=10
// GET /api/preguntas?prueba=matematicas&competencia=M2&n=5
// GET /api/preguntas?ids=MAT-001,MAT-014
//
// Devuelve preguntas aprobadas del Saber 11 SIN la respuesta correcta ni explicaciones, para incrustarlas
// en otra página sin regalar la clave. Con la cabecera `Authorization: Bearer <API_PREGUNTAS_TOKEN>`
// (variable de entorno en Vercel) se devuelven completas (correcta, explicaciones, tipo de error).
// n: máximo 50 (por defecto 10). semilla: entero para repetir la misma selección.
import { leerBanco, leerTemas, cors, publica, mezclar } from './_banco.js'

export default async function handler(req, res) {
  cors(res)
  if (req.method === 'OPTIONS') return res.status(204).end()
  if (req.method !== 'GET') return res.status(405).json({ error: 'Método no permitido' })
  const q = req.query ?? {}
  const lista = (v) => String(v ?? '').split(',').map(s => s.trim()).filter(Boolean)
  const token = (req.headers.authorization || '').replace('Bearer ', '')
  const completa = Boolean(process.env.API_PREGUNTAS_TOKEN) && token === process.env.API_PREGUNTAS_TOKEN

  let banco = await leerBanco()
  const temas = leerTemas()
  if (q.ids) {
    const ids = new Set(lista(q.ids)); banco = banco.filter(p => ids.has(p.id))
  } else {
    const subtemas = new Set(lista(q.subtema))
    for (const tid of lista(q.tema)) for (const s of temas.find(t => t.id === tid)?.subtemas ?? []) subtemas.add(s.id)
    if (subtemas.size) banco = banco.filter(p => subtemas.has(p.subtema_id) || (p.etiquetas ?? []).some(e => e.startsWith('tema:') && subtemas.has(e.slice(5))))
    if (q.prueba) banco = banco.filter(p => p.prueba === q.prueba)
    if (q.competencia) banco = banco.filter(p => p.competencia === q.competencia)
    if (q.dificultad) banco = banco.filter(p => String(p.dificultad) === String(q.dificultad))
    const n = Math.min(50, Math.max(1, Number(q.n) || 10))
    banco = mezclar(banco, Number(q.semilla) || Date.now()).slice(0, n)
  }
  const preguntas = completa ? banco.map(({ editada_local, fecha_carga, fecha_edicion, ...p }) => p) : banco.map(publica)
  return res.status(200).json({ total: preguntas.length, completa, preguntas })
}
