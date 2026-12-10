// LOGICA DE LA CALCULADORA (pura, sin React, con pruebas en notas.test.js)
// Reglas del colegio:
export const PESOS = [0.3, 0.3, 0.4]
export const NOTA_MIN = 10
export const NOTA_MAX = 50
export const APRUEBA = 35
export const RECUPERACION = 35

export const fmt = (n, d = 1) =>
  Number(n).toFixed(d).replace('.', ',').replace(/,0+$/, '').replace(/(,\d*?)0+$/, '$1')

export const pct = (p) => `${Math.round(p * 100)}%`

/** Nota valida: numero entre 10 y 50; null/'' = vacio. */
export function limpiarNota(v) {
  if (v === '' || v === null || v === undefined) return null
  const n = Number(String(v).replace(',', '.'))
  if (!Number.isFinite(n)) return null
  return Math.min(NOTA_MAX, Math.max(NOTA_MIN, n))
}

/**
 * Resumen de una materia.
 * notas: [p1, p2, p3] con null donde falta. recuperado: [bool,bool,bool].
 * Un periodo recuperado cuenta como 35 exacto.
 */
export function calcular(notas, recuperado = [false, false, false]) {
  const efectivas = notas.map((n, i) => {
    const v = limpiarNota(n)
    if (v !== null && v < APRUEBA && recuperado[i]) return RECUPERACION
    return v
  })
  const pasos = []
  let acumulado = 0, pesoUsado = 0
  efectivas.forEach((n, i) => {
    if (n === null) return
    const aporte = n * PESOS[i]
    acumulado += aporte; pesoUsado += PESOS[i]
    pasos.push({
      periodo: i + 1, nota: n, peso: PESOS[i], aporte,
      texto: `Periodo ${i + 1}: ${fmt(n)} × ${pct(PESOS[i])} = ${fmt(aporte, 2)}`
        + (recuperado[i] && limpiarNota(notas[i]) < APRUEBA ? ' (recuperado, cuenta 35)' : ''),
    })
  })
  const faltantes = efectivas.map((n, i) => (n === null ? i : -1)).filter(i => i >= 0)
  const pesoFaltante = faltantes.reduce((s, i) => s + PESOS[i], 0)
  const posibleMax = acumulado + pesoFaltante * NOTA_MAX   // si saca 50 en lo que falta
  const posibleMin = acumulado + pesoFaltante * NOTA_MIN   // si saca 10 en lo que falta
  const completo = faltantes.length === 0
  const definitiva = completo ? acumulado : null

  // Cuanto necesita en lo que falta (se reparte igual entre los periodos faltantes)
  let necesita = null, despeje = null
  if (!completo) {
    const x = (APRUEBA - acumulado) / pesoFaltante
    necesita = Math.max(NOTA_MIN, x)
    const pesoTxt = fmt(pesoFaltante, 1)
    despeje = [
      `Lo que llevas: ${fmt(acumulado, 2)} de ${fmt(pesoUsado * 50)} posibles hasta ahora.`,
      `Para aprobar la definitiva debe ser al menos 35.`,
      `Llamemos x a la nota que falta (peso ${pct(pesoFaltante)}):`,
      `${fmt(acumulado, 2)} + ${pesoTxt}·x ≥ 35`,
      `${pesoTxt}·x ≥ 35 − ${fmt(acumulado, 2)} = ${fmt(APRUEBA - acumulado, 2)}`,
      `x ≥ ${fmt(APRUEBA - acumulado, 2)} ÷ ${pesoTxt} = ${fmt(x, 2)}`,
      x > NOTA_MAX ? `Como la nota máxima es 50, ya no alcanza con lo que falta.`
      : x <= NOTA_MIN ? `Como la nota mínima es 10, con cualquier nota apruebas.`
      : `Necesitas sacar al menos ${fmt(Math.ceil(x * 10) / 10)} en lo que falta.`,
    ]
  }

  // Semaforo
  let estado
  if (completo) estado = definitiva >= APRUEBA ? 'verde' : 'rojo'
  else if (posibleMax < APRUEBA) estado = 'rojo'          // ya no alcanza
  else if (necesita !== null && necesita > 40) estado = 'amarillo'
  else if (posibleMin >= APRUEBA) estado = 'verde'        // ya aprobo pase lo que pase
  else if (necesita !== null && necesita <= APRUEBA) estado = 'verde'
  else estado = 'amarillo'

  return { efectivas, pasos, acumulado, pesoUsado, faltantes, pesoFaltante, posibleMax, posibleMin,
           completo, definitiva, necesita, despeje, estado, alcanzable: posibleMax >= APRUEBA }
}

/** Efecto de cambiar la nota del periodo i a `hipotetica` (simulador). */
export function simular(notas, i, hipotetica, recuperado) {
  const copia = [...notas]; copia[i] = hipotetica
  return calcular(copia, recuperado)
}

/** Preguntas del mini-quiz construidas con las notas que el estudiante digito. */
export function armarQuiz(notas, rnd = Math.random) {
  const n = notas.map(limpiarNota)
  const con = n.map((v, i) => (v !== null ? i : -1)).filter(i => i >= 0)
  if (con.length === 0) return null
  const i = con[Math.floor(rnd() * con.length)]
  const j = con[Math.floor(rnd() * con.length)]
  const r = calcular(notas)
  const q = []
  // 1. aporte de un periodo
  q.push(pregunta(`¿Cuánto aporta tu nota de ${fmt(n[i])} del periodo ${i + 1} (pesa ${pct(PESOS[i])}) a la definitiva?`,
    n[i] * PESOS[i], [n[i] * 0.5, n[i] * PESOS[(i + 1) % 3], n[i] - 10], rnd,
    `Se multiplica la nota por el peso: ${fmt(n[i])} × ${pct(PESOS[i])} = ${fmt(n[i] * PESOS[i], 2)}.`))
  // 2. acumulado
  q.push(pregunta(`Con las notas que digitaste, ¿cuánto llevas acumulado?`,
    r.acumulado, [r.acumulado + 3, r.acumulado - 2.5, (n.filter(x => x !== null).reduce((a, b) => a + b, 0)) / con.length], rnd,
    `Se suman los aportes: ${r.pasos.map(p => fmt(p.aporte, 2)).join(' + ')} = ${fmt(r.acumulado, 2)}.`))
  // 3. porcentaje
  const porc = Math.round((n[j] / 50) * 100)
  q.push(pregunta(`Tu nota de ${fmt(n[j])} en el periodo ${j + 1}, ¿qué porcentaje es de la nota máxima (50)?`,
    porc, [porc + 10, Math.round(n[j]), porc - 8], rnd,
    `Porcentaje = nota ÷ 50 × 100 = ${fmt(n[j])} ÷ 50 × 100 = ${porc}%.`, '%'))
  return q
}

function pregunta(texto, correcta, distractores, rnd, explicacion, sufijo = '') {
  const vals = [correcta, ...distractores].map(v => Math.round(v * 100) / 100)
  const unicos = [...new Set(vals.map(v => fmt(v, 2)))]
  while (unicos.length < 4) unicos.push(fmt(correcta + unicos.length * 1.5, 2))
  const opciones = unicos.slice(0, 4).map(t => ({ texto: t + sufijo, ok: t === fmt(correcta, 2) }))
  // barajar para que la respuesta correcta no quede siempre en la misma letra
  for (let k = opciones.length - 1; k > 0; k--) { const m = Math.floor(rnd() * (k + 1)); [opciones[k], opciones[m]] = [opciones[m], opciones[k]] }
  return { texto, opciones, explicacion }
}

export const GLOSARIO = [
  { t: '¿Qué es ponderar?', d: 'Es darle más peso a unas notas que a otras. En vez de sumar las tres notas y dividir por 3, cada periodo se multiplica por su porcentaje (30%, 30%, 40%) y luego se suman los resultados. Por eso la definitiva es un "promedio ponderado".' },
  { t: '¿Por qué el tercer periodo pesa más?', d: 'Pesa 40% porque es el cierre del año: ahí ya se ha visto todo el contenido. Un punto más en el tercer periodo vale 0,4 en la definitiva; en los otros vale 0,3.' },
  { t: '¿Qué pasa con una recuperación?', d: 'Si pierdes un periodo (menos de 35) y lo recuperas, ese periodo queda en 35 exacto, sin importar la nota de la recuperación. No sube más de 35.' },
  { t: '¿Por qué subo mucho en un periodo y la definitiva sube poco?', d: 'Porque la definitiva solo toma una parte de cada nota. Si pasas de 30 a 45 en el periodo 1 (15 puntos más), la definitiva solo sube 15 × 30% = 4,5. La nota de un periodo nunca entra completa, entra multiplicada por su peso.' },
  { t: '¿Qué significa "x ≥ 33,5"?', d: 'Es una desigualdad: la nota que te falta (x) debe ser mayor o igual que 33,5 para que la suma total llegue a 35. Se despeja igual que una ecuación de primer grado, pero el resultado es un rango de notas, no un solo número.' },
]
