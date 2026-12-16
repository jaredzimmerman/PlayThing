import { ref, watch } from 'vue'
import { defineStore, storeToRefs } from 'pinia'
import { useSettingsStore } from './settings'
import { setAppColours } from '@/utils/colors'
import { useSpotifyStore } from './spotify'
import { useTrackTransitionStore } from './trackTransition'

export const useAppStore = defineStore('app', () => {
  const settingsStore = useSettingsStore()
  const spotifyStore = useSpotifyStore()
  const { textOption, effectiveTextOption, miscellaneousOption, backgroundOption } =
    storeToRefs(settingsStore)
  const { isPlaying } = storeToRefs(spotifyStore)
  // Owns the track on screen and its colours (see trackTransition.ts).
  // Instantiated here so it is watching from boot, before any player
  // component mounts.
  const trackTransitionStore = useTrackTransitionStore()
  const { nextTrack, previousTrack, play, pause } = spotifyStore

  const showSettingButton = ref(false)
  const showSplashScreen = ref(true)
  const showRecentlyPlayed = ref(false)
  // PlayThing-Portal overlays
  const showSpeakerPicker = ref(false)
  const showLibrary = ref(false)
  const showPlayer = ref(false)
  const fadePlayer = ref(false)
  const showShortcuts = ref(false)


  const hideControls = ref(false)

  let settingButtonTimeout: ReturnType<typeof setTimeout> | null = null
  let showPlayerTimeout: ReturnType<typeof setTimeout> | null = null
  let hideControlsTimeout: ReturnType<typeof setTimeout> | null = null
  let fadePlayerTimeout: ReturnType<typeof setTimeout> | null = null

  updateTextStyle()
  fadeAndShowClockifNotPlaying()
  if (miscellaneousOption.value.includes('autohide-playback-controls')) {
    autoHideControls()
  }

  function updateTextStyle() {
    // Follow the effective option (presence override wins over the manual
    // Settings choice while tiers are enabled — 100x-judge F4).
    const value = effectiveTextOption.value

    let displayText = ''
    let displayAlbumArt = ''
    let textSize = ''
    let titleSize = ''
    let artistSize = ''

    if (value === 'none') {
      displayText = 'none'
      displayAlbumArt = 'inherit'
      textSize = '1rem'
      titleSize = ''
      artistSize = ''
    } else if (value === 'small') {
      displayText = 'inherit'
      displayAlbumArt = 'inherit'
      textSize = '1.25rem'
      titleSize = 'clamp(2.75rem, 4vw, 5rem)'
      artistSize = 'clamp(1.75rem, 2.4vw, 3rem)'
    } else if (value === 'medium') {
      displayText = 'inherit'
      displayAlbumArt = 'inherit'
      textSize = '1.5rem'
      titleSize = 'clamp(3.5rem, 5.8vw, 8rem)'
      artistSize = 'clamp(2.25rem, 3vw, 3.75rem)'
    } else if (value === 'large') {
      displayText = 'inherit'
      displayAlbumArt = 'inherit'
      textSize = '1.75rem'
      titleSize = 'clamp(4rem, 6.8vw, 9.5rem)'
      artistSize = 'clamp(2.5rem, 3.4vw, 4.25rem)'
    } else if (value === 'extra-large') {
      displayText = 'inherit'
      displayAlbumArt = 'inherit'
      textSize = '2rem'
      titleSize = 'clamp(4.5rem, 8vw, 11rem)'
      artistSize = 'clamp(2.75rem, 3.8vw, 5rem)'
    } else if (value === 'text-only') {
      displayText = 'inherit'
      displayAlbumArt = 'none'
      titleSize = ''
      artistSize = ''
    }

    document.documentElement.style.setProperty('--display-text', displayText)
    document.documentElement.style.setProperty('--display-album-art', displayAlbumArt)
    document.documentElement.style.setProperty('--text-size', textSize)
    document.documentElement.style.setProperty('--track-text-size', titleSize)
    document.documentElement.style.setProperty('--artist-text-size', artistSize)
  }

  function onKeyDown(event: KeyboardEvent) {
    // Never hijack typing: space/arrows belong to the field when a text
    // input is focused (100x-judge F21).
    const target = event.target as HTMLElement | null
    if (
      target &&
      (target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.tagName === 'SELECT' ||
        target.isContentEditable)
    )
      return
    switch (event.key) {
      case 'ArrowRight':
        if (event.ctrlKey || event.altKey) {
          if (backgroundOption.value === 'black-oled') backgroundOption.value = 'match'
          else if (backgroundOption.value === 'match') backgroundOption.value = 'match-dark'
          else if (backgroundOption.value === 'match-dark') backgroundOption.value = 'contrast'
          else if (backgroundOption.value === 'contrast') backgroundOption.value = 'blur'
          else if (backgroundOption.value === 'blur') backgroundOption.value = 'spotlight'
          else backgroundOption.value = 'black-oled'
        } else {
          nextTrack()
        }
        break
      case 'ArrowLeft':
        if (event.ctrlKey || event.altKey) {
          if (backgroundOption.value === 'black-oled') backgroundOption.value = 'spotlight'
          else if (backgroundOption.value === 'match') backgroundOption.value = 'black-oled'
          else if (backgroundOption.value === 'match-dark') backgroundOption.value = 'match'
          else if (backgroundOption.value === 'contrast') backgroundOption.value = 'match-dark'
          else if (backgroundOption.value === 'blur') backgroundOption.value = 'contrast'
          else backgroundOption.value = 'blur'
        } else {
          previousTrack()
        }
        break
      case 'ArrowUp':
        if (event.ctrlKey || event.altKey) {
          if (textOption.value === 'none') textOption.value = 'text-only'
          else if (textOption.value === 'small') textOption.value = 'none'
          else if (textOption.value === 'medium') textOption.value = 'small'
          else if (textOption.value === 'large') textOption.value = 'medium'
          else if (textOption.value === 'extra-large') textOption.value = 'large'
          else textOption.value = 'extra-large'
        } else {
          hideControls.value = !hideControls.value
        }
        break
      case 'ArrowDown':
        if (event.ctrlKey || event.altKey) {
          if (textOption.value === 'none') textOption.value = 'small'
          else if (textOption.value === 'small') textOption.value = 'medium'
          else if (textOption.value === 'medium') textOption.value = 'large'
          else if (textOption.value === 'large') textOption.value = 'extra-large'
          else if (textOption.value === 'extra-large') textOption.value = 'text-only'
          else textOption.value = 'none'
        } else {
          showRecentlyPlayed.value = !showRecentlyPlayed.value
        }
        break
      case ' ':
        // Play/pause functionality. preventDefault stops the space key from
        // also activating a focused button or scrolling the page.
        event.preventDefault()
        if (isPlaying.value) {
          pause()
        } else {
          play()
        }
        break
      case 'P':
        {
          if (miscellaneousOption.value.includes('show-progress-bar')) {
            miscellaneousOption.value = miscellaneousOption.value.filter(
              (option) => option != 'show-progress-bar'
            )
          } else {
            // Replace the array (not push) so Pinia watchers fire
            miscellaneousOption.value = [...miscellaneousOption.value, 'show-progress-bar']
          }
        }
        break
      case 'A':
        {
          if (miscellaneousOption.value.includes('animate-blur-spotlight')) {
            miscellaneousOption.value = miscellaneousOption.value.filter(
              (option) => option != 'animate-blur-spotlight'
            )
          } else {
            // Replace the array (not push) so Pinia watchers fire
            miscellaneousOption.value = [...miscellaneousOption.value, 'animate-blur-spotlight']
          }
        }
        break
      case '?':
        showShortcuts.value = !showShortcuts.value
        break
      case 'Escape':
        showShortcuts.value = false
        break
      default:
        break
    }
  }

  function registerKeyboardShortcuts() {
    document.addEventListener('keydown', onKeyDown)
  }

  function unregisterKeyboardShortcuts() {
    document.removeEventListener('keydown', onKeyDown)
  }

  function autoHideControls() {
    hideControlsTimeout = setTimeout(() => {
      hideControls.value = true
    }, 15 * 1000)
  }

  function fadeAndShowClockifNotPlaying() {
    if (!isPlaying.value) {
      if (fadePlayerTimeout !== null) clearTimeout(fadePlayerTimeout)
      fadePlayerTimeout = setTimeout(() => {
        fadePlayer.value = true
        if (showPlayerTimeout !== null) clearTimeout(showPlayerTimeout)
        showPlayerTimeout = setTimeout(() => {
          showPlayer.value = false
          fadePlayer.value = false
        }, 30 * 1000)
      }, 30 * 1000)
    } else {
      if (showPlayerTimeout) clearTimeout(showPlayerTimeout)
      if (fadePlayerTimeout) clearTimeout(fadePlayerTimeout)
      showPlayer.value = true
      fadePlayer.value = false
    }
  }

  watch(effectiveTextOption, () => {
    updateTextStyle()
  })

  // show/hide show settings button
  watch(showSettingButton, (show) => {
    if (settingButtonTimeout) clearTimeout(settingButtonTimeout)
    if (show) {
      settingButtonTimeout = setTimeout(() => {
        showSettingButton.value = false
      }, 15 * 1000)
    }
  })

  // if player is on pause, fade player after 30 sec
  // and display clock after another 30 sec
  watch(isPlaying, () => {
    fadeAndShowClockifNotPlaying()
  })

  // autohide controls
  watch(hideControls, (hide) => {
    if (!hide) {
      if (miscellaneousOption.value.includes('autohide-playback-controls')) {
        if (hideControlsTimeout != null) {
          clearTimeout(hideControlsTimeout)
        }
        autoHideControls()
      } else {
        if (hideControlsTimeout != null) {
          clearTimeout(hideControlsTimeout)
        }
      }
    }
  })

  // if settins have changed, we clear a possible timeout going on
  watch(miscellaneousOption, (option) => {
    if (!option.includes('autohide-playback-controls')) {
      if (hideControlsTimeout != null) {
        clearTimeout(hideControlsTimeout)
      }
    } else {
      autoHideControls()
    }
  })

  watch(backgroundOption, () => {
    // The cover on screen, not a newer one still being prepared.
    setAppColours(settingsStore, trackTransitionStore.displayedTrack?.art ?? '')
  })

  return {
    hideControls,
    showSettingButton,
    showSplashScreen,
    showPlayer,
    fadePlayer,
    showRecentlyPlayed,
    showSpeakerPicker,
    showLibrary,
    showShortcuts,
    registerKeyboardShortcuts,
    unregisterKeyboardShortcuts
  }
})
