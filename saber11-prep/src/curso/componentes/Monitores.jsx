import { useEffect, useState } from 'react'
import { datos } from '../lib/datos.js'
import { lunesDe } from '../lib/tareas.js'

// El docente designa 3 monitores por semana (el panel completo llega en la fase 3).
export default function Monitores({ sesion }) {
  const [estudiantes, setEstudiantes] = useState([])
  const [sel, setSel] = useState([])
  const [msg, setMsg] = useState('')
  const semana = lunesDe()
  useEffect(() => {
    datos.listarEstudiantes(sesion.curso_id).then(setEstudiantes)
    datos.listarMonitores(sesion.curso_id, semana).then(m => setSel(m.map(x => x.estudiante_id)))
  }, [sesion, semana])
  const toggle = (id) => setSel(s => s.includes(id) ? s.filter(x => x !== id) : s.length < 3 ? [...s, id] : s)
  async function guardar() {
    try { await datos.designarMonitores(sesion.token, sesion.curso_id, sel); setMsg('Monitores guardados.') } catch (e) { setMsg(e.message) }
    setTimeout(() => setMsg(''), 3000)
  }
  return (
    <div className="card">
      <h3 className="font-bold">Monitores de la semana</h3>
      <p className="text-xs text-slate-500">Semana del {semana}. Elige hasta 3; su confirmación de tareas vale doble.</p>
      <ul className="mt-2 max-h-56 overflow-y-auto divide-y divide-slate-100">
        {estudiantes.map(e => (
          <li key={e.id}><label className="flex items-center gap-2 py-2 text-sm"><input type="checkbox" checked={sel.includes(e.id)} onChange={() => toggle(e.id)} />{e.nombre}</label></li>
        ))}
      </ul>
      <button className="btn-primary mt-2 w-full" onClick={guardar}>Guardar monitores ({sel.length}/3)</button>
      {msg && <p className="mt-2 text-sm text-slate-600">{msg}</p>}
    </div>
  )
}
