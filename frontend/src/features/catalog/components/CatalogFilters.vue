<!--
  Filtros do catálogo: tipo, disponibilidade, área, curso (por nível), gênero,
  idioma e ano de publicação. Cada mudança vale na hora.
-->
<template>
  <div class="flex flex-col gap-8">
    <fieldset class="filter-group">
      <legend class="filter-legend">
        {{ t('catalog.filters.type') }}
      </legend>
      <div class="flex flex-wrap gap-2">
        <SelectableChip
          v-for="type in BOOK_TYPES"
          :key="type"
          size="small"
          :selected="state.types.includes(type)"
          @toggle="emit('update', { types: toggled(state.types, type) })"
        >
          {{ t(`catalog.filters.types.${type}`) }}
        </SelectableChip>
      </div>
    </fieldset>

    <fieldset class="filter-group">
      <legend class="filter-legend">
        {{ t('catalog.filters.availability') }}
      </legend>
      <div class="flex flex-wrap gap-2">
        <SelectableChip
          size="small"
          :selected="state.availableOnly"
          @toggle="emit('update', { availableOnly: !state.availableOnly })"
        >
          {{ t('catalog.filters.availableOnly') }}
        </SelectableChip>
      </div>
    </fieldset>

    <fieldset
      v-if="areas.length > 0"
      class="filter-group"
    >
      <legend class="filter-legend">
        {{ t('catalog.filters.area') }}
      </legend>
      <div class="flex flex-wrap gap-2">
        <SelectableChip
          v-for="area in areas"
          :key="area.id"
          size="small"
          :selected="state.areaIds.includes(area.id)"
          @toggle="emit('update', { areaIds: toggled(state.areaIds, area.id) })"
        >
          {{ area.name }}
        </SelectableChip>
      </div>
    </fieldset>

    <fieldset
      v-if="courseGroups.length > 0"
      class="filter-group"
    >
      <legend class="filter-legend">
        {{ t('catalog.filters.course') }}
      </legend>
      <div
        v-for="group in courseGroups"
        :key="group.level"
        class="mt-3 first-of-type:mt-0"
      >
        <p class="m-0 mb-2 text-caption text-text-muted">
          {{ t(`courseLevels.${group.level}`) }}
        </p>
        <div class="flex flex-wrap gap-2">
          <SelectableChip
            v-for="course in group.courses"
            :key="course.id"
            size="small"
            :selected="state.courseIds.includes(course.id)"
            :title="course.name"
            @toggle="emit('update', { courseIds: toggled(state.courseIds, course.id) })"
          >
            {{ course.name }}
          </SelectableChip>
        </div>
      </div>
    </fieldset>

    <fieldset
      v-if="genres.length > 0"
      class="filter-group"
    >
      <legend class="filter-legend">
        {{ t('catalog.filters.genre') }}
      </legend>
      <div class="flex flex-wrap gap-2">
        <SelectableChip
          v-for="genre in genres"
          :key="genre.id"
          size="small"
          :selected="state.genreIds.includes(genre.id)"
          @toggle="emit('update', { genreIds: toggled(state.genreIds, genre.id) })"
        >
          {{ genre.name }}
        </SelectableChip>
      </div>
    </fieldset>

    <fieldset
      v-if="languageOptions.length > 0"
      class="filter-group"
    >
      <legend class="filter-legend">
        {{ t('catalog.filters.language') }}
      </legend>
      <div class="flex flex-wrap gap-2">
        <SelectableChip
          v-for="language in languageOptions"
          :key="language"
          size="small"
          :selected="state.languages.includes(language)"
          @toggle="emit('update', { languages: toggled(state.languages, language) })"
        >
          {{ language }}
        </SelectableChip>
      </div>
    </fieldset>

    <fieldset class="filter-group">
      <legend class="filter-legend">
        {{ t('catalog.filters.year') }}
      </legend>
      <form
        class="flex items-end gap-3"
        @submit.prevent="applyYears"
      >
        <label class="flex min-w-0 flex-1 flex-col gap-1 text-small">
          {{ t('catalog.filters.yearFrom') }}
          <input
            v-model="yearFrom"
            class="year-input"
            type="number"
            inputmode="numeric"
            :min="MIN_YEAR"
            :max="maxYear"
            :placeholder="String(MIN_YEAR)"
            @change="applyYears"
          >
        </label>
        <label class="flex min-w-0 flex-1 flex-col gap-1 text-small">
          {{ t('catalog.filters.yearTo') }}
          <input
            v-model="yearTo"
            class="year-input"
            type="number"
            inputmode="numeric"
            :min="MIN_YEAR"
            :max="maxYear"
            :placeholder="String(maxYear)"
            @change="applyYears"
          >
        </label>
      </form>
    </fieldset>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import SelectableChip from '../../../components/SelectableChip.vue'
import { COURSE_LEVELS, type Course, type KnowledgeArea, type LiteraryGenre } from '../../../models/taxonomy'
import { BOOK_TYPES } from '../../../services/catalog-service'
import type { CatalogState } from '../models/catalog-filters'

interface Props {
  state: CatalogState
  areas: KnowledgeArea[]
  courses: Course[]
  genres: LiteraryGenre[]
  /** Idiomas do acervo, do com mais livros ao com menos. */
  languages: string[]
}

const props = defineProps<Props>()

const emit = defineEmits<{
  update: [changes: Partial<CatalogState>]
}>()

const { t } = useI18n()

// O acervo tem títulos do século XVIII; o campo aceita qualquer ano até o atual.
const MIN_YEAR = 1700
const maxYear = new Date().getFullYear()

function toggled<T extends string>(items: readonly T[], item: T): T[] {
  return items.includes(item) ? items.filter((value) => value !== item) : [...items, item]
}

const courseGroups = computed(() =>
  COURSE_LEVELS.map((level) => ({
    level,
    courses: props.courses.filter((course) => course.level === level),
  })).filter((group) => group.courses.length > 0),
)

/** Idiomas do acervo e, se a URL trouxer um que não está entre eles, ele também. */
const languageOptions = computed(() => [
  ...props.languages,
  ...props.state.languages.filter((language) => !props.languages.includes(language)),
])

// O v-model de um campo numérico entrega número quando o texto é um número válido.
const yearFrom = ref<string | number>(props.state.yearFrom ?? '')
const yearTo = ref<string | number>(props.state.yearTo ?? '')

watch(
  () => [props.state.yearFrom, props.state.yearTo] as const,
  ([from, to]) => {
    yearFrom.value = from ?? ''
    yearTo.value = to ?? ''
  },
)

function parseYear(value: string | number): number | null {
  const year = Number(value)
  return String(value).trim() === '' || !Number.isInteger(year) ? null : Math.min(Math.max(year, 0), 9999)
}

/** Aplica a faixa de anos; se vier invertida, troca as pontas. */
function applyYears(): void {
  let from = parseYear(yearFrom.value)
  let to = parseYear(yearTo.value)
  if (from !== null && to !== null && from > to) {
    ;[from, to] = [to, from]
  }
  if (from !== props.state.yearFrom || to !== props.state.yearTo) {
    emit('update', { yearFrom: from, yearTo: to })
  }
}
</script>

<style scoped>
.filter-group {
  margin: 0;
  min-width: 0;
  border: 0;
  padding: 0;
}

.filter-legend {
  margin-bottom: var(--space-3);
  padding: 0;
  font-family: var(--font-body);
  font-size: var(--text-small);
  font-weight: 600;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: var(--color-text-muted);
}

.year-input {
  min-height: 44px;
  width: 100%;
  border: 1.5px solid var(--color-border-strong);
  border-radius: var(--radius-sm);
  background: var(--color-surface);
  padding: 0 var(--space-3);
  color: var(--color-text);
  font: inherit;
}

.year-input:hover {
  border-color: var(--color-primary-hover);
}
</style>
