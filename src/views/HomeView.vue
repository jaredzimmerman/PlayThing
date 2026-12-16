<template>
  <div id="app" :class="{ 'has-disconnect-banner': showDisconnectBanner }">
    <NowPlaying />
    <!-- Live-source disconnect banner: offline must not look identical to
         healthy playback (100x-judge F44). -->
    <div
      v-if="showDisconnectBanner"
      class="disconnect-banner"
      :class="{ 'disconnect-banner--art-only': showPlayer && effectiveTextOption === 'none' }"
      role="alert"
    >
      <span class="disconnect-banner__message">{{ disconnectMessage }}</span>
      <button
        v-if="!maConnected"
        type="button"
        class="disconnect-banner__retry"
        :disabled="maConnecting"
        @click="maStore.connect()"
      >
        <LoadingSpinner v-if="maConnecting" label="Reconnecting" />
        <span>Retry</span>
      </button>
      <button
        type="button"
        class="disconnect-banner__dismiss"
        aria-label="Dismiss"
        @click="bannerDismissed = true"
      >
        <UiIcon name="close" />
      </button>
    </div>
    <DevicePill />
    <SpeakerPicker />
    <LibraryBrowse />
    <button
      type="button"
      v-show="showSettingButton && !overlayOpen"
      class="settings-container fade-slide-up"
      :class="{
        'settings-container--player': showPlayer,
        'settings-container--corner': showPlayer && effectiveTextOption !== 'text-only',
        'settings-container--text-only': showPlayer && effectiveTextOption === 'text-only'
      }"
      ref="settingButton"
      @click="openSettings"
    >
      <SettingIcon aria-hidden="true" />
      <span>SETTINGS</span>
    </button>
  </div>
</template>

<script lang="ts" setup>
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import NowPlaying from '@/components/NowPlaying.vue'
import DevicePill from '@/components/DevicePill.vue'
import SpeakerPicker from '@/components/SpeakerPicker.vue'
import LibraryBrowse from '@/components/LibraryBrowse.vue'
import { useRouter } from 'vue-router'
import { useAppStore } from '@/stores/app'
import { usePresenceStore } from '@/stores/presence'
import { useMusicAssistantStore } from '@/stores/musicAssistant'
import { useSettingsStore } from '@/stores/settings'
import SettingIcon from '@/assets/SettingIcon.svg?component'
import LoadingSpinner from '@/components/LoadingSpinner.vue'
import UiIcon from '@/components/UiIcon.vue'
import { storeToRefs } from 'pinia'
const router = useRouter()
const appStore = useAppStore()
const presenceStore = usePresenceStore()
const maStore = useMusicAssistantStore()
const { showSettingButton, showSpeakerPicker, showLibrary, showPlayer, showRecentlyPlayed } =
  storeToRefs(appStore)
const { effectiveTextOption } = storeToRefs(useSettingsStore())
const {
  connected: maConnected,
  connecting: maConnecting,
  connectionError: maError
} = storeToRefs(maStore)

const online = ref(navigator.onLine)
const onOnline = () => (online.value = true)
const onOffline = () => (online.value = false)
onMounted(() => {
  window.addEventListener('online', onOnline)
  window.addEventListener('offline', onOffline)
})
onUnmounted(() => {
  window.removeEventListener('online', onOnline)
  window.removeEventListener('offline', onOffline)
})

// The picker and library carry their own disconnected and error
// surfaces, and Recents is a sheet of its own, so neither the banner
// nor the Settings button rides on top of an overlay. The button used
// to overlap the picker chevron and sit sharp over library covers,
// and the banner covered the Recents heading (QA Dec 15, 2026).
// Idle Recents is not an overlay, so the button stays reachable there.
const overlayOpen = computed(
  () => showSpeakerPicker.value || showLibrary.value || showRecentlyPlayed.value
)
const disconnected = computed(
  () => !online.value || (!maConnected.value && maError.value !== '')
)
const bannerDismissed = ref(false)
watch(disconnected, (isDisconnected) => {
  if (!isDisconnected) bannerDismissed.value = false
})
const showDisconnectBanner = computed(
  () => disconnected.value && !bannerDismissed.value && !overlayOpen.value
)
// Settings shows only on a swipe up from the bottom edge (Jared,
// 2026-12-15). The old idle close-tier reveal is gone: walking up to
// the Word Clock, tapping, and presence tiers never show it.
const disconnectMessage = computed(() =>
  !online.value
    ? maConnected.value
      ? 'OFFLINE · CHECK CONNECTION'
      : 'OFFLINE · MUSIC ASSISTANT UNREACHABLE'
    : 'MUSIC ASSISTANT DISCONNECTED'
)

function openSettings() {
  showSettingButton.value = false
  router.push('/settings')
}

onMounted(async () => {
  presenceStore.init()
  // Await the MA connect before the ?view=library browse: browseLibrary
  // fired on load used to race the connecting socket and fall back to the
  // CORS-blocked HTTP /api, so the library opened with an error (Dec 12).
  await maStore.connect()
  // Preview helpers: ?view=picker|library opens an overlay on load.
  const view = new URLSearchParams(window.location.search).get('view')
  if (view === 'picker') showSpeakerPicker.value = true
  if (view === 'library') {
    showLibrary.value = true
    maStore.browseLibrary('albums')
  }
})
</script>
<style lang="scss" scoped>
#app {
  position: relative;
  width: 100vw;
  height: 100vh;
  overflow-x: hidden;
  overflow-y: hidden;
}

.fade-effect {
  filter: brightness(0.5);
  transition: filter 0.5s ease;
}

.disconnect-banner {
  position: absolute;
  top: var(--page-margin);
  left: 50%;
  transform: translateX(-50%);
  z-index: 40;
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: var(--space-1) var(--space-2);
  padding: var(--space-1) var(--space-1) var(--space-1) var(--space-4);
  border: 2px solid #ff8a80;
  border-radius: 999px;
  /* Solid, so it reads the same on a light Match cover as on black. */
  background: #000;
  color: #ff8a80;
  font-family: var(--font-body);
  font-size: var(--type-label);
  font-weight: var(--font-weight-semibold);
  letter-spacing: 0.1em;
  white-space: nowrap;

  &__retry {
    display: inline-flex;
    align-items: center;
    gap: var(--space-1);
    min-height: var(--touch-min);
    padding: 0 var(--space-3);
    border: 2px solid #ff8a80;
    border-radius: 999px;
    background: none;
    color: #ff8a80;
    font-family: var(--font-body);
    font-size: var(--type-label);
    font-weight: var(--font-weight-semibold);
    letter-spacing: 0.1em;
    text-transform: uppercase;
    cursor: pointer;
    transition:
      background-color 0.08s ease,
      color 0.08s ease;

    &:active:not(:disabled) {
      background: #ff8a80;
      color: #000;
    }

    &:focus-visible {
      outline: 3px solid #ff8a80;
      outline-offset: 3px;
    }

    &:disabled {
      cursor: default;
      opacity: 0.65;
    }
  }

  &__dismiss {
    width: var(--touch-min);
    height: var(--touch-min);
    flex: none;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 0;
    border: none;
    border-radius: 50%;
    background: none;
    color: #ff8a80;
    cursor: pointer;
    transition:
      background-color 0.08s ease,
      color 0.08s ease;

    svg {
      width: 1.875rem;
      height: 1.875rem;
    }

    &:active {
      background: #ff8a80;
      color: #000;
    }

    &:focus-visible {
      outline: 3px solid #ff8a80;
      outline-offset: -3px;
    }
  }

  /* Art-only: the centered cover reaches nearly to the top edge, so
     a centered banner sat on the art. The top-left corner is empty
     in every pose; the chip wraps inside the margin beside the cover
     and never crosses it. */
  &--art-only {
    left: var(--page-margin);
    transform: none;
    white-space: normal;
    line-height: 1.25;
    font-size: var(--type-label);
    border-radius: 2rem;
    max-width: calc((100vw - var(--art-only-size)) / 2 - var(--page-margin) - var(--space-3));
  }
}

/* Text-only: the title owns the top of the screen, so the banner
   reserves its strip and the type eases below it instead of being
   covered (Player.vue transitions the move). */
.has-disconnect-banner :deep(.top-details) {
  top: calc(var(--page-margin) + 6.5rem);
}

.settings-container {
  position: absolute;
  bottom: var(--page-margin);
  left: 50%;
  --settings-x: -50%;
  transform: translateX(var(--settings-x));
  /* White on the dark idle and Recents screens. Over a player it takes
     the player ink instead, below. */
  color: var(--color-text-primary);
  display: flex;
  justify-content: center;
  align-items: center;
  gap: var(--space-1);
  /* v4: 4.5rem (72px) touch target, was 3rem (48px) */
  min-height: 4.5rem;
  padding: 0 var(--space-3);
  font-family: var(--font-body);
  font-size: var(--type-label);
  font-weight: var(--font-weight-semibold);
  line-height: 1;
  letter-spacing: 0.1em;
  cursor: pointer;
  background: none;
  border: none;
  border-radius: 999px;
  transition: background-color 0.08s ease;
  /* z-31: above Recents (z-30) so the button stays reachable on
     Recents idle, below the disconnect banner (z-40). Overlays hide
     it outright, above. */
  z-index: 31;

  /* A gray wash rather than white or black: this button sits on the
     black clock and on light Match covers, and its ink flips. */
  &:active {
    background: rgba(128, 128, 128, 0.45);
  }

  &:focus-visible {
    outline: 3px solid currentColor;
    outline-offset: -3px;
  }

  svg {
    width: 2rem;
    height: 2rem;
    flex: none;
  }

  /* The icon file paints itself white; it follows the label here. */
  :deep(path) {
    fill: currentColor;
  }

  /* A light Match cover flips the title and controls to black ink, and
     this button was the one white thing left on the page, at about
     1.5:1 on the audit's yellow cover. It sits on the player, so it
     takes the player ink, but only while a player is up: the variable
     keeps the last cover's ink, and black on the Word Clock would be
     no button at all. */
  &--player {
    color: var(--player-text-color, var(--color-text-primary));
  }

  /* Over a player, Settings belongs in the empty bottom-right
     corner on the speaker pill's baseline. Screen center floated
     32px above that row in text layouts and sat on Pause in
     art-only. The bottom swipe that reveals it is unchanged. */
  &--corner {
    left: auto;
    right: calc(var(--page-margin) - var(--space-3));
    bottom: calc(var(--page-margin) - var(--space-4));
    --settings-x: 0%;
  }

  /* Text-only already has the pill at the right of its controls row
     and a full-width progress bar below it, so Settings takes the
     empty top-right corner instead of crossing either. */
  &--text-only {
    left: auto;
    right: calc(var(--page-margin) - var(--space-3));
    top: calc(var(--page-margin) - var(--space-4));
    bottom: auto;
    --settings-x: 0%;
  }

  &.fade-slide-up {
    opacity: 0;
    animation: fadeSlideUp 0.5s forwards;
  }

  @keyframes fadeSlideUp {
    from {
      opacity: 0;
      transform: translate(var(--settings-x), 20px);
    }
    to {
      opacity: 1;
      transform: translate(var(--settings-x), 0);
    }
  }
}
</style>
