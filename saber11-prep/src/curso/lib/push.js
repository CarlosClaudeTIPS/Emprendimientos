// Notificaciones push (opcionales, solo para quien instala/acepta). Necesita VITE_VAPID_PUBLIC_KEY.
import { datos } from './datos.js'
const CLAVE = import.meta.env.VITE_VAPID_PUBLIC_KEY

export const pushDisponible = () => !!CLAVE && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window

function b64aUint8(b64) {
  const p = '='.repeat((4 - (b64.length % 4)) % 4); const s = (b64 + p).replace(/-/g, '+').replace(/_/g, '/')
  const raw = atob(s); return Uint8Array.from([...raw].map(c => c.charCodeAt(0)))
}
export async function estadoPush() {
  if (!pushDisponible()) return 'no'
  const reg = await navigator.serviceWorker.ready
  const sub = await reg.pushManager.getSubscription()
  return sub ? 'activo' : Notification.permission === 'denied' ? 'bloqueado' : 'inactivo'
}
export async function activarPush(token) {
  const permiso = await Notification.requestPermission()
  if (permiso !== 'granted') throw new Error('No diste permiso para notificaciones.')
  const reg = await navigator.serviceWorker.ready
  const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64aUint8(CLAVE) })
  await datos.guardarSuscripcion(token, sub.toJSON())
}
export async function desactivarPush() {
  const reg = await navigator.serviceWorker.ready
  const sub = await reg.pushManager.getSubscription()
  if (sub) { await datos.borrarSuscripcion(sub.endpoint); await sub.unsubscribe() }
}
