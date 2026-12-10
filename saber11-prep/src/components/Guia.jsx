import { useEffect, useMemo, useState } from 'react'
import { BookOpenCheck, ExternalLink, MapPin, Search, ChevronRight, ArrowLeft, Printer, GraduationCap } from 'lucide-react'
import { Titulo, Badge, Md, Vacio } from './ui'
import { FORMACION, fuentePorId } from '../lib/futuro'
import { AREAS as AREAS_CARRERAS, carreraPorId } from '../lib/carreras'

// ─── Guía del ICFES ──────────────────────────────────────────────────────────
// Qué es el examen, cómo se califica, para qué sirve y qué piden las universidades
// de cada ciudad. Contenido en content/guia/*.json (ver content/guia/ESQUEMA.md).

// Los JSON de la guía (~360 KB) se descargan solo al abrir esta pantalla, no en el paquete inicial.
const archivos = import.meta.glob('../../content/guia/*.json', { import: 'default' })
let DATOS = null // { SECCIONES, UNIVERSIDADES } una vez cargados
async function cargarDatos() {
  if (DATOS) return DATOS
  const entradas = await Promise.all(Object.entries(archivos).map(async ([k, f]) => [k, await f()]))
  const general = entradas.find(([k]) => k.endsWith('/general.json'))?.[1] ?? null
  const trabajo = entradas.find(([k]) => k.endsWith('/carreras-trabajo.json'))?.[1] ?? null
  const programas = entradas.find(([k]) => k.endsWith('/programas-snies.json'))?.[1] ?? null
  DATOS = {
    TRABAJO: trabajo,
    PROGRAMAS: programas, // { _fuente, _generado, programas: { [universidad]: { [carrera]: [programa] } } } generado por scripts/generar-programas.mjs
    SECCIONES: Array.isArray(general) ? general : (general?.secciones ?? []),
    UNIVERSIDADES: entradas.filter(([k]) => k.includes('/universidades-')).flatMap(([, v]) => (Array.isArray(v) ? v : v?.universidades ?? [])),
  }
  return DATOS
}
let SECCIONES = [], UNIVERSIDADES = [], TRABAJO = null, PROGRAMAS = null

const USO = {
  requisito: { nombre: 'Solo requisito', tono: 'gris', texto: 'Exige haber presentado el Saber 11, sin puntaje mínimo publicado.' },
  puntaje_minimo: { nombre: 'Puntaje mínimo', tono: 'ambar', texto: 'Pide un puntaje mínimo global o por prueba.' },
  ponderado: { nombre: 'Admite por puntaje', tono: 'azul', texto: 'Admite según el puntaje Saber 11, ponderado por programa.' },
  examen_propio: { nombre: 'Examen propio', tono: 'morado', texto: 'Tiene su propio examen de admisión; el Saber 11 es requisito.' },
  entrevista_o_mixto: { nombre: 'Mixto', tono: 'verde', texto: 'Combina Saber 11 con entrevista, prueba o promedio del colegio.' },
}
const sinTildes = (t) => String(t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

export default function Guia({ params }) {
  const [cargado, setCargado] = useState(Boolean(DATOS))
  const [errorCarga, setErrorCarga] = useState(null)
  useEffect(() => { cargarDatos().then(d => { SECCIONES = d.SECCIONES; UNIVERSIDADES = d.UNIVERSIDADES; TRABAJO = d.TRABAJO; PROGRAMAS = d.PROGRAMAS; setCargado(true) }).catch(e => setErrorCarga(e.message)) }, [])
  if (DATOS) { SECCIONES = DATOS.SECCIONES; UNIVERSIDADES = DATOS.UNIVERSIDADES; TRABAJO = DATOS.TRABAJO; PROGRAMAS = DATOS.PROGRAMAS }
  return !cargado
    ? (errorCarga ? <div className="card" role="alert"><p className="text-sm">No se pudo cargar la guía ({errorCarga}).</p><button className="btn-secondary mt-2" onClick={() => { setErrorCarga(null); cargarDatos().then(() => setCargado(true)).catch(e => setErrorCarga(e.message)) }}>Reintentar</button></div> : <div className="space-y-3" role="status"><Titulo sub="Cargando la guía…">Guía del ICFES</Titulo><div className="card h-24 animate-pulse" /><div className="card h-40 animate-pulse" /></div>)
    : <GuiaCargada params={params} />
}

function GuiaCargada({ params }) {
  const [pestana, setPestana] = useState(params.seccion ?? (params.carrera ? 'carreras' : (SECCIONES[0]?.id ?? 'universidades')))
  const [ciudad, setCiudad] = useState('')
  const [uso, setUso] = useState('')
  const [busqueda, setBusqueda] = useState('')
  const [abierta, setAbierta] = useState(null)

  const ciudades = useMemo(() => [...new Set(UNIVERSIDADES.map(u => u.ciudad).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es')), [])
  const lista = useMemo(() => UNIVERSIDADES.filter(u =>
    (!ciudad || u.ciudad === ciudad || (u.sedes ?? []).includes(ciudad)) &&
    (!uso || u.uso_saber11 === uso) &&
    (!busqueda || sinTildes(`${u.nombre} ${u.sigla ?? ''} ${u.ciudad} ${u.departamento ?? ''}`).includes(sinTildes(busqueda)))
  ).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')), [ciudad, uso, busqueda])

  if (abierta) return <DetalleUniversidad u={abierta.universidad ?? abierta} carreraDestacada={abierta.carrera} volver={() => setAbierta(null)} />

  const pestanas = [...SECCIONES.map(s => [s.id, s.titulo]), ['universidades', 'Universidades por ciudad'], ['saber11', '¿Qué piden del Saber 11?'], ['estudiar', '¿Qué puedes estudiar?'], ['carreras', 'Carreras y trabajo']]
  const seccion = SECCIONES.find(s => s.id === pestana)

  return (
    <div className="space-y-4">
      <Titulo sub="El Saber 11, las universidades, qué puedes estudiar y a qué te puedes dedicar">Guía</Titulo>
      <div className="flex gap-1.5 overflow-x-auto -mx-4 px-4 pb-1">
        {pestanas.map(([k, n]) => (
          <button key={k} onClick={() => setPestana(k)} className={`badge shrink-0 border px-3 py-1 ${pestana === k ? 'border-brand-blue text-brand-blue bg-sky-50' : 'border-dark-600 text-gray-400'}`}>{n}</button>
        ))}
      </div>

      {pestana === 'estudiar' && <QuePuedesEstudiar />}
      {pestana === 'carreras' && <CarrerasYTrabajo inicial={params.carrera} abrirUniversidad={setAbierta} />}
      {!['universidades', 'saber11', 'estudiar', 'carreras'].includes(pestana) && (
        !seccion ? <Vacio>Esta sección aún no tiene contenido.</Vacio> : (
          <div className="card space-y-3">
            <p className="font-semibold text-brand-navy flex items-center gap-2"><BookOpenCheck size={18} className="text-brand-blue" /> {seccion.titulo}</p>
            {seccion.parrafos?.map((p, i) => <Md key={i} texto={p} className="text-sm text-gray-300" />)}
            {seccion.preguntas?.map((q, i) => (
              <div key={i} className="rounded-lg bg-dark-900 p-3"><p className="text-sm font-medium">{q.pregunta}</p><Md texto={q.respuesta} className="text-sm text-gray-300 mt-1" /></div>
            ))}
            {seccion.enlaces?.length > 0 && (
              <div className="flex flex-wrap gap-2 pt-1">
                {seccion.enlaces.map((e, i) => <a key={i} href={e.url} target="_blank" rel="noreferrer" className="badge border border-dark-600 text-brand-blue hover:border-brand-blue"><ExternalLink size={12} /> {e.texto}</a>)}
              </div>
            )}
          </div>
        )
      )}

      {pestana === 'saber11' && <ResumenSaber11 abrir={setAbierta} />}

      {pestana === 'universidades' && (
        <>
          <div className="card space-y-2">
            <div className="grid sm:grid-cols-3 gap-2">
              <select className="input" value={ciudad} onChange={e => setCiudad(e.target.value)}>
                <option value="">Todas las ciudades</option>
                {ciudades.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
              <select className="input" value={uso} onChange={e => setUso(e.target.value)}>
                <option value="">Cualquier forma de admisión</option>
                {Object.entries(USO).map(([k, v]) => <option key={k} value={k}>{v.nombre}</option>)}
              </select>
              <div className="relative"><Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" /><input className="input !pl-9" placeholder="Buscar universidad" value={busqueda} onChange={e => setBusqueda(e.target.value)} /></div>
            </div>
            <p className="text-[11px] text-gray-500">{lista.length} instituciones. Los datos salen de los sitios oficiales de admisiones y pueden cambiar cada semestre: confirma siempre en el enlace de cada universidad.</p>
          </div>
          {UNIVERSIDADES.length === 0 && <Vacio>La lista de universidades aún no está cargada.</Vacio>}
          <div className="grid sm:grid-cols-2 gap-2">
            {lista.map(u => { const us = USO[u.uso_saber11] ?? { nombre: u.uso_saber11, tono: 'gris' }; return (
              <button key={u.id} onClick={() => setAbierta(u)} className="card text-left hover:-translate-y-0.5 transition-transform">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-semibold text-brand-navy leading-tight">{u.nombre}{u.sigla ? <span className="text-gray-400 font-normal"> · {u.sigla}</span> : null}</p>
                    <p className="text-xs text-gray-400 flex items-center gap-1 mt-0.5"><MapPin size={12} /> {u.ciudad}{u.departamento ? `, ${u.departamento}` : ''} · {u.tipo}</p>
                  </div>
                  <ChevronRight size={18} className="text-gray-500 shrink-0" />
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5"><Badge tono={us.tono}>{us.nombre}</Badge>{u.puntaje_minimo?.global && <Badge tono="ambar">global ≥ {u.puntaje_minimo.global}</Badge>}</div>
              </button>) })}
          </div>
        </>
      )}
    </div>
  )
}

function DetalleUniversidad({ u, volver, carreraDestacada }) {
  const us = USO[u.uso_saber11] ?? { nombre: u.uso_saber11, tono: 'gris', texto: '' }
  const minimos = u.puntaje_minimo && typeof u.puntaje_minimo === 'object' ? Object.entries(u.puntaje_minimo) : []
  const nombreMin = { global: 'Global', lectura_critica: 'Lectura Crítica', matematicas: 'Matemáticas', sociales_ciudadanas: 'Sociales', ciencias_naturales: 'Ciencias', ingles: 'Inglés' }
  return (
    <div className="space-y-4">
      <div className="flex items-start gap-2">
        <button onClick={volver} aria-label="Volver" className="no-print mt-1 text-gray-400 hover:text-brand-navy"><ArrowLeft size={20} /></button>
        <div>
          <h1 className="text-xl font-semibold leading-tight">{u.nombre}{u.sigla ? <span className="text-gray-400 font-normal"> · {u.sigla}</span> : null}</h1>
          <p className="text-sm text-gray-400">{u.ciudad}{u.departamento ? `, ${u.departamento}` : ''} · {u.tipo}{u.sedes?.length ? ` · sedes: ${u.sedes.join(', ')}` : ''}</p>
        </div>
      </div>

      <div className="card space-y-2">
        <p className="font-medium flex items-center gap-2">¿Cómo usa el Saber 11? <Badge tono={us.tono}>{us.nombre}</Badge></p>
        <p className="text-sm text-gray-300">{u.uso_saber11_detalle || us.texto}</p>
        {minimos.length > 0 && <p className="text-sm">Puntaje mínimo: {minimos.map(([k, v]) => `${nombreMin[k] ?? k} ${v}`).join(' · ')}</p>}
        {u.ponderacion && <Md texto={`Ponderación: ${u.ponderacion}`} className="text-sm text-gray-300" />}
      </div>

      {u.proceso?.length > 0 && (
        <div className="card">
          <p className="font-medium mb-2">Proceso de admisión, paso a paso</p>
          <ol className="space-y-2">
            {u.proceso.map((p, i) => (
              <li key={i} className="flex gap-3">
                <span className="w-6 h-6 rounded-full bg-sky-50 text-brand-blue text-xs font-semibold flex items-center justify-center shrink-0">{i + 1}</span>
                <div className="min-w-0">
                  <p className="text-sm font-medium">{p.paso}</p>
                  {p.detalle && <Md texto={p.detalle} className="text-sm text-gray-300" />}
                  {p.url && <a href={p.url} target="_blank" rel="noreferrer" className="text-xs text-brand-blue underline inline-flex items-center gap-1"><ExternalLink size={11} /> {p.url.replace(/^https?:\/\//, '').slice(0, 60)}</a>}
                </div>
              </li>
            ))}
          </ol>
        </div>
      )}

      <div className="grid sm:grid-cols-2 gap-2">
        {u.calendario && <div className="card"><p className="text-xs text-gray-500">Calendario</p><Md texto={u.calendario} className="text-sm" /></div>}
        {u.costo_inscripcion && <div className="card"><p className="text-xs text-gray-500">Costo de inscripción</p><Md texto={u.costo_inscripcion} className="text-sm" /></div>}
      </div>
      {u.becas_programas?.length > 0 && (
        <div className="card"><p className="font-medium mb-1">Becas y admisión especial</p><ul className="list-disc pl-5 text-sm text-gray-300 space-y-0.5">{u.becas_programas.map((b, i) => <li key={i}>{b}</li>)}</ul></div>
      )}
      {u.notas && <div className="card"><p className="text-xs text-gray-500">Notas</p><Md texto={u.notas} className="text-sm text-gray-300" /></div>}
      <ProgramasDeUniversidad u={u} destacada={carreraDestacada} />
      <div className="card">
        <div className="flex flex-wrap gap-2">
          {u.admisiones_url && <a href={u.admisiones_url} target="_blank" rel="noreferrer" className="btn-primary !py-2 text-sm"><ExternalLink size={14} /> Admisiones</a>}
          {u.web && <a href={u.web} target="_blank" rel="noreferrer" className="btn-secondary !py-2 text-sm"><ExternalLink size={14} /> Sitio oficial</a>}
        </div>
        <p className="text-[11px] text-gray-500 mt-2">Verificado {u.verificado ?? 's. f.'} en fuentes oficiales{u.fuentes?.length ? `: ${u.fuentes.length} enlace(s)` : ''}. Las condiciones cambian cada convocatoria: confirma en el sitio de admisiones antes de inscribirte.</p>
      </div>
    </div>
  )
}

// ─── Resumen: cómo usa cada institución el Saber 11 ──────────────────────────
// Presentar el examen es requisito legal para ingresar a la educación superior;
// lo que cambia es si el puntaje decide la admisión y con qué mínimo.
const noVerificada = (u) => /no verificad/i.test(`${u.notas ?? ''} ${u.uso_saber11_detalle ?? ''}`)
const nombreMin = { global: 'Global', lectura_critica: 'Lectura Crítica', matematicas: 'Matemáticas', sociales_ciudadanas: 'Sociales', ciencias_naturales: 'Ciencias', ingles: 'Inglés' }
const ORDEN_USO = { puntaje_minimo: 0, ponderado: 1, entrevista_o_mixto: 2, examen_propio: 3, requisito: 4 }
function ResumenSaber11({ abrir }) {
  const [ciudad, setCiudad] = useState('')
  const [modo, setModo] = useState('')
  const ciudades = useMemo(() => [...new Set(UNIVERSIDADES.map(u => u.ciudad).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es')), [])
  const lista = UNIVERSIDADES.filter(u => (!ciudad || u.ciudad === ciudad || (u.sedes ?? []).includes(ciudad)) && (!modo || u.uso_saber11 === modo))
    .sort((a, b) => (ORDEN_USO[a.uso_saber11] ?? 9) - (ORDEN_USO[b.uso_saber11] ?? 9) || a.ciudad.localeCompare(b.ciudad, 'es') || a.nombre.localeCompare(b.nombre, 'es'))
  const conteo = {}
  for (const u of UNIVERSIDADES) conteo[u.uso_saber11] = (conteo[u.uso_saber11] ?? 0) + 1
  const minimo = (u) => (u.puntaje_minimo && typeof u.puntaje_minimo === 'object' ? Object.entries(u.puntaje_minimo).map(([k, v]) => `${nombreMin[k] ?? k.replace(/_/g, ' ')} ${v}`).join(' · ') : '')
  return (
    <div className="space-y-3">
      <div className="card space-y-2">
        <p className="font-semibold text-brand-navy">¿Qué piden del Saber 11 las universidades?</p>
        <p className="text-sm text-gray-300">Presentar el Saber 11 es requisito legal para entrar a cualquier programa de educación superior en Colombia (Ley 1324 de 2009 y Decreto 869 de 2010). Lo que cambia entre instituciones es <b>si el puntaje decide la admisión</b> y con qué mínimo:</p>
        <div className="grid sm:grid-cols-2 gap-1.5 text-xs">
          {Object.entries(USO).map(([k, v]) => <div key={k} className="rounded-lg bg-dark-900 p-2 flex items-start gap-2"><span className="shrink-0 whitespace-nowrap"><Badge tono={v.tono}>{v.nombre}</Badge></span><span className="text-gray-300">{v.texto} <span className="text-gray-500">({conteo[k] ?? 0})</span></span></div>)}
        </div>
        <p className="text-[11px] text-gray-500">Para fijar tu meta: las públicas que admiten por puntaje definen cortes por programa (Medicina e Ingenierías suelen ser los más altos); las que tienen "puntaje mínimo" lo publican; las de examen propio no usan tu puntaje para admitir. "No verificado" significa que el sitio oficial no se pudo consultar desde el servidor: confirma en admisiones.</p>
      </div>
      <div className="card no-print grid sm:grid-cols-3 gap-2">
        <select className="input" value={ciudad} onChange={e => setCiudad(e.target.value)}><option value="">Todas las ciudades</option>{ciudades.map(c => <option key={c} value={c}>{c}</option>)}</select>
        <select className="input" value={modo} onChange={e => setModo(e.target.value)}><option value="">Todas las formas de admisión</option>{Object.entries(USO).map(([k, v]) => <option key={k} value={k}>{v.nombre}</option>)}</select>
        <button className="btn-secondary !py-2 text-sm" onClick={() => window.print()}><Printer size={16} /> Imprimir tabla</button>
      </div>
      <div className="card overflow-x-auto">
        <table className="w-full text-xs">
          <thead><tr className="text-gray-500 text-left"><th className="py-1 pr-2">Institución</th><th className="pr-2">Ciudad</th><th className="pr-2">Uso del Saber 11</th><th className="pr-2">Mínimo publicado</th><th className="pr-2">Ponderación</th></tr></thead>
          <tbody>
            {lista.map(u => { const us = USO[u.uso_saber11] ?? { nombre: u.uso_saber11, tono: 'gris' }; return (
              <tr key={u.id} className="border-t border-dark-700 align-top">
                <td className="py-1.5 pr-2"><button className="text-left font-medium hover:text-brand-blue" onClick={() => abrir(u)}>{u.nombre}</button><span className="block text-[10px] text-gray-500">{u.tipo}{noVerificada(u) ? ' · no verificado' : ''}</span></td>
                <td className="pr-2">{u.ciudad}</td>
                <td className="pr-2 whitespace-nowrap"><Badge tono={us.tono}>{us.nombre}</Badge></td>
                <td className="pr-2">{minimo(u) || <span className="text-gray-500">no publica</span>}</td>
                <td className="pr-2 text-gray-400">{u.ponderacion ? (u.ponderacion.length > 90 ? u.ponderacion.slice(0, 90) + '…' : u.ponderacion) : (u.uso_saber11 === 'ponderado' ? 'por programa (ver ficha)' : '—')}</td>
              </tr>) })}
          </tbody>
        </table>
        <p className="text-[11px] text-gray-500 mt-2">{lista.length} instituciones. Toca el nombre para ver la ficha completa con proceso, calendario y enlaces oficiales. Datos verificados en octubre de 2026; cambian cada convocatoria.</p>
      </div>
    </div>
  )
}

// ─── ¿Qué puedes estudiar? Tipos de formación después del colegio (content/futuro/formacion.json) ─
function QuePuedesEstudiar() {
  const [abierto, setAbierto] = useState(null)
  return (
    <div className="space-y-2">
      <p className="text-sm text-gray-400">Después del colegio hay más caminos que la universidad. Cada uno tiene su duración, sus requisitos y su salida laboral. Toca uno para verlo.</p>
      {FORMACION.map(t => (
        <div key={t.id} className="card">
          <button className="w-full text-left" onClick={() => setAbierto(abierto === t.id ? null : t.id)}>
            <p className="font-semibold text-brand-navy flex flex-wrap items-center gap-2">{t.nombre}{t.nivel && <Badge>{t.nivel}</Badge>}</p>
            <p className="text-xs text-gray-400 mt-0.5">{t.duracion}</p>
          </button>
          {abierto === t.id && (
            <div className="mt-2 text-sm space-y-1.5 border-t border-dark-700 pt-2">
              {[['Qué es', t.que_es], ['Requisitos', t.requisitos], ['Ventajas', t.ventajas], ['Ten en cuenta', t.limites]].filter(([, v]) => v).map(([k, v]) => <p key={k}><span className="text-gray-400">{k}:</span> <span className="text-gray-200">{v}</span></p>)}
              {t.fuente && (() => { const f = fuentePorId(t.fuente); return f ? <p className="text-xs text-gray-500">Fuente: <a className="underline" href={f.url} target="_blank" rel="noopener">{f.nombre}</a></p> : null })()}
            </div>
          )}
        </div>
      ))}
    </div>
  )
}

// ─── Carreras y trabajo: a qué se dedica cada carrera, empleabilidad y salario de enganche (OLE) ─
const pesos = (n) => n == null ? '—' : `$${Math.round(n).toLocaleString('es-CO')}`
function CarrerasYTrabajo({ inicial = null, abrirUniversidad }) {
  const [busqueda, setBusqueda] = useState('')
  const [abierta, setAbierta] = useState(() => (inicial && carreraPorId(inicial) ? inicial : null))
  const g = TRABAJO?.general ?? {}
  const q = sinTildes(busqueda)
  const areas = AREAS_CARRERAS.map(a => ({ ...a, carreras: a.carreras.filter(c => !q || sinTildes(c.nombre).includes(q) || sinTildes(a.nombre).includes(q)) })).filter(a => a.carreras.length)
  const c = abierta ? carreraPorId(abierta) : null
  // Si la carrera aún no tiene ficha laboral se muestra igual (con la nota de pendiente), para que
  // «Dónde estudiarla» funcione para todas las carreras del catálogo.
  const d = c ? (TRABAJO?.carreras?.[abierta] ?? { pendiente: 'La información laboral de esta carrera (empleabilidad y salario del OLE) aún no está cargada.' }) : null
  if (c) return (
    <div className="space-y-3">
      <button className="text-sm text-brand-blue flex items-center gap-1" onClick={() => setAbierta(null)}><ArrowLeft size={16} /> Todas las carreras</button>
      <div className="card space-y-3">
        <p className="text-lg font-bold text-brand-navy">{c.nombre}</p>
        <p className="text-xs text-gray-400">{c.area_nombre}</p>
        {d.que_hace && <p className="text-sm text-gray-200">{d.que_hace}</p>}
        {d.campos?.length > 0 && <div><p className="text-xs uppercase tracking-wide text-gray-400 mb-1">A qué te puedes dedicar</p><div className="flex flex-wrap gap-1.5">{d.campos.map(x => <Badge key={x}>{x}</Badge>)}</div></div>}
        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-xl bg-dark-900 p-3"><p className="text-xs text-gray-400">Graduados con empleo formal como empleados, al año de graduarse</p><p className={`font-bold text-brand-navy ${d.empleabilidad ? 'text-2xl' : 'text-sm text-gray-400'}`}>{d.empleabilidad ? `${d.empleabilidad.valor_pct} %` : 'Por confirmar'}</p>{d.empleabilidad && <p className="text-[11px] text-gray-500">Graduados {d.empleabilidad.graduados_2022 ? `de ${d.empleabilidad.graduados_2022.toLocaleString('es-CO')} ` : ''}en 2022 que cotizaban como dependientes en {d.empleabilidad.anio}{d.empleabilidad.nivel === 'nbc' ? ` · área «${d.empleabilidad.nbc}»` : ''}. No cuenta independientes.</p>}{d.empleabilidad?.tasa_cotizantes_informe_ole?.[0] && <p className="text-[11px] text-brand-blue mt-1">Tasa oficial OLE {d.empleabilidad.tasa_cotizantes_informe_ole[0].anio} (con independientes): {d.empleabilidad.tasa_cotizantes_informe_ole[0].valor_pct} %</p>}</div>
          <div className="rounded-xl bg-dark-900 p-3"><p className="text-xs text-gray-400">Salario típico al empezar (recién graduados)</p><p className={`font-bold text-brand-navy leading-tight ${d.salario_enganche ? 'text-lg' : 'text-sm text-gray-400'}`}>{d.salario_enganche ? (d.salario_enganche.valor_cop_max ? <>{pesos(d.salario_enganche.valor_cop)}<span className="text-gray-400 font-normal text-sm"> a </span>{pesos(d.salario_enganche.valor_cop_max)}</> : pesos(d.salario_enganche.valor_cop)) : 'Por confirmar'}</p>{d.salario_enganche && <p className="text-[11px] text-gray-500">{d.salario_enganche.rango_smmlv ? `${d.salario_enganche.rango_smmlv} de ${d.salario_enganche.anio}` : d.salario_enganche.anio}: rango donde está la mitad de los graduados (mediana), en pesos de {d.salario_enganche.anio}.{g.salario_minimo?.valor_cop ? ` Mínimo ${g.salario_minimo.anio}: ${pesos(g.salario_minimo.valor_cop)}.` : ''}</p>}</div>
        </div>
        {d.salario_enganche?.distribucion_pct && (
          <div><p className="text-xs uppercase tracking-wide text-gray-400 mb-1">Cuánto ganan los recién graduados (% de graduados en cada rango)</p>
            {Object.entries(d.salario_enganche.distribucion_pct).map(([r, pct]) => <div key={r} className="flex items-center gap-2 text-xs mb-0.5"><span className="w-36 shrink-0 text-gray-300">{r}</span><div className="flex-1 h-2 rounded-full bg-dark-700 overflow-hidden"><div className="h-full rounded-full bg-brand-blue" style={{ width: `${Math.min(100, pct)}%` }} /></div><span className="w-10 text-right tabular-nums text-gray-400">{pct} %</span></div>)}
          </div>
        )}
        {d.demanda && <p className="text-sm text-gray-300"><span className="text-gray-400">Qué tan fácil es conseguir trabajo:</span> {d.demanda}</p>}
        {d.pendiente && <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg p-2">Por confirmar: {d.pendiente}</p>}
        {d.fuentes?.length > 0 && <p className="text-[11px] text-gray-500">Fuentes: {[...new Map(d.fuentes.map(u => [new URL(u).hostname.replace('www.', ''), u])).entries()].map(([h, u]) => <a key={h} className="underline" href={u} target="_blank" rel="noopener">{h}</a>).reduce((a, b) => [a, ' · ', b])}{TRABAJO.verificado ? ` · verificado ${TRABAJO.verificado}` : ''}</p>}
      </div>
      <DondeEstudiar carrera={c} abrirUniversidad={abrirUniversidad} />
      {g.como_leer && <div className="card text-xs text-gray-400 space-y-1"><p className="font-medium text-gray-300">Cómo leer estos datos</p>{(Array.isArray(g.como_leer) ? g.como_leer : [g.como_leer]).map((t, i) => <p key={i}>{t}</p>)}</div>}
    </div>
  )
  if (!TRABAJO?.carreras) return <Vacio>La información de carreras y trabajo aún no está disponible. Mientras tanto, consulta el Observatorio Laboral para la Educación: ole.mineducacion.gov.co.</Vacio>
  return (
    <div className="space-y-3">
      <p className="text-sm text-gray-400">Para cada carrera: a qué se dedica, en qué puede trabajar, qué porcentaje de graduados consigue empleo formal como empleados y cuánto ganan al empezar, calculado con las bases oficiales del Observatorio Laboral para la Educación (OLE) y el SNIES. Son promedios nacionales: sirven para comparar carreras, no para predecir tu caso.</p>
      <div className="relative"><Search size={16} className="absolute left-3 top-3 text-gray-500" /><input className="input pl-9" placeholder="Buscar carrera" value={busqueda} onChange={e => setBusqueda(e.target.value)} /></div>
      <p className="text-[11px] text-gray-500 px-1">A la derecha de cada carrera: % de graduados con empleo formal como empleados al año de graduarse, y piso del salario típico al empezar ({TRABAJO.verificado ? `datos del OLE verificados ${TRABAJO.verificado}` : 'datos del OLE'}).</p>
      {areas.map(a => (
        <div key={a.id}>
          <p className="text-xs uppercase tracking-wide text-gray-400 mb-1 px-1">{a.nombre}</p>
          <div className="space-y-1.5">
            {a.carreras.map(c => { const d = TRABAJO.carreras[c.id]; return (
              <button key={c.id} className="card w-full text-left !py-2.5 flex items-center gap-3 hover:border-brand-blue" onClick={() => setAbierta(c.id)}>
                <div className="min-w-0 flex-1"><p className="font-medium text-brand-navy">{c.nombre}</p><p className="text-xs text-gray-400 truncate">{d?.que_hace ?? 'Información por confirmar'}</p></div>
                <div className="text-right shrink-0 text-xs"><p className="font-semibold text-brand-navy">{d?.empleabilidad ? `${d.empleabilidad.valor_pct} %` : '—'}</p><p className="text-gray-500">{d?.salario_enganche ? pesos(d.salario_enganche.valor_cop) : '—'}</p></div>
                <ChevronRight size={16} className="text-gray-500 shrink-0" />
              </button>) })}
          </div>
        </div>
      ))}
      {g.fuentes_para_consultar?.length > 0 && <div className="card text-xs text-gray-400"><p className="font-medium text-gray-300 mb-1">Consulta por tu cuenta</p>{g.fuentes_para_consultar.map((f, i) => <p key={i}><a className="underline text-brand-blue" href={f.url} target="_blank" rel="noopener">{f.nombre}</a>{f.que_ofrece ? ` · ${f.que_ofrece}` : ''}</p>)}</div>}
    </div>
  )
}

// ─── Dónde estudiar una carrera: universidades de la guía que la ofrecen (SNIES) ─
// Toca una universidad para ver su proceso de admisión completo (DetalleUniversidad).
const NIVEL_PROGRAMA = { universitaria: { nombre: 'Universitaria', tono: 'azul' }, tecnologica: { nombre: 'Tecnológica', tono: 'verde' }, tecnica: { nombre: 'Técnica profesional', tono: 'gris' } }
const programasDe = (universidadId, carreraId) => PROGRAMAS?.programas?.[universidadId]?.[carreraId] ?? []
const periodosTexto = (p) => p.periodos ? `${p.periodos} ${/trimestr/i.test(p.periodicidad ?? '') ? 'trimestres' : /mensual/i.test(p.periodicidad ?? '') ? 'meses' : /anual/i.test(p.periodicidad ?? '') ? 'años' : 'semestres'}` : null

function Programa({ p }) {
  const n = NIVEL_PROGRAMA[p.nivel] ?? { nombre: p.nivel, tono: 'gris' }
  return (
    <li className="text-sm flex flex-wrap items-center gap-x-2 gap-y-1">
      <span className="text-gray-200">{p.titulo}</span>
      <Badge tono={n.tono}>{n.nombre}</Badge>
      {p.acreditado && <Badge tono="ambar">Acreditación de alta calidad</Badge>}
      <span className="text-xs text-gray-500">{[p.ciudad, p.modalidad, periodosTexto(p)].filter(Boolean).join(' · ')}</span>
    </li>
  )
}

function DondeEstudiar({ carrera, abrirUniversidad }) {
  const [ciudad, setCiudad] = useState('')
  const [nivel, setNivel] = useState('')
  const filas = useMemo(() => UNIVERSIDADES
    .map(u => ({ u, programas: programasDe(u.id, carrera.id) }))
    .filter(f => f.programas.length)
    .sort((a, b) => a.u.ciudad.localeCompare(b.u.ciudad, 'es') || a.u.nombre.localeCompare(b.u.nombre, 'es')), [carrera.id])
  const ciudades = useMemo(() => [...new Set(filas.flatMap(f => f.programas.map(p => p.ciudad)).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es')), [filas])
  const visibles = filas
    .map(f => ({ ...f, programas: f.programas.filter(p => (!ciudad || p.ciudad === ciudad) && (!nivel || p.nivel === nivel)) }))
    .filter(f => f.programas.length)
  if (!PROGRAMAS?.programas) return null
  return (
    <div className="card space-y-3">
      <div>
        <p className="font-semibold text-brand-navy flex items-center gap-2"><GraduationCap size={18} className="text-brand-blue" /> Dónde estudiarla</p>
        <p className="text-xs text-gray-400 mt-0.5">
          {filas.length === 0
            ? 'Ninguna de las instituciones de esta guía ofrece un programa de pregrado con este título según el SNIES. Busca en otras instituciones en el buscador oficial del SNIES.'
            : `${filas.length} ${filas.length === 1 ? 'institución de esta guía la ofrece' : 'instituciones de esta guía la ofrecen'}. Toca una para ver, paso a paso, cómo entrar.`}
        </p>
      </div>
      {filas.length > 0 && (
        <div className="grid grid-cols-2 gap-2">
          <select className="input !py-2 text-sm" value={ciudad} onChange={e => setCiudad(e.target.value)} aria-label="Ciudad">
            <option value="">Todas las ciudades</option>
            {ciudades.map(c => <option key={c} value={c}>{c}</option>)}
          </select>
          <select className="input !py-2 text-sm" value={nivel} onChange={e => setNivel(e.target.value)} aria-label="Nivel de formación">
            <option value="">Cualquier nivel</option>
            {Object.entries(NIVEL_PROGRAMA).map(([k, v]) => <option key={k} value={k}>{v.nombre}</option>)}
          </select>
        </div>
      )}
      {filas.length > 0 && visibles.length === 0 && <p className="text-sm text-gray-400">Ninguna con esos filtros.</p>}
      <ul className="space-y-2">
        {visibles.map(({ u, programas }) => { const us = USO[u.uso_saber11] ?? { nombre: u.uso_saber11, tono: 'gris' }; return (
          <li key={u.id} className="rounded-xl border border-dark-700 bg-dark-900 p-3 space-y-2">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="font-semibold text-brand-navy leading-tight">{u.nombre}{u.sigla ? <span className="text-gray-400 font-normal"> · {u.sigla}</span> : null}</p>
                <p className="text-xs text-gray-400 flex items-center gap-1 mt-0.5"><MapPin size={12} /> {u.ciudad}{u.departamento ? `, ${u.departamento}` : ''} · {u.tipo}</p>
              </div>
              <span className="shrink-0 whitespace-nowrap"><Badge tono={us.tono}>{us.nombre}</Badge></span>
            </div>
            <ul className="space-y-1">{programas.map((p, i) => <Programa key={i} p={p} />)}</ul>
            <button className="btn-primary !py-2 text-sm w-full sm:w-auto" onClick={() => { abrirUniversidad?.({ universidad: u, carrera: carrera.id }); window.scrollTo(0, 0) }}>
              Cómo entrar a esta universidad <ChevronRight size={16} />
            </button>
          </li>) })}
      </ul>
      <p className="text-[11px] text-gray-500">
        Fuente: SNIES (Ministerio de Educación, datos abiertos), programas de pregrado activos, consulta del {PROGRAMAS._generado ?? 's. f.'}. El cruce entre título y carrera es aproximado y la oferta cambia cada semestre: confirma el programa en la página de admisiones de la institución.
        {' '}<a className="underline text-brand-blue" href="https://snies.mineducacion.gov.co/consultasnies/programa" target="_blank" rel="noreferrer">Buscar más programas en el SNIES</a>
      </p>
    </div>
  )
}

// En la ficha de una universidad: qué carreras del catálogo ofrece, con la carrera desde la que se llegó resaltada.
function ProgramasDeUniversidad({ u, destacada }) {
  const [verTodas, setVerTodas] = useState(false)
  const porCarrera = PROGRAMAS?.programas?.[u.id]
  if (!porCarrera) return null
  const carreras = Object.keys(porCarrera).map(carreraPorId).filter(Boolean).sort((a, b) => (a.id === destacada ? -1 : b.id === destacada ? 1 : a.nombre.localeCompare(b.nombre, 'es')))
  if (!carreras.length) return null
  const lista = verTodas || !destacada ? carreras : carreras.filter(c => c.id === destacada)
  return (
    <div className="card space-y-2">
      <p className="font-medium flex items-center gap-2"><GraduationCap size={18} className="text-brand-blue" /> {destacada ? 'La carrera que buscas aquí' : `Carreras de la guía que ofrece (${carreras.length})`}</p>
      {lista.map(c => (
        <div key={c.id} className={`rounded-xl p-3 ${c.id === destacada ? 'bg-sky-50 border border-sky-200' : 'bg-dark-900 border border-dark-700'}`}>
          <p className="font-semibold text-brand-navy text-sm">{c.nombre}</p>
          <ul className="mt-1 space-y-1">{porCarrera[c.id].map((p, i) => <Programa key={i} p={p} />)}</ul>
        </div>
      ))}
      {destacada && carreras.length > 1 && (
        <button className="text-sm text-brand-blue" onClick={() => setVerTodas(v => !v)}>{verTodas ? 'Ver solo la carrera que buscas' : `Ver las otras ${carreras.length - 1} carreras de la guía que ofrece`}</button>
      )}
      <p className="text-[11px] text-gray-500">Según el SNIES ({PROGRAMAS._generado ?? 's. f.'}), programas de pregrado activos. Confirma la oferta vigente en admisiones.</p>
    </div>
  )
}
