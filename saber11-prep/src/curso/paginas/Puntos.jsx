// PANTALLAS 5 y 6: puntos positivos, tabla de posiciones (solo Top N + mi puesto) y meta colectiva.
import { useEffect, useState } from 'react'
import { datos } from '../lib/datos.js'
import { useSesion } from '../lib/sesion.jsx'
import { textoMiPuesto, metaColectiva, INSIGNIAS } from '../lib/ranking.js'

const CURSO_DEMO = '00000000-0000-0000-0000-000000000003'
const MEDALLA = ['🥇', '🥈', '🥉']

export default function Puntos() {
  const { sesion } = useSesion()
  const cursoId = sesion?.curso_id ?? CURSO_DEMO
  const [tabla, setTabla] = useState(null)
  const [puntos, setPuntos] = useState([])
  const [insignias, setInsignias] = useState([])
  const [nuevas, setNuevas] = useState([])
  const [acciones, setAcciones] = useState([])
  const [error, setError] = useState('')

  useEffect(() => {
    (async () => {
      try {
        const soyEst = sesion?.rol === 'estudiante'
        if (soyEst) { const n = await datos.revisarInsignias(sesion.token); if (n.length) setNuevas(n) }
        const [t, a] = await Promise.all([datos.tablaPosiciones(cursoId, soyEst ? sesion.token : null), datos.listarAcciones(cursoId)])
        setTabla(t); setAcciones(a.filter(x => x.visible && x.activa))
        if (soyEst) { setPuntos(await datos.misPuntos(sesion.persona_id)); setInsignias(await datos.misInsignias(sesion.persona_id)) }
      } catch (e) { setError(e.message) }
    })()
  }, [sesion, cursoId])

  if (error) return <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>
  if (!tabla) return <p className="text-center text-sm text-slate-400">Cargando…</p>
  const meta = metaColectiva(tabla.totalCurso, tabla.meta)
  const total = puntos.reduce((a, p) => a + p.valor, 0)

  return (
    <div className="space-y-4">
      {nuevas.length > 0 && (
        <div className="rounded-2xl bg-amber-50 border border-amber-200 p-4 text-center">
          <p className="text-sm font-bold text-amber-900">¡Nueva insignia!</p>
          {nuevas.map(c => <p key={c} className="text-lg">{INSIGNIAS[c]?.emoji} {INSIGNIAS[c]?.nombre}</p>)}
        </div>
      )}

      {/* Meta colectiva */}
      <div className="card">
        <div className="flex items-baseline justify-between"><h2 className="font-bold">Meta del curso</h2><span className="text-sm text-slate-500">{tabla.totalCurso} / {meta.meta}</span></div>
        <div className="mt-2 h-4 w-full overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-gradient-to-r from-brand-blue to-emerald-500 transition-all" style={{ width: `${meta.pct}%` }} /></div>
        <p className="mt-1 text-xs text-slate-600">{meta.cumplida ? '🎉 ¡Meta cumplida entre todos!' : meta.meta ? `Entre todo el salón faltan ${meta.faltan} puntos. Es grupal: cada punto de cualquiera suma.` : 'El docente aún no ha fijado la meta.'}</p>
      </div>

      {/* Tabla de posiciones */}
      <div className="card">
        <h2 className="font-bold">Tabla de posiciones</h2>
        <ol className="mt-2 space-y-1">
          {tabla.top.map((t, i) => (
            <li key={t.estudiante_id} className={`flex items-center gap-2 rounded-xl px-3 py-2 ${t.estudiante_id === sesion?.persona_id ? 'bg-blue-50' : 'bg-slate-50'}`}>
              <span className="w-7 text-lg">{MEDALLA[t.puesto - 1] ?? `${t.puesto}.`}</span>
              <span className="flex-1 font-semibold">{t.nombre}</span>
              <span className="font-bold text-brand-blue">{t.total}</span>
            </li>
          ))}
          {tabla.top.length === 0 && <li className="text-sm text-slate-500">Todavía nadie tiene puntos.</li>}
        </ol>
        {tabla.mio ? <p className="mt-3 rounded-xl bg-brand-blue px-3 py-2 text-center text-sm font-semibold text-[#fff]">{textoMiPuesto(tabla.mio)}</p>
          : <p className="mt-3 text-center text-xs text-slate-500">Entra para ver tu puesto.</p>}
      </div>

      {/* Mis puntos */}
      {sesion?.rol === 'estudiante' && (
        <div className="card">
          <div className="flex items-baseline justify-between"><h2 className="font-bold">Mis puntos</h2><span className="text-2xl font-black text-brand-blue">{total}</span></div>
          {puntos.length === 0 ? <p className="mt-1 text-sm text-slate-500">Aún no tienes. Avisa una tarea o acierta el mini-quiz.</p>
            : <ul className="mt-2 space-y-1 text-sm">{puntos.map(p => <li key={p.id} className="flex gap-2"><b className="text-emerald-700">+{p.valor}</b><span>{p.motivo}, {new Date(p.fecha).toLocaleDateString('es-CO', { day: 'numeric', month: 'long' })}</span></li>)}</ul>}
        </div>
      )}

      {/* Insignias */}
      {sesion?.rol === 'estudiante' && (
        <div className="card">
          <h2 className="font-bold">Mis insignias</h2>
          <ul className="mt-2 grid grid-cols-2 gap-2">
            {Object.entries(INSIGNIAS).map(([clave, i]) => {
              const tiene = insignias.some(x => x.clave === clave)
              return <li key={clave} className={`rounded-xl border p-2 text-xs ${tiene ? 'border-amber-300 bg-amber-50' : 'border-slate-100 opacity-50'}`}><p className="text-xl">{i.emoji}</p><p className="font-semibold">{i.nombre}</p><p className="text-slate-500">{i.desc}</p></li>
            })}
          </ul>
        </div>
      )}

      {/* Como ganar puntos */}
      <div className="card">
        <h2 className="font-bold">¿Cómo gano puntos?</h2>
        <ul className="mt-2 space-y-1 text-sm text-slate-700">
          {acciones.map(a => <li key={a.id} className="flex justify-between"><span>{a.nombre}</span><b>+{a.valor}</b></li>)}
        </ul>
        <p className="mt-2 text-xs text-slate-500">Nunca se restan puntos. Hay un tope semanal.</p>
      </div>
    </div>
  )
}
