// PANTALLA 3: CALENDARIO unificado de tareas, quices, evaluaciones y entregas.
import { useCallback, useEffect, useState } from 'react'
import { datos } from '../lib/datos.js'
import { useSesion } from '../lib/sesion.jsx'
import { calendarioUnificado, fechaBonita, TIPOS_EVAL } from '../lib/clase.js'
import { hoyISO, diasRestantes, textoCuentaRegresiva } from '../lib/tareas.js'

const CURSO_DEMO = '00000000-0000-0000-0000-000000000003'
const COLOR = { tarea: 'bg-blue-100 text-blue-800', quiz: 'bg-amber-100 text-amber-900', evaluacion: 'bg-red-100 text-red-800', entrega: 'bg-emerald-100 text-emerald-800', otro: 'bg-slate-100 text-slate-700' }

export default function Calendario() {
  const { sesion } = useSesion()
  const cursoId = sesion?.curso_id ?? CURSO_DEMO
  const [dias, setDias] = useState(null)
  const [materias, setMaterias] = useState([])
  const [verForm, setVerForm] = useState(false)
  const [error, setError] = useState('')
  const cargar = useCallback(async () => {
    try {
      const [t, e, m] = await Promise.all([datos.listarTareas(cursoId), datos.listarEvaluaciones(cursoId), datos.listarMaterias(cursoId)])
      setMaterias(m); setDias(calendarioUnificado(t, e, id => m.find(x => x.id === id)?.nombre ?? '—'))
    } catch (err) { setError(err.message) }
  }, [cursoId])
  useEffect(() => { cargar() }, [cargar])
  const puedePublicar = sesion && sesion.rol !== 'acudiente'
  const votar = async (e, valor) => { try { await datos.votarEvaluacion(sesion.token, e.id, valor); cargar() } catch (err) { setError(err.message) } }

  return (
    <div className="space-y-3">
      <p className="text-sm text-slate-600">Todo lo que viene, día por día. Si se te juntan varias cosas el mismo día, lo verás marcado.</p>
      {error && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {puedePublicar && <button className="btn-primary w-full" onClick={() => setVerForm(true)}>+ Agregar quiz, evaluación o entrega</button>}
      {dias === null ? <p className="text-center text-sm text-slate-400">Cargando…</p>
        : dias.length === 0 ? <p className="card text-center text-sm text-slate-500">Nada programado por ahora.</p>
        : dias.map(d => (
          <div key={d.fecha} className={`card ${d.choque ? 'border-red-300' : ''}`}>
            <div className="flex items-center justify-between">
              <p className="font-bold capitalize">{fechaBonita(d.fecha)}</p>
              <span className="text-xs text-slate-500">{textoCuentaRegresiva(diasRestantes(d.fecha))}</span>
            </div>
            {d.choque && <p className="mt-1 text-xs font-semibold text-red-700">⚠ Se te juntan {d.items.length} cosas este día: organiza el tiempo.</p>}
            <ul className="mt-2 space-y-1.5">
              {d.items.map(i => {
                const miVoto = sesion?.rol === 'estudiante' && i.raw ? i.raw.votos.find(v => v.estudiante_id === sesion.persona_id)?.valor : null
                const esMia = i.raw && i.raw.publicada_por === sesion?.persona_id
                return <li key={i.id} className="text-sm">
                  <div className="flex items-start gap-2">
                    <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold ${COLOR[i.tipo] ?? COLOR.otro}`}>{i.tipo === 'tarea' ? 'Tarea' : TIPOS_EVAL[i.tipo]}</span>
                    <span className="flex-1"><b>{i.materia}:</b> {i.titulo} {i.validada ? <span className="text-emerald-700">✓</span> : <span className="text-slate-400 text-xs">(por confirmar)</span>}</span>
                  </div>
                  {i.raw && sesion?.rol === 'estudiante' && !esMia && !i.validada && (
                    <div className="mt-1 flex gap-2 text-xs">
                      <button className={`rounded-lg px-2 py-1 ${miVoto === 'confirmo' ? 'bg-emerald-600 text-[#fff]' : 'bg-emerald-50 text-emerald-800'}`} onClick={() => votar(i.raw, 'confirmo')}>👍 Confirmo</button>
                      <button className={`rounded-lg px-2 py-1 ${miVoto === 'no_es_cierto' ? 'bg-red-600 text-[#fff]' : 'bg-red-50 text-red-800'}`} onClick={() => votar(i.raw, 'no_es_cierto')}>No es cierto</button>
                    </div>
                  )}
                  {i.raw && sesion?.rol === 'docente' && <button className="text-xs text-red-600 underline" onClick={() => confirm('¿Eliminar?') && datos.eliminarEvaluacion(sesion.token, i.raw.id).then(cargar)}>Eliminar</button>}
                </li>
              })}
            </ul>
          </div>
        ))}
      {verForm && <FormEval materias={materias} sesion={sesion} onCerrar={() => setVerForm(false)} onOk={() => { setVerForm(false); cargar() }} />}
    </div>
  )
}

function FormEval({ materias, sesion, onCerrar, onOk }) {
  const [e, setE] = useState({ materia_id: '', tipo: 'quiz', titulo: '', fecha: '' })
  const [error, setError] = useState('')
  const enviar = async (ev) => {
    ev.preventDefault()
    if (!e.materia_id || !e.titulo.trim() || !e.fecha) return setError('Completa materia, título y fecha.')
    try { await datos.publicarEvaluacion(sesion.token, e); onOk() } catch (err) { setError(err.message) }
  }
  return (
    <div className="fixed inset-0 z-40 flex items-end bg-black/40" onClick={onCerrar}>
      <form onSubmit={enviar} className="w-full rounded-t-2xl bg-dark-800 p-5 space-y-3" onClick={x => x.stopPropagation()}>
        <h3 className="text-lg font-bold">Agregar al calendario</h3>
        <select className="input" value={e.tipo} onChange={x => setE({ ...e, tipo: x.target.value })}>{Object.entries(TIPOS_EVAL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        <select className="input" value={e.materia_id} onChange={x => setE({ ...e, materia_id: x.target.value })}><option value="">Materia</option>{materias.map(m => <option key={m.id} value={m.id}>{m.nombre}</option>)}</select>
        <input className="input" placeholder="¿De qué es? (ej: parcial de movimiento)" value={e.titulo} onChange={x => setE({ ...e, titulo: x.target.value })} maxLength={100} />
        <input className="input" type="date" min={hoyISO()} value={e.fecha} onChange={x => setE({ ...e, fecha: x.target.value })} />
        {sesion.rol === 'estudiante' && <p className="text-xs text-slate-500">Tus compañeros la confirman igual que una tarea (3 confirmaciones).</p>}
        {error && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        <div className="grid grid-cols-2 gap-2"><button type="button" className="btn-secondary" onClick={onCerrar}>Cancelar</button><button className="btn-primary">Publicar</button></div>
      </form>
    </div>
  )
}
