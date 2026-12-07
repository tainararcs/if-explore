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
  getSimilarCandidates,
  SIMILAR_CANDIDATE_LIMIT,
  STUDY_CANDIDATE_LIMIT,
  type CandidateInterests,
} from '../services/onboarding-service'

type LoadStatus = 'loading' | 'ready' | 'error'

/**
 * Mesmo limite de exclusão da API: ids já vistos que o próximo lote evita.
 * Cobre cerca de 20 lotes de 12 títulos; com 60 (5 lotes) o mesmo livro voltava
 * depois de poucas trocas.
 */
const CANDIDATE_EXCLUSION_LIMIT = 240

/** Etapas do onboarding: o mural por gênero e o mural opcional de curso ou área. */
export type OnboardingStep = 'genres' | 'areas'

/**
 * Concentra o estado do onboarding em duas etapas: o mural por gênero, com três
 * títulos obrigatórios, e o mural opcional de curso ou área, com até três títulos
 * a mais.
 *
 * Cada recorte é buscado uma vez e guardado; o mural por gênero só mostra livros
 * literários, e áreas e cursos ficam para o mural opcional. Títulos já escolhidos
 * continuam à vista, mesmo fora do recorte atual, e cada escolha carrega alguns
 * títulos parecidos sem substituir o restante da parede.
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
  // Títulos já mostrados neste mural: o lote seguinte os evita e só repete se o
  // grupo for pequeno demais para completar a parede.
  const genreSeenIds = ref<string[]>([])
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
  const studySeenIds = ref<string[]>([])
  const studyCandidatesStatus = ref<LoadStatus>('loading')
  const studyMoreError = ref(false)
  const studyKey = computed(() => `${mixKey.value}@${studySeed.value ?? 'relevance'}`)

  // Semelhantes de cada livro escolhido; a parede usa no máximo
  // `SIMILAR_CANDIDATE_LIMIT` e prioriza o escolhido mais recente.
  const similarByBook = ref(new Map<string, Book[]>())
  const similarControllers = new Map<string, AbortController>()
  const similarPending = new Set<string>()

  /** Chave do recorte do mural de gêneros, que também depende da semente. */
  function genreKey(filter: CandidateFilter): string {
    return `${filterKey(filter)}@${genreSeed.value ?? 'relevance'}`
  }

  const isComplete = computed(() => canFinish(draft.value))
  const missingBooks = computed(() => REQUIRED_SEED_BOOKS - draft.value.seedBookIds.length)
  const studyCount = computed(() => draft.value.studyBookIds.length)
  const isStudyFull = computed(() => !canChooseStudyBook(draft.value))

  /** Ids de todos os títulos já escolhidos nos dois murais. */
  function selectedBookIds(): string[] {
    return [...draft.value.seedBookIds, ...draft.value.studyBookIds]
  }

  /**
   * Exclusão do próximo lote: os escolhidos sempre entram e o restante da vaga
   * fica com os títulos mais recentes, para o histórico mais antigo ser o
   * primeiro a sair quando o limite é atingido.
   */
  function onboardingExclusions(seenIds: readonly string[]): string[] {
    const selectedIds = selectedBookIds()
    const seenRoom = Math.max(CANDIDATE_EXCLUSION_LIMIT - selectedIds.length, 0)
    return [...new Set([...selectedIds, ...seenIds.slice(-seenRoom)])]
  }

  /** Guarda os ids de um lote para o próximo pedido não repetir. */
  function rememberSeen(seenIds: readonly string[], loaded: readonly Book[]): string[] {
    return [...new Set([...seenIds, ...loaded.map((book) => book.id)])].slice(-CANDIDATE_EXCLUSION_LIMIT)
  }

  /**
   * Semelhantes dos escolhidos no mural indicado, no máximo
   * `SIMILAR_CANDIDATE_LIMIT`, do mais recente ao mais antigo.
   *
   * Cada mural mostra só os semelhantes das próprias escolhas: o mural por gênero
   * não puxa os semelhantes dos títulos opcionais (carregados sem restrição de
   * gênero) para o de curso ou área, e vice-versa. Títulos já escolhidos em
   * qualquer mural não entram como semelhantes; eles aparecem pelos escolhidos.
   */
  function similarBooks(wallBookIds: readonly string[]): Book[] {
    const picked: Book[] = []
    const seen = new Set(selectedBookIds())
    for (const bookId of [...wallBookIds].reverse()) {
      for (const book of similarByBook.value.get(bookId) ?? []) {
        if (seen.has(book.id)) {
          continue
        }
        seen.add(book.id)
        picked.push(book)
        if (picked.length >= SIMILAR_CANDIDATE_LIMIT) {
          return picked
        }
      }
    }
    return picked
  }

  /** No mural por gênero, só entram livros literários do gênero em exibição. */
  function matchesGenre(book: Book): boolean {
    if (step.value !== 'genres') {
      return true
    }
    if (activeFilter.value.kind === 'genre') {
      return book.genreIds.includes(activeFilter.value.id)
    }
    return book.genreIds.length > 0
  }

  /** Gêneros aceitos nos semelhantes: os do recorte ou todos, no mural por gênero. */
  function similarGenreIds(): string[] {
    if (step.value !== 'genres') {
      return []
    }
    if (activeFilter.value.kind === 'genre') {
      return [activeFilter.value.id]
    }
    return genres.value.map((genre) => genre.id)
  }

  /** Garante que os títulos escolhidos nunca saiam da parede por causa do limite. */
  function keepSelected(books: Book[], selectedIds: readonly string[]): Book[] {
    const wanted = new Set(selectedIds)
    const visible = books.slice(0, CANDIDATE_LIMIT)
    const visibleIds = new Set(visible.map((book) => book.id))
    for (const bookId of selectedIds) {
      if (visibleIds.has(bookId)) {
        continue
      }
      const book = selectedBooks.value.find((item) => item.id === bookId)
      if (book) {
        visible.push(book)
        visibleIds.add(book.id)
      }
    }
    while (visible.length > CANDIDATE_LIMIT) {
      let removable = -1
      for (let index = visible.length - 1; index >= 0; index -= 1) {
        const book = visible[index]
        if (book && !wanted.has(book.id)) {
          removable = index
          break
        }
      }
      if (removable < 0) {
        break
      }
      visible.splice(removable, 1)
    }
    return visible
  }

  /**
   * Títulos do mural por gênero, no máximo `CANDIDATE_LIMIT`. Escolhidos de outro
   * recorte vêm primeiro e ocupam o lugar dos últimos candidatos, para continuarem
   * à vista; os que já estão no recorte ficam no lugar, sem pular para o topo ao
   * serem tocados. Os semelhantes dos escolhidos entram logo depois deles.
   */
  const genreVisibleBooks = computed(() => {
    const candidates = (genreCandidates.value.get(genreKey(activeFilter.value)) ?? [])
      .filter(matchesGenre)
    const candidateIds = new Set(candidates.map((book) => book.id))
    const similar = similarBooks(draft.value.seedBookIds).filter(matchesGenre)
    const similarIds = new Set(similar.map((book) => book.id))
    const kept = selectedBooks.value.filter(
      (book) =>
        draft.value.seedBookIds.includes(book.id) &&
        !candidateIds.has(book.id) &&
        !similarIds.has(book.id),
    )
    const rest = candidates.filter((book) => !similarIds.has(book.id))
    return keepSelected([...kept, ...similar, ...rest], draft.value.seedBookIds)
  })

  /**
   * Títulos do mural de curso ou área: os opcionais já escolhidos vêm primeiro e
   * os obrigatórios saem da lista, porque já fazem parte do perfil. Os semelhantes
   * dos escolhidos entram logo depois.
   */
  const studyVisibleBooks = computed(() => {
    const requiredIds = new Set(draft.value.seedBookIds)
    const candidates = (studyCandidatesByKey.value.get(studyKey.value) ?? [])
      .filter((book) => !requiredIds.has(book.id))
    const candidateIds = new Set(candidates.map((book) => book.id))
    const similar = similarBooks(draft.value.studyBookIds)
    const similarIds = new Set(similar.map((book) => book.id))
    const kept = selectedBooks.value.filter(
      (book) =>
        draft.value.studyBookIds.includes(book.id) &&
        !candidateIds.has(book.id) &&
        !similarIds.has(book.id),
    )
    const rest = candidates.filter((book) => !similarIds.has(book.id))
    return keepSelected([...kept, ...similar, ...rest], draft.value.studyBookIds)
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

  /**
   * Carrega os semelhantes de um livro escolhido, sem mexer nos demais
   * candidatos do mural. Falhas e cancelamentos são silenciosos: a parede segue
   * com o recorte atual.
   */
  async function loadSimilar(bookId: string): Promise<void> {
    if (similarByBook.value.has(bookId) || similarPending.has(bookId)) {
      return
    }
    similarPending.add(bookId)
    const controller = new AbortController()
    similarControllers.set(bookId, controller)
    const visibleIds = new Set([
      ...selectedBookIds(),
      ...genreSeenIds.value,
      ...studySeenIds.value,
      ...genreVisibleBooks.value.map((book) => book.id),
      ...studyVisibleBooks.value.map((book) => book.id),
      ...([...similarByBook.value.values()].flat().map((book) => book.id)),
    ])
    try {
      const loaded = await getSimilarCandidates(
        bookId,
        [...visibleIds].slice(0, CANDIDATE_EXCLUSION_LIMIT),
        similarGenreIds(),
        controller.signal,
      )
      similarByBook.value = new Map(similarByBook.value).set(bookId, loaded)
    } catch (error) {
      if (!isCancel(error)) {
        // Sem semelhantes, a parede continua com os candidatos do recorte.
      }
    } finally {
      similarPending.delete(bookId)
      similarControllers.delete(bookId)
    }
  }

  /** O que a API recebe para cada recorte do mural por gênero. */
  function genreInterestsFor(filter: CandidateFilter): CandidateInterests {
    const excludeIds = onboardingExclusions(genreSeenIds.value)
    if (filter.kind === 'genre') {
      return { genreIds: [filter.id], areaIds: [], courseIds: [], excludeIds }
    }
    // "Todos" mistura os gêneros literários; curso e área ficam para a etapa
    // opcional, para o mural por gênero não mostrar títulos técnicos.
    return {
      genreIds: genres.value.map((genre) => genre.id),
      areaIds: [],
      courseIds: [],
      excludeIds,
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
      genreSeenIds.value = rememberSeen(genreSeenIds.value, loaded)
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
        {
          genreIds: [],
          areaIds: draft.value.areaIds,
          courseIds: draft.value.courseIds,
          excludeIds: onboardingExclusions(studySeenIds.value),
        },
        studyController.signal,
        STUDY_CANDIDATE_LIMIT,
        studySeed.value ?? undefined,
      )
      studyCandidatesByKey.value = new Map(studyCandidatesByKey.value).set(key, loaded)
      studySeenIds.value = rememberSeen(studySeenIds.value, loaded)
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
    draft.value = {
      ...draft.value,
      seedBookIds: toggleValue(draft.value.seedBookIds, bookId),
      // Um título obrigatório não conta também como escolha opcional.
      studyBookIds: isSelected
        ? draft.value.studyBookIds
        : draft.value.studyBookIds.filter((id) => id !== bookId),
    }
    if (!isSelected) {
      void loadSimilar(bookId)
    }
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
    if (!isSelected) {
      void loadSimilar(bookId)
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

  // Busca o recorte atual quando as opções terminam de carregar e a cada troca
  // de recorte. Áreas e cursos só valem para o mural opcional.
  watch([status, step, activeFilter], ([loadStatus, currentStep]) => {
    if (loadStatus === 'ready' && currentStep === 'genres') {
      void loadGenreCandidates()
    }
  })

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
    for (const controller of similarControllers.values()) {
      controller.abort()
    }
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
