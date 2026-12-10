// Tarjeta "Mi curso" en el inicio del estudiante: lo urgente del curso de un vistazo.
import { useEffect, useState } from 'react'
import { School } from 'lucide-react'
import { ir } from '../lib/nav'
import { useSesion } from './lib/sesion.jsx'
import { datos } from './lib/datos.js'
import { hoyISO, diasRestantes } from './lib/tareas.js'
import { textoMiPuesto } from './lib/ranking.js'

export default function TarjetaInicio({ usuario }) {
  const { sesion } = useSesion()
  const [r, setR] = useState(null)
  useEffect(() => {
    if (!sesion || sesion.rol !== 'estudiante') return
    let vivo = true
    ;(async () => {
      try {
        const [tareas, evals, tabla] = await Promise.all([datos.listarTareas(sesion.curso_id), datos.listarEvaluaciones(sesion.curso_id), datos.tablaPosiciones(sesion.curso_id, sesion.token)])
        const hoy = hoyISO()
        const manana = tareas.filter(t => diasRestantes(t.fecha_entrega, hoy) === 1).length
        const proximas = tareas.filter(t => diasRestantes(t.fecha_entrega, hoy) >= 0).length
        const ev = evals.filter(e => diasRestantes(e.fecha, hoy) >= 0 && diasRestantes(e.fecha, hoy) <= 7).length
        if (vivo) setR({ manana, proximas, ev, mio: tabla.mio })
      } catch { if (vivo) setR({ manana: 0, proximas: 0, ev: 0, mio: null }) }
    })()
    return () => { vivo = false }
  }, [sesion?.token])
  if (!sesion || sesion.rol !== 'estudiante') return null
  const partes = r ? [
    r.manana ? `${r.manana} ${r.manana === 1 ? 'tarea' : 'tareas'} para mañana` : r.proximas ? `${r.proximas} ${r.proximas === 1 ? 'tarea pendiente' : 'tareas pendientes'}` : 'sin tareas pendientes',
    r.ev ? `${r.ev} ${r.ev === 1 ? 'evaluación' : 'evaluaciones'} esta semana` : null,
    r.mio ? textoMiPuesto(r.mio).replace(/\.$/, '') : null,
  ].filter(Boolean) : ['cargando…']
  return (
    <button onClick={() => ir('curso', { s: 'tareas' })} className="card w-full text-left border-sky-200 bg-sky-50 hover:border-brand-blue">
      <div className="flex items-center gap-2"><School size={18} className="text-brand-blue" /><p className="font-semibold">Mi curso {usuario.curso ?? ''}</p></div>
      <p className="text-sm text-gray-400 mt-1">{partes.join(' · ')}</p>
      <p className="text-xs font-semibold text-brand-blue mt-2">Abrir Mi curso →</p>
    </button>
  )
}
