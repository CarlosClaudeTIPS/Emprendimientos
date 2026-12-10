// Lectura del banco para las funciones de servidor (solo lectura).
// Fuente: los archivos content/banco/*.json y content/temas.json que viajan con el despliegue
// (vercel.json → functions.includeFiles). Si Supabase está configurado, las preguntas editadas desde
// el panel (tabla `preguntas`) mandan sobre el archivo, igual que en la app.

import { readFileSync, readdirSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..')
let cache = null

export function leerTemas() { return JSON.parse(readFileSync(join(raiz, 'content/temas.json'), 'utf8')).temas }

export async function leerBanco() {
  if (cache) return cache
  const carpeta = join(raiz, 'content/banco')
  const lista = []
  for (const f of readdirSync(carpeta).filter(f => f.endsWith('.json')).sort()) {
    const d = JSON.parse(readFileSync(join(carpeta, f), 'utf8'))
    lista.push(...(Array.isArray(d) ? d : d?.preguntas ?? []))
  }
  const porId = new Map(lista.map(p => [p.id, p]))
  const url = process.env.VITE_SUPABASE_URL, anon = process.env.VITE_SUPABASE_ANON_KEY
  if (url && anon) {
    try {
      const { createClient } = await import('@supabase/supabase-js')
      const sb = createClient(url, anon, { auth: { persistSession: false } })
      const { data } = await sb.from('preguntas').select('*')
      for (const p of data ?? []) porId.set(p.id, p)
    } catch (e) { console.warn('preguntas en la nube no disponibles:', e.message) }
  }
  // Solo Saber 11 aprobadas (los exámenes de admisión tienen su propio banco y no se exponen).
  cache = [...porId.values()].filter(p => (p.estado ?? 'aprobada') === 'aprobada' && !p.examen)
  return cache
}

export function cors(res) {
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS')
  res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type')
  res.setHeader('Cache-Control', 'public, s-maxage=600, stale-while-revalidate=3600')
}

// Versión pública de una pregunta: sin respuesta correcta ni explicaciones.
export function publica(p) {
  const { opciones, explicacion, refuerzo_ids, editada_local, fecha_carga, fecha_edicion, ...resto } = p
  return { ...resto, opciones: opciones.map(({ clave, texto, svg }) => ({ clave, texto, ...(svg ? { svg } : {}) })) }
}

// Mezcla determinista (misma que src/lib/banco.js) para que una semilla repita el mismo orden.
export function mezclar(arr, semilla) {
  let s = semilla >>> 0 || 1
  const rnd = () => { s = (Math.imul(1664525, s) + 1013904223) >>> 0; return s / 4294967296 }
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] }
  return a
}
