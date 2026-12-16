<template>
  <div id="app">
    <div class="touch-screen">
      <TouchScreen />
    </div>
    <div class="tracks-container">
      <div>
        <h1>Favorites</h1>
        <img src="@/assets/liked-songs.png" alt="Liked songs" />
        <h2>Liked Songs</h2>
      </div>
      <div>
        <h1>Recents</h1>
        <div class="carousel-container">
          <Splide :options="options" aria-label="My Favorite Images">
            <SplideSlide v-for="item in recentlyPlayedTracksNoDuplicates" :key="item.track.id">
              <div class="carousel-item" @click="playRecent(item)">
                <img
                  :src="item.track.album.images[0]?.url ?? ''"
                  :alt="`${item.track.name} album art`"
                />
                <h2 class="ellipsis">
                  {{ item.track.name }}
                </h2>
                <h3 class="ellipsis">
                  {{ artistName(item) }}
                </h3>
              </div>
            </SplideSlide>
            <SplideSlide v-for="i in [1, 2]" :key="i"> </SplideSlide>
          </Splide>
        </div>
      </div>
    </div>
    <div v-if="!showPlayer" class="logo-container">
      <Logo />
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
import Logo from '@/assets/text-logo.svg?component'

const spotifyStore = useSpotifyStore()
const appStore = useAppStore()
const options = ref({
  rewind: false,
  autoWidth: false,
  arrows: false,
  pagination: false,
  perPage: 5,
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
const { showPlayer, showRecentlyPlayed } = storeToRefs(appStore)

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

function artistName(track: (typeof recentlyPlayedTracks.value)[number]) {
  return track.track.artists.map((artist) => artist.name).join(', ')
}
</script>

<style lang="scss" scoped>
#app {
  color: #fff;
  overflow: hidden;
  //background-color: #000;
  background: linear-gradient(to bottom, rgba(0, 0, 0, 1) 50%, rgba(0, 0, 0, 0) 100%);
  //backdrop-filter: blur(15px);
  /* Adjust the blur intensity here */
  //-webkit-backdrop-filter: blur(15px);
  /* For better browser support */
}

.tracks-container {
  position: absolute;
  display: flex;
  //grid-template-columns: 1fr 3fr;
  height: 50vh;
  width: 100vw;
  left: 0;
  /* Shared page margin + 8pt gaps, on the v2-v4 grid (100x-judge F17). */
  padding-top: var(--page-margin);
  padding-left: var(--page-margin);
  overflow: hidden;
  gap: var(--space-8);
  //background-color: #000;
}

.tracks-container > div {
  z-index: 5;
}

.tracks-container h1 {
  opacity: 0.5;
  margin-left: 0;
  margin-bottom: var(--space-2);
  font-family: var(--font-body);
  font-size: var(--type-section);
  font-weight: var(--font-weight-semibold);
  letter-spacing: 0.1em;
  text-transform: uppercase;
}

.carousel-container {
  position: absolute;
  width: 100%;
  max-height: 100%;
  height: 100%;
}

.tracks-container img {
  aspect-ratio: 1;
  /* v3: 270px → 360px covers on the 10-foot scale */
  max-width: 22.5rem;
  border-radius: 0.5rem;
}

.tracks-container h2 {
  margin-top: var(--space-3);
  font-family: var(--font-body);
  font-size: var(--type-row);
  font-weight: 400;
  line-height: 1.25;
  text-align: left;
  max-width: 22.5rem;
}

.carousel-item {
  /* Fill the Splide slide exactly: the old 22.5rem min-width was wider
     than the slide on the Portal (root 18px there, not 16px), so tiles
     overflowed their slides and swallowed the gap entirely. With the
     tile at slide width, the gap between covers is the Splide gap. */
  width: 100%;
  min-width: 0;
}

.carousel-item img {
  width: 100%;
  max-width: none;
}

.carousel-item h2,
.carousel-item h3 {
  max-width: 100%;
}

.carousel-item h3 {
  margin: 0;
  font-family: var(--font-body);
  font-size: var(--type-row-sub);
  font-weight: 400;
  line-height: 1.25;
  text-align: left;
  color: var(--color-text-muted);
  max-width: 22.5rem;
}

.tracks-container h2,
.tracks-container h3 {
  margin-left: 0;
}

.logo-container {
  display: flex;
  justify-content: center;
  align-items: flex-end;
  height: 50vh;
  position: absolute;
  bottom: 0;
  width: 100vw;
  background-color: #000000;
}

.logo-container svg {
  //width: 520.43px;
  //height: 318.56px;
  margin-bottom: 150.44px;
  /* Idle Recents reads as one dimmed overlay, like playing Recents,
     not a bright logo competing with the row. */
  opacity: 0.22;
}

.blurred-background {
  position: absolute;
  bottom: 0;
  width: 100vw;
  height: 720px;
  left: 0;
  z-index: 1;
  padding-left: 220px;
  filter: blur(15px);
}

.blurred-background::after {
  content: '';
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  //background: red;
  background: linear-gradient(180deg, #000000 0%, rgba(0, 0, 0, 0.4) 100%);
  z-index: 2;
  pointer-events: none;
}

.current-track img {
  max-width: 640px;
  aspect-ratio: 1;
}

.current-track {
  position: absolute;
  //transform: translate(215px, -200px);
  //background: linear-gradient(180deg, #000000 0%, rgba(0, 0, 0, 0.4) 100%);
  //filter: blur(50px);
  display: flex;
  align-items: center;
  gap: 100px;
  z-index: 1;
  width: 100vh;
  left: 0;
  //width: 80vw;
}

.current-track h2 {
  font-family: var(--font-body);
  font-size: 110px;
  font-weight: 700;
  line-height: 168.41px;
  letter-spacing: 0.07em;
  text-align: left;
  margin: 0;
}

.current-track h3 {
  font-family: var(--font-body);
  font-size: 80px;
  font-weight: 500;
  line-height: 122.48px;
  letter-spacing: 0.07em;
  text-align: left;
  opacity: 0.5;
  margin: 0;
}

.touch-screen {
  //background-color: red;
  position: fixed;
  width: 100vw;
  height: 100vh;
  z-index: 5;
}

.multiline-ellipsis {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  overflow: hidden;
  text-overflow: ellipsis;
}

.ellipsis {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  width: 100%;
  display: block;
}

.text-clamp-1 {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 1;
  overflow: hidden;
}

.text-clamp-2 {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  overflow: hidden;
}
</style>
