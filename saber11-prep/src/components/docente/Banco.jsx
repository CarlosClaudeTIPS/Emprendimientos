import { useEffect, useState } from 'react'
import { Plus, Upload, Download, Copy, Archive, List, LayoutList } from 'lucide-react'
import { puedeEditar } from '../../lib/roles'
import { listarPreguntas, guardarPregunta } from '../../lib/banco'
import { db } from '../../lib/db'
import { taxonomia, nombrePrueba, nombreCompetencia, competenciasDe } from '../../lib/taxonomia'
import { TEMAS, temasDe, subtemaPorId, nombreSubtema, nombreTema } from '../../lib/temas'
import Fichas from './Fichas'
import { ir } from '../../lib/nav'
import { LISTA_EXAMENES } from '../../lib/examenes-config'
import PreguntaVista from '../PreguntaVista'
import { Titulo, Badge, Vacio } from '../ui'
import ImportarPreguntas from './ImportarPreguntas'
import { FileText } from 'lucide-react'

// ─── Banco de preguntas (CMS interno) ────────────────────────────────────────
// Ver, filtrar, editar (JSON), duplicar, archivar, aprobar, importar y exportar.

export default function Banco({ usuario, params = {} }) {
  const [lista, setLista] = useState([])
  const [f, setF] = useState({ prueba: '', competencia: '', habilidad: '', estado: 'todas', buscar: '', clasificacion: '', tema_id: '', subtema_id: '' })
  const [abierta, setAbierta] = useState(null)
  const [edicion, setEdicion] = useState(null) // texto JSON
  const [error, setError] = useState('')
  const [importando, setImportando] = useState(false)
  // 'tarjetas': una tarjeta por pregunta, se abre al tocarla.
  // 'corrida': todas seguidas y numeradas (1, 2, 3…) para revisarlas de una ojeada.
  const [vista, setVista] = useState(() => { try { return localStorage.getItem('banco_vista') || 'tarjetas' } catch { return 'tarjetas' } })
  const [conExplicaciones, setConExplicaciones] = useState(false)
  const [limite, setLimite] = useState(100) // la vista corrida se muestra por tandas para no cargar el celular
  const cambiarVista = (v) => { setVista(v); try { localStorage.setItem('banco_vista', v) } catch {} }
  const editable = puedeEditar(usuario)
  const tax = taxonomia()


  const cargar = async () => setLista(await listarPreguntas(f))
  useEffect(() => { cargar(); setLimite(100) }, [JSON.stringify(f)])

  const abrirEdicion = (p) => { setAbierta(p.id); setEdicion(JSON.stringify(p, null, 2)); setError('') }

  const guardarEdicion = async () => {
    try {
      const p = JSON.parse(edicion)
      if (!p.id || !p.opciones?.length) throw new Error('Faltan campos obligatorios (id, opciones)')
      if (p.opciones.filter(o => o.correcta).length !== 1) throw new Error('Debe haber exactamente una opción correcta')
      for (const o of p.opciones) if (!o.correcta && !o.explicacion) throw new Error(`La opción ${o.clave} necesita explicación`)
      await guardarPregunta(p)
      setEdicion(null); setAbierta(null); cargar()
    } catch (e) { setError(e.message) }
  }

  const duplicar = async (p) => {
    const nuevo = { ...p, id: `${p.id}-copia-${Date.now().toString(36)}`, estado: 'borrador', origen: p.origen === 'oficial' ? 'estilo' : p.origen, fuente: { ...p.fuente, url: p.origen === 'oficial' ? null : p.fuente?.url } }
    await guardarPregunta(nuevo); cargar()
  }

  const cambiarEstado = async (p, estado) => { await guardarPregunta({ ...p, estado }); cargar() }

  const importar = async (archivo) => {
    try {
      const texto = await archivo.text()
      const datos = JSON.parse(texto)
      const arr = Array.isArray(datos) ? datos : [datos]
      let n = 0
      for (const p of arr) { if (p.id && p.opciones) { await guardarPregunta({ ...p, estado: p.estado ?? 'pendiente', origen: p.origen ?? 'generada' }); n++ } }
      alert(`${n} pregunta(s) importadas (quedan en revisión salvo que traigan estado).`); cargar()
    } catch (e) { alert('Archivo inválido: ' + e.message) }
  }

  const exportar = async () => {
    const todas = await db.preguntas.toArray()
    const blob = new Blob([JSON.stringify(todas, null, 2)], { type: 'application/json' })
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'banco-saber11.json'; a.click()
  }

  const nueva = () => {
    const plantilla = {
      id: `NUEVA-${Date.now().toString(36)}`, prueba: f.prueba || 'matematicas', origen: 'estilo', fuente: { nombre: 'Elaboración propia', url: null, anio: new Date().getFullYear() },
      competencia: f.competencia || tax.competencias.find(c => c.prueba === (f.prueba || 'matematicas'))?.id, componente: null, afirmacion: '', evidencia: '', habilidad: 'interpretar', tema: '', subtema: '', dificultad: 2,
      contexto: '', estimulo: null, enunciado: '', opciones: ['A', 'B', 'C', 'D'].map((c, i) => ({ clave: c, texto: '', correcta: i === 0, explicacion: '', tipo_error: i === 0 ? null : 'interpretacion', diagnostico: i === 0 ? null : 'probable', razon_frecuente: i === 0 ? null : '' })),
      explicacion: '', que_identificar: '', que_revisar: '', refuerzo_ids: [], recurso_ids: [], tiempo_sugerido_seg: 120, etiquetas: [], estado: 'borrador',
    }
    setAbierta(plantilla.id); setEdicion(JSON.stringify(plantilla, null, 2)); setError('')
  }

  if (params.ver === 'fichas') return (
    <div className="space-y-4">
      <Titulo sub="Glosario por tema y subtema" accion={<button className="btn-secondary !py-1.5 text-xs" onClick={() => ir('banco')}>Preguntas</button>}>Fichas</Titulo>
      <Fichas usuario={usuario} params={params} />
    </div>
  )
  return (
    <div className="space-y-4">
      <Titulo sub={`${lista.length} preguntas`} accion={<div className="flex gap-1 flex-wrap justify-end">
        <button className="btn-ghost !px-2 text-xs" onClick={() => ir('banco', { ver: 'fichas' })}>Fichas</button>
        <button className="btn-ghost !px-2" title={vista === 'corrida' ? 'Ver como tarjetas' : 'Ver todas seguidas (1, 2, 3…)'} aria-label={vista === 'corrida' ? 'Ver como tarjetas' : 'Ver todas seguidas'} onClick={() => cambiarVista(vista === 'corrida' ? 'tarjetas' : 'corrida')}>{vista === 'corrida' ? <LayoutList size={16} /> : <List size={16} />}</button>
        <button className="btn-ghost !px-2" title="Exportar" aria-label="Exportar banco" onClick={exportar}><Download size={16} /></button>
        {editable && <label className="btn-ghost !px-2 cursor-pointer" title="Importar JSON"><Upload size={16} /><input type="file" accept=".json" className="hidden" onChange={e => e.target.files[0] && importar(e.target.files[0])} /></label>}
        {editable && <button className="btn-secondary" onClick={() => setImportando(true)}><FileText size={16} /> Importar</button>}
        {editable && <button className="btn-secondary" onClick={nueva}><Plus size={16} /> Nueva</button>}
      </div>}>Banco de preguntas</Titulo>

      <div className="grid grid-cols-2 gap-2">
        <select className="input" value={f.prueba} onChange={e => setF({ ...f, prueba: e.target.value, competencia: '' })}><option value="">Todas las pruebas (Saber 11)</option>{tax.pruebas.map(p => <option key={p.id} value={p.id}>{p.nombre}</option>)}{LISTA_EXAMENES.map(ex => <optgroup key={ex.id} label={`Examen ${ex.corto}`}>{ex.componentes.map(c => <option key={c.id} value={c.id}>{c.nombre}</option>)}</optgroup>)}</select>
        <select className="input" value={f.competencia} onChange={e => setF({ ...f, competencia: e.target.value })}><option value="">Toda competencia</option>{(f.prueba ? competenciasDe(f.prueba) : tax.competencias).map(c => <option key={c.id} value={c.id}>{c.nombre}</option>)}</select>
        <select className="input" value={f.habilidad} onChange={e => setF({ ...f, habilidad: e.target.value })}><option value="">Toda habilidad</option>{tax.habilidades.map(h => <option key={h.id} value={h.id}>{h.nombre}</option>)}</select>
        <select className="input" value={f.estado} onChange={e => setF({ ...f, estado: e.target.value })}><option value="todas">Todos los estados</option>{['aprobada', 'pendiente', 'borrador', 'archivada'].map(e => <option key={e} value={e}>{e}</option>)}</select>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <select className="input" value={f.clasificacion} onChange={e => setF({ ...f, clasificacion: e.target.value })}>
          <option value="">Clasificación por temas: todas</option>
          <option value="sin_clasificar">Sin clasificar (sin subtema)</option>
          <option value="por_revisar">Por revisar (asignación automática)</option>
        </select>
        <select className="input" value={f.subtema_id ? `s:${f.subtema_id}` : f.tema_id ? `t:${f.tema_id}` : ''} onChange={e => { const v = e.target.value; setF({ ...f, tema_id: v.startsWith('t:') ? v.slice(2) : '', subtema_id: v.startsWith('s:') ? v.slice(2) : '' }) }}>
          <option value="">Todos los temas</option>
          {(f.prueba ? temasDe(f.prueba) : TEMAS).map(t => <optgroup key={t.id} label={`${nombrePrueba(t.prueba)} · ${t.nombre}`}><option value={`t:${t.id}`}>{t.nombre} (todo el tema)</option>{t.subtemas.map(s => <option key={s.id} value={`s:${s.id}`}>— {s.nombre}</option>)}</optgroup>)}
        </select>
      </div>
      <input className="input" placeholder="Buscar por id, enunciado, tema…" value={f.buscar} onChange={e => setF({ ...f, buscar: e.target.value })} />
      <ResumenClasificacion onIr={(c) => setF({ ...f, clasificacion: c, estado: 'todas' })} />

      {importando && <ImportarPreguntas usuario={usuario} onCerrar={() => setImportando(false)} onGuardado={() => { setF({ ...f, estado: 'pendiente' }); cargar() }} />}

      {edicion != null && (
        <div className="card space-y-2">
          <p className="font-medium">Editar {abierta}</p>
          <p className="text-xs text-gray-500">Formato: ver content/ESQUEMA-PREGUNTA.md. Cada distractor necesita explicación, tipo_error y diagnostico.</p>
          <textarea className="input font-mono text-xs" rows="22" value={edicion} onChange={e => setEdicion(e.target.value)} spellCheck="false" />
          {error && <p className="text-sm text-brand-red">{error}</p>}
          <div className="flex gap-2"><button className="btn-primary flex-1" onClick={guardarEdicion}>Guardar</button><button className="btn-secondary flex-1" onClick={() => { setEdicion(null); setAbierta(null) }}>Cancelar</button></div>
        </div>
      )}

      <ConteoExamenes onIr={(prueba, competencia) => setF({ ...f, prueba, competencia, estado: 'todas' })} />

      {lista.length === 0 && <Vacio>Sin preguntas con esos filtros.</Vacio>}

      {vista === 'corrida' && lista.length > 0 && (
        <div className="space-y-3">
          <div className="card !py-2.5 flex flex-wrap items-center justify-between gap-2 text-sm no-print">
            <span className="text-gray-400">Todas seguidas, numeradas. La respuesta correcta va marcada en verde.</span>
            <div className="flex items-center gap-3">
              <label className="flex items-center gap-1.5 cursor-pointer"><input type="checkbox" checked={conExplicaciones} onChange={e => setConExplicaciones(e.target.checked)} /> Con explicaciones</label>
              <button className="btn-ghost !py-1 text-xs" onClick={() => window.print()}>Imprimir</button>
            </div>
          </div>
          {lista.slice(0, limite).map((p, i) => (
            <div key={p.id} id={`p-${p.id}`} className="card p-3 sm:p-4">
              <div className="flex flex-wrap items-center gap-1.5 text-xs mb-2">
                <span className="w-7 h-7 rounded-full bg-brand-navy text-[#ffffff] font-bold flex items-center justify-center shrink-0">{i + 1}</span>
                <span className="font-mono text-gray-400">{p.id}</span>
                <Badge tono="morado">{nombrePrueba(p.prueba)}</Badge>
                <Badge>{nombreCompetencia(p.competencia)}</Badge>
                <Badge tono="azul">dif. {p.dificultad}</Badge>
                <Badge tono={p.estado === 'aprobada' ? 'verde' : p.estado === 'archivada' ? 'gris' : 'ambar'}>{p.estado}</Badge>
                {(p.etiquetas ?? []).includes('revisar') && <Badge tono="rojo">revisar</Badge>}
                {(p.etiquetas ?? []).includes('sin_clave') && <Badge tono="rojo">sin clave</Badge>}
                {editable && <button className="ml-auto text-xs font-semibold text-brand-blue no-print" onClick={() => { cambiarVista('tarjetas'); abrirEdicion(p) }}>Editar</button>}
              </div>
              <PreguntaVista pregunta={p} elegida={null} modo="revisar" mostrarMeta={false} />
              {conExplicaciones && (
                <div className="text-xs text-gray-400 space-y-1 mt-2 border-t border-dark-700 pt-2">
                  {p.opciones.map(o => <p key={o.clave}><span className="text-gray-200">{o.clave}{o.correcta ? ' ✔' : ''}:</span> {o.explicacion}{o.tipo_error ? ` (${o.tipo_error}, ${o.diagnostico})` : ''}</p>)}
                  {p.explicacion && <p><span className="text-gray-200">Explicación:</span> {p.explicacion}</p>}
                </div>
              )}
            </div>
          ))}
          {lista.length > limite && (
            <div className="flex gap-2 no-print">
              <button className="btn-secondary flex-1" onClick={() => setLimite(l => l + 100)}>Mostrar 100 más ({limite} de {lista.length})</button>
              <button className="btn-ghost" onClick={() => setLimite(lista.length)}>Ver todas</button>
            </div>
          )}
        </div>
      )}

      <div className={`space-y-2 ${vista === 'corrida' ? 'hidden' : ''}`}>
        {lista.map(p => (
          <div key={p.id} className="card p-3">
            <button className="w-full text-left" onClick={() => setAbierta(abierta === p.id && edicion == null ? null : p.id)}>
              <div className="flex flex-wrap gap-1.5 text-xs mb-1">
                <span className="font-mono text-gray-400">{p.id}</span>
                <Badge tono="morado">{nombrePrueba(p.prueba)}</Badge>
                <Badge>{nombreCompetencia(p.competencia)}</Badge>
                <Badge tono="azul">dif. {p.dificultad}</Badge>
                <Badge tono={p.estado === 'aprobada' ? 'verde' : p.estado === 'archivada' ? 'gris' : 'ambar'}>{p.estado}</Badge>
                {p.origen !== 'estilo' && <Badge tono={p.origen === 'oficial' ? 'verde' : 'ambar'}>{p.origen}</Badge>}
                {p.editada_local && <Badge>editada</Badge>}
                {(p.etiquetas ?? []).includes('afirmacion_por_verificar') && <Badge tono="ambar">afirmación por verificar</Badge>}
                {(p.etiquetas ?? []).includes('revisar') && <Badge tono="rojo">revisar</Badge>}
                {(p.etiquetas ?? []).includes('sin_clave') && <Badge tono="rojo">sin clave</Badge>}
              </div>
              <p className="text-sm text-gray-200 line-clamp-2">{p.enunciado}</p>
              <p className="text-xs text-gray-500">{p.tema}{p.subtema ? ` · ${p.subtema}` : ''}</p>
              {!p.examen && <p className="text-xs mt-0.5">{p.subtema_id
                ? <span className="text-brand-blue">{nombreTema(subtemaPorId(p.subtema_id)?.tema_id)} › {nombreSubtema(p.subtema_id)}{(p.etiquetas ?? []).includes('clasificacion_revisar') ? <span className="text-amber-700"> · por revisar</span> : null}</span>
                : <span className="text-brand-red font-medium">Sin clasificar por tema</span>}</p>}
            </button>
            {editable && !p.examen && (abierta === p.id || !p.subtema_id || (p.etiquetas ?? []).includes('clasificacion_revisar')) && edicion == null && (
              <AsignarSubtema pregunta={p} onGuardado={cargar} />
            )}
            {abierta === p.id && edicion == null && (
              <div className="mt-3 border-t border-dark-700 pt-3 space-y-3">
                <PreguntaVista pregunta={p} elegida={null} modo="revisar" mostrarMeta={false} />
                <div className="text-xs text-gray-400 space-y-1">
                  {p.opciones.map(o => <p key={o.clave}><span className="text-gray-200">{o.clave}{o.correcta ? ' ✔' : ''}:</span> {o.explicacion}{o.tipo_error ? ` (${o.tipo_error}, ${o.diagnostico})` : ''}</p>)}
                  <p><span className="text-gray-200">Afirmación:</span> {p.afirmacion}</p>
                  <p><span className="text-gray-200">Evidencia:</span> {p.evidencia}</p>
                  <p><span className="text-gray-200">Fuente:</span> {p.fuente?.nombre}{p.fuente?.url ? ` · ${p.fuente.url}` : ''}</p>
                </div>
                {editable && <div className="flex flex-wrap gap-2">
                  <button className="btn-secondary !py-1.5 text-xs" onClick={() => abrirEdicion(p)}>Editar</button>
                  <button className="btn-secondary !py-1.5 text-xs" onClick={() => duplicar(p)}><Copy size={14} /> Duplicar</button>
                  {p.estado !== 'aprobada' && <button className="btn-secondary !py-1.5 text-xs" onClick={() => cambiarEstado(p, 'aprobada')}>Aprobar</button>}
                  {p.estado !== 'archivada' && <button className="btn-ghost !py-1.5 text-xs" onClick={() => cambiarEstado(p, 'archivada')}><Archive size={14} /> Archivar</button>}
                  {p.estado === 'archivada' && <button className="btn-ghost !py-1.5 text-xs" onClick={() => cambiarEstado(p, 'pendiente')}>Restaurar</button>}
                </div>}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}

// Preguntas aprobadas por subhabilidad en cada examen propio; avisa cuando hay menos de 20.
const MINIMO_SUBHABILIDAD = 20
function ConteoExamenes({ onIr }) {
  const [conteo, setConteo] = useState(null)
  const [abierto, setAbierto] = useState(false)
  useEffect(() => { (async () => { const todas = await listarPreguntas({ estado: 'todas', examen: 'todos' }); const c = {}; for (const p of todas) { if (!p.examen) continue; const k = p.competencia; c[k] ??= { aprobadas: 0, borrador: 0 }; if (p.estado === 'aprobada') c[k].aprobadas++; else if (p.estado !== 'archivada') c[k].borrador++ } setConteo(c) })() }, [])
  if (!conteo) return null
  const faltantes = LISTA_EXAMENES.flatMap(ex => ex.componentes.flatMap(c => c.subhabilidades.map(s => ({ ex, c, s, n: conteo[`${c.id}.${s.id}`]?.aprobadas ?? 0, b: conteo[`${c.id}.${s.id}`]?.borrador ?? 0 })))).filter(x => x.n < MINIMO_SUBHABILIDAD)
  return (
    <div className="card !py-2.5 text-sm">
      <button className="w-full text-left flex items-center justify-between gap-2" onClick={() => setAbierto(a => !a)}>
        <span className="font-medium">Exámenes de admisión: preguntas aprobadas por subhabilidad</span>
        <Badge tono={faltantes.length ? 'ambar' : 'verde'}>{faltantes.length ? `${faltantes.length} con menos de ${MINIMO_SUBHABILIDAD}` : 'todas con 20 o más'}</Badge>
      </button>
      {abierto && LISTA_EXAMENES.map(ex => (
        <div key={ex.id} className="mt-2">
          <p className="text-xs uppercase tracking-wide text-gray-400">{ex.corto}</p>
          {ex.componentes.map(c => (
            <div key={c.id} className="flex flex-wrap gap-1 mt-1">
              <span className="text-xs text-gray-300 w-full">{c.nombre}</span>
              {c.subhabilidades.map(s => { const k = `${c.id}.${s.id}`; const n = conteo[k]?.aprobadas ?? 0; const b = conteo[k]?.borrador ?? 0; return <button key={s.id} className={`badge border px-2 py-0.5 ${n < MINIMO_SUBHABILIDAD ? 'border-amber-300 text-amber-700' : 'border-dark-600 text-gray-400'}`} title="Ver estas preguntas" onClick={() => onIr(c.id, k)}>{s.nombre}: {n}{b ? ` (+${b} por revisar)` : ''}</button> })}
            </div>
          ))}
        </div>
      ))}
    </div>
  )
}


// Asignar o confirmar el subtema de una pregunta (área → tema → subtema) sin abrir el JSON.
function AsignarSubtema({ pregunta, onGuardado }) {
  const actual = subtemaPorId(pregunta.subtema_id)
  const [temaId, setTemaId] = useState(actual?.tema_id ?? '')
  const [subtemaId, setSubtemaId] = useState(pregunta.subtema_id ?? '')
  const [guardando, setGuardando] = useState(false)
  const temas = temasDe(pregunta.prueba)
  const porRevisar = (pregunta.etiquetas ?? []).includes('clasificacion_revisar')
  const guardar = async (id) => {
    setGuardando(true)
    const etiquetas = (pregunta.etiquetas ?? []).filter(e => e !== 'clasificacion_revisar')
    await guardarPregunta({ ...pregunta, subtema_id: id, etiquetas })
    setGuardando(false); onGuardado?.()
  }
  return (
    <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
      <span className="text-gray-400">{porRevisar ? 'Confirma el tema:' : 'Tema:'}</span>
      <select className="input !w-auto !py-1 text-xs" value={temaId} onChange={e => { setTemaId(e.target.value); setSubtemaId('') }}>
        <option value="">Tema…</option>{temas.map(t => <option key={t.id} value={t.id}>{t.nombre}</option>)}
      </select>
      <select className="input !w-auto !py-1 text-xs" value={subtemaId} disabled={!temaId} onChange={e => setSubtemaId(e.target.value)}>
        <option value="">Subtema…</option>{(temas.find(t => t.id === temaId)?.subtemas ?? []).map(s => <option key={s.id} value={s.id}>{s.nombre}</option>)}
      </select>
      <button className="btn-primary !py-1 text-xs" disabled={!subtemaId || guardando || (subtemaId === pregunta.subtema_id && !porRevisar)} onClick={() => guardar(subtemaId)}>
        {porRevisar && subtemaId === pregunta.subtema_id ? 'Confirmar' : 'Guardar'}
      </button>
    </div>
  )
}

// Cuántas preguntas del Saber 11 están sin clasificar o por revisar; atajo a verlas.
function ResumenClasificacion({ onIr }) {
  const [n, setN] = useState(null)
  useEffect(() => { (async () => {
    const todas = await listarPreguntas({ estado: 'todas' })
    setN({ sin: todas.filter(p => !p.subtema_id).length, revisar: todas.filter(p => (p.etiquetas ?? []).includes('clasificacion_revisar')).length, total: todas.length })
  })() }, [])
  if (!n || (n.sin === 0 && n.revisar === 0)) return null
  return (
    <div className="card !py-2.5 text-sm flex flex-wrap items-center gap-2">
      <span className="text-gray-300">Clasificación por temas:</span>
      {n.sin > 0 && <button className="badge border border-red-300 text-red-700 bg-red-50 px-2" onClick={() => onIr('sin_clasificar')}>{n.sin} sin clasificar</button>}
      {n.revisar > 0 && <button className="badge border border-amber-300 text-amber-800 bg-amber-50 px-2" onClick={() => onIr('por_revisar')}>{n.revisar} por revisar</button>}
      <span className="text-xs text-gray-500">de {n.total}. Las que no tienen subtema siguen saliendo en simulacros, pero no en la práctica por tema.</span>
    </div>
  )
}
