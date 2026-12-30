import { useEffect, useState } from 'react'
import { db } from '../../lib/db'
import { listarCiclos, guardarCiclo, estadoCiclo, programa, formatoFecha, FECHAS_REFERENCIA } from '../../lib/ciclo'
import { borrarDatosDemo } from '../../lib/demo'
import { NUBE_DISPONIBLE } from '../../lib/supabase'
import { Titulo, Badge, Metrica } from '../ui'
import Usuarios from './Usuarios'

// ─── Administración ──────────────────────────────────────────────────────────
// Usuarios, ciclos (fechas del examen), taxonomía (tipos de error), estructura
// del examen, programa, reglas, estadísticas generales, respaldo.

export default function Admin({ usuario }) {
  const [pestana, setPestana] = useState('ciclos')
  return (
    <div className="space-y-4">
      <Titulo sub={NUBE_DISPONIBLE ? 'Conectado a Supabase' : 'Modo local: los datos viven en este navegador'}>Administración</Titulo>
      <div className="flex gap-1.5 overflow-x-auto -mx-4 px-4 pb-1">
        {[['ciclos', 'Ciclos'], ['usuarios', 'Usuarios'], ['datos', 'Datos']].map(([k, n]) => (
          <button key={k} onClick={() => setPestana(k)} className={`badge shrink-0 border px-3 py-1 ${pestana === k ? 'border-brand-blue text-white' : 'border-dark-600 text-gray-400'}`}>{n}</button>
        ))}
      </div>
      <p className="text-xs text-gray-500">La estructura del examen, la taxonomía y las reglas de recomendación viven en el código del proyecto (GitHub) y se actualizan desde allí.</p>
      {pestana === 'ciclos' && <Ciclos />}
      {pestana === 'usuarios' && <Usuarios admin={usuario} />}
      {pestana === 'datos' && <Datos />}
    </div>
  )
}

function Ciclos() {
  const [ciclos, setCiclos] = useState([])
  const [prog, setProg] = useState(null)
  const cargar = async () => { setCiclos(await listarCiclos()); setProg(await programa()) }
  useEffect(() => { cargar() }, [])
  const editar = async (c, cambios) => { await guardarCiclo({ ...c, ...cambios }); cargar() }
  const activar = async (id) => { for (const c of ciclos) await guardarCiclo({ ...c, activo: c.id === id }); cargar() }
  const nuevo = async () => {
    const anio = new Date().getFullYear() + 1
    await guardarCiclo({ id: `saber11-X-${Date.now().toString(36)}`, nombre: `Nuevo ciclo ${anio}`, calendario: 'A', anio, fecha_inicio: `${anio}-02-01`, fecha_examen: `${anio}-08-01`, fecha_provisional: true, semanas: 24, activo: false })
    cargar()
  }
  return (
    <div className="space-y-3">
      <p className="text-xs text-gray-400">Referencias oficiales: {FECHAS_REFERENCIA.filter(f => f.oficial).map(f => `${f.calendario} ${f.anio} = ${formatoFecha(f.fecha)}`).join(' · ')}. Las de 2027 son provisionales hasta que el ICFES publique el cronograma (icfes.gov.co).</p>
      {ciclos.map(c => {
        const e = prog ? estadoCiclo(c, prog) : null
        return (
          <div key={c.id} className={`card space-y-2 ${c.activo ? 'border-brand-blue' : ''}`}>
            <div className="flex items-center justify-between gap-2">
              <input className="input font-medium" value={c.nombre} onChange={ev => editar(c, { nombre: ev.target.value })} />
              {c.activo ? <Badge tono="azul">activo</Badge> : <button className="btn-ghost text-xs" onClick={() => activar(c.id)}>Activar</button>}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div><label className="label">Inicio del ciclo</label><input className="input" type="date" value={c.fecha_inicio} onChange={ev => editar(c, { fecha_inicio: ev.target.value })} /></div>
              <div><label className="label">Fecha del examen</label><input className="input" type="date" value={c.fecha_examen} onChange={ev => editar(c, { fecha_examen: ev.target.value })} /></div>
              <div><label className="label">Calendario</label><select className="input" value={c.calendario} onChange={ev => editar(c, { calendario: ev.target.value })}><option value="B">B (primer semestre)</option><option value="A">A (segundo semestre)</option></select></div>
              <div><label className="label">Fecha</label><select className="input" value={c.fecha_provisional ? 'prov' : 'ofi'} onChange={ev => editar(c, { fecha_provisional: ev.target.value === 'prov' })}><option value="prov">Provisional</option><option value="ofi">Oficial (verificada en ICFES)</option></select></div>
            </div>
            <div>
              <label className="label">Pausas (vacaciones): una por línea, "AAAA-MM-DD a AAAA-MM-DD · nombre"</label>
              <textarea className="input font-mono text-xs" rows="2" defaultValue={(c.pausas ?? []).map(p => `${p.inicio} a ${p.fin} · ${p.nombre ?? ''}`).join('\n')}
                onBlur={ev => editar(c, { pausas: parsearPausas(ev.target.value) })} placeholder="2026-12-18 a 2027-01-10 · Vacaciones" />
            </div>
            {e && <p className="text-xs text-gray-400">{e.semanasTotales} semanas efectivas ({e.semanas.filter(s => s.pausa).length} en pausa) · hoy: semana {e.semanaActual}{e.enPausa ? ` (en pausa: ${e.pausaActual})` : ''} · {e.diasRestantes} días al examen · fase: {e.fase?.nombre ?? '—'}</p>}
          </div>
        )
      })}
      <button className="btn-secondary w-full" onClick={nuevo}>Nuevo ciclo</button>
    </div>
  )
}

function parsearPausas(texto) {
  return texto.split(/\r?\n/).map(l => l.trim()).filter(Boolean).map(l => {
    const m = l.match(/(\d{4}-\d{2}-\d{2})\s*a\s*(\d{4}-\d{2}-\d{2})\s*(?:·\s*(.*))?$/)
    return m ? { inicio: m[1], fin: m[2], nombre: (m[3] ?? 'Pausa').trim() || 'Pausa' } : null
  }).filter(Boolean)
}

function Datos() {
  const [stats, setStats] = useState(null)
  const cargar = async () => setStats({
    preguntas: await db.preguntas.count(), aprobadas: await db.preguntas.where('estado').equals('aprobada').count(), usuarios: await db.usuarios.count(),
    estudiantes: await db.usuarios.where('rol').equals('estudiante').count(), grupos: await db.grupos.count(), intentos: await db.intentos.count(), sesiones: await db.sesiones.count(), recursos: await db.recursos.count(), pendientes: await db.cola.count(),
  })
  useEffect(() => { cargar() }, [])
  const exportar = async () => {
    const respaldo = {}
    for (const t of ['preguntas', 'intentos', 'usuarios', 'grupos', 'asignaciones', 'sesiones', 'recursos', 'ciclos', 'config']) respaldo[t] = await db[t].toArray()
    const blob = new Blob([JSON.stringify(respaldo)], { type: 'application/json' })
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `saber11-respaldo-${new Date().toISOString().slice(0, 10)}.json`; a.click()
  }
  const importar = async (archivo) => {
    if (!confirm('Se fusionarán los datos del respaldo con los actuales (los registros con el mismo id se reemplazan). ¿Continuar?')) return
    const r = JSON.parse(await archivo.text())
    for (const [t, filas] of Object.entries(r)) if (db[t] && Array.isArray(filas)) await db[t].bulkPut(filas)
    alert('Respaldo importado'); cargar()
  }
  if (!stats) return null
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-3 gap-2">
        <Metrica etiqueta="Preguntas" valor={`${stats.aprobadas}/${stats.preguntas}`} />
        <Metrica etiqueta="Estudiantes" valor={stats.estudiantes} />
        <Metrica etiqueta="Grupos" valor={stats.grupos} />
        <Metrica etiqueta="Respuestas" valor={stats.intentos} />
        <Metrica etiqueta="Pruebas" valor={stats.sesiones} />
        <Metrica etiqueta="Recursos" valor={stats.recursos} />
      </div>
      <div className="card space-y-2">
        <p className="font-medium">Respaldo</p>
        <div className="flex gap-2">
          <button className="btn-secondary flex-1" onClick={exportar}>Exportar todo (JSON)</button>
          <label className="btn-secondary flex-1 cursor-pointer">Importar respaldo<input type="file" accept=".json" className="hidden" onChange={e => e.target.files[0] && importar(e.target.files[0])} /></label>
        </div>
        <p className="text-xs text-gray-500">En modo local, el respaldo es la única copia fuera del navegador. Haz uno después de cada jornada. Pendientes de sincronizar: {stats.pendientes}.</p>
      </div>
      {!NUBE_DISPONIBLE && <button className="btn-ghost w-full text-brand-red" onClick={async () => { if (confirm('¿Borrar usuarios y respuestas de demostración?')) { await borrarDatosDemo(); location.reload() } }}>Borrar datos de demostración</button>}
    </div>
  )
}
