// PANTALLA 8: HERRAMIENTAS DE CLASE: dudas anonimas, termometro, muro de apuntes, temporizador.
import { useCallback, useEffect, useRef, useState } from 'react'
import { datos } from '../lib/datos.js'
import { useSesion } from '../lib/sesion.jsx'
import { resumenTermometro, comprimirImagen, POMODORO_SEG, formatoMMSS, validarBloqueEstudio, MIN_RESULTADO } from '../lib/clase.js'
import { hoyISO } from '../lib/tareas.js'

const CURSO_DEMO = '00000000-0000-0000-0000-000000000003'
const LS_TERMO = 'micurso.termometro.respondidas'   // anonimo: el servidor no sabe quien respondio, el celular si

export default function Herramientas() {
  const { sesion } = useSesion()
  const [vista, setVista] = useState('dudas')
  const cursoId = sesion?.curso_id ?? CURSO_DEMO
  const [materias, setMaterias] = useState([])
  useEffect(() => { datos.listarMaterias(cursoId).then(setMaterias) }, [cursoId])
  const soyEst = sesion?.rol === 'estudiante'
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-4 gap-1 rounded-xl bg-slate-100 p-1 text-xs font-semibold">
        {[['dudas', 'Dudas'], ['termo', '¿Claro?'], ['apuntes', 'Apuntes'], ['timer', '25 min']].map(([k, l]) => <button key={k} className={`rounded-lg py-2 ${vista === k ? 'bg-dark-800 shadow text-brand-blue' : 'text-slate-600'}`} onClick={() => setVista(k)}>{l}</button>)}
      </div>
      {!sesion && <p className="rounded-xl bg-blue-50 p-3 text-sm text-blue-900">Entra con tu PIN para preguntar, responder, subir apuntes y ganar puntos.</p>}
      {vista === 'dudas' && <Dudas cursoId={cursoId} materias={materias} sesion={sesion} soyEst={soyEst} />}
      {vista === 'termo' && <Termometro cursoId={cursoId} materias={materias} sesion={sesion} soyEst={soyEst} />}
      {vista === 'apuntes' && <Apuntes cursoId={cursoId} materias={materias} sesion={sesion} soyEst={soyEst} />}
      {vista === 'timer' && <Temporizador sesion={sesion} soyEst={soyEst} />}
    </div>
  )
}

function Dudas({ cursoId, materias, sesion, soyEst }) {
  const [dudas, setDudas] = useState([])
  const [texto, setTexto] = useState('')
  const [materia, setMateria] = useState('')
  const [msg, setMsg] = useState('')
  const cargar = useCallback(() => datos.listarDudas(cursoId).then(setDudas), [cursoId])
  useEffect(() => { cargar() }, [cargar])
  const nm = (id) => materias.find(m => m.id === id)?.nombre
  const enviar = async () => {
    try { await datos.publicarDuda(sesion.token, materia, texto); setTexto(''); setMsg('Enviada. Nadie sabe que fuiste tú.'); cargar() } catch (e) { setMsg(e.message) }
    setTimeout(() => setMsg(''), 4000)
  }
  return (
    <div className="space-y-3">
      <div className="card space-y-2">
        <h3 className="font-bold">Banco de dudas anónimo</h3>
        <p className="text-sm text-slate-600">Pregunta lo que no entendiste. No se guarda quién preguntó: ni el docente lo sabe.</p>
        {soyEst && <>
          <select className="input py-2" value={materia} onChange={e => setMateria(e.target.value)}><option value="">Materia (opcional)</option>{materias.map(m => <option key={m.id} value={m.id}>{m.nombre}</option>)}</select>
          <textarea className="input h-20" placeholder="Ej: no entendí cómo se despeja la x cuando hay fracciones" value={texto} onChange={e => setTexto(e.target.value)} maxLength={300} />
          <button className="btn-primary w-full" disabled={texto.trim().length < 5} onClick={enviar}>Enviar duda anónima</button>
          {msg && <p className="text-xs text-slate-600">{msg}</p>}
        </>}
      </div>
      <ul className="space-y-2">
        {dudas.map(d => <li key={d.id} className="card text-sm">
          {d.materia_id && <p className="text-xs font-bold uppercase text-brand-blue">{nm(d.materia_id)}</p>}
          <p className="font-semibold">❓ {d.texto}</p>
          {d.respuesta ? <p className="mt-1 rounded-lg bg-emerald-50 p-2 text-emerald-900">💬 {d.respuesta}</p> : <p className="mt-1 text-xs text-slate-400">Pendiente: el docente la responde en clase o aquí.</p>}
        </li>)}
        {!dudas.length && <li className="card text-center text-sm text-slate-500">Todavía no hay dudas.</li>}
      </ul>
    </div>
  )
}

function Termometro({ cursoId, materias, sesion, soyEst }) {
  const [lista, setLista] = useState([])
  const [respondidas, setRespondidas] = useState(() => JSON.parse(localStorage.getItem(LS_TERMO) ?? '[]'))
  const cargar = useCallback(() => datos.listarTermometros(cursoId).then(setLista), [cursoId])
  useEffect(() => { cargar() }, [cargar])
  const responder = async (e, op) => {
    try { await datos.responderTermometro(sesion.token, e.id, op); const r = [...respondidas, e.id]; setRespondidas(r); localStorage.setItem(LS_TERMO, JSON.stringify(r)); cargar() } catch (err) { alert(err.message) }
  }
  const abiertas = lista.filter(e => e.abierta)
  return (
    <div className="space-y-3">
      <div className="card"><h3 className="font-bold">Termómetro de clase</h3><p className="text-sm text-slate-600">Al final de un tema, el docente pregunta "¿quedó claro?". Tu respuesta es anónima: solo se cuenta.</p></div>
      {abiertas.length === 0 && <p className="card text-center text-sm text-slate-500">No hay ninguna pregunta abierta ahora.</p>}
      {abiertas.map(e => {
        const ya = respondidas.includes(e.id); const r = resumenTermometro(e)
        return <div key={e.id} className="card">
          <p className="text-xs font-bold uppercase text-brand-blue">{materias.find(m => m.id === e.materia_id)?.nombre ?? 'Clase'}</p>
          <p className="font-semibold">¿Quedó claro: {e.tema}?</p>
          {soyEst && !ya ? (
            <div className="mt-2 grid grid-cols-3 gap-2 text-sm">
              <button className="rounded-xl bg-emerald-50 py-3 font-semibold text-emerald-800" onClick={() => responder(e, 'claro')}>😀 Sí</button>
              <button className="rounded-xl bg-amber-50 py-3 font-semibold text-amber-800" onClick={() => responder(e, 'mas_o_menos')}>😐 Más o menos</button>
              <button className="rounded-xl bg-red-50 py-3 font-semibold text-red-800" onClick={() => responder(e, 'no_claro')}>😕 No</button>
            </div>
          ) : <p className="mt-2 text-xs text-slate-500">{ya ? 'Gracias, ya respondiste.' : ''} {r.total} respuestas hasta ahora.</p>}
        </div>
      })}
    </div>
  )
}

function Apuntes({ cursoId, materias, sesion, soyEst }) {
  const [apuntes, setApuntes] = useState([])
  const [materia, setMateria] = useState('')
  const [fecha, setFecha] = useState(hoyISO())
  const [nota, setNota] = useState('')
  const [archivo, setArchivo] = useState(null)
  const [subiendo, setSubiendo] = useState(false)
  const [msg, setMsg] = useState('')
  const [filtro, setFiltro] = useState('')
  const cargar = useCallback(() => datos.listarApuntes(cursoId).then(setApuntes), [cursoId])
  useEffect(() => { cargar() }, [cargar])
  const nm = (id) => materias.find(m => m.id === id)?.nombre ?? 'Sin materia'
  const subir = async () => {
    try {
      setSubiendo(true); const blob = await comprimirImagen(archivo)
      await datos.subirApunte(sesion.token, { materia_id: materia, fecha, blob, nota }); setArchivo(null); setNota(''); setMsg('Apunte subido.'); cargar()
    } catch (e) { setMsg(e.message) } finally { setSubiendo(false); setTimeout(() => setMsg(''), 4000) }
  }
  const lista = apuntes.filter(a => !filtro || a.materia_id === filtro)
  return (
    <div className="space-y-3">
      <div className="card space-y-2">
        <h3 className="font-bold">Muro de apuntes</h3>
        <p className="text-sm text-slate-600">Foto del tablero o del cuaderno, por materia y fecha, para quien faltó. La foto se reduce antes de subirla para gastar pocos datos.</p>
        {soyEst && <>
          <div className="grid grid-cols-2 gap-2">
            <select className="input py-2" value={materia} onChange={e => setMateria(e.target.value)}><option value="">Materia</option>{materias.map(m => <option key={m.id} value={m.id}>{m.nombre}</option>)}</select>
            <input className="input py-2" type="date" value={fecha} onChange={e => setFecha(e.target.value)} />
          </div>
          <input type="file" accept="image/*" capture="environment" className="text-sm" onChange={e => setArchivo(e.target.files?.[0] ?? null)} />
          <input className="input py-2" placeholder="Nota (opcional): ej. 'tema: ecuaciones, pág. 45'" value={nota} onChange={e => setNota(e.target.value)} maxLength={120} />
          <button className="btn-primary w-full" disabled={!archivo || !materia || subiendo} onClick={subir}>{subiendo ? 'Subiendo…' : 'Subir foto'}</button>
          {msg && <p className="text-xs text-slate-600">{msg}</p>}
        </>}
      </div>
      <select className="input py-2 text-sm" value={filtro} onChange={e => setFiltro(e.target.value)}><option value="">Todas las materias</option>{materias.map(m => <option key={m.id} value={m.id}>{m.nombre}</option>)}</select>
      <ul className="grid grid-cols-2 gap-2">
        {lista.map(a => <li key={a.id} className="card p-2">
          <a href={a.imagen_url} target="_blank" rel="noreferrer"><img src={a.imagen_url} alt="" loading="lazy" className="aspect-square w-full rounded-lg object-cover" /></a>
          <p className="mt-1 text-xs font-bold">{nm(a.materia_id)}</p>
          <p className="text-[11px] text-slate-500">{a.fecha} · {a.autor_nombre}</p>
          {a.nota && <p className="text-[11px] text-slate-600">{a.nota}</p>}
        </li>)}
        {!lista.length && <li className="col-span-2 card text-center text-sm text-slate-500">Aún no hay apuntes.</li>}
      </ul>
    </div>
  )
}

// ?rapido en la URL deja el bloque en 5 segundos para probar o demostrar en clase; no cambia los puntos.
const DURACION = typeof location !== 'undefined' && new URLSearchParams(location.search).has('rapido') ? 5 : POMODORO_SEG
function Temporizador({ sesion, soyEst }) {
  // Fases: plan (escribe que va a hacer) -> corriendo -> evidencia (cuenta que hizo) -> listo.
  const [fase, setFase] = useState('plan')
  const [plan, setPlan] = useState('')
  const [resultado, setResultado] = useState('')
  const [foto, setFoto] = useState(null)
  const [seg, setSeg] = useState(DURACION)
  const [activo, setActivo] = useState(false)
  const [salidas, setSalidas] = useState(0)
  const [msg, setMsg] = useState('')
  const [error, setError] = useState('')
  const [enviando, setEnviando] = useState(false)
  const fin = useRef(null)
  useEffect(() => {
    if (!activo) return
    const id = setInterval(() => {
      const resta = Math.max(0, Math.round((fin.current - Date.now()) / 1000)); setSeg(resta)
      if (resta === 0) { clearInterval(id); setActivo(false); setFase('evidencia'); try { if (navigator.vibrate) navigator.vibrate([200, 100, 200]) } catch { /* nada */ } }
    }, 500)
    // Cada vez que la pagina se oculta (cambio de app, bloqueo) se cuenta una salida: el docente la ve.
    const onVis = () => { if (document.hidden) setSalidas(n => n + 1) }
    document.addEventListener('visibilitychange', onVis)
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', onVis) }
  }, [activo])
  const iniciar = () => {
    const err = validarBloqueEstudio(plan, 'x'.repeat(MIN_RESULTADO)); if (err) { setError(err); return }
    setError(''); fin.current = Date.now() + seg * 1000; setActivo(true); setFase('corriendo')
  }
  const cancelar = () => { setActivo(false); setSeg(DURACION); setSalidas(0); setFase('plan'); setMsg(''); setError('') }
  async function enviar() {
    const err = validarBloqueEstudio(plan, resultado); if (err) { setError(err); return }
    setError(''); setEnviando(true)
    try {
      const blob = foto ? await comprimirImagen(foto, 1024, 0.6) : null
      const dio = await datos.pomodoroCompletado(sesion.token, { plan, resultado, blob, salidas })
      setMsg(dio ? '¡Bloque registrado! +1 punto 🎉' : 'Bloque registrado. El punto de hoy ya lo tienes o llegaste al tope.')
      setFase('listo')
    } catch (e) { setError(e.message) } finally { setEnviando(false) }
  }
  if (!soyEst) return <div className="card text-center text-sm text-slate-600">Entra con tu PIN para usar el temporizador: el bloque queda registrado con lo que hiciste.</div>
  return (
    <div className="card space-y-3">
      <h3 className="font-bold text-center">Temporizador de estudio</h3>
      {fase === 'plan' && <>
        <p className="text-sm text-slate-600">25 minutos sin distracciones. Antes de arrancar escribe <b>qué vas a hacer</b>; al terminar cuentas <b>qué hiciste</b>. Solo así da el punto (máximo uno al día).</p>
        <textarea className="input h-20" placeholder="Ej: resolver los ejercicios 1 a 6 de la guía de física" value={plan} onChange={e => setPlan(e.target.value)} />
        {error && <p className="text-sm text-red-700">{error}</p>}
        <button className="btn-primary w-full" onClick={iniciar}>Empezar los 25 minutos</button>
        {msg && <p className="text-sm font-semibold text-emerald-700 text-center">{msg}</p>}
      </>}
      {fase === 'corriendo' && <>
        <p className="rounded-xl bg-blue-50 p-2 text-sm text-blue-900"><b>Estás en:</b> {plan}</p>
        <p className="text-center text-6xl font-black tabular-nums">{formatoMMSS(seg)}</p>
        <div className="grid grid-cols-2 gap-2">
          {activo ? <button className="btn-secondary" onClick={() => setActivo(false)}>Pausar</button> : <button className="btn-primary" onClick={() => { fin.current = Date.now() + seg * 1000; setActivo(true) }}>Continuar</button>}
          <button className="btn-secondary" onClick={cancelar}>Cancelar</button>
        </div>
        <p className="text-xs text-slate-400 text-center">Salidas de la app en este bloque: {salidas}. El docente las ve, así que deja el celular quieto y trabaja en el cuaderno.</p>
      </>}
      {fase === 'evidencia' && <>
        <p className="text-center font-semibold text-emerald-700">¡Se acabaron los 25 minutos!</p>
        <p className="text-sm text-slate-600">Ibas a: <i>{plan}</i>. Ahora cuenta <b>qué hiciste de verdad</b> (qué terminaste, qué te faltó, qué no entendiste). Esto lo lee el director de grupo.</p>
        <textarea className="input h-24" placeholder="Ej: hice los ejercicios 1 a 4, el 5 y 6 no me salieron porque no entendí el despeje" value={resultado} onChange={e => setResultado(e.target.value)} />
        <label className="label">Foto del cuaderno (opcional, ayuda a demostrarlo)</label>
        <input type="file" accept="image/*" capture="environment" className="text-sm" onChange={e => setFoto(e.target.files?.[0] ?? null)} />
        {error && <p className="text-sm text-red-700">{error}</p>}
        <button className="btn-primary w-full" disabled={enviando} onClick={enviar}>{enviando ? 'Guardando…' : 'Registrar el bloque'}</button>
        <p className="text-xs text-slate-400 text-center">Salidas de la app durante el bloque: {salidas}.</p>
      </>}
      {fase === 'listo' && <>
        <p className="text-center text-lg font-semibold text-emerald-700">{msg}</p>
        <button className="btn-primary w-full" onClick={() => { setPlan(''); setResultado(''); setFoto(null); cancelar() }}>Otro bloque</button>
      </>}
    </div>
  )
}
