import { describe, it, expect } from 'vitest'
import { tablaPosiciones, textoMiPuesto, metaColectiva, insigniasGanadas, textoResumen } from './ranking.js'

const lista = [
  { estudiante_id: 'a', nombre: 'Ana', total: 9 }, { estudiante_id: 'b', nombre: 'Beto', total: 12 },
  { estudiante_id: 'c', nombre: 'Caro', total: 12 }, { estudiante_id: 'd', nombre: 'Dani', total: 3 }, { estudiante_id: 'e', nombre: 'Eli', total: 0 },
]
describe('tablaPosiciones', () => {
  it('top N con empates y solo mi puesto', () => {
    const r = tablaPosiciones(lista, 3, 'd')
    expect(r.top.map(t => [t.puesto, t.nombre])).toEqual([[1, 'Beto'], [1, 'Caro'], [3, 'Ana']])
    expect(r.mio).toEqual({ puesto: 4, total: 3 })
    expect(r.top).toHaveLength(3)                      // nunca la lista completa
    expect(textoMiPuesto(r.mio)).toBe('Vas en el puesto 4 con 3 puntos.')
    expect(r.totalCurso).toBe(36)
  })
  it('nadie con 0 puntos entra al Top', () => {
    const r = tablaPosiciones([{ estudiante_id: 'a', nombre: 'Ana', total: 1 }, { estudiante_id: 'b', nombre: 'Beto', total: 0 }], 3, 'b')
    expect(r.top.map(x => x.nombre)).toEqual(['Ana']); expect(r.mio).toEqual({ puesto: 2, total: 0 })
  })
  it('sin sesion no hay puesto propio', () => expect(tablaPosiciones(lista, 3).mio).toBeNull())
})
describe('metaColectiva', () => {
  it('porcentaje y faltante', () => {
    expect(metaColectiva(36, 100)).toMatchObject({ pct: 36, faltan: 64, cumplida: false })
    expect(metaColectiva(120, 100)).toMatchObject({ pct: 100, cumplida: true })
    expect(metaColectiva(5, 0).meta).toBe(0)
  })
})
describe('insigniasGanadas', () => {
  it('por umbrales', () => {
    expect(insigniasGanadas({ total: 0, tareasValidadas: 0, confirmaciones: 0 })).toEqual([])
    expect(insigniasGanadas({ total: 5, tareasValidadas: 3, confirmaciones: 10, puestoAnterior: 5, puestoActual: 2 }))
      .toEqual(['primer_punto', 'cinco_puntos', 'avisador', 'confirmador', 'subio_puesto'])
    expect(insigniasGanadas({ total: 1, puestoAnterior: 2, puestoActual: 2 })).toEqual(['primer_punto'])
  })
})
describe('textoResumen', () => {
  it('arma la frase del enunciado', () => {
    expect(textoResumen([{ descripcion: 'taller', materia: 'Español' }, { descripcion: 'traer materiales', materia: 'Tecnología' }]))
      .toBe('Para mañana: taller de Español y traer materiales de Tecnología')
    expect(textoResumen([])).toBeNull()
  })
})
