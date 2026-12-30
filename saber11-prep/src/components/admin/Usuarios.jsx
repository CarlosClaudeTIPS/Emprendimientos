import { useEffect, useMemo, useState } from 'react'
import { Search, ChevronRight, ChevronDown, MoreHorizontal, UserCheck, UserX, Users, GraduationCap } from 'lucide-react'
import { db } from '../../lib/db'
import { crearUsuario, hashPin, cambiarPinEstudiante, resolverSolicitud, eliminarUsuario } from '../../lib/sesion'
import { intentosDe } from '../../lib/datos'
import { estadoCamino } from '../../lib/camino'
import { NUBE_DISPONIBLE } from '../../lib/supabase'
import { ir } from '../../lib/nav'
import { Badge, Barra, fechaCorta } from '../ui'
import Solicitudes from '../docente/Solicitudes'

// ─── Usuarios (administración) ──────────────────────────────────────────────
// Una lista ordenada: primero lo que espera una decisión (solicitudes), luego los
// estudiantes activos agrupados por curso con su avance, luego el equipo. Los
// rechazados quedan plegados al final: no estorban, pero se pueden recuperar o
// eliminar del todo. Tocar un estudiante abre su detalle completo.

const ROLES_EQUIPO = ['docente', 'admin', 'revisor']

export default function Usuarios({ admin }) {
  const [lista, setLista] = useState(null)
  const [grupos, setGrupos] = useState([])
  const [avance, setAvance] = useState({})        // id → { total, precision, ultima, pasos }
  const [busqueda, setBusqueda] = useState('')
  const [verRechazados, setVerRechazados] = useState(false)
  const [nuevo, setNuevo] = useState(null)
  const [abierto, setAbierto] = useState(null)    // id con acciones desplegadas
  const [aviso, setAviso] = useState('')

  const cargar = async () => {
    const [u, g] = await Promise.all([db.usuarios.toArray(), db.grupos.toArray()])
    setLista(u); setGrupos(g)
    // Avance de cada estudiante activo (respuestas, acierto, última actividad, pasos del camino).
    const res = {}
    for (const e of u.filter(x => x.rol === 'estudiante' && (x.estado ?? 'activo') === 'activo')) {
      const intentos = await intentosDe(e.id)
      const aciertos = intentos.filter(i => i.correcta).length
      let pasos = 0
      try { pasos = (await estadoCamino(e)).completos } catch {}
      res[e.id] = { total: intentos.length, precision: intentos.length ? Math.round((aciertos / intentos.length) * 100) : null, ultima: intentos.reduce((m, i) => (i.fecha > m ? i.fecha : m), ''), pasos }
    }
    setAvance(res)
  }
  useEffect(() => { cargar() }, [])

  const nombreGrupo = (id) => grupos.find(g => g.id === id)?.nombre ?? null
  const coincide = (u) => !busqueda || `${u.nombre} ${u.usuario} ${nombreGrupo(u.grupo_id) ?? u.curso ?? ''}`.toLowerCase().includes(busqueda.toLowerCase())

  const { activos, pendientes, rechazados, equipo } = useMemo(() => {
    const l = (lista ?? []).filter(coincide)
    const est = l.filter(u => u.rol === 'estudiante')
    return {
      activos: est.filter(u => (u.estado ?? 'activo') === 'activo').sort((a, b) => a.nombre.localeCompare(b.nombre)),
      pendientes: est.filter(u => u.estado === 'pendiente'),
      rechazados: est.filter(u => u.estado === 'rechazado'),
      equipo: l.filter(u => u.rol !== 'estudiante').sort((a, b) => a.nombre.localeCompare(b.nombre)),
    }
  }, [lista, busqueda, grupos])

  // Estudiantes activos agrupados por curso (sin grupo al final).
  const porGrupo = useMemo(() => {
    const m = new Map()
    for (const e of activos) { const k = nombreGrupo(e.grupo_id) ?? e.curso ?? '__sin'; if (!m.has(k)) m.set(k, []); m.get(k).push(e) }
    const entradas = [...m.entries()].sort(([a], [b]) => (a === '__sin' ? 1 : b === '__sin' ? -1 : a.localeCompare(b)))
    return entradas
  }, [activos, grupos])

  const guardarNuevo = async () => { try { await crearUsuario(nuevo); setNuevo(null); cargar() } catch (e) { alert(e.message) } }
  const cambiarRol = async (u, rol) => { await db.usuarios.update(u.id, { rol }); cargar() }
  const resetPin = async (u) => {
    const pin = prompt(`Nuevo PIN para ${u.nombre} (4 a 8 dígitos)`)
    if (!pin) return
    if (u.rol !== 'estudiante') {
      if (NUBE_DISPONIBLE) return alert('Docentes y administradores cambian su contraseña desde «Olvidé mi contraseña» en la pantalla de ingreso.')
      await db.usuarios.update(u.id, { pin_hash: await hashPin(pin) }); return alert('PIN actualizado')
    }
    try {
      const r = await cambiarPinEstudiante(u, pin)
      const usuarioReal = r?.usuario ?? u.usuario
      let msg = `PIN de ${u.nombre} actualizado.\n\nEntra como ESTUDIANTE con:\n  Usuario: ${usuarioReal}\n  PIN: ${String(pin).trim()}`
      if (r?.verificado === true) msg += '\n\n✔ Comprobado: el ingreso con estos datos funciona.'
      else if (r?.verificado === false) msg += `\n\n✖ Atención: el ingreso de prueba falló (${r.detalle ?? 'sin detalle'}).`
      if (usuarioReal !== u.usuario) msg += `\n\nOjo: el usuario de acceso es "${usuarioReal}", no "${u.usuario}".`
      alert(msg)
    } catch (err) { alert('No se cambió el PIN: ' + err.message) }
  }
  const eliminar = async (u) => {
    if (u.id === admin.id) return alert('No puedes eliminar tu propia cuenta')
    if (!confirm(`¿Eliminar a ${u.nombre} y todos sus registros? Se borra la cuenta en la nube y en este dispositivo. No se puede deshacer.`)) return
    setAviso('')
    try { await eliminarUsuario(u); setAbierto(null); await cargar() } catch (e) { setAviso(`No se eliminó a ${u.nombre}: ${e.message}`) }
  }
  const recuperar = async (u, grupoId) => {
    const grupo = grupos.find(g => g.id === grupoId) ?? null
    if (!grupo) return alert('Elige un grupo para aceptar al estudiante.')
    setAviso('')
    try { await resolverSolicitud(u, { aceptar: true, grupo }); await cargar() } catch (e) { setAviso(e.message) }
  }

  if (!lista) return <p className="text-sm text-gray-400">Cargando…</p>
  const nSinFiltro = { act: lista.filter(u => u.rol === 'estudiante' && (u.estado ?? 'activo') === 'activo').length, pen: lista.filter(u => u.estado === 'pendiente').length, rec: lista.filter(u => u.estado === 'rechazado').length, eq: lista.filter(u => u.rol !== 'estudiante').length }

  return (
    <div className="space-y-4">
      {/* Resumen */}
      <div className="grid grid-cols-4 gap-2">
        <Contador icono={GraduationCap} n={nSinFiltro.act} etiqueta="Estudiantes" />
        <Contador icono={UserCheck} n={nSinFiltro.pen} etiqueta="Por aprobar" tono={nSinFiltro.pen ? 'ambar' : null} />
        <Contador icono={Users} n={nSinFiltro.eq} etiqueta="Equipo" />
        <Contador icono={UserX} n={nSinFiltro.rec} etiqueta="Rechazados" />
      </div>

      <div className="relative">
        <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
        <input className="input !pl-9" placeholder="Buscar por nombre, usuario o curso" value={busqueda} onChange={e => setBusqueda(e.target.value)} />
      </div>
      {aviso && <p className="text-sm text-brand-red">{aviso}</p>}

      {/* 1. Solicitudes pendientes: se aprueban aquí mismo */}
      {pendientes.length > 0 && !busqueda && <Solicitudes usuario={admin} grupos={grupos} onCambio={cargar} />}
      {pendientes.length > 0 && busqueda && (
        <Seccion titulo={`Por aprobar (${pendientes.length})`}>
          {pendientes.map(u => <FilaSimple key={u.id} u={u} extra={<Badge tono="ambar">pendiente</Badge>} accion={<button className="btn-secondary !px-2 !py-1 text-xs" onClick={() => setBusqueda('')}>Ver solicitudes</button>} />)}
        </Seccion>
      )}

      {/* 2. Estudiantes por curso, con avance. Tocar abre el detalle. */}
      {porGrupo.length === 0 && <p className="text-sm text-gray-500">{busqueda ? 'Ningún estudiante coincide con la búsqueda.' : 'Todavía no hay estudiantes aprobados.'}</p>}
      {porGrupo.map(([nombre, ests]) => (
        <Seccion key={nombre} titulo={nombre === '__sin' ? `Sin grupo (${ests.length})` : `${nombre} (${ests.length})`}>
          {ests.map(e => {
            const a = avance[e.id]
            const desplegado = abierto === e.id
            return (
              <div key={e.id} className="px-3 py-2">
                <div className="flex items-center gap-2">
                  <button onClick={() => ir('estudiante', { id: e.id, grupo: e.grupo_id })} className="flex-1 min-w-0 text-left" title="Ver todo lo que ha hecho">
                    <p className="text-sm font-medium truncate flex items-center gap-1.5">{e.nombre}{e.demo && <Badge>demo</Badge>}</p>
                    <p className="text-xs text-gray-500">{e.usuario}{a ? ` · ${a.total} respuesta${a.total === 1 ? '' : 's'}${a.ultima ? ` · última ${fechaCorta(a.ultima)}` : ''}` : ''}</p>
                    {a && (
                      <div className="flex items-center gap-2 mt-1.5">
                        <div className="flex-1"><Barra valor={a.precision ?? 0} color={a.precision == null ? '#475569' : a.precision >= 75 ? '#10B981' : a.precision >= 50 ? '#F59E0B' : '#EF4444'} alto={6} /></div>
                        <span className="text-xs w-9 text-right text-gray-300">{a.precision != null ? `${a.precision}%` : '—'}</span>
                        <Pasos n={a.pasos} />
                      </div>
                    )}
                  </button>
                  <button onClick={() => setAbierto(desplegado ? null : e.id)} className="btn-ghost !px-1.5 !py-1 shrink-0" title="Más acciones" aria-label={`Acciones para ${e.nombre}`}>{desplegado ? <ChevronDown size={16} /> : <MoreHorizontal size={16} />}</button>
                  <button onClick={() => ir('estudiante', { id: e.id, grupo: e.grupo_id })} className="btn-ghost !px-1.5 !py-1 shrink-0" aria-label={`Ver detalle de ${e.nombre}`}><ChevronRight size={16} /></button>
                </div>
                {desplegado && (
                  <div className="flex flex-wrap gap-2 mt-2 pl-1">
                    <button className="btn-secondary !px-2 !py-1 text-xs" onClick={() => ir('estudiante', { id: e.id, grupo: e.grupo_id })}>Ver qué ha hecho</button>
                    <button className="btn-secondary !px-2 !py-1 text-xs" onClick={() => resetPin(e)}>Cambiar PIN</button>
                    <select className="input !w-auto !py-1 text-xs" value={e.rol} onChange={ev => cambiarRol(e, ev.target.value)} aria-label="Rol"><option value="estudiante">estudiante</option><option value="docente">docente</option><option value="admin">admin</option></select>
                    <button className="btn-ghost !px-2 !py-1 text-xs text-brand-red" onClick={() => eliminar(e)}>Eliminar cuenta</button>
                  </div>
                )}
              </div>
            )
          })}
        </Seccion>
      ))}

      {/* 3. Equipo */}
      <Seccion titulo={`Equipo (${equipo.length})`} derecha={<button className="btn-ghost !px-2 !py-1 text-xs" onClick={() => setNuevo({ nombre: '', usuario: '', pin: '', rol: 'docente' })}>+ Nuevo</button>}>
        {nuevo && (
          <div className="p-3 space-y-2 border-b border-dark-700">
            <input className="input" placeholder="Nombre" value={nuevo.nombre} onChange={e => setNuevo({ ...nuevo, nombre: e.target.value })} />
            <div className="grid grid-cols-3 gap-2">
              <input className="input" placeholder="usuario" value={nuevo.usuario} onChange={e => setNuevo({ ...nuevo, usuario: e.target.value })} />
              <input className="input" placeholder="PIN" value={nuevo.pin} onChange={e => setNuevo({ ...nuevo, pin: e.target.value })} />
              <select className="input" value={nuevo.rol} onChange={e => setNuevo({ ...nuevo, rol: e.target.value })}><option value="docente">docente</option><option value="admin">admin (jefe)</option><option value="revisor">revisor (solo lectura)</option></select>
            </div>
            <div className="flex gap-2"><button className="btn-primary flex-1" onClick={guardarNuevo}>Crear</button><button className="btn-secondary flex-1" onClick={() => setNuevo(null)}>Cancelar</button></div>
            {NUBE_DISPONIBLE && <p className="text-xs text-gray-500">Con la nube, las cuentas de docentes se crean desde el panel de Supabase; esto solo sirve en modo local.</p>}
          </div>
        )}
        {equipo.length === 0 && <p className="px-3 py-2 text-sm text-gray-500">Sin docentes ni administradores registrados.</p>}
        {equipo.map(u => (
          <FilaSimple key={u.id} u={u} extra={<Badge tono={u.rol === 'admin' ? 'morado' : 'azul'}>{u.rol}</Badge>} accion={
            <div className="flex items-center gap-1">
              <select className="input !w-auto !py-1 text-xs" value={ROLES_EQUIPO.includes(u.rol) ? u.rol : 'docente'} onChange={ev => cambiarRol(u, ev.target.value)} aria-label="Rol"><option value="docente">docente</option><option value="admin">admin</option><option value="revisor">revisor</option><option value="estudiante">estudiante</option></select>
              <button className="btn-ghost !px-2 !py-1 text-xs" onClick={() => resetPin(u)}>PIN</button>
              {u.id !== admin.id && <button className="btn-ghost !px-2 !py-1 text-xs text-brand-red" onClick={() => eliminar(u)}>Eliminar</button>}
            </div>
          } />
        ))}
      </Seccion>

      {/* 4. Rechazados, plegados */}
      {rechazados.length > 0 && (
        <Seccion titulo={`Rechazados (${rechazados.length})`} derecha={<button className="btn-ghost !px-2 !py-1 text-xs" onClick={() => setVerRechazados(v => !v)}>{verRechazados ? 'Ocultar' : 'Mostrar'}</button>}>
          {!verRechazados ? <p className="px-3 py-2 text-xs text-gray-500">Solicitudes que rechazaste. No pueden entrar. Aquí puedes aceptarlas después o eliminarlas del todo.</p> : rechazados.map(u => <FilaRechazado key={u.id} u={u} grupos={grupos} onRecuperar={recuperar} onEliminar={eliminar} />)}
        </Seccion>
      )}

      <p className="text-xs text-gray-500">Solo se guardan nombre, usuario, curso, colegio y resultados. Eliminar una cuenta la borra en la nube y en este dispositivo, con todos sus registros.</p>
    </div>
  )
}

function Contador({ icono: I, n, etiqueta, tono }) {
  return (
    <div className={`card !p-2 text-center ${tono === 'ambar' ? 'border-amber-400/60' : ''}`}>
      <I size={16} className={`mx-auto ${tono === 'ambar' ? 'text-amber-500' : 'text-brand-blue'}`} />
      <p className="text-lg font-semibold leading-tight mt-0.5">{n}</p>
      <p className="text-[10px] text-gray-500 leading-tight truncate">{etiqueta}</p>
    </div>
  )
}

function Seccion({ titulo, derecha, children }) {
  return (
    <div className="card p-0 overflow-hidden">
      <div className="flex items-center justify-between gap-2 px-3 py-2 bg-dark-700/50 border-b border-dark-700">
        <p className="text-sm font-semibold">{titulo}</p>{derecha}
      </div>
      <div className="divide-y divide-dark-700">{children}</div>
    </div>
  )
}

function FilaSimple({ u, extra, accion }) {
  return (
    <div className="px-3 py-2 flex flex-wrap items-center gap-x-2 gap-y-1.5">
      <div className="min-w-0 flex-1 basis-40">
        <p className="text-sm font-medium flex items-center gap-1.5 flex-wrap">{u.nombre} {u.demo && <Badge>demo</Badge>} {extra}</p>
        <p className="text-xs text-gray-500">{u.usuario}</p>
      </div>
      <div className="shrink-0">{accion}</div>
    </div>
  )
}

function FilaRechazado({ u, grupos, onRecuperar, onEliminar }) {
  const [grupo, setGrupo] = useState(grupos[0]?.id ?? '')
  return (
    <div className="px-3 py-2 flex flex-wrap items-center gap-2">
      <div className="min-w-0 flex-1 basis-full">
        <p className="text-sm font-medium">{u.nombre} <Badge tono="rojo">rechazado</Badge></p>
        <p className="text-xs text-gray-500">{u.usuario}</p>
      </div>
      <select className="input !w-auto !py-1 text-xs" value={grupo} onChange={e => setGrupo(e.target.value)} aria-label="Grupo para aceptar">
        {grupos.length === 0 && <option value="">Sin grupos</option>}
        {grupos.map(g => <option key={g.id} value={g.id}>{g.nombre}</option>)}
      </select>
      <button className="btn-secondary !px-2 !py-1 text-xs" onClick={() => onRecuperar(u, grupo)}>Aceptar</button>
      <button className="btn-ghost !px-2 !py-1 text-xs text-brand-red" onClick={() => onEliminar(u)}>Eliminar</button>
    </div>
  )
}

// Cuatro puntos: pasos de Mi camino completados (futuro, carrera, ruta, admisión).
function Pasos({ n = 0 }) {
  return (
    <span className="flex gap-0.5 shrink-0" title={`Mi camino: ${n} de 4 pasos`} aria-label={`Mi camino: ${n} de 4 pasos`}>
      {[0, 1, 2, 3].map(i => <span key={i} className={`w-1.5 h-1.5 rounded-full ${i < n ? 'bg-brand-blue' : 'bg-dark-600'}`} />)}
    </span>
  )
}
