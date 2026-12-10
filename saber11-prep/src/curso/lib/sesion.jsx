// Sesión de "Mi curso" derivada de la cuenta del ICFES: un solo login.
//  - Estudiante: su grupo del ICFES es su curso. La sesión se crea sola.
//  - Docente/admin: elige qué grupo abre (si tiene uno solo, se abre directo).
// Las pantallas de Mi curso siguen usando useSesion() → { sesion: { token, rol, persona_id, curso_id, nombre } }.
import { createContext, useContext, useEffect, useState } from 'react'
import { datos } from './datos.js'
import { gruposDe, todosLosGrupos } from '../../lib/datos'
import { veTodosLosGrupos } from '../../lib/roles'

const Ctx = createContext({ sesion: undefined, grupos: [], abrirGrupo: () => {}, error: null, usuario: null })
const LS_GRUPO = 'micurso.grupo_abierto'

export function ProveedorCurso({ usuario, children }) {
  const [sesion, setSesion] = useState(undefined)   // undefined = cargando, null = no aplica
  const [grupos, setGrupos] = useState([])
  const [grupoId, setGrupoId] = useState(() => { try { return localStorage.getItem(LS_GRUPO) } catch { return null } })
  const [error, setError] = useState(null)
  const esDocente = usuario && usuario.rol !== 'estudiante' && !usuario.previsualizacion

  useEffect(() => {
    let vivo = true
    setError(null)
    if (!usuario || usuario.previsualizacion) { setSesion(null); return }
    ;(async () => {
      try {
        let gid = null
        if (esDocente) {
          const lista = veTodosLosGrupos(usuario) ? await todosLosGrupos() : await gruposDe(usuario.id)
          if (!vivo) return
          setGrupos(lista)
          gid = lista.find(g => g.id === grupoId)?.id ?? (lista.length === 1 ? lista[0].id : null)
          if (!gid) { setSesion(null); return }
        } else if (!usuario.grupo_id) { setSesion(null); return }
        const token = await datos.sesionDesdeIcfes(usuario, gid)
        const s = await datos.quienSoy(token)
        if (vivo) setSesion(s ? { ...s, token } : null)
      } catch (e) { if (vivo) { setError(e.message); setSesion(null) } }
    })()
    return () => { vivo = false }
  }, [usuario?.id, usuario?.grupo_id, usuario?.previsualizacion, grupoId])

  const abrirGrupo = (id) => { try { localStorage.setItem(LS_GRUPO, id ?? '') } catch {} ; setSesion(undefined); setGrupoId(id) }
  return <Ctx.Provider value={{ sesion, grupos, abrirGrupo, error, usuario, grupoId }}>{children}</Ctx.Provider>
}

export const useSesion = () => useContext(Ctx)
