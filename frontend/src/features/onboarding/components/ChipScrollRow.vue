<!--
  Linha de chips que rola na horizontal no celular e quebra linha a partir de md.
  Quando ela transborda, mostra uma vez por navegador um indicativo discreto de
  que há mais chips para a direita: um esmaecimento na borda e uma seta fina que
  avança e volta. Some ao primeiro toque, rolagem ou foco, ou sozinho.
-->
<template>
  <div class="relative">
    <div
      ref="scroller"
      class="-mx-(--gutter) flex gap-2 overflow-x-auto px-(--gutter) py-1 [scrollbar-width:none] *:shrink-0 md:mx-0 md:flex-wrap md:overflow-visible md:px-0"
      @scroll.passive="dismiss"
      @pointerdown="dismiss"
      @focusin="dismiss"
    >
      <slot />
    </div>

    <Transition name="chip-scroll-hint">
      <span
        v-if="showHint"
        class="chip-scroll-hint"
        aria-hidden="true"
      >
        <span class="chip-scroll-hint__fade" />
        <IconChevronRight class="chip-scroll-hint__chevron size-6" />
      </span>
    </Transition>
  </div>
</template>

<script setup lang="ts">
import { nextTick, onMounted, onUnmounted, ref, useTemplateRef } from 'vue'
import IconChevronRight from '../../../components/icons/IconChevronRight.vue'
import {
  claimChipScrollHint,
  markChipScrollHintSeen,
} from '../services/chip-scroll-hint'

/** Quanto tempo o indicativo fica na tela sem interação. */
const HINT_DURATION_MS = 4_000

const scroller = useTemplateRef<HTMLElement>('scroller')
const showHint = ref(false)
let timer: number | undefined
let disposed = false

onMounted(async () => {
  // Espera o primeiro render para medir a largura real dos chips.
  await nextTick()
  if (disposed) {
    return
  }
  const element = scroller.value
  if (!element || element.scrollWidth <= element.clientWidth + 1) {
    return
  }
  if (!claimChipScrollHint()) {
    return
  }
  showHint.value = true
  timer = window.setTimeout(dismiss, HINT_DURATION_MS)
})

function dismiss(): void {
  if (!showHint.value) {
    return
  }
  showHint.value = false
  window.clearTimeout(timer)
  markChipScrollHintSeen()
}

onUnmounted(() => {
  disposed = true
  window.clearTimeout(timer)
})
</script>

<style scoped>
.chip-scroll-hint {
  position: absolute;
  top: 0;
  bottom: 0;
  right: calc(-1 * var(--gutter));
  display: flex;
  width: 4rem;
  align-items: center;
  justify-content: flex-end;
  pointer-events: none;
}

/* Esmaece o último chip e deixa a seta sobre o fundo da página. */
.chip-scroll-hint__fade {
  position: absolute;
  inset: 0;
  background: linear-gradient(to right, transparent, var(--color-bg) 70%);
}

.chip-scroll-hint__chevron {
  position: relative;
  margin-inline-end: var(--space-2);
  color: var(--color-primary);
}

.chip-scroll-hint-enter-active,
.chip-scroll-hint-leave-active {
  transition: opacity var(--duration-fast) var(--ease-standard);
}

.chip-scroll-hint-enter-from,
.chip-scroll-hint-leave-to {
  opacity: 0;
}

@media (prefers-reduced-motion: no-preference) {
  .chip-scroll-hint__chevron {
    animation: chip-scroll-hint-nudge 1.2s var(--ease-standard) 2;
  }
}

@keyframes chip-scroll-hint-nudge {
  0%,
  100% {
    transform: translateX(0);
  }

  50% {
    transform: translateX(0.375rem);
  }
}
</style>
