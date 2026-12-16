import { computed, nextTick, ref, watch } from 'vue'
import { defineStore, storeToRefs } from 'pinia'
import { useSpotifyStore } from './spotify'
import { useSettingsStore } from './settings'
import {
  applyNeutralColours,
  applyPreparedColours,
  prepareAppColours,
  type PreparedCover
} from '@/utils/colors'
import {
  TRACK_TRANSITION_EVENT,
  preloadImage,
  trackTransitionMs
} from '@/utils/trackTransition'

// The track on screen, as opposed to the track the source last
// reported. A poll used to swap text and progress instantly, the art
// faded whenever the network delivered it, and the colours snapped
// whenever extraction finished, so a song change read as three cuts.
// Now the old track stays up while the new cover is preloaded and its
// colours extracted, then displayedTrack flips once and every piece
// animates from that same frame: art and text crossfade in CSS,
// colours interpolate in JS, blobs morph, progress eases to the new
// position. Rapid changes are generation guarded, latest track wins.

export interface DisplayTrack {
  id: string
  name: string
  artist: string
  album: string
  art: string
}

// Never hold the old track hostage to a hung cover fetch. Polling is
// every 5 seconds, so this only bites when the network is in trouble,
// and the colours still animate in when they arrive.
const PREPARE_TIMEOUT_MS = 1400

export const useTrackTransitionStore = defineStore('trackTransition', () => {
  const spotifyStore = useSpotifyStore()
  const settingsStore = useSettingsStore()
  const { trackID, trackName, artistName, albumName, albumArtURL } =
    storeToRefs(spotifyStore)

  const displayedTrack = ref<DisplayTrack | null>(null)
  // True while a newer track is being prepared. The progress bar
  // freezes on the old track instead of jumping to the new position
  // before the screen changes.
  const preparing = ref(false)
  let generation = 0
  let pendingTrack: DisplayTrack | null = null

  const sourceTrack = computed<DisplayTrack | null>(() => {
    if (!trackID.value && !trackName.value) return null
    return {
      id: String(trackID.value ?? trackName.value),
      name: trackName.value,
      artist: artistName.value,
      album: albumName.value,
      art: albumArtURL.value
    }
  })

  function sameTrack(a: DisplayTrack | null, b: DisplayTrack | null) {
    if (!a || !b) return a === b
    return (
      a.id === b.id && a.name === b.name && a.artist === b.artist && a.art === b.art
    )
  }

  async function transitionTo(track: DisplayTrack, gen: number) {
    const previous = displayedTrack.value
    const artChanged = track.art !== (previous?.art ?? '')
    preparing.value = true

    let prepared: PreparedCover | null = null
    let preparationDone = !artChanged || !track.art
    const preparation =
      artChanged && track.art
        ? Promise.all([
            preloadImage(track.art),
            prepareAppColours(track.art).then((result) => {
              prepared = result
            })
          ]).then(() => {
            preparationDone = true
          })
        : Promise.resolve()
    await Promise.race([
      preparation,
      new Promise((resolve) => setTimeout(resolve, PREPARE_TIMEOUT_MS))
    ])
    if (gen !== generation) return

    pendingTrack = null
    preparing.value = false
    displayedTrack.value = track
    // Let Vue put the incoming art and text in the DOM before the JS
    // clocks start, or colours and shapes run ahead of the CSS
    // crossfades they are supposed to move with.
    await nextTick()
    if (gen !== generation) return
    const duration = trackTransitionMs()
    document.dispatchEvent(
      new CustomEvent(TRACK_TRANSITION_EVENT, {
        detail: { duration, artChanged, firstTrack: !previous }
      })
    )
    if (prepared) {
      applyPreparedColours(settingsStore, prepared, duration)
    } else if (!preparationDone) {
      // Timed out above. When the colours do arrive, animate them in,
      // but only if this cover is still the one on screen. A fetch
      // that finally fails lands on the neutral palette, not on the
      // previous cover's colours.
      void preparation.then(() => {
        if (gen !== generation || displayedTrack.value?.art !== track.art) return
        if (prepared) applyPreparedColours(settingsStore, prepared)
        else applyNeutralColours()
      })
    } else if (artChanged || !track.art) {
      // Missing art, or art that would not load or extract. Same
      // neutral palette as boot, on the transition clock.
      applyNeutralColours(duration)
    }
  }

  watch(
    sourceTrack,
    (track) => {
      // Polls repeat themselves. Only a genuinely new target starts
      // work, whether the screen is settled or already preparing it.
      if (sameTrack(track, pendingTrack)) return
      if (!pendingTrack && sameTrack(track, displayedTrack.value)) return
      const gen = ++generation
      pendingTrack = track
      if (!track) {
        preparing.value = false
        displayedTrack.value = null
        return
      }
      void transitionTo(track, gen)
    },
    // Synchronous, so preparing is true in the same task that changes
    // the source track. With the default queued watcher, the progress
    // bar saw the new position first and reset before the screen did.
    { immediate: true, flush: 'sync' }
  )

  return { displayedTrack, preparing }
})
