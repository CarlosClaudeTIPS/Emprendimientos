// PANTALLA 2: MURO DE TAREAS. Cualquier estudiante publica (3 campos), los demas
// confirman o niegan. 3 confirmaciones validan solas. Punto al primero que avisa el mismo dia.
import { useCallback, useEffect, useMemo, useState } from 'react'
import Calendario from './Calendario.jsx'
import Tablon from './Tablon.jsx'
import { datos, MODO_LOCAL } from '../lib/datos.js'
import { useSesion } from '../lib/sesion.jsx'
import { diasRestantes, textoCuentaRegresiva, evaluarVotos, validarNuevaTarea, separarTareas, lunesDe, hoyISO } from '../lib/tareas.js'

const CURSO_DEMO = '00000000-0000-0000-0000-000000000003'

export default function Tareas() {
  const [vista, setVista] = useState('muro')
  const Pestanas = (
    <div className="grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1 text-sm font-semibold">
      {[['muro', 'Muro'], ['calendario', 'Calendario'], ['tablon', 'Tablón']].map(([k, l]) => <button key={k} className={`rounded-lg py-2 ${vista === k ? 'bg-dark-800 shadow text-brand-blue' : 'text-slate-600'}`} onClick={() => setVista(k)}>{l}</button>)}
    </div>
  )
  if (vista !== 'muro') return <div className="space-y-4">{Pestanas}{vista === 'calendario' ? <Calendario /> : <Tablon />}</div>
  return <div className="space-y-4">{Pestanas}<Muro /></div>
}

function Muro() {
  const { sesion } = useSesion()
  const cursoId = sesion?.curso_id ?? CURSO_DEMO
  const [tareas, setTareas] = useState(null)
  const [materias, setMaterias] = useState([])
  const [monitores, setMonitores] = useState([])
  const [error, setError] = useState('')
  const [aviso, setAviso] = useState('')
  const [verForm, setVerForm] = useState(false)
  const [filtro, setFiltro] = useState('')      // materia_id para historial
  const [verHistorial, setVerHistorial] = useState(false)

  const cargar = useCallback(async () => {
    try {
      const [t, m, mo] = await Promise.all([datos.listarTareas(cursoId), datos.listarMaterias(cursoId), datos.listarMonitores(cursoId, lunesDe())])
      setTareas(t); setMaterias(m); setMonitores(mo)
    } catch (e) { setError(e.message) }
  }, [cursoId])
  useEffect(() => { cargar() }, [cargar])

  const setMon = useMemo(() => new Set(monitores.map(m => m.estudiante_id)), [monitores])
  const nombreMateria = (id) => materias.find(m => m.id === id)?.nombre ?? '—'
  const { pendientes, historial } = useMemo(() => separarTareas(tareas ?? []), [tareas])
  const lista = (verHistorial ? historial : pendientes).filter(t => !filtro || t.materia_id === filtro)

  async function votar(t, valor) {
    setError('')
    try { await datos.votarTarea(sesion.token, t.id, valor); await cargar() } catch (e) { setError(e.message) }
  }
  async function eliminar(t) {
    if (!confirm('¿Eliminar esta tarea del muro?')) return
    try { await datos.eliminarTarea(sesion.token, t.id); await cargar() } catch (e) { setError(e.message) }
  }

  return (
    <div className="space-y-4">
      <div className="card">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold">Muro de tareas</h2>
            <p className="text-sm text-slate-600">Lo que dejaron, ordenado por fecha. Si ves una tarea nueva, avísala primero y ganas un punto.</p>
          </div>
        </div>
        {monitores.length > 0 && (
          <p className="mt-2 text-xs text-slate-500">Monitores de la semana: <b>{monitores.map(m => m.nombre).join(', ')}</b>. Su confirmación vale doble.</p>
        )}
        <div className="mt-3 flex gap-2">
          <button className={`btn flex-1 ${!verHistorial ? 'bg-brand-blue text-[#fff]' : 'bg-slate-100 text-slate-700'}`} onClick={() => setVerHistorial(false)}>Pendientes ({pendientes.length})</button>
          <button className={`btn flex-1 ${verHistorial ? 'bg-brand-blue text-[#fff]' : 'bg-slate-100 text-slate-700'}`} onClick={() => setVerHistorial(true)}>Historial ({historial.length})</button>
        </div>
        <select className="input mt-2 py-2 text-sm" value={filtro} onChange={e => setFiltro(e.target.value)}>
          <option value="">Todas las materias</option>
          {materias.map(m => <option key={m.id} value={m.id}>{m.nombre}</option>)}
        </select>
      </div>

      {error && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {aviso && <p className="rounded-xl bg-emerald-50 p-3 text-sm font-semibold text-emerald-800">{aviso}</p>}

      {sesion ? (
        <button className="btn-primary w-full" onClick={() => setVerForm(true)}>+ Avisar una tarea</button>
      ) : (
        <p className="rounded-xl bg-blue-50 p-3 text-sm text-blue-900">Entra con tu PIN para avisar tareas, confirmarlas y ganar puntos.</p>
      )}

      {tareas === null ? <p className="text-center text-sm text-slate-400">Cargando…</p>
        : lista.length === 0 ? <p className="card text-center text-sm text-slate-500">{verHistorial ? 'Nada en el historial todavía.' : 'No hay tareas pendientes. ¡Qué descanso!'}</p>
        : <ul className="space-y-2">{lista.map(t => <Tarjeta key={t.id} t={t} materia={nombreMateria(t.materia_id)} setMon={setMon} sesion={sesion} onVotar={votar} onEliminar={eliminar} />)}</ul>}

      {verForm && <Formulario materias={materias} existentes={tareas ?? []} sesion={sesion} onCerrar={() => setVerForm(false)}
        onPublicada={(r) => { setVerForm(false); setAviso(r.punto ? '+1 punto: avisaste la tarea primero 🎉' : 'Tarea publicada.'); setTimeout(() => setAviso(''), 5000); cargar() }} />}
    </div>
  )
}

function Tarjeta({ t, materia, setMon, sesion, onVotar, onEliminar }) {
  const dias = diasRestantes(t.fecha_entrega)
  const ev = evaluarVotos(t.votos, setMon)
  const miVoto = sesion?.rol === 'estudiante' ? t.votos.find(v => v.estudiante_id === sesion.persona_id)?.valor : null
  const esMia = sesion?.rol === 'estudiante' && t.publicada_por === sesion.persona_id
  const urg = dias <= 0 ? 'text-red-700 bg-red-50' : dias === 1 ? 'text-amber-800 bg-amber-50' : 'text-slate-600 bg-slate-100'
  return (
    <li className="card">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs font-bold uppercase tracking-wide text-brand-blue">{materia}</p>
          <p className="font-semibold leading-snug">{t.descripcion}</p>
        </div>
        <span className={`shrink-0 rounded-full px-2 py-1 text-xs font-bold ${urg}`}>{textoCuentaRegresiva(dias)}</span>
      </div>
      <p className="mt-1 text-xs text-slate-500">
        Entrega: {new Date(t.fecha_entrega + 'T00:00:00').toLocaleDateString('es-CO', { weekday: 'short', day: 'numeric', month: 'short' })} · Publicada por <b>{t.autor_nombre}</b>
      </p>
      <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
        {t.validada || ev.validada
          ? <span className="rounded-full bg-emerald-100 px-2 py-0.5 font-semibold text-emerald-800">✓ Validada por el curso</span>
          : ev.enDuda
            ? <span className="rounded-full bg-red-100 px-2 py-0.5 font-semibold text-red-800">⚠ En duda: varios dicen que no es cierto</span>
            : <span className="rounded-full bg-slate-100 px-2 py-0.5 text-slate-600">{ev.confirmos} de 3 confirmaciones</span>}
        {ev.niegos > 0 && !ev.enDuda && <span className="text-slate-400">{ev.niegos} dicen que no</span>}
      </div>
      {sesion?.rol === 'estudiante' && !esMia && (
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button className={`btn text-xs ${miVoto === 'confirmo' ? 'bg-emerald-600 text-[#fff]' : 'border border-emerald-200 bg-emerald-50 text-emerald-800'}`} onClick={() => onVotar(t, 'confirmo')}>👍 Confirmo</button>
          <button className={`btn text-xs ${miVoto === 'no_es_cierto' ? 'bg-red-600 text-[#fff]' : 'border border-red-200 bg-red-50 text-red-800'}`} onClick={() => onVotar(t, 'no_es_cierto')}>Eso no es cierto</button>
        </div>
      )}
      {esMia && <p className="mt-2 text-xs text-slate-400">La publicaste tú: tus compañeros la confirman.</p>}
      {sesion?.rol === 'docente' && <button className="mt-2 text-xs text-red-600 underline" onClick={() => onEliminar(t)}>Eliminar (docente)</button>}
    </li>
  )
}

function Formulario({ materias, existentes, sesion, onCerrar, onPublicada }) {
  const [materia, setMateria] = useState('')
  const [desc, setDesc] = useState('')
  const [fecha, setFecha] = useState('')
  const [dejadaHoy, setDejadaHoy] = useState(true)
  const [error, setError] = useState('')
  const [enviando, setEnviando] = useState(false)
  const existe = existentes.find(t => t.materia_id === materia && t.fecha_entrega === fecha && !t.eliminada)

  async function enviar(e) {
    e.preventDefault()
    const err = validarNuevaTarea({ materia_id: materia, descripcion: desc, fecha_entrega: fecha }, existentes)
    if (err) { setError(err); return }
    try {
      setEnviando(true)
      const r = await datos.publicarTarea(sesion.token, { materia_id: materia, descripcion: desc, fecha_entrega: fecha, dejada_hoy: dejadaHoy })
      if (!MODO_LOCAL) fetch('/api/push', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ curso_id: sesion.curso_id, titulo: 'Tarea nueva: ' + (materias.find(m => m.id === materia)?.nombre ?? ''), cuerpo: desc.trim() }) }).catch(() => {})
      onPublicada(r)
    } catch (e2) { setError(e2.message) } finally { setEnviando(false) }
  }

  return (
    <div className="fixed inset-0 z-40 flex items-end bg-black/40" onClick={onCerrar}>
      <form onSubmit={enviar} className="w-full rounded-t-2xl bg-dark-800 p-5 space-y-3" onClick={e => e.stopPropagation()}>
        <h3 className="text-lg font-bold">Avisar una tarea</h3>
        <div>
          <label className="label">Materia</label>
          <select className="input" value={materia} onChange={e => setMateria(e.target.value)}>
            <option value="">Elige la materia</option>
            {materias.map(m => <option key={m.id} value={m.id}>{m.nombre}</option>)}
          </select>
        </div>
        <div>
          <label className="label">¿Qué dejaron?</label>
          <input className="input" value={desc} onChange={e => setDesc(e.target.value)} placeholder="Ej: taller páginas 40 a 42" maxLength={140} />
        </div>
        <div>
          <label className="label">¿Para cuándo?</label>
          <input className="input" type="date" min={hoyISO()} value={fecha} onChange={e => setFecha(e.target.value)} />
        </div>
        {existe && <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">Ya existe: “{existe.descripcion}”. Cierra y confírmala en el muro.</p>}
        {sesion.rol === 'estudiante' && (
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input type="checkbox" checked={dejadaHoy} onChange={e => setDejadaHoy(e.target.checked)} />
            La dejaron hoy <span className="text-xs text-slate-400">(el punto solo cuenta si avisas el mismo día)</span>
          </label>
        )}
        {error && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        <div className="grid grid-cols-2 gap-2">
          <button type="button" className="btn-secondary" onClick={onCerrar}>Cancelar</button>
          <button className="btn-primary" disabled={enviando || !!existe}>{enviando ? 'Publicando…' : 'Publicar'}</button>
        </div>
      </form>
    </div>
  )
}
