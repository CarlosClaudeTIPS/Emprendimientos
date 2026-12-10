import { describe, it, expect } from 'vitest'
import { lunesDe, diasRestantes, textoCuentaRegresiva, evaluarVotos, validarNuevaTarea, separarTareas } from './tareas.js'

describe('fechas', () => {
  it('lunes de la semana', () => {
    expect(lunesDe(new Date(2026, 11, 7))).toBe('2026-12-07')   // lunes
    expect(lunesDe(new Date(2026, 11, 13))).toBe('2026-12-07')  // domingo
  })
  it('cuenta regresiva', () => {
    expect(diasRestantes('2026-12-09', '2026-12-07')).toBe(2)
    expect(textoCuentaRegresiva(2)).toBe('en 2 días')
    expect(textoCuentaRegresiva(1)).toBe('mañana')
    expect(textoCuentaRegresiva(0)).toBe('¡es hoy!')
    expect(textoCuentaRegresiva(-1)).toBe('venció hace 1 día')
  })
})

describe('evaluarVotos', () => {
  it('3 confirmaciones validan', () => {
    const v = [{ estudiante_id: 'a', valor: 'confirmo' }, { estudiante_id: 'b', valor: 'confirmo' }, { estudiante_id: 'c', valor: 'confirmo' }]
    expect(evaluarVotos(v).validada).toBe(true)
    expect(evaluarVotos(v.slice(0, 2)).validada).toBe(false)
  })
  it('un monitor vale por dos', () => {
    const v = [{ estudiante_id: 'm', valor: 'confirmo' }, { estudiante_id: 'b', valor: 'confirmo' }]
    expect(evaluarVotos(v, new Set(['m'])).validada).toBe(true)
  })
  it('en duda con 3 "no es cierto" que superen a los confirmo', () => {
    const v = ['a', 'b', 'c'].map(id => ({ estudiante_id: id, valor: 'no_es_cierto' }))
    expect(evaluarVotos(v).enDuda).toBe(true)
    expect(evaluarVotos([...v, ...['d', 'e', 'f'].map(id => ({ estudiante_id: id, valor: 'confirmo' }))]).enDuda).toBe(false)
  })
})

describe('validarNuevaTarea', () => {
  const ex = [{ materia_id: 'm1', fecha_entrega: '2026-12-10', eliminada: false }]
  it('anti-duplicado', () => {
    expect(validarNuevaTarea({ materia_id: 'm1', descripcion: 'taller', fecha_entrega: '2026-12-10' }, ex, '2026-12-07')).toMatch(/Ya hay una tarea/)
    expect(validarNuevaTarea({ materia_id: 'm2', descripcion: 'taller', fecha_entrega: '2026-12-10' }, ex, '2026-12-07')).toBeNull()
  })
  it('fecha pasada y campos vacios', () => {
    expect(validarNuevaTarea({ materia_id: 'm2', descripcion: 'taller', fecha_entrega: '2026-12-01' }, ex, '2026-12-07')).toMatch(/ya pasó/)
    expect(validarNuevaTarea({ materia_id: '', descripcion: '', fecha_entrega: '' }, ex)).toMatch(/materia/)
  })
})

describe('separarTareas', () => {
  it('pendientes ordenadas por fecha, historial lo vencido', () => {
    const t = [{ fecha_entrega: '2026-12-12' }, { fecha_entrega: '2026-12-08' }, { fecha_entrega: '2026-12-01' }, { fecha_entrega: '2026-12-20', eliminada: true }]
    const r = separarTareas(t, '2026-12-07')
    expect(r.pendientes.map(x => x.fecha_entrega)).toEqual(['2026-12-08', '2026-12-12'])
    expect(r.historial).toHaveLength(1)
  })
})
