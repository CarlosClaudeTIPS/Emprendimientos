import { describe, it, expect } from 'vitest'
import { bloqueDesdeSesion, cumpleRegla, registrarPracticaEnMiCurso } from './puente-icfes.js'

let nId = 0
const sesion = (extra = {}) => ({
  id: 's' + (++nId), tipo: 'mini', titulo: 'Mini-prueba de Matemáticas', estado: 'terminada',
  pregunta_ids: ['a', 'b', 'c', 'd', 'e', 'f'],
  resultado: { aciertos: 5, total: 6, precision: 83, por_prueba: [{ id: 'matematicas', nombre: 'Matemáticas', total: 6, aciertos: 5 }] },
  ...extra,
})

function memoria() {
  const m = new Map()
  return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }
}

describe('puente ICFES → Mi curso', () => {
  it('arma el bloque con el área de la prueba única', () => {
    const b = bloqueDesdeSesion(sesion())
    expect(b).toMatchObject({ area: 'Matemáticas', tema: 'Mini-prueba de Matemáticas', aciertos: 5, es_repaso: false, valor: 1 })
    expect(b.preguntas).toHaveLength(6)
  })

  it('un simulacro con varias pruebas se registra como Simulacro', () => {
    const b = bloqueDesdeSesion(sesion({ tipo: 'simulacro', resultado: { aciertos: 10, por_prueba: [{ id: 'x', nombre: 'Lectura crítica', total: 8 }, { id: 'y', nombre: 'Sociales', total: 7 }] } }))
    expect(b.area).toBe('Simulacro Saber 11')
  })

  it('no arma nada si la sesión no terminó', () => {
    expect(bloqueDesdeSesion(sesion({ estado: 'en_curso' }))).toBeNull()
    expect(bloqueDesdeSesion(null)).toBeNull()
  })

  it('la regla del punto exige 5 preguntas y 70 %', () => {
    expect(cumpleRegla(bloqueDesdeSesion(sesion()))).toBe(true)
    expect(cumpleRegla(bloqueDesdeSesion(sesion({ resultado: { aciertos: 4, por_prueba: [] } })))).toBe(false)
    expect(cumpleRegla(bloqueDesdeSesion(sesion({ pregunta_ids: ['a', 'b', 'c'], resultado: { aciertos: 3, por_prueba: [] } })))).toBe(false)
  })

  it('envía una sola vez por sesión y devuelve si hubo punto', async () => {
    const llamadas = []
    const api = { terminarBloque: async (token, b) => { llamadas.push([token, b]); return { id: 'b1', punto: true } } }
    const almacen = memoria(); const s = sesion()
    const r1 = await registrarPracticaEnMiCurso('tok', s, { api, almacen })
    const r2 = await registrarPracticaEnMiCurso('tok', s, { api, almacen })
    expect(r1).toMatchObject({ enviado: true, punto: true })
    expect(r2).toMatchObject({ enviado: false, repetida: true })
    expect(llamadas).toHaveLength(1)
    expect(llamadas[0][0]).toBe('tok')
  })

  it('dos envíos simultáneos de la misma sesión llegan una sola vez al servidor', async () => {
    let n = 0
    const api = { terminarBloque: async () => { n++; await new Promise(r => setTimeout(r, 10)); return { id: 'b', punto: false } } }
    const almacen = memoria(); const s = sesion()
    const [a, b] = await Promise.all([registrarPracticaEnMiCurso('tok', s, { api, almacen }), registrarPracticaEnMiCurso('tok', s, { api, almacen })])
    expect(n).toBe(1)
    expect(a).toMatchObject({ enviado: true, punto: false })
    expect(b).toEqual(a)   // el segundo recibe el mismo resultado, para poder mostrar la tarjeta
  })

  it('si el servidor falla, la sesión queda libre para reintentar', async () => {
    let n = 0
    const api = { terminarBloque: async () => { n++; if (n === 1) throw new Error('sin red'); return { id: 'b', punto: true } } }
    const almacen = memoria(); const s = sesion()
    await expect(registrarPracticaEnMiCurso('tok', s, { api, almacen })).rejects.toThrow('sin red')
    expect(await registrarPracticaEnMiCurso('tok', s, { api, almacen })).toMatchObject({ enviado: true, punto: true })
  })

  it('sin token de Mi curso no envía nada', async () => {
    const api = { terminarBloque: async () => { throw new Error('no debía llamarse') } }
    expect(await registrarPracticaEnMiCurso(null, sesion(), { api, almacen: memoria() })).toEqual({ enviado: false })
  })
})
