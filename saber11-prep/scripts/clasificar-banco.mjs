#!/usr/bin/env node
// Asigna subtema_id (content/temas.json) a las preguntas del banco a partir de su
// prueba, competencia, componente y tema/subtema en texto libre.
//
//   node scripts/clasificar-banco.mjs            # informe, no escribe
//   node scripts/clasificar-banco.mjs --escribir # escribe subtema_id en content/banco/*.json
//
// Reglas: la primera que coincide gana. Las asignaciones por defecto (sin palabra clave
// específica) se marcan con la etiqueta "clasificacion_revisar" para que el docente las
// confirme desde Panel → Banco → Sin clasificar / Por revisar. Las preguntas ya
// clasificadas (subtema_id presente) no se tocan salvo --forzar.
import { readFileSync, writeFileSync, readdirSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..')
const temas = JSON.parse(readFileSync(join(raiz, 'content/temas.json'), 'utf8')).temas
const SUBTEMAS = new Map(temas.flatMap(t => t.subtemas.map(s => [s.id, { ...s, tema_id: t.id, prueba: t.prueba }])))
const N = (t) => String(t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
const escribir = process.argv.includes('--escribir')
const forzar = process.argv.includes('--forzar')

// [regex sobre "tema subtema enunciado" normalizado, subtema_id, seguro?]
const MAT = [
  [/tendencia central|promedio|media frente|mediana/, 'tendencia_central', true],
  [/funcion(es)? lineal|pendiente como/, 'funcion_lineal', true],
  [/interes compuesto/, 'finanzas_basicas', true],
  [/exponencial/, 'funcion_exponencial', true],
  [/cuadratica/, 'funcion_cuadratica', true],
  [/porcentaje|descuento|variacion porcentual|deprec|tasas? de cambio y conversion/, 'porcentajes', true],
  [/probabilidad|valor esperado/, 'probabilidad', true],
  [/interes simple|punto de equilibrio|costos e ingresos/, 'finanzas_basicas', true],
  [/trigonom/, 'razones_trigonometricas', true],
  [/pitagoras/, 'pitagoras', true],
  [/semejanza|tales|congruencia/, 'semejanza_congruencia', true],
  [/transformaci|rotacion|reflexion|traslacion/, 'transformaciones', true],
  [/vistas|poliedro|caras, aristas/, 'solidos_vistas', true],
  [/sistemas de ecuaciones/, 'sistemas_ecuaciones', true],
  [/sucesion|progresion/, 'sucesiones', true],
  [/dispersion|cuartil|percentil|rango intercuart/, 'dispersion', true],
  [/inecuacion/, 'inecuaciones', true],
  [/circunferencia|arco|sector circular/, 'circunferencia', true],
  [/analitica|cartesiano|distancia entre|punto medio|ecuacion de la recta/, 'geometria_analitica', true],
  [/angulo|paralel|poligono|desigualdad triangular/, 'angulos_paralelas', true],
  [/conteo|combinaci|permutaci|conjuntos/, 'conteo', true],
  [/notacion cientifica/, 'notacion_cientifica', true],
  [/multiplo|divisib|divisor/, 'divisibilidad', true],
  [/escala|conversion de unidades|unidades de area|medicion y conversion/, 'unidades_escalas', true],
  [/perimetro|area|volumen|capacidad|trapecio|rombo|region sombreada|apotema|superficie/, 'perimetro_area_volumen', true],
  [/ecuaciones lineales|despeje|traduccion de enunciados/, 'ecuaciones_lineales', true],
  [/expresiones algebraicas/, 'lenguaje_algebraico', true],
  [/razon de cambio|tramos|dominio y rango|periodic|variacion y cambio/, 'variacion_y_cambio', true],
  [/inferencia|muestra|correlacion|estudios estadisticos|comparacion de distribuciones|modelos de tendencia|encuesta/, 'muestreo_inferencia', true],
  [/proporcionalidad|razon|mezclas|precio unitario|velocidad|trabajo conjunto/, 'razones_proporciones', true],
  [/representacion de datos|grafico adecuado/, 'representar_datos', true],
  [/descriptiva|grafic|tabla|frecuencia|series|doble entrada|lectura de informacion/, 'tablas_graficas', true],
  [/fracciones|racional|decimal/, 'racionales', true],
  [/naturales en contexto|numerica/, 'enteros_orden', false],
  [/potencia|raiz/, 'potenciacion_radicacion', true],
]
const LC_TEXTO = [[/discontinu|caricatura|infograf|afiche|tabla|comic|factura|etiqueta|manual|boletin|reglamento/, 'discontinuo'], [/poema|lirico|cancion|verso/, 'lirico'], [/literario|cuento|novela|relato|fabula|dramaturgia|cronica personal|microrrelato|carta personal/, 'narrativo'], [/argumentativ|opinion|ensayo|editorial|resena|aforismo|dialogo filosofico/, 'argumentativo'], [/expositiv|informativ|divulgacion|cronica period|historia del arte/, 'expositivo']]
const LC_ENUNCIADO = {
  LC1: [[/significa|sentido de la (palabra|expresion)|quiere decir|se entiende por/, 'vocabulario_contexto'], [/se refiere|alude|hace referencia|pronombre|el termino .* remite/, 'referencias'], [/./, 'localizar_informacion']],
  LC2: [[/idea principal|tema central|de que trata|resume|sintetiza|titulo/, 'idea_principal'], [/proposito|intencion|tono|punto de vista|actitud|funcion (del|de la)/, 'proposito_tono'], [/causa|consecuencia|secuencia|orden|antes|despues/, 'secuencia_causa'], [/conector|signo|coma|puntuaci|parentesis|comillas/, 'conectores_puntuacion'], [/estructura|organiza|parrafo|parte del texto/, 'cohesion_coherencia'], [/figura|metafora|ironia|hiperbole|comparacion|imagen/, 'figuras_retoricas'], [/./, 'inferencias']],
  LC3: [[/falacia|valid|debil|refuta|objeci|contraargument|sustenta|apoya la tesis|premisa/, 'validez_argumentos'], [/tesis|argumento|conclusion/, 'estructura_argumentativa'], [/dos textos|ambos textos|otro texto|segundo texto|texto 2|en relacion con el texto/, 'intertextualidad'], [/./, 'intencion_contexto']],
}
const SOC = [
  [/tutela|mecanismos de (proteccion|participacion)|accion popular|referendo|consulta|derechos fundamentales|derecho a la salud|derechos colectivos|libertad de (expresion|cultos)|huelga|dilemas entre derechos/, 'derechos_mecanismos', true],
  [/organismos de control|mocion de censura|control politico|tramite de una ley|control de constitucionalidad|organizacion del estado|ramas|estados de excepcion|jurisdiccion especial/, 'ramas_poder', true],
  [/constitucion de 1991|estado social de derecho|asamblea nacional constituyente|constitucion de 1886|reforma de la constitucion|estado laico/, 'constitucion_1991', true],
  [/organizacion territorial|descentralizacion|regalias|federalismo|alcald|autoridades locales/, 'organizacion_territorial', true],
  [/impuestos|gasto publico|banco de la republica|oferta y demanda|inflacion|salario minimo|subsidios|tasa de cambio|tratados comerciales|indicadores de desarrollo|combustibles/, 'mercado_estado', true],
  [/desempleo|informal|pensional|pobreza|desigualdad|igualdad|acciones afirmativas|genero|trabajo juvenil|focalizacion/, 'desigualdad_trabajo', true],
  [/convivencia|gobierno escolar|dilemas eticos|deliberacion|participacion juvenil|cultura ciudadana|manual de convivencia/, 'convivencia_conflicto', true],
  [/falacias|desinformacion|noticias falsas|propaganda|opinion publica|medios de comunicacion|encuestas|estereotipos|discurso publico|perspectivas de actores|cosmovisiones|debate sobre los indigenas/, 'multiperspectividad', true],
  [/correlacion|modelos explicativos|efectos de decisiones|decisiones territoriales|toma de decisiones|ciencias sociales y/, 'pensamiento_sistemico', true],
  [/conquista|colonia|comuneros|muiscas|precolombin|esclavitud/, 'conquista_colonia', true],
  [/independencia|gran colombia|mil dias|panama|siglo xix|colonizacion antioquena|fuentes historicas y vida cotidiana/, 'independencia_siglo_xix', true],
  [/9 de abril|la violencia|frente nacional|bananeras|hegemonia conservadora|republica liberal|apertura economica|crisis de 1929|siglo xx|reforma agraria|sufragio|medios de comunicacion e historia/, 'siglo_xx', true],
  [/paz|reconciliacion|memoria|reparacion|desplazamiento|conflicto armado|derechos humanos|dih|justicia restaurativa|monumentos|patrimonio/, 'conflicto_y_paz', true],
  [/revolucion (francesa|industrial|rusa|mexicana)|revoluciones atlanticas|reforma protestante|imprenta/, 'revoluciones', true],
  [/guerra mundial|imperialismo|reparto de africa/, 'guerras_mundiales', true],
  [/guerra fria|descolonizacion|urss|apartheid|derechos civiles|mayo del 68/, 'guerra_fria', true],
  [/globalizacion|sistema interamericano|organismos internacionales/, 'globalizacion', true],
  [/mapas|escala|pisos termicos|relieve|regiones naturales|fronteras|la haya|densidad de poblacion/, 'mapas_escalas', true],
  [/poblacion|migracion|urbaniz|vivienda|movilidad|espacio publico|transicion demografica|envejecimiento|servicios publicos|turismo/, 'poblacion_migracion', true],
  [/agua|ambient|clima|mineria|represas|rio|deforestacion|paramos|glaciares|residuos|energia|cultivos|frontera agricola|uso del suelo|manglares|manejo del riesgo|gestion del riesgo|armero|el nino|ecosistemas|calor urbano|aire|fertilizantes|consumo responsable/, 'ambiente_recursos', true],
  [/territorio|region|indigenas|etnicos|campesin|vias terciarias|rural/, 'territorio_region', true],
  [/fuentes|historia oral|fotografia|caricatura politica|historiograf/, 'siglo_xx', false],
  [/electoral|elecciones|sistema electoral|ciudadania|control social|veedur/, 'derechos_mecanismos', true],
]
const CIE = {
  biologia: [[/genetica|adn|herencia|genealog|alelo|meiosis|division celular/, 'genetica'], [/evolucion|seleccion natural|especiacion|biodiversidad|taxonomia|claves/, 'evolucion'], [/ecolog|ecosistema|troficas|ciclo del|poblaciones|especies invasoras|relaciones inter|cambio climatico|bioindicador|muestreo/, 'ecologia'], [/reproduccion|desarrollo|metamorfosis|polinizacion|ciclo menstrual|plantas/, 'reproduccion_desarrollo'], [/sistema|homeostasis|fisiologia|inmune|termorregulacion|circulatorio|digestivo|respiratorio|nervioso|endocrino|excretor|salud publica|dengue|antibiotico|microbiolog/, 'homeostasis_sistemas'], [/celula|celular|organelos|fotosintesis|respiracion|fermentacion|transporte|enzimas|biomoleculas|metabolismo/, 'celula'], [/indagacion|experimental|variables|resultados/, 'metodo_experimentos'], [/./, 'celula']],
  quimica: [[/acido|base|ph|neutralizacion/, 'acidos_bases'], [/gas(es)?\b|gay-lussac|presion atmosferica/, 'gases'], [/solucion|solubilidad|dilucion|concentracion|electrolito|coligativ|dureza/, 'soluciones'], [/estequiometr|reaccion|mol\b|balanceo|conservacion de la masa|combustion|electrolisis|velocidad de reaccion|equilibrio|catalizador|oxido-reduccion|electroquimica|termoquimica|endotermic|radiactividad|ecuaciones/, 'reacciones_estequiometria'], [/enlace|intermolecular|electronegatividad|aleaciones|metales|organica|hidrocarburo|alcohol|biomoleculas|nomenclatura|compuestos/, 'enlace'], [/atom|tabla periodica|configuracion electronica|tendencias/, 'atomo_tabla'], [/mezcla|sustancia|separacion|cromatograf|destilacion|propiedades de la materia|densidad|punto de fusion|cambios de estado|estados de la materia|clasificacion de la materia|cambios fisicos|punto de ebullicion|calor y propiedades|curva de calentamiento|hidratados|ciclo del carbono|alimentos/, 'materia_mezclas'], [/indagacion|variables|experimental/, 'metodo_experimentos'], [/./, 'materia_mezclas']],
  fisica: [[/cinematica|movimiento|caida|circular|posicion-tiempo|cantidad de movimiento/, 'cinematica'], [/dinamica|fuerza|newton|friccion|gravitacion|masa y peso|hooke|palancas|equilibrio|centro de masa/, 'fuerzas_newton'], [/energia|trabajo|potencia/, 'energia_trabajo'], [/onda|sonido|optica|luz|refraccion|reflexion|espejo|espectro|oscilaci|pendulo|cuerdas/, 'ondas_sonido_luz'], [/electric|ohm|electrost|magnet|resistencia|circuito/, 'electricidad_circuitos'], [/fluido|presion|flotacion|hidrostatica|arquimedes/, 'fluidos_presion'], [/calor|temperatura|termodinamica|dilatacion|transferencia|cambios de estado|gases/, 'calor_termodinamica'], [/indagacion|variables|graficas|observacion/, 'metodo_experimentos'], [/./, 'cinematica']],
  cts: [[/indagacion|variables|conclusiones/, 'metodo_experimentos'], [/salud|vacuna|dengue|alimentacion|azucar|alcohol|ruido|ultravioleta|caries|agua potable|calidad del aire|seguridad vial|biotecnologia|cadmio|mercurio/, 'salud_tecnologia'], [/energia|decisiones|hidroelectrica|movilidad|renovable/, 'ciencia_y_decisiones'], [/./, 'ambiente_sostenibilidad']],
}
const ING = { parte_1: 'definiciones', parte_2: 'avisos_letreros', parte_3: 'conversaciones', parte_4: 'tiempos_verbales', parte_5: 'lectura_literal_ing', parte_6: 'lectura_inferencial_ing', parte_7: 'lexico_en_contexto' }

function clasificar(p) {
  const texto = N(`${p.tema ?? ''} ${p.subtema ?? ''}`)
  const enun = N(p.enunciado)
  const prueba = p.prueba
  if (prueba === 'matematicas') { for (const [re, id, seguro] of MAT) if (re.test(texto)) return { id, seguro }; return null }
  if (prueba === 'lectura_critica') {
    const reglas = LC_ENUNCIADO[p.competencia] ?? LC_ENUNCIADO.LC2
    const r = reglas.find(([re]) => re.test(enun))
    const tipo = LC_TEXTO.find(([re]) => re.test(texto))?.[1]
    return r ? { id: r[1], seguro: r[0].source !== '.', secundarios: tipo ? [tipo] : [] } : null
  }
  if (prueba === 'sociales_ciudadanas') { for (const [re, id, seguro] of SOC) if (re.test(texto)) return { id, seguro }; return null }
  if (prueba === 'ciencias_naturales') { const reglas = CIE[p.componente]; if (!reglas) return null; const r = reglas.find(([re]) => re.test(texto)); return r ? { id: r[1], seguro: r[0].source !== '.' } : null }
  if (prueba === 'ingles') { const id = ING[p.componente]; return id ? { id, seguro: p.componente !== 'parte_4' } : null }
  return null // exámenes propios (UNAL, UdeA): sin temas por ahora
}

const dir = join(raiz, 'content/banco')
const resumen = { total: 0, ya: 0, asignadas: 0, revisar: 0, sin: 0, porSubtema: {} }
const sinClasificar = []
for (const archivo of readdirSync(dir).filter(f => f.endsWith('.json')).sort()) {
  const ruta = join(dir, archivo)
  const lista = JSON.parse(readFileSync(ruta, 'utf8'))
  let cambios = 0
  for (const p of lista) {
    if (p.examen) continue
    resumen.total++
    if (p.subtema_id && !forzar) { resumen.ya++; continue }
    const r = clasificar(p)
    if (!r || !SUBTEMAS.has(r.id)) { resumen.sin++; sinClasificar.push(`${p.id} · ${p.prueba} · ${p.componente ?? '-'} · ${p.tema} · ${String(p.enunciado).slice(0, 70)}`); continue }
    if (SUBTEMAS.get(r.id).prueba !== p.prueba) throw new Error(`${p.id}: el subtema ${r.id} no es de ${p.prueba}`)
    resumen.asignadas++; resumen.porSubtema[r.id] = (resumen.porSubtema[r.id] ?? 0) + 1
    if (escribir) {
      p.subtema_id = r.id
      const et = new Set((p.etiquetas ?? []).filter(e => e !== 'clasificacion_revisar' && !e.startsWith('tema:')))
      if (!r.seguro) { et.add('clasificacion_revisar'); resumen.revisar++ }
      for (const s of r.secundarios ?? []) et.add(`tema:${s}`)
      p.etiquetas = [...et]
      cambios++
    } else if (!r.seguro) resumen.revisar++
  }
  if (escribir && cambios) writeFileSync(ruta, JSON.stringify(lista, null, 2) + '\n')
}
console.log(`Preguntas Saber 11: ${resumen.total}. Ya clasificadas: ${resumen.ya}. Asignadas ahora: ${resumen.asignadas} (${resumen.revisar} marcadas para revisar). Sin clasificar: ${resumen.sin}.`)
const vacios = [...SUBTEMAS.keys()].filter(id => !resumen.porSubtema[id])
console.log(`Subtemas sin ninguna pregunta (${vacios.length}): ${vacios.join(', ')}`)
if (sinClasificar.length) { console.log('\nSin clasificar:'); for (const s of sinClasificar) console.log('  ' + s) }
if (!escribir) console.log('\n(informe; use --escribir para guardar)')
