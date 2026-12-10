import { useEffect, useState, lazy, Suspense } from 'react'
import { useSesion, iniciarSesionGuardada, LLEGO_POR_ENLACE } from './lib/sesion'
import { ir } from './lib/nav'
import CrearContrasena from './components/CrearContrasena'
import Pendiente from './components/Pendiente'
import { sembrarBanco, observarSiembra, estadoDeSiembra } from './lib/banco'
import { sembrarFichas } from './lib/fichas'
import { sembrarRecursos } from './lib/recursos'
import { asegurarCiclos } from './lib/ciclo'
import { asegurarDatosIniciales } from './lib/demo'
import { iniciarSync, descargarDeNube } from './lib/sync'
import { aplicarExtension } from './lib/taxonomia'
import { db, getConfig } from './lib/db'
import { useRuta } from './lib/nav'
import Layout from './components/Layout'
import { ProveedorCurso } from './curso/lib/sesion.jsx'
import { mostrarPortada } from './lib/portada'
// Carga perezosa con reintento: si una pantalla no se puede descargar (por ejemplo, la app se
// actualizó y el navegador aún tenía la página anterior en caché), se recarga una sola vez.
const cargar = (importar) => lazy(() => importar().catch((e) => {
  const clave = 'recarga_por_trozo'
  if (typeof sessionStorage !== 'undefined' && !sessionStorage.getItem(clave)) { sessionStorage.setItem(clave, '1'); window.location.reload(); return new Promise(() => {}) }
  throw e
}))
// Cada pantalla es un trozo aparte: quien entra a la portada o al acceso no descarga la
// app completa, y el estudiante no descarga las pantallas de docente ni de admin.
const Login = cargar(() => import('./components/Login'))
const MiCurso = cargar(() => import('./curso/MiCurso'))
const Inicio = cargar(() => import('./components/estudiante/Inicio'))
const Practica = cargar(() => import('./components/estudiante/Practica'))
const SesionPrueba = cargar(() => import('./components/estudiante/SesionPrueba'))
const Simulacros = cargar(() => import('./components/estudiante/Simulacros'))
const MisErrores = cargar(() => import('./components/estudiante/MisErrores'))
const MiProgreso = cargar(() => import('./components/estudiante/MiProgreso'))
const MiRuta = cargar(() => import('./components/estudiante/MiRuta'))
const Biblioteca = cargar(() => import('./components/Biblioteca'))
const Materias = cargar(() => import('./components/estudiante/Materias'))
const Temas = cargar(() => import('./components/estudiante/Temas'))
const Ficha = cargar(() => import('./components/Ficha'))
const Materia = cargar(() => import('./components/estudiante/Materia'))
const Refuerzo = cargar(() => import('./components/estudiante/Refuerzo'))
const Historial = cargar(() => import('./components/estudiante/Historial'))
const Carreras = cargar(() => import('./components/estudiante/Carreras'))
const MiFuturo = cargar(() => import('./components/estudiante/MiFuturo'))
const Admision = cargar(() => import('./components/estudiante/Admision'))
const Camino = cargar(() => import('./components/estudiante/Camino'))
const Practicar = cargar(() => import('./components/estudiante/Practicar'))
const Avance = cargar(() => import('./components/estudiante/Avance'))
import { estadoCamino, bloqueoDe, cerradaSinCuestionario, RUTAS_CERRADAS_SIN_CUESTIONARIO } from './lib/camino'
const Informe = cargar(() => import('./components/Informe'))
const Guia = cargar(() => import('./components/Guia'))
const PanelDocente = cargar(() => import('./components/docente/PanelDocente'))
const Grupo = cargar(() => import('./components/docente/Grupo'))
const EstudianteDetalle = cargar(() => import('./components/docente/EstudianteDetalle'))
const Banco = cargar(() => import('./components/docente/Banco'))
const Imprimir = cargar(() => import('./components/docente/Imprimir'))
const Admin = cargar(() => import('./components/admin/Admin'))

// El arranque se ejecuta una sola vez aunque React (en desarrollo, StrictMode)
// monte el componente dos veces.
let arranque = null
function arrancar() {
  arranque ??= (async () => {
    aplicarExtension(await getConfig('taxonomia_extension'))
    sembrarFichas() // glosario por temas (pequeño)
    sembrarBanco() // en segundo plano: descarga los trozos del banco y los vuelca a IndexedDB sin bloquear la pantalla
    await sembrarRecursos()
    await asegurarCiclos()
    await asegurarDatosIniciales()
    await iniciarSesionGuardada()
    iniciarSync()
  })()
  return arranque
}

export default function App() {
  const sesion = useSesion()
  const { ruta, params } = useRuta()
  const [listo, setListo] = useState(false)
  const [errorArranque, setErrorArranque] = useState(null)
  const [contrasenaLista, setContrasenaLista] = useState(false)
  // Docente/admin: previsualizar la app como la ve un estudiante
  const [vistaEstudiante, setVistaEstudianteRaw] = useState(() => { try { return localStorage.getItem('vista_estudiante') === '1' } catch { return false } })
  const setVistaEstudiante = (v) => { setVistaEstudianteRaw(v); try { localStorage.setItem('vista_estudiante', v ? '1' : '0') } catch {} ; ir('inicio') }
  // 'real' = con los mismos candados que ven los estudiantes; 'completa' = todo abierto para revisar.
  const [modoVista, setModoVistaRaw] = useState(() => { try { return localStorage.getItem('vista_estudiante_modo') || 'real' } catch { return 'real' } })
  const setModoVista = (m) => { setModoVistaRaw(m); try { localStorage.setItem('vista_estudiante_modo', m) } catch {} }

  useEffect(() => {
    try { sessionStorage.removeItem('recarga_por_trozo') } catch {}
    arrancar().then(() => setListo(true)).catch(e => { console.error(e); setErrorArranque(e.message) })
  }, [])

  useEffect(() => { if (sesion.usuario) descargarDeNube(sesion.usuario) }, [sesion.usuario?.id])
  // Con sesión: se registra la PWA (caché para trabajar sin conexión) y se oculta la portada estática.
  useEffect(() => { if (sesion.usuario) { mostrarPortada(false); import('./lib/pwa').then(m => m.registrarPWA()).catch(() => {}) } }, [sesion.usuario?.id])
  // Con sesión y portada abierta (logo), «Volver a mi panel» (#/entrar) regresa a la app.
  useEffect(() => { if (sesion.usuario && ruta === 'entrar') { mostrarPortada(false); ir('inicio') } }, [sesion.usuario?.id, ruta])
  // Sin sesión: la portada pública (index.html) se ve en #/ y se oculta en #/entrar o al llegar por un enlace de correo.
  const sinSesion = listo && !sesion.cargando && !sesion.usuario
  const enAcceso = ruta === 'entrar' || LLEGO_POR_ENLACE
  useEffect(() => { if (sinSesion) mostrarPortada(!enAcceso) }, [sinSesion, enAcceso])

  if (errorArranque) return <Pantalla>No se pudo iniciar la aplicación: {errorArranque}</Pantalla>
  if (!listo || sesion.cargando) return <Pantalla>Cargando…</Pantalla>
  if (!sesion.usuario) return enAcceso ? <Suspense fallback={<Pantalla>Cargando…</Pantalla>}><Login params={params} /></Suspense> : null
  if (LLEGO_POR_ENLACE && !contrasenaLista) return <CrearContrasena onLista={() => { setContrasenaLista(true); ir('inicio') }} />

  const u = sesion.usuario
  if (u.rol === 'estudiante' && u.estado && u.estado !== 'activo') return <Pendiente usuario={u} />
  const previsualizando = vistaEstudiante && (u.rol === 'docente' || u.rol === 'admin')
  const uVista = previsualizando ? { ...u, rol: 'estudiante', previsualizacion: true, previsualizacion_real: modoVista === 'real' } : u
  // Primera vez: el estudiante ve su camino (Mi futuro → Mi carrera → Mi ruta → Admisión) antes del inicio.
  const vista = <ConBloqueo usuario={uVista} ruta={ruta} params={params}>{elegirVista(uVista.rol, ruta, params, uVista)}</ConBloqueo>
  return <ProveedorCurso usuario={uVista}><Layout usuario={u} rolVista={uVista.rol} ruta={ruta} vistaEstudiante={previsualizando} onVistaEstudiante={setVistaEstudiante} modoVista={modoVista} onModoVista={setModoVista}><BarraSiembra /><Suspense fallback={<p className="text-sm text-gray-400" role="status">Cargando…</p>}>{vista}</Suspense></Layout></ProveedorCurso>
}

// Los pasos de Mi camino se abren en orden: si el estudiante entra a uno bloqueado, ve el camino con el aviso.
function ConBloqueo({ usuario, ruta, params, children }) {
  const [estado, setEstado] = useState(undefined)
  const aplica = usuario.rol === 'estudiante' && (!usuario.previsualizacion || usuario.previsualizacion_real)
  const esPaso = aplica && (['carreras', 'ruta', 'admision'].includes(ruta) || RUTAS_CERRADAS_SIN_CUESTIONARIO.includes(ruta ?? ''))
  const [asignada, setAsignada] = useState(null) // una sesión asignada por el docente se puede abrir sin haber hecho el camino
  useEffect(() => { if (esPaso) estadoCamino(usuario).then(setEstado); else setEstado(null) }, [esPaso, ruta, usuario.id, usuario.carreras_definidas, usuario.previsualizacion_real])
  useEffect(() => { if (esPaso && ruta === 'sesion' && params?.id) db.sesiones.get(params.id).then(s => setAsignada(Boolean(s?.asignacion_id))); else setAsignada(null) }, [esPaso, ruta, params?.id])
  if (!esPaso) return children
  if (estado == null || (ruta === 'sesion' && asignada == null)) return <p className="text-sm text-gray-400">Cargando…</p>
  if (ruta === 'sesion' && asignada) return children
  if (cerradaSinCuestionario(estado, ruta)) return <Camino usuario={usuario} inicial cerrado />
  const b = bloqueoDe(estado, ruta)
  return b ? <Camino usuario={usuario} bloqueo={b} /> : children
}

function elegirVista(rol, ruta, params, usuario) {
  // Rutas comunes
  if (ruta === 'curso') return <MiCurso usuario={usuario} params={params} />
  if (ruta === 'biblioteca') return <Biblioteca usuario={usuario} params={params} />
  if (ruta === 'practica') return <Practica usuario={usuario} params={params} />
  if (ruta === 'sesion') return <SesionPrueba usuario={usuario} params={params} />
  if (ruta === 'materias') return <Materias usuario={usuario} params={params} />
  if (ruta === 'temas') return <Temas usuario={usuario} params={params} />
  if (ruta === 'ficha') return <Ficha usuario={usuario} params={params} />
  if (ruta === 'materia') return <Materia usuario={usuario} params={params} />
  if (ruta === 'historial') return <Historial usuario={usuario} params={params} />
  if (ruta === 'informe') return <Informe usuario={usuario} params={params} />
  if (ruta === 'guia') return <Guia usuario={usuario} params={params} />
  if (ruta === 'admision') return <Admision usuario={usuario} params={params} />
  if (ruta === 'camino' && rol === 'estudiante') return <Camino usuario={usuario} params={params} />
  if (ruta === 'practicar' && rol === 'estudiante') return <Practicar usuario={usuario} params={params} />
  if (ruta === 'avance' && rol === 'estudiante') return <Avance usuario={usuario} params={params} />

  if (rol === 'estudiante') {
    switch (ruta) {
      case 'simulacros': return <Simulacros usuario={usuario} params={params} />
      case 'refuerzo': return <Refuerzo usuario={usuario} params={params} />
      case 'errores': return <MisErrores usuario={usuario} params={params} />
      case 'progreso': return <MiProgreso usuario={usuario} params={params} />
      case 'ruta': return <MiRuta usuario={usuario} params={params} />
      case 'carreras': return <Carreras usuario={usuario} params={params} />
      case 'futuro': return <MiFuturo usuario={usuario} params={params} />
      default: return <Inicio usuario={usuario} params={params} />
    }
  }
  if (rol === 'docente' || rol === 'admin' || rol === 'revisor') {
    switch (ruta) {
      case 'grupo': return <Grupo usuario={usuario} params={params} />
      case 'estudiante': return <EstudianteDetalle usuario={usuario} params={params} />
      case 'banco': return <Banco usuario={usuario} params={params} />
      case 'imprimir': return <Imprimir usuario={usuario} params={params} />
      case 'admin': return rol === 'admin' ? <Admin usuario={usuario} params={params} /> : <PanelDocente usuario={usuario} params={params} />
      case 'simulacros': return <Simulacros usuario={usuario} params={params} />
      case 'ruta': return <MiRuta usuario={usuario} params={params} />
      default: return rol === 'admin' && ruta === 'inicio' && params.vista !== 'docente' ? <Admin usuario={usuario} params={params} /> : <PanelDocente usuario={usuario} params={params} />
    }
  }
  return <Pantalla>Rol desconocido</Pantalla>
}

// Estado de la siembra del banco (descarga de los trozos y volcado a IndexedDB), visible pero sin bloquear.
function BarraSiembra() {
  const [s, setS] = useState(estadoDeSiembra())
  useEffect(() => observarSiembra(setS), [])
  if (s.fase === 'lista' || s.fase === 'pendiente') return null
  if (s.fase === 'error') return <div className="no-print rounded-xl border border-amber-200 bg-amber-50 text-amber-800 text-xs px-3 py-2 mb-3 flex items-center justify-between gap-2" role="alert"><span>No se pudo descargar el banco de preguntas ({s.error}). Si tienes conexión, reintenta.</span><button className="font-semibold underline" onClick={() => sembrarBanco()}>Reintentar</button></div>
  const pct = s.total ? Math.round((s.hechos / s.total) * 100) : 0
  return (
    <div className="no-print rounded-xl border border-sky-200 bg-sky-50 text-xs text-brand-navy px-3 py-2 mb-3" role="status" aria-live="polite">
      <div className="flex justify-between"><span>{s.fase === 'guardando' ? 'Guardando el banco de preguntas en tu dispositivo…' : `Preparando el banco de preguntas (${s.hechos} de ${s.total})…`}</span><span>{s.fase === 'guardando' ? '' : `${pct} %`}</span></div>
      <div className="h-1.5 rounded-full bg-sky-100 mt-1 overflow-hidden"><div className="h-full bg-brand-blue transition-all" style={{ width: `${s.fase === 'guardando' ? 100 : pct}%` }} /></div>
    </div>
  )
}

function Pantalla({ children }) {
  // Mientras la portada estática esté visible (visitante sin sesión), no hace falta otra pantalla de carga.
  const conPortada = typeof document !== 'undefined' && !document.documentElement.classList.contains('sin-portada')
  if (conPortada) return null
  return <div className="min-h-screen flex items-center justify-center text-gray-400 text-sm p-6 text-center">{children}</div>
}
