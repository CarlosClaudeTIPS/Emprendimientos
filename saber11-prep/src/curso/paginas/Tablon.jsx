// PANTALLA 4: TABLON del director de grupo (solo lectura para estudiantes y acudientes).
import { useEffect, useState } from 'react'
import { datos } from '../lib/datos.js'
import { useSesion } from '../lib/sesion.jsx'
const CURSO_DEMO = '00000000-0000-0000-0000-000000000003'
export default function Tablon() {
  const { sesion } = useSesion()
  const [avisos, setAvisos] = useState(null)
  useEffect(() => { datos.listarAvisos(sesion?.curso_id ?? CURSO_DEMO).then(setAvisos).catch(() => setAvisos([])) }, [sesion])
  if (avisos === null) return <p className="text-center text-sm text-slate-400">Cargando…</p>
  if (!avisos.length) return <p className="card text-center text-sm text-slate-500">El director de grupo no ha publicado avisos.</p>
  return (
    <ul className="space-y-2">
      {avisos.map(a => (
        <li key={a.id} className={`card ${a.fijado ? 'border-amber-300 bg-amber-50' : ''}`}>
          <p className="font-bold">{a.fijado && '📌 '}{a.titulo}</p>
          {a.cuerpo && <p className="mt-1 whitespace-pre-wrap text-sm text-slate-700">{a.cuerpo}</p>}
          <p className="mt-1 text-xs text-slate-400">{new Date(a.creado_en).toLocaleDateString('es-CO', { day: 'numeric', month: 'long' })}</p>
        </li>
      ))}
    </ul>
  )
}
