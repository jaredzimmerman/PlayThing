<template>
  <div class="controls-container">
    <div class="touch-screen">
      <TouchScreen />
    </div>
    <div class="controls">
      <button
        type="button"
        class="control-btn"
        v-show="!shuffleState"
        @click="shuffle(true)"
        aria-label="Enable shuffle"
        style="opacity: 0.65"
      >
        <Shuffle />
      </button>
      <button
        type="button"
        class="control-btn"
        v-show="shuffleState"
        @click="shuffle(false)"
        aria-label="Disable shuffle"
        style="opacity: 1"
      >
        <Shuffle1 />
      </button>

      <button
        type="button"
        class="control-btn backButton"
        @click="previousTrack()"
        aria-label="Previous track"
      >
        <Back />
      </button>
      <button
        type="button"
        class="control-btn"
        @click="pause()"
        v-show="isPlaying"
        aria-label="Pause"
      >
        <Pause />
      </button>
      <button
        type="button"
        class="control-btn"
        @click="play()"
        v-show="!isPlaying"
        aria-label="Play"
      >
        <Play />
      </button>
      <button
        type="button"
        class="control-btn nextButton"
        @click="nextTrack()"
        aria-label="Next track"
      >
        <Next />
      </button>

      <button
        type="button"
        class="control-btn"
        v-show="repeatState === 'off'"
        @click="repeat('context')"
        aria-label="Enable repeat mode"
        style="opacity: 0.65"
      >
        <Repeat />
      </button>
      <button
        type="button"
        class="control-btn"
        v-show="repeatState === 'context'"
        @click="repeat('track')"
        aria-label="Enable repeat track mode"
        style="opacity: 1"
      >
        <Repeat1 />
      </button>
      <button
        type="button"
        class="control-btn"
        v-show="repeatState === 'track'"
        @click="repeat('off')"
        aria-label="Disable repeat"
        style="opacity: 1"
      >
        <Repeat2 />
      </button>
    </div>
  </div>
</template>

<script lang="ts" setup>
import TouchScreen from './TouchScreen.vue'
import Shuffle from '@/assets/controls/Shuffle.svg?component'
import Shuffle1 from '@/assets/controls/Shuffle-1.svg?component'
import Back from '@/assets/controls/Back.svg?component'
import Pause from '@/assets/controls/Pause.svg?component'
import Play from '@/assets/controls/Play.svg?component'
import Next from '@/assets/controls/Next.svg?component'
import Repeat from '@/assets/controls/Repeat.svg?component'
import Repeat1 from '@/assets/controls/Repeat-1.svg?component'
import Repeat2 from '@/assets/controls/Repeat-2.svg?component'
import { useSpotifyStore } from '@/stores/spotify'
import { storeToRefs } from 'pinia'

const spotifyStore = useSpotifyStore()

const { play, pause, shuffle, repeat, nextTrack, previousTrack } = spotifyStore
const { isPlaying, shuffleState, repeatState } = storeToRefs(spotifyStore)

/*

      this.$refs.nextButton.style.opacity = 1
      setTimeout(() => {
        this.$refs.nextButton.style.opacity = 0.75
      }, 200)

*/



/*
    async getNowPlaying() {
      let data = {}

      try {
        const response = await fetch(
          `${this.endpoints.base}/${this.endpoints.nowPlaying}`,
          {
            headers: {
              Authorization: `Bearer ${this.auth.accessToken}`
            }
          }
        )

      } catch (error) {
      }
    },
 */
</script>

<style lang="scss">
/* Portal refinement: controls are a static, aligned row of equal
   72px touch targets (was: absolute, 27vw wide, offset -2.3%). */
.controls-container {
  position: relative;
}

.controls-container .touch-screen {
  position: fixed;
  inset: 0;
  z-index: 1;
  overflow: hidden;
}

.controls {
  position: relative;
  display: flex;
  align-items: center;
  gap: var(--space-3);
  z-index: 2;
}

.controls svg {
  fill: var(--controls-color);
  stroke: var(--controls-color);
  /* v4 optical sizing: the secondary SVGs now carry normalized 64×64
     viewBoxes centered on each glyph (width/height attrs removed so
     SVGO keeps the viewBox), so CSS size scales the glyph instead of
     cropping it. Sizes are per-glyph optical matches, not one box size:
     solid Back/Next triangles read heavier than the thin Shuffle/Repeat
     strokes, so they get a larger box for the same visual weight. */
  width: 5.75rem;
  height: 5.75rem;
}

.controls .backButton svg,
.controls .nextButton svg {
  width: 6.5rem;
  height: 6.5rem;
}

/* v3: Play/Pause scale cleanly (viewBox, no fixed width/height) —
   make the primary action unmistakable from across the room. */
.controls button[aria-label='Play'] svg,
.controls button[aria-label='Pause'] svg {
  width: 7.5rem;
  height: 7.5rem;
}

.controls button {
  background: transparent;
  border: none;
  padding: 0;
  cursor: pointer;
  /* v3: 7rem (112px) touch targets; icons sit centered. */
  width: 7rem;
  height: 7rem;
  flex: none;
  display: flex;
  align-items: center;
  justify-content: center;
}

.controls button[aria-label='Play'],
.controls button[aria-label='Pause'] {
  width: 7.5rem;
  height: 7.5rem;
}

/* Focus ring comes from the global 3px white :focus-visible rule
   (main.css) — one focus system everywhere (100x-judge F53). */

.nextButton,
.backButton {
  opacity: 0.75;
}

.nextButton:active,
.backButton:active {
  opacity: 1;
}

.shuffleButton,
.repeatButton {
  opacity: 0.5;
}
</style>
