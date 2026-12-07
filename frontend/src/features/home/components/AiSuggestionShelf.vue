<!--
  Prateleira especial da IA, em destaque no topo da home. Antes do pedido mostra o
  convite e o botão; depois, três cards compactos com um trecho da sinopse de cada
  livro: carrossel no celular e três em linha a partir de 1200px. A faixa usa uma
  paleta editorial própria, definida em `ai-shelf` e sensível ao tema: areia e
  papel no claro, verde-carvão no escuro.
-->
<template>
  <section
    class="ai-shelf rounded-lg p-4 sm:p-6"
    aria-labelledby="ai-shelf-title"
  >
    <div class="flex flex-wrap items-start justify-between gap-3">
      <div class="min-w-0">
        <h2
          id="ai-shelf-title"
          class="m-0 flex items-center gap-2"
        >
          <IconSparkle
            class="size-6 shrink-0 text-primary"
            aria-hidden="true"
          />
          {{ t('home.ai.title') }}
        </h2>
        <p
          v-if="status === 'ready' && message"
          class="m-0 mt-2 max-w-[65ch] text-text-muted"
        >
          {{ message }}
        </p>
      </div>
      <button
        v-if="status === 'ready'"
        type="button"
        class="button button--secondary button--small"
        :disabled="isLoadingMore"
        :aria-busy="isLoadingMore"
        @click="emit('request')"
      >
        {{ isLoadingMore ? t('home.ai.loadingMore') : t('home.ai.more') }}
      </button>
    </div>

    <div
      v-if="status === 'idle'"
      class="mt-3 flex flex-col items-start gap-4"
    >
      <p class="m-0 text-text-muted">
        {{ t('home.ai.lead') }}
      </p>
      <button
        type="button"
        class="button button--primary w-full sm:w-auto"
        @click="emit('request')"
      >
        <IconSparkle
          class="size-5"
          aria-hidden="true"
        />
        {{ t('home.ai.request') }}
      </button>
      <p class="m-0 text-caption text-text-muted">
        {{ t('home.ai.privacy') }}
      </p>
    </div>

    <div
      v-else-if="status === 'loading'"
      class="mt-4"
      role="status"
    >
      <p class="m-0 mb-4 text-text-muted">
        {{ t('home.ai.loading') }}
      </p>
      <div
        class="mt-6 flex gap-4 overflow-hidden lg:grid lg:grid-cols-3 lg:gap-5"
        aria-hidden="true"
      >
        <span
          v-for="item in 3"
          :key="item"
          class="skeleton h-72 w-[min(92%,23rem)] shrink-0 rounded-md lg:w-auto"
        />
      </div>
    </div>

    <div
      v-else-if="status === 'error'"
      class="mt-4"
      role="alert"
    >
      <p class="mb-4 text-danger">
        {{ t('home.ai.error') }}
      </p>
      <button
        type="button"
        class="button button--secondary"
        @click="emit('request')"
      >
        {{ t('home.ai.retry') }}
      </button>
    </div>

    <template v-else>
      <template v-if="items.length > 0">
        <ul
          ref="list"
          class="ai-list m-0 mt-6 flex list-none gap-4 overflow-x-auto p-0 lg:grid lg:grid-cols-3 lg:gap-5 lg:overflow-visible"
          tabindex="0"
          :aria-label="t('home.ai.listLabel')"
          @scroll.passive="updatePosition"
        >
          <li
            v-for="item in items"
            :key="item.book.id"
            class="w-[min(92%,23rem)] shrink-0 lg:w-auto"
          >
            <AiSuggestionCard
              :item="item"
              :area-name="item.book.areaId ? areaNames.get(item.book.areaId) : undefined"
              :genre-names="genreNames"
            />
          </li>
        </ul>
        <div
          v-if="items.length > 1"
          class="ai-dots"
          role="group"
          :aria-label="t('common.shelf.pages')"
        >
          <button
            v-for="(item, index) in items"
            :key="item.book.id"
            type="button"
            class="ai-dot"
            :aria-label="t('common.shelf.page', { current: index + 1, total: items.length })"
            :aria-current="index === currentPage ? 'true' : undefined"
            @click="goToPage(index)"
          />
        </div>
      </template>
      <p
        v-else
        class="m-0 mt-4 text-text-muted"
      >
        {{ t('home.ai.emptyFilter') }}
      </p>
      <p class="m-0 mt-4 text-caption text-text-muted">
        {{ t('home.ai.note') }}
      </p>
    </template>

    <p
      v-if="notice"
      class="m-0 mt-4 text-small"
      role="status"
    >
      {{ t(`home.ai.${notice}`) }}
    </p>
  </section>
</template>

<script setup lang="ts">
import { ref, useTemplateRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import IconSparkle from '../../../components/icons/IconSparkle.vue'
import type { AiSuggestion } from '../models/ai-suggestions'
import AiSuggestionCard from './AiSuggestionCard.vue'

interface Props {
  status: 'idle' | 'loading' | 'ready' | 'error'
  /** Sugestões a mostrar, já filtradas pela área escolhida na home. */
  items: AiSuggestion[]
  message: string | null
  /** Aviso do último pedido sem prateleira nova. */
  notice: 'unavailable' | 'exhausted' | 'rateLimited' | null
  isLoadingMore: boolean
  /** Nome de cada área pelo id, para o card. */
  areaNames: ReadonlyMap<string, string>
  /** Nome de cada gênero pelo id, para a categoria do card. */
  genreNames: ReadonlyMap<string, string>
}

const props = defineProps<Props>()

const emit = defineEmits<{
  request: []
}>()

const { t } = useI18n()

const list = useTemplateRef<HTMLUListElement>('list')
const currentPage = ref(0)

// Distância entre o início de um card e o do seguinte, incluindo o espaço entre eles.
function itemStride(element: HTMLUListElement): number {
  const first = element.firstElementChild
  if (!(first instanceof HTMLElement)) {
    return 0
  }
  const gap = Number.parseFloat(getComputedStyle(element).columnGap) || 0
  return first.offsetWidth + gap
}

function updatePosition(): void {
  const element = list.value
  if (!element || props.items.length === 0) {
    return
  }
  const stride = itemStride(element)
  if (stride === 0) {
    return
  }
  const atEnd = element.scrollLeft + element.clientWidth >= element.scrollWidth - 1
  currentPage.value = atEnd
    ? props.items.length - 1
    : Math.min(
        props.items.length - 1,
        Math.max(0, Math.round(element.scrollLeft / stride)),
      )
}

function goToPage(index: number): void {
  const element = list.value
  if (!element) {
    return
  }
  const stride = itemStride(element)
  if (stride === 0) {
    return
  }
  const left = Math.min(index * stride, element.scrollWidth - element.clientWidth)
  element.scrollTo({
    left,
    behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
  })
  currentPage.value = index
}

// Ao trocar as sugestões (filtro de área ou "outras"), o carrossel volta ao primeiro card.
watch(
  () => props.items,
  () => {
    currentPage.value = 0
    list.value?.scrollTo({ left: 0 })
  },
  { flush: 'post' },
)
</script>

<style scoped>
/*
  Faixa editorial com paleta própria em cada tema: areia e papel no claro,
  verde-carvão no escuro. Os tokens semânticos são redefinidos localmente com
  light-dark(), então os utilitários e os componentes internos (botões, selos e
  esqueletos) continuam funcionando sem cores soltas.
*/
.ai-shelf {
  --color-bg: light-dark(#e9e1d1, #171d18);
  --color-surface: light-dark(#fbf8f2, #202720);
  --color-surface-muted: light-dark(var(--palette-sand), #2a332b);
  --color-border: light-dark(#c8bba6, #455347);
  --color-border-strong: light-dark(#a5947a, #5c6b5e);
  --color-text: light-dark(var(--palette-charcoal), #f3f0e7);
  --color-text-muted: light-dark(#4b5148, #c2c9bf);
  --color-primary: light-dark(var(--palette-green-900), #79cda4);
  --color-primary-hover: light-dark(var(--palette-green-700), #8ed9b5);
  --color-on-primary: light-dark(#fbf8f2, #102219);
  --color-primary-soft: light-dark(#dce6df, #2a3d32);
  --color-on-primary-soft: light-dark(var(--palette-green-900), #b9e8cf);
  --color-focus: light-dark(var(--palette-green-700), #79cda4);
  --color-success: light-dark(#2f6b47, #8fd6ae);
  --color-warning: light-dark(#8a4b1f, #e2b07a);
  --color-danger: light-dark(#a3262a, #f19a9a);
  --shadow-sm:
    0 1px 2px light-dark(rgb(36 39 34 / 0.08), rgb(0 0 0 / 0.3)),
    0 0 0 1px light-dark(rgb(36 39 34 / 0.05), #3a3f37);
  --shadow-md: 0 6px 20px light-dark(rgb(36 39 34 / 0.12), rgb(0 0 0 / 0.4));
  border: 1px solid var(--color-border);
  background: var(--color-bg);
  color: var(--color-text);
}

/* Na faixa clara, a areia do esqueleto ficaria rente ao fundo; a borda dá o contraste. */
.ai-shelf .skeleton {
  background-color: light-dark(var(--color-border), var(--color-surface-muted));
}

.ai-list {
  margin-inline: calc(var(--space-4) * -1);
  padding: var(--space-1) var(--space-4) var(--space-4);
  scroll-padding-inline: var(--space-4);
  scroll-snap-type: x mandatory;
  scrollbar-width: none;
}

.ai-list::-webkit-scrollbar {
  display: none;
}

/* O item estica com o mais alto do carrossel, então todos os cards têm a mesma altura. */
.ai-list > li {
  display: flex;
  scroll-snap-align: start;
}

.ai-dots {
  display: flex;
  justify-content: center;
  gap: var(--space-1);
  margin-top: var(--space-2);
}

/* Mesma área de toque e mesmo desenho dos pontos das estantes da home. */
.ai-dot {
  display: grid;
  place-items: center;
  width: 24px;
  height: 24px;
  padding: 0;
  border: 0;
  background: none;
  cursor: pointer;
}

.ai-dot::before {
  content: '';
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--color-border);
}

.ai-dot:hover::before {
  background: var(--color-text-muted);
}

.ai-dot[aria-current='true']::before {
  width: 20px;
  border-radius: var(--radius-pill);
  background: var(--color-primary);
}

@media (prefers-reduced-motion: no-preference) {
  .ai-dot::before {
    transition:
      width var(--duration-base) var(--ease-standard),
      background-color var(--duration-base) var(--ease-standard);
  }
}

@media (min-width: 1200px) {
  .ai-list {
    margin-inline: 0;
    padding: 0;
    scroll-padding-inline: 0;
    scroll-snap-type: none;
  }

  .ai-dots {
    display: none;
  }
}
</style>
