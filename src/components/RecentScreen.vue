<template>
  <div class="recents">
    <div class="touch-screen">
      <TouchScreen />
    </div>

    <!-- A visible way out. The overlay had only the swipe, which
         nothing on screen suggested (QA Dec 15, 2026). As the idle
         face there is nothing to close into, so no button there. -->
    <CloseButton
      v-if="showRecentlyPlayed"
      class="recents__close"
      @click="showRecentlyPlayed = false"
    />

    <div class="tracks-container">
      <div class="recents__favorites">
        <h1>Favorites</h1>
        <div class="recents__tile" :class="{ 'recents__tile--busy': likedBusy }" @click="playLiked">
          <span class="recents__liked-cover">
            <img src="@/assets/liked-songs.png" alt="" />
            <LoadingSpinner v-if="likedBusy" label="Loading Liked Songs" />
          </span>
          <h2>Liked Songs</h2>
          <h3 v-if="likedError" class="recents__error" role="alert">{{ likedError }}</h3>
        </div>
      </div>

      <div class="recents__recent">
        <h1>Recents</h1>
        <p v-if="recentlyPlayedTracksNoDuplicates.length === 0" class="recents__empty">
          Nothing played recently. Play something in Spotify and it will show up here.
        </p>
        <div v-else class="carousel-container">
          <Splide :options="options" aria-label="Recently played">
            <SplideSlide v-for="item in recentlyPlayedTracksNoDuplicates" :key="item.track.id">
              <!-- A div, not a button, on purpose: the gesture recognizer
                   treats buttons as interactive, and a vertical swipe
                   that starts on a cover has to dismiss Recents. -->
              <div class="carousel-item recents__tile" @click="playRecent(item)">
                <CoverArt :src="item.track.album.images[0]?.url ?? ''" />
                <h2>{{ item.track.name }}</h2>
                <h3>{{ artistName(item) }}</h3>
              </div>
            </SplideSlide>
          </Splide>
          <div
            v-if="recentlyPlayedTracksNoDuplicates.length > 3"
            class="recents__edge-fade"
            aria-hidden="true"
          ></div>
        </div>
      </div>
    </div>
  </div>
</template>

<script lang="ts" setup>
import TouchScreen from './TouchScreen.vue'
import { Splide, SplideSlide } from '@splidejs/vue-splide'
import '@splidejs/vue-splide/css'
import { useSpotifyStore } from '@/stores/spotify'
import { useAppStore } from '@/stores/app'
import { storeToRefs } from 'pinia'
import { computed, ref } from 'vue'
import CloseButton from './CloseButton.vue'
import CoverArt from './CoverArt.vue'
import LoadingSpinner from './LoadingSpinner.vue'

const spotifyStore = useSpotifyStore()
const appStore = useAppStore()
const options = ref({
  rewind: false,
  autoWidth: false,
  arrows: false,
  pagination: false,
  // Three covers and a peek of the fourth, under the edge fade, so
  // the row says it moves without a cover hard clipped at the edge.
  perPage: 3.5,
  perMove: 1,
  // Gap between slides is half the gap between the Favorites and Recents
  // columns (.tracks-container gap is var(--space-8) = 4rem), so album
  // tiles sit at exactly half the section spacing (Jared, 2026-12-12).
  // Tiles fill their slide exactly (see .carousel-item), so the rendered
  // gap between covers equals this value.
  gap: '2rem'
})

const { recentlyPlayedTracks } = storeToRefs(spotifyStore)
const { play } = spotifyStore
const { showRecentlyPlayed } = storeToRefs(appStore)

const recentlyPlayedTracksNoDuplicates = computed(() => {
  const seen = new Set()
  return recentlyPlayedTracks.value.filter((item) => {
    const duplicate = seen.has(item.track.id)
    seen.add(item.track.id)
    return !duplicate
  })
})

function playRecent(track: (typeof recentlyPlayedTracks.value)[number]) {
  play([track.track.uri])
  showRecentlyPlayed.value = false
}

// Liked Songs was a dead tile the same size as the playable recents.
const likedBusy = ref(false)
const likedError = ref('')
async function playLiked() {
  if (likedBusy.value) return
  likedBusy.value = true
  likedError.value = ''
  try {
    likedError.value = await spotifyStore.playLikedSongs()
    if (!likedError.value) showRecentlyPlayed.value = false
  } finally {
    likedBusy.value = false
  }
}

function artistName(track: (typeof recentlyPlayedTracks.value)[number]) {
  return track.track.artists.map((artist) => artist.name).join(', ')
}
</script>

<style lang="scss" scoped>
/* QA Dec 15, 2026: a black top band fading to nothing, so the player
   ghosted through the lower half and a light Match cover turned the
   bottom yellow, with the content in the top half and a faint logo
   under it. One opaque sheet, the row centered on it, no logo. */
.recents {
  position: relative;
  width: 100vw;
  height: 100vh;
  color: #fff;
  overflow: hidden;
  background: #000;
  font-family: var(--font-body);
  display: flex;
  align-items: center;
  box-sizing: border-box;

  &__close {
    position: absolute;
    top: var(--page-margin);
    right: var(--page-margin);
    z-index: 10;
  }

  &__favorites {
    flex: none;
    width: 22.5rem;
  }

  &__recent {
    flex: 1;
    min-width: 0;
  }

  &__tile {
    cursor: pointer;

    &:active :deep(.cover-art),
    &:active .recents__liked-cover {
      transform: scale(0.97);
      filter: brightness(0.65);
    }

    &--busy {
      cursor: default;
    }
  }

  &__liked-cover {
    position: relative;
    display: flex;
    align-items: center;
    justify-content: center;
    width: 100%;
    aspect-ratio: 1;
    border-radius: 0.5rem;
    overflow: hidden;
    background: #1c1c1c;
    transition:
      transform 0.08s ease,
      filter 0.08s ease;

    img {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      object-fit: cover;
    }

    .loading-spinner {
      position: relative;
      width: 3.5rem;
      height: 3.5rem;
    }
  }

  &__empty {
    color: var(--color-text-muted);
    font-size: var(--type-row);
    line-height: 1.45;
    max-width: 44rem;
    margin: var(--space-4) 0 0;
  }

  &__edge-fade {
    position: absolute;
    top: 0;
    right: 0;
    bottom: 0;
    width: 7rem;
    pointer-events: none;
    background: linear-gradient(to right, transparent, #000);
  }
}

.tracks-container {
  display: flex;
  width: 100%;
  min-width: 0;
  padding-left: var(--page-margin);
  box-sizing: border-box;
  overflow: hidden;
  gap: var(--space-8);
}

.tracks-container > div {
  z-index: 5;
}

.tracks-container h1 {
  color: var(--color-text-muted);
  margin: 0 0 var(--space-3);
  font-family: var(--font-body);
  font-size: var(--type-section);
  font-weight: var(--font-weight-semibold);
  letter-spacing: 0.1em;
  text-transform: uppercase;
}

.carousel-container {
  position: relative;
  width: 100%;
  --cover-radius: 0.5rem;
}

.tracks-container h2 {
  margin: var(--space-3) 0 0;
  font-family: var(--font-body);
  font-size: var(--type-row);
  font-weight: 400;
  line-height: 1.25;
  text-align: left;
  /* Two lines. One line cut the identifying part off classical titles. */
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  overflow: hidden;
  overflow-wrap: anywhere;
}

.tracks-container h3 {
  margin: 0;
  font-family: var(--font-body);
  font-size: var(--type-row-sub);
  font-weight: 400;
  line-height: 1.25;
  text-align: left;
  color: var(--color-text-muted);
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  overflow: hidden;
  overflow-wrap: anywhere;
}

.carousel-item {
  /* Fill the Splide slide exactly: the old 22.5rem min-width was wider
     than the slide on the Portal, so tiles overflowed their slides and
     swallowed the gap entirely. With the tile at slide width, the gap
     between covers is the Splide gap. */
  width: 100%;
  min-width: 0;
}

.tracks-container h3.recents__error {
  color: #ff8a80;
}

.touch-screen {
  position: fixed;
  inset: 0;
  z-index: 1;
}
</style>
