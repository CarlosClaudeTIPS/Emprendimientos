// PANTALLA 9: PANEL DEL DOCENTE. Una sola pantalla con secciones plegables, pensada para celular.
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useSesion } from '../lib/sesion.jsx'
import { datos } from '../lib/datos.js'
import { evaluarVotos, lunesDe, hoyISO, separarTareas } from '../lib/tareas.js'
import { importarSED, emparejar, filasCierre, CONFIG_DEFECTO, validarConfig, notaExtra } from '../lib/docente.js'
import { generarXlsx, descargar } from '../lib/xlsx.js'
import Monitores from '../componentes/Monitores.jsx'
import { DudasDocente, TermometroDocente, BloquesEstudioDocente } from '../componentes/ClaseDocente.jsx'

const LS_IMPORT = 'micurso.docente.importadas.v1'   // notas importadas: SOLO en el celular del docente

export default function PanelDocente() {
  const { sesion } = useSesion()
  const cursoId = sesion.curso_id
  const [est, setEst] = useState([])
  const [puntos, setPuntos] = useState([])
  const [materias, setMaterias] = useState([])
  const [tareas, setTareas] = useState([])
  const [acciones, setAcciones] = useState([])
  const [avisos, setAvisos] = useState([])
  const [cfg, setCfg] = useState(null)
  const [monitores, setMonitores] = useState([])
  const [msg, setMsg] = useState('')

  const cargar = useCallback(async () => {
    const [e, p, m, t, a, av, c, mo] = await Promise.all([
      datos.listarEstudiantes(cursoId), datos.puntosPorEstudiante(cursoId), datos.listarMaterias(cursoId), datos.listarTareas(cursoId),
      datos.listarAcciones(cursoId), datos.listarAvisos(cursoId), datos.obtenerConfig(cursoId), datos.listarMonitores(cursoId, lunesDe()),
    ])
    setEst(e); setPuntos(p); setMaterias(m); setTareas(t); setAcciones(a); setAvisos(av); setCfg({ ...CONFIG_DEFECTO, ...c }); setMonitores(mo)
  }, [cursoId])
  useEffect(() => { cargar().catch(e => setMsg(e.message)) }, [cargar])

  const avisar = (texto) => { setMsg(texto); setTimeout(() => setMsg(''), 3500) }
  const accion = async (fn, ok = 'Listo.') => { try { await fn(); await cargar(); avisar(ok) } catch (e) { avisar(e.message) } }
  const props = { sesion, cursoId, est, puntos, materias, tareas, acciones, avisos, cfg, monitores, accion, avisar }

  if (!cfg) return <p className="text-center text-sm text-slate-400">Cargando panel…</p>
  return (
    <div className="space-y-3">
      <div className="card">
        <h2 className="text-lg font-bold">Panel del docente</h2>
        <p className="text-sm text-slate-600">{est.length} estudiantes · {tareas.length} tareas en el muro · {puntos.reduce((a, p) => a + p.total, 0)} puntos repartidos</p>
      </div>
      {msg && <p className="sticky top-14 z-10 rounded-xl bg-slate-900 p-3 text-center text-sm font-semibold text-[#fff] shadow">{msg}</p>}
      <Seccion titulo="Tareas publicadas" abierta><TareasDocente {...props} /></Seccion>
      <Seccion titulo="Puntos por estudiante y participación destacada"><PuntosDocente {...props} /></Seccion>
      <Seccion titulo="Catálogo de acciones que dan punto"><Catalogo {...props} /></Seccion>
      <Seccion titulo="Estudiantes del curso"><Estudiantes {...props} /></Seccion>
      <Seccion titulo="Monitores de la semana"><Monitores sesion={sesion} /></Seccion>
      <Seccion titulo="Avisos del tablón"><Avisos {...props} /></Seccion>
      <Seccion titulo="Dudas anónimas"><DudasDocente {...props} /></Seccion>
      <Seccion titulo="Termómetro de clase"><TermometroDocente {...props} /></Seccion>
      <Seccion titulo="Bloques de estudio (temporizador)"><BloquesEstudioDocente {...props} /></Seccion>
      <Seccion titulo="Materias del grado"><Materias {...props} /></Seccion>
      <Seccion titulo="Configuración"><Configuracion {...props} /></Seccion>
      <Seccion titulo="Importar notas del Sistema de Apoyo Escolar"><Importar {...props} /></Seccion>
      <Seccion titulo="Cerrar periodo (Excel y PDF)"><Cierre {...props} /></Seccion>
    </div>
  )
}

function Seccion({ titulo, abierta, children }) {
  return (
    <details className="card p-0 overflow-hidden" open={abierta}>
      <summary className="cursor-pointer list-none px-4 py-3 font-semibold flex items-center justify-between">{titulo}<span className="text-slate-400">▾</span></summary>
      <div className="border-t border-slate-100 px-4 py-3">{children}</div>
    </details>
  )
}

// ---------- Tareas ----------
function TareasDocente({ sesion, tareas, materias, monitores, accion }) {
  const [edit, setEdit] = useState(null)
  const setMon = useMemo(() => new Set(monitores.map(m => m.estudiante_id)), [monitores])
  const { pendientes } = separarTareas(tareas)
  const nombre = (id) => materias.find(m => m.id === id)?.nombre ?? '—'
  if (!pendientes.length) return <p className="text-sm text-slate-500">No hay tareas pendientes.</p>
  return (
    <ul className="space-y-2">
      {pendientes.map(t => {
        const ev = evaluarVotos(t.votos, setMon)
        return (
          <li key={t.id} className="rounded-xl border border-dark-600 p-3 text-sm">
            {edit?.id === t.id ? (
              <div className="space-y-2">
                <input className="input py-2" value={edit.descripcion} onChange={e => setEdit({ ...edit, descripcion: e.target.value })} />
                <input className="input py-2" type="date" value={edit.fecha_entrega} onChange={e => setEdit({ ...edit, fecha_entrega: e.target.value })} />
                <div className="grid grid-cols-2 gap-2">
                  <button className="btn-secondary py-2" onClick={() => setEdit(null)}>Cancelar</button>
                  <button className="btn-primary py-2" onClick={() => accion(() => datos.editarTarea(sesion.token, t.id, edit), 'Tarea corregida.').then(() => setEdit(null))}>Guardar</button>
                </div>
              </div>
            ) : (
              <>
                <p className="text-xs font-bold uppercase text-brand-blue">{nombre(t.materia_id)} · {t.fecha_entrega}</p>
                <p className="font-semibold">{t.descripcion}</p>
                <p className="text-xs text-slate-500">Por {t.autor_nombre} · {ev.confirmos} confirmo · {ev.niegos} no es cierto {t.validada || ev.validada ? '· ✓ validada' : ev.enDuda ? '· ⚠ en duda' : ''}</p>
                <div className="mt-2 flex gap-3 text-xs">
                  <button className="underline" onClick={() => setEdit({ id: t.id, descripcion: t.descripcion, fecha_entrega: t.fecha_entrega })}>Corregir</button>
                  <button className="text-red-600 underline" onClick={() => confirm('¿Eliminar esta tarea?') && accion(() => datos.eliminarTarea(sesion.token, t.id), 'Tarea eliminada.')}>Eliminar</button>
                </div>
              </>
            )}
          </li>
        )
      })}
    </ul>
  )
}

// ---------- Puntos ----------
function PuntosDocente({ sesion, puntos, cfg, accion }) {
  const [sel, setSel] = useState('')
  const [motivo, setMotivo] = useState('')
  const ordenados = [...puntos].sort((a, b) => b.total - a.total || a.nombre.localeCompare(b.nombre, 'es'))
  return (
    <div className="space-y-3">
      <div className="rounded-xl bg-blue-50 p-3 space-y-2">
        <p className="text-sm font-semibold text-blue-900">Asignar participación destacada</p>
        <select className="input py-2" value={sel} onChange={e => setSel(e.target.value)}>
          <option value="">Elige al estudiante</option>
          {ordenados.map(p => <option key={p.estudiante_id} value={p.estudiante_id}>{p.nombre}</option>)}
        </select>
        <input className="input py-2" placeholder="Motivo (ej: explicó el tema al grupo)" value={motivo} onChange={e => setMotivo(e.target.value)} />
        <button className="btn-primary w-full py-2" disabled={!sel} onClick={() => accion(() => datos.darParticipacion(sesion.token, sel, motivo), 'Punto asignado.').then(() => { setSel(''); setMotivo('') })}>+1 participación</button>
      </div>
      <table className="w-full text-sm">
        <thead><tr className="text-left text-xs uppercase text-slate-500"><th className="py-1">Estudiante</th><th className="text-right">Puntos</th><th className="text-right">Nota extra</th></tr></thead>
        <tbody>{ordenados.map(p => (
          <tr key={p.estudiante_id} className="border-t border-slate-100"><td className="py-1.5">{p.nombre}</td><td className="text-right font-bold">{p.total}</td><td className="text-right text-slate-500">+{notaExtra(p.total, cfg.equivalencia_puntos)}</td></tr>
        ))}</tbody>
      </table>
    </div>
  )
}

// ---------- Catalogo ----------
function Catalogo({ sesion, cursoId, acciones, accion }) {
  const [nueva, setNueva] = useState({ clave: '', nombre: '', valor: 1, visible: true, activa: true })
  const guardar = (a) => accion(() => datos.guardarAccion(sesion.token, cursoId, a), 'Catálogo actualizado.')
  return (
    <div className="space-y-2 text-sm">
      {acciones.map(a => (
        <div key={a.id} className="rounded-xl border border-dark-600 p-2 space-y-1">
          <div className="flex items-center gap-2">
            <input className="input flex-1 py-1.5 text-sm" defaultValue={a.nombre} onBlur={e => e.target.value !== a.nombre && guardar({ ...a, nombre: e.target.value })} />
            <input className="input w-16 py-1.5 text-center text-sm" type="number" min="1" max="5" defaultValue={a.valor} onBlur={e => Number(e.target.value) !== a.valor && guardar({ ...a, valor: Number(e.target.value) || 1 })} />
          </div>
          <div className="flex gap-4 text-xs text-slate-600">
            <label className="flex items-center gap-1"><input type="checkbox" checked={a.visible} onChange={e => guardar({ ...a, visible: e.target.checked })} />visible para estudiantes</label>
            <label className="flex items-center gap-1"><input type="checkbox" checked={a.activa} onChange={e => guardar({ ...a, activa: e.target.checked })} />activa</label>
            <span className="ml-auto text-slate-400">{a.clave}</span>
          </div>
        </div>
      ))}
      <div className="rounded-xl bg-slate-50 p-2 space-y-2">
        <p className="text-xs font-semibold text-slate-600">Nueva acción</p>
        <div className="flex gap-2">
          <input className="input flex-1 py-1.5 text-sm" placeholder="Nombre" value={nueva.nombre} onChange={e => setNueva({ ...nueva, nombre: e.target.value, clave: e.target.value.toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, '_').slice(0, 30) })} />
          <input className="input w-16 py-1.5 text-center text-sm" type="number" min="1" max="5" value={nueva.valor} onChange={e => setNueva({ ...nueva, valor: Number(e.target.value) || 1 })} />
        </div>
        <button className="btn-secondary w-full py-2" disabled={!nueva.nombre.trim()} onClick={() => guardar(nueva).then(() => setNueva({ clave: '', nombre: '', valor: 1, visible: true, activa: true }))}>Agregar</button>
      </div>
    </div>
  )
}

// ---------- Estudiantes ----------
function Estudiantes({ sesion, est, accion }) {
  // Los estudiantes vienen del grupo del ICFES: se inscriben en «Grupos» y entran con su usuario y PIN de siempre.
  return (
    <div className="space-y-3 text-sm">
      <ul className="divide-y divide-slate-100">
        {est.map(e => (
          <li key={e.id} className="flex items-center gap-2 py-1.5">
            <span className="flex-1">{e.nombre}</span>
            <button className="text-xs text-red-600 underline" onClick={() => confirm(`¿Retirar a ${e.nombre} de la lista de Mi curso?`) && accion(() => datos.desactivarEstudiante(sesion.token, e.id), 'Estudiante retirado.')}>Retirar</button>
          </li>
        ))}
      </ul>
      <p className="text-xs text-slate-500">La lista sale del grupo del ICFES. Para inscribir o cambiar el PIN de alguien usa «Grupos»; aquí aparece al abrir Mi curso.</p>
    </div>
  )
}

// ---------- Avisos ----------
function Avisos({ sesion, cursoId, avisos, accion }) {
  const [a, setA] = useState({ titulo: '', cuerpo: '', fijado: false })
  return (
    <div className="space-y-3 text-sm">
      <div className="space-y-2 rounded-xl bg-slate-50 p-2">
        <input className="input py-2" placeholder="Título (ej: Izada de bandera el viernes)" value={a.titulo} onChange={e => setA({ ...a, titulo: e.target.value })} />
        <textarea className="input h-20 py-2" placeholder="Detalle (opcional)" value={a.cuerpo} onChange={e => setA({ ...a, cuerpo: e.target.value })} />
        <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={a.fijado} onChange={e => setA({ ...a, fijado: e.target.checked })} />Fijar arriba (importante)</label>
        <button className="btn-primary w-full py-2" disabled={!a.titulo.trim()} onClick={() => accion(() => datos.publicarAviso(sesion.token, cursoId, a), 'Aviso publicado.').then(() => setA({ titulo: '', cuerpo: '', fijado: false }))}>Publicar aviso</button>
      </div>
      <ul className="space-y-2">
        {avisos.map(av => (
          <li key={av.id} className={`rounded-xl border p-2 ${av.fijado ? 'border-amber-300 bg-amber-50' : 'border-dark-600'}`}>
            <p className="font-semibold">{av.fijado && '📌 '}{av.titulo}</p>
            {av.cuerpo && <p className="text-slate-600 whitespace-pre-wrap">{av.cuerpo}</p>}
            <div className="mt-1 flex gap-3 text-xs">
              <button className="underline" onClick={() => accion(() => datos.fijarAviso(sesion.token, av.id, !av.fijado))}>{av.fijado ? 'Quitar de arriba' : 'Fijar arriba'}</button>
              <button className="text-red-600 underline" onClick={() => confirm('¿Eliminar el aviso?') && accion(() => datos.eliminarAviso(sesion.token, av.id), 'Aviso eliminado.')}>Eliminar</button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  )
}

// ---------- Materias ----------
function Materias({ sesion, cursoId, materias, cfg, accion }) {
  const [nombre, setNombre] = useState('')
  const [grado, setGrado] = useState(cfg.grado ?? 10)
  return (
    <div className="space-y-3 text-sm">
      <ul className="flex flex-wrap gap-2">
        {materias.map(m => <li key={m.id} className="flex items-center gap-1 rounded-full bg-slate-100 px-3 py-1">{m.nombre}<button className="text-slate-400 hover:text-red-600" onClick={() => confirm(`¿Quitar ${m.nombre}?`) && accion(() => datos.eliminarMateria(sesion.token, m.id))}>×</button></li>)}
      </ul>
      <div className="flex gap-2">
        <input className="input flex-1 py-2" placeholder="Nueva materia" value={nombre} onChange={e => setNombre(e.target.value)} />
        <button className="btn-primary py-2" disabled={!nombre.trim()} onClick={() => accion(() => datos.agregarMateria(sesion.token, cursoId, nombre), 'Materia agregada.').then(() => setNombre(''))}>Agregar</button>
      </div>
      <div className="flex items-center gap-2 rounded-xl bg-slate-50 p-2">
        <span className="text-xs text-slate-600">Plantilla de grado</span>
        <select className="input w-20 py-1.5" value={grado} onChange={e => setGrado(Number(e.target.value))}>{[6, 7, 8, 9, 10, 11].map(g => <option key={g} value={g}>{g}°</option>)}</select>
        <button className="btn-secondary flex-1 py-1.5" onClick={() => accion(async () => { const n = await datos.aplicarPlantilla(sesion.token, cursoId, grado); return n }, 'Plantilla aplicada (se agregaron las que faltaban).')}>Aplicar</button>
      </div>
    </div>
  )
}

// ---------- Configuracion ----------
function Configuracion({ sesion, cursoId, cfg, accion }) {
  const [c, setC] = useState(cfg)
  const num = (k, v) => setC({ ...c, [k]: Number(v) })
  const eq = (k, v) => setC({ ...c, equivalencia_puntos: { ...c.equivalencia_puntos, [k]: Number(v) } })
  const Campo = ({ label, children }) => <label className="flex items-center justify-between gap-3 text-sm"><span>{label}</span>{children}</label>
  return (
    <div className="space-y-3">
      <Campo label="Tope semanal de puntos (máx. 5)"><input className="input w-20 py-1.5 text-center" type="number" min="1" max="5" value={c.tope_semanal} onChange={e => num('tope_semanal', e.target.value)} /></Campo>
      <Campo label="Tope semanal de ICFES"><input className="input w-20 py-1.5 text-center" type="number" min="1" max="10" value={c.tope_icfes_semanal} onChange={e => num('tope_icfes_semanal', e.target.value)} /></Campo>
      <Campo label="Tamaño del Top en la tabla"><input className="input w-20 py-1.5 text-center" type="number" min="1" max="10" value={c.top_n_tabla} onChange={e => num('top_n_tabla', e.target.value)} /></Campo>
      <Campo label="Meta colectiva del curso (puntos)"><input className="input w-24 py-1.5 text-center" type="number" min="0" value={c.meta_colectiva} onChange={e => num('meta_colectiva', e.target.value)} /></Campo>
      <div className="rounded-xl bg-slate-50 p-2 space-y-2">
        <p className="text-xs font-semibold text-slate-600">Equivalencia puntos → nota (solo la ves tú)</p>
        <Campo label="Puntos por cada punto de nota extra"><input className="input w-20 py-1.5 text-center" type="number" min="1" value={c.equivalencia_puntos.por_nota} onChange={e => eq('por_nota', e.target.value)} /></Campo>
        <Campo label="Máximo de nota extra"><input className="input w-20 py-1.5 text-center" type="number" min="0" max="10" value={c.equivalencia_puntos.max} onChange={e => eq('max', e.target.value)} /></Campo>
        <p className="text-xs text-slate-500">Ej.: con {c.equivalencia_puntos.por_nota} por punto y máximo {c.equivalencia_puntos.max}, un estudiante con 7 puntos recibe +{notaExtra(7, c.equivalencia_puntos)}.</p>
      </div>
      <p className="text-xs text-slate-500">El tema con puntos dobles está en la sección ICFES.</p>
      <button className="btn-primary w-full" onClick={() => { const err = validarConfig(c); if (err) return accion(() => Promise.reject(new Error(err))); accion(() => datos.guardarConfig(sesion.token, cursoId, c), 'Configuración guardada.') }}>Guardar configuración</button>
    </div>
  )
}

// ---------- Importar SED (solo en el celular del docente) ----------
export function leerImportadas() { try { return JSON.parse(localStorage.getItem(LS_IMPORT)) ?? {} } catch { return {} } }

function Importar({ est, avisar }) {
  const [texto, setTexto] = useState('')
  const [res, setRes] = useState(null)
  const [periodo, setPeriodo] = useState(1)
  const guardadas = leerImportadas()
  const procesar = () => {
    const filas = importarSED(texto)
    const r = emparejar(filas, est)
    setRes(r)
  }
  const guardar = () => {
    const g = leerImportadas()
    for (const f of res.emparejadas) g[f.estudiante_id] = f.notas[Math.min(periodo - 1, f.notas.length - 1)]
    localStorage.setItem(LS_IMPORT, JSON.stringify(g)); avisar(`${res.emparejadas.length} notas guardadas en este dispositivo.`); setRes(null); setTexto('')
  }
  const archivo = async (f) => { if (f) setTexto(await f.text()) }
  return (
    <div className="space-y-3 text-sm">
      <p className="rounded-xl bg-amber-50 p-2 text-xs text-amber-900">Estas notas se guardan <b>solo en este dispositivo</b>, nunca en el servidor. Los estudiantes no las ven. Sirven para el cierre de periodo.</p>
      <input type="file" accept=".csv,.txt,.tsv" className="text-xs" onChange={e => archivo(e.target.files?.[0])} />
      <textarea className="input h-28 font-mono text-xs" placeholder={'Pega aquí el export del Sistema de Apoyo Escolar.\nEj:\nPEREZ ANA MARIA\t32\t40'} value={texto} onChange={e => setTexto(e.target.value)} />
      <div className="flex items-center gap-2">
        <span className="text-xs">Columna del periodo</span>
        <select className="input w-20 py-1.5" value={periodo} onChange={e => setPeriodo(Number(e.target.value))}>{[1, 2, 3].map(p => <option key={p} value={p}>{p}</option>)}</select>
        <button className="btn-secondary flex-1 py-1.5" disabled={!texto.trim()} onClick={procesar}>Revisar</button>
      </div>
      {res && (
        <div className="space-y-2">
          <p className="text-xs text-emerald-700">{res.emparejadas.length} emparejadas · {res.sinPareja.length} sin pareja</p>
          <ul className="max-h-40 overflow-y-auto text-xs divide-y divide-slate-100">
            {res.emparejadas.map(f => <li key={f.estudiante_id} className="py-1 flex justify-between"><span>{f.nombre_oficial}</span><b>{f.notas.join(' · ')}</b></li>)}
            {res.sinPareja.map(f => <li key={f.linea} className="py-1 text-red-600">Sin pareja: {f.nombre}</li>)}
          </ul>
          <button className="btn-primary w-full py-2" disabled={!res.emparejadas.length} onClick={guardar}>Guardar en este dispositivo</button>
        </div>
      )}
      {Object.keys(guardadas).length > 0 && <p className="text-xs text-slate-500">Hay {Object.keys(guardadas).length} notas importadas guardadas. <button className="underline" onClick={() => { localStorage.removeItem(LS_IMPORT); avisar('Notas importadas borradas.') }}>Borrarlas</button></p>}
    </div>
  )
}

// ---------- Cierre de periodo ----------
function Cierre({ est, puntos, cfg }) {
  const mapa = Object.fromEntries(puntos.map(p => [p.estudiante_id, p.total]))
  const filas = filasCierre(est, mapa, cfg.equivalencia_puntos, leerImportadas())
  const fecha = hoyISO()
  const excel = () => {
    const cab = ['Estudiante', 'Puntos positivos', 'Nota extra', 'Nota importada', 'Nota final sugerida']
    const cuerpo = filas.map(f => [f.nombre, f.puntos, f.extra, f.importada ?? '', f.final ?? ''])
    descargar(generarXlsx([cab, ...cuerpo], 'Cierre'), `cierre-periodo-${fecha}.xlsx`)
  }
  const pdf = () => {
    const w = window.open('', '_blank')
    w.document.write(`<html><head><title>Cierre de periodo ${fecha}</title><style>body{font-family:system-ui;padding:24px}table{border-collapse:collapse;width:100%}td,th{border:1px solid #999;padding:6px;text-align:left}th{background:#eee}</style></head><body>
      <h2>Cierre de periodo — ${fecha}</h2><p>Puntos positivos y equivalencia en nota (${cfg.equivalencia_puntos.por_nota} puntos = +1, máximo +${cfg.equivalencia_puntos.max}).</p>
      <table><tr><th>Estudiante</th><th>Puntos</th><th>Nota extra</th><th>Nota importada</th><th>Final sugerida</th></tr>
      ${filas.map(f => `<tr><td>${f.nombre}</td><td>${f.puntos}</td><td>+${f.extra}</td><td>${f.importada ?? ''}</td><td>${f.final ?? ''}</td></tr>`).join('')}</table>
      <script>window.onload=()=>window.print()</script></body></html>`)
    w.document.close()
  }
  return (
    <div className="space-y-3 text-sm">
      <p className="text-xs text-slate-600">Exporta la lista con puntos y su equivalencia en nota para subirla al sistema oficial. El PDF se genera con "Imprimir → Guardar como PDF".</p>
      <table className="w-full text-xs"><thead><tr className="text-left text-slate-500"><th>Estudiante</th><th className="text-right">Pts</th><th className="text-right">Extra</th><th className="text-right">Final</th></tr></thead>
        <tbody>{filas.map(f => <tr key={f.nombre} className="border-t border-slate-100"><td className="py-1">{f.nombre}</td><td className="text-right">{f.puntos}</td><td className="text-right">+{f.extra}</td><td className="text-right">{f.final ?? '—'}</td></tr>)}</tbody></table>
      <div className="grid grid-cols-2 gap-2">
        <button className="btn-primary" onClick={excel}>Descargar Excel</button>
        <button className="btn-secondary" onClick={pdf}>PDF</button>
      </div>
    </div>
  )
}
