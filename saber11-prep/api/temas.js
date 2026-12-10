// GET /api/temas            → árbol área (prueba) → tema → subtema con el conteo de preguntas aprobadas
// GET /api/temas?prueba=matematicas
// Solo lectura, sin clave. Pensado para que otra página (por ejemplo la del curso) arme su menú de temas.
import { leerBanco, leerTemas, cors } from './_banco.js'

export default async function handler(req, res) {
  cors(res)
  if (req.method === 'OPTIONS') return res.status(204).end()
  if (req.method !== 'GET') return res.status(405).json({ error: 'Método no permitido' })
  const banco = await leerBanco()
  const cuenta = new Map()
  for (const p of banco) {
    if (p.subtema_id) cuenta.set(p.subtema_id, (cuenta.get(p.subtema_id) ?? 0) + 1)
    for (const e of p.etiquetas ?? []) if (e.startsWith('tema:')) cuenta.set(e.slice(5), (cuenta.get(e.slice(5)) ?? 0) + 1)
  }
  const temas = leerTemas().filter(t => !req.query.prueba || t.prueba === req.query.prueba).map(t => ({
    id: t.id, prueba: t.prueba, nombre: t.nombre, componente: t.componente ?? null,
    preguntas: t.subtemas.reduce((a, s) => a + (banco.filter(p => p.subtema_id === s.id).length), 0),
    subtemas: t.subtemas.map(s => ({ id: s.id, nombre: s.nombre, descripcion: s.descripcion_corta ?? null, preguntas: cuenta.get(s.id) ?? 0 })),
  }))
  const pruebas = [...new Set(temas.map(t => t.prueba))].map(id => ({ id, temas: temas.filter(t => t.prueba === id) }))
  return res.status(200).json({ pruebas, total_preguntas: banco.length })
}
