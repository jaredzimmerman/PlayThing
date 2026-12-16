<template>
  <div class="controls-container">
    <div class="touch-screen">
      <TouchScreen />
    </div>
    <div class="controls">
      <button
        type="button"
        class="control-btn control-btn--off"
        v-show="!shuffleState"
        @click="shuffle(true)"
        aria-label="Enable shuffle"
      >
        <Shuffle />
      </button>
      <button
        type="button"
        class="control-btn"
        v-show="shuffleState"
        @click="shuffle(false)"
        aria-label="Disable shuffle"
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
        class="control-btn control-btn--off"
        v-show="repeatState === 'off'"
        @click="repeat('context')"
        aria-label="Enable repeat mode"
      >
        <Repeat />
      </button>
      <button
        type="button"
        class="control-btn"
        v-show="repeatState === 'context'"
        @click="repeat('track')"
        aria-label="Enable repeat track mode"
      >
        <Repeat1 />
      </button>
      <button
        type="button"
        class="control-btn"
        v-show="repeatState === 'track'"
        @click="repeat('off')"
        aria-label="Disable repeat"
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
  fill: var(--controls-color, #d6d6d6);
  stroke: var(--controls-color, #d6d6d6);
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

/* The global 3px focus ring (main.css), in the page ink: a white
   ring vanished on a light Match page (qa2-player). */
.controls button:focus-visible {
  outline-color: var(--player-text-color, #fff);
}

/* Rendered opacities the colour solver knows about (colors.ts works
   at the 0.8 off glyphs). The old inline 0.65 plus dead
   .shuffleButton/.repeatButton rules put the off states near 2:1 on
   mid-tone pages. On and off still read apart: full strength plus
   the state dot in the glyph. */
.nextButton,
.backButton {
  opacity: 0.88;
}

.controls .control-btn--off {
  opacity: 0.8;
}

/* Pressed, every playback button: the cover tone as a disc, full
   opacity, a 0.94 settle. The WebView square flash is off globally
   and this is what replaces it. */
.controls button {
  border-radius: 50%;
  transition:
    transform 90ms ease,
    background-color 90ms ease,
    opacity 90ms ease;
}

.controls button:active {
  opacity: 1;
  transform: scale(0.94);
  background: color-mix(in srgb, var(--controls-color, #d6d6d6) 30%, transparent);
}

/* The solid Pause glyph nearly fills its button, so the disc alone
   was subtle there. The glyph itself goes to page ink while pressed. */
.controls button:active svg {
  fill: var(--player-text-color, #fff);
  stroke: var(--player-text-color, #fff);
}
</style>
