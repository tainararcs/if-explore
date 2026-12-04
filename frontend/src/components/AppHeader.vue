<!--
  Cabeçalho da aplicação: a marca leva às boas-vindas; a navegação principal mostra
  as duas formas de achar um livro, "Para você" (recomendações) e "Catálogo completo"
  (todo o acervo, com busca e filtros); o menu de três linhas reúne preferências, tema e "Sobre".
  A partir de 600px as abas ficam centralizadas na mesma linha; abaixo disso saem do
  cabeçalho e viram as primeiras opções do menu. Em modo foco (onboarding) as abas
  saem e ficam só a marca e o menu.
-->
<template>
  <header
    class="app-header z-20 bg-surface"
    :class="sticky ? 'sticky top-0' : 'relative'"
  >
    <!--
      Celular: só marca e menu (as abas ficam dentro do menu).
      A partir de 600px: três colunas, com as abas no centro.
    -->
    <div class="container grid grid-cols-[1fr_auto] items-center gap-x-2 sm:min-h-(--header-height) sm:grid-cols-[1fr_auto_1fr] sm:gap-x-4">
      <RouterLink
        class="inline-flex min-h-(--header-height) items-center gap-3 justify-self-start whitespace-nowrap text-text no-underline sm:min-h-11"
        to="/"
        :aria-label="t('common.brandHomeLabel')"
      >
        <BrandMark />
        <span class="font-display text-[1.25rem] leading-none">{{ t('common.appName') }}</span>
      </RouterLink>

      <nav
        v-if="!focus"
        :aria-label="t('common.nav.label')"
        class="hidden sm:col-start-2 sm:row-start-1 sm:block"
      >
        <ul class="m-0 flex list-none gap-1 p-0">
          <li
            v-for="tab in tabs"
            :key="tab.id"
          >
            <RouterLink
              v-slot="{ href, navigate }"
              :to="tab.to"
              custom
            >
              <!--
                O destaque da aba atual é uma pílula sólida atrás do rótulo. Na troca de
                aba o cabeçalho já aparece no estado novo e só a página desliza
                (view-transition-name em index.css): com a pílula sólida, deslizá-la
                deixaria o rótulo claro sobre o trilho claro no meio do caminho.
              -->
              <a
                :href="href"
                class="relative flex min-h-11 items-center justify-center whitespace-nowrap rounded-pill px-4 text-small font-semibold text-text-muted no-underline hover:bg-surface-muted hover:text-text aria-[current=page]:text-on-primary"
                :aria-current="tab.isCurrent ? 'page' : undefined"
                @click="navigate"
              >
                <span
                  v-if="tab.isCurrent"
                  class="absolute inset-0 rounded-pill bg-primary"
                  aria-hidden="true"
                />
                <span class="relative flex items-center gap-2">
                  <component
                    :is="tab.icon"
                    class="size-5 shrink-0"
                  />
                  {{ tab.label }}
                </span>
              </a>
            </RouterLink>
          </li>
        </ul>
      </nav>

      <!--
        A margem negativa compensa o respiro interno do botão (44px com ícone de 24px),
        alinhando o ícone à margem como a marca à esquerda.
      -->
      <div class="-me-2.5 justify-self-end sm:col-start-3 sm:row-start-1">
        <HeaderMenu :nav-tabs="focus ? [] : tabs" />
      </div>
    </div>
  </header>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
import { useReadingPreferences } from '../composables/useReadingPreferences'
import { tabIndexOf } from '../lib/tab-transition'
import BrandMark from './BrandMark.vue'
import HeaderMenu, { type HeaderTab } from './HeaderMenu.vue'
import IconLibrary from './icons/IconLibrary.vue'
import IconSearch from './icons/IconSearch.vue'

interface Props {
  /** Mantém o cabeçalho fixo no topo durante a rolagem. */
  sticky?: boolean
  /** Modo foco: esconde as abas de navegação para a pessoa concluir uma tarefa. */
  focus?: boolean
}

withDefaults(defineProps<Props>(), {
  sticky: false,
  focus: false,
})

const { t } = useI18n()
const route = useRoute()
const { hasPreferences } = useReadingPreferences()

/**
 * As duas abas. A aba ativa segue o caminho, não a query (o Vue Router não a
 * compara ao marcar o link exato), por isso os links são `custom`.
 */
const tabs = computed<HeaderTab[]>(() => {
  return [
    {
      id: 'for-you',
      label: t('common.nav.forYou'),
      icon: IconLibrary,
      // Sem preferências não há recomendações (a rota /home volta às boas-vindas):
      // a aba leva ao onboarding, que é o começo desse caminho.
      to: hasPreferences.value ? '/home' : '/onboarding',
      isCurrent: tabIndexOf(route.path) === 0,
    },
    {
      id: 'catalog',
      label: t('common.nav.catalog'),
      icon: IconSearch,
      to: '/catalog',
      isCurrent: tabIndexOf(route.path) === 1,
    },
  ]
})
</script>
