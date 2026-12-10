import { describe, it, expect } from 'vitest'
import { importarSED, emparejar, notaExtra, filasCierre, normalizarNombre, validarConfig } from './docente.js'
import { generarXlsx } from './xlsx.js'
import { unzipSync, strFromU8 } from 'fflate'

describe('importarSED', () => {
  it('lee TSV con encabezado y notas con coma', () => {
    const t = 'Estudiante\tP1\tP2\nPEREZ ANA MARIA\t32\t40,5\nROJAS JUAN\t28\t35\nTotal\t\t'
    const f = importarSED(t)
    expect(f).toHaveLength(2)
    expect(f[0]).toMatchObject({ nombre: 'PEREZ ANA MARIA', notas: [32, 40.5] })
  })
  it('lee CSV y punto y coma, ignora numeros fuera de 10-50 (documento)', () => {
    expect(importarSED('1098776316;Gómez Valentina;45')[0]).toMatchObject({ nombre: 'Gómez Valentina', notas: [45] })
    expect(importarSED('"Torres, Mariana",38')[0].notas).toEqual([38])
  })
})

describe('emparejar', () => {
  it('empareja sin importar orden ni tildes', () => {
    const est = [{ id: 'a', nombre: 'Ana María Pérez' }, { id: 'b', nombre: 'Juan David Rojas' }]
    const r = emparejar([{ nombre: 'PEREZ ANA MARIA', notas: [32] }, { nombre: 'Otro Alumno', notas: [40] }], est)
    expect(r.emparejadas[0].estudiante_id).toBe('a')
    expect(r.sinPareja).toHaveLength(1)
  })
  it('normaliza', () => expect(normalizarNombre('  Pérez,  ANA ')).toBe('perez ana'))
})

describe('equivalencia y cierre', () => {
  it('nota extra con tope', () => {
    expect(notaExtra(5, { por_nota: 2, max: 5 })).toBe(2)
    expect(notaExtra(40, { por_nota: 2, max: 5 })).toBe(5)
    expect(notaExtra(0)).toBe(0)
  })
  it('filas del cierre ordenadas y con nota final', () => {
    const r = filasCierre([{ id: 'b', nombre: 'Zoe' }, { id: 'a', nombre: 'Ana' }], { a: 4 }, { por_nota: 2, max: 5 }, { a: 33 })
    expect(r[0]).toMatchObject({ nombre: 'Ana', puntos: 4, extra: 2, importada: 33, final: 35 })
    expect(r[1]).toMatchObject({ nombre: 'Zoe', puntos: 0, final: null })
  })
  it('valida config', () => {
    expect(validarConfig({ tope_semanal: 6, tope_icfes_semanal: 4, top_n_tabla: 3, meta_colectiva: 1 })).toMatch(/tope semanal/)
    expect(validarConfig({ tope_semanal: 4, tope_icfes_semanal: 4, top_n_tabla: 3, meta_colectiva: 1 })).toBeNull()
  })
})

describe('xlsx', () => {
  it('genera un zip valido con la hoja', () => {
    const bytes = generarXlsx([['Nombre', 'Puntos'], ['Ana & Co', 4]])
    expect(bytes[0]).toBe(0x50); expect(bytes[1]).toBe(0x4b)
    const z = unzipSync(bytes)
    const hoja = strFromU8(z['xl/worksheets/sheet1.xml'])
    expect(hoja).toContain('Ana &amp; Co'); expect(hoja).toContain('<v>4</v>')
  })
})
