import { describe, it, expect } from 'vitest'
import { calcular, simular, armarQuiz, limpiarNota, fmt } from './notas.js'

describe('calcular', () => {
  it('ejemplo del enunciado: 32 y 40 → acumulado 21,6 y necesita 33,5', () => {
    const r = calcular([32, 40, null])
    expect(r.acumulado).toBeCloseTo(21.6)
    expect(r.necesita).toBeCloseTo(33.5)
    expect(r.pasos[0].texto).toBe('Periodo 1: 32 × 30% = 9,6')
    expect(r.despeje.join('\n')).toContain('21,6 + 0,4·x ≥ 35')
    expect(r.estado).toBe('verde')
  })
  it('definitiva completa', () => {
    const r = calcular([30, 40, 45])
    expect(r.definitiva).toBeCloseTo(39)
    expect(r.estado).toBe('verde')
    expect(calcular([20, 30, 40]).estado).toBe('rojo')
  })
  it('recuperacion cuenta 35 exacto', () => {
    const r = calcular([20, 40, 40], [true, false, false])
    expect(r.efectivas[0]).toBe(35)
    expect(r.definitiva).toBeCloseTo(38.5)
    // una nota aprobada no se toca aunque marquen recuperado
    expect(calcular([40, 40, 40], [true, false, false]).efectivas[0]).toBe(40)
  })
  it('rojo cuando ya no alcanza ni con 50', () => {
    const r = calcular([10, 10, null])
    expect(r.alcanzable).toBe(false)
    expect(r.estado).toBe('rojo')
  })
  it('amarillo cuando necesita mas de 40', () => {
    expect(calcular([25, 30, null]).necesita).toBeCloseTo(46.25)
    expect(calcular([25, 30, null]).estado).toBe('amarillo')
  })
  it('reparte lo que falta entre varios periodos', () => {
    const r = calcular([null, 30, null])
    expect(r.pesoFaltante).toBeCloseTo(0.7)
    expect(r.necesita).toBeCloseTo((35 - 9) / 0.7)
  })
  it('limpia notas fuera de rango y con coma', () => {
    expect(limpiarNota('60')).toBe(50)
    expect(limpiarNota('3')).toBe(10)
    expect(limpiarNota('37,5')).toBe(37.5)
    expect(limpiarNota('')).toBeNull()
    expect(limpiarNota('abc')).toBeNull()
  })
})

describe('simular', () => {
  it('mejorar 15 puntos en P1 sube solo 4,5', () => {
    const base = calcular([30, 40, 40]).definitiva
    const sim = simular([30, 40, 40], 0, 45).definitiva
    expect(sim - base).toBeCloseTo(4.5)
  })
})

describe('armarQuiz', () => {
  it('3 preguntas con una sola correcta cada una y respuestas repartidas', () => {
    let s = 7; const rnd = () => (s = (s * 9301 + 49297) % 233280) / 233280
    const q = armarQuiz([32, 40, null], rnd)
    expect(q).toHaveLength(3)
    for (const p of q) {
      expect(p.opciones).toHaveLength(4)
      expect(p.opciones.filter(o => o.ok)).toHaveLength(1)
    }
    expect(q[0].opciones.find(o => o.ok).texto).toBe('9,6')
  })
  it('sin notas no hay quiz', () => expect(armarQuiz([null, null, null])).toBeNull())
})

describe('fmt', () => {
  it('usa coma y quita ceros', () => {
    expect(fmt(9.6, 2)).toBe('9,6'); expect(fmt(12, 2)).toBe('12'); expect(fmt(33.5)).toBe('33,5')
  })
})
