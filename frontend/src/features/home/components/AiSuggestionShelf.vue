<!--
  Prateleira especial da IA, em destaque no topo da home. Antes do pedido mostra o
  convite e o botão; depois, três cards editoriais com o motivo curto da escolha:
  carrossel no celular e três em linha a partir de 1200px. A faixa usa uma paleta
  escura própria, definida em `ai-shelf`, para manter a leitura confortável nos
  dois temas.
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
      <p class="m-0 max-w-[65ch]">
        {{ t('home.ai.lead') }}
      </p>
      <button
        type="button"
        class="button button--primary"
        @click="emit('request')"
      >
        <IconSparkle
          class="size-5"
          aria-hidden="true"
        />
        {{ t('home.ai.request') }}
      </button>
      <p class="m-0 max-w-[65ch] text-caption text-text-muted">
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
          class="skeleton h-[30rem] w-[min(88%,21rem)] shrink-0 rounded-md lg:h-[42rem] lg:w-auto"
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
      <ul
        v-if="items.length > 0"
        class="ai-list m-0 mt-6 flex list-none gap-4 overflow-x-auto p-0 lg:grid lg:grid-cols-3 lg:gap-5 lg:overflow-visible"
        tabindex="0"
        :aria-label="t('home.ai.listLabel')"
      >
        <li
          v-for="item in items"
          :key="item.book.id"
          class="w-[min(88%,21rem)] shrink-0 lg:w-auto"
        >
          <AiSuggestionCard
            :item="item"
            :area-name="item.book.areaId ? areaNames.get(item.book.areaId) : undefined"
            :genre-names="genreNames"
          />
        </li>
      </ul>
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

defineProps<Props>()

const emit = defineEmits<{
  request: []
}>()

const { t } = useI18n()
</script>

<style scoped>
/*
  Faixa editorial escura nos dois temas. Os tokens semânticos são redefinidos
  localmente com a paleta da referência, então os utilitários e os componentes
  internos (botões, selos e esqueletos) continuam funcionando sem cores soltas.
*/
.ai-shelf {
  --color-bg: #171d18;
  --color-surface: #202720;
  --color-surface-muted: #2a332b;
  --color-border: #455347;
  --color-border-strong: #5c6b5e;
  --color-text: #f3f0e7;
  --color-text-muted: #c2c9bf;
  --color-primary: #79cda4;
  --color-primary-hover: #8ed9b5;
  --color-on-primary: #102219;
  --color-primary-soft: #2a3d32;
  --color-on-primary-soft: #b9e8cf;
  --color-focus: #79cda4;
  --color-success: #8fd6ae;
  --color-warning: #e2b07a;
  --color-danger: #f19a9a;
  --shadow-sm: 0 1px 2px rgb(0 0 0 / 0.3), 0 0 0 1px #3a3f37;
  --shadow-md: 0 6px 20px rgb(0 0 0 / 0.4);
  border: 1px solid var(--color-border);
  background: var(--color-bg);
  color: var(--color-text);
}

/* No tema claro, o botão desabilitado global fica com opacidade baixa; aqui ele
   mantém o contraste da faixa escura. */
.ai-shelf .button:disabled {
  border-color: var(--color-border);
  background: var(--color-surface-muted);
  color: var(--color-text-muted);
  opacity: 1;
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

.ai-list > li {
  scroll-snap-align: start;
}

@media (min-width: 1200px) {
  .ai-list {
    margin-inline: 0;
    padding: 0;
    scroll-padding-inline: 0;
    scroll-snap-type: none;
  }

  /* Os cards da linha esticam juntos, mesmo quando um motivo é mais longo. */
  .ai-list > li {
    display: flex;
  }
}
</style>
