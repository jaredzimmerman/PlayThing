<template>
  <div class="container">
    <div class="background" :style="`opacity: ${fadePlayer ? 0.5 : 1}`">
      <!-- Mode changes crossfade on the track transition clock. The
           incoming background fades in over the outgoing one while
           setAppColours interpolates the shared CSS variables in JS. -->
      <Transition name="background-fade">
        <component
          :is="backgroundComponent"
          :key="backgroundOption"
          class="background-layer"
        />
      </Transition>
    </div>
    <div class="player" :style="`opacity: ${fadePlayer ? 0.5 : 1}`">
      <Player />
    </div>
  </div>
</template>

<script lang="ts" setup>
import BlobBackground from './BlobBackground.vue'
import MatchBackground from './MatchBackground.vue'
import BlackBackground from './BlackBackground.vue'
import MatchContrastBackground from './MatchContrastBackground.vue'
import MatchDarkBackground from './MatchDarkBackground.vue'
import BlurBackground from './BlurBackground.vue'
import Player from './Player.vue'
import { useAppStore } from '@/stores/app'
import { useSettingsStore } from '@/stores/settings'
import { storeToRefs } from 'pinia'
import { computed } from 'vue'

const appStore = useAppStore()
const settingsStore = useSettingsStore()
const { fadePlayer } = storeToRefs(appStore)
const { backgroundOption } = storeToRefs(settingsStore)
const backgroundComponent = computed(
  () =>
    ({
      spotlight: BlobBackground,
      match: MatchBackground,
      'match-dark': MatchDarkBackground,
      contrast: MatchContrastBackground,
      blur: BlurBackground
    })[backgroundOption.value] ?? BlackBackground
)
</script>

<style lang="scss" scoped>
.container {
  height: 100%;
  width: 100%;
  background-color: #000;
}

/* The paused fade eases. It was an inline opacity with no
   transition, so the whole screen stepped to half brightness in one
   frame 30 seconds after a pause (qa2-player). */
.player,
.background {
  transition: opacity 900ms ease;
}

.player {
  position: absolute;
  height: 100vh;
  width: 100%;
  z-index: 2;
}

.background {
  position: absolute;
  height: 100vh;
  width: 100%;
  z-index: 1;
}

.background-layer {
  position: absolute !important;
  inset: 0;
}

.background-fade-enter-active {
  transition: opacity 850ms cubic-bezier(0.65, 0, 0.35, 1);
  z-index: 2;
}

.background-fade-leave-active {
  transition: opacity 850ms cubic-bezier(0.65, 0, 0.35, 1);
  z-index: 1;
}

.background-fade-enter-from {
  opacity: 0;
}

.background-fade-enter-to,
.background-fade-leave-from {
  opacity: 1;
}

.background-fade-leave-to {
  opacity: 0.99;
}

@media (prefers-reduced-motion: reduce) {
  .background-fade-enter-active,
  .background-fade-leave-active {
    transition-duration: 1ms;
  }
}
</style>

<style lang="scss">
.fade-up-enter-active,
.fade-up-leave-active {
  transition:
    opacity 0.5s ease,
    transform 0.5s ease;
}

.fade-up-enter-from,
.fade-up-leave-to {
  opacity: 0;
  transform: translateY(20px);
}

.fade-up-enter-to,
.fade-up-leave-from {
  opacity: 1;
  transform: translateY(0);
}
</style>
