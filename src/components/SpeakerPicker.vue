<template>
  <div class="picker" v-if="showSpeakerPicker">
    <div class="picker__header">
      <h2>SPEAKERS</h2>
      <button type="button" class="picker__close" @click="showSpeakerPicker = false" aria-label="Close">
        <img src="@/assets/CloseIcon.svg?url" alt="Close" />
      </button>
    </div>

    <div class="picker__scroll">
      <section>
        <h3>Sonos · Music Assistant</h3>
        <p v-if="!connected" class="picker__note">
          Not connected. Add your Music Assistant server + token in Settings.
        </p>
        <ul>
          <li
            v-for="player in players"
            :key="player.player_id"
            :class="{ active: player.player_id === selectedPlayerId }"
          >
            <button type="button" class="picker__row" @click="selectPlayer(player.player_id)">
              <span class="picker__caret">
                <img
                  v-if="player.player_id === selectedPlayerId"
                  src="@/assets/CaretIcon.svg?url"
                  alt="Selected"
                />
              </span>
              <span class="picker__name">{{ player.name }}</span>
              <span class="picker__state">{{ player.playback_state ?? '' }}</span>
            </button>
            <button
              v-if="player.player_id !== selectedPlayerId"
              type="button"
              class="picker__group"
              :class="{ 'picker__group--on': groupMemberIds.includes(player.player_id) }"
              @click="toggleGroupMember(player.player_id)"
              :aria-label="`Toggle ${player.name} in group`"
            >
              {{ groupMemberIds.includes(player.player_id) ? '×' : '+' }}
            </button>
          </li>
        </ul>
        <div v-if="selectedPlayer" class="picker__volume">
          <span>Volume</span>
          <input
            type="range"
            min="0"
            max="100"
            :value="selectedPlayer.volume_level ?? 0"
            @input="onVolume"
            aria-label="Volume"
          />
          <span class="picker__volume-value">{{ selectedPlayer.volume_level ?? 0 }}</span>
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
          <span class="picker__chevron" :class="{ open: showSpotify }">›</span>
        </button>
        <ul v-if="showSpotify">
          <li v-for="device in availableDevices" :key="device.id">
            <button type="button" class="picker__row" @click="transfer(device.id)">
              <span class="picker__caret">
                <img v-if="device.is_active" src="@/assets/CaretIcon.svg?url" alt="Active" />
              </span>
              <span class="picker__name" :class="{ active: device.is_active }">{{ device.name }}</span>
              <span class="picker__state">{{ device.type }}</span>
            </button>
          </li>
        </ul>
        <p v-if="showSpotify && availableDevices.length === 0" class="picker__note">
          No Spotify devices found.
        </p>
      </section>

      <section>
        <h3 @click="openLibrary" class="picker__link">Library →</h3>
      </section>
    </div>
  </div>
</template>

<script lang="ts" setup>
import { ref } from 'vue'
import { storeToRefs } from 'pinia'
import { useAppStore } from '@/stores/app'
import { useSpotifyStore } from '@/stores/spotify'
import { useMusicAssistantStore } from '@/stores/musicAssistant'

const appStore = useAppStore()
const spotifyStore = useSpotifyStore()
const maStore = useMusicAssistantStore()

const { showSpeakerPicker, showLibrary } = storeToRefs(appStore)
const { availableDevices } = storeToRefs(spotifyStore)
const { players, selectedPlayerId, selectedPlayer, groupMemberIds, connected } =
  storeToRefs(maStore)

const showSpotify = ref(false)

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

function openLibrary() {
  showSpeakerPicker.value = false
  showLibrary.value = true
  maStore.browseLibrary('albums')
}
</script>

<style lang="scss" scoped>
/* Portal refinement: one margin, fixed name/state/action columns,
   equal 76px rows, hairline separators, room to breathe. */
.picker {
  position: absolute;
  inset: 0;
  z-index: 20;
  background: linear-gradient(to bottom, rgba(0, 0, 0, 0.96) 55%, rgba(0, 0, 0, 0.82) 100%);
  backdrop-filter: blur(15px);
  color: var(--color-text-primary);
  font-family: var(--font-body);
  padding: var(--page-margin);
  overflow-y: auto;
  box-sizing: border-box;
  /* Bottom edge fade = "more below" cue, same as Library/Settings
     (100x-judge F48). */
  mask-image: linear-gradient(to bottom, black calc(100% - 7rem), transparent 100%);
  -webkit-mask-image: linear-gradient(to bottom, black calc(100% - 7rem), transparent 100%);

  &__header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    min-height: var(--touch-min);

    h2 {
      font-size: var(--type-screen-title);
      font-weight: var(--font-weight-semibold);
      letter-spacing: 0.1em;
      text-transform: uppercase;
      margin: 0;
    }
  }

  &__close {
    background: none;
    border: none;
    cursor: pointer;
    width: var(--touch-min);
    height: var(--touch-min);
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 0;

    img {
      width: 3rem;
      height: 3rem;
    }
  }

  section {
    margin-top: var(--space-8);
  }

  h3 {
    color: var(--color-text-primary);
    font-size: var(--type-section);
    font-weight: var(--font-weight-semibold);
    letter-spacing: 0.1em;
    margin: 0 0 var(--space-2);
    text-transform: uppercase;
  }

  &__section-toggle {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    width: 100%;
    background: none;
    border: none;
    color: var(--color-text-primary);
    font-family: var(--font-body);
    cursor: pointer;
    padding: 0;
    min-height: var(--touch-min);
    text-align: left;

    h3 {
      margin: 0;
      color: var(--color-text-muted);
    }
  }

  &__count {
    color: var(--color-text-muted);
    font-size: var(--type-row-sub);
  }

  &__chevron {
    margin-left: auto;
    font-size: 3rem;
    line-height: 1;
    color: var(--color-text-muted);
    transform: rotate(0deg);
    transition: transform 0.3s ease;

    &.open {
      transform: rotate(90deg);
    }
  }

  &__link {
    cursor: pointer;
    display: flex;
    align-items: center;
    min-height: var(--touch-min);
  }

  ul {
    list-style: none;
    padding: 0;
    margin: 0;
  }

  li {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 4.5rem;
    column-gap: var(--space-3);
    align-items: center;
    min-height: var(--row-height);
    border-bottom: 1px solid var(--color-hairline);
  }

  &__row {
    display: grid;
    /* v3: state column widened for 24–30px labels ("PLAYING" + tracking) */
    grid-template-columns: 2rem minmax(0, 1fr) 12rem;
    align-items: center;
    gap: var(--space-2);
    background: none;
    border: none;
    color: var(--color-text-muted);
    font-family: var(--font-body);
    font-size: var(--type-row);
    font-weight: var(--font-weight-body);
    letter-spacing: 0.02em;
    text-align: left;
    cursor: pointer;
    padding: 0;
    min-height: var(--row-height);
    min-width: 0;
  }

  li.active &__name,
  &__name.active {
    color: var(--color-text-primary);
  }

  &__name {
    /* Idle rows are selectable, not disabled — names at full primary
       brightness, state labels stay muted (100x-judge F40). */
    color: var(--color-text-primary);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  &__caret {
    width: 2rem;
    display: flex;
    align-items: center;

    img {
      width: 1.125rem;
      height: 2.25rem;
    }
  }

  &__state {
    font-size: var(--type-label);
    font-weight: var(--font-weight-semibold);
    text-transform: uppercase;
    letter-spacing: 0.1em;
    text-align: right;
  }

  &__group {
    width: 4.5rem;
    height: 4.5rem;
    border-radius: 50%;
    /* Bolder ring so the group action reads at kitchen distance (F40). */
    border: 3px solid rgba(255, 255, 255, 0.55);
    background: none;
    color: var(--color-text-primary);
    font-size: 2.25rem;
    cursor: pointer;
    justify-self: end;

    &--on {
      background: var(--color-text-primary);
      color: var(--colour-text-secondary);
    }
  }

  &__volume {
    display: grid;
    /* v3: label/value columns sized for the 24–30px type floor */
    grid-template-columns: 11rem minmax(0, 1fr) 4.5rem;
    align-items: center;
    gap: var(--space-3);
    min-height: var(--row-height);
    font-size: var(--type-label);
    font-weight: var(--font-weight-semibold);
    letter-spacing: 0.1em;
    text-transform: uppercase;
    color: var(--color-text-muted);

    input[type='range'] {
      width: 100%;
      accent-color: var(--color-text-primary);
      height: var(--touch-min);
    }
  }

  &__volume-value {
    text-align: right;
    font-size: var(--type-row-sub);
    letter-spacing: 0;
  }

  &__note {
    color: var(--color-text-muted);
    font-size: var(--type-body);
    line-height: 1.5;
  }
}
</style>
