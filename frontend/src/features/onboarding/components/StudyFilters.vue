<!--
  Recorte do mural de curso ou área do onboarding, por divulgação progressiva:
  as áreas do conhecimento ficam sempre à vista e os cursos só aparecem depois de
  uma área escolhida, agrupados por nível. Tudo quebra linha, sem rolagem
  horizontal, para nenhuma opção ficar escondida.
-->
<template>
  <div class="grid gap-4">
    <fieldset class="m-0 min-w-0 border-0 p-0">
      <legend class="eyebrow mb-2 w-full p-0">
        {{ t('onboarding.study.areasTitle') }}
      </legend>
      <div class="-mx-(--gutter) flex gap-2 overflow-x-auto px-(--gutter) py-1 [scrollbar-width:none] *:shrink-0 md:mx-0 md:flex-wrap md:overflow-visible md:px-0">
        <SelectableChip
          v-for="area in areas"
          :key="area.id"
          size="small"
          :selected="selectedAreaIds.includes(area.id)"
          :title="area.name"
          @toggle="emit('toggleArea', area.id)"
        >
          {{ area.name }}
        </SelectableChip>
      </div>
    </fieldset>

    <fieldset
      v-if="selectedAreaIds.length === 0"
      class="m-0 min-w-0 border-0 p-0"
    >
      <legend class="eyebrow mb-2 w-full p-0">
        {{ t('onboarding.study.coursesTitle') }}
      </legend>
      <p class="m-0 text-small text-text-muted">
        {{ t('onboarding.study.coursesHint') }}
      </p>
    </fieldset>

    <template v-else-if="courseGroups.length > 0">
      <fieldset
        v-for="group in courseGroups"
        :key="group.level"
        class="m-0 min-w-0 border-0 p-0"
      >
        <legend class="eyebrow mb-2 w-full p-0">
          {{ t(`courseLevels.${group.level}`) }}
        </legend>
        <div class="-mx-(--gutter) flex gap-2 overflow-x-auto px-(--gutter) py-1 [scrollbar-width:none] *:shrink-0 md:mx-0 md:flex-wrap md:overflow-visible md:px-0">
          <SelectableChip
            v-for="course in group.courses"
            :key="course.id"
            size="small"
            :selected="selectedCourseIds.includes(course.id)"
            :title="course.name"
            @toggle="emit('toggleCourse', course.id)"
          >
            {{ displayName(course) }}
          </SelectableChip>
        </div>
      </fieldset>
    </template>

    <p
      v-else
      class="m-0 text-small text-text-muted"
    >
      {{ t('onboarding.study.coursesNone') }}
    </p>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import SelectableChip from '../../../components/SelectableChip.vue'
import {
  COURSE_LEVELS,
  type Course,
  type KnowledgeArea,
} from '../../../models/taxonomy'
import { courseDisplayNames } from '../models/course-labels'

interface Props {
  areas: KnowledgeArea[]
  courses: Course[]
  selectedAreaIds: string[]
  selectedCourseIds: string[]
}

const props = defineProps<Props>()

const emit = defineEmits<{
  toggleArea: [areaId: string]
  toggleCourse: [courseId: string]
}>()

const { t } = useI18n()

const displayNames = computed(() => courseDisplayNames(props.courses))

/** Cursos das áreas escolhidas, por nível, em ordem alfabética do nome exibido. */
const courseGroups = computed(() =>
  COURSE_LEVELS.map((level) => ({
    level,
    courses: props.courses
      .filter(
        (course) =>
          props.selectedAreaIds.includes(course.areaId) && course.level === level,
      )
      .sort((a, b) => displayName(a).localeCompare(displayName(b), 'pt-BR')),
  })).filter((group) => group.courses.length > 0),
)

function displayName(course: Course): string {
  return displayNames.value.get(course.id) ?? course.name
}
</script>
