<template>
  <div class="progress-container">
    <div class="progress-fill" :style="`width: ${shownPercentage}%;`"></div>
  </div>
</template>

<script lang="ts" setup>
import { useSpotifyStore } from '@/stores/spotify'
import { useTrackTransitionStore } from '@/stores/trackTransition'
import { easeInOutCubic, trackTransitionMs } from '@/utils/trackTransition'
import { storeToRefs } from 'pinia'
import { onUnmounted, ref, watch } from 'vue'

const { progressPercentage, trackID } = storeToRefs(useSpotifyStore())
const { displayedTrack, preparing } = storeToRefs(useTrackTransitionStore())

// The source position resets the instant a poll sees a new track,
// before the screen changes. The bar instead freezes on the old track
// while the new one is prepared, then eases to the live position over
// the same 850ms as the art, text, and colours. The target is read
// every frame, so it lands exactly on the playing position.
const shownPercentage = ref(clamp(progressPercentage.value))
let animationId: number | null = null

function clamp(value: number) {
  return Number.isFinite(value) ? Math.min(100, Math.max(0, value)) : 0
}

watch(progressPercentage, (value) => {
  // Also freeze whenever the source has moved on from the screen,
  // whatever order the watchers happen to run in.
  if (preparing.value || animationId !== null) return
  if (displayedTrack.value && String(trackID.value ?? '') !== displayedTrack.value.id) return
  shownPercentage.value = clamp(value)
})

watch(
  () => displayedTrack.value?.id,
  (id, previousId) => {
    if (!id || id === previousId) return
    if (animationId !== null) cancelAnimationFrame(animationId)
    const duration = trackTransitionMs()
    const from = shownPercentage.value
    if (!duration || !previousId) {
      animationId = null
      shownPercentage.value = clamp(progressPercentage.value)
      return
    }
    const start = performance.now()
    const frame = (now: number) => {
      const t = Math.min(1, (now - start) / duration)
      const target = clamp(progressPercentage.value)
      shownPercentage.value = from + (target - from) * easeInOutCubic(t)
      animationId = t < 1 ? requestAnimationFrame(frame) : null
    }
    animationId = requestAnimationFrame(frame)
  }
)

onUnmounted(() => {
  if (animationId !== null) cancelAnimationFrame(animationId)
})
</script>

<style lang="scss" scoped>
.progress-container {
  position: relative;
  width: 100%;
  /* Slight corner rounding (Jared, 2026-11-27) */
  border-radius: var(--art-radius);
  overflow: hidden;
  /* v3: visible from across the room (was 1vh ≈ 14px at 1440p) */
  height: var(--progress-height);
  margin-left: auto;
  margin-right: auto;
  z-index: 2;
}

.progress-container::before {
  content: '';
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  // background: var(--color-text-primary);
  background: var(--progress-color, var(--controls-color, #d6d6d6));
  opacity: 0.5;
  z-index: 1;
  width: 100%;
}

.progress-fill {
  position: relative;
  height: 100%;
  // background: var(--color-text-primary);
  background: var(--progress-color, var(--controls-color, #d6d6d6));
  text-align: center;
  line-height: 20px;
  z-index: 2;
  /* Width is driven frame by frame in JS, live during a track and
     eased across a track change. A CSS transition on top only lags it. */
  /* No border: at 0% the 1px sides still painted a 2px fill. */
  border-radius: var(--art-radius);
}
</style>
