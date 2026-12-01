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

/** Quantos títulos parecidos o mural acrescenta a cada livro escolhido. */
export const SIMILAR_CANDIDATE_LIMIT = 2

/** Escolhas do perfil que definem os candidatos. */
export interface CandidateInterests {
  genreIds: readonly string[]
  areaIds: readonly string[]
  courseIds: readonly string[]
  /** Títulos já mostrados neste mural, para não repetirem no lote seguinte. */
  excludeIds: readonly string[]
}

/**
 * Títulos para o visitante escolher: os gêneros escolhidos, as áreas escolhidas
 * e as dos cursos marcados se intercalam na lista, gêneros primeiro; dentro de
 * cada área, os livros dos cursos marcados vêm primeiro. A API completa com
 * outros títulos quando sobram poucos.
 *
 * @param interests - Gêneros, áreas e cursos escolhidos e os títulos já vistos
 * neste mural.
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
      exclude: interests.excludeIds,
      limit,
      shuffleSeed,
    },
    signal,
  })
  return list(data, 'candidates', parseBook)
}

/**
 * Títulos parecidos com um livro escolhido, para acrescentar ao mural.
 *
 * @param bookId - Livro escolhido pelo visitante.
 * @param excludeIds - Títulos já à vista, que não devem se repetir.
 * @param genreIds - Gêneros aceitos; vazio aceita qualquer título.
 * @param signal - Cancela a requisição quando o mural muda de novo.
 * @param limit - Quantos semelhantes pedir.
 * @returns Até `limit` títulos parecidos, na ordem de afinidade.
 */
export async function getSimilarCandidates(
  bookId: string,
  excludeIds: readonly string[],
  genreIds: readonly string[],
  signal?: AbortSignal,
  limit = SIMILAR_CANDIDATE_LIMIT,
): Promise<Book[]> {
  const { data } = await http.get<unknown>('/recommendations/candidates/similar', {
    params: { book: bookId, exclude: excludeIds, genre: genreIds, limit },
    signal,
  })
  return list(data, 'similar', parseBook)
}
