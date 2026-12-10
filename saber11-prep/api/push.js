// Envia notificaciones push. Corre en Vercel (Node). Necesita:
//   VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT (mailto:...),
//   VITE_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY (lee suscripciones saltando RLS), CRON_SECRET.
// Rutas:
//   POST /api/push            body {curso_id, titulo, cuerpo}  -> "tarea nueva" (lo llama la app al publicar)
//   GET  /api/push?resumen=1  (cron de Vercel, 4:00 pm y 7:00 pm Bogota) -> "Para manana: ..."
import * as webpush from 'web-push'   // web-push es CommonJS: en Node ESM no tiene export default
import { createClient } from '@supabase/supabase-js'

// Tablas de Mi curso: esquema "curso" del proyecto Supabase del ICFES.
const sb = () => createClient(process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_KEY, { db: { schema: 'curso' }, auth: { persistSession: false } })

function textoResumen(tareas) {
  if (!tareas.length) return null
  const partes = tareas.map(t => `${t.descripcion.replace(/\.$/, '')} de ${t.materia}`)
  return 'Para mañana: ' + (partes.length === 1 ? partes[0] : partes.slice(0, -1).join(', ') + ' y ' + partes.at(-1))
}

async function enviar(db, cursoId, payload) {
  const { data: subs } = await db.from('suscripciones_push').select('endpoint,claves').eq('curso_id', cursoId)
  let ok = 0
  for (const s of subs ?? []) {
    try { await webpush.sendNotification({ endpoint: s.endpoint, keys: s.claves }, JSON.stringify(payload)); ok++ }
    catch (e) { if (e.statusCode === 404 || e.statusCode === 410) await db.from('suscripciones_push').delete().eq('endpoint', s.endpoint) }
  }
  return ok
}

export default async function handler(req, res) {
  webpush.setVapidDetails(process.env.VAPID_SUBJECT || 'mailto:docente@example.com', process.env.VAPID_PUBLIC_KEY, process.env.VAPID_PRIVATE_KEY)
  const db = sb()

  if (req.method === 'GET' && req.query.resumen) {
    if (process.env.CRON_SECRET && req.headers.authorization !== `Bearer ${process.env.CRON_SECRET}`) return res.status(401).end()
    // "manana" en hora de Bogota (UTC-5)
    const ahora = new Date(Date.now() - 5 * 3600 * 1000); ahora.setUTCDate(ahora.getUTCDate() + 1)
    const manana = ahora.toISOString().slice(0, 10)
    const { data: tareas } = await db.from('tareas').select('curso_id,descripcion,materias(nombre)').eq('fecha_entrega', manana).eq('eliminada', false)
    const porCurso = {}
    for (const t of tareas ?? []) (porCurso[t.curso_id] ??= []).push({ descripcion: t.descripcion, materia: t.materias?.nombre ?? '' })
    let total = 0
    for (const [cursoId, lista] of Object.entries(porCurso)) {
      total += await enviar(db, cursoId, { titulo: 'Mi Curso', cuerpo: textoResumen(lista), url: '/icfes/#/curso?s=tareas', tag: 'resumen' })
    }
    return res.json({ ok: true, enviadas: total, manana })
  }

  if (req.method === 'POST') {
    const { curso_id, titulo, cuerpo } = req.body ?? {}
    if (!curso_id || !titulo) return res.status(400).json({ error: 'faltan datos' })
    const n = await enviar(db, curso_id, { titulo: String(titulo).slice(0, 80), cuerpo: String(cuerpo ?? '').slice(0, 160), url: '/icfes/#/curso?s=tareas', tag: 'tarea-nueva' })
    return res.json({ ok: true, enviadas: n })
  }
  res.status(405).end()
}
