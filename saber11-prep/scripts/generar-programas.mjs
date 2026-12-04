#!/usr/bin/env node
// Genera content/guia/programas-snies.json: qué carreras del catálogo (content/carreras.json)
// ofrece cada universidad de la Guía, a partir de los datos abiertos del SNIES
// (Ministerio de Educación, datos.gov.co, conjunto "Programas de educación superior").
//
//   node scripts/generar-programas.mjs            # descarga el SNIES y genera el JSON
//   node scripts/generar-programas.mjs ruta.json  # usa una descarga previa (arreglo de filas)
//
// Solo programas de pregrado activos. El título (nombretituloobtenido) se cruza con
// reglas por carrera; lo que no coincide con ninguna carrera del catálogo se omite.
import { readFileSync, writeFileSync, readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..')
const FUENTE = 'https://www.datos.gov.co/resource/upr9-nkiz.json'

// Universidad de la Guía → códigos SNIES de la institución y, si hace falta, municipios del programa.
// Las sedes de la Nacional son instituciones distintas en el SNIES; el SENA es una sola (9110) y se filtra por municipio.
const IES = {
  udea: { codigos: ['1201', '1219'] }, 'unal-bogota': { codigos: ['1101'] }, 'unal-medellin': { codigos: ['1102'] }, 'unal-manizales': { codigos: ['1103'] },
  'unal-palmira': { codigos: ['1104'] }, 'unal-orinoquia': { codigos: ['1124'] }, 'unal-caribe': { codigos: ['1125'], municipios: ['San Andrés'] }, // PEAMA: en el SNIES los programas aparecen en las sedes de destino, por eso no hay filas propias
  eafit: { codigos: ['1712'] }, 'upb-medellin': { codigos: ['1710'], municipios: ['Medellín'] }, 'upb-bucaramanga': { codigos: ['1723'] }, udemedellin: { codigos: ['1812'] },
  ces: { codigos: ['2708'] }, itm: { codigos: ['3302'] }, 'politecnico-jic': { codigos: ['2209'] }, tdea: { codigos: ['3204'] }, ucaldas: { codigos: ['1112'] },
  umanizales: { codigos: ['1722'] }, uam: { codigos: ['1825'] }, utp: { codigos: ['1111'] }, ucp: { codigos: ['2711'] }, uniquindio: { codigos: ['1208'] },
  'iue-envigado': { codigos: ['2302'] }, uniandes: { codigos: ['1813'] }, 'javeriana-bogota': { codigos: ['1701'] }, 'javeriana-cali': { codigos: ['1702'] },
  urosario: { codigos: ['1714'] }, uexternado: { codigos: ['1706'] }, udistrital: { codigos: ['1301'] }, umng: { codigos: ['1117'] }, unisalle: { codigos: ['1803'] },
  'usta-bogota': { codigos: ['1704'], municipios: ['Bogotá D.C.', 'Bogotá'] }, 'usta-bucaramanga': { codigos: ['1705'] }, ecci: { codigos: ['5802'] },
  uniminuto: { codigos: ['2829'], municipios: ['Bogotá D.C.', 'Bogotá'] }, poli: { codigos: ['2725'] }, uan: { codigos: ['1826'], municipios: ['Bogotá D.C.', 'Bogotá'] },
  'sena-distrito-capital': { codigos: ['9110'], municipios: ['Bogotá D.C.', 'Bogotá'] }, 'sena-atlantico': { codigos: ['9110'], municipios: ['Barranquilla'] },
  'sena-santander': { codigos: ['9110'], municipios: ['Bucaramanga'] }, 'sena-valle': { codigos: ['9110'], municipios: ['Cali'] },
  uninorte: { codigos: ['1713'] }, uniatlantico: { codigos: ['1202'] }, unisimon: { codigos: ['2805'] }, cuc: { codigos: ['2810'] }, uac: { codigos: ['1804'] },
  unicartagena: { codigos: ['1205'] }, utb: { codigos: ['1832'] }, unimagdalena: { codigos: ['1213'] }, 'sergio-arboleda-santa-marta': { codigos: ['1728', '1733'], municipios: ['Santa Marta'] },
  unicordoba: { codigos: ['1113'] }, unisucre: { codigos: ['1217'] }, unicesar: { codigos: ['1120'] }, uniguajira: { codigos: ['1218'] },
  uis: { codigos: ['1204'] }, unab: { codigos: ['1823'] }, ufps: { codigos: ['1209'] }, unipamplona: { codigos: ['1212'] }, uptc: { codigos: ['1106'] }, uniboyaca: { codigos: ['1734'] },
  unillanos: { codigos: ['1119'] }, ut: { codigos: ['1207'] }, unibague: { codigos: ['1831'] }, ucc: { codigos: ['1816', '1817'] }, unad: { codigos: ['2102'] },
  univalle: { codigos: ['1203'] }, icesi: { codigos: ['1828'] }, uao: { codigos: ['1830'] }, 'usb-cali': { codigos: ['1716'] }, usc: { codigos: ['1805'] },
  unicauca: { codigos: ['1110'] }, udenar: { codigos: ['1206'] }, umariana: { codigos: ['1720'] }, usco: { codigos: ['1114'] }, uniamazonia: { codigos: ['1115'] },
  utch: { codigos: ['1118'] }, unipacifico: { codigos: ['1122'] },
}

// Reglas: id de carrera → expresiones sobre el título SIN tildes y en mayúsculas.
// Las reglas se evalúan en orden; la primera que coincide gana (las más específicas van primero).
// Normaliza: sin tildes, mayúsculas, sin marcas de género ("INGENIERO (A)", "LICENCIADO/A") y repara
// los caracteres dañados del SNIES ("TECN¿LOGO") probando vocales contra las palabras ya vistas.
const PALABRAS = new Set()
const DANADO = /[¿�?]/
const reparaPalabra = (w) => {
  if (!DANADO.test(w)) { PALABRAS.add(w); return w }
  for (const v of 'OAEIU') { const c = w.replace(/[¿�?]/g, v); if (PALABRAS.has(c)) return c }
  return w.replace(/[¿�?]/g, 'O')
}
const sinGenero = (t) => String(t ?? '').replace(/\s*\(\s*A\s*\)|\/A\b/gi, '').replace(/\s+/g, ' ').trim()
const N = (t) => sinGenero(t).normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().split(' ').map(reparaPalabra).join(' ')
// Título legible: conserva tildes y arregla solo las palabras dañadas (quedan sin tilde).
const tituloLegible = (t) => { const limpio = sinGenero(t); const palabras = limpio.split(' ').map(w => DANADO.test(w) ? reparaPalabra(w.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase()) : w); const s = palabras.join(' '); return s.charAt(0).toUpperCase() + s.slice(1).toLowerCase() }
const REGLAS = [
  // Salud
  ['medicina', /^MEDIC[OA]( Y CIRUJAN[OA]| GENERAL)?$/],
  ['enfermeria', /^ENFERMER/],
  ['odontologia', /^ODONTOLOG/],
  ['psicologia', /^PSICOLOG/],
  ['veterinaria', /MEDIC[OA] VETERINARI/],
  ['zootecnia', /^ZOOTECNISTA|PRODUCCION (ANIMAL|GANADERA|PECUARIA)|EMPRESAS PECUARIAS|ACUICULTURA|ESPECIES MENORES/],
  ['nutricion', /^NUTRICIONISTA/],
  ['fisioterapia', /^FISI?OTERAPEUTA/],
  ['fonoaudiologia', /^FONOAUDIOLOG/],
  ['terapia_ocupacional', /^TERAPEUTA OCUPACIONAL/],
  ['bacteriologia', /^BACTERIOLOG|^MICROBIOLOG/],
  ['instrumentacion_quirurgica', /INSTRUMENTA(DOR|CION) QUIRURGIC/],
  ['optometria', /^OPTOMETR/],
  ['quimica_farmaceutica', /QUIMIC[OA] FARMACEUTIC|REGENCIA DE FARMACIA/],
  ['ing_biomedica', /INGENIER[OA] BIOMEDIC|^BIOINGENIER|EQUIPO BIOMEDICO/],
  ['seguridad_salud_trabajo', /SEGURIDAD Y SALUD (EN EL|OCUPACIONAL)|SALUD OCUPACIONAL|SEGURIDAD E HIGIENE OCUPACIONAL/],
  ['administracion_salud', /ADMINISTRA(DOR|CION) (EN|DE) (SALUD|SERVICIOS DE SALUD)|GESTION ADMINISTRATIVA DEL SECTOR SALUD/],
  // Ingeniería y tecnología
  ['ing_software', /INGENIER[OA] (DE|EN) SOFTWARE|DESARROLLO DE(L)? SOFTWARE|DESARROLLO DE APLICACIONES|ANALISIS Y DESARROLLO DE (SISTEMAS|SOFTWARE)/],
  ['ing_sistemas', /INGENIER[OA] (DE|EN) SISTEMAS|INGENIER[OA] INFORMATIC|INGENIER[OA] (DE|EN) INFORMATICA|INGENIER[OA] DE DATOS|INGENIER[OA] (DE|EN) INTELIGENCIA ARTIFICIAL|INGENIER[OA] DE COMPUTACION|CIENCIAS DE LA COMPUTACION/],
  ['tecnologia_tic', /^TECNOLOG[OA] EN (SISTEMAS|INFORMATICA|GESTION INFORMATICA|SISTEMAS INFORMATICOS|DESARROLLO DE SISTEMAS|GESTION DE REDES|REDES|INFRAESTRUCTURA|IMPLEMENTACION DE INFRAESTRUCTURA)|ADMINISTRADOR DE SISTEMAS INFORMATICOS|^TECNICO PROFESIONAL EN (SISTEMAS|PROGRAMACION|DESARROLLO DE SOFTWARE)/],
  ['ing_telecomunicaciones', /TELECOMUNICACIONES|TELEMATIC/],
  ['ing_civil', /INGENIER[OA] CIVIL|OBRAS CIVILES|CONSTRUCCIONES CIVILES|CONSTRUCCION (EN|DE) (EDIFICACIONES|OBRAS|INFRAESTRUCTURA)|^CONSTRUCTOR|INGENIER[OA] (DE|EN) TRANSPORTE|INGENIER[OA] TOPOGRAF|TOPOGRAF/],
  ['ing_industrial', /INGENIER[OA] INDUSTRIAL|INGENIER[OA] DE PRODUCCION|INGENIER[OA] (DE|EN) PROCESOS( INDUSTRIALES)?$|INGENIER[OA] DE MANUFACTURA|PRODUCCION INDUSTRIAL$|GESTION DE (LA PRODUCCION|PROCESOS) INDUSTRIAL|ADMINISTRADOR INDUSTRIAL|INGENIER[OA] (DE|EN) LOGISTICA/],
  ['ing_electrica', /INGENIER[OA] ELECTRIC(O|A|ISTA)|INGENIER[OA] (EN|DE) ENERGIA|ELECTRICIDAD INDUSTRIAL|ENERGIA ELECTRICA|INGENIER[OA] ELECTROMECANIC|ELECTROMECANIC/],
  ['ing_electronica', /INGENIER[OA] ELECTRONIC|TECNOLOG[OA] EN ELECTRONICA|ELECTRONICA INDUSTRIAL|AUTOMATIZACION|INSTRUMENTACION INDUSTRIAL|MANTENIMIENTO ELECTRONICO|CONTROL (ELECTRONICO|INDUSTRIAL)|SISTEMAS ELECTRONICOS/],
  ['ing_mecatronica', /MECATRONIC|ROBOTIC/],
  ['ing_mecanica', /INGENIER[OA] MECANIC|MECANICA (INDUSTRIAL|AUTOMOTRIZ)|MANTENIMIENTO MECANICO|INGENIER[OA] AUTOMOTRIZ|INGENIER[OA] AERONAUTIC|INGENIER[OA] (DE|EN) MATERIALES|COMPONENTES MECANICOS|MAQUINAS HERRAMIENTAS|PRODUCTOS METALICOS|SOLDADURA/],
  ['ing_ambiental', /INGENIER[OA] AMBIENTAL|INGENIER[OA] SANITARI|SANEAMIENTO AMBIENTAL|GESTION AMBIENTAL|CONTROL AMBIENTAL|ADMINISTRA(DOR|CION) AMBIENTAL|RECURSOS NATURALES|BIOCOMERCIO|APROVECHAMIENTO FORESTAL|^ECOLOG[OA]$|INGENIER[OA] FORESTAL|INGENIER[OA] AGROFORESTAL/],
  ['ing_quimica', /INGENIER[OA] QUIMIC|INGENIER[OA] (DE|EN) PETROLEO|INGENIER[OA] DE MINAS|INGENIER[OA] METALURGIC|INGENIER[OA] GEOLOG|INGENIER[OA] BIOQUIMIC|INDUSTRIA QUIMICA|PETROQUIMIC/],
  ['ing_alimentos', /INGENIER[OA] (DE|EN) ALIMENTOS|TECNOLOG[OA] (EN|DE) ALIMENTOS|CALIDAD (DE|EN LA INDUSTRIA DE) ALIMENTOS|PROCESAMIENTO DE ALIMENTOS|INGENIER[OA] AGROINDUSTRIAL|AGROINDUSTRIAL/],
  ['ing_agronomica', /INGENIER[OA] AGRONOM|INGENIER[OA] AGRICOLA|INGENIER[OA] AGROPECUARI|AGROECOLOG|PRODUCCION AGRICOLA|PRODUCCION AGROPECUARIA|GESTION AGROPECUARIA|EMPRESAS AGROPECUARIAS|AGRICULTURA DE PRECISION|AGRONOMIA|AGROEMPRESARIAL|MECANIZACION AGRICOLA/],
  ['administracion_logistica', /LOGISTIC|PORTUARI|NAVIER|TRANSPORTE/],
  // Ciencias
  ['biologia', /^BIOLOG[OA]|BIOTECNOLOG|^ECOLOG/],
  ['quimica', /^QUIMIC[OA]( INDUSTRIAL)?$/],
  ['fisica', /^FISIC[OA]$|INGENIER[OA] FISIC|^ASTRONOM|^GEOLOG[OA]$|^GEOCIENT/],
  ['matematicas_carrera', /^MATEMATIC[OA]$|^ESTADISTIC[OA]$|PROFESIONAL EN (MATEMATICAS|ESTADISTICA)|ACTUARI/],
  ['geografia', /^GEOGRAF/],
  // Economía y negocios
  ['administracion', /^ADMINISTRADOR(A)? DE EMPRESAS$|PROFESIONAL EN ADMINISTRACION DE EMPRESAS|ADMINISTRADOR(A)? DE NEGOCIOS$|GESTION EMPRESARIAL|GESTION ADMINISTRATIVA$|GESTION DE EMPRESAS$|TALENTO HUMANO/],
  ['contaduria', /^CONTADOR|CONTADURIA|CONTAB/],
  ['economia', /^ECONOMISTA|PROFESIONAL EN ECONOMIA/],
  ['finanzas', /FINANCIER|FINANZAS|BANCARI/],
  ['negocios_internacionales', /NEGOCIOS INTERNACIONALES|COMERCIO (INTERNACIONAL|EXTERIOR)|NEGOCIA(DOR|CION) INTERNACIONAL|INTERNACIONALISTA|RELACIONES INTERNACIONALES|MERCADEO INTERNACIONAL/],
  ['mercadeo', /MERCADEO|MARKETING|GESTION DE MERCADOS|DIRECCION DE VENTAS|GESTION COMERCIAL/],
  ['administracion_publica', /ADMINISTRA(DOR|CION) PUBLIC|GESTION PUBLICA|GOBIERNO/],
  // Sociales y humanas
  ['derecho', /^ABOGAD|^JURIS|DERECHO/],
  ['ciencia_politica', /^POLITOLOG|CIENCIA POLITICA/],
  ['trabajo_social', /^TRABAJADOR(A)? SOCIAL|GESTION COMUNITARIA|DESARROLLO (ECONOMICO Y )?SOCIAL/],
  ['comunicacion', /^COMUNICADOR|^PERIODISTA|COMUNICACION SOCIAL|PERIODISMO|COMUNICACION (AUDIOVISUAL|DIGITAL|ORGANIZACIONAL|GRAFICA|COMERCIAL)/],
  ['publicidad', /PUBLICI(STA|DAD)/],
  ['sociologia', /^SOCIOLOG/],
  ['antropologia', /^ANTROPOLOG/],
  ['historia', /^HISTORIADOR|PROFESIONAL EN HISTORIA/],
  ['filosofia', /^FILOSOF|PROFESIONAL EN FILOSOFIA/],
  ['teologia', /^TEOLOG|CIENCIAS RELIGIOSAS/],
  ['criminalistica', /CRIMINAL|INVESTIGACION JUDICIAL/],
  // Educación
  ['lic_humanidades', /LICENCIAD[OA]( A)? EN (HUMANIDADES|LITERATURA|LENGUA CASTELLANA|ESPANOL|FILOSOFIA|LENGUAJE|LINGUISTICA)/],
  ['lic_matematicas', /LICENCIAD[OA]( A)? EN MATEMATICAS|LICENCIAD[OA] EN FISICA|LICENCIAD[OA] EN (TECNOLOGIA|INFORMATICA)/],
  ['lic_ingles', /LICENCIAD[OA]( A)? EN (LENGUAS (EXTRANJERAS|MODERNAS)|INGLES|BILINGUISMO|IDIOMAS|ESPANOL E INGLES|ESPANOL Y LENGUAS)/],
  ['lic_infantil', /LICENCIAD[OA]( A)? EN (EDUCACION (INFANTIL|PREESCOLAR|BASICA PRIMARIA|PARA LA PRIMERA INFANCIA|BASICA)|PEDAGOGIA INFANTIL|PRIMERA INFANCIA)/],
  ['lic_sociales', /LICENCIAD[OA]( A)? EN (CIENCIAS SOCIALES|HISTORIA|GEOGRAFIA|ETNOEDUCACION|EDUCACION COMUNITARIA|EDUCACION RELIGIOSA|TEOLOGIA)/],
  ['lic_ciencias_naturales', /LICENCIAD[OA]( A)? EN (CIENCIAS NATURALES|BIOLOGIA|QUIMICA|EDUCACION AMBIENTAL)/],
  ['lic_artes', /LICENCIAD[OA]( A)? EN (ARTES|MUSICA|EDUCACION ARTISTICA|TEATRO|DANZA|ARTE)/],
  ['lic_especial', /LICENCIAD[OA]( A)? EN (EDUCACION ESPECIAL|PSICOPEDAGOGIA|PEDAGOGIA)$/],
  ['educacion_fisica', /EDUCACION FISICA|DEPORT|ACTIVIDAD FISICA|CULTURA FISICA|RECREACION/],
  // Arte, diseño y arquitectura
  ['arquitectura', /^ARQUITECT|DIBUJO Y MODELADO ARQUITECTONICO|DECORACION DE ESPACIOS|DISENO (DE INTERIORES|DE ESPACIOS)/],
  ['diseno_grafico', /DISENADOR(A)? GRAFIC|DISENO GRAFICO|DISENADOR(A)? VISUAL|DISENO VISUAL|COMUNICACION GRAFICA|MEDIOS GRAFICOS|EXPRESION GRAFICA|DISENADOR(A)? DIGITAL|DISENADOR(A)? INTERACTIVO|ANIMACION|MULTIMEDIA|PRODUCCION GRAFICA|PROCESOS GRAFICOS|VIDEOJUEGOS/],
  ['diseno_industrial', /DISENADOR(A)? INDUSTRIAL|DISENO INDUSTRIAL|DISENO DE PRODUCTO/],
  ['diseno_modas', /MODA|VESTUARIO|CONFECCION|CALZADO|TEXTIL/],
  ['artes', /MAESTRO EN (ARTES|ARTE|BELLAS ARTES)|ARTES (PLASTICAS|VISUALES|ESCENICAS)|ARTE DRAMATICO|^ARTISTA|TEATRO|DANZA/],
  ['musica', /^MUSIC[OA]|MAESTRO EN MUSICA|^MUSICO|PRODUCCION MUSICAL|^CANTANTE/],
  ['cine', /CINE|AUDIOVISUAL|TELEVISION|REALIZACION/],
  ['literatura', /ESTUDIOS LITERARIOS|PROFESIONAL EN (LITERATURA|CREACION LITERARIA)|^LITERAT/],
  // Idiomas, turismo y servicios
  ['lenguas_modernas', /PROFESIONAL EN LENGUAS|LENGUAS MODERNAS|^LINGUIST|^TRADUCTOR|FILOLOG|LENGUAS EXTRANJERAS|IDIOMAS/],
  ['turismo', /TURIS|HOTELER|ORGANIZACION DE EVENTOS/],
  ['gastronomia', /GASTRONOM|^COCINA|CULINARI/],
  // Fuerzas públicas y seguridad
  ['aviacion', /AVIACION|AERONAUTIC|PILOTO|AEROESPACIAL/],
  ['policia_militar', /^ADMINISTRADOR POLICIAL|CIENCIAS MILITARES|CIENCIAS NAVALES|SEGURIDAD PUBLICA|PROFESIONAL EN CRIMINALISTICA/],
]

const NIVEL = { Universitaria: 'universitaria', 'Tecnológica': 'tecnologica', 'Formación técnica profesional': 'tecnica' }
const carreraDe = (titulo) => { const t = N(titulo); for (const [id, re] of REGLAS) if (re.test(t)) return id; return null }

async function filas() {
  const arg = process.argv[2]
  if (arg) return JSON.parse(readFileSync(arg, 'utf8'))
  const todas = []
  for (let offset = 0; ; offset += 50000) {
    const url = `${FUENTE}?$limit=50000&$offset=${offset}&nombrenivelacademico=Pregrado&nombreestadoprograma=Activo`
    const r = await fetch(url, { headers: { accept: 'application/json' } })
    if (!r.ok) throw new Error(`SNIES respondió ${r.status}`)
    const lote = await r.json()
    todas.push(...lote)
    if (lote.length < 50000) break
  }
  return todas
}

const catalogo = JSON.parse(readFileSync(join(raiz, 'content/carreras.json'), 'utf8'))
const idsCatalogo = new Set(catalogo.areas.flatMap(a => a.carreras.map(c => c.id)))
const sinRegla = [...idsCatalogo].filter(id => !REGLAS.some(([r]) => r === id))
const reglaSinCarrera = REGLAS.map(([r]) => r).filter(id => !idsCatalogo.has(id))
if (sinRegla.length) console.warn('Carreras sin regla SNIES (no tendrán universidades):', sinRegla.join(', '))
if (reglaSinCarrera.length) { console.error('Reglas que apuntan a carreras inexistentes en carreras.json:', reglaSinCarrera.join(', ')); process.exit(1) }

const guia = readdirSync(join(raiz, 'content/guia')).filter(f => f.startsWith('universidades-')).flatMap(f => { const j = JSON.parse(readFileSync(join(raiz, 'content/guia', f), 'utf8')); return Array.isArray(j) ? j : j.universidades ?? [] })
const sinCodigo = guia.map(u => u.id).filter(id => !IES[id])
if (sinCodigo.length) console.warn('Universidades de la Guía sin código SNIES:', sinCodigo.join(', '))

const todas = await filas()
for (const r of todas) N(r.nombretituloobtenido) // primera pasada: aprende las palabras bien escritas para reparar las dañadas
const porCodigo = new Map()
for (const [ies, cfg] of Object.entries(IES)) for (const c of cfg.codigos) porCodigo.set(c, [...(porCodigo.get(c) ?? []), ies])

const programas = {} // ies → carrera → [programa]
const noAsignados = new Map()
let activos = 0
for (const r of todas) {
  if (r.nombrenivelacademico !== 'Pregrado' || r.nombreestadoprograma !== 'Activo') continue
  const nivel = NIVEL[r.nombrenivelformacion]; if (!nivel) continue
  const ieses = porCodigo.get(String(r.codigoinstitucion)); if (!ieses) continue
  activos++
  const carrera = carreraDe(r.nombretituloobtenido)
  if (!carrera) { const k = N(r.nombretituloobtenido); noAsignados.set(k, (noAsignados.get(k) ?? 0) + 1); continue }
  for (const ies of ieses) {
    const cfg = IES[ies]
    if (cfg.municipios && !cfg.municipios.some(m => N(m) === N(r.nombremunicipioprograma))) continue
    const prog = {
      titulo: tituloLegible(r.nombretituloobtenido),
      nivel,
      ciudad: r.nombremunicipioprograma,
      modalidad: r.nombremetodologia,
      periodos: Number(r.cantidadperiodos) || null,
      periodicidad: r.nombreperiodicidad,
      acreditado: /alta calidad/i.test(r.nombretipoacreditacion ?? '') ? (Number(r.aniosacreditados) || true) : false,
    }
    ;((programas[ies] ??= {})[carrera] ??= []).push(prog)
  }
}
// Quita duplicados exactos (mismo título, ciudad y modalidad) y ordena.
for (const ies of Object.keys(programas)) for (const c of Object.keys(programas[ies])) {
  const vistos = new Map()
  for (const p of programas[ies][c]) { const k = `${N(p.titulo)}|${p.ciudad}|${p.modalidad}`; if (!vistos.has(k) || (p.acreditado && !vistos.get(k).acreditado)) vistos.set(k, p) }
  programas[ies][c] = [...vistos.values()].sort((a, b) => (a.nivel === 'universitaria' ? 0 : 1) - (b.nivel === 'universitaria' ? 0 : 1) || a.titulo.localeCompare(b.titulo, 'es'))
}

const salida = {
  _fuente: 'SNIES - Ministerio de Educación Nacional, datos abiertos (datos.gov.co, conjunto upr9-nkiz: programas de educación superior). Solo pregrado activo. El cruce título → carrera es una aproximación: confirma el programa en la página de admisiones de cada institución.',
  _fuente_url: 'https://www.datos.gov.co/resource/upr9-nkiz.json',
  _generado: new Date().toISOString().slice(0, 10),
  _script: 'scripts/generar-programas.mjs',
  programas,
}
writeFileSync(join(raiz, 'content/guia/programas-snies.json'), JSON.stringify(salida, null, 1) + '\n')

const total = Object.values(programas).reduce((a, c) => a + Object.values(c).reduce((x, l) => x + l.length, 0), 0)
const carrerasConIES = new Set(Object.values(programas).flatMap(c => Object.keys(c)))
console.log(`Programas activos de pregrado en las ${Object.keys(IES).length} IES: ${activos}. Cruzados con el catálogo: ${total} en ${Object.keys(programas).length} instituciones y ${carrerasConIES.size} carreras.`)
console.log('Carreras del catálogo sin ninguna IES:', [...idsCatalogo].filter(id => !carrerasConIES.has(id)).join(', ') || 'ninguna')
console.log('Títulos sin carrera asignada (los más frecuentes):')
for (const [t, n] of [...noAsignados.entries()].sort((a, b) => b[1] - a[1]).slice(0, 60)) console.log(`  ${n}\t${t}`)
