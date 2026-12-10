import { useState } from 'react'
import { ChevronDown, ChevronRight, Play } from 'lucide-react'
import { resumirPorTema, resumirPorCompetencia, cruceTemaCompetencia, subtemasDebiles, COLOR_SEMAFORO, NOMBRE_SEMAFORO, MIN_INTENTOS } from '../lib/avance-temas'
import { MATERIAS } from '../lib/materias'
import { competenciasDe, nombreCompetencia } from '../lib/taxonomia'
import { ir } from '../lib/nav'
import { Vacio, fechaCorta } from './ui'

// ─── Mapa de calor por temas ─────────────────────────────────────────────────
// Lo usan Mi avance › Temas (un estudiante), Docente › Grupo › Temas (curso entero) y el detalle de
// estudiante. `intentos` ya filtrados; `preguntas` aprobadas para contar disponibles; `onPracticar`
// (solo estudiante) abre la práctica por subtema.

const Celda = ({ c, onClick, titulo }) => (
  <button type="button" onClick={onClick} disabled={!onClick} title={titulo} className="rounded-md h-9 flex flex-col items-center justify-center text-[11px] leading-tight font-medium text-brand-navy disabled:cursor-default"
    style={{ background: COLOR_SEMAFORO[c?.semaforo ?? 'gris'], opacity: c?.semaforo === 'gris' ? 0.35 : 1 }}>
    {c?.intentos ? <>{c.precision} %<span className="font-normal opacity-80">{c.intentos}</span></> : '—'}
  </button>
)

export default function MapaTemas({ intentos, preguntas, vistas = new Set(), porId = null, conEstudiantes = false, onPracticar = null, prueba: pruebaInicial = 'matematicas', detalleEstudiantes = null }) {
  const [prueba, setPrueba] = useState(pruebaInicial)
  const [abierto, setAbierto] = useState(null)
  const [cruce, setCruce] = useState(false)
  const resumen = resumirPorTema(intentos, preguntas, { vistas, porId, conEstudiantes })
  const temas = resumen.filter(t => t.prueba === prueba)
  const debiles = subtemasDebiles(resumen, 3)
  const competencias = competenciasDe(prueba)
  const porComp = Object.fromEntries(resumirPorCompetencia(intentos, prueba).map(c => [c.id, c]))
  const cruzado = cruce ? cruceTemaCompetencia(intentos, prueba, porId) : []
  const celda = (tid, cid) => cruzado.find(c => c.tema_id === tid && c.competencia === cid)
  const nada = intentos.length === 0

  return (
    <div className="space-y-3">
      {debiles.length > 0 && (
        <div className="card">
          <p className="font-medium mb-1">{conEstudiantes ? 'Subtemas más flojos del grupo' : 'Donde más conviene practicar'}</p>
          <p className="text-xs text-gray-500 mb-2">Los tres subtemas con menor acierto (mínimo {MIN_INTENTOS} respuestas) que tienen preguntas disponibles.</p>
          <div className="space-y-1.5">
            {debiles.map(s => (
              <div key={s.id} className="flex items-center gap-2 text-sm">
                <span className="inline-block w-2.5 h-2.5 rounded-full shrink-0" style={{ background: COLOR_SEMAFORO[s.semaforo] }} />
                <span className="flex-1 min-w-0 truncate">{s.nombre}<span className="text-gray-500 text-xs"> · {MATERIAS.find(m => m.id === s.prueba)?.nombre}</span></span>
                <span className="text-gray-300 text-xs shrink-0">{s.precision} % de {s.intentos}</span>
                {onPracticar && <button className="btn-primary !px-2.5 !py-1 text-xs shrink-0" onClick={() => onPracticar(s.id)}><Play size={12} /> Practicar</button>}
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="flex gap-1.5 overflow-x-auto -mx-4 px-4 pb-1">
        {MATERIAS.map(m => <button key={m.id} onClick={() => { setPrueba(m.id); setAbierto(null) }} className={`badge shrink-0 border px-3 py-1 ${prueba === m.id ? 'border-brand-blue text-white' : 'border-dark-600 text-gray-400'}`}>{m.nombre}</button>)}
      </div>

      {nada && <Vacio>Todavía no hay respuestas. El mapa se llena a medida que {conEstudiantes ? 'el grupo practica' : 'practicas'}.</Vacio>}

      {/* Mapa por tema; al abrir un tema, sus subtemas */}
      <div className="card p-0 divide-y divide-dark-700">
        <div className="px-3 py-2 flex items-center justify-between gap-2">
          <p className="text-xs text-gray-400">Verde ≥ 75 % · amarillo 50-74 % · rojo &lt; 50 % · gris: menos de {MIN_INTENTOS} respuestas</p>
          {competencias.length > 0 && <button className={`badge border shrink-0 ${cruce ? 'border-brand-blue text-white' : 'border-dark-600 text-gray-400'}`} onClick={() => setCruce(!cruce)}>tema × competencia</button>}
        </div>
        {cruce && (
          <div className="px-3 py-2 overflow-x-auto">
            <div className="grid gap-1 min-w-[420px]" style={{ gridTemplateColumns: `minmax(120px, 1.4fr) repeat(${competencias.length}, 1fr)` }}>
              <span />
              {competencias.map(c => <span key={c.id} className="text-[11px] text-gray-400 text-center truncate" title={nombreCompetencia(c.id)}>{nombreCompetencia(c.id)}</span>)}
              {temas.map(t => [<span key={t.id} className="text-xs truncate self-center">{t.nombre}</span>, ...competencias.map(c => <Celda key={t.id + c.id} c={celda(t.id, c.id)} titulo={`${t.nombre} · ${nombreCompetencia(c.id)}`} />)])}
              <span className="text-xs text-gray-400 self-center">Toda la prueba</span>
              {competencias.map(c => <Celda key={'tot' + c.id} c={porComp[c.id]} titulo={nombreCompetencia(c.id)} />)}
            </div>
          </div>
        )}
        {temas.map(t => {
          const esta = abierto === t.id
          return (
            <div key={t.id}>
              <button className="w-full text-left px-3 py-2.5 flex items-center gap-2" onClick={() => setAbierto(esta ? null : t.id)} aria-expanded={esta}>
                <span className="inline-block w-3 h-3 rounded-sm shrink-0" style={{ background: COLOR_SEMAFORO[t.semaforo], opacity: t.semaforo === 'gris' ? 0.35 : 1 }} />
                <span className="flex-1 min-w-0 truncate text-sm font-medium">{t.nombre}</span>
                <span className="text-xs text-gray-400 shrink-0">{t.intentos ? `${t.precision} % · ${t.intentos} resp.${conEstudiantes ? ` · ${t.estudiantes} est.` : ''}` : NOMBRE_SEMAFORO.gris}</span>
                {esta ? <ChevronDown size={15} className="text-gray-500 shrink-0" /> : <ChevronRight size={15} className="text-gray-500 shrink-0" />}
              </button>
              {esta && (
                <div className="px-3 pb-2 grid gap-1" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))' }}>
                  {t.subtemas.map(s => (
                    <div key={s.id} className="rounded-lg border border-dark-700 p-2 text-xs flex flex-col gap-1">
                      <div className="flex items-center gap-1.5"><span className="inline-block w-2 h-2 rounded-full shrink-0" style={{ background: COLOR_SEMAFORO[s.semaforo] }} /><span className="truncate font-medium" title={s.nombre}>{s.nombre}</span></div>
                      <span className="text-gray-400">{s.intentos ? `${s.precision} % · ${s.intentos} resp.${s.ultimo ? ` · ${fechaCorta(s.ultimo)}` : ''}${conEstudiantes ? ` · ${s.estudiantes} est.` : ''}` : s.disponibles ? 'sin practicar' : 'sin preguntas aún'}</span>
                      <div className="flex gap-1 mt-auto">
                        {onPracticar && s.disponibles > 0 && <button className="btn-ghost !px-2 !py-0.5 text-[11px] whitespace-nowrap" onClick={() => onPracticar(s.id)}><Play size={11} /> Practicar</button>}
                        {detalleEstudiantes && s.intentos > 0 && <button className="btn-ghost !px-2 !py-0.5 text-[11px] whitespace-nowrap" onClick={() => detalleEstudiantes(s)}>Por estudiante</button>}
                        {!conEstudiantes && <button className="btn-ghost !px-2 !py-0.5 text-[11px] whitespace-nowrap" onClick={() => ir('ficha', { id: s.id })}>Ficha</button>}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
