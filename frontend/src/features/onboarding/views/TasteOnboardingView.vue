<!--
  Onboarding "Descobrir minhas leituras" em duas telas: o mural por gênero, com
  três títulos obrigatórios, e o mural opcional de curso ou área, com até três
  títulos a mais. Os gêneros das preferências são deduzidos dos títulos
  obrigatórios escolhidos.
-->
<template>
  <div class="flex min-h-dvh flex-col">
    <AppHeader focus />

    <main class="flex-1 overflow-x-clip pb-12">
      <div
        v-if="step === 'genres' || status !== 'ready'"
        class="container pt-2 sm:pt-4"
      >
        <RouterLink
          v-if="step === 'genres'"
          to="/"
          class="button button--ghost button--small -ms-3 px-3"
        >
          <IconArrowLeft class="size-5" />
          {{ t('onboarding.back') }}
        </RouterLink>
        <RouterLink
          v-else
          to="/onboarding"
          class="button button--ghost button--small -ms-3 px-3"
        >
          <IconArrowLeft class="size-5" />
          {{ t('onboarding.study.back') }}
        </RouterLink>
      </div>

      <div
        v-if="status === 'loading'"
        class="container pt-4"
        role="status"
      >
        <span class="sr-only">{{ t('onboarding.loading') }}</span>
        <div
          class="grid gap-4"
          aria-hidden="true"
        >
          <span class="skeleton h-10 max-w-[480px] rounded-sm" />
          <span class="skeleton h-10 rounded-pill" />
          <span class="skeleton h-14 rounded-md" />
        </div>
      </div>

      <div
        v-else-if="status === 'error'"
        class="container pt-4"
        role="alert"
      >
        <p class="mb-4 text-danger">
          {{ t('onboarding.error') }}
        </p>
        <button
          type="button"
          class="button button--secondary"
          @click="load"
        >
          {{ t('onboarding.retry') }}
        </button>
      </div>

      <section
        v-else-if="step === 'genres'"
        class="container pt-4"
        aria-labelledby="onboarding-title"
      >
        <h1
          id="onboarding-title"
          ref="stepTitle"
          tabindex="-1"
          class="focus:outline-none"
        >
          {{ t('onboarding.genres.title') }}
        </h1>
        <p class="mt-2 text-text-muted">
          {{ t('onboarding.genres.helper') }}
        </p>

        <div class="mt-5 grid gap-3">
          <CandidateFilters
            :genres="genres"
            :active="activeFilter"
            @select="selectFilter"
          />

          <RouterLink
            to="/onboarding?step=areas"
            class="flex w-full cursor-pointer items-center gap-3 rounded-md border-[1.5px] border-primary bg-primary-soft px-4 py-3 text-left text-on-primary-soft no-underline transition-[border-color] duration-(--duration-fast) ease-standard hover:border-primary-hover sm:max-w-[480px]"
          >
            <IconLibrary
              class="size-6 shrink-0"
              aria-hidden="true"
            />
            <span class="grid min-w-0 flex-1 gap-0.5">
              <span class="eyebrow">{{ t('onboarding.study.entryEyebrow') }}</span>
              <span class="font-semibold">{{ t('onboarding.study.entryTitle') }}</span>
              <span class="text-small">{{ t('onboarding.study.entryHelper') }}</span>
            </span>
            <IconArrowRight class="size-5 shrink-0" />
          </RouterLink>
        </div>

        <BookWall
          class="mt-6"
          :books="genreVisibleBooks"
          :selected-ids="draft.seedBookIds"
          :limit-reached="isComplete"
          :status="genreCandidatesStatus"
          @toggle-book="toggleSeedBook"
          @retry="loadGenreCandidates"
        />

        <div
          v-if="genreCandidatesStatus !== 'error'"
          class="mt-6 flex flex-col items-center gap-2"
        >
          <p
            v-if="genreMoreError"
            class="m-0 text-small text-danger"
            role="alert"
          >
            {{ t('onboarding.books.moreError') }}
          </p>
          <button
            type="button"
            class="button button--secondary"
            :disabled="genreCandidatesStatus === 'loading'"
            @click="refreshGenreCandidates"
          >
            {{ t('onboarding.books.more') }}
          </button>
        </div>
      </section>

      <section
        v-else
        class="container pt-4"
        aria-labelledby="onboarding-title"
      >
        <h1
          id="onboarding-title"
          ref="stepTitle"
          tabindex="-1"
          class="focus:outline-none"
        >
          {{ t('onboarding.study.title') }}
        </h1>
        <p class="mt-2 text-text-muted">
          {{ t('onboarding.study.helper') }}
        </p>

        <StudyFilters
          class="mt-5"
          :areas="areas"
          :courses="courses"
          :selected-area-ids="draft.areaIds"
          :selected-course-ids="draft.courseIds"
          @toggle-area="toggleArea"
          @toggle-course="toggleCourse"
        />

        <BookWall
          class="mt-6"
          :books="studyVisibleBooks"
          :selected-ids="draft.studyBookIds"
          :limit-reached="isStudyFull"
          :status="studyCandidatesStatus"
          @toggle-book="toggleStudyBook"
          @retry="loadStudyCandidates"
        />

        <div
          v-if="studyCandidatesStatus !== 'error'"
          class="mt-6 flex flex-col items-center gap-2"
        >
          <p
            v-if="studyMoreError"
            class="m-0 text-small text-danger"
            role="alert"
          >
            {{ t('onboarding.books.moreError') }}
          </p>
          <button
            type="button"
            class="button button--secondary"
            :disabled="studyCandidatesStatus === 'loading'"
            @click="refreshStudyCandidates"
          >
            {{ t('onboarding.books.more') }}
          </button>
        </div>
      </section>
    </main>

    <OnboardingActionBar v-if="status === 'ready'">
      <template #hint>
        <span
          class="inline-flex items-center gap-3 font-semibold"
          :class="attempted && !isComplete ? 'text-danger' : 'text-text'"
        >
          <span
            class="inline-flex gap-1"
            aria-hidden="true"
          >
            <span
              v-for="slot in dotCount"
              :key="slot"
              class="size-2.5 rounded-[50%] border-[1.5px] border-primary transition-[background-color] duration-(--duration-fast) ease-standard"
              :class="{ 'bg-primary': slot <= filledDots }"
            />
          </span>
          {{ hint }}
        </span>
      </template>

      <RouterLink
        v-if="step === 'areas'"
        to="/onboarding"
        class="button"
        :class="hasStudySelection ? 'button--primary' : 'button--secondary'"
      >
        {{ hasStudySelection ? t('onboarding.study.finish') : t('onboarding.back') }}
      </RouterLink>
      <button
        v-else
        type="button"
        class="button button--primary"
        @click="complete"
      >
        {{ t('onboarding.recommend') }}
        <span class="button__arrow"><IconArrowRight /></span>
      </button>
    </OnboardingActionBar>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, ref, useTemplateRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import AppHeader from '../../../components/AppHeader.vue'
import IconArrowLeft from '../../../components/icons/IconArrowLeft.vue'
import IconArrowRight from '../../../components/icons/IconArrowRight.vue'
import IconLibrary from '../../../components/icons/IconLibrary.vue'
import {
  OPTIONAL_STUDY_BOOKS,
  REQUIRED_SEED_BOOKS,
} from '../../../models/reading-preferences'
import BookWall from '../components/BookWall.vue'
import CandidateFilters from '../components/CandidateFilters.vue'
import OnboardingActionBar from '../components/OnboardingActionBar.vue'
import StudyFilters from '../components/StudyFilters.vue'
import {
  useTasteOnboarding,
  type OnboardingStep,
} from '../composables/useTasteOnboarding'

const { t } = useI18n()
const route = useRoute()
const router = useRouter()

// A etapa fica na URL (`?step=areas`) para o histórico do navegador voltar ao
// mural por gênero em vez de sair do onboarding.
const step = computed<OnboardingStep>(() =>
  route.query.step === 'areas' ? 'areas' : 'genres',
)

const {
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
} = useTasteOnboarding(step)

const stepTitle = useTemplateRef<HTMLHeadingElement>('stepTitle')
// Marca que a pessoa tentou concluir sem os três títulos obrigatórios.
const attempted = ref(false)

const dotCount = computed(() =>
  step.value === 'areas' ? OPTIONAL_STUDY_BOOKS : REQUIRED_SEED_BOOKS,
)
const filledDots = computed(() =>
  step.value === 'areas' ? studyCount.value : draft.value.seedBookIds.length,
)
const hint = computed(() => {
  if (!isComplete.value) {
    return step.value === 'areas'
      ? t('onboarding.study.missingRequired', missingBooks.value)
      : t('onboarding.books.missing', missingBooks.value)
  }
  if (step.value === 'areas') {
    return t('onboarding.study.chosen', { n: studyCount.value })
  }
  return t('onboarding.books.complete')
})

/** Se a pessoa já marcou curso, área ou título opcional nesta etapa opcional. */
const hasStudySelection = computed(
  () =>
    studyCount.value > 0 ||
    draft.value.areaIds.length > 0 ||
    draft.value.courseIds.length > 0,
)

function complete(): void {
  if (finish()) {
    void router.push('/home')
    return
  }
  attempted.value = true
}

// A troca de etapa leva o foco ao título (e a página ao topo).
watch(step, async () => {
  await nextTick()
  stepTitle.value?.focus()
})

onMounted(load)
</script>
