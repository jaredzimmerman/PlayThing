<template>
  <!-- The scrolling part of an overlay, with the header left outside
       it. Replaces the mask-image bottom fade the picker, library, and
       settings shared: that fade was always on, ate the last 7rem at
       rest, fired at the end too, and faded to transparent, so a light
       Match cover showed through the dark sheet as a bright band
       (QA Dec 15). Here the fade is to the sheet colour, only while
       more content sits below, and a thumb says where you are. -->
  <div class="scroll-region">
    <div ref="scroller" class="scroll-region__scroller" @scroll="update">
      <slot />
    </div>
    <div
      class="scroll-region__fade"
      :class="{ 'scroll-region__fade--on': moreBelow }"
      :style="{ background: `linear-gradient(to bottom, transparent, ${fadeColor})` }"
      aria-hidden="true"
    ></div>
    <div v-if="scrollable" class="scroll-region__track" aria-hidden="true">
      <div class="scroll-region__thumb" :style="thumbStyle"></div>
    </div>
  </div>
</template>

<script lang="ts" setup>
import { computed, onMounted, onUnmounted, ref } from 'vue'

withDefaults(defineProps<{ fadeColor?: string }>(), { fadeColor: '#000' })

const scroller = ref<HTMLElement | null>(null)
const scrollTop = ref(0)
const clientHeight = ref(0)
const scrollHeight = ref(0)

const scrollable = computed(() => scrollHeight.value > clientHeight.value + 1)
const moreBelow = computed(
  () => scrollable.value && scrollTop.value + clientHeight.value < scrollHeight.value - 1
)
const thumbStyle = computed(() => {
  if (!scrollable.value) return {}
  const track = clientHeight.value
  const height = Math.max(48, (clientHeight.value / scrollHeight.value) * track)
  const maxTop = track - height
  const top = (scrollTop.value / (scrollHeight.value - clientHeight.value)) * maxTop
  return { height: `${height}px`, transform: `translateY(${top}px)` }
})

function update() {
  const el = scroller.value
  if (!el) return
  scrollTop.value = el.scrollTop
  clientHeight.value = el.clientHeight
  scrollHeight.value = el.scrollHeight
}

function scrollToTop() {
  if (scroller.value) scroller.value.scrollTop = 0
  update()
}

// Content arrives and changes size without a scroll (library results,
// a section opening), so the cues follow the box and its children,
// not just scroll events.
let resizeObserver: ResizeObserver | null = null
let mutationObserver: MutationObserver | null = null
onMounted(() => {
  update()
  const el = scroller.value
  if (!el) return
  resizeObserver = new ResizeObserver(update)
  resizeObserver.observe(el)
  for (const child of el.children) resizeObserver.observe(child)
  mutationObserver = new MutationObserver(() => {
    update()
    if (resizeObserver) for (const child of el.children) resizeObserver.observe(child)
  })
  mutationObserver.observe(el, { childList: true, subtree: true })
  window.addEventListener('resize', update)
})
onUnmounted(() => {
  resizeObserver?.disconnect()
  mutationObserver?.disconnect()
  window.removeEventListener('resize', update)
})

defineExpose({ scrollToTop, update })
</script>

<style lang="scss" scoped>
.scroll-region {
  position: relative;
  flex: 1;
  min-height: 0;

  &__scroller {
    position: absolute;
    inset: 0;
    overflow-y: auto;
    overflow-x: hidden;
    /* The thumb below is the indicator; the WebView's own scrollbar
       only shows mid gesture and cannot be themed. */
    scrollbar-width: none;

    &::-webkit-scrollbar {
      display: none;
    }
  }

  &__fade {
    position: absolute;
    left: 0;
    right: 0;
    bottom: 0;
    height: 4.5rem;
    pointer-events: none;
    opacity: 0;
    transition: opacity 0.2s ease;

    &--on {
      opacity: 1;
    }
  }

  &__track {
    position: absolute;
    top: 0;
    bottom: 0;
    /* Parents park it in their page margin with this variable. */
    right: var(--scroll-indicator-right, 0.5rem);
    width: 0.375rem;
    pointer-events: none;
  }

  &__thumb {
    width: 100%;
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.45);
  }
}
</style>
