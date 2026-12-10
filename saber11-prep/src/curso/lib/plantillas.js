// Plantillas de materias por grado (6 a 11), reutilizables por otros docentes.
// Se pueden editar aqui o en la tabla plantillas_materias de Supabase.
const BASE = ['Matemáticas', 'Español', 'Inglés', 'Ciencias Sociales', 'Tecnología e Informática', 'Educación Física', 'Artes', 'Ética y Valores', 'Religión']
export const PLANTILLAS = {
  6: [...BASE, 'Ciencias Naturales'],
  7: [...BASE, 'Ciencias Naturales'],
  8: [...BASE, 'Ciencias Naturales'],
  9: [...BASE, 'Ciencias Naturales', 'Economía y Política'],
  10: [...BASE, 'Física', 'Química', 'Filosofía', 'Economía y Política'],
  11: [...BASE, 'Física', 'Química', 'Filosofía', 'Economía y Política'],
}
