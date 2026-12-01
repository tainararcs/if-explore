<!--
  Card compacto de uma sugestão da IA. No mobile: categoria, capa com o selo
  "Explorar", título, autoria/ano/status e o gancho. No desktop, a capa fica à
  esquerda e o texto à direita, com o rodapé de disponibilidade e "Ver livro".
  O título cobre o card inteiro como área de clique.
-->
<template>
  <article class="rec-card">
    <p
      v-if="category"
      class="rec-card__category"
    >
      {{ category }}
    </p>

    <div class="rec-card__cover">
      <BookCover
        :book="item.book"
        decorative
        contain
      />
      <span
        class="rec-card__explore"
        aria-hidden="true"
      >
        <span>{{ t('common.exploreBook') }}</span>
        <IconArrowUpRight class="rec-card__explore-icon" />
      </span>
    </div>

    <div class="rec-card__body">
      <h3 class="rec-card__title">
        <RouterLink
          :to="`/books/${item.book.id}`"
          class="rec-card__link"
        >
          {{ item.book.title }}
          <span class="sr-only"> — {{ t('common.exploreBook') }}</span>
        </RouterLink>
      </h3>

      <div class="rec-card__meta-row">
        <p
          v-if="meta"
          class="rec-card__meta"
        >
          {{ meta }}
        </p>
        <AvailabilityBadge
          class="rec-card__status-inline"
          :book="item.book"
          compact
        />
      </div>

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
import IconArrowUpRight from '../../../components/icons/IconArrowUpRight.vue'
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
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  width: 100%;
  height: 100%;
  padding: var(--space-3);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-surface);
  color: var(--color-text);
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

.rec-card__cover {
  position: relative;
  width: min(76%, 240px);
  min-width: 0;
  margin-inline: auto;
}

.rec-card__explore {
  position: absolute;
  top: var(--space-2);
  right: var(--space-2);
  display: inline-flex;
  align-items: center;
  gap: var(--space-1);
  height: 28px;
  padding: 0 var(--space-2);
  border-radius: var(--radius-sm);
  background: #f6f2e9;
  color: var(--palette-green-900);
  font-size: var(--text-caption);
  font-weight: 600;
  line-height: 1;
  box-shadow: var(--shadow-md);
}

.rec-card__explore-icon {
  width: 16px;
  height: 16px;
}

.rec-card__body {
  display: flex;
  flex: 1;
  min-width: 0;
  flex-direction: column;
  gap: var(--space-1);
}

.rec-card__title {
  margin: 0;
  color: var(--color-text);
  font-family: var(--font-display);
  font-size: var(--text-body);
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

.rec-card__meta-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: var(--space-1) var(--space-2);
}

.rec-card__meta {
  min-width: 0;
  margin: 0;
  overflow: hidden;
  color: var(--color-text-muted);
  font-size: var(--text-caption);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.rec-card__status-inline {
  flex-shrink: 0;
  pointer-events: none;
}

.rec-card__hook-row {
  display: flex;
  align-items: flex-start;
  gap: var(--space-1);
  margin-top: var(--space-1);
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
  display: none;
}

@media (max-width: 1199px) {
  /* O selo ocupa a faixa superior da capa gerada, como nos cards das estantes. */
  .rec-card__cover :deep(.book-cover__face) {
    padding-top: 40px;
  }

  /* A capa maior não precisa de uma tipografia interna tão grande. */
  .rec-card__cover :deep(.book-cover__title) {
    font-size: max(9cqi, 0.75rem);
  }

  .rec-card__cover :deep(.book-cover__author) {
    font-size: max(5cqi, 0.5rem);
  }
}

@media (min-width: 1200px) {
  .rec-card {
    display: grid;
    grid-template-columns: 112px minmax(0, 1fr);
    grid-template-rows: auto 1fr;
    grid-template-areas:
      'cover category'
      'cover body';
    gap: 0;
    column-gap: var(--space-4);
    padding: var(--space-4);
  }

  .rec-card__category {
    grid-area: category;
  }

  .rec-card__cover {
    grid-area: cover;
    align-self: center;
    width: 100%;
    margin-inline: 0;
  }

  .rec-card__explore {
    display: none;
  }

  .rec-card__body {
    grid-area: body;
    height: 100%;
    gap: 0;
  }

  .rec-card__title {
    margin-top: var(--space-1);
    font-size: var(--text-h3);
  }

  .rec-card__meta-row {
    display: block;
  }

  .rec-card__meta {
    margin-top: var(--space-1);
  }

  .rec-card__status-inline {
    display: none;
  }

  .rec-card__hook-row {
    margin-top: var(--space-2);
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
