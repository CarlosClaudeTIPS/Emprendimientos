import { describe, it, expect } from 'vitest'
import { presentar, sePuedeMezclar, semillaDe, letraDe, refiereLetras } from './presentar'

const base = { id: 'X-1', prueba: 'matematicas', explicacion: 'Se suma.', opciones: [
  { clave: 'A', texto: '1', correcta: false, explicacion: 'No.' }, { clave: 'B', texto: '2', correcta: true, explicacion: '' },
  { clave: 'C', texto: '3', correcta: false, explicacion: 'No.' }, { clave: 'D', texto: '4', correcta: false, explicacion: 'No.' } ] }

describe('presentar', () => {
  it('reordena con letras nuevas y conserva la clave original', () => {
    const v = presentar(base, { semilla: 7 })
    expect(v.opciones.map(o => o.clave)).toEqual(['A', 'B', 'C', 'D'])
    expect(new Set(v.opciones.map(o => o.clave_original))).toEqual(new Set(['A', 'B', 'C', 'D']))
    const correcta = v.opciones.find(o => o.correcta)
    expect(correcta.clave_original).toBe('B')
    if (v.mezclada) expect(v.orden_opciones).toEqual(v.opciones.map(o => o.clave_original))
  })
  it('es determinista con la misma semilla y reproduce un orden guardado', () => {
    const s = semillaDe('sesion-1:X-1')
    expect(presentar(base, { semilla: s }).orden_opciones).toEqual(presentar(base, { semilla: s }).orden_opciones)
    const v = presentar(base, { orden: ['D', 'B', 'A', 'C'] })
    expect(v.opciones.map(o => o.clave_original)).toEqual(['D', 'B', 'A', 'C'])
    expect(letraDe(v, 'B')).toBe('B'); expect(letraDe(v, 'D')).toBe('A'); expect(letraDe(v, null)).toBe(null)
  })
  it('alguna semilla mezcla de verdad', () => {
    expect([1, 2, 3, 4, 5, 6].some(s => presentar(base, { semilla: s }).mezclada)).toBe(true)
  })
  it('no mezcla cuando el orden tiene significado', () => {
    expect(sePuedeMezclar(base)).toBe(true)
    expect(sePuedeMezclar({ ...base, tipo: 'dos_afirmaciones' })).toBe(false)
    expect(sePuedeMezclar({ ...base, prueba: 'ingles', componente: 'parte_2' })).toBe(false)
    expect(sePuedeMezclar({ ...base, prueba: 'ingles', componente: 'parte_5' })).toBe(true)
    expect(sePuedeMezclar({ ...base, opciones: [...base.opciones.slice(0, 3), { clave: 'D', texto: 'Todas las anteriores' }] })).toBe(false)
    expect(sePuedeMezclar({ ...base, opciones_fijas: true })).toBe(false)
    const conLetras = { ...base, explicacion: 'La opción B es la correcta porque…' }
    expect(refiereLetras(conLetras)).toBe(true)
    expect(presentar(conLetras, { semilla: 3 }).mezclada).toBe(false)
    expect(presentar(conLetras, { semilla: 3 }).opciones[0].clave_original).toBe('A')
  })
})
