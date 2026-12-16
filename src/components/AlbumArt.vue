<template>
  <div class="now-playing__image">
    <transition name="fade">
      <!-- No artwork, or artwork that failed to load: a neutral tile
           with a note, not a broken img and not a blank slab that
           reads as a rendering fault (F30, qa2-player) -->
      <div
        v-if="!albumArtURL || albumArtURL === failedArtURL"
        key="no-art"
        class="now-playing__image-placeholder"
        role="img"
        aria-label="No album art"
      >
        <svg viewBox="0 0 100 100" aria-hidden="true">
          <polygon points="47,20 90,12 90,27 47,35" />
          <rect x="47" y="20" width="5" height="57" />
          <rect x="85" y="13" width="5" height="57" />
          <ellipse cx="37" cy="79" rx="15" ry="11" transform="rotate(-18 37 79)" />
          <ellipse cx="75" cy="72" rx="15" ry="11" transform="rotate(-18 75 72)" />
        </svg>
      </div>
      <img
        v-else
        :key="albumArtURL"
        :src="albumArtURL"
        :style="`margin-bottom: ${
          miscellaneousOption.includes('show-progress-bar') ? '15px' : '0px'
        }`"
        alt="Album Art"
        @error="failedArtURL = albumArtURL"
      />
    </transition>
  </div>
</template>

<script lang="ts" setup>
import { useSettingsStore } from '@/stores/settings'
import { storeToRefs } from 'pinia'
import { useTrackTransitionStore } from '@/stores/trackTransition'
import { computed, ref } from 'vue'

const settingsStore = useSettingsStore()
// The displayed track, not the source: the cover is preloaded and
// decoded before this flips, so the crossfade never fades in a blank.
const { displayedTrack } = storeToRefs(useTrackTransitionStore())
const albumArtURL = computed(() => displayedTrack.value?.art ?? '')
const { miscellaneousOption } = storeToRefs(settingsStore)
// The URL that failed in the img itself. Preparation can time out and
// still show the track, so the element gets the last word.
const failedArtURL = ref('')
</script>

<style lang="scss" scoped>
.now-playing {
  &__cover {
    position: relative;
    width: var(--album-art-size);
    max-width: 95vmin;
    display: block;
  }

  &__image {
    position: relative;
    width: 100%;
    height: 100%;

  &-placeholder {
    position: absolute;
    inset: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    background: #1c1c1c;
    border-radius: var(--art-radius);
    box-shadow: 0px 0px 25px 0px #00000040;

    svg {
      width: 34%;
      height: 34%;
      /* Solid, so overlapping note shapes do not double up. */
      fill: #4a4a4a;
    }
  }
    //box-shadow: 1px 1px 16px -2px rgba(0, 0, 0, 0.3);
    aspect-ratio: 1;
    border-radius: var(--art-radius);
  }
}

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

/* Song-to-song crossfade, 850ms to match TRACK_TRANSITION_MS. The new
   cover fades in on top while the old one holds underneath: fading
   both at once dips the combined brightness halfway through, which
   reads as a blink on the black page. The leaving cover eases to
   0.99 only so the WebView reports a real transition end. */
.fade-enter-active {
  transition: opacity 850ms cubic-bezier(0.65, 0, 0.35, 1);
  z-index: 2;
}

.fade-leave-active {
  transition: opacity 850ms cubic-bezier(0.65, 0, 0.35, 1);
  z-index: 1;
}

.fade-enter-from {
  opacity: 0;
}

.fade-enter-to,
.fade-leave-from {
  opacity: 1;
}

.fade-leave-to {
  opacity: 0.99;
}

@media (prefers-reduced-motion: reduce) {
  .fade-enter-active,
  .fade-leave-active {
    transition-duration: 1ms;
  }
}

.now-playing__image img {
  position: absolute;
  /* Stack the images */
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  /* Local files and video thumbs arrive 16:9. Crop to the square,
     never stretch circles into ellipses. */
  object-fit: cover;
  box-shadow: 0px 0px 25px 0px #00000040;
  border-radius: var(--art-radius);
  aspect-ratio: 1;
  max-width: 100%;
}
</style>
