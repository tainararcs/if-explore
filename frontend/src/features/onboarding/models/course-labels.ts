import type { Course } from '../../../models/taxonomy'

/** Prefixo de grau que pode sair do nome do curso sem perder a identificação. */
const DEGREE_PREFIX = /^(Bacharelado|Licenciatura|Tecnologia|Especialização) em /i

/**
 * Nomes curtos para os chips de curso: tira o prefixo do grau, que já aparece no
 * grupo por nível. Quando o nome curto repetiria outro curso, mantém o nome
 * completo para não confundir (por exemplo, os bacharelado e licenciatura em
 * Educação Física).
 *
 * @param courses - Cursos que podem aparecer juntos.
 * @returns Nome de exibição por id de curso.
 */
export function courseDisplayNames(courses: readonly Course[]): Map<string, string> {
  const candidates = courses.map((course) => course.name.replace(DEGREE_PREFIX, ''))
  const repeated = new Set(
    candidates.filter((candidate, index) => candidates.indexOf(candidate) !== index),
  )
  return new Map(
    courses.map((course, index) => [
      course.id,
      repeated.has(candidates[index]) ? course.name : candidates[index],
    ]),
  )
}
