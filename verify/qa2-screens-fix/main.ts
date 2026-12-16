// Adversarial visual QA harness, screens/overlays half. Real views,
// components and stores at Portal CSS 1920x1280. One scenario per page
// load via query params so Splide and local component state start clean.
// No live services: MA/Spotify methods that would hit a network are
// stubbed to keep the seeded rows. Not part of the app build.
import '@fontsource-variable/inter'
import '../../src/assets/main.css'
import '@/styles/global/reset.scss'
import '@/styles/global/app.scss'
import { createApp, h } from 'vue'
import { createPinia } from 'pinia'
import { createMemoryHistory, createRouter, RouterView } from 'vue-router'
import HomeView from '@/views/HomeView.vue'
import SettingsView from '@/views/SettingsView.vue'
import AuthoriseView from '@/views/AuthoriseView.vue'
import SplashScreen from '@/components/SplashScreen.vue'
import KeyboardShortcuts from '@/components/KeyboardShortcuts.vue'
import { useAppStore } from '@/stores/app'
import { useMusicAssistantStore } from '@/stores/musicAssistant'
import { usePresenceStore } from '@/stores/presence'
import { useSettingsStore } from '@/stores/settings'
import { useSpotifyStore } from '@/stores/spotify'
import type { MaMediaItem } from '@/types/musicAssistant'
import type { PlayHistory } from '@spotify/web-api-ts-sdk'

const q = new URLSearchParams(location.search)
const S = q.get('s') ?? 'idle'
const V = q.get('v') ?? ''
const BG = q.get('bg') ?? 'spotlight'

// Fake clock: no-arg Date returns the requested time, Date.now stays real
// so transitions and progress still run.
const RealDate = Date
const [hh, mm] = (q.get('t') ?? '16:42').split(':').map(Number)
const fake = new RealDate(2026, 11, 15, hh, mm, 0).getTime()
class FakeDate extends RealDate {
  constructor(...a: (number | string | Date)[]) { super(...(a.length ? a : [fake]) as [number]) }
}
;(globalThis as { Date: typeof Date }).Date = FakeDate as typeof Date

const COVERS = [
  '/verify/transition/cover-five-star.png',
  '/verify/transition/cover-circus.png',
  '/verify/audit-ui/cover-mid-hues.png',
  '/verify/audit-ui/cover-light.png',
  '/verify/audit-ui/cover-mono-shades.png',
  '/verify/audit-ui/cover-flat.png'
]
const LONG = [
  'Symphony No. 9 in D minor, Op. 125 “Choral”: IV. Presto, Allegro assai',
  'The Rise and Fall of a Midwest Princess (Deluxe Edition)',
  'Golden Hour Drifting Through the Kitchen Window at Dusk',
  'a', 'Five Star', 'Circus',
  'When the Pawn Hits the Conflicts He Thinks Like a King',
  'I Am the Cosmos (Remastered 2024) [feat. Everyone You Have Ever Met]',
  '夢の続きと、朝の光と、まだ見ぬ場所への地図',
  'Supercalifragilisticexpialidociousnesses'
]
const ARTISTS = ['Niko Rubio','Sandhouse','Ludwig van Beethoven, Berliner Philharmoniker, Herbert von Karajan','Chappell Roan','Björk','The Orchestra of the Eighteenth Century']

const pinia = createPinia()
const app = createApp({
  render: () => S === 'splash' ? h(SplashScreen)
    : h('div', [h(RouterView), ...(S === 'shortcuts' ? [h(KeyboardShortcuts)] : [])])
})
app.use(pinia)
const router = createRouter({
  history: createMemoryHistory(),
  routes: [
    { path: '/', component: HomeView },
    { path: '/settings', component: SettingsView },
    { path: '/authorise', component: AuthoriseView }
  ]
})
app.use(router)

const settings = useSettingsStore()
const appStore = useAppStore()
const spotify = useSpotifyStore()
const presence = usePresenceStore()
const ma = useMusicAssistantStore()

settings.presenceTiersEnabled = true
settings.nothingPlayingOption = 'word-clock'
settings.textOption = 'medium'
settings.backgroundOption = BG
settings.miscellaneousOption = ['show-progress-bar', 'animate-blur-spotlight']
settings.closeLingerSeconds = 600
settings.awayLingerSeconds = 600
settings.maBaseUrl = 'http://mac-mini.local:8095'
settings.maToken = 'qa-fake-token-0123456789abcdef0123456789'

ma.connect = async () => true
ma.fetchPlayers = async () => ma.players
ma.browseLibrary = async () => ma.browseItems
ma.searchLibrary = async () => ma.browseItems
ma.playMedia = async () => {}
spotify.fetchDevices = async () => spotify.availableDevices
ma.connected = true
ma.serverVersion = '2.8.1'

const ROOMS = ['Loft Speakers','Bedroom Wall','Bathroom','Bedroom Bookshelf','Dining Room','Living Room','Bedroom','Kitchen','Office','Hall','Guest Room','Studio','Deck','Garage']
function setPlayers(names: string[], vol = 32) {
  ma.players = names.map((name, i) => ({
    player_id: `player-${i}`, provider: 'qa', type: 'player', name,
    available: true,
    playback_state: i === 0 ? 'playing' : i === 1 ? 'paused' : 'idle',
    volume_level: i === 0 ? vol : 32
  }))
  ma.selectedPlayerId = names.length ? 'player-0' : ''
}
setPlayers(ROOMS.slice(0, 7))
spotify.availableDevices = [
  { id: 'd1', name: 'Jared’s iPhone', type: 'Smartphone', is_active: true, volume_percent: 50 },
  { id: 'd2', name: 'Mac mini', type: 'Computer', is_active: false, volume_percent: 50 },
  { id: 'd3', name: 'Living Room', type: 'Speaker', is_active: false, volume_percent: 50 }
]

function items(kind: string, n: number, opts: { long?: boolean; sameCover?: boolean; missing?: boolean } = {}) {
  return Array.from({ length: n }, (_, i) => {
    const long = opts.long || i % 3 === 0
    const it: MaMediaItem = {
      item_id: `${kind}-${i}`, provider: 'qa',
      name: kind === 'artist' ? ARTISTS[i % ARTISTS.length] + (i >= ARTISTS.length ? ` ${i}` : '')
        : long ? LONG[i % LONG.length] : `${kind === 'track' ? 'Track' : 'Album'} ${i + 1}`,
      media_type: kind,
      artists: [{ name: ARTISTS[i % ARTISTS.length] }],
      album: { name: 'Five Star' },
      duration: 147 + i * 23, track_number: i + 1, year: 2024,
      image: { path: location.origin + COVERS[(opts.sameCover ? 0 : i) % COVERS.length], provider: 'qa' }
    }
    if (opts.missing && i % 4 === 1) it.image = null
    if (opts.missing && i % 4 === 3) it.image = { path: location.origin + '/verify/qa2-screens/no-such-cover.png', provider: 'qa' }
    return it
  })
}
ma.browseTitle = 'Albums'
ma.browseItems = items('album', 30)
ma.browseInto = async (item: MaMediaItem) => {
  ma.browseTitle = item.name
  ma.browseItems = item.media_type === 'artist' ? items('album', 7)
    : items('track', 14, { sameCover: true }).map((t) => ({ ...t, artists: item.artists }))
  return 'browsed' as const
}

const actions: string[] = []
spotify.registerExternalTransport({
  play: () => actions.push('play'), pause: () => actions.push('pause'),
  next: () => actions.push('next'), previous: () => actions.push('previous'),
  shuffle: () => actions.push('shuffle'), repeat: () => actions.push('repeat')
})

function setTrack(playing = true) {
  const cover = q.get('cover') === 'light' ? '/verify/gestures/cover-light.png'
    : q.get('cover') === 'circus' ? COVERS[1] : COVERS[0]
  spotify.setExternalPlaybackState({
    is_playing: playing, progress_ms: 42000, shuffle_state: false, repeat_state: 'off',
    device: { id: 'player-0', name: 'Loft Speakers', type: 'Speaker' },
    item: {
      id: 'qa-track', name: q.get('cover') === 'light' ? 'Daylight' : 'Five Star',
      duration_ms: 200000, artists: [{ name: 'Niko Rubio' }],
      album: { name: 'Five Star', images: [{ url: cover }] }
    }
  }, 'ma')
}

function setRecents(n: number, long = false, missing = false) {
  spotify.recentlyPlayedTracks = Array.from({ length: n }, (_, i) => ({
    track: {
      id: `recent-${i}`,
      name: long ? LONG[i % LONG.length] : i % 2 ? 'Circus' : 'Five Star',
      uri: `spotify:track:recent-${i}`,
      artists: [{ name: long ? ARTISTS[i % ARTISTS.length] : i % 2 ? 'Sandhouse' : 'Niko Rubio' }],
      album: { images: missing && i % 3 === 1 ? [] : missing && i % 3 === 2
        ? [{ url: '/verify/qa2-screens/no-such-cover.png' }] : [{ url: COVERS[i % COVERS.length] }] }
    },
    played_at: '2026-12-15T12:00:00Z'
  })) as unknown as PlayHistory[]
}
setRecents(12)

// ---- scenario seeding, before mount ----
let wantPlayer = false
if (S === 'idle') {
  settings.nothingPlayingOption = q.get('opt') ?? 'word-clock'
  if (V === 'recents-empty') setRecents(0)
  if (V === 'recents-1') setRecents(1)
  if (V === 'recents-3') setRecents(3)
  if (V === 'recents-many') setRecents(24, true)
  if (V === 'recents-missing') setRecents(9, true, true)
  setTrack(false)
}
if (['player','picker','library','shortcuts'].includes(S)) {
  wantPlayer = true
  setTrack(true)
  if (q.get('overlay') === 'recents' && V === 'long') setRecents(24, true)
  if (q.get('overlay') === 'recents' && V === 'empty') setRecents(0)
}
if (S === 'picker') {
  if (V === 'many') {
    setPlayers(ROOMS)
    spotify.availableDevices = Array.from({ length: 9 }, (_, i) => ({
      id: `d${i}`, name: i === 2 ? 'Bedroom Bookshelf (2nd floor, left, stereo pair)' : `Spotify Device ${i + 1}`,
      type: ['Speaker','Smartphone','Computer','TV'][i % 4], is_active: i === 0, volume_percent: 50 }))
  }
  if (V === 'grouped') { setPlayers(ROOMS.slice(0, 7), 100); ma.groupMemberIds = ['player-1','player-3','player-4'] }
  if (V === 'vol0') setPlayers(ROOMS.slice(0, 7), 0)
  if (V === 'disconnected') {
    ma.connected = false; setPlayers([])
    ma.connectionError = "Couldn't reach Music Assistant at that address. Check the URL and that MA is running."
  }
  if (V === 'empty') { setPlayers([]); spotify.availableDevices = [] }
  if (V === 'long') setPlayers(['Bedroom Bookshelf (2nd floor, left, stereo pair)','Loft Speakers + Dining Room + Living Room + Kitchen','A','Supercalifragilisticexpialidociousnesses Room','Bathroom'])
  if (V === 'spotify-empty') spotify.availableDevices = []
  if (V === 'states') {
    setPlayers(ROOMS.slice(0, 7))
    ma.players.forEach((p, i) => p.playback_state =
      ['playing','paused','idle','unknown','buffering','off',''][i])
    ma.players[0].volume_level = null
  }
}
if (S === 'library') {
  if (V === 'artists') { ma.browseTitle = 'Artists'; ma.browseItems = items('artist', 20) }
  if (V === 'tracks') { ma.browseTitle = 'Tracks'; ma.browseItems = items('track', 30) }
  if (V === 'detail-album') { ma.browseTitle = 'Albums'; ma.browseItems = items('album', 30) }
  if (V === 'detail-artist') { ma.browseTitle = 'Artists'; ma.browseItems = items('artist', 20) }
  if (V === 'search-mixed') {
    ma.browseTitle = 'Search'
    ma.browseItems = [...items('track', 4), ...items('album', 4), ...items('artist', 4)]
  }
  if (V === 'empty' || V === 'search-empty') ma.browseItems = []
  if (V === 'error-items') ma.connectionError = 'Could not load the library.'
  if (V === 'error-empty') { ma.browseItems = []; ma.connectionError = 'Could not load the library.' }
  if (V === 'loading') { ma.searching = true; ma.browseTitle = 'Search' }
  if (V === 'missing') ma.browseItems = items('album', 16, { missing: true, long: true })
  if (V === 'nospeaker') { setPlayers([]) }
  if (V === 'longspeaker') {
    setPlayers(['Bedroom Bookshelf (2nd floor, left, stereo pair)','Dining Room','Living Room','Kitchen','Office','Hall','Deck'])
    ma.groupMemberIds = ['player-1','player-2','player-3','player-4','player-5','player-6']
  }
  if (V === 'few') ma.browseItems = items('album', 2)
}
if (S === 'settings') {
  if (V === 'off') {
    settings.presenceTiersEnabled = false
    settings.animatePresenceTransitions = false
    settings.miscellaneousOption = []
  }
  if (V === 'allon') settings.miscellaneousOption =
    ['show-progress-bar','autohide-playback-controls','animate-blur-spotlight']
  if (V === 'clock12') settings.nothingPlayingOption = 'regular-clock-12'
  if (V === 'clock24') settings.nothingPlayingOption = 'regular-clock-24'
  if (V === 'ma-error') {
    ma.connected = false; ma.serverVersion = ''
    ma.connectionError = "Couldn't reach Music Assistant at that address. Check the URL and that MA is running."
    settings.maBaseUrl = 'http://a-very-long-hostname-on-the-home-network.local:8095/music-assistant'
  }
  if (V === 'ma-connecting') { ma.connected = false; ma.connecting = true; ma.serverVersion = '' }
  if (V === 'blank-fields') {
    settings.maBaseUrl = ''; settings.maToken = ''; settings.presenceWsUrl = ''
    ma.connected = false; ma.serverVersion = ''
  }
}
if (S === 'authorise' && V === 'error') spotify.authError = 'Your Spotify session expired. Connect again to keep playing.'
if (S === 'authorise' && V === 'connecting') spotify.authenticating = true
if (S === 'settings') { presence.lastFaceSize = 0.24; presence.tier = 'near' }
if (q.get('banner') === 'ma') {
  ma.connected = false
  if (!ma.connectionError) ma.connectionError = 'Music Assistant connection lost; reconnecting…'
}

;(window as unknown as { __qa: unknown }).__qa = { stores: { app: appStore, settings, spotify, presence, ma }, router, actions }

;(async () => {
  if (S === 'settings') await router.push('/settings')
  if (S === 'authorise') await router.push('/authorise')
  await router.isReady()
  app.mount('#harness')
  // HomeView presence init applies the away tier on mount; restate the
  // scenario's layout after it, the way a close presence signal would.
  if (wantPlayer) {
    appStore.showPlayer = true
    appStore.fadePlayer = false
    settings.presenceTextOverride = q.get('layout') ?? 'medium'
    appStore.hideControls = q.get('controls') === '0'
    presence.tier = 'close'
  } else if (S === 'idle') {
    appStore.showPlayer = false
  }
  if (S === 'picker' || q.get('overlay') === 'picker') appStore.showSpeakerPicker = true
  if (S === 'library' || q.get('overlay') === 'library') appStore.showLibrary = true
  if (q.get('overlay') === 'recents') appStore.showRecentlyPlayed = true
  if (q.get('btn') === '1') appStore.showSettingButton = true
})()
