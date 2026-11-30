<!--
  Recorte do mural de curso ou área do onboarding: áreas do conhecimento e cursos
  do campus, em chips que marcam o perfil e mudam os títulos do mural. No celular
  cada grupo rola na horizontal; a partir de md, quebra linha.
-->
<template>
  <div class="grid gap-4">
    <fieldset class="m-0 min-w-0 border-0 p-0">
      <legend class="eyebrow float-left mb-2 w-full p-0">
        {{ t('onboarding.study.areasTitle') }}
      </legend>
      <div class="clear-both -mx-(--gutter) flex gap-2 overflow-x-auto px-(--gutter) py-1 [scrollbar-width:none] *:shrink-0 md:mx-0 md:flex-wrap md:overflow-visible md:px-0">
        <SelectableChip
          v-for="area in areas"
          :key="area.id"
          size="small"
          :selected="selectedAreaIds.includes(area.id)"
          @toggle="emit('toggleArea', area.id)"
        >
          {{ area.name }}
        </SelectableChip>
      </div>
    </fieldset>

    <fieldset class="m-0 min-w-0 border-0 p-0">
      <legend class="eyebrow float-left mb-2 w-full p-0">
        {{ t('onboarding.study.coursesTitle') }}
      </legend>
      <div class="clear-both -mx-(--gutter) flex gap-2 overflow-x-auto px-(--gutter) py-1 [scrollbar-width:none] *:shrink-0 md:mx-0 md:flex-wrap md:overflow-visible md:px-0">
        <SelectableChip
          v-for="course in courses"
          :key="course.id"
          size="small"
          :selected="selectedCourseIds.includes(course.id)"
          @toggle="emit('toggleCourse', course.id)"
        >
          {{ course.name }}
        </SelectableChip>
      </div>
    </fieldset>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import SelectableChip from '../../../components/SelectableChip.vue'
import type { Course, KnowledgeArea } from '../../../models/taxonomy'

interface Props {
  areas: KnowledgeArea[]
  courses: Course[]
  selectedAreaIds: string[]
  selectedCourseIds: string[]
}

defineProps<Props>()

const emit = defineEmits<{
  toggleArea: [areaId: string]
  toggleCourse: [courseId: string]
}>()

const { t } = useI18n()
</script>
