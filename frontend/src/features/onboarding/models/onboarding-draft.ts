import type { Book } from '../../../models/book'
import {
  OPTIONAL_STUDY_BOOKS,
  REQUIRED_SEED_BOOKS,
} from '../../../models/reading-preferences'

/**
 * Escolhas em andamento, ainda não salvas como preferências. Os gêneros não ficam
 * aqui: são deduzidos dos títulos obrigatórios ao salvar (`inferGenreIds`).
 */
export interface OnboardingDraft {
  areaIds: string[]
  courseIds: string[]
  seedBookIds: string[]
  /** Títulos opcionais do mural de curso ou área. */
  studyBookIds: string[]
}

/**
 * Recorte do mural por gênero: a mistura de todos os gêneros (com as áreas e os
 * cursos escolhidos) ou um gênero.
 */
export type CandidateFilter =
  | { kind: 'all' }
  | { kind: 'genre'; id: string }

export const ALL_CANDIDATES: CandidateFilter = { kind: 'all' }

/** Chave estável de um recorte, usada para guardar os candidatos já carregados. */
export function filterKey(filter: CandidateFilter): string {
  return filter.kind === 'all' ? 'all' : `${filter.kind}:${filter.id}`
}

export function canFinish(draft: OnboardingDraft): boolean {
  return draft.seedBookIds.length === REQUIRED_SEED_BOOKS
}

/** Indica se ainda cabe outro título opcional no mural de curso ou área. */
export function canChooseStudyBook(draft: OnboardingDraft): boolean {
  return draft.studyBookIds.length < OPTIONAL_STUDY_BOOKS
}

/**
 * Deduz os gêneros de leitura a partir dos títulos obrigatórios escolhidos.
 *
 * @param books - Títulos escolhidos.
 * @param validIds - Gêneros que existem na taxonomia.
 * @returns Gêneros dos títulos, sem repetição, do mais frequente ao menos;
 * em empate, na ordem em que aparecem.
 */
export function inferGenreIds(books: readonly Book[], validIds: readonly string[]): string[] {
  const counts = new Map<string, number>()
  for (const book of books) {
    for (const genreId of book.genreIds) {
      if (validIds.includes(genreId)) {
        counts.set(genreId, (counts.get(genreId) ?? 0) + 1)
      }
    }
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([genreId]) => genreId)
}

/**
 * Alterna um valor em uma lista, sem mutar a original.
 *
 * @returns Nova lista com o valor adicionado ou removido.
 */
export function toggleValue(values: readonly string[], value: string): string[] {
  return values.includes(value) ? values.filter((item) => item !== value) : [...values, value]
}
