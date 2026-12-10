// Pestaña "Mi curso" dentro de la app Saber 11: notas, tareas (muro, calendario, tablón),
// puntos y herramientas de clase para el estudiante; panel del director de grupo para el docente.
import { useEffect, useState } from 'react'
import { ir } from '../lib/nav'
import { Titulo, Vacio } from '../components/ui'
import { useSesion } from './lib/sesion.jsx'
import { datos, MODO_LOCAL } from './lib/datos.js'
import Calculadora from './paginas/Calculadora.jsx'
import Tareas from './paginas/Tareas.jsx'
import Puntos from './paginas/Puntos.jsx'
import Herramientas from './paginas/Herramientas.jsx'
import PanelDocente from './paginas/PanelDocente.jsx'
import BotonNotificaciones from './componentes/BotonNotificaciones.jsx'

const SEGMENTOS = [['notas', 'Notas'], ['tareas', 'Tareas'], ['puntos', 'Puntos'], ['mas', 'Más']]

export default function MiCurso({ usuario, params }) {
  const { sesion, grupos, abrirGrupo, error, grupoId } = useSesion()
  const seg = SEGMENTOS.some(([k]) => k === params?.s) ? params.s : 'notas'
  const esDocente = usuario.rol !== 'estudiante'

  if (usuario.previsualizacion) return <><Titulo>Mi curso</Titulo><Vacio>Esta pestaña la ve cada estudiante con los datos de su curso. Como docente, ábrela desde tu propia vista (menú «Mi curso»).</Vacio></>
  if (error) return <><Titulo>Mi curso</Titulo><p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p></>
  if (sesion === undefined) return <p className="text-sm text-gray-400">Cargando…</p>

  if (esDocente) {
    if (!sesion) {
      if (!grupos.length) return <><Titulo>Mi curso</Titulo><Vacio>Primero crea un grupo en «Grupos» e inscribe a tus estudiantes: ese grupo es tu curso.</Vacio></>
      return (
        <div className="space-y-3">
          <Titulo sub="Elige el grupo que diriges">Mi curso</Titulo>
          {grupos.map(g => <button key={g.id} className="card w-full text-left hover:border-brand-blue" onClick={() => abrirGrupo(g.id)}><p className="font-semibold">{g.nombre}</p><p className="text-xs text-gray-400">{[g.colegio, g.curso].filter(Boolean).join(' · ')}</p></button>)}
        </div>
      )
    }
    const g = grupos.find(x => x.id === grupoId)
    return (
      <div className="max-w-2xl mx-auto space-y-3">
        <Titulo sub={g ? [g.colegio, g.curso].filter(Boolean).join(' · ') : null} accion={grupos.length > 1 && <button className="btn-secondary text-xs" onClick={() => abrirGrupo(null)}>Cambiar grupo</button>}>Mi curso {g?.nombre ?? ''}</Titulo>
        <PanelDocente />
      </div>
    )
  }

  if (!sesion) return <><Titulo>Mi curso</Titulo><Vacio>Tu cuenta aún no está en un grupo. Cuando tu docente te acepte en su grupo, aquí verás las tareas, el calendario y los puntos de tu curso.</Vacio></>

  return (
    <div className="max-w-md mx-auto md:max-w-2xl space-y-4">
      <Titulo sub={MODO_LOCAL ? 'Modo local: los datos quedan en este dispositivo' : null}>Mi curso {usuario.curso ?? ''}</Titulo>
      <div className="grid grid-cols-4 gap-1 rounded-xl bg-dark-700 p-1 text-sm font-semibold" role="tablist">
        {SEGMENTOS.map(([k, l]) => <button key={k} role="tab" aria-selected={seg === k} className={`rounded-lg py-2 ${seg === k ? 'bg-dark-800 shadow text-brand-blue' : 'text-gray-400'}`} onClick={() => ir('curso', { s: k })}>{l}</button>)}
      </div>
      {seg === 'notas' && <Calculadora />}
      {seg === 'tareas' && <Tareas />}
      {seg === 'puntos' && <Puntos />}
      {seg === 'mas' && <Mas sesion={sesion} />}
    </div>
  )
}

function Mas({ sesion }) {
  const [vista, setVista] = useState('herramientas')
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-1 rounded-xl bg-dark-700 p-1 text-xs font-semibold">
        {[['herramientas', 'Herramientas de clase'], ['perfil', 'Mi perfil']].map(([k, l]) => <button key={k} className={`rounded-lg py-2 ${vista === k ? 'bg-dark-800 shadow text-brand-blue' : 'text-gray-400'}`} onClick={() => setVista(k)}>{l}</button>)}
      </div>
      {vista === 'herramientas' ? <Herramientas /> : <Perfil sesion={sesion} />}
    </div>
  )
}

function Perfil({ sesion }) {
  const [puntos, setPuntos] = useState([])
  useEffect(() => { datos.misPuntos(sesion.persona_id).then(setPuntos).catch(() => {}) }, [sesion.persona_id])
  const total = puntos.reduce((a, p) => a + p.valor, 0)
  return (
    <div className="space-y-4">
      <div className="card">
        <div className="flex items-baseline justify-between"><h3 className="font-bold">Mis puntos positivos</h3><span className="text-2xl font-black text-brand-blue">{total}</span></div>
        {puntos.length === 0 ? <p className="mt-1 text-sm text-slate-500">Todavía no tienes puntos. Avisa una tarea o acierta el mini-quiz.</p>
          : <ul className="mt-2 space-y-1 text-sm">{puntos.map(p => <li key={p.id} className="flex gap-2"><span className="font-bold text-emerald-700">+{p.valor}</span><span className="text-slate-700">{p.motivo}, {new Date(p.fecha).toLocaleDateString('es-CO', { day: 'numeric', month: 'long' })}</span></li>)}</ul>}
      </div>
      <BotonNotificaciones />
      <div className="card text-sm text-slate-600">
        <p>Tus notas <b>no se guardan en el servidor</b>: solo viven en este celular. Lo que sí se guarda es tu nombre y los puntos positivos que vayas ganando.</p>
      </div>
    </div>
  )
}
