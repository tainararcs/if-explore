import { http } from '../../../lib/http-client'
import type { Book } from '../../../models/book'
import { REQUIRED_SEED_BOOKS } from '../../../models/reading-preferences'
import { list, parseBook } from '../../../services/catalog-parsers'

/** Quantos títulos o visitante vê para escolher em cada recorte. */
export const CANDIDATE_LIMIT = 12

/**
 * Pedido do mural de curso ou área: um pouco maior, porque os títulos
 * obrigatórios já escolhidos saem da lista.
 */
export const STUDY_CANDIDATE_LIMIT = CANDIDATE_LIMIT + REQUIRED_SEED_BOOKS

/** Escolhas do perfil que definem os candidatos. */
export interface CandidateInterests {
  genreIds: readonly string[]
  areaIds: readonly string[]
  courseIds: readonly string[]
}

/**
 * Títulos para o visitante escolher: os gêneros escolhidos, as áreas escolhidas
 * e as dos cursos marcados se intercalam na lista, gêneros primeiro; dentro de
 * cada área, os livros dos cursos marcados vêm primeiro. A API completa com
 * outros títulos quando sobram poucos.
 *
 * @param interests - Gêneros, áreas e cursos escolhidos.
 * @param signal - Cancela a requisição quando as escolhas mudam de novo.
 * @param limit - Quantos títulos pedir (o mural mostra `CANDIDATE_LIMIT`).
 * @param shuffleSeed - Sorteia a ordem entre os melhores de cada grupo; a mesma
 * semente dá a mesma lista.
 * @returns Candidatos já ordenados.
 */
export async function getOnboardingCandidates(
  interests: CandidateInterests,
  signal?: AbortSignal,
  limit = CANDIDATE_LIMIT,
  shuffleSeed?: number,
): Promise<Book[]> {
  const { data } = await http.get<unknown>('/recommendations/candidates', {
    params: {
      genre: interests.genreIds,
      area: interests.areaIds,
      course: interests.courseIds,
      limit,
      shuffleSeed,
    },
    signal,
  })
  return list(data, 'candidates', parseBook)
}
