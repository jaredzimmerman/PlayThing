<template>
  <div class="picker" v-if="showSpeakerPicker">
    <div class="picker__header">
      <h2>SPEAKERS</h2>
      <CloseButton @click="showSpeakerPicker = false" />
    </div>

    <ScrollRegion class="picker__scroll">
      <section>
        <h3>Sonos · Music Assistant</h3>

        <div v-if="!connected" class="picker__empty">
          <p>
            Music Assistant is not connected, so there are no Sonos speakers to choose. Add the
            server and token in Settings.
          </p>
          <button type="button" class="picker__action" @click="openSettings">Open Settings</button>
        </div>
        <div v-else-if="players.length === 0" class="picker__empty">
          <p>
            No speakers found. Check that your Sonos speakers are on and Music Assistant can see
            them.
          </p>
          <button type="button" class="picker__action" @click="openSettings">Open Settings</button>
        </div>

        <ul v-else class="picker__rooms">
          <li
            v-for="player in players"
            :key="player.player_id"
            :class="{ active: player.player_id === selectedPlayerId }"
          >
            <button type="button" class="picker__row" @click="selectPlayer(player.player_id)">
              <span class="picker__mark">
                <UiIcon v-if="player.player_id === selectedPlayerId" name="check" />
              </span>
              <span class="picker__name">{{ player.name }}</span>
              <span v-if="stateLabel(player)" class="picker__state">{{ stateLabel(player) }}</span>
            </button>
            <button
              v-if="player.player_id !== selectedPlayerId"
              type="button"
              class="picker__group"
              :class="{ 'picker__group--on': groupMemberIds.includes(player.player_id) }"
              :aria-pressed="groupMemberIds.includes(player.player_id)"
              @click="toggleGroupMember(player.player_id)"
              :aria-label="
                groupMemberIds.includes(player.player_id)
                  ? `Remove ${player.name} from the group`
                  : `Add ${player.name} to the group`
              "
            >
              <UiIcon :name="groupMemberIds.includes(player.player_id) ? 'check' : 'plus'" />
            </button>
          </li>
        </ul>

        <p v-if="groupSummary" class="picker__group-summary">{{ groupSummary }}</p>

        <div v-if="selectedPlayer" class="picker__volume">
          <span class="picker__volume-label">Volume</span>
          <input
            type="range"
            min="0"
            max="100"
            :class="{ 'picker__slider--unknown': volume === null }"
            :style="{ '--volume-pct': `${volume ?? 0}%` }"
            :value="volume ?? 0"
            @input="onVolume"
            :aria-label="`Volume for ${selectedPlayer.name}`"
          />
          <span class="picker__volume-value">{{ volumeLabel }}</span>
        </div>
      </section>

      <section>
        <button
          type="button"
          class="picker__section-toggle"
          :aria-expanded="showSpotify"
          @click="showSpotify = !showSpotify"
        >
          <h3>Spotify devices</h3>
          <span class="picker__count">{{ availableDevices.length }}</span>
          <UiIcon name="chevron-right" class="picker__chevron" :class="{ open: showSpotify }" />
        </button>
        <ul v-if="showSpotify" class="picker__rooms">
          <li
            v-for="device in availableDevices"
            :key="device.id"
            :class="{ active: device.is_active }"
          >
            <button type="button" class="picker__row" @click="transfer(device.id)">
              <span class="picker__mark">
                <UiIcon v-if="device.is_active" name="check" />
              </span>
              <span class="picker__name">{{ device.name }}</span>
              <span v-if="deviceLabel(device)" class="picker__state">
                {{ deviceLabel(device) }}
              </span>
            </button>
          </li>
        </ul>
        <p v-if="showSpotify && availableDevices.length === 0" class="picker__note">
          No Spotify devices found. Open Spotify on a phone or computer and it will show up here.
        </p>
      </section>

      <section>
        <button type="button" class="picker__library" :disabled="!connected" @click="openLibrary">
          <span>Library</span>
          <span v-if="!connected" class="picker__library-why"> Needs Music Assistant </span>
          <UiIcon v-else name="chevron-right" class="picker__chevron" />
        </button>
      </section>
    </ScrollRegion>
  </div>
</template>

<script lang="ts" setup>
import { computed, ref } from 'vue'
import { storeToRefs } from 'pinia'
import { useRouter } from 'vue-router'
import { useAppStore } from '@/stores/app'
import { useSpotifyStore, type SpotifyDeviceInfo } from '@/stores/spotify'
import { useMusicAssistantStore } from '@/stores/musicAssistant'
import type { MaPlayer } from '@/types/musicAssistant'
import CloseButton from './CloseButton.vue'
import ScrollRegion from './ScrollRegion.vue'
import UiIcon from './UiIcon.vue'

const router = useRouter()
const appStore = useAppStore()
const spotifyStore = useSpotifyStore()
const maStore = useMusicAssistantStore()

const { showSpeakerPicker, showLibrary } = storeToRefs(appStore)
const { availableDevices } = storeToRefs(spotifyStore)
const { players, selectedPlayerId, selectedPlayer, groupMemberIds, connected } =
  storeToRefs(maStore)

const showSpotify = ref(false)

const volume = computed(() => selectedPlayer.value?.volume_level ?? null)
const volumeLabel = computed(() => {
  if (selectedPlayer.value?.volume_muted) return 'Muted'
  // Null used to render as 0, which reads as muted (QA Dec 15, 2026).
  return volume.value === null ? 'Unknown' : String(Math.round(volume.value))
})

const groupSummary = computed(() => {
  const selected = selectedPlayer.value
  if (!selected || groupMemberIds.value.length === 0) return ''
  const names = groupMemberIds.value
    .map((id) => players.value.find((p) => p.player_id === id)?.name)
    .filter(Boolean)
  return names.length ? `Grouped: ${selected.name} with ${names.join(', ')}` : ''
})

// Human states, and only the ones worth reading. Seven rooms saying
// IDLE, plus raw UNKNOWN and BUFFERING, was noise (QA Dec 15, 2026).
function stateLabel(player: MaPlayer): string {
  if (groupMemberIds.value.includes(player.player_id)) return 'Grouped'
  if (player.powered === false || player.playback_state === 'off') return 'Off'
  switch (player.playback_state) {
    case 'playing':
      return 'Playing'
    case 'paused':
      return 'Paused'
    case 'buffering':
      return 'Buffering'
    default:
      return ''
  }
}

const DEVICE_TYPES: Record<string, string> = {
  Smartphone: 'Phone',
  Tablet: 'Tablet',
  Computer: 'Computer',
  Speaker: 'Speaker',
  TV: 'TV',
  AVR: 'Receiver',
  STB: 'Set top box',
  AudioDongle: 'Dongle',
  GameConsole: 'Game console',
  CastVideo: 'Cast',
  CastAudio: 'Cast',
  Automobile: 'Car'
}

function deviceLabel(device: SpotifyDeviceInfo): string {
  if (device.is_active) return 'Playing here'
  return DEVICE_TYPES[device.type] ?? ''
}

function selectPlayer(playerId: string) {
  maStore.selectPlayer(playerId)
}

function toggleGroupMember(playerId: string) {
  maStore.toggleGroupMember(playerId)
}

function onVolume(event: Event) {
  const value = Number((event.target as HTMLInputElement).value)
  if (selectedPlayerId.value) maStore.setVolume(selectedPlayerId.value, value)
}

function transfer(deviceId: string) {
  spotifyStore.transferPlayback(deviceId)
}

function openSettings() {
  showSpeakerPicker.value = false
  router.push('/settings')
}

function openLibrary() {
  showSpeakerPicker.value = false
  showLibrary.value = true
  maStore.browseLibrary('albums')
}
</script>

<style lang="scss" scoped>
/* Portal refinement: one margin, fixed name/state/action columns,
   hairline separators.
 *
 * QA Dec 15, 2026: the whole overlay was the scroller, so seven rooms
 * scrolled the close button off screen just to reveal Library, and a
 * mask fade to transparent leaked bright covers through the sheet.
 * The header sits outside the scroll region now, rooms run in two
 * columns, and the usual house fits on one screen
 * with volume, Spotify, and Library all visible. */
.picker {
  position: absolute;
  inset: 0;
  z-index: 20;
  display: flex;
  flex-direction: column;
  background: rgba(0, 0, 0, 0.96);
  backdrop-filter: blur(15px);
  color: var(--color-text-primary);
  font-family: var(--font-body);
  padding: var(--page-margin) var(--page-margin) 0;
  box-sizing: border-box;
  --picker-row: var(--row-height);
  --scroll-indicator-right: calc(var(--page-margin) / -2);

  &__header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    min-height: var(--touch-min);
    flex: none;
    padding-bottom: var(--space-2);
    border-bottom: 1px solid var(--color-hairline);

    h2 {
      font-size: var(--type-screen-title);
      font-weight: var(--font-weight-semibold);
      letter-spacing: 0.1em;
      text-transform: uppercase;
      margin: 0;
    }
  }

  &__scroll :deep(.scroll-region__scroller) {
    padding-bottom: var(--page-margin);
    box-sizing: border-box;
  }

  section {
    margin-top: var(--space-6);
  }

  h3 {
    color: var(--color-text-muted);
    font-size: var(--type-label);
    font-weight: var(--font-weight-semibold);
    letter-spacing: 0.1em;
    margin: 0 0 var(--space-1);
    padding-left: var(--space-2);
    text-transform: uppercase;
  }

  &__section-toggle {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    width: 100%;
    background: none;
    border: none;
    border-radius: 0.75rem;
    color: var(--color-text-primary);
    font-family: var(--font-body);
    cursor: pointer;
    padding: 0 var(--space-2);
    box-sizing: border-box;
    min-height: var(--touch-min);
    text-align: left;
    transition: background-color 0.08s ease;

    h3 {
      margin: 0;
      padding-left: 0;
    }

    &:active {
      background: rgba(255, 255, 255, 0.14);
    }

    &:focus-visible {
      outline: 3px solid var(--color-text-primary);
      outline-offset: -3px;
    }
  }

  &__count {
    color: var(--color-text-muted);
    font-size: var(--type-label);
    font-weight: var(--font-weight-semibold);
  }

  &__chevron {
    margin-left: auto;
    width: 2rem;
    height: 2rem;
    color: var(--color-text-muted);
    transition: transform 0.2s ease;

    &.open {
      transform: rotate(90deg);
    }
  }

  &__rooms {
    list-style: none;
    padding: 0;
    margin: 0;
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    column-gap: var(--space-8);
  }

  @media (max-width: 1100px) {
    &__rooms {
      grid-template-columns: minmax(0, 1fr);
    }
  }

  li {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 4.5rem;
    column-gap: var(--space-2);
    align-items: center;
    min-height: var(--picker-row);
    border-bottom: 1px solid var(--color-hairline);
    border-radius: 0.75rem;

    &.active {
      background: rgba(255, 255, 255, 0.07);
    }
  }

  &__row {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    background: none;
    border: none;
    border-radius: 0.75rem;
    color: var(--color-text-primary);
    font-family: var(--font-body);
    font-size: var(--type-row);
    font-weight: var(--font-weight-body);
    letter-spacing: 0.02em;
    text-align: left;
    cursor: pointer;
    padding: 0 var(--space-2);
    min-height: var(--picker-row);
    min-width: 0;
    transition: background-color 0.08s ease;

    &:active {
      background: rgba(255, 255, 255, 0.16);
    }

    &:focus-visible {
      outline: 3px solid var(--color-text-primary);
      outline-offset: -3px;
    }
  }

  &__name {
    min-width: 0;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  &__mark {
    width: 2rem;
    flex: none;
    display: flex;
    align-items: center;

    svg {
      width: 1.875rem;
      height: 1.875rem;
    }
  }

  &__state {
    margin-left: auto;
    flex: none;
    color: var(--color-text-muted);
    font-size: var(--type-label);
    font-weight: var(--font-weight-semibold);
    text-transform: uppercase;
    letter-spacing: 0.08em;
    text-align: right;
  }

  &__group {
    width: 4.5rem;
    height: 4.5rem;
    border-radius: 50%;
    border: 3px solid rgba(255, 255, 255, 0.55);
    background: none;
    color: var(--color-text-primary);
    cursor: pointer;
    justify-self: end;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 0;
    transition:
      background-color 0.08s ease,
      color 0.08s ease;

    svg {
      width: 2rem;
      height: 2rem;
    }

    &--on {
      background: var(--color-text-primary);
      color: #000;
      border-color: var(--color-text-primary);
    }

    &:active {
      background: rgba(255, 255, 255, 0.35);
      color: #fff;
    }

    &--on:active {
      background: rgba(255, 255, 255, 0.65);
      color: #000;
    }

    &:focus-visible {
      outline: 3px solid var(--color-text-primary);
      outline-offset: 3px;
    }
  }

  &__group-summary {
    color: var(--color-text-primary);
    font-size: var(--type-body);
    font-weight: var(--font-weight-semibold);
    line-height: 1.35;
    margin: var(--space-3) 0 0;
  }

  &__volume {
    display: grid;
    grid-template-columns: 13rem minmax(0, 1fr) 9rem;
    align-items: center;
    gap: var(--space-3);
    min-height: var(--picker-row);
    margin-top: var(--space-2);
  }

  &__volume-label {
    font-size: var(--type-label);
    font-weight: var(--font-weight-semibold);
    letter-spacing: 0.1em;
    text-transform: uppercase;
    color: var(--color-text-muted);
    /* Lines up with the room names, past the check column. */
    padding-left: calc(2rem + var(--space-2) + var(--space-2));
  }

  &__volume-value {
    text-align: right;
    font-size: var(--type-row-sub);
    font-variant-numeric: tabular-nums;
    color: var(--color-text-primary);
  }

  /* A hairline with a stock thumb across 1509px was not a kitchen
     control. Thick track, filled to the level, 44px thumb. */
  input[type='range'] {
    -webkit-appearance: none;
    appearance: none;
    width: 100%;
    height: var(--touch-min);
    background: none;
    cursor: pointer;
    margin: 0;

    &::-webkit-slider-runnable-track {
      height: 0.5rem;
      border-radius: 999px;
      background: linear-gradient(
        to right,
        #fff var(--volume-pct, 0%),
        rgba(255, 255, 255, 0.25) var(--volume-pct, 0%)
      );
    }

    &::-webkit-slider-thumb {
      -webkit-appearance: none;
      width: 2.75rem;
      height: 2.75rem;
      margin-top: -1.125rem;
      border-radius: 50%;
      background: #fff;
      border: none;
      box-shadow: 0 2px 12px rgba(0, 0, 0, 0.6);
    }

    &:active::-webkit-slider-thumb {
      background: #cfcfcf;
    }

    &:focus-visible {
      outline: 3px solid var(--color-text-primary);
      outline-offset: 2px;
      border-radius: 999px;
    }
  }

  /* Unknown level: no thumb to misread as a position, the track still
     takes a tap or a drag. */
  &__slider--unknown::-webkit-slider-thumb {
    opacity: 0;
  }

  &__empty {
    p {
      color: var(--color-text-muted);
      font-size: var(--type-body);
      line-height: 1.5;
      max-width: 64rem;
      margin: var(--space-2) 0 var(--space-3);
    }
  }

  &__action {
    background: none;
    border: 2px solid rgba(255, 255, 255, 0.55);
    border-radius: 999px;
    color: var(--color-text-primary);
    font-family: var(--font-body);
    font-size: var(--type-label);
    font-weight: var(--font-weight-semibold);
    letter-spacing: 0.1em;
    text-transform: uppercase;
    cursor: pointer;
    min-height: var(--touch-min);
    padding: 0 var(--space-4);
    transition:
      background-color 0.08s ease,
      color 0.08s ease;

    &:active {
      background: #fff;
      color: #000;
    }

    &:focus-visible {
      outline: 3px solid var(--color-text-primary);
      outline-offset: 3px;
    }
  }

  &__library {
    display: flex;
    align-items: center;
    gap: var(--space-3);
    width: 100%;
    min-height: var(--picker-row);
    padding: 0 var(--space-3);
    box-sizing: border-box;
    border: 1px solid var(--color-hairline);
    border-radius: 1rem;
    background: rgba(255, 255, 255, 0.07);
    color: var(--color-text-primary);
    font-family: var(--font-body);
    font-size: var(--type-section);
    font-weight: var(--font-weight-semibold);
    letter-spacing: 0.1em;
    text-transform: uppercase;
    text-align: left;
    cursor: pointer;
    transition: background-color 0.08s ease;

    &:active:not(:disabled) {
      background: rgba(255, 255, 255, 0.2);
    }

    &:focus-visible {
      outline: 3px solid var(--color-text-primary);
      outline-offset: 3px;
    }

    &:disabled {
      cursor: default;
      color: var(--color-text-muted);
      background: none;
    }
  }

  &__library-why {
    margin-left: auto;
    font-size: var(--type-label);
    letter-spacing: 0.08em;
    color: var(--color-text-muted);
  }

  &__note {
    color: var(--color-text-muted);
    font-size: var(--type-body);
    line-height: 1.5;
    margin: var(--space-2) 0 0;
  }
}
</style>
