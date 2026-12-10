// PANTALLA 1: CALCULADORA DE NOTAS. Publica, sin login.
// Las notas se guardan SOLO en localStorage del dispositivo. Nunca al servidor.
import { useEffect, useMemo, useState } from 'react'
import { calcular, simular, armarQuiz, limpiarNota, fmt, pct, PESOS, GLOSARIO, APRUEBA } from '../lib/notas.js'
import { datos } from '../lib/datos.js'
import { useSesion } from '../lib/sesion.jsx'

const LS = 'micurso.notas.v1'
const MATERIAS_BASE = ['Matemáticas', 'Español', 'Inglés', 'Ciencias Naturales', 'Ciencias Sociales', 'Física', 'Química', 'Tecnología', 'Educación Física', 'Artes', 'Ética', 'Filosofía']

function cargar() {
  try {
    const raw = localStorage.getItem(LS)
    if (raw) return JSON.parse(raw)
  } catch { /* ignorar */ }
  return { materias: MATERIAS_BASE.map(n => ({ nombre: n, notas: ['', '', ''], rec: [false, false, false] })), abierta: 0 }
}

const COLOR = { verde: 'bg-emerald-500', amarillo: 'bg-amber-400', rojo: 'bg-red-500' }
const TEXTO = { verde: 'Vas bien', amarillo: 'Ojo, esfuérzate', rojo: 'En riesgo' }

export default function Calculadora() {
  const [estado, setEstado] = useState(cargar)
  const [verGlosario, setVerGlosario] = useState(false)
  const [verQuiz, setVerQuiz] = useState(false)
  useEffect(() => { localStorage.setItem(LS, JSON.stringify(estado)) }, [estado])

  const { materias, abierta } = estado
  const resultados = useMemo(() => materias.map(m => calcular(m.notas, m.rec)), [materias])
  const conteo = resultados.reduce((a, r) => { if (r.pasos.length) a[r.estado]++; return a }, { verde: 0, amarillo: 0, rojo: 0 })

  const setMateria = (i, cambio) => setEstado(s => ({ ...s, materias: s.materias.map((m, k) => (k === i ? { ...m, ...cambio } : m)) }))
  const borrarTodo = () => {
    if (!confirm('¿Borrar todas las notas de este celular? No se puede deshacer.')) return
    localStorage.removeItem(LS); setEstado(cargar())
  }
  const agregarMateria = () => {
    const nombre = prompt('Nombre de la materia:')?.trim()
    if (nombre) setEstado(s => ({ ...s, materias: [...s.materias, { nombre, notas: ['', '', ''], rec: [false, false, false] }], abierta: s.materias.length }))
  }
  const quitarMateria = (i) => {
    if (!confirm(`¿Quitar ${materias[i].nombre}?`)) return
    setEstado(s => ({ ...s, materias: s.materias.filter((_, k) => k !== i), abierta: 0 }))
  }

  return (
    <div className="space-y-4">
      <div className="card">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold">Calculadora de notas</h2>
            <p className="text-sm text-slate-600">Escala 10 a 50 · se aprueba con 35 · periodos 30% · 30% · 40%</p>
          </div>
          <span className="shrink-0 rounded-full bg-slate-100 px-2 py-1 text-[10px] font-bold text-slate-600">SOLO EN TU CELULAR</span>
        </div>
        {(conteo.verde + conteo.amarillo + conteo.rojo) > 0 && (
          <div className="mt-3 flex gap-2 text-xs font-semibold">
            <span className="flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-1 text-emerald-700"><i className="h-2 w-2 rounded-full bg-emerald-500" />{conteo.verde} bien</span>
            <span className="flex items-center gap-1 rounded-full bg-amber-50 px-2 py-1 text-amber-700"><i className="h-2 w-2 rounded-full bg-amber-400" />{conteo.amarillo} ojo</span>
            <span className="flex items-center gap-1 rounded-full bg-red-50 px-2 py-1 text-red-700"><i className="h-2 w-2 rounded-full bg-red-500" />{conteo.rojo} riesgo</span>
          </div>
        )}
      </div>

      <ul className="space-y-2">
        {materias.map((m, i) => (
          <li key={i} className="card p-0 overflow-hidden">
            <button className="flex w-full items-center gap-3 px-4 py-3 text-left" onClick={() => setEstado(s => ({ ...s, abierta: s.abierta === i ? -1 : i }))}>
              <span className={`h-3 w-3 shrink-0 rounded-full ${resultados[i].pasos.length ? COLOR[resultados[i].estado] : 'bg-slate-200'}`} />
              <span className="flex-1 font-semibold">{m.nombre}</span>
              <span className="text-sm text-slate-500">
                {resultados[i].completo ? <b className={resultados[i].definitiva >= APRUEBA ? 'text-emerald-700' : 'text-red-700'}>{fmt(resultados[i].definitiva)}</b>
                  : resultados[i].pasos.length ? `lleva ${fmt(resultados[i].acumulado)}` : '—'}
              </span>
              <svg className={`h-4 w-4 text-slate-400 transition ${abierta === i ? 'rotate-180' : ''}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M6 9l6 6 6-6" /></svg>
            </button>
            {abierta === i && <DetalleMateria m={m} r={resultados[i]} onChange={c => setMateria(i, c)} onQuitar={() => quitarMateria(i)} />}
          </li>
        ))}
      </ul>

      <div className="grid grid-cols-2 gap-2">
        <button className="btn-secondary" onClick={agregarMateria}>+ Materia</button>
        <button className="btn-secondary" onClick={() => setVerGlosario(true)}>Glosario</button>
        <button className="btn-primary col-span-2" onClick={() => setVerQuiz(true)} disabled={!materias.some(m => m.notas.some(n => limpiarNota(n) !== null))}>
          Mini-quiz: gana 1 punto
        </button>
        <button className="btn-danger col-span-2" onClick={borrarTodo}>Borrar todas mis notas</button>
      </div>
      <p className="text-center text-xs text-slate-400">Tus notas no salen de este dispositivo. Si cambias de celular o borras el navegador, se pierden.</p>

      {verGlosario && <Hoja titulo="Glosario" onCerrar={() => setVerGlosario(false)}>
        {GLOSARIO.map(g => <div key={g.t}><h4 className="font-semibold">{g.t}</h4><p className="text-sm text-slate-600">{g.d}</p></div>)}
      </Hoja>}
      {verQuiz && <Quiz materias={materias} onCerrar={() => setVerQuiz(false)} />}
    </div>
  )
}

function DetalleMateria({ m, r, onChange, onQuitar }) {
  const [verOperacion, setVerOperacion] = useState(false)
  const [sim, setSim] = useState(null) // { periodo, valor }
  const setNota = (i, v) => { const notas = [...m.notas]; notas[i] = v.replace(/[^\d,.]/g, '').slice(0, 4); onChange({ notas }) }
  const setRec = (i) => { const rec = [...m.rec]; rec[i] = !rec[i]; onChange({ rec }) }
  const periodoSim = sim?.periodo ?? (r.faltantes[0] ?? 2)
  const valorSim = sim?.valor ?? (limpiarNota(m.notas[periodoSim]) ?? 35)
  const rs = simular(m.notas, periodoSim, valorSim, m.rec)

  return (
    <div className="border-t border-slate-100 px-4 pb-4 pt-3 space-y-4">
      <div className="grid grid-cols-3 gap-2">
        {[0, 1, 2].map(i => {
          const n = limpiarNota(m.notas[i])
          return (
            <div key={i}>
              <label className="label">P{i + 1} · {pct(PESOS[i])}</label>
              <input className="input text-center text-lg" inputMode="decimal" placeholder="—" value={m.notas[i]} onChange={e => setNota(i, e.target.value)} />
              {n !== null && n < APRUEBA && (
                <label className="mt-1 flex items-center gap-1 text-[11px] text-slate-600">
                  <input type="checkbox" checked={m.rec[i]} onChange={() => setRec(i)} /> recuperé
                </label>
              )}
            </div>
          )
        })}
      </div>

      {r.pasos.length > 0 && (
        <div className={`rounded-xl p-3 text-sm ${r.estado === 'verde' ? 'bg-emerald-50 text-emerald-900' : r.estado === 'amarillo' ? 'bg-amber-50 text-amber-900' : 'bg-red-50 text-red-900'}`}>
          <p className="font-bold">{TEXTO[r.estado]}</p>
          {r.completo ? (
            <p>Definitiva: <b>{fmt(r.definitiva)}</b>. {r.definitiva >= APRUEBA ? 'Aprobaste la materia.' : 'La materia queda perdida.'}</p>
          ) : (
            <>
              <p>Llevas <b>{fmt(r.acumulado, 2)}</b> de {fmt(r.pesoUsado * 50)} posibles hasta ahora.</p>
              {!r.alcanzable ? <p>Ni con 50 en lo que falta llegas a 35.</p>
                : r.necesita <= 10 ? <p>Ya aprobaste pase lo que pase.</p>
                : <p>Necesitas al menos <b>{fmt(Math.ceil(r.necesita * 10) / 10)}</b> en {r.faltantes.length > 1 ? 'cada periodo que falta' : `el periodo ${r.faltantes[0] + 1}`}.</p>}
            </>
          )}
          <button className="mt-2 text-xs font-semibold underline" onClick={() => setVerOperacion(!verOperacion)}>
            {verOperacion ? 'Ocultar la operación' : 'Muéstrame la operación'}
          </button>
          {verOperacion && (
            <div className="mt-2 space-y-1 rounded-lg bg-dark-800/70 p-2 font-mono text-xs">
              {r.pasos.map(p => <p key={p.periodo}>{p.texto}</p>)}
              <p>Acumulado: {r.pasos.map(p => fmt(p.aporte, 2)).join(' + ')} = <b>{fmt(r.acumulado, 2)}</b></p>
              {r.despeje && <><p className="pt-1 font-sans font-semibold">¿Cuánto necesito?</p>{r.despeje.map((l, k) => <p key={k}>{l}</p>)}</>}
            </div>
          )}
        </div>
      )}

      {/* Simulador */}
      <div className="rounded-xl border border-dashed border-slate-300 p-3">
        <div className="flex items-center justify-between">
          <p className="text-sm font-semibold">¿Qué pasa si…?</p>
          <select className="rounded-lg border border-dark-600 px-2 py-1 text-xs" value={periodoSim} onChange={e => setSim({ periodo: Number(e.target.value), valor: valorSim })}>
            {[0, 1, 2].map(i => <option key={i} value={i}>…en el periodo {i + 1}</option>)}
          </select>
        </div>
        <div className="mt-2 flex items-center gap-3">
          <input type="range" min="10" max="50" step="1" className="flex-1 accent-blue-700" value={valorSim} onChange={e => setSim({ periodo: periodoSim, valor: Number(e.target.value) })} />
          <span className="w-10 text-right text-lg font-bold">{valorSim}</span>
        </div>
        <p className="mt-1 text-xs text-slate-600">
          Si sacas <b>{valorSim}</b> en el periodo {periodoSim + 1}: {rs.completo ? <>definitiva <b>{fmt(rs.definitiva)}</b> ({rs.definitiva >= APRUEBA ? 'apruebas' : 'pierdes'})</> : <>acumulado <b>{fmt(rs.acumulado, 2)}</b>{rs.alcanzable && rs.necesita > 10 ? <>, y faltaría sacar {fmt(Math.ceil(rs.necesita * 10) / 10)}</> : null}</>}.
        </p>
        <p className="mt-1 text-[11px] text-slate-500">Cada punto que subas aquí mueve la definitiva solo {fmt(PESOS[periodoSim], 1)}: la nota entra multiplicada por su peso, no completa.</p>
      </div>

      <button className="text-xs text-slate-400 underline" onClick={onQuitar}>Quitar esta materia</button>
    </div>
  )
}

function Hoja({ titulo, onCerrar, children }) {
  return (
    <div className="fixed inset-0 z-40 flex items-end bg-black/40" onClick={onCerrar}>
      <div className="max-h-[85dvh] w-full overflow-y-auto rounded-t-2xl bg-dark-800 p-5" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between"><h3 className="text-lg font-bold">{titulo}</h3><button className="text-sm text-slate-500" onClick={onCerrar}>Cerrar</button></div>
        <div className="mt-3 space-y-3">{children}</div>
      </div>
    </div>
  )
}

function Quiz({ materias, onCerrar }) {
  const { sesion } = useSesion()
  // Toma la primera materia con notas
  const m = materias.find(x => x.notas.some(n => limpiarNota(n) !== null))
  const [preguntas] = useState(() => armarQuiz(m.notas))
  const [resp, setResp] = useState([null, null, null])
  const [enviado, setEnviado] = useState(false)
  const [punto, setPunto] = useState(null)
  const aciertos = preguntas.reduce((a, p, i) => a + (resp[i] !== null && p.opciones[resp[i]].ok ? 1 : 0), 0)

  async function enviar() {
    setEnviado(true)
    if (aciertos === 3 && sesion?.rol === 'estudiante') {
      try { setPunto((await datos.puntoQuizCalculadora(sesion.token)) ? 'ganado' : 'ya') } catch { setPunto('error') }
    }
  }

  return (
    <Hoja titulo={`Mini-quiz · ${m.nombre}`} onCerrar={onCerrar}>
      <p className="text-sm text-slate-600">Tres preguntas con tus propias notas. Si aciertas las tres, ganas 1 punto positivo.</p>
      {preguntas.map((p, i) => (
        <div key={i} className="rounded-xl border border-dark-600 p-3">
          <p className="text-sm font-semibold">{i + 1}. {p.texto}</p>
          <div className="mt-2 grid grid-cols-2 gap-2">
            {p.opciones.map((o, k) => {
              const sel = resp[i] === k
              const cls = !enviado ? (sel ? 'border-blue-600 bg-blue-50' : 'border-dark-600')
                : o.ok ? 'border-emerald-500 bg-emerald-50' : sel ? 'border-red-400 bg-red-50' : 'border-dark-600 opacity-60'
              return <button key={k} disabled={enviado} className={`rounded-lg border px-2 py-2 text-sm ${cls}`} onClick={() => setResp(r => r.map((v, j) => (j === i ? k : v)))}>
                <b className="mr-1 text-slate-400">{'ABCD'[k]}</b>{o.texto}</button>
            })}
          </div>
          {enviado && <p className="mt-2 text-xs text-slate-600">{p.explicacion}</p>}
        </div>
      ))}
      {!enviado ? (
        <button className="btn-primary w-full" disabled={resp.includes(null)} onClick={enviar}>Revisar</button>
      ) : (
        <div className="rounded-xl bg-slate-100 p-3 text-center text-sm">
          <p className="text-lg font-bold">{aciertos} de 3</p>
          {aciertos === 3 ? (
            !sesion ? <p>¡Perfecto! Entra con tu PIN para que el punto cuente.</p>
            : punto === 'ganado' ? <p className="text-emerald-700 font-semibold">+1 punto: acertaste el mini-quiz de porcentajes 🎉</p>
            : punto === 'ya' ? <p>Ya ganaste este punto hoy (o llegaste al tope de la semana). Vuelve mañana.</p>
            : punto === 'error' ? <p className="text-red-700">No se pudo registrar el punto. Intenta más tarde.</p>
            : <p>Registrando…</p>
          ) : <p>Revisa las explicaciones y vuelve a intentarlo mañana con otras notas.</p>}
          <button className="btn-secondary mt-3 w-full" onClick={onCerrar}>Cerrar</button>
        </div>
      )}
    </Hoja>
  )
}
