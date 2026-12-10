import { db, ahora, encolar } from './db'
import { subtemaPorId, temaPorId } from './temas'

// ─── Glosario (fichas por tema y subtema) ────────────────────────────────────
// Semilla en content/fichas/*.json; se vuelca a IndexedDB al arrancar. Una ficha editada desde el
// panel lleva `editada_local` y manda sobre la semilla (igual que las preguntas). El estudiante solo
// ve fichas `publicada`; el docente ve y edita todas.

const archivos = import.meta.glob('../../content/fichas/*.json', { import: 'default' })
const VERSION = typeof __FICHAS_VERSION__ !== 'undefined' ? __FICHAS_VERSION__ : 'dev'

export async function fichasSemilla() {
  const lista = []
  for (const k of Object.keys(archivos).sort()) { const d = await archivos[k](); lista.push(...(Array.isArray(d) ? d : d?.fichas ?? [])) }
  return lista
}

let promesa = null
export async function sembrarFichas() {
  if (promesa) return promesa
  promesa = (async () => {
    try {
      const previa = await db.config.get('fichas_version')
      if (previa?.valor === VERSION && (await db.fichas.count()) > 0) return
      const lista = await fichasSemilla()
      await db.transaction('rw', db.fichas, db.config, async () => {
        for (const f of lista) {
          const existente = await db.fichas.get(f.id)
          if (existente?.editada_local) continue
          await db.fichas.put({ ...f, semilla: true })
        }
        await db.config.put({ clave: 'fichas_version', valor: VERSION })
      })
    } catch (e) { promesa = null; console.warn('fichas:', e.message) }
  })()
  return promesa
}

export const FICHA_VACIA = (id) => ({ id, nivel: subtemaPorId(id) ? 'subtema' : 'tema', que_es: '', para_que: '', formulas: [], ejemplo: { enunciado: '', pasos: [], respuesta: '' }, errores_comunes: [], estado: 'borrador' })

export async function obtenerFicha(id) { await sembrarFichas(); return (await db.fichas.get(id)) ?? null }
export async function listarFichas() { await sembrarFichas(); return db.fichas.toArray() }

export async function guardarFicha(f, usuario = null) {
  const fila = { ...f, editada_local: true, editada_por: usuario?.id ?? f.editada_por ?? null, actualizado: ahora() }
  await db.fichas.put(fila)
  await encolar('fichas', fila)
  return fila
}

// Nombre y ruta para mostrar una ficha: subtema → su tema; tema → su prueba.
export function contextoFicha(id) {
  const s = subtemaPorId(id)
  if (s) { const t = temaPorId(s.tema_id); return { nivel: 'subtema', nombre: s.nombre, descripcion: s.descripcion_corta, tema: t, prueba: t?.prueba } }
  const t = temaPorId(id)
  return t ? { nivel: 'tema', nombre: t.nombre, descripcion: null, tema: t, prueba: t.prueba } : null
}
