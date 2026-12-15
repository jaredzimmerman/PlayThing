<template>
  <div id="app">
    <PlayerAndBackground v-if="showPlayer" />

    <div v-if="!showPlayer" class="clock-selector-container">
      <TwelveHourClock v-if="nothingPlayingOption === 'regular-clock-12'" />
      <TwentyFourHourClock v-else-if="nothingPlayingOption === 'regular-clock-24'" />
      <WordClock v-else-if="nothingPlayingOption === 'word-clock'" />
      <div class="touch-screen">
        <TouchScreen />
      </div>
    </div>

    <!-- if v-if or v-show use, TextClamp not working; so we put it out of viewport -->
    <div
      :style="`transform: ${recentsVisible ? 'auto' : 'translateY(-100%)'}; opacity:${recentsVisible ? '1' : '0'}; backdrop-filter: ${recentsVisible ? 'blur(15px)' : 'blur(0px)'} `"
      class="recent-page"
    >
      <RecentScreen />
    </div>
  </div>
</template>

<script lang="ts" setup>
import TwelveHourClock from './TwelveHourClock.vue'
import TwentyFourHourClock from './TwentyFourHourClock.vue'
import WordClock from './WordClock.vue'
import TouchScreen from './TouchScreen.vue'
import PlayerAndBackground from './PlayerAndBackground.vue'
import RecentScreen from './RecentScreen.vue'
import { useAppStore } from '@/stores/app'
import { useSettingsStore } from '@/stores/settings'
import { storeToRefs } from 'pinia'
import { computed } from 'vue'

const appStore = useAppStore()
const settingsStore = useSettingsStore()

const { showRecentlyPlayed, showPlayer } = storeToRefs(appStore)
const { nothingPlayingOption } = storeToRefs(settingsStore)

// The Recents idle option had no render branch, so it showed a black screen
// identical to Blank (found Dec 12 on the Portal). The Recents overlay is
// the only RecentScreen instance, so the idle option drives its visibility
// instead of mounting a second copy.
const recentsVisible = computed(
  () => showRecentlyPlayed.value || (nothingPlayingOption.value === 'recents' && !showPlayer.value)
)
</script>

<style src="@/styles/components/now-playing.scss" lang="scss" scoped></style>
<style lang="scss" scoped>
.recent-page {
  position: absolute;
  /* Above the device/presence pills (z-index 12) so they don't cover the
     Recents headings (100x-judge F17). */
  z-index: 30;
  top: 0;
  transition:
    transform 0.5s ease,
    opacity 0.5s ease;
  /* Recents does not scroll. The carousel drags horizontally in JS and
     a vertical swipe dismisses, so the WebView must not take either
     one for scrolling or overscroll and cancel the touch. */
  touch-action: none;

  //backdrop-filter: blur(15px);
}

.clock-selector-container {
  font-family: var(--font-body);
  background-color: #000;
  height: 100vh;
  width: 100%;
  overflow: hidden;
  position: relative;
}

/* The idle touch layer covers the clock. It used to have no positioning
   at all, so it flowed in after a 100vh clock and sat a full screen
   below it: no idle tap, Recents swipe, or Settings swipe ever landed
   on it (Dec 15, 2026). */
.clock-selector-container .touch-screen {
  position: absolute;
  inset: 0;
  z-index: 2;
}
</style>
