// Validaciones del PIN compartidas por la app (el hash real lo hace el servidor
// en Supabase; en modo local se hace con Web Crypto en el navegador).

const OBVIOS = new Set([
  '0000','1111','2222','3333','4444','5555','6666','7777','8888','9999',
  '1234','4321','2345','3456','4567','5678','6789','9876','8765','7654','6543','5432',
  '0123','3210','1212','2121','1122','2211','0987','7890',
])

/** Devuelve null si el PIN sirve, o un mensaje de error en español. */
export function validarPin(pin) {
  if (!/^\d{4}$/.test(pin)) return 'El PIN debe tener exactamente 4 números.'
  if (OBVIOS.has(pin)) return 'Ese PIN es muy fácil de adivinar. Prueba otro.'
  return null
}

export const ADVERTENCIA_PIN =
  'No uses tu fecha de nacimiento, tu número de documento ni el PIN de otra cosa.'

export async function hashLocal(pin, salt) {
  const data = new TextEncoder().encode(`${salt}:${pin}`)
  const buf = await crypto.subtle.digest('SHA-256', data)
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('')
}

export function saltAleatorio() {
  const a = new Uint8Array(12); crypto.getRandomValues(a)
  return Array.from(a).map(b => b.toString(16).padStart(2, '0')).join('')
}
