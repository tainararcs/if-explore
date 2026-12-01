<!--
  Card editorial de uma sugestão da IA: capa, categoria, título, autoria e uma
  chamada curta da sinopse. No celular fica em coluna; a partir de 1200px, com os
  três cards em uma linha, a capa vai para a esquerda. O título cobre o card
  inteiro como área de clique.
-->
<template>
  <article class="rec-card">
    <div class="rec-card__cover">
      <BookCover
        :book="item.book"
        decorative
        contain
      />
      <AvailabilityBadge
        class="rec-card__availability"
        :book="item.book"
        compact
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
          <span class="sr-only"> — {{ t('home.ai.discover') }}</span>
        </RouterLink>
      </h3>
      <p
        v-if="meta"
        class="rec-card__meta"
      >
        {{ meta }}
      </p>

      <template v-if="hook">
        <hr class="rec-card__divider">
        <div class="rec-card__hook-row">
          <IconSparkle
            class="rec-card__hook-icon"
            aria-hidden="true"
          />
          <p class="rec-card__hook">
            {{ hook }}
          </p>
        </div>
      </template>

      <div class="rec-card__actions">
        <span
          class="rec-card__cta"
          aria-hidden="true"
        >
          {{ t('home.ai.discover') }}
          <IconArrowRight class="rec-card__arrow" />
        </span>
      </div>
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
import { formatAuthors } from '../../../lib/catalog-format'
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

// A chamada vem da sinopse do acervo. Sem sinopse, o motivo da IA ainda é um
// texto real sobre o livro e evita um card sem o bloco editorial.
const hook = computed(() => {
  const synopsis = props.item.book.synopsis?.trim()
  if (synopsis) {
    return synopsis
  }
  return props.item.reason?.trim() || null
})
</script>

<style scoped>
.rec-card {
  position: relative;
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--space-4);
  width: 100%;
  padding: var(--space-4);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-surface);
  color: var(--color-text);
}

.rec-card__cover {
  position: relative;
  min-width: 0;
}

.rec-card__availability {
  position: absolute;
  top: var(--space-3);
  left: var(--space-3);
  z-index: 1;
  pointer-events: none;
}

.rec-card__body {
  display: flex;
  min-width: 0;
  flex-direction: column;
}

.rec-card__category {
  margin: 0;
  overflow: hidden;
  color: var(--color-primary);
  font-size: var(--text-caption);
  font-weight: 600;
  letter-spacing: 0.12em;
  line-height: 1.4;
  text-overflow: ellipsis;
  text-transform: uppercase;
  white-space: nowrap;
}

.rec-card__title {
  margin: var(--space-2) 0 0;
  color: var(--color-text);
  font-family: var(--font-display);
  font-size: var(--text-h2);
  font-weight: 700;
  line-height: 1.2;
  overflow-wrap: anywhere;
  text-wrap: balance;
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
  margin: var(--space-2) 0 0;
  overflow: hidden;
  color: var(--color-text-muted);
  font-size: var(--text-small);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.rec-card__divider {
  width: 100%;
  margin: var(--space-4) 0;
  border: 0;
  border-top: 1px solid var(--color-border);
}

.rec-card__hook-row {
  display: flex;
  align-items: flex-start;
  gap: var(--space-2);
}

.rec-card__hook-icon {
  width: 16px;
  height: 16px;
  flex-shrink: 0;
  margin-top: 0.35em;
  color: var(--color-primary);
}

.rec-card__hook {
  display: -webkit-box;
  min-width: 0;
  margin: 0;
  overflow: hidden;
  color: var(--color-text);
  font-family: var(--font-display);
  font-size: var(--text-body);
  line-height: 1.55;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 3;
}

.rec-card__actions {
  margin-top: auto;
  padding-top: var(--space-5);
}

.rec-card__cta {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: var(--space-2);
  min-height: 48px;
  padding: 0 var(--space-5);
  border-radius: var(--radius-pill);
  background: var(--color-primary);
  color: var(--color-on-primary);
  font-size: var(--text-small);
  font-weight: 600;
  line-height: 1;
}

.rec-card__arrow {
  width: 20px;
  height: 20px;
}

@media (min-width: 1200px) {
  .rec-card {
    grid-template-columns: minmax(0, 0.9fr) minmax(0, 1.1fr);
    align-items: center;
    gap: var(--space-4);
    min-height: 18rem;
    height: 100%;
  }

  .rec-card__title {
    font-size: var(--text-h3);
  }

  .rec-card__meta {
    margin-top: var(--space-1);
    font-size: var(--text-caption);
  }

  .rec-card__divider {
    margin: var(--space-2) 0;
  }

  .rec-card__hook {
    font-size: var(--text-small);
  }

  .rec-card__actions {
    padding-top: var(--space-3);
  }

  .rec-card__cta {
    gap: var(--space-1);
    min-height: 44px;
    padding: 0 var(--space-2);
    font-size: var(--text-caption);
  }

  .rec-card__arrow {
    width: 16px;
    height: 16px;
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
    background: var(--color-primary-hover);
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
    transition:
      background-color var(--duration-fast) var(--ease-standard),
      transform var(--duration-fast) var(--ease-standard);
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
    transform: scale(0.98);
  }
}
</style>
