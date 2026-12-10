// CAPA DE DATOS de "Mi curso" (pestaña dentro de la app Saber 11).
//   - Con nube (VITE_SUPABASE_URL/ANON_KEY): usa el MISMO cliente de Supabase del ICFES,
//     sobre el esquema "curso" (tablas y RPC en supabase/curso.sql). La sesión de Mi curso
//     se deriva de la cuenta del ICFES con la RPC sesion_desde_auth: un solo login.
//   - Sin nube: MODO LOCAL, todo en localStorage, con el usuario local del ICFES.
import { supabase, NUBE_DISPONIBLE } from '../../lib/supabase'
import { hashLocal, saltAleatorio } from './pin.js'
import { PLANTILLAS } from './plantillas.js'
import { tablaPosiciones, insigniasGanadas, INSIGNIAS } from './ranking.js'
import { blobADataURL, validarBloqueEstudio } from './clase.js'

export const MODO_LOCAL = !NUBE_DISPONIBLE

const CURSO_DEMO = '00000000-0000-0000-0000-000000000003'

// ---------------- Supabase ----------------
function apiSupabase() {
  const sb = supabase.schema('curso')
  return {
    modo: 'supabase',
    // Sesión de Mi curso a partir de la cuenta del ICFES (auth.uid()). El docente indica qué grupo abre.
    async sesionDesdeIcfes(usuario, grupoId = null) {
      const { data, error } = await sb.rpc('sesion_desde_auth', { p_grupo: grupoId })
      if (error) throw new Error(error.message)
      return data
    },
    async listarCursos() {
      const { data, error } = await sb.from('cursos').select('id,nombre,grado,anio').order('nombre')
      if (error) throw error
      return data
    },
    async listarEstudiantes(cursoId) {
      const { data, error } = await sb.from('estudiantes')
        .select('id,nombre,pin_hash').eq('curso_id', cursoId).eq('activo', true).order('nombre')
      if (error) throw error
      return data.map(e => ({ id: e.id, nombre: e.nombre, tienePin: !!e.pin_hash }))
    },
    async crearPin(estudianteId, pin) {
      const { data, error } = await sb.rpc('crear_pin', { p_estudiante: estudianteId, p_pin: pin })
      if (error) throw new Error(error.message)
      return data
    },
    async iniciarSesion(estudianteId, pin) {
      const { data, error } = await sb.rpc('iniciar_sesion', { p_estudiante: estudianteId, p_pin: pin })
      if (error) throw new Error(error.message)
      return data
    },
    async iniciarSesionDocente(usuario, clave) {
      const { data, error } = await sb.rpc('iniciar_sesion_docente', { p_usuario: usuario, p_clave: clave })
      if (error) throw new Error(error.message)
      return data
    },
    async quienSoy(token) {
      const { data, error } = await sb.rpc('quien_soy', { p_token: token })
      if (error) throw new Error(error.message)
      return data?.[0] ?? null
    },
    async puntoQuizCalculadora(token) {
      const { data, error } = await sb.rpc('punto_quiz_calculadora', { p_token: token })
      if (error) throw new Error(error.message)
      return !!data
    },
    async listarMaterias(cursoId) {
      const { data, error } = await sb.from('materias').select('id,nombre,color').eq('curso_id', cursoId).order('orden')
      if (error) throw error
      return data
    },
    // ---- Fase 2: muro de tareas ----
    async listarTareas(cursoId) {
      const { data, error } = await sb.from('tareas')
        .select('id,materia_id,descripcion,fecha_entrega,publicada_en,validada,eliminada,publicada_por,autor:estudiantes(nombre),votos:confirmaciones_tarea(estudiante_id,valor)')
        .eq('curso_id', cursoId).eq('eliminada', false).order('fecha_entrega')
      if (error) throw error
      return data.map(t => ({ ...t, autor_nombre: t.autor?.nombre ?? 'el docente', votos: t.votos ?? [] }))
    },
    async publicarTarea(token, { materia_id, descripcion, fecha_entrega, dejada_hoy }) {
      const { data, error } = await sb.rpc('publicar_tarea', { p_token: token, p_materia: materia_id, p_descripcion: descripcion, p_fecha: fecha_entrega, p_dejada_hoy: dejada_hoy })
      if (error) throw new Error(error.message)
      return data   // { id, punto }
    },
    async votarTarea(token, tareaId, valor) {
      const { error } = await sb.rpc('votar_tarea', { p_token: token, p_tarea: tareaId, p_valor: valor })
      if (error) throw new Error(error.message)
    },
    async eliminarTarea(token, tareaId) {
      const { error } = await sb.rpc('eliminar_tarea', { p_token: token, p_tarea: tareaId })
      if (error) throw new Error(error.message)
    },
    async listarMonitores(cursoId, semana) {
      const { data, error } = await sb.from('monitores').select('estudiante_id,estudiantes(nombre)').eq('curso_id', cursoId).eq('semana', semana)
      if (error) throw error
      return data.map(m => ({ estudiante_id: m.estudiante_id, nombre: m.estudiantes?.nombre }))
    },
    async designarMonitores(token, cursoId, ids) {
      const { error } = await sb.rpc('designar_monitores', { p_token: token, p_curso: cursoId, p_estudiantes: ids })
      if (error) throw new Error(error.message)
    },
    async misPuntos(estudianteId) {
      const { data, error } = await sb.from('puntos').select('id,valor,motivo,fecha').eq('estudiante_id', estudianteId).order('fecha', { ascending: false })
      if (error) throw error
      return data
    },

    // ---- Fase 3: panel del docente ----
    async listarAcciones(cursoId) {
      const { data, error } = await sb.from('acciones_punto').select('*').eq('curso_id', cursoId).order('nombre')
      if (error) throw error; return data
    },
    async guardarAccion(token, cursoId, a) {
      const { data, error } = await sb.rpc('guardar_accion', { p_token: token, p_curso: cursoId, p_id: a.id ?? null, p_clave: a.clave, p_nombre: a.nombre, p_valor: a.valor, p_visible: a.visible, p_activa: a.activa })
      if (error) throw new Error(error.message); return data
    },
    async puntosPorEstudiante(cursoId) {
      const { data, error } = await sb.rpc('puntos_por_estudiante_rpc', { p_curso: cursoId })
      if (error) throw new Error(error.message); return data
    },
    async darParticipacion(token, estudianteId, motivo) {
      const { error } = await sb.rpc('dar_participacion', { p_token: token, p_estudiante: estudianteId, p_motivo: motivo })
      if (error) throw new Error(error.message)
    },
    async agregarEstudiante(token, cursoId, nombre) {
      const { error } = await sb.rpc('agregar_estudiante', { p_token: token, p_curso: cursoId, p_nombre: nombre })
      if (error) throw new Error(error.message)
    },
    async desactivarEstudiante(token, id) {
      const { error } = await sb.rpc('desactivar_estudiante', { p_token: token, p_estudiante: id })
      if (error) throw new Error(error.message)
    },
    async resetearPin(token, id) {
      const { error } = await sb.rpc('resetear_pin', { p_token: token, p_estudiante: id })
      if (error) throw new Error(error.message)
    },
    async editarTarea(token, id, { descripcion, fecha_entrega }) {
      const { error } = await sb.rpc('editar_tarea', { p_token: token, p_tarea: id, p_descripcion: descripcion, p_fecha: fecha_entrega })
      if (error) throw new Error(error.message)
    },
    async listarAvisos(cursoId) {
      const { data, error } = await sb.from('avisos').select('*').eq('curso_id', cursoId).order('fijado', { ascending: false }).order('creado_en', { ascending: false })
      if (error) throw error; return data
    },
    async publicarAviso(token, cursoId, { titulo, cuerpo, fijado }) {
      const { error } = await sb.rpc('publicar_aviso', { p_token: token, p_curso: cursoId, p_titulo: titulo, p_cuerpo: cuerpo, p_fijado: fijado })
      if (error) throw new Error(error.message)
    },
    async fijarAviso(token, id, fijado) {
      const { error } = await sb.rpc('fijar_aviso', { p_token: token, p_aviso: id, p_fijado: fijado })
      if (error) throw new Error(error.message)
    },
    async eliminarAviso(token, id) {
      const { error } = await sb.rpc('eliminar_aviso', { p_token: token, p_aviso: id })
      if (error) throw new Error(error.message)
    },
    async obtenerConfig(cursoId) {
      const { data, error } = await sb.from('cursos').select('tope_semanal,tope_icfes_semanal,top_n_tabla,meta_colectiva,equivalencia_puntos,grado').eq('id', cursoId).single()
      if (error) throw error; return data
    },
    async guardarConfig(token, cursoId, cfg) {
      const { error } = await sb.rpc('guardar_config', { p_token: token, p_curso: cursoId, p_cfg: cfg })
      if (error) throw new Error(error.message)
    },
    async agregarMateria(token, cursoId, nombre) {
      const { error } = await sb.rpc('agregar_materia', { p_token: token, p_curso: cursoId, p_nombre: nombre })
      if (error) throw new Error(error.message)
    },
    async eliminarMateria(token, id) {
      const { error } = await sb.rpc('eliminar_materia', { p_token: token, p_materia: id })
      if (error) throw new Error(error.message)
    },
    async aplicarPlantilla(token, cursoId, grado) {
      const { data, error } = await sb.rpc('aplicar_plantilla', { p_token: token, p_curso: cursoId, p_grado: grado })
      if (error) throw new Error(error.message); return data
    },

    // ---- Fase 4 ----
    async tablaPosiciones(cursoId, token) {
      const { data, error } = await sb.rpc('tabla_posiciones', { p_curso: cursoId, p_token: token ?? null })
      if (error) throw new Error(error.message); return data
    },
    async revisarInsignias(token) {
      const { data, error } = await sb.rpc('revisar_insignias', { p_token: token })
      if (error) throw new Error(error.message); return data ?? []
    },
    async misInsignias(estudianteId) {
      const { data, error } = await sb.from('insignias').select('clave,nombre,otorgada_en').eq('estudiante_id', estudianteId).order('otorgada_en')
      if (error) throw error; return data
    },
    async guardarSuscripcion(token, sub) {
      const { error } = await sb.rpc('guardar_suscripcion', { p_token: token, p_endpoint: sub.endpoint, p_claves: sub.keys })
      if (error) throw new Error(error.message)
    },
    async borrarSuscripcion(endpoint) { await sb.rpc('borrar_suscripcion', { p_endpoint: endpoint }) },

    // ---- Fase 5: ICFES ----
    async terminarBloque(token, { area, tema, preguntas, aciertos, es_repaso, valor }) {
      const { data, error } = await sb.rpc('terminar_bloque', { p_token: token, p_area: area, p_tema: tema ?? null, p_preguntas: preguntas, p_aciertos: aciertos, p_es_repaso: !!es_repaso, p_valor: valor })
      if (error) throw new Error(error.message); return data
    },
    async misBloques(estudianteId) {
      const { data, error } = await sb.from('bloques_icfes').select('id,area,tema,preguntas,aciertos,terminado_en,es_repaso').eq('estudiante_id', estudianteId).order('terminado_en', { ascending: false })
      if (error) throw error; return data
    },
    async listarMisiones(cursoId, semana) {
      const { data, error } = await sb.from('misiones').select('*').eq('curso_id', cursoId).eq('semana', semana)
      if (error) throw error; return data
    },
    async revisarMisiones(token) {
      const { data, error } = await sb.rpc('revisar_misiones', { p_token: token }); if (error) throw new Error(error.message); return data ?? []
    },
    async guardarMision(token, cursoId, m) {
      const { error } = await sb.rpc('guardar_mision', { p_token: token, p_curso: cursoId, p_descripcion: m.descripcion, p_area: m.area ?? '', p_meta: m.meta, p_puntos: m.puntos ?? 1 })
      if (error) throw new Error(error.message)
    },
    async eliminarMision(token, id) { const { error } = await sb.rpc('eliminar_mision', { p_token: token, p_mision: id }); if (error) throw new Error(error.message) },
    async guardarTemaDoble(token, cursoId, tema) { const { error } = await sb.rpc('guardar_tema_doble', { p_token: token, p_curso: cursoId, p_tema: tema }); if (error) throw new Error(error.message) },
    async importarPreguntas(token, cursoId, lista) {
      const { data: c } = await sb.from('cursos').select('colegio_id').eq('id', cursoId).single()
      const { data, error } = await sb.rpc('importar_preguntas', { p_token: token, p_colegio: c?.colegio_id ?? null, p_preguntas: lista })
      if (error) throw new Error(error.message); return data
    },

    // ---- Fase 6 ----
    async listarEvaluaciones(cursoId) {
      const { data, error } = await sb.from('evaluaciones').select('id,materia_id,tipo,titulo,fecha,validada,publicada_por,autor:estudiantes(nombre),votos:confirmaciones_evaluacion(estudiante_id,valor)').eq('curso_id', cursoId).eq('eliminada', false).order('fecha')
      if (error) throw error; return data.map(e => ({ ...e, autor_nombre: e.autor?.nombre ?? 'el docente', votos: e.votos ?? [] }))
    },
    async publicarEvaluacion(token, e) { const { error } = await sb.rpc('publicar_evaluacion', { p_token: token, p_materia: e.materia_id, p_tipo: e.tipo, p_titulo: e.titulo, p_fecha: e.fecha }); if (error) throw new Error(error.message) },
    async votarEvaluacion(token, id, valor) { const { error } = await sb.rpc('votar_evaluacion', { p_token: token, p_eval: id, p_valor: valor }); if (error) throw new Error(error.message) },
    async eliminarEvaluacion(token, id) { const { error } = await sb.rpc('eliminar_evaluacion', { p_token: token, p_eval: id }); if (error) throw new Error(error.message) },
    async listarAcudientes(cursoId) {
      const { data, error } = await sb.from('acudientes').select('id,alias,estudiante_id,estudiantes!inner(nombre,curso_id)').eq('estudiantes.curso_id', cursoId)
      if (error) throw error; return data.map(a => ({ id: a.id, alias: a.alias, estudiante_id: a.estudiante_id, estudiante: a.estudiantes?.nombre }))
    },
    async crearAcudiente(token, estudianteId, alias, pin) { const { error } = await sb.rpc('crear_acudiente', { p_token: token, p_estudiante: estudianteId, p_alias: alias, p_pin: pin }); if (error) throw new Error(error.message) },
    async iniciarSesionAcudiente(estudianteId, pin) { const { data, error } = await sb.rpc('iniciar_sesion_acudiente', { p_estudiante: estudianteId, p_pin: pin }); if (error) throw new Error(error.message); return data },
    async miAcudido(token) { const { data, error } = await sb.rpc('mi_acudido', { p_token: token }); if (error) throw new Error(error.message); return data?.[0] ?? null },
    async listarDudas(cursoId) { const { data, error } = await sb.from('dudas').select('*').eq('curso_id', cursoId).order('creado_en', { ascending: false }); if (error) throw error; return data },
    async publicarDuda(token, materiaId, texto) { const { error } = await sb.rpc('publicar_duda', { p_token: token, p_materia: materiaId || null, p_texto: texto }); if (error) throw new Error(error.message) },
    async responderDuda(token, id, respuesta) { const { error } = await sb.rpc('responder_duda', { p_token: token, p_duda: id, p_respuesta: respuesta }); if (error) throw new Error(error.message) },
    async eliminarDuda(token, id) { const { error } = await sb.rpc('eliminar_duda', { p_token: token, p_duda: id }); if (error) throw new Error(error.message) },
    async listarTermometros(cursoId) { const { data, error } = await sb.from('encuestas_clase').select('*').eq('curso_id', cursoId).order('creado_en', { ascending: false }); if (error) throw error; return data },
    async abrirTermometro(token, cursoId, materiaId, tema) { const { error } = await sb.rpc('abrir_termometro', { p_token: token, p_curso: cursoId, p_materia: materiaId || null, p_tema: tema }); if (error) throw new Error(error.message) },
    async responderTermometro(token, id, opcion) { const { error } = await sb.rpc('responder_termometro', { p_token: token, p_encuesta: id, p_opcion: opcion }); if (error) throw new Error(error.message) },
    async cerrarTermometro(token, id) { const { error } = await sb.rpc('cerrar_termometro', { p_token: token, p_encuesta: id }); if (error) throw new Error(error.message) },
    async listarApuntes(cursoId) { const { data, error } = await sb.from('apuntes').select('id,materia_id,fecha,imagen_url,nota,autor:estudiantes(nombre)').eq('curso_id', cursoId).order('fecha', { ascending: false }).limit(100); if (error) throw error; return data.map(a => ({ ...a, autor_nombre: a.autor?.nombre ?? '' })) },
    async subirApunte(token, { materia_id, fecha, blob, nota }) {
      const ruta = `${Date.now()}-${Math.random().toString(36).slice(2)}.jpg`
      const { error: e1 } = await supabase.storage.from('apuntes').upload(ruta, blob, { contentType: 'image/jpeg' })
      if (e1) throw new Error('No se pudo subir la foto: ' + e1.message)
      const url = supabase.storage.from('apuntes').getPublicUrl(ruta).data.publicUrl
      const { error } = await sb.rpc('registrar_apunte', { p_token: token, p_materia: materia_id || null, p_fecha: fecha, p_url: url, p_nota: nota ?? '' }); if (error) throw new Error(error.message)
    },
    async pomodoroCompletado(token, { plan, resultado, blob, salidas }) {
      let url = null
      if (blob) {
        const ruta = `estudio/${Date.now()}-${Math.random().toString(36).slice(2)}.jpg`
        const { error: e1 } = await supabase.storage.from('apuntes').upload(ruta, blob, { contentType: 'image/jpeg' })
        if (e1) throw new Error('No se pudo subir la foto: ' + e1.message)
        url = supabase.storage.from('apuntes').getPublicUrl(ruta).data.publicUrl
      }
      const { data, error } = await sb.rpc('pomodoro_completado', { p_token: token, p_plan: plan, p_resultado: resultado, p_url: url, p_salidas: salidas ?? 0 }); if (error) throw new Error(error.message); return !!data
    },
    async listarBloquesEstudio(token, cursoId) { const { data, error } = await sb.rpc('listar_bloques_estudio', { p_token: token, p_curso: cursoId }); if (error) throw new Error(error.message); return data },
  }
}

// ---------------- Modo local (sin backend) ----------------
const LS = 'micurso.local.v1'
function leerBD() {
  const raw = localStorage.getItem(LS)
  if (raw) return JSON.parse(raw)
  const bd = {
    cursos: [{ id: CURSO_DEMO, nombre: '1001 (demo)', grado: 10, anio: 2027 }],
    materias: ['Matemáticas','Español','Inglés','Ciencias Naturales','Ciencias Sociales','Física','Química','Tecnología','Educación Física','Artes','Ética','Filosofía']
      .map((n, i) => ({ id: `m${i}`, curso_id: CURSO_DEMO, nombre: n })),
    estudiantes: ['Ana María Pérez','Juan David Rojas','Valentina Gómez','Santiago Herrera','Mariana Torres']
      .map((n, i) => ({ id: `e${i}`, curso_id: CURSO_DEMO, nombre: n, pin_hash: null, pin_salt: null })),
    docentes: [{ id: 'd0', nombre: 'Docente (demo)', usuario: 'docente', clave: 'docente' }],
    sesiones: {},
    puntos: [],
    tareas: [],
    votos: [],
    monitores: [],
    tope_semanal: 4,
  }
  localStorage.setItem(LS, JSON.stringify(bd))
  return bd
}
function guardarBD(bd) { localStorage.setItem(LS, JSON.stringify(bd)) }
const uuid = () => crypto.randomUUID()

function lunesLocal() { const l = new Date(); l.setHours(0,0,0,0); l.setDate(l.getDate() - ((l.getDay() + 6) % 7)); l.setMinutes(l.getMinutes() - l.getTimezoneOffset()); return l.toISOString().slice(0, 10) }
function exigirDocente(bd, token) {
  const s = bd.sesiones[token]; if (!s || s.rol !== 'docente') throw new Error('Solo el docente puede hacer esto')
  return s
}
const ACCIONES_BASE = [
  ['tarea', 'Avisar una tarea el mismo día', true], ['icfes', 'Bloque ICFES con 70% o más', true], ['quiz_calc', 'Mini-quiz de la calculadora', true],
  ['mision', 'Misión semanal cumplida', true], ['pomodoro', 'Bloques de estudio', true], ['participacion', 'Participación destacada', false],
]
function acciones(bd) {
  if (!bd.acciones) bd.acciones = ACCIONES_BASE.map(([clave, nombre, visible]) => ({ id: 'acc-' + clave, curso_id: CURSO_DEMO, clave, nombre, valor: 1, visible, activa: true }))
  return bd.acciones
}

function apiLocal() {
  return {
    modo: 'local',
    async sesionDesdeIcfes(usuario, grupoId = null) {
      const bd = leerBD()
      const cursoId = grupoId || usuario.grupo_id || CURSO_DEMO
      if (!bd.cursos.some(c => c.id === cursoId)) {
        const grado = Number(String(usuario.curso ?? '').match(/\d{1,2}/)?.[0]?.slice(0, 2)) || 10
        bd.cursos.push({ id: cursoId, nombre: usuario.curso || 'Mi curso', grado: Math.min(11, Math.max(6, grado)), anio: new Date().getFullYear() })
        PLANTILLAS[grado]?.forEach((n, i) => bd.materias.push({ id: uuid(), curso_id: cursoId, nombre: n, orden: i }))
      }
      const token = uuid()
      if (usuario.rol === 'estudiante') {
        let e = bd.estudiantes.find(x => x.id === usuario.id)
        if (!e) { e = { id: usuario.id, curso_id: cursoId, nombre: usuario.nombre, pin_hash: null, pin_salt: null }; bd.estudiantes.push(e) }
        e.nombre = usuario.nombre; e.curso_id = cursoId
        bd.sesiones[token] = { rol: 'estudiante', persona_id: e.id, curso_id: cursoId, nombre: e.nombre }
      } else {
        bd.sesiones[token] = { rol: 'docente', persona_id: usuario.id, curso_id: cursoId, nombre: usuario.nombre }
      }
      guardarBD(bd); return token
    },
    async listarCursos() { return leerBD().cursos },
    async listarEstudiantes(cursoId) {
      return leerBD().estudiantes.filter(e => e.curso_id === cursoId && e.activo !== false)
        .map(e => ({ id: e.id, nombre: e.nombre, tienePin: !!e.pin_hash }))
    },
    async crearPin(estudianteId, pin) {
      const bd = leerBD()
      const e = bd.estudiantes.find(x => x.id === estudianteId)
      if (!e) throw new Error('Estudiante no encontrado')
      if (e.pin_hash) throw new Error('Este estudiante ya tiene PIN')
      e.pin_salt = saltAleatorio(); e.pin_hash = await hashLocal(pin, e.pin_salt)
      const token = uuid()
      bd.sesiones[token] = { rol: 'estudiante', persona_id: e.id, curso_id: e.curso_id, nombre: e.nombre }
      guardarBD(bd); return token
    },
    async iniciarSesion(estudianteId, pin) {
      const bd = leerBD()
      const e = bd.estudiantes.find(x => x.id === estudianteId)
      if (!e?.pin_hash || (await hashLocal(pin, e.pin_salt)) !== e.pin_hash) throw new Error('Nombre o PIN incorrecto')
      const token = uuid()
      bd.sesiones[token] = { rol: 'estudiante', persona_id: e.id, curso_id: e.curso_id, nombre: e.nombre }
      guardarBD(bd); return token
    },
    async iniciarSesionDocente(usuario, clave) {
      const bd = leerBD()
      const d = bd.docentes.find(x => x.usuario === usuario && x.clave === clave)
      if (!d) throw new Error('Usuario o contraseña incorrectos')
      const token = uuid()
      bd.sesiones[token] = { rol: 'docente', persona_id: d.id, curso_id: CURSO_DEMO, nombre: d.nombre }
      guardarBD(bd); return token
    },
    async quienSoy(token) { return leerBD().sesiones[token] ?? null },
    async puntoQuizCalculadora(token) {
      const bd = leerBD(); const s = bd.sesiones[token]
      if (!s || s.rol !== 'estudiante') throw new Error('Sesión inválida')
      const hoy = new Date().toDateString()
      if (bd.puntos.some(p => p.estudiante_id === s.persona_id && p.clave === 'quiz_calc' && new Date(p.fecha).toDateString() === hoy)) return false
      bd.puntos.push({ id: uuid(), estudiante_id: s.persona_id, clave: 'quiz_calc', valor: 1, motivo: 'acertaste el mini-quiz de porcentajes', fecha: new Date().toISOString() })
      guardarBD(bd); return true
    },
    async listarMaterias(cursoId) { return leerBD().materias.filter(m => m.curso_id === cursoId) },
    // ---- Fase 2 ----
    async listarTareas(cursoId) {
      const bd = leerBD(); bd.tareas ??= []; bd.votos ??= []
      return bd.tareas.filter(t => t.curso_id === cursoId && !t.eliminada).map(t => ({
        ...t,
        autor_nombre: bd.estudiantes.find(e => e.id === t.publicada_por)?.nombre ?? 'el docente',
        votos: bd.votos.filter(v => v.tarea_id === t.id).map(v => ({ estudiante_id: v.estudiante_id, valor: v.valor })),
      }))
    },
    async publicarTarea(token, { materia_id, descripcion, fecha_entrega, dejada_hoy }) {
      const bd = leerBD(); bd.tareas ??= []; bd.puntos ??= []
      const s = bd.sesiones[token]; if (!s) throw new Error('Sesión inválida')
      if (bd.tareas.some(t => t.materia_id === materia_id && t.fecha_entrega === fecha_entrega && !t.eliminada))
        throw new Error('Ya hay una tarea de esa materia para ese día. Confírmala en vez de publicar otra.')
      const t = { id: uuid(), curso_id: s.curso_id, materia_id, descripcion: descripcion.trim(), fecha_entrega,
        publicada_en: new Date().toISOString(), publicada_por: s.rol === 'estudiante' ? s.persona_id : null, validada: false, eliminada: false }
      bd.tareas.push(t)
      let punto = false
      if (s.rol === 'estudiante' && dejada_hoy) {
        const lunes = new Date(); lunes.setHours(0,0,0,0); lunes.setDate(lunes.getDate() - ((lunes.getDay() + 6) % 7))
        const semana = bd.puntos.filter(p => p.estudiante_id === s.persona_id && new Date(p.fecha) >= lunes).reduce((a, p) => a + p.valor, 0)
        if (semana + 1 <= (bd.tope_semanal ?? 4)) {
          const mat = bd.materias.find(m => m.id === materia_id)?.nombre
          bd.puntos.push({ id: uuid(), estudiante_id: s.persona_id, clave: 'tarea', valor: 1, motivo: 'avisaste la tarea de ' + mat, referencia_id: t.id, fecha: new Date().toISOString() })
          punto = true
        }
      }
      guardarBD(bd); return { id: t.id, punto }
    },
    async votarTarea(token, tareaId, valor) {
      const bd = leerBD(); bd.votos ??= []; bd.monitores ??= []
      const s = bd.sesiones[token]; if (!s || s.rol !== 'estudiante') throw new Error('Sesión inválida')
      const t = bd.tareas.find(x => x.id === tareaId); if (!t) throw new Error('Tarea no encontrada')
      if (t.publicada_por === s.persona_id) throw new Error('No puedes confirmar tu propia tarea')
      const v = bd.votos.find(x => x.tarea_id === tareaId && x.estudiante_id === s.persona_id)
      if (v) v.valor = valor; else bd.votos.push({ tarea_id: tareaId, estudiante_id: s.persona_id, valor })
      const mon = new Set(bd.monitores.map(m => m.estudiante_id))
      const conf = bd.votos.filter(x => x.tarea_id === tareaId && x.valor === 'confirmo').reduce((a, x) => a + (mon.has(x.estudiante_id) ? 2 : 1), 0)
      t.validada = conf >= 3
      guardarBD(bd)
    },
    async eliminarTarea(token, tareaId) {
      const bd = leerBD(); const s = bd.sesiones[token]
      if (!s || s.rol !== 'docente') throw new Error('Solo el docente elimina tareas')
      const t = bd.tareas.find(x => x.id === tareaId); if (t) t.eliminada = true
      guardarBD(bd)
    },
    async listarMonitores(cursoId, semana) {
      const bd = leerBD(); bd.monitores ??= []
      return bd.monitores.filter(m => m.curso_id === cursoId && m.semana === semana)
        .map(m => ({ estudiante_id: m.estudiante_id, nombre: bd.estudiantes.find(e => e.id === m.estudiante_id)?.nombre }))
    },
    async designarMonitores(token, cursoId, ids) {
      const bd = leerBD(); bd.monitores ??= []
      const s = bd.sesiones[token]; if (!s || s.rol !== 'docente') throw new Error('Solo el docente designa monitores')
      if (ids.length > 3) throw new Error('Máximo 3 monitores')
      const lunes = new Date(); lunes.setHours(0,0,0,0); lunes.setDate(lunes.getDate() - ((lunes.getDay() + 6) % 7))
      const semana = lunes.toISOString().slice(0, 10)
      bd.monitores = bd.monitores.filter(m => !(m.curso_id === cursoId && m.semana === semana))
      ids.forEach(id => bd.monitores.push({ curso_id: cursoId, estudiante_id: id, semana }))
      guardarBD(bd)
    },
    async misPuntos(estudianteId) {
      return (leerBD().puntos ?? []).filter(p => p.estudiante_id === estudianteId).sort((a, b) => b.fecha.localeCompare(a.fecha))
    },

    // ---- Fase 3 (local) ----
    async listarAcciones(cursoId) { return acciones(leerBD()).filter(a => a.curso_id === cursoId) },
    async guardarAccion(token, cursoId, a) {
      const bd = leerBD(); exigirDocente(bd, token); const lista = acciones(bd)
      const ex = a.id ? lista.find(x => x.id === a.id) : null
      if (ex) Object.assign(ex, { nombre: a.nombre, valor: a.valor, visible: a.visible, activa: a.activa })
      else lista.push({ id: uuid(), curso_id: cursoId, clave: a.clave, nombre: a.nombre, valor: a.valor, visible: a.visible, activa: a.activa })
      guardarBD(bd)
    },
    async puntosPorEstudiante(cursoId) {
      const bd = leerBD()
      return bd.estudiantes.filter(e => e.curso_id === cursoId && e.activo !== false)
        .map(e => ({ estudiante_id: e.id, nombre: e.nombre, total: (bd.puntos ?? []).filter(p => p.estudiante_id === e.id).reduce((a, p) => a + p.valor, 0) }))
    },
    async darParticipacion(token, estudianteId, motivo) {
      const bd = leerBD(); exigirDocente(bd, token)
      const acc = acciones(bd).find(a => a.clave === 'participacion')
      bd.puntos.push({ id: uuid(), estudiante_id: estudianteId, clave: 'participacion', valor: acc?.valor ?? 1, motivo: motivo?.trim() || 'participación destacada', fecha: new Date().toISOString() })
      guardarBD(bd)
    },
    async agregarEstudiante(token, cursoId, nombre) {
      const bd = leerBD(); exigirDocente(bd, token)
      const ex = bd.estudiantes.find(e => e.curso_id === cursoId && e.nombre.toLowerCase() === nombre.trim().toLowerCase())
      if (ex) ex.activo = true; else bd.estudiantes.push({ id: uuid(), curso_id: cursoId, nombre: nombre.trim(), pin_hash: null, pin_salt: null, activo: true })
      guardarBD(bd)
    },
    async desactivarEstudiante(token, id) {
      const bd = leerBD(); exigirDocente(bd, token)
      const e = bd.estudiantes.find(x => x.id === id); if (e) e.activo = false
      for (const [t, s] of Object.entries(bd.sesiones)) if (s.persona_id === id) delete bd.sesiones[t]
      guardarBD(bd)
    },
    async resetearPin(token, id) {
      const bd = leerBD(); exigirDocente(bd, token)
      const e = bd.estudiantes.find(x => x.id === id); if (e) { e.pin_hash = null; e.pin_salt = null }
      for (const [t, s] of Object.entries(bd.sesiones)) if (s.persona_id === id) delete bd.sesiones[t]
      guardarBD(bd)
    },
    async editarTarea(token, id, { descripcion, fecha_entrega }) {
      const bd = leerBD(); exigirDocente(bd, token)
      const t = bd.tareas.find(x => x.id === id); if (t) { t.descripcion = descripcion.trim(); t.fecha_entrega = fecha_entrega }
      guardarBD(bd)
    },
    async listarAvisos(cursoId) {
      return (leerBD().avisos ?? []).filter(a => a.curso_id === cursoId).sort((a, b) => (b.fijado - a.fijado) || b.creado_en.localeCompare(a.creado_en))
    },
    async publicarAviso(token, cursoId, { titulo, cuerpo, fijado }) {
      const bd = leerBD(); exigirDocente(bd, token); bd.avisos ??= []
      bd.avisos.push({ id: uuid(), curso_id: cursoId, titulo: titulo.trim(), cuerpo, fijado: !!fijado, creado_en: new Date().toISOString() })
      guardarBD(bd)
    },
    async fijarAviso(token, id, fijado) {
      const bd = leerBD(); exigirDocente(bd, token); const a = (bd.avisos ?? []).find(x => x.id === id); if (a) a.fijado = fijado; guardarBD(bd)
    },
    async eliminarAviso(token, id) {
      const bd = leerBD(); exigirDocente(bd, token); bd.avisos = (bd.avisos ?? []).filter(x => x.id !== id); guardarBD(bd)
    },
    async obtenerConfig(cursoId) {
      const bd = leerBD(); const c = bd.cursos.find(x => x.id === cursoId)
      return { tope_semanal: bd.tope_semanal ?? 4, tope_icfes_semanal: 4, top_n_tabla: 3, meta_colectiva: 100, equivalencia_puntos: { por_nota: 2, max: 5 }, grado: c?.grado ?? 10, ...(bd.config ?? {}) }
    },
    async guardarConfig(token, cursoId, cfg) {
      const bd = leerBD(); exigirDocente(bd, token); bd.config = { ...(bd.config ?? {}), ...cfg }; bd.tope_semanal = cfg.tope_semanal ?? bd.tope_semanal; guardarBD(bd)
    },
    async agregarMateria(token, cursoId, nombre) {
      const bd = leerBD(); exigirDocente(bd, token)
      if (!bd.materias.some(m => m.curso_id === cursoId && m.nombre.toLowerCase() === nombre.trim().toLowerCase()))
        bd.materias.push({ id: uuid(), curso_id: cursoId, nombre: nombre.trim() })
      guardarBD(bd)
    },
    async eliminarMateria(token, id) {
      const bd = leerBD(); exigirDocente(bd, token); bd.materias = bd.materias.filter(m => m.id !== id); guardarBD(bd)
    },
    async aplicarPlantilla(token, cursoId, grado) {
      const bd = leerBD(); exigirDocente(bd, token); let n = 0
      for (const nombre of PLANTILLAS[grado] ?? []) {
        if (!bd.materias.some(m => m.curso_id === cursoId && m.nombre === nombre)) { bd.materias.push({ id: uuid(), curso_id: cursoId, nombre }); n++ }
      }
      guardarBD(bd); return n
    },

    // ---- Fase 4 (local) ----
    async tablaPosiciones(cursoId, token) {
      const bd = leerBD(); const s = token ? bd.sesiones[token] : null
      const lista = bd.estudiantes.filter(e => e.curso_id === cursoId && e.activo !== false)
        .map(e => ({ estudiante_id: e.id, nombre: e.nombre, total: (bd.puntos ?? []).filter(p => p.estudiante_id === e.id).reduce((a, p) => a + p.valor, 0) }))
      const r = tablaPosiciones(lista, bd.config?.top_n_tabla ?? 3, s?.rol === 'estudiante' ? s.persona_id : null)
      return { top: r.top, mio: r.mio, totalCurso: r.totalCurso, meta: bd.config?.meta_colectiva ?? 100 }
    },
    async revisarInsignias(token) {
      const bd = leerBD(); const s = bd.sesiones[token]; if (!s || s.rol !== 'estudiante') return []
      bd.insignias ??= []
      const e = bd.estudiantes.find(x => x.id === s.persona_id)
      const lista = bd.estudiantes.filter(x => x.curso_id === s.curso_id && x.activo !== false)
        .map(x => ({ estudiante_id: x.id, nombre: x.nombre, total: (bd.puntos ?? []).filter(p => p.estudiante_id === x.id).reduce((a, p) => a + p.valor, 0) }))
      const r = tablaPosiciones(lista, 99, s.persona_id)
      const ctx = {
        total: r.mio?.total ?? 0,
        tareasValidadas: (bd.tareas ?? []).filter(t => t.publicada_por === s.persona_id && t.validada && !t.eliminada).length,
        confirmaciones: (bd.votos ?? []).filter(v => v.estudiante_id === s.persona_id && v.valor === 'confirmo').length,
        puestoAnterior: e.ultimo_puesto, puestoActual: r.mio?.puesto,
      }
      e.ultimo_puesto = r.mio?.puesto
      const nuevas = []
      for (const clave of insigniasGanadas(ctx)) {
        if (!bd.insignias.some(i => i.estudiante_id === s.persona_id && i.clave === clave)) {
          bd.insignias.push({ estudiante_id: s.persona_id, clave, nombre: INSIGNIAS[clave].nombre, otorgada_en: new Date().toISOString() }); nuevas.push(clave)
        }
      }
      guardarBD(bd); return nuevas
    },
    async misInsignias(estudianteId) { return (leerBD().insignias ?? []).filter(i => i.estudiante_id === estudianteId) },
    async guardarSuscripcion() { throw new Error('Las notificaciones necesitan el servidor (Supabase + Vercel). En modo local no están disponibles.') },
    async borrarSuscripcion() {},

    // ---- Fase 5 (local) ----
    async terminarBloque(token, { area, tema, preguntas, aciertos, es_repaso, valor }) {
      const bd = leerBD(); const s = bd.sesiones[token]; if (!s || s.rol !== 'estudiante') throw new Error('Sesión inválida')
      bd.bloques ??= []
      const b = { id: uuid(), estudiante_id: s.persona_id, area, tema: tema ?? null, preguntas, aciertos, terminado_en: new Date().toISOString(), es_repaso: !!es_repaso }
      bd.bloques.push(b)
      let punto = false
      if (preguntas.length >= 5 && aciertos / preguntas.length >= 0.7) {
        const lunes = new Date(); lunes.setHours(0,0,0,0); lunes.setDate(lunes.getDate() - ((lunes.getDay() + 6) % 7))
        const semana = bd.puntos.filter(p => p.estudiante_id === s.persona_id && p.clave === 'icfes' && new Date(p.fecha) >= lunes).reduce((a, p) => a + p.valor, 0)
        const tope = bd.config?.tope_icfes_semanal ?? 4
        if (semana + valor <= tope) {
          bd.puntos.push({ id: uuid(), estudiante_id: s.persona_id, clave: 'icfes', valor, motivo: `bloque ICFES de ${area} con ${aciertos}/${preguntas.length}${valor === 2 ? ' (tema doble)' : ''}`, referencia_id: b.id, fecha: new Date().toISOString() })
          punto = true
        }
      }
      guardarBD(bd); return { id: b.id, punto }
    },
    async misBloques(estudianteId) { return (leerBD().bloques ?? []).filter(b => b.estudiante_id === estudianteId).sort((a, b) => b.terminado_en.localeCompare(a.terminado_en)) },
    async listarMisiones(cursoId, semana) { return (leerBD().misiones ?? []).filter(m => m.curso_id === cursoId && m.semana === semana) },
    async revisarMisiones(token) {
      const bd = leerBD(); const s = bd.sesiones[token]; if (!s || s.rol !== 'estudiante') return []
      const semana = lunesLocal(); const nuevas = []
      for (const m of (bd.misiones ?? []).filter(m => m.curso_id === s.curso_id && m.semana === semana && !(m.otorgada_a ?? []).includes(s.persona_id))) {
        const hechos = (bd.bloques ?? []).filter(b => b.estudiante_id === s.persona_id && b.terminado_en.slice(0, 10) >= semana && !b.es_repaso && (!m.area || b.area === m.area)).length
        if (hechos >= m.meta) {
          m.otorgada_a = [...(m.otorgada_a ?? []), s.persona_id]
          bd.puntos.push({ id: uuid(), estudiante_id: s.persona_id, clave: 'mision', valor: m.puntos ?? 1, motivo: 'cumpliste la misión: ' + m.descripcion, fecha: new Date().toISOString() })
          nuevas.push(m.descripcion)
        }
      }
      guardarBD(bd); return nuevas
    },
    async guardarMision(token, cursoId, m) {
      const bd = leerBD(); exigirDocente(bd, token); bd.misiones ??= []
      bd.misiones.push({ id: uuid(), curso_id: cursoId, semana: lunesLocal(), descripcion: m.descripcion.trim(), area: m.area || null, meta: m.meta, puntos: m.puntos ?? 1, otorgada_a: [] })
      guardarBD(bd)
    },
    async eliminarMision(token, id) { const bd = leerBD(); exigirDocente(bd, token); bd.misiones = (bd.misiones ?? []).filter(m => m.id !== id); guardarBD(bd) },
    async guardarTemaDoble(token, cursoId, tema) { const bd = leerBD(); exigirDocente(bd, token); bd.config = { ...(bd.config ?? {}), tema_doble: tema.trim() || null }; guardarBD(bd) },
    async importarPreguntas(token, cursoId, lista) {
      const bd = leerBD(); exigirDocente(bd, token); bd.preguntas_extra ??= []
      for (const p of lista) bd.preguntas_extra.push({ ...p, id: 'doc-' + uuid() })
      guardarBD(bd); return lista.length
    },

    // ---- Fase 6 (local) ----
    async listarEvaluaciones(cursoId) {
      const bd = leerBD(); return (bd.evaluaciones ?? []).filter(e => e.curso_id === cursoId && !e.eliminada).map(e => ({ ...e, autor_nombre: bd.estudiantes.find(x => x.id === e.publicada_por)?.nombre ?? 'el docente', votos: (bd.votos_eval ?? []).filter(v => v.evaluacion_id === e.id) }))
    },
    async publicarEvaluacion(token, e) {
      const bd = leerBD(); const s = bd.sesiones[token]; if (!s || s.rol === 'acudiente') throw new Error('Sesión inválida'); bd.evaluaciones ??= []
      bd.evaluaciones.push({ id: uuid(), curso_id: s.curso_id, materia_id: e.materia_id, tipo: e.tipo, titulo: e.titulo.trim(), fecha: e.fecha, publicada_por: s.rol === 'estudiante' ? s.persona_id : null, validada: s.rol === 'docente', eliminada: false }); guardarBD(bd)
    },
    async votarEvaluacion(token, id, valor) {
      const bd = leerBD(); const s = bd.sesiones[token]; if (!s || s.rol !== 'estudiante') throw new Error('Sesión inválida'); bd.votos_eval ??= []
      const v = bd.votos_eval.find(x => x.evaluacion_id === id && x.estudiante_id === s.persona_id); if (v) v.valor = valor; else bd.votos_eval.push({ evaluacion_id: id, estudiante_id: s.persona_id, valor })
      const e = bd.evaluaciones.find(x => x.id === id); if (e && bd.votos_eval.filter(x => x.evaluacion_id === id && x.valor === 'confirmo').length >= 3) e.validada = true
      guardarBD(bd)
    },
    async eliminarEvaluacion(token, id) { const bd = leerBD(); exigirDocente(bd, token); const e = (bd.evaluaciones ?? []).find(x => x.id === id); if (e) e.eliminada = true; guardarBD(bd) },
    async listarAcudientes(cursoId) { const bd = leerBD(); return (bd.acudientes ?? []).map(a => ({ id: a.id, alias: a.alias, estudiante_id: a.estudiante_id, estudiante: bd.estudiantes.find(e => e.id === a.estudiante_id)?.nombre })).filter(a => bd.estudiantes.find(e => e.id === a.estudiante_id)?.curso_id === cursoId) },
    async crearAcudiente(token, estudianteId, alias, pin) {
      const bd = leerBD(); exigirDocente(bd, token); bd.acudientes ??= []
      const salt = saltAleatorio(); bd.acudientes.push({ id: uuid(), estudiante_id: estudianteId, alias: alias?.trim() || 'Acudiente', pin_salt: salt, pin_hash: await hashLocal(pin, salt) }); guardarBD(bd)
    },
    async iniciarSesionAcudiente(estudianteId, pin) {
      const bd = leerBD(); let ok = null
      for (const a of (bd.acudientes ?? []).filter(a => a.estudiante_id === estudianteId)) if ((await hashLocal(pin, a.pin_salt)) === a.pin_hash) ok = a
      if (!ok) throw new Error('PIN incorrecto o el acudiente no está registrado')
      const e = bd.estudiantes.find(x => x.id === estudianteId); const token = uuid()
      bd.sesiones[token] = { rol: 'acudiente', persona_id: ok.id, curso_id: e.curso_id, nombre: ok.alias + ' de ' + e.nombre }; guardarBD(bd); return token
    },
    async miAcudido(token) { const bd = leerBD(); const s = bd.sesiones[token]; if (!s || s.rol !== 'acudiente') return null; const a = bd.acudientes.find(x => x.id === s.persona_id); const e = bd.estudiantes.find(x => x.id === a?.estudiante_id); return e ? { estudiante_id: e.id, nombre: e.nombre } : null },
    async listarDudas(cursoId) { return (leerBD().dudas ?? []).filter(d => d.curso_id === cursoId).sort((a, b) => b.creado_en.localeCompare(a.creado_en)) },
    async publicarDuda(token, materiaId, texto) { const bd = leerBD(); const s = bd.sesiones[token]; if (!s || s.rol !== 'estudiante') throw new Error('Entra con tu PIN para preguntar'); bd.dudas ??= []; bd.dudas.push({ id: uuid(), curso_id: s.curso_id, materia_id: materiaId || null, texto: texto.trim(), respuesta: null, creado_en: new Date().toISOString() }); guardarBD(bd) },
    async responderDuda(token, id, respuesta) { const bd = leerBD(); exigirDocente(bd, token); const d = (bd.dudas ?? []).find(x => x.id === id); if (d) d.respuesta = respuesta.trim() || null; guardarBD(bd) },
    async eliminarDuda(token, id) { const bd = leerBD(); exigirDocente(bd, token); bd.dudas = (bd.dudas ?? []).filter(x => x.id !== id); guardarBD(bd) },
    async listarTermometros(cursoId) { return (leerBD().encuestas ?? []).filter(e => e.curso_id === cursoId).sort((a, b) => b.creado_en.localeCompare(a.creado_en)) },
    async abrirTermometro(token, cursoId, materiaId, tema) { const bd = leerBD(); exigirDocente(bd, token); bd.encuestas ??= []; bd.encuestas.push({ id: uuid(), curso_id: cursoId, materia_id: materiaId || null, tema: tema.trim(), claro: 0, mas_o_menos: 0, no_claro: 0, abierta: true, creado_en: new Date().toISOString() }); guardarBD(bd) },
    async responderTermometro(token, id, opcion) { const bd = leerBD(); const s = bd.sesiones[token]; if (!s || s.rol !== 'estudiante') throw new Error('Sesión inválida'); const e = (bd.encuestas ?? []).find(x => x.id === id); if (!e?.abierta) throw new Error('Esta encuesta ya cerró'); e[opcion]++; guardarBD(bd) },
    async cerrarTermometro(token, id) { const bd = leerBD(); exigirDocente(bd, token); const e = (bd.encuestas ?? []).find(x => x.id === id); if (e) e.abierta = false; guardarBD(bd) },
    async listarApuntes(cursoId) { const bd = leerBD(); return (bd.apuntes ?? []).filter(a => a.curso_id === cursoId).map(a => ({ ...a, autor_nombre: bd.estudiantes.find(e => e.id === a.estudiante_id)?.nombre ?? '' })).sort((a, b) => b.fecha.localeCompare(a.fecha)) },
    async subirApunte(token, { materia_id, fecha, blob, nota }) {
      const bd = leerBD(); const s = bd.sesiones[token]; if (!s || s.rol !== 'estudiante') throw new Error('Sesión inválida'); bd.apuntes ??= []
      if (blob.size > 300_000) throw new Error('En modo local la foto debe pesar menos de 300 KB.')
      const url = await blobADataURL(blob)
      bd.apuntes.push({ id: uuid(), curso_id: s.curso_id, materia_id: materia_id || null, estudiante_id: s.persona_id, fecha, imagen_url: url, nota: nota?.trim() || null })
      if (bd.apuntes.length > 12) bd.apuntes = bd.apuntes.slice(-12)
      guardarBD(bd)
    },
    async pomodoroCompletado(token, { plan, resultado, blob, salidas }) {
      const bd = leerBD(); const s = bd.sesiones[token]; if (!s || s.rol !== 'estudiante') throw new Error('Sesión inválida')
      const err = validarBloqueEstudio(plan, resultado); if (err) throw new Error(err)
      let url = null
      if (blob) { if (blob.size > 300 * 1024) throw new Error('En modo local la foto debe pesar menos de 300 KB'); url = await blobADataURL(blob) }
      bd.pomodoros ??= []; bd.pomodoros.push({ id: uuid(), estudiante_id: s.persona_id, plan: plan.trim(), resultado: resultado.trim(), imagen_url: url, salidas: salidas ?? 0, completado_en: new Date().toISOString() })
      if (bd.pomodoros.length > 30) bd.pomodoros = bd.pomodoros.slice(-30)
      const hoy = new Date().toDateString()
      if (bd.puntos.some(p => p.estudiante_id === s.persona_id && p.clave === 'pomodoro' && new Date(p.fecha).toDateString() === hoy)) return false
      bd.puntos.push({ id: uuid(), estudiante_id: s.persona_id, clave: 'pomodoro', valor: 1, motivo: 'completaste un bloque de estudio de 25 minutos', fecha: new Date().toISOString() }); guardarBD(bd); return true
    },
    async listarBloquesEstudio(token, cursoId) {
      const bd = leerBD(); exigirDocente(bd, token)
      const nombre = (id) => bd.estudiantes.find(e => e.id === id)?.nombre ?? '—'
      return (bd.pomodoros ?? []).filter(p => bd.estudiantes.find(e => e.id === p.estudiante_id)?.curso_id === cursoId).map(p => ({ ...p, nombre: nombre(p.estudiante_id) })).reverse()
    },
  }
}

export const datos = MODO_LOCAL ? apiLocal() : apiSupabase()
