// Gesture verification harness. Mounts the real HomeView and SettingsView
// with the real stores at the Portal CSS viewport (1920x1280), and lets
// check.mjs drive genuine touch input through CDP. Nothing here dispatches
// a synthetic event at a chosen element: Chromium does the hit testing,
// so an off-screen or covered touch layer fails here the way it fails on
// the Portal. Transport calls are captured through the same external
// transport Music Assistant registers. Not part of the app build.
import '@fontsource-variable/inter'
import '../../src/assets/main.css'
import '@/styles/global/reset.scss'
import '@/styles/global/app.scss'

import { createApp, h } from 'vue'
import { createPinia } from 'pinia'
import { createMemoryHistory, createRouter, RouterView } from 'vue-router'
import HomeView from '@/views/HomeView.vue'
import SettingsView from '@/views/SettingsView.vue'
import { useAppStore } from '@/stores/app'
import { useMusicAssistantStore } from '@/stores/musicAssistant'
import { usePresenceStore } from '@/stores/presence'
import { useSettingsStore } from '@/stores/settings'
import { useSpotifyStore } from '@/stores/spotify'
import type { PlayHistory } from '@spotify/web-api-ts-sdk'

const pinia = createPinia()
const app = createApp({ render: () => h(RouterView) })
app.use(pinia)
const router = createRouter({
  history: createMemoryHistory(),
  routes: [
    { path: '/', component: HomeView },
    { path: '/settings', component: SettingsView }
  ]
})
app.use(router)

const settings = useSettingsStore()
settings.presenceTiersEnabled = true
settings.nothingPlayingOption = 'word-clock'
settings.textOption = 'medium'
settings.backgroundOption = 'spotlight'
settings.miscellaneousOption = ['show-progress-bar']
// Presence downgrade timers must not change layout in the middle of the
// matrix; tier changes in here are only the ones a test asks for.
settings.closeLingerSeconds = 600
settings.awayLingerSeconds = 600

const appStore = useAppStore()
const spotify = useSpotifyStore()
const presence = usePresenceStore()
const ma = useMusicAssistantStore()

// No live Music Assistant in the harness. The store still renders the real
// picker and library from the rows below.
ma.connect = async () => true
ma.fetchPlayers = async () => ma.players
// The real browseLibrary returns the rows it loaded, so hand back the
// harness rows set below. Every caller ignores the return value.
ma.browseLibrary = async () => ma.browseItems
ma.connected = true
ma.players = [
  'Loft Speakers',
  'Bedroom Wall',
  'Bathroom',
  'Bedroom Bookshelf',
  'Dining Room',
  'Living Room',
  'Bedroom',
  'Kitchen',
  'Office',
  'Hall',
  // The QA2 two-column picker fits the real rooms on one screen, so
  // extra rooms are what gives the scroll gesture something to prove.
  'Guest Room',
  'Studio',
  'Deck',
  'Garage',
  'Porch',
  'Cellar',
  'Attic',
  'Garden'
].map((name, i) => ({
  player_id: `player-${i}`,
  provider: 'harness',
  type: 'player',
  name,
  available: true,
  playback_state: i === 0 ? 'playing' : 'idle',
  volume_level: 32
}))
ma.selectedPlayerId = 'player-0'
ma.browseTitle = 'Albums'
ma.browseItems = Array.from({ length: 30 }, (_, i) => ({
  item_id: `album-${i}`,
  provider: 'harness',
  name: `Harness Album ${i + 1}`,
  media_type: 'album',
  artists: [{ name: i % 2 ? 'Sandhouse' : 'Niko Rubio' }],
  image: {
    path: `${location.origin}/verify/transition/${i % 2 ? 'cover-circus.png' : 'cover-five-star.png'}`,
    provider: 'harness'
  }
}))

const actions: string[] = []
spotify.registerExternalTransport({
  play: () => actions.push('play'),
  pause: () => actions.push('pause'),
  next: () => actions.push('next'),
  previous: () => actions.push('previous'),
  shuffle: () => actions.push('shuffle'),
  repeat: () => actions.push('repeat')
})

function setTrack(playing = true, light = false) {
  spotify.setExternalPlaybackState(
    {
      is_playing: playing,
      progress_ms: 42000,
      shuffle_state: false,
      repeat_state: 'off',
      device: { id: 'player-0', name: 'Loft Speakers', type: 'Speaker' },
      item: {
        id: light ? 'harness-daylight' : 'harness-five-star',
        name: light ? 'Daylight' : 'Five Star',
        duration_ms: 200000,
        artists: [{ name: light ? 'Audit' : 'Niko Rubio' }],
        album: {
          name: light ? 'Daylight' : 'Five Star',
          images: [
            { url: light ? '/verify/gestures/cover-light.png' : '/verify/transition/cover-five-star.png' }
          ]
        }
      }
    },
    'ma'
  )
}

// Partial fixture, cast through unknown: Recents reads only the track id,
// uri, name, artists, and album images, while a full PlayHistory Track
// also requires markets, external ids and urls, disc and track numbers,
// popularity, and a full album and context. Nothing here reads those.
spotify.recentlyPlayedTracks = Array.from({ length: 8 }, (_, i) => ({
  track: {
    id: `recent-${i}`,
    name: i % 2 ? 'Circus' : 'Five Star',
    uri: `spotify:track:recent-${i}`,
    artists: [{ name: i % 2 ? 'Sandhouse' : 'Niko Rubio' }],
    album: {
      images: [
        { url: `/verify/transition/${i % 2 ? 'cover-circus.png' : 'cover-five-star.png'}` }
      ]
    }
  },
  played_at: '2026-12-15T12:00:00Z'
})) as unknown as PlayHistory[]

function clearOverlays() {
  appStore.showRecentlyPlayed = false
  appStore.showSpeakerPicker = false
  appStore.showLibrary = false
  appStore.showSettingButton = false
  appStore.showShortcuts = false
  actions.length = 0
}

function idle(option = 'word-clock') {
  clearOverlays()
  settings.nothingPlayingOption = option
  appStore.showPlayer = false
  appStore.fadePlayer = false
  // Keep an MA transport registered and a paused current item in the store:
  // an aged pause on the clock is exactly where a stray horizontal swipe
  // must not skip a track nobody is looking at.
  setTrack(false)
  appStore.showPlayer = false
}

function playing(layout = 'medium', controls = true) {
  clearOverlays()
  settings.nothingPlayingOption = 'word-clock'
  setTrack(true)
  appStore.showPlayer = true
  appStore.fadePlayer = false
  settings.presenceTextOverride = layout
  appStore.hideControls = !controls
  presence.tier = controls ? 'close' : layout === 'none' ? 'away' : 'near'
}

function lightMatch(layout = 'medium', controls = true) {
  playing(layout, controls)
  settings.backgroundOption = 'match'
  setTrack(true, true)
  appStore.showPlayer = true
  appStore.showSettingButton = true
}

function describe(el: Element | null) {
  if (!el) return 'none'
  const node = el as HTMLElement
  return `${node.tagName.toLowerCase()}${node.id ? `#${node.id}` : ''}${
    node.className && typeof node.className === 'string'
      ? `.${node.className.trim().split(/\s+/).join('.')}`
      : ''
  }`
}

const gestures = {
  actions,
  stores: { app: appStore, settings, spotify, presence, ma },
  router,
  idle,
  playing,
  lightMatch,
  clearOverlays,
  setTrack,
  state: () => ({
    route: router.currentRoute.value.path,
    showPlayer: appStore.showPlayer,
    recents: appStore.showRecentlyPlayed,
    recentsTransform:
      document.querySelector<HTMLElement>('.recent-page')?.style.transform ?? '',
    recentsOpacity: document.querySelector('.recent-page')
      ? Number(getComputedStyle(document.querySelector('.recent-page')!).opacity)
      : -1,
    settingsButton: appStore.showSettingButton,
    picker: appStore.showSpeakerPicker,
    library: appStore.showLibrary,
    hideControls: appStore.hideControls,
    tier: presence.tier,
    layout: settings.effectiveTextOption,
    actions: [...actions],
    clock: !!document.querySelector('.clock-selector-container'),
    settingsRoute: !!document.querySelector('#setting-screen'),
    pickerScroll: document.querySelector('.picker__scroll .scroll-region__scroller')?.scrollTop ?? -1,
    libraryScroll: document.querySelector('.library__scroll .scroll-region__scroller')?.scrollTop ?? -1,
    settingsScroll: document.querySelector('.settings-scroll .scroll-region__scroller')?.scrollTop ?? -1
  }),
  clearActions: () => {
    actions.length = 0
  },
  hit: (x: number, y: number) => describe(document.elementFromPoint(x, y)),
  geometry: () => {
    const rect = (el: Element | null) => {
      if (!el) return null
      const r = el.getBoundingClientRect()
      return {
        x: Math.round(r.x),
        y: Math.round(r.y),
        width: Math.round(r.width),
        height: Math.round(r.height)
      }
    }
    return {
      viewport: [window.innerWidth, window.innerHeight],
      clockTouch: rect(document.querySelector('.clock-selector-container #screen')),
      clockTouchWrap: rect(document.querySelector('.clock-selector-container .touch-screen')),
      recentPage: rect(document.querySelector('.recent-page')),
      touchLayers: [...document.querySelectorAll('#screen')].map((el) => ({
        rect: rect(el),
        touchAction: getComputedStyle(el).touchAction
      })),
      controls: rect(document.querySelector('.controls')),
      pause: rect(document.querySelector("button[aria-label='Pause']")),
      pill: rect(document.querySelector('.device-pill')),
      settingsButton: rect(document.querySelector('.settings-container')),
      carouselItem: rect(document.querySelector('.carousel-item')),
      tracks: rect(document.querySelector('.tracks-container')),
      progress: rect(document.querySelector('.progress-container')),
      settingsColor: document.querySelector('.settings-container')
        ? getComputedStyle(document.querySelector('.settings-container')!).color
        : '',
      settingsIconFill: document.querySelector('.settings-container path')
        ? getComputedStyle(document.querySelector('.settings-container path')!).fill
        : 'img',
      playerInk: getComputedStyle(document.documentElement)
        .getPropertyValue('--player-text-color')
        .trim()
    }
  },
  center: (selector: string) => {
    const el = [...document.querySelectorAll<HTMLElement>(selector)].find((node) => {
      const r = node.getBoundingClientRect()
      return r.width > 0 && r.height > 0 && getComputedStyle(node).display !== 'none'
    })
    if (!el) return null
    const r = el.getBoundingClientRect()
    return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) }
  }
}

interface GesturesGlobals {
  __gestures: typeof gestures
}

type GesturesWindow = Window & GesturesGlobals

;(window as unknown as GesturesWindow).__gestures = gestures

app.mount('#harness')
idle()
