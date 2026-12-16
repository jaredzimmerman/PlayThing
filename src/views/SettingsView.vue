<template>
  <div id="setting-screen">
    <CloseButton class="close-button-fixed" @click="router.back()" />

    <!-- A rail, not a logo column. The sticky mark took 42 percent of
         the screen while presence calibration sat four screens down
         with no navigation and no scrollbar (QA Dec 15, 2026). -->
    <aside class="rail">
      <img src="@/assets/text-logo.svg?url" class="logo" alt="PlayThing" />
      <nav aria-label="Settings sections">
        <button
          v-for="section in sections"
          :key="section.id"
          type="button"
          @click="goTo(section.id)"
        >
          {{ section.label }}
        </button>
      </nav>
    </aside>

    <ScrollRegion class="settings-scroll">
      <div class="setting-container">
        <h2 class="mainTitle">SETTINGS</h2>

        <section id="settings-nothing">
          <h3>Nothing playing</h3>
          <ul>
            <li
              v-for="option in nothingPlayingOptions"
              :key="option.value"
              :class="{ selected: nothingPlayingOption.includes(option.value) }"
              @click="setNothingPlaying(option.value)"
            >
              <UiIcon
                v-if="nothingPlayingOption.includes(option.value)"
                name="check"
                class="row-check"
              />
              <span
                v-if="option.value != 'regular-clock'"
                :class="option.value === nothingPlayingOption ? 'active' : ''"
              >
                {{ option.title }}
              </span>
              <span class="colorless-active" v-else-if="nothingPlayingOption === 'regular-clock-12'"
                ><span style="color: #fff">Clock</span>&nbsp;<span style="color: #fff" class="clock"
                  >12h</span
                >&nbsp;/&nbsp;24h</span
              >
              <span class="colorless-active" v-else-if="nothingPlayingOption === 'regular-clock-24'"
                ><span style="color: #fff">Clock</span>&nbsp;12h&nbsp;/&nbsp;<span
                  style="color: #fff"
                  class="clock"
                  >24h</span
                ></span
              >
              <span v-else>Clock&nbsp;12h&nbsp;/&nbsp;24h</span>
            </li>
          </ul>
        </section>

        <section id="settings-background">
          <h3>Background</h3>
          <ul>
            <li
              v-for="option in backgroundOptions"
              :key="option.value"
              :class="{ selected: option.value === backgroundOption }"
              @click="setBackgroundOption(option.value)"
            >
              <UiIcon v-if="option.value === backgroundOption" name="check" class="row-check" />
              <span :class="option.value === backgroundOption ? 'active' : ''">{{
                option.title
              }}</span>
            </li>
          </ul>
        </section>

        <section id="settings-text">
          <h3>Text Size &amp; Album Art</h3>
          <!-- While presence tiers are on they drive text size; say so
               instead of offering a control that does nothing (F45).
               The options collapse away rather than sitting there at
               0.4 opacity over muted gray. -->
          <p v-if="presenceTiersEnabled" class="portal-note">
            Presence tiers control text size while they're on. Turn them off (Presence, below) to
            set it manually.
          </p>
          <ul v-else>
            <li
              v-for="option in textOptions"
              :key="option.value"
              :class="{ selected: option.value === textOption }"
              @click="setTextOption(option.value)"
            >
              <UiIcon v-if="option.value === textOption" name="check" class="row-check" />
              <span :class="option.value === textOption ? 'active' : ''">{{ option.title }}</span>
            </li>
          </ul>
        </section>

        <section id="settings-miscellaneous">
          <h3>Miscellaneous</h3>
          <ul>
            <li
              v-for="option in miscellaneousOptions"
              :key="option.value"
              :class="{ selected: miscellaneousOption.includes(option.value) }"
              @click="setMiscellaneousOption(option.value)"
            >
              <UiIcon
                v-if="miscellaneousOption.includes(option.value)"
                name="check"
                class="row-check"
              />
              <span :class="miscellaneousOption.includes(option.value) ? 'active' : ''">{{
                option.title
              }}</span>
            </li>
            <li class="action" @click="showShortcuts = true">
              <span>Gestures and shortcuts</span>
              <UiIcon name="chevron-right" class="row-chevron" />
            </li>
          </ul>
        </section>

        <section id="settings-speakers">
          <h3>Speakers &amp; Library</h3>
          <ul>
            <li class="action" @click="openSpeakers">
              <span>Choose speakers / groups</span>
              <UiIcon name="chevron-right" class="row-chevron" />
            </li>
            <li class="action" @click="openLibrary">
              <span>Browse library</span>
              <UiIcon name="chevron-right" class="row-chevron" />
            </li>
          </ul>
        </section>

        <section id="settings-music-assistant">
          <h3>Music Assistant</h3>
          <label class="portal-field">
            <span>Server URL</span>
            <input
              type="url"
              :value="maBaseUrl"
              @change="setMaBaseUrl(($event.target as HTMLInputElement).value)"
              placeholder="http://mac-mini:8095"
            />
          </label>
          <label class="portal-field">
            <span>Access token</span>
            <input
              type="password"
              :value="maToken"
              @change="setMaToken(($event.target as HTMLInputElement).value)"
              placeholder="Long-lived token (MA Settings → Profile)"
              autocomplete="off"
            />
          </label>
          <div class="status-row">
            <span class="status">
              <span class="status-dot" :class="{ on: connected }"></span>
              {{ connecting ? 'Connecting' : connected ? 'Connected' : 'Not connected' }}
            </span>
            <button type="button" class="pill-button" :disabled="connecting" @click="connectMa">
              <LoadingSpinner v-if="connecting" label="Connecting to Music Assistant" />
              <span>{{ connected ? 'Reconnect' : 'Connect' }}</span>
            </button>
          </div>
          <p v-if="connectionError" class="portal-error" role="alert">{{ connectionError }}</p>
          <p v-if="serverVersion" class="portal-note">Server {{ serverVersion }}</p>
        </section>

        <section id="settings-presence">
          <h3>Presence</h3>
          <ul>
            <li
              :class="{ selected: presenceTiersEnabled }"
              @click="setPresenceTiersEnabled(!presenceTiersEnabled)"
            >
              <UiIcon v-if="presenceTiersEnabled" name="check" class="row-check" />
              <span :class="presenceTiersEnabled ? 'active' : ''">Presence tiers</span>
            </li>
            <li
              :class="{ selected: animatePresenceTransitions }"
              @click="animatePresenceTransitions = !animatePresenceTransitions"
            >
              <UiIcon v-if="animatePresenceTransitions" name="check" class="row-check" />
              <span :class="animatePresenceTransitions ? 'active' : ''"
                >Animate presence transitions</span
              >
            </li>
          </ul>

          <!-- Something to calibrate against: the tier right now, the
               last face size reported, and where the threshold sits. -->
          <div class="presence-readout">
            <p>
              <strong>{{ tierLabel }}</strong>
              <span v-if="lastFaceSize !== null">
                · face {{ Math.round(lastFaceSize * 100) }}% of frame width
              </span>
              <span v-else> · no face signal yet</span>
            </p>
            <div class="presence-bar" aria-hidden="true">
              <span
                v-if="lastFaceSize !== null"
                class="presence-bar__fill"
                :style="{ width: `${Math.min(100, lastFaceSize * 100)}%` }"
              ></span>
              <span
                class="presence-bar__threshold"
                :style="{ left: `${Math.min(100, faceCloseThreshold * 100)}%` }"
              ></span>
            </div>
            <p class="presence-readout__key">
              The tick is the close threshold. Stand where close should start and set the threshold
              to the face size you see.
            </p>
          </div>

          <label class="portal-field">
            <span>Presence websocket URL</span>
            <input
              type="url"
              :value="presenceWsUrl"
              @change="setPresenceWsUrl(($event.target as HTMLInputElement).value)"
              placeholder="ws://… (optional)"
            />
          </label>
          <StepperField
            v-model="closeLingerSeconds"
            label="Close linger"
            :min="1"
            :max="120"
            :step="1"
            suffix="seconds"
          />
          <StepperField
            v-model="awayLingerSeconds"
            label="Away linger"
            :min="5"
            :max="600"
            :step="5"
            suffix="seconds"
          />
          <StepperField
            v-model="faceCloseThreshold"
            label="Close face size threshold"
            :min="0.05"
            :max="0.95"
            :step="0.05"
            :decimals="2"
            suffix="of frame width"
          />
          <p class="portal-note">
            Away = album art only · Near = title + album · Close (&lt; ~2ft) = controls. Portal
            Presence is binary (~30s heartbeat); close is estimated from face size in the Android
            wrapper. See README-PORTAL.md.
          </p>
        </section>

        <section id="settings-account">
          <h3>Account</h3>
          <div class="status-row">
            <span class="status">
              <span class="status-dot" :class="{ on: authenticated }"></span>
              {{
                authenticated
                  ? profileName
                    ? `Spotify · ${profileName}`
                    : 'Spotify connected'
                  : 'Spotify not connected'
              }}
            </span>
          </div>
          <ul>
            <li v-if="authenticated" class="action" @click="logout">
              <span>Logout</span>
              <UiIcon name="chevron-right" class="row-chevron" />
            </li>
            <li v-else class="action" @click="router.push('/authorise')">
              <span>Connect Spotify</span>
              <UiIcon name="chevron-right" class="row-chevron" />
            </li>
          </ul>
        </section>

        <section id="settings-credits" class="credit-section">
          <h3>Credits</h3>
          <p>
            <strong>PlayThing</strong> is based on <strong>Nowify</strong> by
            <strong>Jon Ashcroft.</strong>
          </p>
          <p>
            PlayThing is designed and conceptualized by
            <strong>Jared Zimmerman</strong>.
          </p>
          <p>PlayThing is not affiliated with Spotify.</p>

          <p>More info at:</p>
          <button type="button" class="credit-link" @click="openInfo()">
            https://jmz.fyi/plaything
          </button>

          <p>
            Open Source Libraries in use: @georgedoescode/spline, @spotify/web-api-ts-sdk,
            colorthief, pinia, pinia-plugin-persistedstate, simplex-noise, vue-router, vue-splide,
            vue3-touch-events, vueJS.
          </p>
        </section>
      </div>
    </ScrollRegion>
  </div>
</template>

<script lang="ts" setup>
import {
  useSettingsStore,
  nothingPlayingOptions,
  textOptions,
  backgroundOptions,
  miscellaneousOptions
} from '@/stores/settings'
import { storeToRefs } from 'pinia'
import { computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { useSpotifyStore } from '@/stores/spotify'
import { useMusicAssistantStore } from '@/stores/musicAssistant'
import { usePresenceStore } from '@/stores/presence'
import { useAppStore } from '@/stores/app'
import CloseButton from '@/components/CloseButton.vue'
import LoadingSpinner from '@/components/LoadingSpinner.vue'
import ScrollRegion from '@/components/ScrollRegion.vue'
import StepperField from '@/components/StepperField.vue'
import UiIcon from '@/components/UiIcon.vue'

const router = useRouter()

const sections = [
  { id: 'settings-nothing', label: 'Nothing playing' },
  { id: 'settings-background', label: 'Background' },
  { id: 'settings-text', label: 'Text size' },
  { id: 'settings-miscellaneous', label: 'Miscellaneous' },
  { id: 'settings-speakers', label: 'Speakers' },
  { id: 'settings-music-assistant', label: 'Music Assistant' },
  { id: 'settings-presence', label: 'Presence' },
  { id: 'settings-account', label: 'Account' },
  { id: 'settings-credits', label: 'Credits' }
]

function goTo(id: string) {
  document.getElementById(id)?.scrollIntoView({
    behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
    block: 'start'
  })
}

// Settings options are <li @click> rows (upstream markup). Make every
// row keyboard-reachable and activatable: tabindex + role + Enter/Space
// via delegation (100x-judge F46).
onMounted(() => {
  document.querySelectorAll<HTMLElement>('.setting-container li').forEach((li) => {
    li.tabIndex = 0
    li.setAttribute('role', 'button')
  })
  document.querySelector('.setting-container')?.addEventListener('keydown', (event) => {
    const e = event as KeyboardEvent
    const target = e.target as HTMLElement
    if (target.tagName === 'LI' && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault()
      target.click()
    }
  })
})

const settingsStore = useSettingsStore()
const spotifyStore = useSpotifyStore()
const maStore = useMusicAssistantStore()
const appStore = useAppStore()

const {
  nothingPlayingOption,
  textOption,
  backgroundOption,
  miscellaneousOption,
  maBaseUrl,
  maToken,
  presenceTiersEnabled,
  animatePresenceTransitions,
  presenceWsUrl,
  closeLingerSeconds,
  awayLingerSeconds,
  faceCloseThreshold
} = storeToRefs(settingsStore)

const {
  setNothingPlaying,
  setTextOption,
  setBackgroundOption,
  setMiscellaneousOption,
  setMaBaseUrl,
  setMaToken,
  setPresenceTiersEnabled,
  setPresenceWsUrl
} = settingsStore

const { connected, connecting, connectionError, serverVersion } = storeToRefs(maStore)
const { showSpeakerPicker, showLibrary, showShortcuts } = storeToRefs(appStore)
const { authenticated, profileName } = storeToRefs(spotifyStore)
const { tier, lastFaceSize } = storeToRefs(usePresenceStore())

const tierLabel = computed(() => ({ away: 'Away', near: 'Near', close: 'Close' })[tier.value])

const { logout } = spotifyStore

function connectMa() {
  maStore.connect()
}

function openSpeakers() {
  router.push('/')
  showSpeakerPicker.value = true
}

function openLibrary() {
  router.push('/')
  showLibrary.value = true
  maStore.browseLibrary('albums')
}

function openInfo() {
  window?.open('https://jmz.fyi/plaything', '_blank')?.focus()
}
</script>

<style scoped lang="scss">
/* Portal refinement: same page margin + 8pt grid as every screen.
   Original settings type was 45px/82.5px in a 50% column (overflow +
   density); now clamp-bounded rows with a fixed check slot so every
   label starts on the same x.
 *
 * QA Dec 15, 2026: a section rail instead of a 42 percent logo
 * column, a real scroll thumb and a fade that only shows while more
 * sits below, actions in primary with a chevron instead of the muted
 * gray unselected options wear, full column fields with a focus
 * underline, errors in red, and a close button that is a 72px solid
 * disc. */
#setting-screen {
  background-color: #000;
  color: var(--color-text-primary);
  font-family: var(--font-body);
  height: 100vh;
  width: 100vw;
  overflow: hidden;
  box-sizing: border-box;
  display: grid;
  grid-template-columns: 28rem minmax(0, 1fr);
  --settings-row: 5.5rem;
}

@media (max-width: 1100px) {
  #setting-screen {
    grid-template-columns: minmax(0, 1fr);
  }
  .rail {
    display: none;
  }
}

.rail {
  display: flex;
  flex-direction: column;
  gap: var(--space-6);
  padding: var(--page-margin) var(--space-4) var(--page-margin) var(--page-margin);
  box-sizing: border-box;
  border-right: 1px solid var(--color-hairline);
  min-height: 0;

  nav {
    display: flex;
    flex-direction: column;
  }

  button {
    background: none;
    border: none;
    border-radius: 0.75rem;
    color: var(--color-text-muted);
    font-family: var(--font-body);
    font-size: var(--type-label);
    font-weight: var(--font-weight-semibold);
    letter-spacing: 0.08em;
    text-transform: uppercase;
    text-align: left;
    cursor: pointer;
    min-height: var(--touch-min);
    padding: 0 var(--space-2);
    margin-left: calc(-1 * var(--space-2));
    transition:
      background-color 0.08s ease,
      color 0.08s ease;

    &:active {
      background: rgba(255, 255, 255, 0.16);
      color: #fff;
    }

    &:focus-visible {
      outline: 3px solid var(--color-text-primary);
      outline-offset: -3px;
    }
  }
}

.logo {
  width: 14rem;
  max-width: 100%;
  height: auto;
}

.settings-scroll {
  --scroll-indicator-right: 0.75rem;
}

.setting-container {
  padding: var(--page-margin);
  padding-right: calc(var(--page-margin) + var(--space-4));
  box-sizing: border-box;
  min-width: 0;
}

.mainTitle {
  font-family: var(--font-body);
  font-size: var(--type-screen-title);
  font-weight: var(--font-weight-semibold);
  line-height: 1.2;
  letter-spacing: 0.1em;
  text-align: left;
  margin: 0 0 var(--space-8);
}

.close-button-fixed {
  position: fixed;
  top: var(--page-margin);
  right: var(--page-margin);
  z-index: 10;
}

.setting-container section {
  margin-bottom: var(--space-8);
  scroll-margin-top: var(--space-4);
}

.setting-container h3 {
  color: var(--color-text-primary);
  font-family: var(--font-body);
  font-size: var(--type-section);
  font-weight: var(--font-weight-semibold);
  letter-spacing: 0.1em;
  text-transform: uppercase;
  margin: 0 0 var(--space-2);
}

.setting-container ul {
  list-style: none;
  padding: 0;
  margin: 0;
}

.setting-container li {
  position: relative;
  display: flex;
  align-items: center;
  gap: var(--space-2);
  min-height: var(--settings-row);
  padding: 0 var(--space-2) 0 3.5rem;
  cursor: pointer;
  border-bottom: 1px solid var(--color-hairline);
  border-radius: 0.75rem;
  /* One casing system with the rest of the app (100x-judge F51). */
  text-transform: uppercase;
  letter-spacing: 0.06em;
  transition: background-color 0.08s ease;

  .row-check {
    position: absolute;
    left: var(--space-2);
    top: 50%;
    transform: translateY(-50%);
    width: 1.875rem;
    height: 1.875rem;
    color: #fff;
  }

  .row-chevron {
    margin-left: auto;
    width: 2rem;
    height: 2rem;
    color: var(--color-text-muted);
  }

  &.selected {
    background: rgba(255, 255, 255, 0.07);
  }

  &:active {
    background: rgba(255, 255, 255, 0.18);
  }

  &:focus-visible {
    outline: 3px solid var(--color-text-primary);
    outline-offset: -3px;
  }

  span {
    color: var(--color-text-muted);
    font-family: var(--font-body);
    font-size: var(--type-row);
    font-weight: var(--font-weight-body);
    line-height: 1.3;
    letter-spacing: 0.02em;
    overflow-wrap: break-word;

    &.active {
      color: var(--color-text-primary);
    }
  }

  span.colorless-active {
    color: var(--color-text-muted);
  }

  /* An action is not an unselected option. Choose Speakers, Browse
     Library, and Logout used to wear the same muted gray and read as
     disabled. */
  &.action {
    padding-left: var(--space-2);

    span {
      color: var(--color-text-primary);
      font-weight: var(--font-weight-semibold);
    }
  }
}

.status-row {
  display: flex;
  align-items: center;
  gap: var(--space-4);
  min-height: var(--settings-row);
}

.status {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  font-size: var(--type-row);
  color: var(--color-text-primary);
  min-width: 0;
  overflow-wrap: anywhere;
}

.status-dot {
  width: 1rem;
  height: 1rem;
  flex: none;
  border-radius: 50%;
  background: #ff8a80;

  &.on {
    background: #1db954;
  }
}

.pill-button {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
  margin-left: auto;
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

  &:active:not(:disabled) {
    background: #fff;
    color: #000;
  }

  &:focus-visible {
    outline: 3px solid var(--color-text-primary);
    outline-offset: 3px;
  }

  &:disabled {
    cursor: default;
    opacity: 0.65;
  }
}

.presence-readout {
  border: 1px solid var(--color-hairline);
  border-radius: 1rem;
  padding: var(--space-3);
  margin: var(--space-4) 0;

  p {
    font-size: var(--type-row);
    line-height: 1.35;
    margin: 0 0 var(--space-3);
    color: var(--color-text-muted);

    strong {
      color: var(--color-text-primary);
      font-weight: var(--font-weight-semibold);
    }
  }
}

.presence-readout p.presence-readout__key {
  font-size: var(--type-body);
  line-height: 1.5;
  margin: var(--space-3) 0 0;
}

.presence-bar {
  position: relative;
  height: 0.75rem;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.16);

  &__fill {
    position: absolute;
    inset: 0 auto 0 0;
    border-radius: 999px;
    background: #fff;
  }

  &__threshold {
    position: absolute;
    top: -0.5rem;
    bottom: -0.5rem;
    width: 4px;
    margin-left: -2px;
    border-radius: 2px;
    background: #ff8a80;
  }
}

section.credit-section {
  p {
    color: var(--color-text-muted);
    font-family: var(--font-body);
    font-size: var(--type-body);
    line-height: 1.5;
    letter-spacing: 0.01em;
    max-width: 64rem;
  }

  strong {
    color: var(--color-text-primary);
    font-weight: var(--font-weight-semibold);
  }
}

.credit-link {
  display: inline-flex;
  align-items: center;
  min-height: var(--touch-min);
  padding: 0 var(--space-2);
  margin-left: calc(-1 * var(--space-2));
  background: none;
  border: none;
  border-radius: 0.75rem;
  color: var(--color-text-primary);
  font-family: var(--font-body);
  font-size: var(--type-body);
  text-decoration: underline;
  text-underline-offset: 0.3rem;
  cursor: pointer;
  transition: background-color 0.08s ease;

  &:active {
    background: rgba(255, 255, 255, 0.18);
  }

  &:focus-visible {
    outline: 3px solid var(--color-text-primary);
    outline-offset: -3px;
  }
}

.portal-field {
  display: block;
  margin: var(--space-3) 0;

  span {
    display: block;
    color: var(--color-text-muted);
    font-family: var(--font-body);
    font-size: var(--type-label);
    font-weight: var(--font-weight-semibold);
    letter-spacing: 0.1em;
    text-transform: uppercase;
    margin-bottom: var(--space-1);
  }

  input {
    /* Full column. A 48rem cap stopped the underline mid screen and
       clipped long URLs and token dots at the field edge. */
    width: 100%;
    box-sizing: border-box;
    background: none;
    border: none;
    border-bottom: 1px solid rgba(255, 255, 255, 0.35);
    color: var(--color-text-primary);
    font-family: var(--font-body);
    font-size: var(--type-row);
    min-height: var(--settings-row);
    padding: 0 0.125rem;
    outline: none;

    &:focus {
      border-bottom: 3px solid #fff;
    }

    &::placeholder {
      color: var(--color-text-muted);
    }
  }
}

.portal-note {
  color: var(--color-text-muted);
  font-family: var(--font-body);
  font-size: var(--type-body);
  line-height: 1.5;
  letter-spacing: 0.01em;
  max-width: 64rem;
}

.portal-error {
  color: #ff8a80;
  font-family: var(--font-body);
  font-size: var(--type-body);
  font-weight: var(--font-weight-semibold);
  line-height: 1.5;
  max-width: 64rem;
}
</style>
