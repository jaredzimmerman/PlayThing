<template>
  <SplashScreen v-if="showSplashScreen" />
  <!-- Help is an overlay, not a replacement: the v-else unmounted the
       screen under it, so opening gestures from Settings lost the
       settings scroll and the player state with it. -->
  <template v-else>
    <RouterView />
    <KeyboardShortcuts v-if="showShortcuts" />
  </template>
</template>

<script lang="ts" setup>
import { RouterView, useRouter, useRoute } from 'vue-router'
import { useSpotifyStore } from './stores/spotify'
import SplashScreen from './components/SplashScreen.vue'
import KeyboardShortcuts from './components/KeyboardShortcuts.vue'
import { onMounted, onUnmounted, watch } from 'vue'
import { useAppStore } from '@/stores/app'
import { storeToRefs } from 'pinia'

const router = useRouter()
const route = useRoute()
const appStore = useAppStore()
const spotifyStore = useSpotifyStore()

const { showSplashScreen, showShortcuts } = storeToRefs(appStore)
const { authenticated } = storeToRefs(spotifyStore)
const { authenticate } = spotifyStore
const { registerKeyboardShortcuts, unregisterKeyboardShortcuts } = appStore

watch(authenticated, (auth) => {
  if (auth && router.currentRoute.value.path === '/authorise') {
    router.replace('/')
  } else if (!auth && router.currentRoute.value.path !== '/authorise') {
    router.replace('/authorise')
  }
})

// The SDK caches its token under its own key; the store's accessToken ref
// is only set by authenticate(), so a token written by seed.html (which
// writes the SDK key, not the pinia key) never triggered the silent
// re-auth and the whole Spotify side stayed dead on cold start (Dec 12:
// empty Recents, 0 Spotify devices). Check the SDK cache directly.
const SPOTIFY_TOKEN_KEY = 'spotify-sdk:AuthorizationCodeWithPKCEStrategy:token'
function hasCachedSpotifyToken() {
  try {
    return !!localStorage.getItem(SPOTIFY_TOKEN_KEY)
  } catch {
    return false
  }
}

onMounted(() => {
  router.isReady().then(() => {
    const code = route.query.code
    console.info('PlayThing Spotify cached token:', hasCachedSpotifyToken(), 'persisted token:', !!spotifyStore.accessToken)
    if (code) {
      // Complete the OAuth flow after Spotify redirects back with a code
      authenticate(code)
    } else if (spotifyStore.accessToken || hasCachedSpotifyToken()) {
      // Silently restore an existing session without forcing a redirect.
      authenticate()
    }
    // Otherwise stay on the /authorise screen and wait for the user to
    // click "Login with Spotify" — don't auto-redirect to Spotify.
  })
  registerKeyboardShortcuts()
})

onUnmounted(() => {
  unregisterKeyboardShortcuts()
})
</script>
