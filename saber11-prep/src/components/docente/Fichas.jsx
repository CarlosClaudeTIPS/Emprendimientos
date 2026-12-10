import { useEffect, useState } from 'react'
import { Eye, Save, Plus, Trash2 } from 'lucide-react'
import { listarFichas, guardarFicha, FICHA_VACIA, contextoFicha } from '../../lib/fichas'
import { TEMAS, temasDe } from '../../lib/temas'
import { MATERIAS } from '../../lib/materias'
import { ir } from '../../lib/nav'
import { puedeEditar } from '../../lib/roles'
import { taxonomia, nombreTipoError } from '../../lib/taxonomia'
import { Badge } from '../ui'
import { CuerpoFicha } from '../Ficha'

// ─── Panel docente: fichas del glosario (una por tema y por subtema) ─────────
// Lista por área con el estado de cada ficha; al tocar una se edita por campos (sin JSON).

export default function Fichas({ usuario, params = {} }) {
  const [fichas, setFichas] = useState(null)
  const [prueba, setPrueba] = useState(params.prueba ?? 'matematicas')
  const [abierta, setAbierta] = useState(params.id ?? null)
  const editable = puedeEditar(usuario)
  const cargar = async () => setFichas(Object.fromEntries((await listarFichas()).map(f => [f.id, f])))
  useEffect(() => { cargar() }, [])
  useEffect(() => { if (params.id) { setAbierta(params.id); const c = contextoFicha(params.id); if (c) setPrueba(c.prueba) } }, [params.id])
  if (!fichas) return <p className="text-sm text-gray-400">Cargando…</p>

  const estadoDe = (id) => fichas[id]?.estado ?? 'sin_ficha'
  const Estado = ({ id }) => { const e = estadoDe(id); return <Badge tono={e === 'publicada' ? 'verde' : e === 'borrador' ? 'ambar' : 'gris'}>{e === 'sin_ficha' ? 'sin ficha' : e}</Badge> }
  const totales = Object.values(fichas).reduce((a, f) => { a[f.estado] = (a[f.estado] ?? 0) + 1; return a }, {})
  const nTemas = TEMAS.length + TEMAS.reduce((a, t) => a + t.subtemas.length, 0)

  if (abierta) return <EditorFicha id={abierta} ficha={fichas[abierta] ?? FICHA_VACIA(abierta)} editable={editable} usuario={usuario} onCerrar={() => { setAbierta(null); cargar() }} />

  return (
    <div className="space-y-3">
      <p className="text-xs text-gray-500">Glosario: {totales.publicada ?? 0} publicadas · {totales.borrador ?? 0} en borrador · {nTemas - Object.keys(fichas).length} sin ficha. El estudiante solo ve las publicadas; cada ficha tiene su botón de practicar.</p>
      <div className="flex gap-1.5 overflow-x-auto -mx-4 px-4 pb-1">
        {MATERIAS.map(m => <button key={m.id} onClick={() => setPrueba(m.id)} className={`badge shrink-0 border px-3 py-1 ${prueba === m.id ? 'border-brand-blue text-white' : 'border-dark-600 text-gray-400'}`}>{m.nombre}</button>)}
      </div>
      {temasDe(prueba).map(t => (
        <div key={t.id} className="card p-0 divide-y divide-dark-700">
          <button className="w-full text-left px-3 py-2.5 flex items-center gap-2" onClick={() => setAbierta(t.id)}>
            <span className="font-semibold text-brand-navy flex-1 min-w-0 truncate">{t.nombre}</span><span className="text-xs text-gray-500">ficha del tema</span><Estado id={t.id} />
          </button>
          {t.subtemas.map(s => (
            <button key={s.id} className="w-full text-left pl-7 pr-3 py-2 flex items-center gap-2 text-sm hover:bg-dark-700/50" onClick={() => setAbierta(s.id)}>
              <span className="flex-1 min-w-0 truncate">{s.nombre}</span><Estado id={s.id} />
            </button>
          ))}
        </div>
      ))}
    </div>
  )
}

const Campo = ({ etiqueta, children, ayuda }) => <label className="block"><span className="text-xs font-semibold text-gray-400">{etiqueta}</span>{ayuda && <span className="text-xs text-gray-500"> · {ayuda}</span>}{children}</label>

function Lista({ valor, onCambio, placeholder }) {
  return (
    <div className="space-y-1">
      {valor.map((v, i) => (
        <div key={i} className="flex gap-1">
          <input className="input flex-1" value={v} placeholder={placeholder} onChange={e => onCambio(valor.map((x, j) => j === i ? e.target.value : x))} />
          <button type="button" className="btn-ghost !px-2" aria-label="Quitar" onClick={() => onCambio(valor.filter((_, j) => j !== i))}><Trash2 size={14} /></button>
        </div>
      ))}
      <button type="button" className="btn-ghost text-xs" onClick={() => onCambio([...valor, ''])}><Plus size={13} /> Agregar</button>
    </div>
  )
}

function EditorFicha({ id, ficha, editable, usuario, onCerrar }) {
  const [f, setF] = useState({ ...ficha, ejemplo: ficha.ejemplo ?? { enunciado: '', pasos: [], respuesta: '' }, formulas: ficha.formulas ?? [], errores_comunes: ficha.errores_comunes ?? [] })
  const [vista, setVista] = useState(false)
  const [guardando, setGuardando] = useState(false)
  const ctx = contextoFicha(id)
  const tipos = taxonomia().tipos_error ?? []
  const set = (k, v) => setF({ ...f, [k]: v })
  const setEj = (k, v) => setF({ ...f, ejemplo: { ...f.ejemplo, [k]: v } })
  const limpiar = (x) => ({ ...x, formulas: x.formulas.filter(Boolean), ejemplo: { ...x.ejemplo, pasos: (x.ejemplo.pasos ?? []).filter(Boolean) }, errores_comunes: x.errores_comunes.filter(e => e.texto) })
  const guardar = async (estado) => {
    setGuardando(true)
    await guardarFicha({ ...limpiar(f), estado }, usuario)
    setGuardando(false); onCerrar()
  }
  const completa = f.que_es && f.para_que
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2 flex-wrap">
        <button className="btn-ghost text-xs" onClick={onCerrar}>← Fichas</button>
        <span className="font-semibold text-brand-navy">{ctx?.nombre}</span><Badge>{ctx?.nivel}</Badge><Badge tono={f.estado === 'publicada' ? 'verde' : 'ambar'}>{f.estado}</Badge>
        <button className="btn-ghost text-xs ml-auto" onClick={() => setVista(!vista)}><Eye size={13} /> {vista ? 'Editar' : 'Ver como estudiante'}</button>
        <button className="btn-ghost text-xs" onClick={() => ir('ficha', { id })}>Abrir ficha</button>
      </div>
      {vista ? <CuerpoFicha ficha={limpiar(f)} /> : (
        <div className="card space-y-3">
          <Campo etiqueta="Qué es" ayuda="dos o tres frases, sin tecnicismos innecesarios"><textarea className="input min-h-[80px]" value={f.que_es} onChange={e => set('que_es', e.target.value)} disabled={!editable} /></Campo>
          <Campo etiqueta="Para qué sirve y dónde aparece en la prueba" ayuda="contextos típicos y competencia en la que suele evaluarse"><textarea className="input min-h-[70px]" value={f.para_que} onChange={e => set('para_que', e.target.value)} disabled={!editable} /></Campo>
          <Campo etiqueta="Fórmulas y reglas" ayuda="una por línea; puede ir en texto plano"><Lista valor={f.formulas} onCambio={v => set('formulas', v)} placeholder="Ej.: Área del círculo: A = πr²" /></Campo>
          <div className="rounded-xl border border-dark-700 p-3 space-y-2">
            <p className="text-xs font-semibold text-gray-400">Ejemplo resuelto</p>
            <Campo etiqueta="Enunciado"><textarea className="input min-h-[60px]" value={f.ejemplo.enunciado} onChange={e => setEj('enunciado', e.target.value)} disabled={!editable} /></Campo>
            <Campo etiqueta="Pasos" ayuda="uno por línea, en orden"><Lista valor={f.ejemplo.pasos ?? []} onCambio={v => setEj('pasos', v)} placeholder="Paso…" /></Campo>
            <Campo etiqueta="Respuesta"><input className="input" value={f.ejemplo.respuesta ?? ''} onChange={e => setEj('respuesta', e.target.value)} disabled={!editable} /></Campo>
          </div>
          <div className="space-y-1">
            <p className="text-xs font-semibold text-gray-400">Errores comunes <span className="font-normal text-gray-500">· cada uno puede llevar el tipo de error con que se diagnostican los distractores</span></p>
            {f.errores_comunes.map((e, i) => (
              <div key={i} className="flex gap-1">
                <input className="input flex-1" value={e.texto} placeholder="Qué suele hacer mal el estudiante" onChange={ev => set('errores_comunes', f.errores_comunes.map((x, j) => j === i ? { ...x, texto: ev.target.value } : x))} disabled={!editable} />
                <select className="input !w-auto" value={e.tipo_error ?? ''} onChange={ev => set('errores_comunes', f.errores_comunes.map((x, j) => j === i ? { ...x, tipo_error: ev.target.value || undefined } : x))} disabled={!editable}>
                  <option value="">sin tipo</option>{tipos.map(t => <option key={t.id} value={t.id}>{nombreTipoError(t.id)}</option>)}
                </select>
                <button type="button" className="btn-ghost !px-2" aria-label="Quitar" onClick={() => set('errores_comunes', f.errores_comunes.filter((_, j) => j !== i))}><Trash2 size={14} /></button>
              </div>
            ))}
            <button type="button" className="btn-ghost text-xs" onClick={() => set('errores_comunes', [...f.errores_comunes, { texto: '' }])}><Plus size={13} /> Agregar error</button>
          </div>
        </div>
      )}
      {editable && (
        <div className="flex gap-2">
          <button className="btn-secondary flex-1" disabled={guardando} onClick={() => guardar('borrador')}><Save size={15} /> Guardar borrador</button>
          <button className="btn-primary flex-1" disabled={guardando || !completa} onClick={() => guardar('publicada')} title={completa ? '' : 'Completa «Qué es» y «Para qué» antes de publicar'}>Publicar</button>
        </div>
      )}
    </div>
  )
}
