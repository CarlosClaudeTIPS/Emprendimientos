# Cómo continuar este proyecto desde cualquier PC

Fuente de verdad: la carpeta `saber11-prep/` del repo **https://github.com/CarlosClaudeTIPS/Emprendimientos**, rama `main` (única). Vercel publica `main` automáticamente y la app queda en `/icfes/` del sitio. El repo antiguo `saber11-prep` y `saber11-prep.vercel.app` ya no se actualizan.

## Arrancar en el otro PC

Nada depende de un PC anterior ni de una sesión de Claude concreta: todo lo necesario está en este repositorio. Solo se requiere tener instalados Git y Node.js LTS.

```powershell
git clone https://github.com/CarlosClaudeTIPS/saber11-prep.git Saber11
cd Saber11
npm install
npm run dev -- --port 5180      # app en http://localhost:5180 (modo local, datos en el navegador)
npm run demo                    # igual, con usuarios demo (admin/docente/est1…, PIN 1234) en el puerto 5181
```

Para la nube real, copia `.env.example` a `.env.local` con `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY` (ver `INSTALAR-EN-OTRO-PC.md`). Si quieres entrar directo como un usuario local en desarrollo: `VITE_AUTOLOGIN=admin:1234`.

## Novedades (21-oct-2026)

- **Pruebas por tiempo** (`src/lib/tiempo.js`, `crearPruebaPorTiempo` en `src/lib/pruebas.js`): el docente o el admin
  elige solo el tiempo, de 30 en 30 minutos hasta 4 h 30, y la prueba se arma sola con el ritmo real del examen
  (540 min ÷ 254 preguntas ≈ 2,1 min por pregunta) repartida entre las cinco pruebas con la proporción del Saber 11.
  Se asigna desde Grupo → Asignaciones → «Por tiempo»; el estudiante la abre desde su inicio. No necesita migración.
- **Clases por Google Meet** (`src/components/docente/Clases.jsx`, tabla `clases`): Grupo → pestaña «Clases» →
  «Crear enlace en Google Meet» (abre meet.google.com/new) → «Programar clase» con fecha, duración, enlace y nota.
  El estudiante ve «Próxima clase» en su inicio con el botón «Entrar a la clase». **Requiere ejecutar
  `supabase/migracion-009-clases.sql` en el SQL Editor de Supabase**; sin ella, en modo nube las clases no se sincronizan.

## Qué hay (13-oct-2026)

- **App:** modo carrera (el estudiante elige hasta 3 carreras y la app prioriza materias), banco con letras repartidas, sincronización robusta (un cambio fallido no bloquea la cola; el estado muestra errores en rojo), recarga automática al publicar versión nueva (PWA).
- **Plan de acceso por grupo** (`src/lib/acceso.js`): `completo` (todo el banco) o `mensual` (lotes de 100 por asignatura al mes (500 en total), acumulados desde `plan_inicio`; determinista, sin guardar nada). Se configura en Grupo → Resumen → Plan de acceso. Requiere `supabase/migracion-004-planes.sql` en la nube.
- **Informes de mejoramiento** (`src/lib/informes.js`, pantalla `src/components/Informe.jsx`, ruta `#/informe`): individual (desde el detalle del estudiante o "Mi informe" para el estudiante) y de grupo (botón en el grupo). Puntajes estimados 0-100 por prueba y global 0-500 (ponderación 3-3-3-3-1), niveles de desempeño, percentil nacional (distribución real de `content/referencia-nacional.json`, datos abiertos ICFES 2022, regenerable con `node scripts/referencia-nacional.mjs [periodo]`) y percentil local, aprendizajes por mejorar y fortalezas por afirmación, evolución por simulacro, base seleccionable (toda la práctica, 30 días o una prueba), PDF (imprimir) y CSV.
- **Nube:** migraciones aplicadas hasta `supabase/migracion-003-carreras.sql`; la 004 (planes) hay que ejecutarla en el SQL Editor.
- **Banco:** 995 preguntas aprobadas en `content/banco/` (500 originales + 420 nuevas + 75 oficiales del ICFES explicadas). Convención: `<prueba>-N.json` para lotes propios, `<prueba>-oficial-N.json` para preguntas liberadas del ICFES.
- **Importados pendientes** (`content/importados/`, no se cargan en la app): ~310 preguntas oficiales del ICFES (Matemáticas 2026 y 2021, Inglés 2024 y 2021, cuadernillos 2021 de Sociales, Lectura y Ciencias, guías 2017) que faltan por clasificar y explicar.

## Rendimiento (14-oct-2026)

Auditoría y resultados en `docs/18-auditoria-icfes.md`. El banco ya NO va en el paquete inicial: cada archivo de `content/banco/` es un trozo que se descarga bajo demanda y se vuelca a IndexedDB en segundo plano (`src/lib/banco.js`, `vite.config.js` calcula la huella `__BANCO_VERSION__` y el conteo `__BANCO_CONTEO__`). JS inicial: 612 KB (181 KB gzip); LCP en 4G lento 2,1 s (antes 11,4 s). Guión de medición: `scratchpad/perf.mjs` (Playwright + CDP) — reproducible con `npx vite preview` y un script similar.

## Mi curso ↔ práctica Saber 11 (30-dic-2026)

Al terminar cualquier práctica (mini-prueba, simulacro, prueba por tiempo), el estudiante que pertenece a un grupo
la registra automáticamente como bloque ICFES de **Mi curso** (`src/curso/lib/puente-icfes.js`, llamado desde la
pantalla de resultados en `SesionPrueba.jsx`). La regla del punto la aplica el servidor (RPC `curso.terminar_bloque`,
ya existente): 5 preguntas o más, 70 % o más de aciertos y el tope semanal `tope_icfes_semanal` del curso. La
pantalla de resultados muestra una tarjeta con el desenlace (punto ganado, tope alcanzado, sin punto o error).
Cada sesión se envía una sola vez (lista `micurso.practicas_enviadas` en localStorage; si falla la red se reintenta
al volver a abrir los resultados). No requiere migración en Supabase. Pruebas: `src/curso/lib/puente-icfes.test.js`.

## Comandos de calidad del banco

```bash
npm run validar-banco     # esquema, taxonomía, referencias, reparto de letras (falla si algo está mal)
npm run revisar-banco     # heurísticas de calidad por archivo (correcta más larga, letras sueltas, pasos…)
npm run balancear-banco   # reparte la letra correcta cuando es seguro (añade --aplicar para escribir)
```

## Para seguir ampliando el banco

1. Generación de preguntas nuevas: sigue `docs/14-brief-generacion-banco.md` (esquema, reglas, cobertura, flujo por archivo). Ids siguientes: `LC-201`, `MAT-201`, `SOC-201`, `CIE-201`, `ING-201`. Pendiente de la última ronda: `LC-181…200`, `MAT-161…200`, `SOC-181…200`.
2. Material oficial del ICFES: inventario y flujo en `docs/15-fuentes-icfes.md`; importadores en `scripts/importar-icfes*.mjs`. Las preguntas importadas se completan (competencia, explicaciones, siete pasos) y pasan a `content/banco/<prueba>-oficial-N.json` con estado `aprobada`; las que dependen de un gráfico no reconstruible quedan pendientes con etiqueta `sin_estimulo`.
3. Auditoría: en la app (docente → Banco) se filtra por etiquetas `revisar_docente`, `afirmacion_por_verificar`, `revisar_estimulo`, `revisar_clave`; con datos reales, el panel del docente muestra estadísticas por pregunta.

## Pendientes conocidos

- Verificar actividad real de los estudiantes en Supabase (consulta SQL en el historial del proyecto; o token de administración para revisarlo desde Claude).
- Propuestas de auditoría: resolución a ciegas de cada pregunta por un revisor independiente; botón "Reportar esta pregunta" en la práctica.
- Reducir la pista "la correcta es la opción más larga" en los archivos originales (1-6) de Sociales y Ciencias.

Para retomar con Claude en el otro PC basta con abrir la carpeta del repo y pedir: "continúa el banco según CONTINUAR.md".

## Sistema inteligente de acompañamiento (hecho el 14-oct-2026)

Auditoría, plan e informe final en `docs/16-acompanamiento.md`. Resumen de lo que ya está en producción:
- "¿Por qué me equivoqué?" con consejo por razón, "Explícame desde cero" (lecciones sin conexión) y pregunta de verificación NUEVA (`modo: 'verificacion'`).
- Perfil inicial al terminar el diagnóstico (`src/lib/diagnostico.js`).
- Aprendizaje real y constancia en Mi progreso e Informe (`src/lib/aprendizaje.js`).
- "Mi ruta para mejorar": `src/lib/ruta.js` + `src/components/estudiante/RutaMejorar.jsx`; tarjeta "Hoy en mi ruta" en Inicio.
- Guía: sección "Mente y tiempo".
- Pruebas: `tests/acompanamiento.test.js`. Migración opcional: `supabase/migracion-005-ruta.sql`.

Pendientes de ese sistema: notificaciones (falta decidir canal), vista de ruta/aprendizaje en el panel docente. **Decisión: la app no usa inteligencia artificial en ningún componente**; el tutor son las lecciones escritas en `content/lecciones.json`.

## «Mi futuro»: orientación vocacional y proyecto de vida (Etapa 1 hecha el 14-oct-2026)

Auditoría, plan e informe en `docs/17-mi-futuro.md`. Ruta `#/futuro`; lógica en `src/lib/futuro.js`; contenido en `content/futuro/*.json` (fuentes con fecha de verificación: revisarlas cada semestre); pruebas en `tests/futuro.test.js`. Migración opcional `supabase/migracion-006-futuro.sql`. Etapa 2 pendiente: catálogo de programas por ciudad, métricas antes/después. Sin asistente con IA (decisión del proyecto).

Otros pendientes: correr `supabase/migracion-005-ruta.sql`, `migracion-006-futuro.sql` y `migracion-007-intentos-docente.sql` (reenvío de intentos registrados por el docente) (opcional, para que la ruta siga al estudiante entre dispositivos); guía ICFES solo tiene Antioquia y Eje Cafetero (faltan Bogotá, Caribe, Pacífico/sur, Oriente/Llanos; enlaces de `content/guia/*.json` aún sin verificar uno a uno); la migración `supabase/migracion-004-planes.sql` debe correrla Carlos en el SQL Editor de Supabase.

## Roles, revisor y portal (hecho el 15-oct-2026)

- **Roles** (`src/lib/roles.js`): `estudiante`, `docente`, `admin` (el jefe / super admin de la app ICFES) y
  **`revisor`** (admin de solo lectura: ve todos los grupos, estudiantes, estadísticas, banco y biblioteca,
  sin botones de crear/editar/aprobar/borrar). En la nube lo garantizan las políticas RLS de
  `supabase/migracion-008-revisor.sql` (solo `for select`). Para dar revisor a alguien: Administración →
  Usuarios → «Nuevo docente / admin / revisor» (modo local) o, en Supabase, invitar el correo y
  `update perfiles set rol='revisor' where id='<uuid>'`. Usuario demo local: `revisor` / 1234.
- **Banco → vista corrida**: botón de lista en el encabezado del Banco; muestra todas las preguntas seguidas
  y numeradas (1, 2, 3…) con la correcta en verde, casilla «Con explicaciones», «Imprimir», por tandas de 100.
- **Gráficos de las preguntas** (`src/components/Estimulo.jsx`): halo en los números, título del eje en su
  banda, ancho real del contenedor (no se encogen en celular), leyenda numerada para rótulos largos,
  decimales con coma. Prueba `tests/estimulo.test.js` revisa que todo gráfico del banco tenga números válidos.
- **Logo → inicio** y **franja del portal** (`src/components/BarraPortal.jsx`, `src/lib/portal.js`): en la
  portada y el inicio se ven las secciones del portal (hoy ICFES · Apoyo docente · Tienda).
- **Portal unido en el mismo sitio**: el repo `Emprendimientos` arma todo con `npm run build` (`build-sitio.mjs`):
  la portada y la barra común (`portal/site/`) en `/`, esta app en `/icfes/`, `apoyo-docente/` en `/docentes/`
  y `tienda/` en `/tienda/`. Marca y textos: `portal/site/shared/portal.config.js`. La app enlaza a `/docentes/`
  y `/tienda/` desde `src/lib/portal.js`.
- **Panel de la tienda = herramienta privada**: `tienda/admin.html` vive en el repo pero `portal/build.mjs` no lo
  publica. Se abre en el computador (`cd tienda && python -m http.server 8080` → http://localhost:8080/admin.html).
  Al terminar, descargar `catalogo.json` y `config.json` desde el panel, reemplazarlos en `tienda/data/` y publicar.
- **Visitas**: etiqueta de Vercel Analytics en todas las páginas; activar en Vercel → proyecto → Analytics.
- **Actualización de versión**: además de recargar al activarse un service worker nuevo, la app busca
  versión nueva al volver a la pestaña y cada 30 min (`src/main.jsx`). Si alguien ve la versión vieja:
  cerrar la pestaña y abrir de nuevo.

### Super admin en las TRES páginas (pendiente, decisión de arquitectura)
Hoy solo la app ICFES tiene cuentas (Supabase Auth). «Apoyo docente» y «Tienda» son sitios estáticos sin
inicio de sesión (la tienda tiene un `admin.html` que genera archivos, no cuentas). Para un único super
admin y revisores en las tres:
1. Un solo proyecto Supabase para el portal, tabla `perfiles` con `rol` (`admin`, `revisor`, `docente`, …).
2. Cada sección carga la misma sesión (misma `VITE_SUPABASE_URL`/anon key) y muestra su panel según el rol.
3. Para docentes/tienda hay que crear primero lo que se administraría (pedidos, catálogo editable,
   plantillas por docente); hoy no existe en servidor, solo en el navegador.
Estimación: una etapa propia (portal con login + 2 paneles). Mientras tanto, el admin de ICFES ya es el
jefe de esa app y el revisor es la cuenta «solo mirar».

- **Cambio de PIN de un estudiante** (`api/pin.js` + `cambiarPinEstudiante` en `src/lib/sesion.js`): en la nube
  el PIN es la contraseña de Supabase Auth, así que la cambia una función de servidor con la clave de servicio.
  Requiere en Vercel → proyecto → Settings → Environment Variables la variable `SUPABASE_SERVICE_ROLE_KEY`
  (Supabase → Project Settings → API → service_role). Sin ella el botón avisa que falta.
- **Tienda**: Carlos no edita el panel; dice qué cambiar y se edita `tienda/data/catalogo.json`
  (productos) y `config.json` (WhatsApp, textos) desde aquí, y se publica.

- **Registro con grupo solicitado** (`supabase/migracion-009-grupo-solicitado.sql`): al registrarse, el estudiante elige el grupo al
  que pide unirse; en Grupos → Solicitudes aparece «Pidió unirse a…» y el grupo ya viene preseleccionado. Sin la migración, la
  app funciona igual pero sin la lista de grupos en el registro.

Migraciones pendientes de correr en Supabase (SQL Editor, en orden): 004, 005, 006, 007, **008** y **009**.

## Exámenes de admisión propios: Universidad Nacional y UdeA (hecho el 21-oct-2026)

Ver `docs/19-examenes-propios.md`. Resumen: pantalla «Exámenes de admisión» (`#/admision`) con la ruta
Universidad Nacional (prioridad), la ruta UdeA y fichas de otras instituciones; diagnóstico, práctica por
componente y subhabilidad, simulacro completo con pausas, por bloques, ritmo, repaso de errores, puntaje
estimado Nivytek (Rasch), fechas desde la guía, doble ruta en el plan semanal (reparto configurable por
grupo), filtro por ruta en el panel del docente y conteo por subhabilidad en el Banco. Banco inicial:
414 preguntas en **borrador** (64 + 10 importadas, 200 figuras generadas por código, 140 originales).
Nada está aprobado: aprobar desde Banco → filtro por componente. Regenerar figuras:
`node scripts/generar-figuras.mjs 20`. Importar formato corto: `node scripts/importar-examen.mjs archivo.json`.
Pendientes: convocatorias 2027-2, subtipos con imágenes licenciadas, dificultad empírica en el panel.

## Navegación en 5 pestañas, «Mi camino» y guía de carreras (hecho el 28-oct-2026)

- Pestañas del estudiante: Inicio · Practicar · Mi avance · Mi camino · Guía (`src/components/Layout.jsx`; hubs en
  `estudiante/Practicar.jsx`, `Avance.jsx`, `Camino.jsx`; bloqueo en orden en `src/lib/camino.js` y `App.jsx`).
  Orden: Mi futuro → Mi carrera → Mi ruta → Exámenes de admisión.
- Guía: pestañas «¿Qué puedes estudiar?» (content/futuro/formacion.json) y «Carreras y trabajo»
  (`content/guia/carreras-trabajo.json`, 46 carreras). Cifras calculadas con las bases oficiales del OLE
  (Base IBC 2023) y del SNIES (graduados 2022): % con empleo formal como dependientes al año de graduarse
  (no cuenta independientes; por eso es menor que la tasa oficial del OLE, que se muestra aparte cuando el
  informe la trae) y rango mediano de salario en SMMLV de 2023 convertido a pesos. Pendientes marcados en el
  archivo: policia_militar, aviacion, gastronomia, tecnologia_tic; auxilio de transporte 2026 sin verificar
  en fuente oficial. Para la tasa oficial por programa (con independientes) habría que consultar el tablero
  bi.mineducacion.gov.co, que esta sesión no pudo abrir.
- **Candados hasta el cuestionario**: Practicar, pruebas, materias, refuerzo, errores y Mi avance se abren al terminar el
  cuestionario de Mi futuro (`RUTAS_CERRADAS_SIN_CUESTIONARIO` en `src/lib/camino.js`). Inicio y Guía quedan abiertos.
  Una prueba **asignada por el docente** (con `asignacion_id`) se abre siempre, aunque el estudiante no haya hecho el camino:
  así se habilita un simulacro para todo el colegio con fecha límite. «Ver como estudiante» tiene dos modos: **Real**
  (con los mismos candados) y **Completa** (todo abierto), en la franja amarilla.

## Banco por temas, mezcla de opciones, glosario y API (hecho el 7-dic-2026, rama `lanzamiento-edu`)

- **Taxonomía**: `content/temas.json` (24 temas, 118 subtemas, ids estables) y `src/lib/temas.js`. Las competencias ICFES siguen siendo el otro eje: toda pantalla por tema permite filtrar por competencia y el mapa tiene el cruce tema × competencia.
- **Clasificación**: `node scripts/clasificar-banco.mjs --escribir` (reglas por texto y competencia; `--forzar` reclasifica). `npm run validar-banco` exige subtema válido en las aprobadas y avisa (`--avisos`) de explicaciones que nombran letras. Panel Banco → filtros «Sin clasificar» / «Por revisar» y selector tema → subtema en cada tarjeta.
- **Mezcla de opciones**: `src/lib/presentar.js`. En práctica el orden cambia cada vez; en simulacros es estable por sesión + pregunta (`semillaDe`). El intento guarda `opcion` (clave original) y `orden_opciones`; Mis errores, Historial y resultados reconstruyen lo que vio el estudiante. No se mezclan: Inglés partes 1-4, `dos_afirmaciones`, «todas las anteriores», `opciones_fijas` ni `opciones_fijas`. Las explicaciones que nombran letras («la opción B») se reletrean según el orden mostrado (`reletrear`), así que también se mezclan; el validador solo las avisa como estilo.
- **Práctica por tema**: `#/temas` (`Temas.jsx`), sesión por `subtemas=` en `Practica.jsx` con `elegirPorSubtemas` (reparto equitativo, primero no vistas), resultado por subtema. Entrada en Practicar → «Por tema».
- **Seguimiento**: `src/lib/avance-temas.js` (una sola función para todos: semáforo verde ≥ 75, amarillo 50-74, rojo < 50, mínimo 3 intentos) y `components/MapaTemas.jsx`: Mi avance → Temas; Mis errores filtra por tema; Docente → Grupo → Temas (curso) y detalle del estudiante.
- **Glosario**: `content/fichas/*.json` (142 fichas en borrador: todas las áreas, una por tema y por subtema), `src/lib/fichas.js`, pantalla `#/ficha?id=`, editor en Banco → Fichas. El estudiante solo ve las publicadas.
- **Base**: Dexie v4 y `supabase/migracion-011-temas.sql` (columnas `subtema_id`, `tema_id`, `orden_opciones`; tabla `fichas`). **Antes de publicar en producción hay que correr la migración 011**: si no, los intentos nuevos fallan al subir porque llevan columnas que la nube no tiene.
- **API de solo lectura** (`api/temas.js`, `api/preguntas.js`, reexportadas en la raíz; `vercel.json` incluye `content/**`): `GET /api/temas` (árbol con conteos), `GET /api/preguntas?subtema=a,b&dificultad=2&n=10&semilla=7`, `?tema=algebra`, `?prueba=…&competencia=…`, `?ids=…`. Sin cabecera devuelve las preguntas sin respuesta ni explicaciones; con `Authorization: Bearer <API_PREGUNTAS_TOKEN>` (variable en Vercel, aún sin definir) las devuelve completas. CORS abierto para GET, caché 10 min. Lee los JSON del despliegue y encima las preguntas editadas en la nube.
- **Sincronización sin migración 011**: si la nube aún no tiene las columnas de temas, el intento se sube sin ellas (no se pierde; el detalle por tema se recalcula desde la pregunta). Aun así, hay que correr la migración 011 antes de publicar para que `fichas` exista en la nube.
- Preguntas nuevas (7-dic-2026): 62 preguntas en `matematicas-10.json`, `lectura_critica-11.json`, `sociales_ciudadanas-11.json` e `ingles-12.json` para los 26 subtemas que tenían menos de 3; ahora todos los subtemas tienen al menos 3 (los de tipo de texto en Lectura se cubren con etiquetas `tema:`). Falta la revisión del docente antes de publicar a estudiantes (están `aprobada` como el resto del banco de estilo).
- Administración → Usuarios (30-dic-2026): lista nueva en `src/components/admin/Usuarios.jsx`: contadores, búsqueda, solicitudes para aprobar ahí mismo, estudiantes por curso con barra de acierto, respuestas, última actividad y puntos de Mi camino (tocar abre el detalle), equipo aparte y rechazados plegados al final (se pueden aceptar o eliminar). Eliminar ahora borra también en la nube (`api/eliminar-usuario.js`, usa la service role de Vercel); antes solo borraba local y la cuenta volvía al sincronizar.
- **Pendiente**: revisar y publicar las fichas (están en borrador; los datos históricos y constitucionales de Sociales merecen verificación); definir `API_PREGUNTAS_TOKEN` en Vercel si otra página va a pedir preguntas completas.

## Lanzamiento educativo (rama `lanzamiento-edu`)

- **Portada pública estática**: vive en `index.html` (`#portada`). La app (React) solo se descarga con sesión, en `#/entrar` o al llegar por enlace de correo (`src/main.jsx`, arranque en dos tiempos). La pantalla de acceso es `src/components/Login.jsx`; la portada se muestra u oculta con `src/lib/portada.js`.
- **Registro con acudiente** (Ley 1581): `registrarEstudiante` exige nombre de quien autoriza y la casilla; se guardan en `perfiles.acudiente_nombre` y `perfiles.autorizacion_acudiente` (migración 010, incluida en `supabase/TODAS-LAS-MIGRACIONES-PENDIENTES.sql`). Si la nube no tiene la migración, el registro reintenta sin esas columnas.
- **Política de privacidad**: `public/privacidad.html` (borrador marcado para revisión; datos en amarillo pendientes).
- **PIN**: una sola regla, entre 4 y 8 dígitos (`sesion.js`, `api/pin.js`, Admin y ficha del estudiante).
- **PWA**: el service worker se registra desde `src/lib/pwa.js` solo cuando hay sesión.
- **Medición**: píxel de Meta compartido en `portal/site/shared/barra.js`; el ID va en `portal.config.js → analitica.metaPixel`. El registro dispara `window.nivytekEvento('Lead', …)`.
