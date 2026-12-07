import { useEffect, useMemo, useState } from 'react'
import { Play, ChevronDown, ChevronRight, BookOpen } from 'lucide-react'
import { listarPreguntas } from '../../lib/banco'
import { intentosDe, preguntasVistas } from '../../lib/datos'
import { resumirPorTema, COLOR_SEMAFORO, NOMBRE_SEMAFORO } from '../../lib/avance-temas'
import { ir } from '../../lib/nav'
import { MATERIAS, ICONO_PRUEBA } from '../../lib/materias'
import { competenciasDe, nombreCompetencia } from '../../lib/taxonomia'
import { Titulo, Badge } from '../ui'

// ─── Explorar por tema: área → tema → subtema, y armar una sesión ────────────
// Las cuentas (disponibles y nuevas) salen de las preguntas aprobadas que el estudiante puede ver;
// el color viene del mismo cálculo que Mi avance › Temas (lib/avance-temas.js).

export const Punto = ({ semaforo, size = 10 }) => <span title={NOMBRE_SEMAFORO[semaforo]} className="inline-block rounded-full shrink-0" style={{ width: size, height: size, background: COLOR_SEMAFORO[semaforo] }} />

export default function Temas({ usuario, params = {} }) {
  const [d, setD] = useState(null)
  const [prueba, setPrueba] = useState(params.prueba ?? 'matematicas')
  const [abierto, setAbierto] = useState(params.tema ?? null)
  const [sel, setSel] = useState(() => new Set(params.subtemas ? params.subtemas.split(',') : []))
  const [dificultad, setDificultad] = useState('')
  const [competencia, setCompetencia] = useState('')
  const [n, setN] = useState(5)

  useEffect(() => {
    (async () => {
      const [preguntas, intentos, vistas] = await Promise.all([listarPreguntas({ usuario }), intentosDe(usuario.id), preguntasVistas(usuario.id)])
      setD({ resumen: resumirPorTema(intentos, preguntas, { vistas, porId: Object.fromEntries(preguntas.map(p => [p.id, p])) }) })
    })()
  }, [usuario.id])

  const temas = useMemo(() => (d?.resumen ?? []).filter(t => t.prueba === prueba), [d, prueba])
  const m = MATERIAS.find(x => x.id === prueba)
  const seleccion = [...sel]
  const disponibles = temas.flatMap(t => t.subtemas).filter(s => sel.has(s.id)).reduce((a, s) => a + s.disponibles, 0)

  const alternar = (ids, todos) => {
    const s = new Set(sel)
    if (todos) ids.forEach(id => s.add(id)); else ids.forEach(id => s.delete(id))
    setSel(s)
  }
  const cambiarPrueba = (id) => { setPrueba(id); setSel(new Set()); setAbierto(null); setCompetencia('') }
  const practicar = () => ir('practica', { subtemas: seleccion.join(','), n, ...(dificultad ? { dificultad } : {}), ...(competencia ? { competencia } : {}), _t: Date.now() })

  if (!d) return <p className="text-sm text-gray-400">Cargando…</p>

  return (
    <div className="space-y-4 pb-24">
      <Titulo volver sub="Elige uno o varios temas y arma una ronda. El color muestra cómo vas en cada uno.">Practicar por tema</Titulo>

      <div className="flex gap-1.5 overflow-x-auto -mx-4 px-4 pb-1">
        {MATERIAS.map(x => { const I = ICONO_PRUEBA[x.id]; return (
          <button key={x.id} onClick={() => cambiarPrueba(x.id)} className={`badge shrink-0 border px-3 py-1.5 flex items-center gap-1.5 ${prueba === x.id ? 'border-brand-blue text-white' : 'border-dark-600 text-gray-400'}`}><I size={14} /> {x.nombre}</button>
        ) })}
      </div>

      <div className="space-y-2">
        {temas.map(t => {
          const idsTema = t.subtemas.map(s => s.id)
          const todos = idsTema.every(id => sel.has(id)), alguno = idsTema.some(id => sel.has(id))
          const esta = abierto === t.id
          return (
            <div key={t.id} className={`card p-0 overflow-hidden ${alguno ? 'border-brand-blue' : ''}`}>
              <div className="flex items-center gap-2 px-3 py-2.5">
                <input type="checkbox" aria-label={`Todo el tema ${t.nombre}`} className="w-4 h-4 accent-sky-500" checked={todos} ref={el => { if (el) el.indeterminate = alguno && !todos }} onChange={e => alternar(idsTema, e.target.checked)} disabled={t.disponibles === 0} />
                <button className="flex-1 min-w-0 text-left flex items-center gap-2" onClick={() => { setAbierto(esta ? null : t.id); setCompetencia('') }} aria-expanded={esta}>
                  <Punto semaforo={t.semaforo} />
                  <span className="font-semibold text-brand-navy truncate">{t.nombre}</span>
                  <span className="text-xs text-gray-500 ml-auto shrink-0">{t.precision != null ? `${t.precision} % · ` : ''}{t.disponibles} preg.{t.nuevas < t.disponibles ? ` (${t.nuevas} nuevas)` : ''}</span>
                  {esta ? <ChevronDown size={16} className="text-gray-500 shrink-0" /> : <ChevronRight size={16} className="text-gray-500 shrink-0" />}
                </button>
              </div>
              {esta && (
                <div className="border-t border-dark-700 divide-y divide-dark-700">
                  {t.subtemas.map(s => (
                    <label key={s.id} className={`flex items-center gap-2 px-3 py-2 text-sm ${s.disponibles === 0 ? 'opacity-50' : 'cursor-pointer hover:bg-dark-700/50'}`}>
                      <input type="checkbox" className="w-4 h-4 accent-sky-500 ml-6" checked={sel.has(s.id)} disabled={s.disponibles === 0} onChange={e => alternar([s.id], e.target.checked)} />
                      <Punto semaforo={s.semaforo} size={8} />
                      <span className="flex-1 min-w-0">
                        <span className="block truncate">{s.nombre}</span>
                        {s.descripcion_corta && <span className="block text-xs text-gray-500 truncate">{s.descripcion_corta}</span>}
                      </span>
                      <span className="text-xs text-gray-500 shrink-0">{s.intentos ? `${s.precision} % · ` : ''}{s.disponibles === 0 ? 'pronto' : `${s.disponibles}${s.nuevas < s.disponibles ? ` (${s.nuevas} nuevas)` : ''}`}</span>
                      <button type="button" className="btn-ghost !p-1 shrink-0" title="Ver la ficha de este tema" aria-label={`Ficha de ${s.nombre}`} onClick={(e) => { e.preventDefault(); ir('ficha', { id: s.id }) }}><BookOpen size={15} /></button>
                    </label>
                  ))}
                  {competenciasDe(t.prueba).length > 0 && (
                    <div className="px-3 py-2 flex flex-wrap items-center gap-1.5 text-xs">
                      <span className="text-gray-500">Solo la competencia:</span>
                      <button onClick={() => setCompetencia('')} className={`badge border ${!competencia ? 'border-brand-blue text-white' : 'border-dark-600 text-gray-400'}`}>todas</button>
                      {competenciasDe(t.prueba).map(c => <button key={c.id} onClick={() => setCompetencia(c.id)} className={`badge border ${competencia === c.id ? 'border-brand-blue text-white' : 'border-dark-600 text-gray-400'}`}>{nombreCompetencia(c.id)}</button>)}
                    </div>
                  )}
                </div>
              )}
            </div>
          )
        })}
      </div>

      {/* Barra fija para armar la sesión */}
      <div className="fixed bottom-16 sm:bottom-4 left-0 right-0 px-4 z-30 pointer-events-none">
        <div className="max-w-2xl mx-auto card !py-2.5 pointer-events-auto flex flex-wrap items-center gap-2 shadow-xl border-dark-600">
          <span className="text-xs text-gray-400 min-w-0 truncate">{seleccion.length ? `${seleccion.length} subtema${seleccion.length > 1 ? 's' : ''} · ${disponibles} preguntas` : 'Marca uno o varios subtemas'}</span>
          <select className="input !w-auto !py-1 text-xs" value={dificultad} onChange={e => setDificultad(e.target.value)} aria-label="Dificultad">
            <option value="">Toda dificultad</option><option value="1">Baja</option><option value="2">Media</option><option value="3">Alta</option>
          </select>
          <div className="flex rounded-lg overflow-hidden border border-dark-600 text-xs">
            {[5, 10].map(k => <button key={k} onClick={() => setN(k)} className={`px-2.5 py-1 ${n === k ? 'bg-brand-blue text-[#ffffff]' : 'text-gray-400'}`}>{k}</button>)}
          </div>
          <button className="btn-primary !py-1.5 ml-auto" disabled={!seleccion.length} onClick={practicar}><Play size={14} /> Practicar</button>
        </div>
      </div>
      {m && <p className="text-xs text-gray-500">{m.frase} Los subtemas marcados «pronto» todavía no tienen preguntas en el banco.</p>}
    </div>
  )
}
