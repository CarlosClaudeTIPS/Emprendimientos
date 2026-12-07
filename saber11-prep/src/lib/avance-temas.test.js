import { describe, it, expect, vi } from 'vitest'
vi.mock('./banco', () => ({
  listarPreguntas: vi.fn(async (f) => BANCO.filter(p => !f.dificultad || p.dificultad === Number(f.dificultad))),
  mezclar: (a) => [...a], grupoTexto: (p) => (p.etiquetas ?? []).find(e => e.startsWith('texto:')) ?? null,
}))
import { semaforo, resumirPorTema, subtemasDebiles, elegirPorSubtemas, resumenDeRonda } from './avance-temas'

const BANCO = [
  { id: 'q1', prueba: 'matematicas', subtema_id: 'porcentajes', dificultad: 1, etiquetas: [] },
  { id: 'q2', prueba: 'matematicas', subtema_id: 'porcentajes', dificultad: 2, etiquetas: [] },
  { id: 'q3', prueba: 'matematicas', subtema_id: 'porcentajes', dificultad: 3, etiquetas: [] },
  { id: 'q4', prueba: 'matematicas', subtema_id: 'pitagoras', dificultad: 2, etiquetas: [] },
  { id: 'q5', prueba: 'matematicas', subtema_id: 'regla_de_tres', dificultad: 2, etiquetas: ['tema:porcentajes'] },
]
const it_ = (pregunta_id, correcta, subtema_id, fecha = '2026-01-01') => ({ pregunta_id, correcta, subtema_id, fecha, estudiante_id: 'e1', prueba: 'matematicas', competencia: 'M1' })

describe('avance por temas', () => {
  it('semáforo con mínimo de intentos', () => {
    expect(semaforo(null, 0)).toBe('gris'); expect(semaforo(100, 2)).toBe('pocos')
    expect(semaforo(75, 3)).toBe('verde'); expect(semaforo(50, 4)).toBe('amarillo'); expect(semaforo(49, 3)).toBe('rojo')
  })
  it('resume por tema y subtema con disponibles y nuevas', () => {
    const r = resumirPorTema([it_('q1', true, 'porcentajes'), it_('q2', false, 'porcentajes'), it_('q1', true, 'porcentajes', '2026-02-01')], BANCO, { vistas: new Set(['q1', 'q2']) })
    const arit = r.find(t => t.id === 'aritmetica'); const porc = arit.subtemas.find(s => s.id === 'porcentajes')
    expect(porc).toMatchObject({ intentos: 3, aciertos: 2, precision: 67, semaforo: 'amarillo', disponibles: 3, nuevas: 1, ultimo: '2026-02-01' })
    expect(arit.intentos).toBe(3); expect(arit.disponibles).toBe(4) // regla_de_tres también es de aritmética
    expect(r.find(t => t.id === 'geometria').subtemas.find(s => s.id === 'pitagoras').semaforo).toBe('gris')
  })
  it('subtema viejo sin subtema_id toma el de la pregunta', () => {
    const porId = Object.fromEntries(BANCO.map(p => [p.id, p]))
    const r = resumirPorTema([{ pregunta_id: 'q4', correcta: true, fecha: 'x' }], BANCO, { porId })
    expect(r.find(t => t.id === 'geometria').subtemas.find(s => s.id === 'pitagoras').intentos).toBe(1)
  })
  it('subtemas débiles exigen 3 intentos y preguntas disponibles', () => {
    const r = resumirPorTema([it_('q1', false, 'porcentajes'), it_('q2', false, 'porcentajes'), it_('q3', true, 'porcentajes'), it_('q4', false, 'pitagoras')], BANCO)
    expect(subtemasDebiles(r).map(s => s.id)).toEqual(['porcentajes'])
  })
  it('elige repartiendo entre subtemas, primero no vistas, secundarias al final', async () => {
    const l = await elegirPorSubtemas({ subtemas: ['porcentajes', 'pitagoras'], n: 4, vistas: new Set(['q1']) })
    expect(l.map(p => p.id).sort()).toEqual(['q1', 'q2', 'q3', 'q4']) // las vistas del subtema van antes que las secundarias (etiqueta tema:)
    const d = await elegirPorSubtemas({ subtemas: ['porcentajes'], n: 10, dificultad: '2' })
    expect(d.map(p => p.id)).toEqual(['q2', 'q5'])
  })
  it('resumen de ronda por subtema con fallidas', () => {
    const r = resumenDeRonda([it_('q1', false, 'porcentajes'), it_('q2', true, 'porcentajes'), it_('q4', true, 'pitagoras')])
    expect(r[0]).toMatchObject({ subtema_id: 'porcentajes', precision: 50, fallidas: ['q1'] })
    expect(r[1].subtema_id).toBe('pitagoras')
  })
})
