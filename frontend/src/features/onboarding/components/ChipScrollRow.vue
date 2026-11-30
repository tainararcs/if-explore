<!--
  Linha de chips que rola na horizontal no celular e quebra linha a partir de md.
  Quando ela transborda, mostra uma vez por navegador um indicativo animado de
  que há mais chips para os lados; ele some ao primeiro toque, rolagem ou foco,
  ou sozinho depois de alguns segundos.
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

    <span
      v-if="showHint"
      class="chip-scroll-hint"
      aria-hidden="true"
    >
      <IconPointer class="size-6" />
    </span>
  </div>
</template>

<script setup lang="ts">
import { nextTick, onMounted, onUnmounted, ref, useTemplateRef } from 'vue'
import IconPointer from '../../../components/icons/IconPointer.vue'
import {
  claimChipScrollHint,
  markChipScrollHintSeen,
} from '../services/chip-scroll-hint'

/** Quanto tempo o indicativo fica na tela sem interação. */
const HINT_DURATION_MS = 4_000

const scroller = useTemplateRef<HTMLElement>('scroller')
const showHint = ref(false)
let timer: number | undefined

onMounted(async () => {
  // Espera o primeiro render para medir a largura real dos chips.
  await nextTick()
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

onUnmounted(() => window.clearTimeout(timer))
</script>

<style scoped>
.chip-scroll-hint {
  position: absolute;
  top: 50%;
  right: 0;
  display: grid;
  place-items: center;
  width: 2.75rem;
  height: 2.75rem;
  border: 2px solid var(--color-surface);
  border-radius: 50%;
  background: var(--color-primary);
  color: var(--color-on-primary);
  box-shadow: var(--shadow-md);
  pointer-events: none;
  transform: translateY(-50%);
}

@media (prefers-reduced-motion: no-preference) {
  .chip-scroll-hint {
    animation: chip-scroll-hint 1.4s var(--ease-standard) 2;
  }
}

@keyframes chip-scroll-hint {
  0%,
  100% {
    transform: translateY(-50%) translateX(0);
  }

  50% {
    transform: translateY(-50%) translateX(-0.75rem);
  }
}
</style>
