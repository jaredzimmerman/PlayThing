<template>
  <div class="authorise">
    <h1 class="authorise__heading">PlayThing</h1>

    <p class="authorise__copy">
      Now Playing for your kitchen. Connect Spotify to see what's playing —
      or set up Music Assistant for your Sonos speakers in Settings.
    </p>

    <button class="authorise__button" @click="authenticate()">Connect Spotify</button>

    <!-- The MA-only path must be reachable from here: on the Portal
         kiosk there is no address bar to type /settings (100x-judge F52). -->
    <button class="authorise__settings" @click="router.push('/settings')">
      Music Assistant setup — open Settings
    </button>

    <p class="authorise__alt">No login needed for Music Assistant.</p>
  </div>
</template>

<script lang="ts" setup>
import { useRouter } from 'vue-router'
import { useSpotifyStore } from '@/stores/spotify'

const router = useRouter()
const spotifyStore = useSpotifyStore()

const { authenticate } = spotifyStore
</script>

<style src="@/styles/components/authorise.scss" lang="scss" scoped></style>
