<template>
  <div class="now-playing" :class="{ 'now-playing--active': isTextOnly }">
    <!-- Text-only layout (TextOnlyPlayer) -->
    <template v-if="isTextOnly">
      <div class="top-details">
        <div class="track-text">
          <transition name="track-fade">
            <div class="track-text__layer" :key="trackKey">
              <h1 class="now-playing__track text-clamp-4" :class="titleLengthClass">
                {{ displayedTrack?.name }}
              </h1>
              <h2 class="now-playing__artists text-clamp-2">
                {{ displayedTrack?.artist }}
              </h2>
            </div>
          </transition>
        </div>
      </div>

      <transition name="fade-up">
        <div
          class="bottom-controls"
          v-show="!hideControls"
          :style="showSettingButton ? 'translate: 0px -20px;' : ''"
        >
          <PlayerControls />
        </div>
      </transition>

      <div
        class="bottom-progress"
        v-if="miscellaneousOption.includes('show-progress-bar')"
        :style="
          showSettingButton ? ' opacity: 0.5; translate: 0px -20px;' : 'opacity: 1; translate: 0px;'
        "
      >
        <ProgressBar />
      </div>
    </template>

    <!-- No-text layout (NoTextPlayer) -->
    <template v-else-if="isNoText">
      <div>
        <div
          class="now-playing__cover now-playing__cover--notext"
          :class="{ 'now-playing__cover--controls-up': !hideControls }"
        >
          <div class="art-container">
            <AlbumArt />
            <ProgressBar v-if="miscellaneousOption.includes('show-progress-bar')" />
          </div>
          <div class="touch-screen">
            <TouchScreen />
          </div>
          <!-- Below the art. When this row is up, art, progress, and
               controls center as one stack; only transforms and
               opacity animate, reversing from wherever they are. -->
          <div class="art-controls" :class="{ 'art-controls--hidden': hideControls }">
            <PlayerControls />
          </div>
        </div>
      </div>
    </template>

    <!-- Regular layout (RegularPlayer) -->
    <template v-else>
      <div class="container">
        <div class="now-playing__cover">
          <AlbumArt />
          <ProgressBar v-if="miscellaneousOption.includes('show-progress-bar')" />
        </div>
        <div class="now-playing__details">
          <div class="track-text" ref="trackTextEl">
            <transition
              name="track-fade"
              @before-enter="onTextBeforeEnter"
              @enter="onTextEnter"
            >
              <div class="track-text__layer" :key="trackKey">
                <h1 class="now-playing__track text-clamp-2" :class="titleLengthClass">
                  {{ displayedTrack?.name }}
                </h1>
                <h2 class="now-playing__artists text-clamp-2">
                  {{ displayedTrack?.artist }}
                </h2>
              </div>
            </transition>
          </div>
          <div class="now-playing__controls" v-show="!hideControls">
            <PlayerControls />
          </div>
        </div>
      </div>
    </template>

    <!-- Touch screen overlay whenever controls are hidden (all layouts):
         tap bumps presence to 'close'. Without this the regular layout's
         only TouchScreen sits inside the hidden controls (100x-judge F1). -->
    <div class="touch-screen" v-if="hideControls">
      <TouchScreen />
    </div>
  </div>
</template>

<script lang="ts" setup>
import ProgressBar from '@/components/ProgressBar.vue'
import PlayerControls from '@/components/PlayerControls.vue'
import { useTrackTransitionStore } from '@/stores/trackTransition'
import { trackTransitionMs } from '@/utils/trackTransition'
import { storeToRefs } from 'pinia'
import { useSettingsStore } from '@/stores/settings'
import { useAppStore } from '@/stores/app'
import AlbumArt from './AlbumArt.vue'
import TouchScreen from './TouchScreen.vue'
import { computed, defineOptions, ref } from 'vue'

defineOptions({
  name: 'NowPlayingPlayer'
})

const settingsStore = useSettingsStore()
const appStore = useAppStore()

const { effectiveTextOption: textOption, miscellaneousOption } =
  storeToRefs(settingsStore)
// The displayed track flips only once the new cover and colours are
// ready, so text crossfades in step with art and background.
const { displayedTrack } = storeToRefs(useTrackTransitionStore())
const trackKey = computed(() => {
  const track = displayedTrack.value
  return track ? `${track.id}|${track.name}|${track.artist}` : 'no-track'
})

// A two-line title becoming a one-line title would otherwise snap the
// controls up at the end of the crossfade. The stack height eases
// from the old text to the new text over the same 850ms.
const trackTextEl = ref<HTMLElement | null>(null)
let textHeightFrom = 0
let textHeightToken = 0

function onTextBeforeEnter() {
  textHeightFrom = trackTextEl.value?.offsetHeight ?? 0
}

function onTextEnter(el: Element) {
  const stack = trackTextEl.value
  const duration = trackTransitionMs()
  if (!stack || !textHeightFrom || !duration) return
  const to = (el as HTMLElement).offsetHeight
  if (!to || to === textHeightFrom) return
  const token = ++textHeightToken
  stack.style.transition = 'none'
  stack.style.height = `${textHeightFrom}px`
  void stack.offsetHeight
  stack.style.transition = `height ${duration}ms cubic-bezier(0.65, 0, 0.35, 1)`
  stack.style.height = `${to}px`
  setTimeout(() => {
    if (token !== textHeightToken) return
    stack.style.transition = ''
    stack.style.height = ''
  }, duration + 50)
}
const { hideControls, showSettingButton } = storeToRefs(appStore)
// Long titles shrink before they clamp. XL used to cut a long title
// mid-word at full size while the column still had room.
const titleLengthClass = computed(() => {
  const length = displayedTrack.value?.name.length ?? 0
  return length > 72 ? 'now-playing__track--very-long' : length > 42 ? 'now-playing__track--long' : ''
})

const isTextOnly = computed(() => textOption.value === 'text-only')
const isNoText = computed(() => textOption.value === 'none')
</script>

<style lang="scss" scoped>
/* Portal refinement: one grid, clamp-bounded type, nothing off-screen.
   Layout tokens live in styles/global/variables.scss. The previous
   6.445vw track size + 83vw width + vh line-heights are gone. */
.now-playing {
  /* Player ink only, set per cover in colors.ts. The global text
     colour stays white for the dark overlays and Settings, which a
     light Match cover must not turn black. */
  color: var(--player-text-color, var(--color-text-primary));
  display: flex;
  align-items: center;
  justify-content: center;
  height: 100vh;
  width: 100%;
  overflow: hidden;
  font-size: var(--text-size);
  box-sizing: border-box;

  &__cover {
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: stretch;
    gap: var(--progress-gap);
    flex: none;
  }

  &__details {
    display: flex;
    flex-direction: column;
    justify-content: center;
    min-width: 0;
    /* v3: no artificial cap — the grid column is the constraint, so
       the text block uses the full width the frame gives it. */
  }

  &__track {
    font-family: var(--font-body);
    font-size: var(--track-text-size, var(--type-track));
    font-weight: var(--font-weight-bold);
    /* 1.15, not 1.05: at 1.05 the -webkit-line-clamp box (overflow
       hidden) clipped the descenders of the last line, and the
       artist line sits directly under it. The padding gives the
       descenders room inside the clamp box. */
    line-height: 1.15;
    padding-bottom: 0.12em;
    letter-spacing: -0.02em;
    text-align: left;
    margin: 0;
    max-width: 100%;
    overflow-wrap: break-word;
    text-wrap: balance;
  }

  &__artists {
    font-family: var(--font-body);
    font-size: var(--artist-text-size, var(--type-artist));
    font-weight: var(--font-weight-medium);
    line-height: 1.15;
    letter-spacing: -0.01em;
    text-align: left;
    /* 0.65 left artist text at about 2.4:1 on Contrast covers. */
    opacity: 0.88;
    margin: var(--space-2) 0 0;
    max-width: 100%;
    overflow-wrap: break-word;
    text-wrap: balance;
  }

  &__controls {
    margin-top: var(--space-8);
    transition: opacity 0.5s ease;
  }

  &--active {
    align-items: center;
    justify-content: center;
  }
}

/* Regular layout: art column + text column on one baseline grid */
.container {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  align-items: center;
  gap: var(--space-8);
  width: 100%;
  padding: var(--page-margin);
  box-sizing: border-box;

  .now-playing__cover {
    width: var(--art-regular-size);
  }
}

@media (max-width: 900px) {
  .container {
    grid-template-columns: minmax(0, 1fr);
    justify-items: center;
    gap: var(--space-4);

    .now-playing__details {
      align-items: center;
      text-align: center;
    }

    .now-playing__track,
    .now-playing__artists {
      text-align: center;
    }
  }
}

/* No-text (album art only) layout. Hidden controls: cover on the
   screen center. Controls up: the cover eases up by half the chrome
   so cover, progress, and controls center as one composed stack.
   Keeping the cover centered regardless left 134 CSS px above it and
   8 below the controls at the Portal viewport, which Jared flagged
   as tight on 2026-12-15. Size never changes. */
.now-playing__cover.now-playing__cover--notext {
  position: fixed;
  inset: 0;
  /* The regular layout sets a cover width through an ancestor
     .container, which also matches the player wrapper. Art-only is
     the full screen, not that column. */
  width: auto;
  height: auto;
  max-width: none;
}

.art-container {
  position: absolute;
  left: 50%;
  top: 50%;
  width: var(--art-only-size);
  height: var(--art-only-size);
  transform: translate(-50%, -50%);
  transition: transform 550ms cubic-bezier(0.22, 1, 0.36, 1);
  will-change: transform;
  z-index: 1;
}

.now-playing__cover--controls-up .art-container {
  transform: translate(-50%, calc(-50% - var(--art-only-stack-shift)));
}

.art-container .progress-container {
  position: absolute;
  top: calc(100% + var(--progress-gap));
  left: 1px;
}

/* Progress bar under album art: 2px narrower than the art in total
   (1px per side), centered. Jared asked for 2px wider than the former
   calc(100% - 4px) on 2026-12-15. */
.now-playing__cover .progress-container,
.art-container .progress-container {
  width: calc(100% - 2px);
}

.controls {
  margin-top: var(--space-6);
  display: flex;
  justify-content: center;
}

/* Album-art-only controls (Jared, 2026-12-15: the animation bringing
   them on and off was not smooth). v-show used to add and remove the
   row from layout, so the centered art snapped up or down while the
   controls faded. The row is now positioned below the screen-centered
   cover, the art size never changes, and the stack eases with
   transform and opacity only, on the tier-morph curve. Rapid
   presence or touch toggles reverse the CSS transition from its
   current value instead of restarting. */
.art-controls {
  position: absolute;
  left: 0;
  right: 0;
  top: calc(
    50% - var(--art-only-stack-shift) + (var(--art-only-size) / 2) + var(--progress-gap) +
      var(--progress-height) + var(--art-controls-gap)
  );
  height: var(--art-controls-height);
  z-index: 3;
  display: flex;
  justify-content: center;
  align-items: center;
  opacity: 1;
  transform: translateY(0);
  transition:
    opacity 550ms cubic-bezier(0.22, 1, 0.36, 1),
    transform 550ms cubic-bezier(0.22, 1, 0.36, 1);
  will-change: opacity, transform;
}

/* Match the compact art-only reserve in variables.scss. Text-layout
   controls keep their original size. */
.art-controls :deep(.controls button) {
  width: 5.6rem;
  height: 5.6rem;
}

.art-controls :deep(.controls button[aria-label='Play']),
.art-controls :deep(.controls button[aria-label='Pause']) {
  width: var(--art-controls-height);
  height: var(--art-controls-height);
}

.art-controls :deep(.controls svg) {
  width: 4.6rem;
  height: 4.6rem;
}

.art-controls :deep(.controls .backButton svg),
.art-controls :deep(.controls .nextButton svg) {
  width: 5.2rem;
  height: 5.2rem;
}

.art-controls :deep(.controls button[aria-label='Play'] svg),
.art-controls :deep(.controls button[aria-label='Pause'] svg) {
  width: var(--art-controls-height);
  height: var(--art-controls-height);
}

.art-controls--hidden {
  opacity: 0;
  /* Travel down with the recentering cover, plus the small fade drop. */
  transform: translateY(calc(var(--art-only-stack-shift) + 18px));
  pointer-events: none;
}

@media (prefers-reduced-motion: reduce) {
  .art-controls,
  .art-container {
    transition-duration: 1ms;
  }
}

.touch-screen {
  position: fixed;
  z-index: 2;
  height: 100vh;
  width: 100vw;
  top: 0;
  left: 0;
  overflow: hidden;
}

/* Text-only layout: same page margin, bounded type.
   v3: sized to fill the frame — this layout is pure type. */
.top-details {
  position: absolute;
  top: var(--page-margin);
  left: var(--page-margin);
  right: var(--page-margin);

  .now-playing__track {
    font-size: clamp(4rem, 7vw, 9rem);
  }

  .now-playing__artists {
    font-size: clamp(2.5rem, 3.5vw, 4.5rem);
  }
}

.bottom-controls {
  position: absolute;
  left: var(--page-margin);
  bottom: calc(var(--page-margin) + var(--space-4));
  transition: translate 0.5s ease;
}

.bottom-progress {
  position: absolute;
  left: var(--page-margin);
  right: var(--page-margin);
  bottom: var(--page-margin);
  transition:
    opacity 0.5s ease,
    translate 0.5s ease;
}

/* Song-to-song text crossfade, 850ms to match TRACK_TRANSITION_MS.
   Old and new text share one grid cell, so nothing reflows while they
   overlap; the stack height is eased in JS. A small rise on the new
   text gives the change direction without sliding the layout. */
.track-text {
  display: grid;
}

.track-text__layer {
  grid-area: 1 / 1;
  align-self: start;
  min-width: 0;
}

.track-fade-enter-active,
.track-fade-leave-active {
  transition:
    opacity 850ms cubic-bezier(0.65, 0, 0.35, 1),
    transform 850ms cubic-bezier(0.65, 0, 0.35, 1);
}

.track-fade-enter-from {
  opacity: 0;
  transform: translateY(14px);
}

.track-fade-leave-to {
  opacity: 0;
  transform: translateY(-10px);
}

@media (prefers-reduced-motion: reduce) {
  .track-fade-enter-active,
  .track-fade-leave-active {
    transition-duration: 1ms;
  }
}

.multiline-ellipsis {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  overflow: hidden;
  text-overflow: ellipsis;
}

.ellipsis {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  width: 100%;
  display: block;
}

.now-playing__track.now-playing__track--long {
  font-size: calc(var(--track-text-size, var(--type-track)) * 0.7);
  -webkit-line-clamp: 3;
}

.now-playing__track.now-playing__track--very-long {
  font-size: calc(var(--track-text-size, var(--type-track)) * 0.56);
  -webkit-line-clamp: 3;
}

.text-clamp-4 {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 4;
  overflow: hidden;
}

.text-clamp-2 {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  overflow: hidden;
}
</style>

<style lang="scss">
.controls .touch-screen {
  display: none;
}
</style>
