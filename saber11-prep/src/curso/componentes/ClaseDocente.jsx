// Secciones del panel del docente para la fase 6: dudas anonimas, termometro y acudientes.
import { useCallback, useEffect, useState } from 'react'
import { datos } from '../lib/datos.js'
import { resumenTermometro } from '../lib/clase.js'
import { validarPin } from '../lib/pin.js'

export function DudasDocente({ sesion, cursoId, materias, accion }) {
  const [dudas, setDudas] = useState([])
  const [resp, setResp] = useState({})
  const cargar = useCallback(() => datos.listarDudas(cursoId).then(setDudas), [cursoId])
  useEffect(() => { cargar() }, [cargar])
  const nm = (id) => materias.find(m => m.id === id)?.nombre
  if (!dudas.length) return <p className="text-sm text-slate-500">No hay dudas. Recuerda: son anónimas, no se guarda quién preguntó.</p>
  return (
    <ul className="space-y-2 text-sm">
      {dudas.map(d => <li key={d.id} className="rounded-xl border border-dark-600 p-2">
        <p className="font-semibold">{nm(d.materia_id) ? <span className="text-xs text-brand-blue">{nm(d.materia_id)} · </span> : null}{d.texto}</p>
        <textarea className="input mt-1 h-16 py-1.5 text-sm" placeholder="Respuesta escrita (o respóndela en clase)" value={resp[d.id] ?? d.respuesta ?? ''} onChange={e => setResp({ ...resp, [d.id]: e.target.value })} />
        <div className="mt-1 flex gap-3 text-xs">
          <button className="underline" onClick={() => accion(() => datos.responderDuda(sesion.token, d.id, resp[d.id] ?? d.respuesta ?? ''), 'Respuesta guardada.').then(cargar)}>Guardar respuesta</button>
          <button className="text-red-600 underline" onClick={() => confirm('¿Eliminar la duda?') && accion(() => datos.eliminarDuda(sesion.token, d.id)).then(cargar)}>Eliminar</button>
        </div>
      </li>)}
    </ul>
  )
}

export function TermometroDocente({ sesion, cursoId, materias, accion }) {
  const [lista, setLista] = useState([])
  const [tema, setTema] = useState(''); const [materia, setMateria] = useState('')
  const cargar = useCallback(() => datos.listarTermometros(cursoId).then(setLista), [cursoId])
  useEffect(() => { cargar() }, [cargar])
  return (
    <div className="space-y-3 text-sm">
      <div className="flex gap-2">
        <select className="input w-32 py-1.5" value={materia} onChange={e => setMateria(e.target.value)}><option value="">Materia</option>{materias.map(m => <option key={m.id} value={m.id}>{m.nombre}</option>)}</select>
        <input className="input flex-1 py-1.5" placeholder="Tema (ej: ecuaciones)" value={tema} onChange={e => setTema(e.target.value)} />
        <button className="btn-primary py-1.5" disabled={!tema.trim()} onClick={() => accion(() => datos.abrirTermometro(sesion.token, cursoId, materia, tema), 'Pregunta abierta.').then(() => { setTema(''); cargar() })}>Abrir</button>
      </div>
      {lista.map(e => { const r = resumenTermometro(e); return <div key={e.id} className={`rounded-xl border p-2 ${e.abierta ? 'border-blue-200' : 'border-dark-600 opacity-80'}`}>
        <div className="flex justify-between"><p className="font-semibold">{e.tema} {e.abierta ? <span className="text-xs text-brand-blue">(abierta)</span> : <span className="text-xs text-slate-400">(cerrada)</span>}</p><span className="text-xs text-slate-500">{r.total} resp.</span></div>
        <div className="mt-1 flex h-3 overflow-hidden rounded-full bg-slate-100"><div className="bg-emerald-500" style={{ width: `${r.claro}%` }} /><div className="bg-amber-400" style={{ width: `${r.mas_o_menos}%` }} /><div className="bg-red-500" style={{ width: `${r.no_claro}%` }} /></div>
        <p className="mt-1 text-xs text-slate-600">😀 {r.claro}% · 😐 {r.mas_o_menos}% · 😕 {r.no_claro}% — {r.lectura}</p>
        {e.abierta && <button className="mt-1 text-xs underline" onClick={() => accion(() => datos.cerrarTermometro(sesion.token, e.id), 'Cerrada.').then(cargar)}>Cerrar</button>}
      </div> })}
    </div>
  )
}

export function AcudientesDocente({ sesion, cursoId, est, accion }) {
  const [lista, setLista] = useState([])
  const [f, setF] = useState({ estudiante_id: '', alias: '', pin: '' })
  const cargar = useCallback(() => datos.listarAcudientes(cursoId).then(setLista), [cursoId])
  useEffect(() => { cargar() }, [cargar])
  const crear = () => {
    const err = validarPin(f.pin); if (err) return accion(() => Promise.reject(new Error(err)))
    accion(() => datos.crearAcudiente(sesion.token, f.estudiante_id, f.alias, f.pin), 'Acudiente creado. Entrégale el PIN en persona.').then(() => { setF({ estudiante_id: '', alias: '', pin: '' }); cargar() })
  }
  return (
    <div className="space-y-3 text-sm">
      <p className="text-xs text-slate-500">El acudiente entra eligiendo el nombre del estudiante y el PIN que tú le des. Solo ve tareas, avisos, calendario y puntos.</p>
      <ul className="divide-y divide-slate-100">{lista.map(a => <li key={a.id} className="py-1.5">{a.alias} <span className="text-slate-400">→ {a.estudiante}</span></li>)}</ul>
      <select className="input py-1.5" value={f.estudiante_id} onChange={e => setF({ ...f, estudiante_id: e.target.value })}><option value="">Estudiante</option>{est.map(e => <option key={e.id} value={e.id}>{e.nombre}</option>)}</select>
      <div className="flex gap-2">
        <input className="input flex-1 py-1.5" placeholder="Alias (ej: Mamá)" value={f.alias} onChange={e => setF({ ...f, alias: e.target.value })} />
        <input className="input w-24 py-1.5 text-center" inputMode="numeric" maxLength={4} placeholder="PIN" value={f.pin} onChange={e => setF({ ...f, pin: e.target.value.replace(/\D/g, '').slice(0, 4) })} />
      </div>
      <button className="btn-primary w-full py-1.5" disabled={!f.estudiante_id || f.pin.length !== 4} onClick={crear}>Crear acudiente</button>
    </div>
  )
}

// Bloques de estudio: que iba a hacer, que hizo, foto y cuantas veces salio de la app.
export function BloquesEstudioDocente({ sesion, cursoId }) {
  const [lista, setLista] = useState([])
  useEffect(() => { datos.listarBloquesEstudio(sesion.token, cursoId).then(setLista).catch(() => setLista([])) }, [sesion.token, cursoId])
  if (!lista.length) return <p className="text-sm text-slate-500">Nadie ha registrado bloques de 25 minutos todavía.</p>
  return (
    <ul className="space-y-2 text-sm">
      {lista.map(b => <li key={b.id} className="rounded-xl border border-dark-600 p-2">
        <p className="font-semibold">{b.nombre} <span className="font-normal text-xs text-slate-500">· {new Date(b.completado_en).toLocaleString('es-CO', { dateStyle: 'short', timeStyle: 'short' })}{b.salidas > 0 && <span className="ml-2 rounded-full bg-amber-100 px-2 text-amber-800">salió de la app {b.salidas} {b.salidas === 1 ? 'vez' : 'veces'}</span>}</span></p>
        <p><span className="text-slate-500">Iba a:</span> {b.plan}</p>
        <p><span className="text-slate-500">Hizo:</span> {b.resultado}</p>
        {b.imagen_url && <a href={b.imagen_url} target="_blank" rel="noreferrer"><img src={b.imagen_url} alt="Foto del cuaderno" className="mt-1 max-h-40 rounded-lg" /></a>}
      </li>)}
    </ul>
  )
}
