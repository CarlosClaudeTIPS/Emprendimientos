import { useEffect, useState } from 'react'
import { intentosDe, preguntasVistas } from '../../lib/datos'
import { listarPreguntas, preguntaVerificacion } from '../../lib/banco'
import { evaluar } from '../../lib/feedback'
import { presentar, letraDe } from '../../lib/presentar'
import { ir } from '../../lib/nav'
import { examenPorId } from '../../lib/examenes-config'
import PreguntaVista from '../PreguntaVista'
import Retro from '../Retro'
import { Titulo, Badge, Vacio, fechaCorta } from '../ui'
import { nombreTipoError, nombreHabilidad, nombrePrueba, nombreDiagnostico, taxonomia } from '../../lib/taxonomia'
import { TEMAS, subtemaPorId, nombreSubtema } from '../../lib/temas'
import { subtemaDeIntento } from '../../lib/avance-temas'

// ─── Bitácora "Mis errores" ──────────────────────────────────────────────────
// Qué fallé, cuándo, por qué (según la evidencia disponible), qué habilidad,
// qué recurso, y si después resolví algo similar.

export default function MisErrores({ usuario, params = {} }) {
  const examen = params.examen ?? 'icfes'
  const [datos, setDatos] = useState(null)
  const [filtro, setFiltro] = useState('')
  const [tema, setTema] = useState(params.subtema ? `s:${params.subtema}` : params.tema ? `t:${params.tema}` : '')
  const [abierto, setAbierto] = useState(null)

  useEffect(() => {
    (async () => {
      const [intentos, preguntas] = await Promise.all([intentosDe(usuario.id, { examen }), listarPreguntas({ estado: 'todas', examen })])
      const porId = Object.fromEntries(preguntas.map(p => [p.id, p]))
      const ordenados = [...intentos].sort((a, b) => (a.fecha < b.fecha ? 1 : -1))
      // Último intento por pregunta: si la última vez acertó, el error está "superado"
      const ultimo = {}
      for (const i of ordenados) if (!ultimo[i.pregunta_id]) ultimo[i.pregunta_id] = i
      const errores = ordenados.filter(i => !i.correcta && porId[i.pregunta_id]).map(i => {
        const p = porId[i.pregunta_id]
        const refuerzoOk = (p.refuerzo_ids ?? []).some(r => ultimo[r]?.correcta)
        return { intento: i, pregunta: p, superado: ultimo[i.pregunta_id]?.correcta === true, refuerzoOk }
      })
      setDatos({ errores, porId })
    })()
  }, [usuario.id, examen])

  if (!datos) return <p className="text-sm text-gray-400">Cargando…</p>
  const tipos = [...new Set(datos.errores.map(e => e.intento.tipo_error).filter(Boolean))]
  const subtemaDe = (e) => subtemaDeIntento(e.intento, datos.porId)
  const enTema = (e) => !tema || (tema.startsWith('s:') ? subtemaDe(e) === tema.slice(2) : subtemaPorId(subtemaDe(e))?.tema_id === tema.slice(2))
  // Solo se ofrecen los temas y subtemas en los que hay errores registrados.
  const subtemasConError = new Set(datos.errores.map(subtemaDe).filter(Boolean))
  const temasConError = TEMAS.filter(t => t.subtemas.some(s => subtemasConError.has(s.id)))
  const lista = datos.errores.filter(e => (!filtro || e.intento.tipo_error === filtro) && enTema(e))
  const pendientes = datos.errores.filter(e => !e.superado).length

  return (
    <div className="space-y-4">
      <Titulo volver={examen !== 'icfes'} sub={`${datos.errores.length} errores registrados · ${pendientes} sin superar`}>{examen === 'icfes' ? 'Mis errores' : `Mis errores · ${examenPorId(examen)?.corto ?? examen}`}</Titulo>

      {tipos.length > 0 && (
        <div className="flex gap-1.5 overflow-x-auto pb-1 -mx-4 px-4">
          <button onClick={() => setFiltro('')} className={`badge shrink-0 border ${!filtro ? 'border-brand-blue text-white' : 'border-dark-600 text-gray-400'}`}>Todos</button>
          {tipos.map(t => <button key={t} onClick={() => setFiltro(t)} className={`badge shrink-0 border ${filtro === t ? 'border-brand-blue text-white' : 'border-dark-600 text-gray-400'}`}>{nombreTipoError(t)} ({datos.errores.filter(e => e.intento.tipo_error === t).length})</button>)}
        </div>
      )}

      {temasConError.length > 0 && (
        <select className="input" value={tema} onChange={e => setTema(e.target.value)} aria-label="Filtrar por tema">
          <option value="">Todos los temas</option>
          {temasConError.map(t => <optgroup key={t.id} label={`${nombrePrueba(t.prueba)} · ${t.nombre}`}><option value={`t:${t.id}`}>{t.nombre} (todo el tema)</option>{t.subtemas.filter(s => subtemasConError.has(s.id)).map(s => <option key={s.id} value={`s:${s.id}`}>— {s.nombre} ({datos.errores.filter(e => subtemaDe(e) === s.id).length})</option>)}</optgroup>)}
        </select>
      )}
      {tema.startsWith('s:') && <button className="btn-secondary w-full" onClick={() => ir('practica', { subtemas: tema.slice(2), n: 5, _t: Date.now() })}>Practicar «{nombreSubtema(tema.slice(2))}» con preguntas nuevas</button>}
      {lista.length === 0 && <Vacio>{datos.errores.length ? 'Sin errores con ese filtro.' : 'Todavía no hay errores registrados. Cuando falles una pregunta, aquí quedará la explicación para volver a revisarla.'}</Vacio>}

      <div className="space-y-2">
        {lista.map(({ intento: i, pregunta: p, superado, refuerzoOk }) => (
          <div key={i.uid} className="card p-3">
            <button className="w-full text-left" onClick={() => setAbierto(abierto === i.uid ? null : i.uid)}>
              <div className="flex flex-wrap items-center gap-1.5 text-xs mb-1">
                <Badge tono="morado">{nombrePrueba(p.prueba)}</Badge>
                {i.tipo_error && <Badge tono={i.diagnostico === 'confirmado' ? 'rojo' : i.diagnostico === 'probable' ? 'ambar' : 'gris'}>{nombreTipoError(i.tipo_error)} · {nombreDiagnostico(i.diagnostico).toLowerCase()}</Badge>}
                <Badge tono="azul">{nombreHabilidad(p.habilidad)}</Badge>
                {superado && <Badge tono="verde">superado</Badge>}
                {!superado && refuerzoOk && <Badge tono="verde">refuerzo resuelto</Badge>}
                <span className="text-gray-500 ml-auto">{fechaCorta(i.fecha)} · {i.modo}</span>
              </div>
              <p className="text-sm text-gray-200 line-clamp-2">{p.enunciado}</p>
              <p className="text-xs text-gray-500 mt-1">Elegiste {letraDe(presentar(p, { orden: i.orden_opciones }), i.opcion) ?? '—'} · correcta {presentar(p, { orden: i.orden_opciones }).opciones.find(o => o.correcta).clave}{i.razon ? ` · “${i.razon.texto}”` : ''}</p>
            </button>
            {abierto === i.uid && (
              <div className="mt-3 border-t border-dark-700 pt-3 space-y-3">
                <PreguntaVista pregunta={presentar(p, { orden: i.orden_opciones })} elegida={letraDe(presentar(p, { orden: i.orden_opciones }), i.opcion)} modo="revisar" mostrarMeta={false} />
                <Retro pregunta={presentar(p, { orden: i.orden_opciones })} evaluacion={evaluar(presentar(p, { orden: i.orden_opciones }), letraDe(presentar(p, { orden: i.orden_opciones }), i.opcion), { tiempoSeg: i.tiempo_seg, razon: i.razon })} intento={i} onRefuerzo={(id) => ir('practica', { ids: id, modo: 'refuerzo', de: i.uid })} onVerificar={async (q, it) => { const nueva = await preguntaVerificacion(q, { vistas: await preguntasVistas(usuario.id), usuario }); if (!nueva) return alert('Ya respondiste todas las preguntas disponibles de esta competencia.'); ir('practica', { ids: nueva.id, modo: 'verificacion', de: it?.uid }) }} />
                <button className="btn-secondary w-full" onClick={() => ir('practica', { ids: p.id, modo: 'refuerzo' })}>Volver a intentar esta pregunta</button>
              </div>
            )}
          </div>
        ))}
      </div>

      {pendientes > 0 && (
        <button className="btn-primary w-full" onClick={() => ir('practica', { ids: [...new Set(datos.errores.filter(e => !e.superado).map(e => e.pregunta.id))].slice(0, 8).join(','), modo: 'refuerzo' })}>
          Repasar {Math.min(8, pendientes)} errores sin superar
        </button>
      )}
    </div>
  )
}
