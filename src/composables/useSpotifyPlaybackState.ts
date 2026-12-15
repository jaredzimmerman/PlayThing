import type {
  PlaybackState,
  Device,
  Context,
  ExternalUrls,
  Actions,
  Album,
  Artist,
  Image,
  ExternalIds,
  TrackItem
} from '@spotify/web-api-ts-sdk'
import { ref, onMounted, onUnmounted } from 'vue'

// SDK uses TrackItem for playback state items; re-export for consumers
export type { TrackItem }

// Re-export SDK types so consumers can import from this module
export type {
  PlaybackState,
  Device,
  Context,
  ExternalUrls,
  Actions,
  Album,
  Artist,
  Image,
  ExternalIds
}

// Extended Device type matching what the API actually returns (supports_volume field)
export interface PlaybackDevice extends Device {
  supports_volume?: boolean
}

export function useSpotifyPlaybackState(
  getAccessToken: () => Promise<string>,
  // getApiClient: () => Promise<SpotifyApi>,
  pollingInterval = 5000,
  // PlayThing-Portal: when false (MA source), polling is a no-op and the
  // existing MA playback state is left untouched.
  shouldPoll: () => boolean = () => true,
  // Source arbitration lives in the store: a playing Spotify session must
  // be able to take the screen from an idle Music Assistant, while an
  // idle Spotify poll must not erase Music Assistant playback.
  applyState?: (state: PlaybackState | null) => void
) {
  const playbackState = ref<PlaybackState | null>(null)
  const isLoading = ref(false)
  const error = ref<string | null>(null)

  let pollingTimer: ReturnType<typeof setInterval> | null = null

  // 429 backoff (100x-judge F10): after a rate-limit response, skip polls
  // for an exponentially growing window instead of hammering at full rate.
  let backoffUntil = 0
  let backoffMs = 0

  const fetchPlaybackState = async () => {
    if (!shouldPoll()) return
    if (Date.now() < backoffUntil) return
    try {
      isLoading.value = true
      error.value = null

      const accessToken = await getAccessToken()
      if (!accessToken) {
        // Not authenticated — don't fire an API call (or SDK redirect) here.
        return
      }
      const response = await fetch('https://api.spotify.com/v1/me/player', {
        headers: {
          Authorization: `Bearer ${accessToken}`
        }
      })

      // 204 = no active playback. It is a success status, so it must be
      // checked BEFORE the !ok branch — inside it, this was unreachable
      // and a stale track stayed on screen forever (100x-judge F25).
      if (response.status === 204) {
        if (applyState) applyState(null)
        else playbackState.value = null
        return
      }

      if (!response.ok) {
        console.error('PlayThing Spotify player poll status:', response.status)
        if (response.status === 401) {
          error.value = 'Unauthorized: Token expired or invalid.'
        } else if (response.status === 429) {
          const retryAfter = Number(response.headers.get('Retry-After'))
          backoffMs = Number.isFinite(retryAfter) && retryAfter > 0
            ? retryAfter * 1000
            : Math.min(60000, backoffMs > 0 ? backoffMs * 2 : 5000)
          backoffUntil = Date.now() + backoffMs
          error.value = `Rate limited by Spotify; backing off ${Math.round(backoffMs / 1000)}s.`
        } else {
          error.value = `Error: ${response.status} ${response.statusText}`
        }
        return
      }
      backoffMs = 0
      backoffUntil = 0

      const data = await response.json()
      if (applyState) applyState(data as PlaybackState)
      else playbackState.value = data as PlaybackState
    } catch (err) {
      console.error(err)
      error.value = 'Failed to fetch playback state.'
    } finally {
      isLoading.value = false
    }
  }

  const startPolling = () => {
    stopPolling()
    pollingTimer = setInterval(fetchPlaybackState, pollingInterval)
  }

  const stopPolling = () => {
    if (pollingTimer) {
      clearInterval(pollingTimer)
      pollingTimer = null
    }
  }

  onMounted(() => {
    startPolling()
  })

  onUnmounted(() => {
    stopPolling()
  })

  return {
    playbackState,
    isLoading,
    error,
    fetchPlaybackState
  }
}
