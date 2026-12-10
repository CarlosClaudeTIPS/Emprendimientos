import { useEffect, useState } from 'react'
import { useSesion } from '../lib/sesion.jsx'
import { pushDisponible, estadoPush, activarPush, desactivarPush } from '../lib/push.js'

export default function BotonNotificaciones() {
  const { sesion } = useSesion()
  const [estado, setEstado] = useState('no')
  const [msg, setMsg] = useState('')
  useEffect(() => { estadoPush().then(setEstado) }, [])
  if (!pushDisponible()) return (
    <div className="card text-sm text-slate-600">
      <h3 className="font-bold text-slate-800">Notificaciones</h3>
      <p>Avisan cuando alguien publica una tarea y mandan dos resúmenes al día (4:00 p.m. y 7:00 p.m.). Se activan cuando la app esté conectada al servidor{/iphone|ipad/i.test(navigator.userAgent) ? ' y, en iPhone, después de agregarla a la pantalla de inicio' : ''}.</p>
    </div>
  )
  const act = async () => { try { await activarPush(sesion.token); setEstado('activo'); setMsg('Listo, te avisaremos.') } catch (e) { setMsg(e.message) } }
  const des = async () => { await desactivarPush(); setEstado('inactivo'); setMsg('Notificaciones apagadas.') }
  return (
    <div className="card text-sm">
      <h3 className="font-bold">Notificaciones</h3>
      <p className="text-slate-600">Una cuando publican una tarea nueva y dos resúmenes al día: 4:00 p.m. y 7:00 p.m.</p>
      {estado === 'bloqueado' ? <p className="mt-2 text-amber-700">Las bloqueaste en el navegador. Actívalas en los ajustes del sitio.</p>
        : estado === 'activo' ? <button className="btn-secondary mt-2 w-full" onClick={des}>Apagar notificaciones</button>
        : <button className="btn-primary mt-2 w-full" onClick={act}>Activar notificaciones</button>}
      {msg && <p className="mt-2 text-xs text-slate-500">{msg}</p>}
    </div>
  )
}
