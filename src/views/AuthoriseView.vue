<template>
  <div class="authorise">
    <img src="@/assets/text-logo.svg?url" class="authorise__logo" alt="PlayThing" />

    <p class="authorise__copy">
      Now Playing for your kitchen. Connect Spotify to see what's playing, or set up Music Assistant
      for your Sonos speakers in Settings.
    </p>

    <p v-if="authError" class="authorise__error" role="alert">{{ authError }}</p>

    <button class="authorise__button" :disabled="authenticating" @click="authenticate(null, true)">
      <LoadingSpinner v-if="authenticating" label="Connecting to Spotify" />
      <span>{{ authenticating ? 'Connecting' : authError ? 'Try again' : 'Connect Spotify' }}</span>
    </button>

    <!-- The MA-only path must be reachable from here: on the Portal
         kiosk there is no address bar to type /settings (100x-judge F52). -->
    <button class="authorise__settings" @click="router.push('/settings')">
      Music Assistant setup in Settings
    </button>

    <p class="authorise__alt">No login needed for Music Assistant.</p>
  </div>
</template>

<script lang="ts" setup>
import { useRouter } from 'vue-router'
import { storeToRefs } from 'pinia'
import { useSpotifyStore } from '@/stores/spotify'
import LoadingSpinner from '@/components/LoadingSpinner.vue'

const router = useRouter()
const spotifyStore = useSpotifyStore()

const { authenticate } = spotifyStore
const { authenticating, authError } = storeToRefs(spotifyStore)
</script>

<style src="@/styles/components/authorise.scss" lang="scss" scoped></style>
