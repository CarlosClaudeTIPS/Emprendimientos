// LOGICA PURA DEL PANEL DEL DOCENTE (pruebas en docente.test.js)

/** Normaliza un nombre para comparar: sin tildes, minusculas, espacios simples. */
export function normalizarNombre(s) {
  return String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9ñ ]/g, ' ').replace(/\s+/g, ' ').trim()
}

/** Palabras de un nombre en cualquier orden (para "PEREZ ANA MARIA" vs "Ana María Pérez"). */
const bolsa = (s) => normalizarNombre(s).split(' ').filter(Boolean).sort().join(' ')

/**
 * Importa el texto pegado/cargado del Sistema de Apoyo Escolar (SED).
 * Acepta CSV, TSV o punto y coma. Primera columna con texto = nombre; columnas numericas = notas.
 * Devuelve [{ nombre, notas:[...], linea }].
 */
export function importarSED(texto) {
  const lineas = String(texto ?? '').split(/\r?\n/).map(l => l.trim()).filter(Boolean)
  if (!lineas.length) return []
  const sep = ['\t', ';', ','].map(d => ({ d, n: (lineas[0].match(new RegExp(d === '\t' ? '\t' : `\\${d}`, 'g')) || []).length })).sort((a, b) => b.n - a.n)[0].d
  const filas = []
  for (const [i, l] of lineas.entries()) {
    const celdas = l.split(sep).map(c => c.replace(/^"|"$/g, '').trim())
    const nombre = celdas.find(c => /[a-záéíóúñ]{2,}/i.test(c) && !/^\d/.test(c))
    const notas = celdas.filter(c => /^\d{1,2}([.,]\d+)?$/.test(c)).map(c => Number(c.replace(',', '.'))).filter(n => n >= 10 && n <= 50)
    if (!nombre || !notas.length) continue       // encabezados o lineas vacias
    filas.push({ nombre, notas, linea: i + 1 })
  }
  return filas
}

/** Empareja filas importadas con la lista de estudiantes. */
export function emparejar(filas, estudiantes) {
  const porBolsa = new Map(estudiantes.map(e => [bolsa(e.nombre), e]))
  const emparejadas = [], sinPareja = []
  for (const f of filas) {
    const e = porBolsa.get(bolsa(f.nombre))
    if (e) emparejadas.push({ ...f, estudiante_id: e.id, nombre_oficial: e.nombre }); else sinPareja.push(f)
  }
  return { emparejadas, sinPareja }
}

/**
 * Equivalencia puntos -> nota extra. config: { por_nota: 2, max: 5 }
 * Ej.: 2 puntos = 1 decima de nota... aqui lo dejamos en "puntos por cada punto de nota".
 */
export function notaExtra(totalPuntos, cfg = { por_nota: 2, max: 5 }) {
  const porNota = Math.max(1, Number(cfg?.por_nota) || 2)
  const max = Math.max(0, Number(cfg?.max) || 0)
  return Math.min(max, Math.floor(totalPuntos / porNota))
}

/** Filas del cierre de periodo: nombre, puntos, nota extra, nota importada opcional. */
export function filasCierre(estudiantes, puntos, cfg, importadas = {}) {
  return estudiantes.map(e => {
    const total = puntos[e.id] ?? 0
    const imp = importadas[e.id]
    const extra = notaExtra(total, cfg)
    return { nombre: e.nombre, puntos: total, extra, importada: imp ?? null, final: imp != null ? Math.min(50, imp + extra) : null }
  }).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))
}

export const CONFIG_DEFECTO = { tope_semanal: 4, tope_icfes_semanal: 4, top_n_tabla: 3, meta_colectiva: 100, equivalencia_puntos: { por_nota: 2, max: 5 } }

export function validarConfig(c) {
  if (c.tope_semanal < 1 || c.tope_semanal > 5) return 'El tope semanal debe estar entre 1 y 5.'
  if (c.tope_icfes_semanal < 1 || c.tope_icfes_semanal > 10) return 'El tope de ICFES debe estar entre 1 y 10.'
  if (c.top_n_tabla < 1 || c.top_n_tabla > 10) return 'El Top de la tabla debe estar entre 1 y 10.'
  if (c.meta_colectiva < 0) return 'La meta colectiva no puede ser negativa.'
  return null
}
