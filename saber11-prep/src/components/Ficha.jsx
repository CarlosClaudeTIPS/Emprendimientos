import { useEffect, useState } from 'react'
import { Play, Pencil, ChevronRight } from 'lucide-react'
import { obtenerFicha, contextoFicha } from '../lib/fichas'
import { ir } from '../lib/nav'
import { puedeEditar } from '../lib/roles'
import { nombrePrueba, nombreTipoError } from '../lib/taxonomia'
import { Titulo, Md, Badge, Vacio } from './ui'

// ─── Ficha de un tema o subtema (glosario) ───────────────────────────────────
// El estudiante ve solo fichas publicadas; el docente ve también los borradores con aviso y botón de editar.

export function CuerpoFicha({ ficha }) {
  const ej = ficha.ejemplo
  return (
    <div className="space-y-3">
      {ficha.que_es && <section className="card"><p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-1">Qué es</p><Md texto={ficha.que_es} className="text-[16px]" /></section>}
      {ficha.para_que && <section className="card"><p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-1">Para qué sirve y dónde aparece en la prueba</p><Md texto={ficha.para_que} className="text-[16px]" /></section>}
      {ficha.formulas?.length > 0 && (
        <section className="card"><p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-1">Fórmulas y reglas</p>
          <ul className="space-y-1.5">{ficha.formulas.map((f, i) => <li key={i} className="flex gap-2 text-[16px]"><span className="text-brand-blue shrink-0">•</span><Md texto={f} className="[&_p]:mb-0" /></li>)}</ul>
        </section>
      )}
      {ej?.enunciado && (
        <section className="card"><p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-1">Ejemplo resuelto</p>
          <Md texto={ej.enunciado} className="text-[16px] font-medium text-brand-navy" />
          {ej.pasos?.length > 0 && <ol className="mt-2 space-y-1.5 list-decimal pl-5">{ej.pasos.map((p, i) => <li key={i} className="text-[16px]"><Md texto={p} className="[&_p]:mb-0" /></li>)}</ol>}
          {ej.respuesta && <p className="mt-2 text-[16px] rounded-lg bg-emerald-50 text-emerald-800 px-3 py-2"><b>Respuesta:</b> {ej.respuesta}</p>}
        </section>
      )}
      {ficha.errores_comunes?.length > 0 && (
        <section className="card"><p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-1">Errores comunes</p>
          <ul className="space-y-1.5">{ficha.errores_comunes.map((e, i) => <li key={i} className="flex gap-2 text-[16px]"><span className="text-brand-red shrink-0">✕</span><span><Md texto={e.texto} className="[&_p]:mb-0 [&_p]:inline" />{e.tipo_error && <Badge tono="ambar"> {nombreTipoError(e.tipo_error)}</Badge>}</span></li>)}</ul>
        </section>
      )}
    </div>
  )
}

export default function Ficha({ usuario, params = {} }) {
  const [f, setF] = useState(undefined)
  const ctx = contextoFicha(params.id)
  useEffect(() => { obtenerFicha(params.id).then(setF) }, [params.id])
  if (!ctx) return <Vacio>Ese tema no existe.</Vacio>
  if (f === undefined) return <p className="text-sm text-gray-400">Cargando…</p>
  const docente = puedeEditar(usuario) && !usuario.previsualizacion
  const visible = f && (f.estado === 'publicada' || docente)
  const practicar = ctx.nivel === 'subtema'
    ? <button className="btn-primary w-full !py-3" onClick={() => ir('practica', { subtemas: params.id, n: 5, _t: Date.now() })}><Play size={18} /> Practicar este subtema</button>
    : <button className="btn-primary w-full !py-3" onClick={() => ir('temas', { prueba: ctx.prueba, tema: ctx.tema.id })}><Play size={18} /> Elegir subtemas y practicar</button>
  return (
    <div className="space-y-4">
      <Titulo volver sub={ctx.nivel === 'subtema' ? `${nombrePrueba(ctx.prueba)} › ${ctx.tema.nombre}` : nombrePrueba(ctx.prueba)}>{ctx.nombre}</Titulo>
      {ctx.descripcion && <p className="text-sm text-gray-400 -mt-2">{ctx.descripcion}</p>}
      {docente && f && f.estado !== 'publicada' && <div className="rounded-xl border border-amber-200 bg-amber-50 text-amber-800 text-xs px-3 py-2 flex items-center justify-between gap-2"><span>Borrador: los estudiantes todavía no la ven.</span><button className="font-semibold underline flex items-center gap-1" onClick={() => ir('banco', { ver: 'fichas', id: params.id })}><Pencil size={12} /> Editar y publicar</button></div>}
      {docente && f?.estado === 'publicada' && <button className="btn-ghost text-xs" onClick={() => ir('banco', { ver: 'fichas', id: params.id })}><Pencil size={12} /> Editar esta ficha</button>}
      {visible ? <CuerpoFicha ficha={f} /> : <Vacio>Esta ficha aún se está preparando. Mientras tanto puedes practicar el tema.</Vacio>}
      {practicar}
      {ctx.nivel === 'subtema' && <button className="btn-ghost w-full text-xs" onClick={() => ir('ficha', { id: ctx.tema.id })}>Ver la ficha general de {ctx.tema.nombre} <ChevronRight size={14} /></button>}
    </div>
  )
}
