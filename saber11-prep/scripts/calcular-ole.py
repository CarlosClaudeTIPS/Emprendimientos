#!/usr/bin/env python3
"""Calcula empleabilidad y salario de enganche por carrera (content/guia/carreras-trabajo.json)
a partir de dos bases oficiales del Ministerio de Educación:

  1. OLE, Base IBC 2023 (graduados que en 2023 cotizaban como dependientes, por rango de ingreso):
     https://ole.mineducacion.gov.co/1769/articles-425926_recurso_1.xlsx
     (página: https://ole.mineducacion.gov.co/portal/noticias/Contenidos/Tablas-de-salida/425926:Base-IBC-2023)
  2. SNIES, Estudiantes graduados 2022:
     https://snies.mineducacion.gov.co/1778/articles-416247_recurso.xlsx
     (página: https://snies.mineducacion.gov.co/portal/ESTADISTICAS/Bases-consolidadas/)

Uso:  python3 scripts/calcular-ole.py ruta/ibc2023.xlsx ruta/graduados2022.xlsx [--escribir]

Método (igual para todas las carreras): para cada carrera se eligen los programas de pregrado por el
nombre del programa (reglas abajo); empleabilidad = graduados 2022 de esos programas que aparecen en la
Base IBC 2023 (cotizantes dependientes con ingreso) / graduados 2022 (SNIES); salario = rango mediano del
IBC. Sin --escribir solo imprime la tabla. Requiere openpyxl (pip install openpyxl).
"""
import sys, re, json, unicodedata, csv, os
from collections import Counter

RAIZ = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
SMMLV_2023 = 1160000  # Decreto 2613 de 2022
RANGOS = ['1 SMMLV', 'Entre 1 y 1,5 SMMLV', 'Entre 1,5 y 2,5 SMMLV', 'Entre 2,5 y 4 SMMLV', 'Entre 4 y 6 SMMLV', 'Entre 6 y 9 SMMLV', 'Más de 9 SMMLV']
LIMITES = {'1 SMMLV': (1, 1), 'Entre 1 y 1,5 SMMLV': (1, 1.5), 'Entre 1,5 y 2,5 SMMLV': (1.5, 2.5), 'Entre 2,5 y 4 SMMLV': (2.5, 4), 'Entre 4 y 6 SMMLV': (4, 6), 'Entre 6 y 9 SMMLV': (6, 9), 'Más de 9 SMMLV': (9, None)}
U, T, F = 'UNIVERSITARIO', 'TECNOLOGICO', 'FORMACION TECNICA PROFESIONAL'

# id de carrera → (expresión sobre el nombre del programa normalizado, niveles admitidos, exclusión opcional)
REGLAS = {
  'medicina': (r'^MEDICINA( Y CIRUGIA| HUMANA)?\.?$', [U]),
  'enfermeria': (r'^ENFERMERIA\.?$', [U]),
  'odontologia': (r'^ODONTOLOGIA\.?$', [U]),
  'psicologia': (r'^PSICOLOGIA\.?$', [U]),
  'veterinaria': (r'^MEDICINA VETERINARIA( Y ZOOTECNIA)?\.?$', [U]),
  'zootecnia': (r'^ZOOTECNIA\.?$|^INGENIERIA (ZOOTECNICA|PECUARIA)|^TECNOLOGIA EN PRODUCCION (ANIMAL|GANADERA|PECUARIA|DE ESPECIES MENORES)|^TECNOLOGIA EN ACUICULTURA', [U, T]),
  'nutricion': (r'^NUTRICION Y DIETETICA\.?$', [U]),
  'fisioterapia': (r'^FISIOTERAPIA\.?$', [U]),
  'fonoaudiologia': (r'^FONOAUDIOLOGIA\.?$', [U]),
  'terapia_ocupacional': (r'^TERAPIA OCUPACIONAL\.?$', [U]),
  'bacteriologia': (r'^BACTERIOLOGIA|^MICROBIOLOGIA', [U]),
  'instrumentacion_quirurgica': (r'^INSTRUMENTACION QUIRURGICA', [U]),
  'optometria': (r'^OPTOMETRIA', [U]),
  'quimica_farmaceutica': (r'^QUIMICA FARMACEUTICA|^FARMACIA$|^TECNOLOGIA EN REGENCIA DE FARMACIA', [U, T]),
  'ing_biomedica': (r'^INGENIERIA BIOMEDICA|^BIOINGENIERIA', [U]),
  'seguridad_salud_trabajo': (r'SEGURIDAD Y SALUD (EN EL TRABAJO|LABORAL)|SALUD OCUPACIONAL', [U, T], r'INTEGRADA DE LA CALIDAD'),
  'administracion_salud': (r'^ADMINISTRACION (EN|DE) (SALUD|SERVICIOS DE SALUD|EMPRESAS DE SALUD)|^GESTION (EN|DE) SERVICIOS DE SALUD|^ADMINISTRACION HOSPITALARIA', [U], r'OCUPACIONAL'),
  'ing_software': (r'^INGENIERIA (DE|EN) SOFTWARE|^INGENIERIA DE SISTEMAS Y SOFTWARE|^INGENIERIA EN DESARROLLO DE SOFTWARE', [U]),
  'ing_sistemas': (r'^INGENIERIA (DE|EN) SISTEMAS|^INGENIERIA INFORMATICA|^INGENIERIA (DE|EN) (INFORMATICA|COMPUTACION|DATOS|INTELIGENCIA ARTIFICIAL|CIENCIAS DE LA COMPUTACION)|^CIENCIAS DE LA COMPUTACION', [U], r'SOFTWARE$'),
  'tecnologia_tic': (r'^TECNOLOGIA EN (ANALISIS Y DESARROLLO DE (SISTEMAS DE INFORMACION|SOFTWARE)|DESARROLLO DE (SOFTWARE|SISTEMAS|APLICACIONES)|SISTEMAS|INFORMATICA|GESTION DE REDES|REDES|PROGRAMACION|SISTEMAS INFORMATICOS|GESTION DE SISTEMAS|MANTENIMIENTO DE EQUIPOS DE COMPUTO|IMPLEMENTACION DE INFRAESTRUCTURA)', [T]),
  'ing_telecomunicaciones': (r'^INGENIERIA (DE|EN) (TELECOMUNICACIONES|TELEMATICA)|^INGENIERIA ELECTRONICA Y (DE )?TELECOMUNICACIONES|^INGENIERIA TELEMATICA', [U]),
  'ing_civil': (r'^INGENIERIA CIVIL|^INGENIERIA (DE|EN) (TRANSPORTE|VIAS|TOPOGRAF)|^INGENIERIA TOPOGRAFICA|^CONSTRUCCION', [U]),
  'ing_industrial': (r'^INGENIERIA INDUSTRIAL|^INGENIERIA DE (PRODUCCION|PROCESOS|MANUFACTURA)\.?$|^INGENIERIA (DE|EN) PRODUCCION INDUSTRIAL|^INGENIERIA (DE|EN) LOGISTICA', [U]),
  'ing_electrica': (r'^INGENIERIA ELECTRICA|^INGENIERIA (EN|DE) ENERGIA|^INGENIERIA ELECTROMECANICA|^INGENIERIA EN ENERGIAS', [U]),
  'ing_electronica': (r'^INGENIERIA ELECTRONICA|^INGENIERIA (EN|DE) (CONTROL|AUTOMATIZACION|INSTRUMENTACION)', [U], r'TELECOMUNICACIONES'),
  'ing_mecatronica': (r'^INGENIERIA (MECATRONICA|EN MECATRONICA|ROBOTICA|EN ROBOTICA)', [U]),
  'ing_mecanica': (r'^INGENIERIA MECANICA|^INGENIERIA (AUTOMOTRIZ|DE MATERIALES|NAVAL)', [U]),
  'ing_ambiental': (r'^INGENIERIA AMBIENTAL|^INGENIERIA SANITARIA|^INGENIERIA FORESTAL|^INGENIERIA AGROFORESTAL|^ADMINISTRACION AMBIENTAL|^INGENIERIA (EN|DE) RECURSOS', [U]),
  'ing_quimica': (r'^INGENIERIA QUIMICA|^INGENIERIA DE PETROLEOS|^INGENIERIA DE MINAS|^INGENIERIA METALURGICA|^INGENIERIA GEOLOGICA|^INGENIERIA BIOQUIMICA', [U]),
  'ing_alimentos': (r'^INGENIERIA (DE|EN) ALIMENTOS|^INGENIERIA AGROINDUSTRIAL', [U]),
  'ing_agronomica': (r'^INGENIERIA AGRONOMICA|^AGRONOMIA$|^INGENIERIA AGRICOLA|^INGENIERIA AGROPECUARIA|^INGENIERIA (EN|DE) AGROECOLOGIA|^INGENIERIA AGROECOLOGICA', [U]),
  'administracion_logistica': (r'^TECNOLOGIA EN (GESTION )?LOGISTICA|^ADMINISTRACION LOGISTICA|^LOGISTICA|^TECNOLOGIA EN (COORDINACION DE PROCESOS LOGISTICOS|GESTION PORTUARIA|GESTION NAVIERA)|^ADMINISTRACION (DE EMPRESAS )?PORTUARIA', [U, T]),
  'biologia': (r'^BIOLOGIA|^BIOTECNOLOGIA$|^ECOLOGIA$', [U]),
  'quimica': (r'^QUIMICA( INDUSTRIAL)?\.?$', [U]),
  'fisica': (r'^FISICA\.?$|^INGENIERIA FISICA|^ASTRONOMIA$|^GEOLOGIA$|^GEOCIENCIAS$', [U]),
  'matematicas_carrera': (r'^MATEMATICAS\.?$|^ESTADISTICA\.?$|^MATEMATICAS APLICADAS|^CIENCIAS ACTUARIALES', [U]),
  'geografia': (r'^GEOGRAFIA', [U]),
  'administracion': (r'^ADMINISTRACION DE EMPRESAS\.?$|^PROFESIONAL EN ADMINISTRACION DE EMPRESAS|^ADMINISTRACION Y DIRECCION DE EMPRESAS|^ADMINISTRACION DE NEGOCIOS\.?$|^ADMINISTRACION\.?$', [U]),
  'contaduria': (r'^CONTADURIA PUBLICA', [U]),
  'economia': (r'^ECONOMIA\.?$', [U]),
  'finanzas': (r'^ADMINISTRACION FINANCIERA|^FINANZAS(?! Y (NEGOCIOS|COMERCIO|RELACIONES) INTERNACIONAL)|^PROFESIONAL EN FINANZAS|^INGENIERIA FINANCIERA|^ADMINISTRACION BANCARIA|^ADMINISTRACION (FINANCIERA Y DE SISTEMAS|DE EMPRESAS FINANCIERAS)|^PROFESIONAL EN (BANCA|GESTION FINANCIERA)', [U]),
  'negocios_internacionales': (r'^NEGOCIOS INTERNACIONALES|^ADMINISTRACION DE NEGOCIOS INTERNACIONALES|^COMERCIO (INTERNACIONAL|EXTERIOR)|^RELACIONES INTERNACIONALES|^FINANZAS Y (NEGOCIOS|COMERCIO|RELACIONES) INTERNACIONAL|^NEGOCIOS Y RELACIONES INTERNACIONALES|^PROFESIONAL EN NEGOCIOS INTERNACIONALES|^GOBIERNO Y RELACIONES INTERNACIONALES', [U]),
  'mercadeo': (r'^MERCADEO|^MARKETING|^ADMINISTRACION (DE|EN) MERCADEO|^PROFESIONAL EN MERCADEO|^ADMINISTRACION COMERCIAL Y DE MERCADEO', [U], r'PUBLICIDAD'),
  'administracion_publica': (r'^ADMINISTRACION PUBLICA|^GOBIERNO Y (ASUNTOS|POLITICAS) PUBLIC|^GESTION PUBLICA', [U]),
  'derecho': (r'^DERECHO', [U]),
  'ciencia_politica': (r'^CIENCIA(S)? POLITICA|^POLITOLOGIA|^CIENCIA POLITICA Y GOBIERNO', [U]),
  'trabajo_social': (r'^TRABAJO SOCIAL', [U]),
  'comunicacion': (r'^COMUNICACION SOCIAL|^PERIODISMO|^COMUNICACION( Y PERIODISMO| DIGITAL| ORGANIZACIONAL)?\.?$|^COMUNICACION Y', [U], r'AUDIOVISUAL'),
  'publicidad': (r'^PUBLICIDAD|^MERCADEO Y PUBLICIDAD|^PUBLICIDAD Y MERCADEO', [U]),
  'sociologia': (r'^SOCIOLOGIA', [U]),
  'antropologia': (r'^ANTROPOLOGIA', [U]),
  'historia': (r'^HISTORIA( Y ARCHIVISTICA)?\.?$|^HISTORIA Y', [U]),
  'filosofia': (r'^FILOSOFIA', [U], r'^LICENCIATURA'),
  'teologia': (r'^TEOLOGIA|^CIENCIAS RELIGIOSAS|^ESTUDIOS BIBLICOS', [U]),
  'criminalistica': (r'^CRIMINALISTICA|^INVESTIGACION CRIMINAL|^TECNOLOGIA EN (CRIMINALISTICA|INVESTIGACION (CRIMINAL|JUDICIAL))|^CIENCIAS FORENSES', [U, T]),
  'lic_humanidades': (r'^LICENCIATURA EN (HUMANIDADES|LITERATURA|LENGUA CASTELLANA|ESPANOL|FILOSOFIA|LENGUAJE|LINGUISTICA|EDUCACION BASICA CON ENFASIS EN HUMANIDADES)', [U], r'INGLES|LENGUAS EXTRANJERAS'),
  'lic_matematicas': (r'^LICENCIATURA EN (MATEMATICAS|FISICA|EDUCACION BASICA CON ENFASIS EN MATEMATICAS|TECNOLOGIA|INFORMATICA|MATEMATICAS Y)', [U]),
  'lic_ingles': (r'^LICENCIATURA EN (LENGUAS (EXTRANJERAS|MODERNAS)|INGLES|BILINGUISMO|IDIOMAS|ESPANOL E INGLES|EDUCACION BASICA CON ENFASIS EN INGLES|LENGUA CASTELLANA E INGLES|ESPANOL Y LENGUAS|LENGUA EXTRANJERA)', [U]),
  'lic_infantil': (r'^LICENCIATURA EN (EDUCACION (INFANTIL|PREESCOLAR|BASICA PRIMARIA|PARA LA PRIMERA INFANCIA)|PEDAGOGIA INFANTIL|PRIMERA INFANCIA)', [U]),
  'lic_sociales': (r'^LICENCIATURA EN (CIENCIAS SOCIALES|HISTORIA|GEOGRAFIA|ETNOEDUCACION|EDUCACION COMUNITARIA|EDUCACION RELIGIOSA|TEOLOGIA|EDUCACION BASICA CON ENFASIS EN CIENCIAS SOCIALES)', [U]),
  'lic_ciencias_naturales': (r'^LICENCIATURA EN (CIENCIAS NATURALES|BIOLOGIA|QUIMICA|EDUCACION AMBIENTAL|EDUCACION BASICA CON ENFASIS EN CIENCIAS NATURALES)', [U]),
  'lic_artes': (r'^LICENCIATURA EN (ARTES|MUSICA|EDUCACION ARTISTICA|TEATRO|DANZA|ARTE|EDUCACION BASICA CON ENFASIS EN EDUCACION ARTISTICA)', [U]),
  'lic_especial': (r'^LICENCIATURA EN (EDUCACION ESPECIAL|PSICOPEDAGOGIA|PEDAGOGIA)\.?$|^LICENCIATURA EN EDUCACION ESPECIAL', [U]),
  'educacion_fisica': (r'EDUCACION FISICA|^CIENCIAS DEL DEPORTE|^PROFESIONAL EN (DEPORTE|ENTRENAMIENTO DEPORTIVO|ACTIVIDAD FISICA|CULTURA FISICA)|^CULTURA FISICA|^ENTRENAMIENTO DEPORTIVO|^DEPORTE', [U]),
  'arquitectura': (r'^ARQUITECTURA', [U]),
  'diseno_grafico': (r'^DISENO GRAFICO|^DISENO VISUAL|^DISENO DIGITAL|^DISENO (DE LA )?COMUNICACION (GRAFICA|VISUAL)|^DISENO INTERACTIVO|^INGENIERIA (EN|DE) MULTIMEDIA|^DISENO (Y ANIMACION|DE MEDIOS)|^ANIMACION|^DISENO DE VIDEOJUEGOS|^MULTIMEDIA', [U]),
  'diseno_industrial': (r'^DISENO INDUSTRIAL|^DISENO DE PRODUCTO', [U]),
  'diseno_modas': (r'^DISENO DE (MODAS?|VESTUARIO)|^DISENO TEXTIL|^DISENO (Y GESTION )?DE LA MODA|^INGENIERIA TEXTIL', [U]),
  'artes': (r'^ARTES? (PLASTICAS|VISUALES|ESCENICAS)|^ARTE DRAMATICO|^BELLAS ARTES|^ARTES\.?$|^ARTE\.?$|^MAESTRO EN ARTES|^TEATRO|^DANZA|^ARTES PLASTICAS Y VISUALES', [U]),
  'musica': (r'^MUSICA|^MAESTRO EN MUSICA|^ESTUDIOS MUSICALES|^PRODUCCION MUSICAL|^COMPOSICION', [U]),
  'cine': (r'^CINE|^REALIZACION (DE CINE|AUDIOVISUAL)|^MEDIOS AUDIOVISUALES|^COMUNICACION AUDIOVISUAL|^DIRECCION Y PRODUCCION DE (CINE|MEDIOS)|^PRODUCCION (DE CINE|AUDIOVISUAL)|^ARTES AUDIOVISUALES|^TELEVISION', [U]),
  'literatura': (r'^ESTUDIOS LITERARIOS|^LITERATURA|^CREACION LITERARIA|^LETRAS', [U]),
  'lenguas_modernas': (r'^LENGUAS MODERNAS|^LENGUAS EXTRANJERAS|^PROFESIONAL EN LENGUAS|^LINGUISTICA|^TRADUCCION|^FILOLOGIA|^LENGUAS Y CULTURA|^IDIOMAS', [U], r'^LICENCIATURA'),
  'turismo': (r'TURISMO|TURISTIC|HOTELER', [U], r'^LICENCIATURA|^TECNOLOGIA'),
  'gastronomia': (r'^GASTRONOMIA|^ARTES CULINARIAS|^COCINA|^PROFESIONAL EN GASTRONOMIA', [U]),
  'aviacion': (r'AERONAUTIC|^PILOTO|AEROESPACIAL', [U], r'^TECNOLOGIA|^CIENCIAS MILITARES'),
  'policia_militar': (r'^CIENCIAS MILITARES|^ADMINISTRACION POLICIAL|^CIENCIAS NAVALES', [U]),
}

def N(t):
    return re.sub(r'\s+', ' ', unicodedata.normalize('NFD', str(t or '')).encode('ascii', 'ignore').decode().upper().strip())

def leer(xlsx, filtro):
    import openpyxl
    ws = openpyxl.load_workbook(xlsx, read_only=True).worksheets[0]
    hdr = None
    for row in ws.iter_rows(values_only=True):
        if hdr is None:
            if row and sum(1 for c in row if c) > 8 and any(c and 'PROGRAMA' in str(c).upper() for c in row): hdr = [str(c).strip() for c in row]
            continue
        if row[0] is None: continue
        r = dict(zip(hdr, row))
        if filtro(r): yield r

def main():
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    if len(args) != 2: sys.exit(__doc__)
    escribir = '--escribir' in sys.argv
    col = lambda r, k: str(r.get(k) or '')
    ibc = list(leer(args[0], lambda r: col(r, 'AÑO DE GRADO') == '2022' and col(r, 'NIVEL ACADÉMICO').upper() == 'PREGRADO'))
    gra = list(leer(args[1], lambda r: col(r, 'NIVEL ACADÉMICO').upper() == 'PREGRADO'))
    for r in ibc + gra:
        r['_p'] = N(r['PROGRAMA ACADÉMICO']); r['_n'] = N(r['NIVEL DE FORMACIÓN']); r['_g'] = int(r['GRADUADOS'] or 0)
    ruta = os.path.join(RAIZ, 'content/guia/carreras-trabajo.json')
    datos = json.load(open(ruta, encoding='utf-8'))
    ids = list(json.load(open(os.path.join(RAIZ, 'content/carreras.json'), encoding='utf-8')).get('areas', []))
    ids = [c['id'] for a in ids for c in a['carreras']]
    faltan = [i for i in ids if i not in REGLAS]
    if faltan: print('Sin regla:', faltan)
    usados = {}
    # Promedio nacional con el mismo método (todos los programas universitarios de pregrado), para situar cada carrera.
    gU = sum(r['_g'] for r in gra if r['_n'] == U); cU = sum(r['_g'] for r in ibc if r['_n'] == U)
    gT = sum(r['_g'] for r in gra if r['_n'] == T); cT = sum(r['_g'] for r in ibc if r['_n'] == T)
    promU, promT = round(100 * cU / gU, 1), round(100 * cT / gT, 1)
    print(f'Promedio nacional (mismo método): universitario {promU} % ({cU}/{gU}), tecnológico {promT} % ({cT}/{gT})')
    print(f"{'carrera':28} {'grad22':>7} {'cotiz23':>7} {'%':>5}  mediana IBC            programas")
    for cid in ids:
        if cid not in REGLAS: continue
        rx, niveles, *ex = REGLAS[cid]
        rx = re.compile(rx); ex = re.compile(ex[0]) if ex else None
        ok = lambda r: rx.search(r['_p']) and r['_n'] in niveles and not (ex and ex.search(r['_p']))
        g = Counter(); c = Counter(); dist = Counter()
        for r in gra:
            if ok(r): g[r['_p']] += r['_g']; usados.setdefault(r['_p'], set()).add(cid)
        for r in ibc:
            if ok(r): c[r['_p']] += r['_g']; dist[col(r, 'INGRESO')] += r['_g']
        gt, ct = sum(g.values()), sum(c.values())
        acum = 0; med = None
        for k in RANGOS:
            acum += dist[k]
            if med is None and ct and acum >= ct / 2: med = k
        pct = round(100 * ct / gt, 1) if gt else None
        print(f"{cid:28} {gt:7} {ct:7} {pct if pct is not None else '—':>5}  {med or '—':22} {', '.join(f'{p} ({n})' for p, n in g.most_common(4))}")
        if escribir and gt and ct:  # sin cotizantes (fuerzas públicas: régimen propio) se deja la ficha escrita a mano
            e = datos['carreras'].setdefault(cid, {})
            e['empleabilidad'] = {
                'valor_pct': pct, 'anio': 2023, 'nivel': 'programa',
                'indicador': 'Porcentaje de los graduados en 2022 (SNIES) que en 2023 aparecen en la Base IBC del OLE, es decir, que cotizaban a seguridad social como trabajadores dependientes con ingreso reportado. No incluye independientes ni cotizantes sin IBC, por eso es más bajo que la tasa de cotizantes general del OLE.',
                'graduados_2022': gt, 'cotizantes_dependientes_2023': ct, 'programas_incluidos': len(g),
                'fuente': 'https://ole.mineducacion.gov.co/portal/noticias/Contenidos/Tablas-de-salida/425926:Base-IBC-2023',
                'fuente_graduados': 'https://snies.mineducacion.gov.co/portal/ESTADISTICAS/Bases-consolidadas/',
                **({'tasa_cotizantes_informe_ole': e['empleabilidad']['tasa_cotizantes_informe_ole']} if isinstance(e.get('empleabilidad'), dict) and e['empleabilidad'].get('tasa_cotizantes_informe_ole') else {}),
            }
            lo, hi = LIMITES[med]
            e['salario_enganche'] = {
                'valor_cop': int(lo * SMMLV_2023), 'valor_cop_max': int(hi * SMMLV_2023) if hi else None, 'rango_smmlv': med, 'anio': 2023, 'nivel': 'programa', 'tipo': 'rango_mediano',
                'indicador': 'Mediana del Ingreso Base de Cotización (IBC) de los graduados en 2022 que en 2023 cotizaban como dependientes, en rangos de SMMLV. El OLE publica el IBC solo por rangos; valor_cop es el piso del rango mediano convertido con el SMMLV de 2023 ($1.160.000, Decreto 2613 de 2022) y valor_cop_max su techo.',
                'distribucion_pct': {k: round(100 * dist[k] / ct, 1) if ct else 0 for k in RANGOS},
                'cotizantes_con_ibc': ct, 'programas_incluidos': [f'{p} ({n})' for p, n in g.most_common(8)],
                'fuente': 'https://ole.mineducacion.gov.co/portal/noticias/Contenidos/Tablas-de-salida/425926:Base-IBC-2023',
            }
            # Texto de demanda: dos frases calculadas (categoría, cifra y promedio; ingreso mediano) + el contexto
            # escrito a mano que ya tuviera la ficha después de esas frases.
            prom = promT if T in niveles and U not in niveles else promU
            cat = 'alta' if pct >= 70 else 'media-alta' if pct >= 60 else 'media' if pct >= 50 else 'por debajo del promedio' if pct >= 40 else 'baja'
            fmt = lambda x: str(x).replace('.', ',')
            calc = (f"Vinculación formal {cat}: de los graduados en 2022, el {fmt(pct)} % cotizaba como empleado dependiente al año siguiente "
                    f"(promedio {'tecnológico' if prom == promT else 'universitario'} con el mismo método: {fmt(prom)} %). "
                    f"Ingreso mediano de enganche {med[0].lower() + med[1:] if med.startswith('Entre') else med} {'' if med.startswith('Entre') or med.startswith('Más') else ''}".strip().replace(' SMMLV', ' SMMLV') + '.')
            previo = e.get('demanda') or ''
            m = re.search(r'smmlv\.\s*', previo, flags=re.I)
            resto = previo[m.end():] if (previo.lower().startswith('vinculación formal') and m) else ('' if previo.lower().startswith('vinculación formal') else previo)
            if resto.startswith('Con el mismo método'): resto = ''
            e['demanda'] = (calc + (' ' + resto if resto else '')).strip()
            if ct < 30:
                e['salario_enganche']['nota'] = f'Poco representativo: solo {ct} cotizantes dependientes con IBC entre {gt} graduados.'
            if e.get('pendiente') and 'OLE por calcular' in e['pendiente']: e.pop('pendiente')
            e.setdefault('fuentes', [])
            for u in [e['empleabilidad']['fuente'], e['empleabilidad']['fuente_graduados']]:
                if u not in e['fuentes']: e['fuentes'].append(u)
    dobles = [f'{p}: {sorted(c)}' for p, c in usados.items() if len(c) > 1]
    if dobles: print('\nProgramas contados en más de una carrera:', dobles)
    if escribir:
        datos['verificado'] = '2026-12-04'
        datos['general']['promedio_nacional_mismo_metodo'] = {'universitario_pct': promU, 'tecnologico_pct': promT, 'anio': 2023}
        datos['_metodo'] = 'Calculado con scripts/calcular-ole.py a partir de la Base IBC 2023 del OLE y la base de graduados 2022 del SNIES (ver el script para las reglas por carrera).'
        json.dump(datos, open(ruta, 'w', encoding='utf-8'), ensure_ascii=False, indent=2); open(ruta, 'a').write('\n')
        print('Escrito', ruta)

if __name__ == '__main__':
    main()
