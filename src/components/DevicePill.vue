<template>
  <button
    type="button"
    class="device-pill"
    :class="{
      'device-pill--hidden':
        !showPlayer || showSpeakerPicker || showLibrary || (hideControls && !showSettingButton),
      'device-pill--centered-art': effectiveTextOption === 'none',
      'device-pill--text-only': effectiveTextOption === 'text-only'
    }"
    @click="openPicker"
    aria-label="Choose speaker"
  >
    <span class="device-pill__dot" :class="{ 'device-pill__dot--playing': isPlaying }"></span>
    <span class="device-pill__name">{{ pillLabel }}</span>
  </button>
</template>

<script lang="ts" setup>
import { computed } from 'vue'
import { storeToRefs } from 'pinia'
import { useAppStore } from '@/stores/app'
import { useSpotifyStore } from '@/stores/spotify'
import { useMusicAssistantStore } from '@/stores/musicAssistant'
import { useSettingsStore } from '@/stores/settings'

const appStore = useAppStore()
const { effectiveTextOption } = storeToRefs(useSettingsStore())
const spotifyStore = useSpotifyStore()
const maStore = useMusicAssistantStore()

// No audio target when nothing is playing (Jared, 2026-12-15):
// showPlayer is false on the idle screen, including a pause that has
// aged into the Word Clock. A current track, playing or recently
// paused, keeps the pill.
const { hideControls, showSettingButton, showSpeakerPicker, showLibrary, showPlayer } =
  storeToRefs(appStore)
const { currentDeviceName, isPlaying, playbackSource } = storeToRefs(spotifyStore)
const { selectedPlayerName } = storeToRefs(maStore)

const pillLabel = computed(() => {
  // Show the MA selection (incl. group count) whenever one exists — the
  // pill used to ignore the group the library header showed
  // (100x-judge F34).
  if (playbackSource.value === 'ma' && selectedPlayerName.value)
    return selectedPlayerName.value
  return currentDeviceName.value || selectedPlayerName.value || 'Choose speaker'
})

function openPicker() {
  showSpeakerPicker.value = true
  spotifyStore.fetchDevices()
  maStore.fetchPlayers()
}
</script>

<style lang="scss" scoped>
.device-pill {
  position: absolute;
  /* Bottom padding matches the left offset so the chip sits the
     same distance from the bottom edge as from the left edge.
     The optical anchor is the dot (horizontally) and the pill's
     own bottom edge (vertically), so both use the same offset. */
  bottom: calc(var(--page-margin) - var(--space-4));
  /* Left-align the green dot with the album art's left edge
     (the art sits at --page-margin in the regular layout).
     The dot is inset by the pill's left padding (--space-4) and its
     1px border, so the pill border lands that far left of the art
     edge and the chip extends slightly left of the art. */
  left: calc(var(--page-margin) - var(--space-4) - 1px);
  z-index: 12;
  display: flex;
  align-items: center;
  gap: var(--space-2);
  min-height: 4.5rem;
  padding: 0 var(--space-4);
  /* Regular layouts: the chip ends at the art's right edge. Uncapped,
     a long Spotify device name ran 400px into the text column. The
     dot sits on the art's left edge, so the cap is the art plus the
     pill's own inset. Centered art and text-only override below. */
  max-width: calc(var(--art-regular-size) + var(--space-4) + 1px);
  border: 1px solid rgba(255, 255, 255, 0.25);
  border-radius: 999px;
  background: rgba(0, 0, 0, 0.45);
  backdrop-filter: blur(12px);
  color: #fff;
  font-family: var(--font-body);
  font-size: var(--type-label);
  font-weight: 600;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  line-height: 1;
  cursor: pointer;
  transition:
    opacity 0.5s ease,
    transform 0.5s ease,
    background-color 90ms ease,
    border-color 90ms ease;

  /* Pressed in the cover tone, like the playback buttons. The settle
     is quicker than the show and hide drift it shares a property with. */
  &:active {
    transform: scale(0.94);
    transition-duration: 90ms;
    background: color-mix(
      in srgb,
      var(--controls-color, #d6d6d6) 38%,
      rgba(0, 0, 0, 0.62)
    );
    border-color: var(--controls-color, #d6d6d6);
  }

  &:focus-visible {
    outline-color: var(--player-text-color, #fff);
  }

  &--hidden {
    opacity: 0;
    pointer-events: none;
    transform: translateY(8px);
  }

  /* Centered art (album art only), settled 2026-12-15. Jared's rule
     aligns the dot with the art unless the art is centered, and under
     the centered art there is nowhere for the chip to go: the stack
     centers cover, progress, and controls, and centering the chip
     would still cover the controls. It keeps the bottom-left page-margin
     anchor every other layout uses, dot on the margin, and its width
     is capped a --space-4 gap short of the centered controls row
     (34.4rem: four 5.6rem buttons, the 6rem play button, four
     --space-3 gaps), so a long device name ellipsizes instead of
     sliding under shuffle. Known rooms fit whole: the longest,
     Bedroom Bookshelf +6, measures 528.8 of the 628.2 available. */
  &--centered-art {
    max-width: calc(50% - 17.2rem - var(--page-margin) + 1px);
  }

  /* Text only has no art to align to, and the bottom-left anchor sat
     on the progress bar and clipped the controls row. The chip moves
     to the empty right end of that row, centered on it (the row is
     7.5rem tall, the chip 4.5rem), name ending on the page margin,
     capped a --space-4 gap short of the 41.5rem controls row. */
  &--text-only {
    left: auto;
    right: calc(var(--page-margin) - var(--space-4) - 1px);
    bottom: calc(var(--page-margin) + var(--space-4) + 1.5rem);
    max-width: calc(100vw - (2 * var(--page-margin)) - 41.5rem);
  }

  &__dot {
    width: 1rem;
    height: 1rem;
    flex: none;
    border-radius: 50%;
    background: var(--color-text-muted);

    &--playing {
      background: #1db954;
    }
  }

  &__name {
    /* Flex items refuse to shrink under their content without this,
       so the ellipsis never engaged and the caps above did nothing. */
    min-width: 0;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
}
</style>
