// Función de servidor (Vercel) — eliminar una cuenta de la nube.
// POST /api/eliminar-usuario  { usuario_id }
// Cabecera: Authorization: Bearer <access_token del docente o admin>
//
// Borrar la cuenta de Supabase Auth requiere la SERVICE_ROLE_KEY (solo en el
// servidor). Al borrar el usuario de Auth, el perfil se borra en cascada y con
// él sus intentos y sesiones (ver schema.sql). Un docente solo puede eliminar
// estudiantes de sus propios grupos o solicitudes rechazadas; el admin, a
// cualquiera menos a sí mismo.

import { createClient } from '@supabase/supabase-js'

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Método no permitido' })
  const url = process.env.VITE_SUPABASE_URL
  const service = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !service) return res.status(500).json({ error: 'Falta SUPABASE_SERVICE_ROLE_KEY en las variables de entorno de Vercel' })

  const token = (req.headers.authorization || '').replace('Bearer ', '')
  if (!token) return res.status(401).json({ error: 'Falta el token' })

  const admin = createClient(url, service, { auth: { persistSession: false } })
  const { data: quien, error: errTok } = await admin.auth.getUser(token)
  if (errTok || !quien?.user) return res.status(401).json({ error: 'Token inválido' })

  const { data: perfil } = await admin.from('perfiles').select('rol').eq('id', quien.user.id).single()
  if (!perfil || !['docente', 'admin'].includes(perfil.rol)) return res.status(403).json({ error: 'Solo docentes o administradores' })

  const { usuario_id } = req.body ?? {}
  if (!usuario_id) return res.status(400).json({ error: 'Falta usuario_id' })
  if (usuario_id === quien.user.id) return res.status(400).json({ error: 'No puedes eliminar tu propia cuenta' })

  const { data: objetivo } = await admin.from('perfiles').select('id, rol, grupo_id, estado, nombre').eq('id', usuario_id).single()
  if (perfil.rol !== 'admin') {
    if (!objetivo || objetivo.rol !== 'estudiante') return res.status(403).json({ error: 'Un docente solo puede eliminar estudiantes' })
    const { data: grupo } = objetivo.grupo_id ? await admin.from('grupos').select('docente_id').eq('id', objetivo.grupo_id).single() : { data: null }
    const esSuyo = grupo && grupo.docente_id === quien.user.id
    if (!esSuyo && objetivo.estado !== 'rechazado' && objetivo.estado !== 'pendiente') return res.status(403).json({ error: 'El estudiante no está en un grupo tuyo' })
  }

  // Primero los datos (por si el perfil no tiene cascada en una base antigua), luego la cuenta.
  await admin.from('intentos').delete().eq('estudiante_id', usuario_id)
  await admin.from('sesiones').delete().eq('estudiante_id', usuario_id)
  await admin.from('perfiles').delete().eq('id', usuario_id)
  const { error } = await admin.auth.admin.deleteUser(usuario_id)
  if (error && !/not found/i.test(error.message)) return res.status(500).json({ error: error.message })
  return res.status(200).json({ ok: true, nombre: objetivo?.nombre ?? null })
}
