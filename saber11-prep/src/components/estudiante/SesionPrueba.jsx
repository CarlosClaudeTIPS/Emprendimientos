import { useEffect, useRef, useState } from 'react'
import { Clock, ChevronLeft, ChevronRight, Flag, Pause, Play } from 'lucide-react'
import { pausarSesion, reanudarSesion, enPausa, transcurridoSeg, puntajeEstimado, examenPorId, nombreSubhabilidad } from '../../lib/examenes'
import { obtenerSesion, responderEnSesion, acumularTiempo, guardarIndice, terminarSesion, sesion2DeCompleto, sesionesDeCompleto } from '../../lib/pruebas'
import { resumen } from '../../lib/analitica'
import { obtenerPregunta, grupoTexto, preguntaVerificacion } from '../../lib/banco'
import { preguntasVistas } from '../../lib/datos'
import { perfilDiagnostico, NIVELES_COMPETENCIA } from '../../lib/diagnostico'
import { prioridadesDeUsuario, modoCarreraActivo } from '../../lib/carreras'
import { db } from '../../lib/db'
import { estructuraExamen } from '../../lib/ciclo'
import { evaluar } from '../../lib/feedback'
import { ir } from '../../lib/nav'
import PreguntaVista from '../PreguntaVista'
import { presentar, semillaDe, letraDe } from '../../lib/presentar'
import Retro from '../Retro'
import { Titulo, formatoTiempo, FilaMetrica, Metrica, Badge } from '../ui'
import { nombrePrueba } from '../../lib/taxonomia'
import { useSesion as useSesionCurso } from '../../curso/lib/sesion.jsx'
import { registrarPracticaEnMiCurso, cumpleRegla, MIN_PORCENTAJE } from '../../curso/lib/puente-icfes.js'

// ─── Sesión de prueba (mini-prueba o simulacro) ──────────────────────────────
// Sin retroalimentación hasta el final. Cronómetro persistente: si se cierra
// la app, al volver sigue contando desde la fecha de inicio.

export default function SesionPrueba({ usuario, params }) {
  const [sesion, setSesion] = useState(null)
  const [preguntas, setPreguntas] = useState([])
  const [indice, setIndice] = useState(0)
  const [restante, setRestante] = useState(null)
  const [confirmar, setConfirmar] = useState(false)
  const entradaPregunta = useRef(Date.now())

  useEffect(() => {
    (async () => {
      const s = await obtenerSesion(params.id)
      if (!s) return
      const ps = (await Promise.all(s.pregunta_ids.map(obtenerPregunta))).filter(Boolean)
      setSesion(s); setPreguntas(ps); setIndice(s.indice ?? 0); entradaPregunta.current = Date.now()
    })()
  }, [params.id])

  // Cronómetro
  useEffect(() => {
    if (!sesion || sesion.estado !== 'en_curso' || !sesion.config.tiempo_seg) return
    const tick = () => {
      const r = Math.max(0, Math.round(sesion.config.tiempo_seg - transcurridoSeg(sesion)))
      setRestante(r)
      if (r <= 0 && !enPausa(sesion)) finalizar(true)
    }
    tick()
    if (enPausa(sesion)) return
    const t = setInterval(tick, 1000)
    return () => clearInterval(t)
  }, [sesion?.id, sesion?.estado, sesion?.config?.pausas?.length, enPausa(sesion)])
  const pausar = async () => { const p = preguntas[indice]; if (p) await acumularTiempo(sesion.id, p.id, segundosEnActual()); setSesion(await pausarSesion(sesion.id)) }
  const reanudar = async () => { entradaPregunta.current = Date.now(); setSesion(await reanudarSesion(sesion.id)) }

  const vistaDe = (q) => presentar(q, { semilla: semillaDe(`${sesion.id}:${q.id}`) })
  const segundosEnActual = () => { const s = (Date.now() - entradaPregunta.current) / 1000; entradaPregunta.current = Date.now(); return s }

  const responder = async (letra) => {
    const p = preguntas[indice]
    const clave = vistaDe(p).opciones.find(o => o.clave === letra)?.clave_original ?? letra // se guarda la clave original
    const nuevo = await responderEnSesion(sesion.id, p.id, sesion.respuestas[p.id] === clave ? null : clave, segundosEnActual())
    setSesion(nuevo)
  }

  const irA = async (i) => {
    const p = preguntas[indice]
    const nuevo = await acumularTiempo(sesion.id, p.id, segundosEnActual())
    if (nuevo) setSesion(nuevo)
    const j = Math.max(0, Math.min(preguntas.length - 1, i))
    setIndice(j); guardarIndice(sesion.id, j)
    window.scrollTo({ top: 0 })
  }

  const finalizar = async (agotado = false) => {
    if (!sesion || sesion.estado !== 'en_curso') return
    const p = preguntas[indice]
    if (p) await acumularTiempo(sesion.id, p.id, segundosEnActual())
    const cerrada = await terminarSesion(sesion.id, { agotado })
    setSesion(cerrada); setConfirmar(false)
    window.scrollTo({ top: 0 })
  }

  if (!sesion) return <p className="text-sm text-gray-400">Cargando…</p>
  if (sesion.estado === 'terminada') return <Resultados sesion={sesion} preguntas={preguntas} usuario={usuario} />

  const p = preguntas[indice]
  const respondidas = Object.keys(sesion.respuestas).length
  const esSimulacro = sesion.tipo === 'simulacro'

  return (
    <div className="space-y-3">
      <div className="sticky top-0 md:top-auto z-10 bg-dark-900 -mx-4 px-4 py-2 border-b border-dark-700 flex items-center justify-between">
        <div className="min-w-0">
          <p className="text-sm font-medium truncate">{sesion.titulo}</p>
          <p className="text-xs text-gray-400">{respondidas}/{preguntas.length} respondidas{esSimulacro && ` · ${nombrePrueba(p.prueba)}`}</p>
        </div>
        <div className="flex items-center gap-2">
          {restante != null && (
            <div className={`flex items-center gap-1 font-mono text-lg ${restante < 60 ? 'text-brand-red' : restante < 300 ? 'text-brand-amber' : 'text-gray-200'}`}>
              <Clock size={18} /> {formatoTiempo(restante)}
            </div>
          )}
          {sesion.config.pausable && <button className="btn-ghost !px-2 !py-1 text-xs" onClick={pausar} title="Pausar" aria-label="Pausar"><Pause size={16} /></button>}
        </div>
      </div>
      {enPausa(sesion) && (
        <div className="fixed inset-0 z-40 bg-dark-900/95 flex items-center justify-center p-4">
          <div className="card w-full max-w-sm text-center">
            <p className="font-semibold text-lg">En pausa</p>
            <p className="text-sm text-gray-400 mt-1">El cronómetro está detenido. Este simulacro quedará marcado como «con pausas». En el examen real no hay pausas.</p>
            <button className="btn-primary w-full mt-4" onClick={reanudar}><Play size={16} /> Reanudar</button>
          </div>
        </div>
      )}

      {esSimulacro && sesion.config.faltantes?.length > 0 && indice === 0 && (
        <p className="text-xs text-gray-500">{sesion.config.examen ? `Simulacro del examen de admisión (${sesion.config.tiempo_real_min} min reales).` : sesion.config.por_tiempo ? `Prueba de ${sesion.config.tiempo_min} min con el ritmo real del examen.` : `Simulacro a escala ${Math.round(sesion.config.escala * 100)} % de la sesión real (${sesion.config.tiempo_real_min} min).`} El banco aún no tiene suficientes preguntas en: {sesion.config.faltantes.map(f => nombrePrueba(f.prueba)).join(', ')}.</p>
      )}

      <div className="card">
        <PreguntaVista pregunta={vistaDe(p)} numero={indice + 1} elegida={letraDe(vistaDe(p), sesion.respuestas[p.id] ?? null)} onElegir={responder} mostrarMeta={false} contextoRepetido={indice > 0 && !!grupoTexto(p) && grupoTexto(preguntas[indice - 1]) === grupoTexto(p)} />
      </div>

      <div className="flex items-center gap-2">
        <button className="btn-secondary" disabled={indice === 0} onClick={() => irA(indice - 1)}><ChevronLeft size={16} /> Anterior</button>
        <div className="flex-1" />
        {indice < preguntas.length - 1
          ? <button className="btn-primary" onClick={() => irA(indice + 1)}>Siguiente <ChevronRight size={16} /></button>
          : <button className="btn-primary" onClick={() => setConfirmar(true)}><Flag size={16} /> Terminar</button>}
      </div>

      <div className="card">
        <p className="text-xs text-gray-400 mb-2">Navegación (gris = sin responder)</p>
        <div className="flex flex-wrap gap-1.5">
          {preguntas.map((q, i) => (
            <button key={q.id} onClick={() => irA(i)} className={`w-8 h-8 rounded text-xs font-medium ${i === indice ? 'ring-2 ring-brand-blue' : ''} ${sesion.respuestas[q.id] ? 'bg-dark-600 text-white' : 'bg-dark-900 text-gray-500 border border-dark-700'}`}>{i + 1}</button>
          ))}
        </div>
        <button className="btn-ghost w-full mt-3 text-brand-amber" onClick={() => setConfirmar(true)}>Terminar y ver resultados</button>
      </div>

      {confirmar && (
        <div className="fixed inset-0 z-30 bg-black/70 flex items-end md:items-center justify-center p-4" onClick={() => setConfirmar(false)}>
          <div className="card w-full max-w-sm" onClick={e => e.stopPropagation()}>
            <p className="font-medium">¿Terminar la prueba?</p>
            <p className="text-sm text-gray-400 mt-1">{preguntas.length - respondidas > 0 ? `Tienes ${preguntas.length - respondidas} pregunta(s) sin responder. Se contarán como no respondidas.` : 'Respondiste todas las preguntas.'}</p>
            <div className="flex gap-2 mt-4">
              <button className="btn-secondary flex-1" onClick={() => setConfirmar(false)}>Seguir</button>
              <button className="btn-primary flex-1" onClick={() => finalizar(false)}>Terminar</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function Resultados({ sesion, preguntas, usuario }) {
  const r = sesion.resultado
  const [intentos, setIntentos] = useState([])
  const [abierta, setAbierta] = useState(null)
  const [completo, setCompleto] = useState(null) // { sesiones, combinado }
  useEffect(() => { db.intentos.where('sesion_id').equals(sesion.id).toArray().then(setIntentos) }, [sesion.id])
  useEffect(() => {
    if (!sesion.config?.completo_id) return
    (async () => {
      const ss = await sesionesDeCompleto(sesion.config.completo_id, sesion.estudiante_id)
      const terminadas = ss.filter(s => s.estado === 'terminada')
      let combinado = null
      if (terminadas.length === 2) {
        const todos = (await Promise.all(terminadas.map(s => db.intentos.where('sesion_id').equals(s.id).toArray()))).flat()
        combinado = resumen(todos)
      }
      // Puntaje global aproximado (0-500): promedio ponderado de las cinco pruebas × 5
      let global = null
      const pesos = (await estructuraExamen()).puntaje?.ponderacion_global
      if (combinado && pesos && Object.keys(pesos).every(k => combinado.por_prueba.some(x => x.id === k))) {
        const suma = Object.values(pesos).reduce((a, b) => a + b, 0)
        global = Math.round(combinado.por_prueba.reduce((a, x) => a + (pesos[x.id] ?? 0) * x.precision, 0) / suma * 5)
      }
      setCompleto({ sesiones: ss, combinado, global })
    })()
  }, [sesion.id])
  const porId = Object.fromEntries(intentos.map(i => [i.pregunta_id, i]))
  const miCurso = usarPuenteMiCurso(sesion, usuario)
  const esSesion1Completo = sesion.config?.completo_id && sesion.config.sesion_examen === 1
  const hayS2 = completo?.sesiones.some(s => s.config.sesion_examen === 2)

  return (
    <div className="space-y-4">
      <Titulo volver sub={`${sesion.titulo}${sesion.agotado ? ' · se agotó el tiempo' : ''}${sesion.con_pausas ? ' · con pausas' : ''}`}>Resultados</Titulo>
      {sesion.config?.examen && intentos.length > 0 && <ResultadosExamen sesion={sesion} intentos={intentos} />}
      {miCurso && <TarjetaMiCurso estado={miCurso} />}

      {esSesion1Completo && !hayS2 && (
        <div className="card border-brand-blue/50">
          <p className="font-medium">Sesión 1 terminada</p>
          <p className="text-sm text-gray-400 mt-1">En el examen real hay un descanso entre las dos sesiones. Tómalo (30 a 60 minutos) y luego inicia la sesión 2 para completar el simulacro.</p>
          <button className="btn-primary w-full mt-3" onClick={async () => { const s2 = await sesion2DeCompleto(sesion); ir('sesion', { id: s2.id }) }}>Iniciar sesión 2</button>
        </div>
      )}
      {esSesion1Completo && hayS2 && (() => { const s2 = completo.sesiones.find(s => s.config.sesion_examen === 2); return s2.estado === 'en_curso' ? <button className="btn-primary w-full" onClick={() => ir('sesion', { id: s2.id })}>Continuar la sesión 2</button> : null })()}

      {completo?.combinado && (
        <div className="card border-brand-green/40">
          <p className="font-medium mb-2">Simulacro completo (sesión 1 + sesión 2)</p>
          <div className={`grid gap-2 mb-2 ${completo.global != null ? 'grid-cols-3' : 'grid-cols-2'}`}>
            {completo.global != null && <Metrica etiqueta="Puntaje aprox." valor={completo.global} sufijo="/500" />}
            <Metrica etiqueta="Aciertos globales" valor={completo.combinado.precision} sufijo="%" />
            <Metrica etiqueta="Correctas" valor={`${completo.combinado.aciertos}/${completo.combinado.total}`} />
          </div>
          {completo.global != null && <p className="text-xs text-gray-500 mb-2">El puntaje sobre 500 es una aproximación a partir del porcentaje de aciertos por materia (Lectura, Matemáticas, Sociales y Ciencias pesan 3; Inglés pesa 1). El ICFES califica con un modelo estadístico distinto, así que úsalo para comparar tus simulacros entre sí, no como predicción exacta.</p>}
          {completo.combinado.por_prueba.map(x => <FilaMetrica key={x.id} nombre={x.nombre} valor={x.precision} detalle={`${x.aciertos}/${x.total}`} />)}
          <div className="flex gap-2 mt-2 text-xs">
            {completo.sesiones.map(s => <button key={s.id} className="btn-ghost !py-1" onClick={() => ir('sesion', { id: s.id })}>Ver sesión {s.config.sesion_examen}</button>)}
          </div>
        </div>
      )}

      {sesion.config?.diagnostico && !sesion.config?.examen && intentos.length > 0 && <PerfilInicial intentos={intentos} usuario={usuario} />}

      <div className="grid grid-cols-3 gap-2">
        <Metrica etiqueta="Aciertos" valor={r.precision} sufijo="%" />
        <Metrica etiqueta="Correctas" valor={`${r.aciertos}/${r.total}`} />
        <Metrica etiqueta="Tiempo" valor={formatoTiempo(sesion.duracion_seg)} />
      </div>

      {r.por_prueba.length > 1 && <div className="card"><p className="text-sm font-medium mb-1">Por prueba</p>{r.por_prueba.map(x => <FilaMetrica key={x.id} nombre={x.nombre} valor={x.precision} detalle={`${x.aciertos}/${x.total}`} />)}</div>}
      <div className="card"><p className="text-sm font-medium mb-1">Por competencia</p>{r.por_competencia.map(x => <FilaMetrica key={x.id} nombre={x.nombre} valor={x.precision} detalle={`${x.aciertos}/${x.total}`} />)}</div>
      {!sesion.config?.examen && <div className="card"><p className="text-sm font-medium mb-1">Por habilidad del eje transversal</p>{r.por_habilidad.map(x => <FilaMetrica key={x.id} nombre={x.nombre} valor={x.precision} detalle={`${x.aciertos}/${x.total}`} />)}</div>}

      {r.por_tipo_error.length > 0 && (
        <div className="card">
          <p className="text-sm font-medium mb-1">Errores por tipo</p>
          <p className="text-xs text-gray-500 mb-2">Según la opción elegida. Es una lectura probable, no una certeza: revisa cada pregunta y cuenta por qué la elegiste.</p>
          {r.por_tipo_error.map(x => <FilaMetrica key={x.id} nombre={x.nombre} valor={x.pct} detalle={`${x.n}`} color="#F87171" />)}
        </div>
      )}
      {(r.fortalezas.length > 0 || r.dificultades.length > 0) && (
        <div className="card text-sm space-y-1">
          {r.fortalezas.length > 0 && <p><span className="text-brand-green">Fortalezas:</span> {r.fortalezas.join(', ')}</p>}
          {r.dificultades.length > 0 && <p><span className="text-brand-red">Dificultades:</span> {r.dificultades.join(', ')}</p>}
        </div>
      )}

      <div className="card">
        <p className="text-sm font-medium mb-2">Revisión pregunta por pregunta</p>
        <div className="flex flex-wrap gap-1.5 mb-3">
          {preguntas.map((q, i) => {
            const it = porId[q.id]
            return <button key={q.id} onClick={() => setAbierta(abierta === q.id ? null : q.id)} className={`w-8 h-8 rounded text-xs font-medium ${abierta === q.id ? 'ring-2 ring-brand-blue' : ''} ${!it ? 'bg-dark-900' : it.correcta ? 'bg-emerald-100 text-emerald-800' : it.opcion ? 'bg-red-100 text-red-800' : 'bg-dark-700 text-gray-400'}`}>{i + 1}</button>
          })}
        </div>
        {abierta && (() => {
          const q = preguntas.find(x => x.id === abierta)
          const it = porId[abierta]
          const vq = presentar(q, { orden: it?.orden_opciones })
          const ev = evaluar(vq, letraDe(vq, it?.opcion ?? null), { tiempoSeg: it?.tiempo_seg, razon: it?.razon })
          return (
            <div className="space-y-3 border-t border-dark-700 pt-3">
              <PreguntaVista pregunta={vq} elegida={letraDe(vq, it?.opcion ?? null)} modo="revisar" />
              <p className="text-xs text-gray-500">Tiempo en esta pregunta: {formatoTiempo(it?.tiempo_seg)} (sugerido {formatoTiempo(q.tiempo_sugerido_seg)})</p>
              <Retro pregunta={vq} evaluacion={ev} intento={it} onRefuerzo={(id) => ir('practica', { ids: id, modo: 'refuerzo', de: it?.uid })} onVerificar={async (q, it2) => { const p = await preguntaVerificacion(q, { vistas: await preguntasVistas(usuario.id), usuario }); if (!p) return alert('Ya respondiste todas las preguntas disponibles de esta competencia.'); ir('practica', { ids: p.id, modo: 'verificacion', de: it2?.uid }) }} />
            </div>
          )
        })()}
      </div>

      {sesion.config?.examen ? (
        <div className="flex gap-2">
          <button className="btn-secondary flex-1" onClick={() => ir('errores', { examen: sesion.config.examen })}>Mis errores de esta ruta</button>
          <button className="btn-primary flex-1" onClick={() => ir('admision', { examen: sesion.config.examen })}>Volver a la ruta</button>
        </div>
      ) : (
      <div className="flex gap-2">
        {sesion.config?.diagnostico && <button className="btn-primary flex-1" onClick={() => ir('refuerzo')}>Ver mi plan de refuerzo</button>}
        <button className={sesion.config?.diagnostico ? 'btn-secondary flex-1' : 'btn-primary flex-1'} onClick={() => ir('errores')}>Ir a mis errores</button>
        <button className="btn-secondary flex-1" onClick={() => ir(usuario.rol === 'estudiante' ? 'inicio' : 'simulacros')}>Volver</button>
      </div>
      )}
    </div>
  )
}

// Puntaje estimado Nivytek de una sesión de examen de admisión, por componente y subhabilidad.
// Puente con "Mi curso": la práctica terminada se registra como bloque ICFES del curso
// (la regla del punto la aplica el servidor: 5+ preguntas, 70 % o más y tope semanal).
function usarPuenteMiCurso(sesion, usuario) {
  const { sesion: sesionCurso } = useSesionCurso()
  const [estado, setEstado] = useState(null)
  const aplica = usuario?.rol === 'estudiante' && !usuario.previsualizacion && sesionCurso?.rol === 'estudiante' && !!sesionCurso.token
  useEffect(() => {
    if (!aplica || sesion.estado !== 'terminada') return
    let vivo = true
    registrarPracticaEnMiCurso(sesionCurso.token, sesion)
      .then(r => { if (vivo && r.enviado) setEstado(r.punto ? 'punto' : (cumpleRegla(r.bloque) ? 'tope' : 'sin_punto')) })
      .catch(() => { if (vivo) setEstado('error') })
    return () => { vivo = false }
  }, [aplica, sesion.id, sesion.estado])
  if (!aplica) return null
  return estado
}

function TarjetaMiCurso({ estado }) {
  const textos = {
    punto: ['¡Punto para Mi curso!', `Sacaste ${MIN_PORCENTAJE} % o más en esta práctica y ganaste un punto positivo. Míralo en Mi curso → Puntos.`, 'border-emerald-500/50'],
    tope: ['Práctica registrada en Mi curso', 'Superaste el 70 %, pero esta semana ya llegaste al tope de puntos por práctica ICFES. La próxima semana vuelve a contar.', 'border-brand-blue/50'],
    sin_punto: ['Práctica registrada en Mi curso', `Con ${MIN_PORCENTAJE} % o más de aciertos (y al menos 5 preguntas) la próxima práctica te da un punto positivo en el curso.`, 'border-dark-700'],
    error: ['Mi curso no respondió', 'La práctica quedó guardada aquí, pero no se pudo registrar en Mi curso. Se intentará de nuevo al volver a abrir estos resultados.', 'border-brand-amber/50'],
  }
  const t = textos[estado]
  if (!t) return null
  return (
    <div className={`card ${t[2]}`}>
      <p className="font-semibold">{t[0]}</p>
      <p className="text-sm text-gray-400 mt-1">{t[1]}</p>
    </div>
  )
}

function ResultadosExamen({ sesion, intentos }) {
  const e = examenPorId(sesion.config.examen)
  if (!e) return null
  const est = puntajeEstimado(e, intentos)
  const porSub = {}
  for (const i of intentos) { const x = (porSub[i.competencia] ??= { id: i.competencia, n: 0, aciertos: 0 }); x.n++; if (i.correcta) x.aciertos++ }
  const subs = Object.values(porSub).map(x => ({ ...x, precision: Math.round(x.aciertos / x.n * 100) })).sort((a, b) => a.precision - b.precision)
  const ritmo = intentos.filter(i => i.tiempo_seg > 0)
  const seg = ritmo.length ? Math.round(ritmo.reduce((a, i) => a + i.tiempo_seg, 0) / ritmo.length) : null
  const objetivo = Math.round(e.min_por_pregunta * 60)
  return (
    <div className="card border-brand-blue/50 space-y-2">
      <p className="font-semibold">Puntaje estimado Nivytek · {e.corto}</p>
      <div className="grid grid-cols-3 gap-2">
        <Metrica etiqueta="Estimado" valor={est.total ?? '—'} sufijo={e.puntaje.total?.max ? `/${e.puntaje.total.max}` : ''} />
        <Metrica etiqueta="Aciertos" valor={sesion.resultado?.precision ?? 0} sufijo="%" />
        <Metrica etiqueta="Ritmo" valor={seg != null ? `${Math.floor(seg / 60)}:${String(seg % 60).padStart(2, '0')}` : '—'} sufijo=" min" />
      </div>
      <p className="text-[11px] text-gray-500">{e.puntaje.nota}{seg != null ? ` Objetivo de ritmo: ${e.min_por_pregunta} min por pregunta (${seg <= objetivo ? 'vas bien' : 'vas lento'}).` : ''}{sesion.con_pausas ? ' Simulacro con pausas.' : ''}</p>
      {est.componentes.filter(c => c.n).map(c => <FilaMetrica key={c.id} nombre={`${c.nombre}${c.puntaje != null ? ` · ${c.puntaje}` : ''}`} valor={c.precision} detalle={`${c.aciertos}/${c.n}`} />)}
      {subs.length > 1 && (
        <details className="text-sm"><summary className="cursor-pointer text-brand-blue text-xs">Por subhabilidad</summary>
          <div className="mt-1">{subs.map(s => <FilaMetrica key={s.id} nombre={nombreSubhabilidad(s.id)} valor={s.precision} detalle={`${s.aciertos}/${s.n}`} />)}</div>
        </details>
      )}
    </div>
  )
}

// Perfil inicial a partir de la prueba diagnóstica: nivel por prueba y las 3 competencias por las que empezar.
function PerfilInicial({ intentos, usuario }) {
  const perfil = perfilDiagnostico(intentos, { prioridadesCarrera: modoCarreraActivo(usuario) ? prioridadesDeUsuario(usuario) : null })
  return (
    <div className="card border-brand-blue/50">
      <p className="font-semibold">Tu perfil inicial</p>
      <p className="text-sm text-gray-300 mt-1">{perfil.mensaje}</p>
      <div className="grid grid-cols-5 gap-1.5 mt-3">
        {perfil.pruebas.map(p => { const nv = NIVELES_COMPETENCIA[p.nivel]; return (
          <div key={p.id} className="rounded-xl bg-dark-900 p-2 text-center">
            <p className="text-lg font-semibold">{p.precision ?? '—'}{p.precision != null && <span className="text-xs">%</span>}</p>
            <p className="text-[10px] text-gray-400 leading-tight">{p.nombre.replace(' y Ciudadanas', '')}</p>
            <div className="mt-1"><Badge tono={nv.tono}>{p.nivel === 'floja' ? 'refuerzo' : p.nivel === 'proceso' ? 'proceso' : p.nivel === 'fuerte' ? 'fuerte' : 's/d'}</Badge></div>
          </div>) })}
      </div>
      {perfil.prioridades.length > 0 && (
        <div className="mt-3">
          <p className="text-xs uppercase tracking-wide text-gray-400 mb-1">Por dónde empezar</p>
          <ol className="list-decimal pl-5 text-sm space-y-0.5">{perfil.prioridades.map(c => <li key={c.id}>{c.nombre} <span className="text-gray-400">· {c.precision != null ? `${c.precision} % en ${c.total}` : 'sin datos'}</span></li>)}</ol>
        </div>
      )}
      <p className="text-[11px] text-gray-500 mt-2">Con 25 preguntas el perfil es una primera lectura (5 por materia): se afina con cada práctica. Tu ruta semanal usa estas prioridades.</p>
      <button className="btn-primary w-full mt-3" onClick={() => ir('ruta')}>Armar mi ruta para mejorar</button>
    </div>
  )
}
