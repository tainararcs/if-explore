import { isCancel } from 'axios'
import { computed, onUnmounted, ref, watch, type Ref } from 'vue'
import { useReadingPreferences } from '../../../composables/useReadingPreferences'
import { createShuffleSeed } from '../../../lib/shuffle-seed'
import type { Book } from '../../../models/book'
import {
  OPTIONAL_STUDY_BOOKS,
  REQUIRED_SEED_BOOKS,
} from '../../../models/reading-preferences'
import {
  type Course,
  type KnowledgeArea,
  type LiteraryGenre,
} from '../../../models/taxonomy'
import {
  getBooksByIds,
  getCourses,
  getKnowledgeAreas,
  getLiteraryGenres,
} from '../../../services/catalog-service'
import {
  ALL_CANDIDATES,
  canChooseStudyBook,
  canFinish,
  filterKey,
  inferGenreIds,
  toggleValue,
  type CandidateFilter,
  type OnboardingDraft,
} from '../models/onboarding-draft'
import {
  CANDIDATE_LIMIT,
  getOnboardingCandidates,
  STUDY_CANDIDATE_LIMIT,
  type CandidateInterests,
} from '../services/onboarding-service'

type LoadStatus = 'loading' | 'ready' | 'error'

/** Etapas do onboarding: o mural por gênero e o mural opcional de curso ou área. */
export type OnboardingStep = 'genres' | 'areas'

/**
 * Concentra o estado do onboarding em duas etapas: o mural por gênero, com três
 * títulos obrigatórios, e o mural opcional de curso ou área, com até três títulos
 * a mais.
 *
 * Cada recorte é buscado uma vez e guardado; mudar áreas ou cursos descarta a
 * mistura "Todos" do primeiro mural e os candidatos do segundo. Títulos já
 * escolhidos continuam à vista, mesmo fora do recorte atual.
 *
 * O rascunho só vira preferência salva em `finish()`, que deduz os gêneros dos
 * títulos obrigatórios; sair no meio do fluxo não altera as preferências existentes.
 *
 * @param step - Etapa exibida, controlada pela rota.
 */
export function useTasteOnboarding(step: Ref<OnboardingStep>) {
  const { preferences, save } = useReadingPreferences()

  const status = ref<LoadStatus>('loading')
  const areas = ref<KnowledgeArea[]>([])
  const courses = ref<Course[]>([])
  const genres = ref<LiteraryGenre[]>([])
  // Todos os títulos escolhidos (obrigatórios e opcionais), para continuarem
  // visíveis fora do recorte atual.
  const selectedBooks = ref<Book[]>([])

  const draft = ref<OnboardingDraft>({
    areaIds: [],
    courseIds: [],
    seedBookIds: [],
    studyBookIds: [],
  })

  const activeFilter = ref<CandidateFilter>(ALL_CANDIDATES)
  // Sem semente, o mural segue a ordem de relevância; "Ver outras sugestões"
  // troca a semente e sorteia outro lote dentro dos melhores de cada grupo.
  const genreSeed = ref<number | null>(null)
  const genreCandidates = ref(new Map<string, Book[]>())
  const genreCandidatesStatus = ref<LoadStatus>('loading')
  const genreMoreError = ref(false)

  // O mural de curso ou área tem um único recorte: a mistura das áreas e cursos
  // escolhidos. Os candidatos ficam guardados por escolha e semente, para não
  // repetir a requisição ao voltar para a etapa.
  const mixKey = computed(
    () => `${draft.value.areaIds.join(',')}|${draft.value.courseIds.join(',')}`,
  )
  const studySeed = ref<number | null>(null)
  const studyCandidatesByKey = ref(new Map<string, Book[]>())
  const studyCandidatesStatus = ref<LoadStatus>('loading')
  const studyMoreError = ref(false)
  const studyKey = computed(() => `${mixKey.value}@${studySeed.value ?? 'relevance'}`)

  /** Chave do recorte do mural de gêneros, que também depende da semente. */
  function genreKey(filter: CandidateFilter): string {
    return `${filterKey(filter)}@${genreSeed.value ?? 'relevance'}`
  }

  const isComplete = computed(() => canFinish(draft.value))
  const missingBooks = computed(() => REQUIRED_SEED_BOOKS - draft.value.seedBookIds.length)
  const studyCount = computed(() => draft.value.studyBookIds.length)
  const isStudyFull = computed(() => !canChooseStudyBook(draft.value))

  /**
   * Títulos do mural por gênero, no máximo `CANDIDATE_LIMIT`. Escolhidos de outro
   * recorte vêm primeiro e ocupam o lugar dos últimos candidatos, para continuarem
   * à vista; os que já estão no recorte ficam no lugar, sem pular para o topo ao
   * serem tocados.
   */
  const genreVisibleBooks = computed(() => {
    const candidates = genreCandidates.value.get(genreKey(activeFilter.value)) ?? []
    const candidateIds = new Set(candidates.map((book) => book.id))
    const kept = selectedBooks.value.filter(
      (book) => draft.value.seedBookIds.includes(book.id) && !candidateIds.has(book.id),
    )
    return [...kept, ...candidates].slice(0, CANDIDATE_LIMIT)
  })

  /**
   * Títulos do mural de curso ou área: os opcionais já escolhidos vêm primeiro e
   * os obrigatórios saem da lista, porque já fazem parte do perfil.
   */
  const studyVisibleBooks = computed(() => {
    const requiredIds = new Set(draft.value.seedBookIds)
    const candidates = (studyCandidatesByKey.value.get(studyKey.value) ?? [])
      .filter((book) => !requiredIds.has(book.id))
    const candidateIds = new Set(candidates.map((book) => book.id))
    const kept = selectedBooks.value.filter(
      (book) => draft.value.studyBookIds.includes(book.id) && !candidateIds.has(book.id),
    )
    return [...kept, ...candidates].slice(0, CANDIDATE_LIMIT)
  })

  // Pré-preenche com as preferências salvas, ignorando ids que saíram do acervo.
  function prefillFromPreferences(savedBooks: Book[]): void {
    const saved = preferences.value
    if (!saved) {
      return
    }
    const keep = (ids: readonly string[], valid: readonly { id: string }[]) =>
      ids.filter((id) => valid.some((item) => item.id === id))

    selectedBooks.value = savedBooks
    const seedBookIds = keep(saved.seedBookIds, savedBooks).slice(0, REQUIRED_SEED_BOOKS)
    const requiredIds = new Set(seedBookIds)
    const areaIds = keep(saved.areaIds, areas.value)
    // Um curso só faz sentido com a área dele marcada (a tela de curso/área
    // mostra apenas os cursos das áreas escolhidas).
    const courseIds = keep(saved.courseIds, courses.value).filter((id) =>
      courses.value.some((course) => course.id === id && areaIds.includes(course.areaId)),
    )
    draft.value = {
      areaIds,
      courseIds,
      seedBookIds,
      studyBookIds: keep(saved.studyBookIds, savedBooks)
        .filter((id) => !requiredIds.has(id))
        .slice(0, OPTIONAL_STUDY_BOOKS),
    }
  }

  async function load(): Promise<void> {
    status.value = 'loading'
    try {
      const saved = preferences.value
      const savedIds = [...(saved?.seedBookIds ?? []), ...(saved?.studyBookIds ?? [])]
      const [loadedAreas, loadedCourses, loadedGenres, savedBooks] = await Promise.all([
        getKnowledgeAreas(),
        getCourses(),
        getLiteraryGenres(),
        getBooksByIds(savedIds),
      ])
      areas.value = loadedAreas
      courses.value = loadedCourses
      genres.value = loadedGenres
      prefillFromPreferences(savedBooks)
      status.value = 'ready'
    } catch {
      status.value = 'error'
    }
  }

  /** O que a API recebe para cada recorte do mural por gênero. */
  function genreInterestsFor(filter: CandidateFilter): CandidateInterests {
    if (filter.kind === 'genre') {
      return { genreIds: [filter.id], areaIds: [], courseIds: [] }
    }
    return {
      genreIds: genres.value.map((genre) => genre.id),
      areaIds: draft.value.areaIds,
      courseIds: draft.value.courseIds,
    }
  }

  let genreController: AbortController | null = null

  async function loadGenreCandidates(): Promise<boolean> {
    const filter = activeFilter.value
    const key = genreKey(filter)
    if (genreCandidates.value.has(key)) {
      genreCandidatesStatus.value = 'ready'
      genreMoreError.value = false
      return true
    }
    genreController?.abort()
    genreController = new AbortController()
    genreCandidatesStatus.value = 'loading'
    try {
      const loaded = await getOnboardingCandidates(
        genreInterestsFor(filter),
        genreController.signal,
        CANDIDATE_LIMIT,
        genreSeed.value ?? undefined,
      )
      genreCandidates.value = new Map(genreCandidates.value).set(key, loaded)
      genreCandidatesStatus.value = 'ready'
      genreMoreError.value = false
      return true
    } catch (error) {
      if (!isCancel(error)) {
        genreCandidatesStatus.value = 'error'
      }
      return false
    }
  }

  let studyController: AbortController | null = null

  async function loadStudyCandidates(): Promise<boolean> {
    const key = studyKey.value
    if (studyCandidatesByKey.value.has(key)) {
      studyCandidatesStatus.value = 'ready'
      studyMoreError.value = false
      return true
    }
    studyController?.abort()
    studyController = new AbortController()
    studyCandidatesStatus.value = 'loading'
    try {
      const loaded = await getOnboardingCandidates(
        { genreIds: [], areaIds: draft.value.areaIds, courseIds: draft.value.courseIds },
        studyController.signal,
        STUDY_CANDIDATE_LIMIT,
        studySeed.value ?? undefined,
      )
      studyCandidatesByKey.value = new Map(studyCandidatesByKey.value).set(key, loaded)
      studyCandidatesStatus.value = 'ready'
      studyMoreError.value = false
      return true
    } catch (error) {
      if (!isCancel(error)) {
        studyCandidatesStatus.value = 'error'
      }
      return false
    }
  }

  /** Sorteia outro lote no mural de gêneros, mantendo os títulos escolhidos. */
  async function refreshGenreCandidates(): Promise<void> {
    const previousSeed = genreSeed.value
    const filter = activeFilter.value
    genreMoreError.value = false
    genreSeed.value = createShuffleSeed()
    if (await loadGenreCandidates()) {
      return
    }
    // Falhou ou foi cancelada por uma troca de recorte: o recorte atual manda.
    if (filterKey(filter) !== filterKey(activeFilter.value)) {
      return
    }
    genreSeed.value = previousSeed
    genreMoreError.value = true
    // O lote anterior continua na tela, em vez de deixar o mural vazio.
    if (genreCandidates.value.has(genreKey(activeFilter.value))) {
      genreCandidatesStatus.value = 'ready'
    }
  }

  /** Sorteia outro lote no mural de curso ou área, mantendo os escolhidos. */
  async function refreshStudyCandidates(): Promise<void> {
    const previousSeed = studySeed.value
    const mix = mixKey.value
    studyMoreError.value = false
    studySeed.value = createShuffleSeed()
    if (await loadStudyCandidates()) {
      return
    }
    if (mix !== mixKey.value) {
      return
    }
    studySeed.value = previousSeed
    studyMoreError.value = true
    if (studyCandidatesByKey.value.has(studyKey.value)) {
      studyCandidatesStatus.value = 'ready'
    }
  }

  function selectFilter(filter: CandidateFilter): void {
    genreMoreError.value = false
    activeFilter.value = filter
  }

  /** Esquece a mistura "Todos", de qualquer semente: ela depende das áreas e cursos. */
  function forgetMixedCandidates(): void {
    const prefix = `${filterKey(ALL_CANDIDATES)}@`
    const next = new Map(genreCandidates.value)
    for (const key of next.keys()) {
      if (key.startsWith(prefix)) {
        next.delete(key)
      }
    }
    genreCandidates.value = next
  }

  function toggleArea(areaId: string): void {
    studyMoreError.value = false
    const areaIds = toggleValue(draft.value.areaIds, areaId)
    const courseIds = draft.value.courseIds.filter((courseId) =>
      courses.value.some((course) => course.id === courseId && areaIds.includes(course.areaId)),
    )
    draft.value = { ...draft.value, areaIds, courseIds }
  }

  /** Alterna um curso; ao marcá-lo, também marca a área a que ele pertence. */
  function toggleCourse(courseId: string): void {
    studyMoreError.value = false
    const courseIds = toggleValue(draft.value.courseIds, courseId)
    const areaId = courses.value.find((course) => course.id === courseId)?.areaId
    const areaIds =
      areaId && courseIds.includes(courseId) && !draft.value.areaIds.includes(areaId)
        ? [...draft.value.areaIds, areaId]
        : draft.value.areaIds
    draft.value = { ...draft.value, areaIds, courseIds }
  }

  /** Guarda o título na lista dos visíveis, para ele continuar à vista. */
  function rememberBook(bookId: string): void {
    if (selectedBooks.value.some((book) => book.id === bookId)) {
      return
    }
    const visible =
      step.value === 'areas' ? studyVisibleBooks.value : genreVisibleBooks.value
    const book = visible.find((item) => item.id === bookId)
    if (book) {
      selectedBooks.value = [...selectedBooks.value, book]
    }
  }

  /** Alterna um título obrigatório; ignora novas escolhas quando o limite foi atingido. */
  function toggleSeedBook(bookId: string): void {
    const isSelected = draft.value.seedBookIds.includes(bookId)
    if (!isSelected && isComplete.value) {
      return
    }
    rememberBook(bookId)
    draft.value = { ...draft.value, seedBookIds: toggleValue(draft.value.seedBookIds, bookId) }
  }

  /** Alterna um título opcional do mural de curso ou área. */
  function toggleStudyBook(bookId: string): void {
    if (draft.value.seedBookIds.includes(bookId)) {
      return
    }
    const isSelected = draft.value.studyBookIds.includes(bookId)
    if (!isSelected && isStudyFull.value) {
      return
    }
    rememberBook(bookId)
    draft.value = {
      ...draft.value,
      studyBookIds: toggleValue(draft.value.studyBookIds, bookId),
    }
  }

  /**
   * Salva o rascunho como preferências, com os gêneros deduzidos dos títulos
   * obrigatórios. Os títulos opcionais de curso ou área entram junto quando
   * existem.
   *
   * @returns `true` quando os títulos obrigatórios estão completos e as
   * preferências foram salvas.
   */
  function finish(): boolean {
    if (!isComplete.value) {
      return false
    }
    const chosen = selectedBooks.value.filter((book) =>
      draft.value.seedBookIds.includes(book.id),
    )
    const genreIds = inferGenreIds(chosen, genres.value.map((genre) => genre.id))
    save({
      areaIds: draft.value.areaIds,
      courseIds: draft.value.courseIds,
      seedBookIds: draft.value.seedBookIds,
      studyBookIds: draft.value.studyBookIds,
      genreIds,
    })
    return true
  }

  // Busca o recorte atual quando as opções terminam de carregar, a cada troca de
  // recorte e quando áreas ou cursos mudam (a mistura guardada deixa de valer).
  // Fora da etapa de gêneros, só descarta a mistura: o mural não está à vista.
  watch(
    [status, step, activeFilter, mixKey],
    ([loadStatus, currentStep, , mix], [, , , previousMix]) => {
      if (mix !== previousMix) {
        forgetMixedCandidates()
      }
      if (loadStatus === 'ready' && currentStep === 'genres') {
        void loadGenreCandidates()
      }
    },
  )

  // O mural de curso ou área só busca ao entrar na etapa; a mistura mudou ou a
  // etapa foi aberta de novo, e o recorte ainda não está guardado.
  watch([status, step, mixKey], ([loadStatus, currentStep]) => {
    if (loadStatus === 'ready' && currentStep === 'areas') {
      void loadStudyCandidates()
    }
  })

  onUnmounted(() => {
    genreController?.abort()
    studyController?.abort()
  })

  return {
    status,
    genres,
    areas,
    courses,
    draft,
    activeFilter,
    genreVisibleBooks,
    genreCandidatesStatus,
    genreMoreError,
    studyVisibleBooks,
    studyCandidatesStatus,
    studyMoreError,
    studyCount,
    isStudyFull,
    isComplete,
    missingBooks,
    load,
    loadGenreCandidates,
    loadStudyCandidates,
    refreshGenreCandidates,
    refreshStudyCandidates,
    selectFilter,
    toggleArea,
    toggleCourse,
    toggleSeedBook,
    toggleStudyBook,
    finish,
  }
}
