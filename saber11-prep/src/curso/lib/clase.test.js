import { describe, it, expect } from 'vitest'
import { calendarioUnificado, resumenTermometro, formatoMMSS, validarBloqueEstudio } from './clase.js'

describe('validarBloqueEstudio', () => {
  it('exige plan y resultado con largo minimo y distintos', () => {
    expect(validarBloqueEstudio('', 'x')).toMatch(/qué vas a hacer/)
    expect(validarBloqueEstudio('Leer el capítulo 3', 'listo')).toMatch(/qué hiciste/)
    expect(validarBloqueEstudio('Resolver la guía de física', 'Resolver la guía de física ')).toMatch(/Copiar el plan/)
    expect(validarBloqueEstudio('Resolver la guía de física', 'Hice los 6 ejercicios de cinemática, me faltó el último.')).toBeNull()
  })
})

describe('calendarioUnificado', () => {
  const nm = (id) => ({ m1: 'Español', m2: 'Física' })[id] ?? '—'
  it('une tareas y evaluaciones por dia, marca choques y omite pasadas', () => {
    const t = [{ id: 1, materia_id: 'm1', descripcion: 'taller', fecha_entrega: '2026-12-10' }, { id: 2, materia_id: 'm1', descripcion: 'vieja', fecha_entrega: '2026-12-01' }]
    const e = [{ id: 3, materia_id: 'm2', tipo: 'evaluacion', titulo: 'Parcial', fecha: '2026-12-10' }, { id: 4, materia_id: 'm1', tipo: 'quiz', titulo: 'Quiz', fecha: '2026-12-10' }, { id: 5, materia_id: 'm2', tipo: 'quiz', titulo: 'Q2', fecha: '2026-12-12' }]
    const c = calendarioUnificado(t, e, nm, '2026-12-07')
    expect(c.map(d => d.fecha)).toEqual(['2026-12-10', '2026-12-12'])
    expect(c[0].items).toHaveLength(3); expect(c[0].choque).toBe(true); expect(c[1].choque).toBe(false)
    expect(c[0].items[1].materia).toBe('Física')
  })
})
describe('termometro', () => {
  it('porcentajes y lectura', () => {
    expect(resumenTermometro({ claro: 8, mas_o_menos: 1, no_claro: 1 })).toMatchObject({ total: 10, claro: 80, lectura: 'Quedó claro para la mayoría' })
    expect(resumenTermometro({ claro: 2, mas_o_menos: 2, no_claro: 6 }).lectura).toBe('Conviene repasar el tema')
    expect(resumenTermometro({}).total).toBe(0)
  })
})
describe('formatoMMSS', () => { it('25:00 y 09:05', () => { expect(formatoMMSS(1500)).toBe('25:00'); expect(formatoMMSS(545)).toBe('09:05') }) })
