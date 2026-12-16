<template>
  <div id="app" :class="{ 'blur--paused': !isPlaying }">
    <!-- Stacked cover layers: background-image itself cannot
         transition, so the new cover fades in over the old one. -->
    <transition name="blur-fade">
      <div
        v-if="albumArtURL"
        :key="albumArtURL"
        :class="`album-art ${
          miscellaneousOption.includes('animate-blur-spotlight')
            ? 'animate-rotate-circle'
            : 'scale-120-rotate-180'
        }`"
        :style="{ backgroundImage }"
      />
    </transition>
    <div class="scrim"></div>
  </div>
</template>

<script lang="ts" setup>
import { storeToRefs } from 'pinia'
import { useSettingsStore } from '@/stores/settings'
import { useSpotifyStore } from '@/stores/spotify'
import { useTrackTransitionStore } from '@/stores/trackTransition'
import { computed } from 'vue'

const settingsStore = useSettingsStore()
const spotifyStore = useSpotifyStore()

const { miscellaneousOption } = storeToRefs(settingsStore)
const { isPlaying } = storeToRefs(spotifyStore)
// The displayed track, preloaded before it flips, so the incoming
// layer is never blank. Base fill colour interpolates through
// --primary-color in JS on the same clock.
const { displayedTrack } = storeToRefs(useTrackTransitionStore())
const albumArtURL = computed(() => displayedTrack.value?.art ?? '')
const backgroundImage = computed(
  () => `url("${albumArtURL.value.replace(/"/g, '%22')}")`
)
</script>

<style lang="scss" scoped>
#app {
  display: flex;
  justify-content: center;
  align-items: center;
  position: relative;
  width: 100vw;
  height: 100vh;
  overflow: hidden;
  /* No CSS colour transition: --primary-color is interpolated frame
     by frame in JS, and a 3s transition on top would lag it badly. */
  background-color: var(--primary-color, #171717);
  //transform: scale(120%) rotate(180deg);
}

.album-art {
  position: absolute;
  top: 0;
  left: 0;
  background-size: cover;
  background-position: center;
  width: 100vw;
  height: 100vh;
}

/* Song-to-song crossfade, 850ms to match TRACK_TRANSITION_MS. The new
   cover fades in on top while the old one holds, so the backdrop
   never dips toward the base fill halfway through. */
.blur-fade-enter-active {
  transition: opacity 850ms cubic-bezier(0.65, 0, 0.35, 1);
  z-index: 2;
}

.blur-fade-leave-active {
  transition: opacity 850ms cubic-bezier(0.65, 0, 0.35, 1);
  z-index: 1;
}

.blur-fade-enter-from {
  opacity: 0;
}

.blur-fade-enter-to,
.blur-fade-leave-from {
  opacity: 1;
}

.blur-fade-leave-to {
  opacity: 0.99;
}

@media (prefers-reduced-motion: reduce) {
  .blur-fade-enter-active,
  .blur-fade-leave-active {
    transition-duration: 1ms;
  }
}

/* Pause the rotating background with playback, as before. */
.blur--paused .animate-rotate-circle {
  animation-play-state: paused;
}

.scrim::before {
  content: '';
  backdrop-filter: blur(100px);
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  //background: linear-gradient(10deg, #ff6ec4, #7873f5);
}

.scrim {
  position: absolute;
  z-index: 3;
  width: 100%;
  height: 100vh;
  /* Adaptive, from the cover's brightest region (colors.ts). Dark
     covers keep 40 to 60%; a white or split cover deepens only as
     far as white type requires. */
  background: linear-gradient(
    to bottom,
    rgba(0, 0, 0, var(--blur-scrim-top, 0.4)),
    rgba(0, 0, 0, var(--blur-scrim-bottom, 0.6))
  );
}

.scale-120-rotate-180 {
  transform: scale(120%) rotate(180deg);
}

@keyframes rotate {
  from {
    transform: scale(2.04) rotate(0deg);
  }

  to {
    transform: scale(2.04) rotate(360deg);
  }
}

.animate-rotate-circle {
  animation: rotate 120s linear infinite;
}
</style>
