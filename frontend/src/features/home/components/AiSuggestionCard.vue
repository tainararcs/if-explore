<!--
  Card compacto de uma sugestão da IA: capa em miniatura à esquerda, categoria,
  título, autoria e um trecho da sinopse. O rodapé alinha a disponibilidade e o
  atalho "Ver livro". O título cobre o card inteiro como área de clique.
-->
<template>
  <article class="rec-card">
    <div class="rec-card__cover">
      <BookCover
        :book="item.book"
        decorative
        contain
      />
    </div>

    <div class="rec-card__body">
      <p
        v-if="category"
        class="rec-card__category"
      >
        {{ category }}
      </p>
      <h3 class="rec-card__title">
        <RouterLink
          :to="`/books/${item.book.id}`"
          class="rec-card__link"
        >
          {{ item.book.title }}
          <span class="sr-only"> — {{ t('home.ai.viewBook') }}</span>
        </RouterLink>
      </h3>
      <p
        v-if="meta"
        class="rec-card__meta"
      >
        {{ meta }}
      </p>

      <div
        v-if="hook"
        class="rec-card__hook-row"
      >
        <IconSparkle
          class="rec-card__hook-icon"
          aria-hidden="true"
        />
        <p class="rec-card__hook">
          {{ hook }}
        </p>
      </div>

      <footer class="rec-card__footer">
        <AvailabilityBadge
          class="rec-card__availability"
          :book="item.book"
          compact
        />
        <span
          class="rec-card__cta"
          aria-hidden="true"
        >
          {{ t('home.ai.viewBook') }}
          <IconArrowRight class="rec-card__arrow" />
        </span>
      </footer>
    </div>
  </article>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import AvailabilityBadge from '../../../components/AvailabilityBadge.vue'
import BookCover from '../../../components/BookCover.vue'
import IconArrowRight from '../../../components/icons/IconArrowRight.vue'
import IconSparkle from '../../../components/icons/IconSparkle.vue'
import { formatAuthors, synopsisHook } from '../../../lib/catalog-format'
import type { AiSuggestion } from '../models/ai-suggestions'

interface Props {
  item: AiSuggestion
  /** Nome da área do livro, usado como categoria quando não há gênero conhecido. */
  areaName?: string
  /** Nome de cada gênero pelo id, para a linha de categoria. */
  genreNames: ReadonlyMap<string, string>
}

const props = withDefaults(defineProps<Props>(), {
  areaName: '',
})

const { t } = useI18n()

const category = computed(() => {
  const genres = [
    ...new Set(
      props.item.book.genreIds
        .map((id) => props.genreNames.get(id))
        .filter((name): name is string => name !== undefined),
    ),
  ].slice(0, 2)
  return genres.length > 0 ? genres.join(' · ') : props.areaName || null
})

const meta = computed(() => {
  const parts: string[] = []
  const authors = formatAuthors(props.item.book.authors)
  if (authors) {
    parts.push(authors)
  }
  if (props.item.book.year !== null) {
    parts.push(String(props.item.book.year))
  }
  return parts.join(' · ')
})

// A IA escreve o gancho a partir da sinopse. Na seleção por regras, o card usa um
// trecho curto da própria sinopse.
const hook = computed(
  () => props.item.hook?.trim() || synopsisHook(props.item.book.synopsis ?? ''),
)
</script>

<style scoped>
.rec-card {
  position: relative;
  display: grid;
  grid-template-columns: 96px minmax(0, 1fr);
  gap: var(--space-3);
  width: 100%;
  padding: var(--space-3);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-surface);
  color: var(--color-text);
}

.rec-card__cover {
  align-self: center;
  min-width: 0;
}

.rec-card__body {
  display: flex;
  min-width: 0;
  height: 100%;
  flex-direction: column;
}

.rec-card__category {
  margin: 0;
  color: var(--color-primary);
  font-size: var(--text-caption);
  font-weight: 600;
  letter-spacing: 0.08em;
  line-height: 1.4;
  text-transform: uppercase;
}

.rec-card__title {
  margin: var(--space-1) 0 0;
  color: var(--color-text);
  font-family: var(--font-display);
  font-size: var(--text-h3);
  font-weight: 700;
  line-height: 1.25;
  overflow-wrap: anywhere;
}

/* O texto do título é o link; o pseudo-elemento estende a área de clique ao card. */
.rec-card__link {
  color: inherit;
  text-decoration: none;
}

.rec-card__link::after {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: inherit;
}

.rec-card__meta {
  margin: var(--space-1) 0 0;
  overflow: hidden;
  color: var(--color-text-muted);
  font-size: var(--text-caption);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.rec-card__hook-row {
  display: flex;
  align-items: flex-start;
  gap: var(--space-1);
  margin-top: var(--space-2);
}

.rec-card__hook-icon {
  width: 14px;
  height: 14px;
  flex-shrink: 0;
  margin-top: 0.35em;
  color: var(--color-primary);
}

.rec-card__hook {
  min-width: 0;
  margin: 0;
  color: var(--color-text);
  font-family: var(--font-display);
  font-size: var(--text-small);
  line-height: 1.5;
  overflow-wrap: anywhere;
}

.rec-card__footer {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: var(--space-1) var(--space-2);
  margin-top: auto;
  padding-top: var(--space-3);
  border-top: 1px solid var(--color-border);
}

.rec-card__availability {
  pointer-events: none;
}

.rec-card__cta {
  display: inline-flex;
  align-items: center;
  gap: var(--space-1);
  margin-inline-start: auto;
  color: var(--color-primary);
  font-size: var(--text-caption);
  font-weight: 600;
  line-height: 1.4;
  white-space: nowrap;
}

.rec-card__arrow {
  width: 16px;
  height: 16px;
}

@media (min-width: 1200px) {
  .rec-card {
    grid-template-columns: 112px minmax(0, 1fr);
    gap: var(--space-4);
    padding: var(--space-4);
    height: 100%;
  }
}

/* O foco do link é desenhado no card inteiro, que é a área clicável real. */
.rec-card:has(.rec-card__link:focus-visible) {
  outline: 2px solid var(--color-focus);
  outline-offset: 2px;
}

@supports selector(:has(*)) {
  .rec-card__link:focus-visible {
    outline: none;
  }
}

@media (hover: hover) {
  .rec-card:hover {
    border-color: color-mix(in srgb, var(--color-primary) 55%, var(--color-border));
  }

  .rec-card:hover .rec-card__cta {
    color: var(--color-primary-hover);
    text-decoration: underline;
  }
}

@media (prefers-reduced-motion: no-preference) {
  .rec-card {
    transition: border-color var(--duration-fast) var(--ease-standard);
  }

  .rec-card__cover :deep(.book-cover) {
    transition: transform var(--duration-fast) var(--ease-standard);
  }

  .rec-card__cta {
    transition: color var(--duration-fast) var(--ease-standard);
  }

  .rec-card__arrow {
    transition: transform var(--duration-fast) var(--ease-standard);
  }

  @media (hover: hover) {
    .rec-card:hover .rec-card__cover :deep(.book-cover) {
      transform: translateY(-2px);
    }

    .rec-card:hover .rec-card__arrow {
      transform: translateX(2px);
    }
  }

  .rec-card:active .rec-card__cta {
    color: var(--color-primary-hover);
  }
}
</style>
