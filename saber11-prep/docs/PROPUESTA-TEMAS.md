# Propuesta: banco de preguntas por temas (para revisión, antes de escribir código)

Fecha: 2026-12-07 · Rama: `lanzamiento-edu` · Estado: **borrador para que el docente lo apruebe o corrija**.

## 0. Qué hay hoy (para no construir dos veces)

| Pieza | Estado actual | Qué cambia con esta propuesta |
|---|---|---|
| Banco | 1.409 preguntas en `content/banco/*.json` (995 Saber 11 aprobadas y 414 borradores de UNAL/UdeA). Matemáticas: 160. | No se tocan los archivos de preguntas salvo para añadir `subtema_id`. |
| Clasificación | Cada pregunta ya tiene `prueba`, `competencia` (M1/M2/M3…), `componente` (álgebra-cálculo, geometría, estadística) y un `tema`/`subtema` **en texto libre** (120 nombres distintos para 160 preguntas de matemáticas). | Se crea una lista cerrada de temas y subtemas con id, y cada pregunta apunta a un `subtema_id`. El texto libre se conserva como referencia. |
| Opciones | Ya traen 4 opciones, una correcta, explicación por opción, `tipo_error` por distractor, `razon_frecuente`. Letras correctas ya repartidas (A 368, B 368, C 356, D 317). | **Hoy no se barajan** las opciones al presentar: se añade el barajado con trazabilidad. |
| Dificultad | `dificultad` 1, 2, 3 (410 / 656 / 343). | Se mantiene; en pantalla se nombra baja / media / alta. |
| Práctica | `elegirPreguntas` ya prioriza preguntas no vistas (no repite hasta agotar), ya filtra por `tema` texto, y Materia.jsx ya ofrece "practicar por tema" con esos textos libres. | Se reemplaza el filtro por texto por el filtro por subtema/tema con ids, y se añade la pantalla de exploración. |
| Seguimiento | `medirAprendizaje` mide por competencia y tipo de error; hay Mis errores y Mi avance. | Se añade la medición por tema y subtema y el mapa de calor (estudiante y curso). |
| Nube | Supabase: tablas `preguntas` e `intentos` ya existen, con RLS. Base local Dexie v3. | Migración SQL 011 y Dexie v4, descritas abajo. |
| API | Solo `/api/estudiantes` y `/api/pin` (Vercel). | Se añade `/api/preguntas` y `/api/temas` de solo lectura. |

**Decisión de fondo:** no se crea una tabla `areas`: las áreas ya existen como `pruebas` en `content/taxonomia.json` (lectura_critica, matematicas, sociales_ciudadanas, ciencias_naturales, ingles) y todo el código las usa. En la API y en pantalla se llaman "áreas"; en la base siguen siendo `prueba`. Así no hay dos nombres para lo mismo.

**Segunda decisión:** las competencias ICFES de Matemáticas (Interpretación y representación, Formulación y ejecución, Argumentación) **no son temas**, son otro eje: toda pregunta de "ecuaciones lineales" evalúa alguna de las tres. El banco ya las guarda en `competencia` (M1, M2, M3). Por eso en la taxonomía quedan como filtro cruzado, no como un tema más. Si las pusiéramos como tema, una pregunta tendría que elegir entre "álgebra" y "argumentación", y perderíamos una de las dos.

## 1. Taxonomía completa

Tres niveles: **área → tema → subtema**. Los ids son estables (snake_case, sin tildes) y es lo que se guarda en la base; los nombres se pueden cambiar sin tocar datos. Cada subtema de Matemáticas lleva el `componente` del ICFES al que pertenece (numérico-variacional, geométrico-métrico, aleatorio) para seguir reportando como lo hace el Icfes.

### 1.1 Matemáticas (`matematicas`) — 5 temas, 40 subtemas (más el eje de competencias)

**aritmetica · Aritmética y números** (componente numérico-variacional)
1. `racionales` Operaciones con racionales (fracciones y decimales)
2. `enteros_orden` Números enteros, orden y recta numérica *(añadido: aparece en preguntas de temperaturas, deudas, altitudes)*
3. `divisibilidad` Divisibilidad, múltiplos y divisores (MCM y MCD) *(añadido: ya hay preguntas de este tipo en el banco)*
4. `potenciacion_radicacion` Potenciación y radicación
5. `razones_proporciones` Razones y proporciones
6. `porcentajes` Porcentajes, aumentos y descuentos
7. `regla_de_tres` Regla de tres simple y compuesta (proporcionalidad directa e inversa)
8. `notacion_cientifica` Notación científica y unidades
9. `finanzas_basicas` Matemática financiera básica: interés simple y compuesto, cuotas, descuentos sucesivos *(añadido: muy frecuente en Saber 11)*
10. `sucesiones` Sucesiones y patrones numéricos *(añadido)*

**algebra · Álgebra y funciones** (numérico-variacional)
11. `lenguaje_algebraico` Expresiones algebraicas y lenguaje algebraico (traducir enunciados)
12. `productos_notables` Productos notables
13. `factorizacion` Factorización
14. `ecuaciones_lineales` Ecuaciones lineales y despeje de fórmulas
15. `sistemas_ecuaciones` Sistemas de ecuaciones
16. `ecuaciones_cuadraticas` Ecuaciones cuadráticas
17. `inecuaciones` Inecuaciones
18. `funcion_lineal` Función lineal: pendiente, intercepto, gráfica y modelación
19. `funcion_cuadratica` Función cuadrática: vértice, máximo y mínimo, gráfica
20. `funcion_exponencial` Función exponencial y crecimiento o decrecimiento
21. `variacion_y_cambio` Variación y cambio: razón de cambio, funciones por tramos, dominio y rango en contexto *(añadido: es el nombre que usa el Icfes)*

**geometria · Geometría y medición** (geométrico-métrico)
22. `perimetro_area_volumen` Perímetro, área y volumen
23. `pitagoras` Teorema de Pitágoras
24. `semejanza_congruencia` Semejanza, congruencia y teorema de Tales
25. `angulos_paralelas` Ángulos, polígonos y rectas paralelas
26. `circunferencia` Circunferencia y círculo (longitud de arco, sector)
27. `geometria_analitica` Geometría analítica: plano cartesiano, distancia, punto medio, pendiente
28. `transformaciones` Transformaciones en el plano: traslación, rotación, reflexión, escala *(añadido)*
29. `unidades_escalas` Unidades, conversiones y escalas (planos, mapas) *(añadido)*
30. `solidos_vistas` Sólidos, desarrollos y vistas *(añadido)*

**trigonometria · Trigonometría** (geométrico-métrico)
31. `razones_trigonometricas` Razones trigonométricas en el triángulo rectángulo
32. `resolucion_triangulos` Resolución de triángulos (ley del seno y del coseno, ángulos de elevación)
33. `identidades` Identidades básicas y funciones trigonométricas

**estadistica · Estadística y probabilidad** (aleatorio)
34. `tablas_graficas` Lectura e interpretación de tablas y gráficas
35. `representar_datos` Representación de datos: elegir el gráfico o la tabla adecuados *(añadido: es una evidencia explícita del Icfes)*
36. `tendencia_central` Medidas de tendencia central (media, mediana, moda, promedio ponderado)
37. `dispersion` Medidas de dispersión (rango, cuartiles, desviación)
38. `conteo` Conteo y combinatoria
39. `probabilidad` Probabilidad simple y compuesta (condicional, eventos dependientes)
40. `muestreo_inferencia` Muestreo, inferencia básica y correlación frente a causalidad *(añadido)*

Eje cruzado, no tema: **competencia** M1 Interpretación y representación, M2 Formulación y ejecución, M3 Argumentación (ya existe en cada pregunta).

### 1.2 Lectura Crítica (`lectura_critica`) — 5 temas, 19 subtemas

- **comprension_literal · Comprensión literal**: `localizar_informacion` Localizar información explícita · `vocabulario_contexto` Significado de palabras y expresiones en contexto · `referencias` Referencias y relaciones dentro del texto (pronombres, conectores)
- **comprension_inferencial · Comprensión inferencial**: `idea_principal` Idea principal y resumen · `inferencias` Inferencias e información implícita · `proposito_tono` Propósito del autor, tono y punto de vista · `secuencia_causa` Secuencias, causas y consecuencias
- **lectura_critica_evaluativa · Lectura crítica y argumentación**: `estructura_argumentativa` Tesis, argumentos y conclusión · `validez_argumentos` Validez de argumentos y falacias · `intencion_contexto` Relación del texto con su contexto e intención · `intertextualidad` Relación entre dos textos o voces
- **tipos_de_texto · Tipos de texto**: `narrativo` Texto narrativo · `lirico` Poesía y texto lírico · `expositivo` Texto expositivo e informativo · `argumentativo` Texto argumentativo (columna, ensayo) · `discontinuo` Textos discontinuos: caricatura, infografía, afiche, tabla
- **lengua · Lengua y cohesión**: `conectores_puntuacion` Conectores y puntuación · `cohesion_coherencia` Cohesión y coherencia (orden de párrafos, repetición) · `figuras_retoricas` Figuras retóricas y lenguaje figurado

### 1.3 Sociales y Ciudadanas (`sociales_ciudadanas`) — 6 temas, 22 subtemas

- **historia_colombia · Historia de Colombia**: `conquista_colonia` Conquista y colonia · `independencia_siglo_xix` Independencia y siglo XIX · `siglo_xx` Siglo XX: Violencia, Frente Nacional, apertura · `conflicto_y_paz` Conflicto armado, acuerdos de paz y memoria
- **historia_universal · Historia universal**: `revoluciones` Revoluciones (industrial, francesa, americanas) · `guerras_mundiales` Guerras mundiales y entreguerras · `guerra_fria` Guerra fría y descolonización · `globalizacion` Globalización y mundo actual
- **geografia · Espacio, territorio y ambiente**: `territorio_region` Territorio, región y fronteras · `poblacion_migracion` Población, ciudad y migración · `ambiente_recursos` Ambiente, recursos y riesgo · `mapas_escalas` Lectura de mapas, planos y escalas
- **estado_constitucion · Estado y Constitución**: `constitucion_1991` Constitución de 1991 y principios del Estado · `derechos_mecanismos` Derechos y mecanismos de protección y participación (tutela, acción popular, voto, referendo) · `ramas_poder` Ramas del poder y organismos de control · `organizacion_territorial` Organización territorial (nación, departamento, municipio)
- **economia_sociedad · Economía y sociedad**: `sistemas_economicos` Sistemas y modelos económicos · `mercado_estado` Mercado, Estado, impuestos y presupuesto · `desigualdad_trabajo` Desigualdad, pobreza y trabajo
- **ciudadania · Competencias ciudadanas**: `multiperspectividad` Multiperspectividad (distinguir posturas) · `pensamiento_sistemico` Pensamiento sistémico (causas y actores) · `convivencia_conflicto` Convivencia, conflicto y resolución pacífica

### 1.4 Ciencias Naturales (`ciencias_naturales`) — 4 temas, 24 subtemas

- **biologia · Biología**: `celula` Célula y procesos celulares · `genetica` Genética y herencia · `evolucion` Evolución y biodiversidad · `ecologia` Ecología, ecosistemas y ciclos · `homeostasis_sistemas` Homeostasis y sistemas del cuerpo · `reproduccion_desarrollo` Reproducción y desarrollo
- **quimica · Química**: `materia_mezclas` Materia, mezclas y separación · `atomo_tabla` Estructura atómica y tabla periódica · `enlace` Enlace químico y compuestos · `reacciones_estequiometria` Reacciones químicas y estequiometría · `soluciones` Soluciones y concentración · `gases` Gases · `acidos_bases` Ácidos, bases y pH
- **fisica · Física**: `cinematica` Movimiento: posición, velocidad, aceleración · `fuerzas_newton` Fuerzas y leyes de Newton · `energia_trabajo` Energía, trabajo y potencia · `ondas_sonido_luz` Ondas, sonido y luz · `electricidad_circuitos` Electricidad y circuitos · `fluidos_presion` Fluidos y presión · `calor_termodinamica` Calor y termodinámica
- **cts · Ciencia, tecnología y sociedad**: `metodo_experimentos` Diseño de experimentos y análisis de resultados · `ambiente_sostenibilidad` Ambiente y sostenibilidad · `salud_tecnologia` Salud, alimentación y tecnología · `ciencia_y_decisiones` Uso de la ciencia en decisiones públicas

### 1.5 Inglés (`ingles`) — 4 temas, 15 subtemas

- **vocabulario · Vocabulario**: `definiciones` Relacionar palabras y descripciones (parte 1) · `avisos_letreros` Avisos y letreros (parte 2) · `lexico_en_contexto` Léxico en contexto (parte 7)
- **gramatica · Gramática**: `tiempos_verbales` Tiempos verbales · `preposiciones_articulos` Preposiciones y artículos · `conectores_ing` Conectores y pronombres · `comparativos_condicionales` Comparativos, modales y condicionales (parte 4)
- **lectura_ing · Lectura**: `lectura_literal_ing` Lectura literal (parte 5) · `lectura_inferencial_ing` Lectura inferencial (parte 6) · `proposito_texto_ing` Propósito y tipo de texto
- **comunicacion · Comunicación**: `conversaciones` Conversaciones cortas (parte 3) · `funciones_comunicativas` Funciones: pedir, ofrecer, sugerir · `cortesia_registro` Cortesía y registro

En Inglés el `componente` actual (parte 1 a 7) se conserva: es la estructura real del examen; los subtemas dicen qué se evalúa dentro de cada parte.

## 2. Modelo de datos

### 2.1 Decisión: la taxonomía vive en un archivo, no solo en la base

Igual que hoy con `content/taxonomia.json` y `content/carreras.json`: la lista de temas y subtemas va en **`content/temas.json`** (versionado en git, se revisa en un diff) y se siembra en la base local y en la nube. Razones: funciona sin internet, cualquier cambio queda en el historial de git, y el docente lo puede editar como texto si prefiere. Las **fichas de glosario** y las **preguntas creadas en la app** sí se guardan en la base y se sincronizan, como ya pasa con las preguntas editadas.

### 2.2 Estructura de `content/temas.json`

```json
{
  "temas": [
    { "id": "algebra", "prueba": "matematicas", "nombre": "Álgebra y funciones", "orden": 2, "componente": "algebra_calculo",
      "subtemas": [
        { "id": "ecuaciones_lineales", "nombre": "Ecuaciones lineales y despeje de fórmulas", "orden": 4,
          "descripcion_corta": "Resolver y plantear ecuaciones de primer grado." }
      ] }
  ]
}
```

Los ids de subtema son únicos en toda la app (no solo dentro de su tema), para que `subtema_id` baste para saber tema y área por herencia.

### 2.3 Tablas (Supabase, migración `011-temas.sql`)

```sql
create table temas (
  id text primary key, prueba text not null, nombre text not null, orden int,
  componente text, descripcion text, estado text default 'activo'
);
create table subtemas (
  id text primary key, tema_id text not null references temas(id),
  nombre text not null, orden int, descripcion_corta text, estado text default 'activo'
);
alter table preguntas add column subtema_id text references subtemas(id);
-- "sin clasificar" = subtema_id is null. No se añade un estado aparte: así no puede
-- haber una pregunta con estado 'clasificada' y subtema vacío.
create index preguntas_subtema on preguntas (subtema_id);

create table fichas (            -- glosario: una por tema y una por subtema
  id text primary key,           -- igual al id del tema o del subtema
  nivel text check (nivel in ('tema','subtema')),
  que_es text, para_que text, formulas jsonb, ejemplo jsonb, errores_comunes jsonb,
  estado text default 'borrador' check (estado in ('borrador','publicada')),
  editada_por uuid, actualizado timestamptz default now()
);
alter table intentos add column subtema_id text, add column tema_id text;
-- Se copian de la pregunta al registrar el intento (igual que hoy competencia y
-- componente), para que el mapa de calor se calcule sin unir tablas.
```

RLS: `temas`, `subtemas` y `fichas` se leen por cualquier usuario autenticado y se escriben solo por docente o admin (mismas funciones `es_docente()` / `es_admin()` que ya existen). `preguntas` conserva sus políticas.

### 2.4 Pregunta (campos que pide el docente y dónde están ya)

| Pedido | Campo existente | Cambio |
|---|---|---|
| Enunciado | `enunciado` | ninguno |
| Contexto o texto base | `contexto` (Markdown) y `estimulo` (tabla, gráfico, imagen) | ninguno |
| 4 opciones | `opciones[]` con `clave`, `texto`, `correcta` | ninguno |
| Por qué es correcta | `opciones[correcta].explicacion` y `explicacion` general | ninguno |
| Por qué fallan las otras | `opciones[].explicacion` + `tipo_error` + `razon_frecuente` | ninguno |
| Dificultad | `dificultad` 1-3 | se muestra como baja / media / alta |
| Competencia ICFES | `competencia` (M1, M2, M3…) | ninguno |
| Subtema obligatorio | — | **nuevo `subtema_id`** (obligatorio para pasar a `aprobada`; opcional en `borrador`) |
| Etiquetas adicionales | `etiquetas[]` (ya existe, se usa para `texto:LC-T01`) | se permite `tema:<subtema_id>` para preguntas que cruzan temas; cuentan en la práctica del segundo tema con menor prioridad |
| Texto libre anterior | `tema`, `subtema` | se conservan como `tema_texto` de referencia (no se usan para filtrar) |

### 2.5 Base local (Dexie v4)

```js
db.version(4).stores({
  preguntas: 'id, prueba, competencia, habilidad, componente, dificultad, estado, origen, subtema_id, *etiquetas',
  intentos:  'uid, estudiante_id, pregunta_id, fecha, sesion_id, sincronizado, subtema_id, [estudiante_id+pregunta_id], [estudiante_id+fecha], [estudiante_id+subtema_id]',
  temas: 'id, prueba', subtemas: 'id, tema_id', fichas: 'id, nivel, estado',
})
```

Dexie aplica la versión nueva sin borrar datos; los intentos anteriores sin `subtema_id` se completan al calcular el seguimiento uniendo con la pregunta (una sola vez, en memoria).

## 3. Migración de las preguntas existentes

Script `scripts/clasificar-banco.mjs`, en tres pasos:

1. **Reglas por texto**: un mapa `tema/subtema texto → subtema_id` para los nombres que ya usa el banco (por ejemplo "Funciones lineales" → `funcion_lineal`, "Medidas de tendencia central" → `tendencia_central`, "Razones trigonométricas" → `razones_trigonometricas`). Probé reglas preliminares sobre los 120 nombres de tema que hay en Matemáticas: las 160 preguntas caen en algún subtema. Las asignaciones dudosas (una palabra clave suelta, por ejemplo "rango") el script las marca como `revisar` para que el docente las confirme desde el panel. En las otras áreas la cobertura será parecida porque el banco ya trae `componente` y un tema en texto.
2. **Lo que no cae en ninguna regla queda `subtema_id: null`** ("sin clasificar") y el script imprime la lista con id, tema texto y enunciado corto.
3. **Panel del docente → Banco → filtro "Sin clasificar"**: una lista con el enunciado y un selector área → tema → subtema; al asignar, la pregunta queda guardada con `editada_local` y se sincroniza, como hoy. Mientras una pregunta no tenga subtema sigue saliendo en los simulacros y la práctica mixta (no se pierde nada), pero no sale en la práctica por tema.

El script escribe `subtema_id` directamente en `content/banco/*.json` (para que quede en git) y `npm run validar-banco` pasa a exigir que toda pregunta `aprobada` tenga un `subtema_id` existente.

## 4. Glosario (fichas)

Una ficha por **tema** (visión general) y una por **subtema** (la que se lee antes de practicar). Campos: `que_es`, `para_que` (dónde aparece en la prueba, con la competencia típica), `formulas` (lista de reglas), `ejemplo` (`enunciado` + `pasos[]` + `respuesta`), `errores_comunes` (lista; cada error puede enlazar un `tipo_error` de la taxonomía, que ya se usa para diagnosticar los distractores). Se escriben en `content/fichas/<prueba>.json` y se siembran; el docente las edita desde el panel y la copia editada manda sobre la semilla (mismo mecanismo que las preguntas). Al pie de cada ficha: botón **Practicar este subtema**. Las fichas se entregan en estado `borrador` para que el docente las apruebe una a una; el estudiante solo ve las `publicadas` (si un subtema no tiene ficha publicada, el botón de practicar sigue disponible).

## 5. Práctica por tema (pantallas del estudiante)

- **Explorar** (`#/temas`): área → tema → subtema. En cada nivel: preguntas disponibles (aprobadas y no vistas por ese estudiante entre paréntesis), porcentaje de acierto propio y un punto de color. Selección múltiple: varias casillas de subtema o de tema completo.
- **Armar sesión**: dificultad (todas, baja, media, alta), tamaño (5 o 10). Reglas de selección: primero preguntas no vistas de los subtemas elegidos, repartidas en partes iguales; si no alcanzan, se completan con vistas hace más tiempo (ya lo hace `elegirPreguntas`; solo se le añade el reparto por subtema). Las preguntas con etiqueta `tema:<subtema>` entran al final.
- **Ronda**: reutiliza `Practica.jsx` (ya registra intentos, explicación por pregunta y refuerzo). Se añade el **barajado de opciones**: al mostrar cada pregunta se genera una permutación con semilla y se guarda en el intento (`orden_opciones: ["C","A","D","B"]`), así la clave original de la correcta se conserva y el informe puede reconstruir qué vio el estudiante. Las partes 1 a 4 de Inglés, donde las opciones son una lista fija, llevan `opciones_fijas: true` y no se barajan.
- **Resultado**: pregunta por pregunta con la explicación (ya existe) y, al final, acierto por subtema de la sesión con botón "repetir los que fallé" y "otro bloque".

## 6. Seguimiento por tema

- **Mi avance** gana una pestaña **Temas**: por área, barras por tema; al abrir un tema, sus subtemas con acierto, intentos y fecha del último. Semáforo: verde ≥ 75 %, amarillo 50-74 %, rojo < 50 %, gris sin datos (mínimo 3 intentos para colorear; con menos se muestra "pocos datos").
- **Mapa de calor**: una cuadrícula área × tema (y tema × subtema al abrir) con ese color.
- **Recomendación**: los 3 subtemas con peor acierto (mínimo 3 intentos) y con preguntas disponibles, cada uno con botón "practicar". Se calcula con la misma función para que coincida con el mapa.
- **Repasar mis errores**: la pantalla Mis errores (ya existe) gana el filtro por tema y subtema.
- **Docente → Grupo → Temas**: el mismo mapa agregado por curso (promedio de acierto por tema y cuántos estudiantes lo han practicado), con el detalle por estudiante al tocar una celda. Se calcula con `intentosDeGrupo`, que ya existe.

## 7. Reglas de contenido (cómo se hacen cumplir)

- Reparto de letras: `npm run validar-banco` ya rechaza más de tres correctas seguidas iguales y desbalance por archivo; `scripts/balancear-banco.mjs` ya reordena. Con el barajado en pantalla la letra del archivo deja de importar para el estudiante, pero se mantiene el reparto para los PDF impresos.
- Distractores plausibles: la regla ya está en `content/ESQUEMA-PREGUNTA.md` (cada distractor con `tipo_error` y `razon_frecuente`); el validador exigirá además que ningún distractor tenga `tipo_error: "distractor"` en más de una opción por pregunta.
- Explicaciones sin letras sueltas ("la B"): ya es regla del esquema; el validador la revisará con una expresión regular para que el barajado no deje explicaciones incoherentes.

## 8. API para la página del curso

Función de servidor en Vercel, solo lectura, con clave anónima de Supabase y filtro `estado = aprobada`:

```
GET /api/temas                       → árbol área → tema → subtema con conteo de preguntas
GET /api/preguntas?subtema=ecuaciones_lineales&dificultad=2&n=10
GET /api/preguntas?tema=algebra&n=10
GET /api/preguntas?ids=MAT-001,MAT-014
```

Respuesta: JSON con las preguntas **sin** `correcta` ni explicaciones por defecto (para incrustar en una página sin regalar la respuesta). Con la cabecera `Authorization: Bearer <API_PREGUNTAS_TOKEN>` (variable de entorno en Vercel) devuelve también la respuesta y las explicaciones. Cabeceras CORS abiertas para GET y caché de 10 minutos. Alternativa sin código: la REST de Supabase ya permite `GET /rest/v1/preguntas?subtema_id=eq.…`, pero expondría la respuesta correcta a cualquiera con la clave anónima; por eso se propone la función intermedia.

## 9. Lo que necesito que decidas

1. **Taxonomía de Matemáticas**: ¿apruebas los 10 subtemas marcados *añadido* y la decisión de dejar las competencias como eje cruzado?
2. **Otras áreas**: ¿las taxonomías de Lectura, Sociales, Ciencias e Inglés te sirven así, o prefieres que las revise un docente de cada área antes de poblarlas?
3. **Fichas**: ¿las entrego todas en borrador para tu aprobación (propuesta) o solo las de Matemáticas en borrador y las demás vacías?
4. **API**: ¿tu página del curso necesita las respuestas (modo con token) o solo las preguntas?
5. **Tamaño del banco**: con 160 preguntas de Matemáticas y 40 subtemas quedan 4 por subtema en promedio y varios con 0 o 1. La práctica por tema funcionará, pero "no repetir hasta agotar" se agotará rápido. ¿Priorizo después escribir preguntas nuevas para los subtemas vacíos (te mostraría primero cuáles)?

## 10. Orden de construcción propuesto (cada paso con commit y pruebas)

> Estado (7-dic-2026): los 7 pasos están hechos en `lanzamiento-edu`. Lo que queda es contenido (fichas de las otras áreas, preguntas para subtemas vacíos, confirmar «por revisar») y correr la migración 011 antes de publicar. Detalle en `CONTINUAR.md`.

1. `content/temas.json` + siembra en Dexie y SQL 011 + validador.
2. Script de clasificación y vista "Sin clasificar" en el panel del docente.
3. Barajado de opciones con trazabilidad.
4. Explorar por temas, armar sesión y resultado por subtema.
5. Seguimiento: pestaña Temas, mapa de calor, recomendación, filtro en Mis errores, vista del curso.
6. Fichas: contenido de Matemáticas en borrador + editor en el panel.
7. API `/api/temas` y `/api/preguntas`.
