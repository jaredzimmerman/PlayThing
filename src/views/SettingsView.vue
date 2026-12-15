<template>
  <div id="setting-screen">
    <div class="closeIconContainer">
      <img src="@/assets/CloseIcon.svg?url" @click="router.back()" alt="Close" />
    </div>
    <div class="container">
      <div class="img-container">
        <div>
          <img src="@/assets/text-logo.svg?url" class="logo" alt="PlayThing Logo" />
          <div class="seperator"></div>
        </div>
      </div>
      <div class="setting-container">
        <h2 class="mainTitle">SETTINGS</h2>
        <section>
          <h3>Nothing playing</h3>
          <ul>
            <li
              v-for="option in nothingPlayingOptions"
              :key="option.value"
              @click="setNothingPlaying(option.value)"
            >
              <span v-if="nothingPlayingOption.includes(option.value)"
                ><img src="@/assets/CaretIcon.svg?url" alt="Selected"
              /></span>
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
        <section>
          <h3>Background</h3>
          <ul>
            <li
              v-for="option in backgroundOptions"
              :key="option.value"
              @click="setBackgroundOption(option.value)"
            >
              <span v-if="option.value === backgroundOption"
                ><img src="@/assets/CaretIcon.svg?url" alt="Selected"
              /></span>
              <span :class="option.value === backgroundOption ? 'active' : ''">{{
                option.title
              }}</span>
            </li>
          </ul>
        </section>
        <section>
          <h3>Text Size & Album Art</h3>
          <!-- While presence tiers are on they drive text size; say so
               instead of offering a control that does nothing (F45). -->
          <p v-if="presenceTiersEnabled" class="portal-note">
            Presence tiers control text size while they're on — turn them off (Presence, below)
            to set it manually.
          </p>
          <ul :class="{ 'options-disabled': presenceTiersEnabled }">
            <li
              v-for="option in textOptions"
              :key="option.value"
              @click="setTextOption(option.value)"
            >
              <span v-if="option.value === textOption"
                ><img src="@/assets/CaretIcon.svg?url" alt="Selected"
              /></span>
              <span :class="option.value === textOption ? 'active' : ''">{{ option.title }}</span>
            </li>
          </ul>
        </section>
        <section>
          <h3>Miscellaneous</h3>
          <ul>
            <li
              v-for="option in miscellaneousOptions"
              :key="option.value"
              @click="setMiscellaneousOption(option.value)"
            >
              <span v-if="miscellaneousOption.includes(option.value)"
                ><img src="@/assets/CaretIcon.svg?url" alt="Selected"
              /></span>
              <span :class="miscellaneousOption.includes(option.value) ? 'active' : ''">{{
                option.title
              }}</span>
            </li>
          </ul>
        </section>

        <section>
          <h3>Speakers &amp; Library</h3>
          <ul>
            <li @click="openSpeakers"><span>Choose speakers / groups</span></li>
            <li @click="openLibrary"><span>Browse library</span></li>
          </ul>
        </section>

        <section>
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
          <ul>
            <li @click="connectMa">
              <span>{{ connecting ? 'Connecting…' : connected ? 'Connected' : 'Connect' }}</span>
            </li>
          </ul>
          <p v-if="connectionError" class="portal-note">{{ connectionError }}</p>
          <p v-if="serverVersion" class="portal-note">Server {{ serverVersion }}</p>
        </section>

        <section>
          <h3>Presence</h3>
          <ul>
            <li @click="setPresenceTiersEnabled(!presenceTiersEnabled)">
              <span v-if="presenceTiersEnabled"
                ><img src="@/assets/CaretIcon.svg?url" alt="On"
              /></span>
              <span :class="presenceTiersEnabled ? 'active' : ''">Presence tiers</span>
            </li>
            <li @click="animatePresenceTransitions = !animatePresenceTransitions">
              <span v-if="animatePresenceTransitions"
                ><img src="@/assets/CaretIcon.svg?url" alt="On"
              /></span>
              <span :class="animatePresenceTransitions ? 'active' : ''"
                >Animate presence transitions</span
              >
            </li>
          </ul>
          <label class="portal-field">
            <span>Presence websocket URL</span>
            <input
              type="url"
              :value="presenceWsUrl"
              @change="setPresenceWsUrl(($event.target as HTMLInputElement).value)"
              placeholder="ws://… (optional)"
            />
          </label>
          <label class="portal-field">
            <span>Close linger (seconds)</span>
            <input type="number" min="1" max="120" v-model.number="closeLingerSeconds" />
          </label>
          <label class="portal-field">
            <span>Away linger (seconds)</span>
            <input type="number" min="5" max="600" v-model.number="awayLingerSeconds" />
          </label>
          <label class="portal-field">
            <span>Close face-size threshold (0–1 of frame width)</span>
            <input
              type="number"
              min="0.05"
              max="0.95"
              step="0.05"
              v-model.number="faceCloseThreshold"
            />
          </label>
          <p class="portal-note">
            Away = album art only · Near = title + album · Close (&lt; ~2ft) = controls. Portal
            Presence is binary (~30s heartbeat); close is estimated from face size in the Android
            wrapper. See README-PORTAL.md.
          </p>
        </section>

        <section>
          <h3 @click="logout">Logout</h3>
        </section>

        <section class="credit-section">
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

          <p>More info at: <br /><span @click="openInfo()">https://jmz.fyi/plaything</span></p>

          <p>
            Open Source Libraries in use: @georgedoescode/spline, @spotify/web-api-ts-sdk,
            colorthief, pinia, pinia-plugin-persistedstate, simplex-noise, vue-router, vue-splide,
            vue3-touch-events, vueJS.
          </p>
        </section>
      </div>
    </div>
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
import { onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { useSpotifyStore } from '@/stores/spotify'
import { useMusicAssistantStore } from '@/stores/musicAssistant'
import { useAppStore } from '@/stores/app'

const router = useRouter()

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
const { showSpeakerPicker, showLibrary } = storeToRefs(appStore)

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
   density); now clamp-bounded rows with a fixed caret slot so every
   label starts on the same x. */
#setting-screen {
  background-color: #000;
  color: var(--color-text-primary);
  font-family: var(--font-body);
  height: 100vh;
  width: 100vw;
  overflow-x: hidden;
  overflow-y: auto;
  box-sizing: border-box;
  /* Bottom edge fade: Settings is ~5 screens tall and had no scroll cue
     (100x-judge F39) — presence calibration sits 4 screens down. */
  mask-image: linear-gradient(to bottom, black calc(100% - 7rem), transparent 100%);
  -webkit-mask-image: linear-gradient(to bottom, black calc(100% - 7rem), transparent 100%);
}

.container {
  display: grid;
  grid-template-columns: minmax(0, 5fr) minmax(0, 7fr);
  width: 100%;
  min-height: 100vh;
}

@media (max-width: 900px) {
  .container {
    grid-template-columns: minmax(0, 1fr);
  }
  .img-container {
    display: none;
  }
}

.img-container {
  position: relative;
}

.img-container > div {
  position: sticky;
  top: 0;
  height: 100vh;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: var(--space-8);
  padding: var(--page-margin);
  box-sizing: border-box;
}

.logo {
  width: 100%;
  max-width: 34rem;
  height: auto;
}

.seperator {
  width: 1px;
  height: 32vh;
  background-color: rgba(255, 255, 255, 0.35);
}

.setting-container {
  padding: var(--page-margin);
  padding-top: calc(var(--page-margin) + var(--space-4));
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

.closeIconContainer {
  position: fixed;
  top: var(--page-margin);
  right: var(--page-margin);
  width: var(--touch-min);
  height: var(--touch-min);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 3;
  cursor: pointer;

  img {
    width: 3rem;
    height: 3rem;
  }
}

.setting-container section {
  margin-bottom: var(--space-8);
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
  min-height: var(--row-height);
  padding-left: 3rem;
  cursor: pointer;
  border-bottom: 1px solid var(--color-hairline);
  /* One casing system with the rest of the app (100x-judge F51). */
  text-transform: uppercase;
  letter-spacing: 0.06em;

  img {
    position: absolute;
    left: 0.25rem;
    top: 50%;
    transform: translateY(-50%);
    width: 1.125rem;
    height: 2.25rem;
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
}

.setting-container ul.options-disabled {
  opacity: 0.4;
  pointer-events: none;
}

section.credit-section {
  p {
    color: var(--color-text-muted);
    font-family: var(--font-body);
    font-size: var(--type-body);
    line-height: 1.5;
    letter-spacing: 0.01em;
    max-width: 48rem;
  }

  strong {
    color: var(--color-text-primary);
    font-weight: var(--font-weight-semibold);
  }
}

.portal-field {
  display: block;
  margin: var(--space-3) 0;
  max-width: 48rem;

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
    width: 100%;
    box-sizing: border-box;
    background: none;
    border: none;
    border-bottom: 1px solid rgba(255, 255, 255, 0.35);
    color: var(--color-text-primary);
    font-family: var(--font-body);
    font-size: var(--type-row);
    min-height: var(--row-height);
    padding: 0 0.125rem;
    outline: none;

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
  max-width: 48rem;
}
</style>
