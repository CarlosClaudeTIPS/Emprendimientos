import { useEffect, useState } from 'react'
import { intentosDe, preguntasVistas } from '../../lib/datos'
import { listarPreguntas } from '../../lib/banco'
import { ir } from '../../lib/nav'
import { Titulo } from '../ui'
import MapaTemas from '../MapaTemas'

// ─── Mi avance › Temas: cómo voy en cada tema y subtema ──────────────────────
export default function AvanceTemas({ usuario, params = {} }) {
  const [d, setD] = useState(null)
  useEffect(() => {
    (async () => {
      const [intentos, preguntas, vistas] = await Promise.all([intentosDe(usuario.id), listarPreguntas({ usuario }), preguntasVistas(usuario.id)])
      setD({ intentos, preguntas, vistas, porId: Object.fromEntries(preguntas.map(p => [p.id, p])) })
    })()
  }, [usuario.id])
  if (!d) return <p className="text-sm text-gray-400">Cargando…</p>
  return (
    <div className="space-y-4">
      <Titulo sub="Acierto por tema y subtema. Toca un tema para ver el detalle y practicar lo flojo." accion={<button className="btn-secondary !py-1.5 text-xs whitespace-nowrap" onClick={() => ir('temas')}>Practicar</button>}>Mis temas</Titulo>
      <MapaTemas intentos={d.intentos} preguntas={d.preguntas} vistas={d.vistas} porId={d.porId} prueba={params.prueba ?? 'matematicas'} onPracticar={(id) => ir('practica', { subtemas: id, n: 5, _t: Date.now() })} />
      <button className="btn-ghost w-full text-xs" onClick={() => ir('avance', { ver: 'errores' })}>Repasar mis errores por tema</button>
    </div>
  )
}
