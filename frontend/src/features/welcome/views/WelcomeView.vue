<!-- Tela de boas-vindas: apresenta o projeto e inicia a descoberta de leituras ou leva às recomendações salvas. -->
<template>
  <div class="flex min-h-dvh flex-col">
    <AppHeader />

    <!-- As capas giradas do leque não podem gerar rolagem horizontal. -->
    <main class="flex-1 overflow-x-clip">
      <!--
        Abaixo de 900px a introdução vira `contents`: seus filhos entram direto na grade
        e o leque de capas (decorativo) sobe para logo abaixo do título, antes do texto
        e dos botões. A partir de 900px, texto e leque ficam lado a lado.
      -->
      <section
        class="container grid pt-6 pb-12 md:min-h-[min(100dvh-var(--header-height),720px)] md:grid-cols-[minmax(0,560px)_minmax(0,1fr)] md:items-center md:gap-12 md:py-16"
        aria-labelledby="welcome-title"
      >
        <div class="welcome__intro contents md:flex md:flex-col md:items-start">
          <!-- Filete abaixo do sobretítulo, como no moodboard. -->
          <p class="eyebrow after:mt-4 after:block after:h-px after:w-12 after:bg-primary after:content-['']">
            {{ t('welcome.eyebrow') }}
          </p>
          <h1
            id="welcome-title"
            class="mt-4 text-display leading-[1.05] max-md:mb-6"
          >
            <Translation
              keypath="welcome.title"
              scope="global"
            >
              <template #emphasis>
                <em class="text-primary">{{ t('welcome.titleEmphasis') }}</em>
              </template>
            </Translation>
          </h1>
          <p class="mt-6 max-w-[52ch] text-body text-text-muted max-md:order-1 md:text-[1.0625rem]">
            {{ t('welcome.lead') }}
          </p>

          <div class="mt-8 flex flex-col gap-3 self-stretch max-md:order-1 sm:flex-row sm:flex-wrap md:self-start">
            <template v-if="hasPreferences">
              <RouterLink
                class="button button--primary"
                to="/home"
              >
                {{ t('welcome.viewRecommendations') }}
                <span class="button__arrow"><IconArrowRight /></span>
              </RouterLink>
              <RouterLink
                class="button button--secondary"
                to="/onboarding"
              >
                {{ t('welcome.restart') }}
              </RouterLink>
            </template>
            <RouterLink
              v-else
              class="button button--primary"
              to="/onboarding"
            >
              {{ t('welcome.start') }}
              <span class="button__arrow"><IconArrowRight /></span>
            </RouterLink>
          </div>

          <p class="mt-4 text-small text-text-muted max-md:order-1">
            {{ t('welcome.privacy') }}
          </p>
        </div>

        <WelcomeCoverFan
          :books="fanBooks"
        />
      </section>

      <WelcomeHowItWorks />
      <WelcomeAbout />
    </main>

    <AppFooter />
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { Translation, useI18n } from 'vue-i18n'
import AppFooter from '../../../components/AppFooter.vue'
import AppHeader from '../../../components/AppHeader.vue'
import IconArrowRight from '../../../components/icons/IconArrowRight.vue'
import { useReadingPreferences } from '../../../composables/useReadingPreferences'
import type { Book } from '../../../models/book'
import { getBooksByIds } from '../../../services/catalog-service'
import WelcomeAbout from '../components/WelcomeAbout.vue'
import WelcomeCoverFan from '../components/WelcomeCoverFan.vue'
import WelcomeHowItWorks from '../components/WelcomeHowItWorks.vue'

// Seleção fixa de títulos do acervo, todos com capa, para uma composição estável
// misturando áreas e literatura. Ids que saírem do acervo são ignorados.
const FAN_BOOK_IDS = [
  '9012411043043', // A origem das espécies (Darwin)
  '5042315405743', // A mão e a luva (Machado de Assis)
  '9073115422543', // Grande Sertão (Guimarães Rosa)
  '3032709253778', // Código limpo (Robert C. Martin)
  '204131216473', // Pedagogia do oprimido (Paulo Freire)
]

const { t } = useI18n()
const { hasPreferences } = useReadingPreferences()

const fanBooks = ref<Book[]>([])

onMounted(async () => {
  try {
    fanBooks.value = await getBooksByIds(FAN_BOOK_IDS)
  } catch {
    // A ilustração é decorativa; sem capas a tela continua completa.
    fanBooks.value = []
  }
})
</script>

<style scoped>
/* Entrada em cascata dos textos; os atrasos dependem da posição de cada filho. */
@media (prefers-reduced-motion: no-preference) {
  .welcome__intro > * {
    animation: rise-in 400ms var(--ease-standard) both;
  }

  .welcome__intro > :nth-child(2) {
    animation-delay: 60ms;
  }

  .welcome__intro > :nth-child(3) {
    animation-delay: 120ms;
  }

  .welcome__intro > :nth-child(n + 4) {
    animation-delay: 180ms;
  }
}

@keyframes rise-in {
  from {
    opacity: 0;
    transform: translateY(var(--space-3));
  }
}
</style>
