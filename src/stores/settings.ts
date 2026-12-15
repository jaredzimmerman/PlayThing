import { ref, computed, watch } from 'vue'
import { defineStore } from 'pinia'

export const nothingPlayingOptions = [
  { title: 'Blank', value: 'blank' },
  { title: 'Clock 12h / 24h', value: 'regular-clock' },
  { title: 'Word Clock', value: 'word-clock' },
  { title: 'Recents', value: 'recents' }
]

export const backgroundOptions = [
  { title: 'Black (OLED)', value: 'black-oled' },
  { title: 'Match', value: 'match' },
  { title: 'Match Dark', value: 'match-dark' },
  { title: 'Contrast', value: 'contrast' },
  { title: 'Blur', value: 'blur' },
  { title: 'Spotlight', value: 'spotlight' }
]

// Screen layout is always Standard, PlayThing's fullscreen player.
// (The unasked Tiled layout with its calendar pane was removed Dec 12
// at Jared's direction; there is no layout setting anymore.)
export const textOptions = [
  { title: 'None (Album art only)', value: 'none' },
  { title: 'Small', value: 'small' },
  { title: 'Medium', value: 'medium' },
  { title: 'Large', value: 'large' },
  { title: 'Extra large', value: 'extra-large' },
  { title: 'Text Only', value: 'text-only' }
]

export const miscellaneousOptions = [
  { title: 'Show progress bar', value: 'show-progress-bar' },
  {
    title: 'Autohide playback controls',
    value: 'autohide-playback-controls'
  },
  {
    title: 'Animate Blur & Spotlight themes',
    value: 'animate-blur-spotlight'
  }
]

export const useSettingsStore = defineStore(
  'settings',
  () => {
    const nothingPlayingOption = ref('blank')
    const textOption = ref('none')
    // Presence tiers drive this override instead of overwriting the user's
    // persisted textOption (100x-judge F4). Player reads effectiveTextOption;
    // Settings keeps writing textOption, which applies when presence is off.
    const presenceTextOverride = ref<string | null>(null)
    // A text size chosen by hand at the screen. It wins over the current
    // presence tier until that tier actually changes; camera repeats of
    // the same tier must not undo the gesture two seconds later.
    const manualTextOverride = ref<string | null>(null)
    const effectiveTextOption = computed(
      () => manualTextOverride.value ?? presenceTextOverride.value ?? textOption.value
    )
    const backgroundOption = ref('black-oled')
    const miscellaneousOption = ref(['show-progress-bar'])

    // ── PlayThing-Portal additions ──────────────────────────────────────
    // Demo mode was removed Dec 12, 2026 at Jared's direction: the app
    // is live-only now, no fake Spotify/Music Assistant data anywhere.
    const maBaseUrl = ref(import.meta.env.VUE_APP_MA_BASE_URL ?? 'http://mac-mini:8095')
    // Token is entered in Settings (persisted locally) or via env.
    // Never hardcode a real token here.
    const maToken = ref(import.meta.env.VUE_APP_MA_TOKEN ?? '')
    // Presence tiers (Portal+): away = album art only, near = title+album,
    // close (< ~2ft) = playback controls. Off = manual PlayThing behavior.
    const presenceTiersEnabled = ref(import.meta.env.VUE_APP_PRESENCE_TIERS !== 'false')
    const presenceWsUrl = ref(import.meta.env.VUE_APP_PRESENCE_WS_URL ?? '')
    const closeLingerSeconds = ref(10)
    const awayLingerSeconds = ref(60)
    // Smooth move-and-morph tier transitions (FLIP). Default on; also
    // honors prefers-reduced-motion at runtime.
    const animatePresenceTransitions = ref(
      import.meta.env.VUE_APP_ANIMATE_PRESENCE !== 'false'
    )
    // Face bounding-box width (fraction of frame) at/above which the
    // wrapper reports "close". Calibrate on hardware; see README-PORTAL.md.
    const faceCloseThreshold = ref(0.35)

    function setNothingPlaying(value: string) {
      if (value === 'regular-clock') {
        if (nothingPlayingOption.value === 'regular-clock-12') {
          nothingPlayingOption.value = 'regular-clock-24'
        } else {
          nothingPlayingOption.value = 'regular-clock-12'
        }
      } else {
        nothingPlayingOption.value = value
      }
    }

    function setTextOption(value: string) {
      textOption.value = value
    }

    function setBackgroundOption(value: string) {
      backgroundOption.value = value
    }

    function setMiscellaneousOption(value: string) {
      const options = new Set(miscellaneousOption.value)
      if (miscellaneousOption.value.includes(value)) {
        options.delete(value)
      } else {
        options.add(value)
      }
      miscellaneousOption.value = Array.from(options)
    }

    function setMaBaseUrl(value: string) {
      maBaseUrl.value = value.trim()
    }

    function setMaToken(value: string) {
      maToken.value = value.trim()
    }

    function setPresenceTiersEnabled(value: boolean) {
      presenceTiersEnabled.value = value
    }

    function setPresenceWsUrl(value: string) {
      presenceWsUrl.value = value.trim()
    }

    // Clamp the numeric presence settings: typed values bypass the input
    // min/max attributes, and NaN/0 produced instant downgrades or an
    // unreachable close tier (100x-judge F27).
    function clampNumber(value: number, min: number, max: number, fallback: number) {
      if (!Number.isFinite(value)) return fallback
      return Math.min(max, Math.max(min, value))
    }
    watch(closeLingerSeconds, (v) => {
      const c = clampNumber(v, 1, 600, 10)
      if (c !== v) closeLingerSeconds.value = c
    })
    watch(awayLingerSeconds, (v) => {
      const c = clampNumber(v, 1, 600, 60)
      if (c !== v) awayLingerSeconds.value = c
    })
    watch(faceCloseThreshold, (v) => {
      const c = clampNumber(v, 0.05, 0.95, 0.35)
      if (c !== v) faceCloseThreshold.value = c
    })

    return {
      nothingPlayingOption,
      textOption,
      presenceTextOverride,
      manualTextOverride,
      effectiveTextOption,
      backgroundOption,
      miscellaneousOption,
      maBaseUrl,
      maToken,
      presenceTiersEnabled,
      presenceWsUrl,
      closeLingerSeconds,
      awayLingerSeconds,
      animatePresenceTransitions,
      faceCloseThreshold,
      setNothingPlaying,
      setTextOption,
      setBackgroundOption,
      setMiscellaneousOption,
      setMaBaseUrl,
      setMaToken,
      setPresenceTiersEnabled,
      setPresenceWsUrl
    }
  },
  {
    // presenceTextOverride is a runtime value driven by the presence
    // store — persisting it made a stale override survive reloads and
    // silently ignore the manual text size (100x-judge F20).
    persist: {
      paths: [
        'nothingPlayingOption',
        'textOption',
        'backgroundOption',
        'miscellaneousOption',
        'maBaseUrl',
        'maToken',
        'presenceTiersEnabled',
        'presenceWsUrl',
        'closeLingerSeconds',
        'awayLingerSeconds',
        'animatePresenceTransitions',
        'faceCloseThreshold'
      ]
    }
  }
)
