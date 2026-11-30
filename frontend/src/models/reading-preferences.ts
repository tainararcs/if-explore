/** Quantidade de títulos obrigatórios que o visitante escolhe na personalização. */
export const REQUIRED_SEED_BOOKS = 3

/** Quantidade máxima de títulos opcionais escolhidos na tela de curso ou área. */
export const OPTIONAL_STUDY_BOOKS = 3

/**
 * Preferências de leitura do visitante, salvas apenas no navegador.
 */
export interface ReadingPreferences {
  version: 1
  areaIds: string[]
  courseIds: string[]
  /** Títulos obrigatórios escolhidos no mural por gênero. */
  seedBookIds: string[]
  /** Títulos opcionais escolhidos no mural de curso ou área. */
  studyBookIds: string[]
  /** Gêneros deduzidos dos títulos obrigatórios. */
  genreIds: string[]
  /** Data da última gravação em formato ISO 8601. */
  updatedAt: string
}

/**
 * Perfil completo do visitante, incluindo os títulos opcionais separados dos
 * obrigatórios. É a forma guardada no navegador.
 */
export interface PreferenceProfile {
  areaIds: readonly string[]
  courseIds: readonly string[]
  seedBookIds: readonly string[]
  studyBookIds: readonly string[]
  genreIds: readonly string[]
}

/**
 * Perfil enviado à API. Os títulos do curso ou da área entram junto dos
 * obrigatórios: contam para as prateleiras e nunca voltam como recomendação.
 */
export interface ProfileBody {
  areaIds: readonly string[]
  courseIds: readonly string[]
  seedBookIds: readonly string[]
  genreIds: readonly string[]
}

/**
 * Copia só os campos do perfil, para que a versão e a data das preferências
 * salvas não sejam enviadas à API.
 *
 * @param profile - Preferências salvas ou outro objeto com os campos do perfil.
 * @returns Um objeto apenas com os campos de `ProfileBody`.
 */
export function toProfileBody(profile: PreferenceProfile): ProfileBody {
  return {
    areaIds: profile.areaIds,
    courseIds: profile.courseIds,
    seedBookIds: [...profile.seedBookIds, ...profile.studyBookIds],
    genreIds: profile.genreIds,
  }
}

/**
 * Indica se as preferências bastam para gerar recomendações.
 *
 * @param preferences - Preferências salvas, se houver.
 * @returns `true` quando há os títulos obrigatórios; gêneros, áreas, cursos e
 * títulos opcionais são opcionais.
 */
export function isCompletePreferences(preferences: ReadingPreferences | null): boolean {
  return preferences !== null && preferences.seedBookIds.length === REQUIRED_SEED_BOOKS
}
