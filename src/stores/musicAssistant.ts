// Music Assistant store for PlayThing-Portal.
//
// Commands used (documented MA API — see README-PORTAL.md for sources):
//  - players/all, players/cmd/set_members, players/cmd/group,
//    players/cmd/ungroup, players/cmd/volume_set
//  - player_queues/get_active_queue, player_queues/play_media,
//    player_queues/play, player_queues/pause, player_queues/next,
//    player_queues/previous, player_queues/shuffle, player_queues/repeat
//  - music/browse, music/search, music/artists/library_items,
//    music/albums/library_items, music/tracks/library_items,
//    music/albums/album_tracks, music/artists/artist_albums
//
// Live-only: Music Assistant is the single source for Sonos rooms and
// the local library. No fake data anywhere (demo mode was removed
// Dec 12, 2026 at Jared's direction).

import { ref, computed } from 'vue'
import { defineStore, storeToRefs } from 'pinia'
import { MusicAssistantClient } from '@/services/musicAssistant'
import type { MaMediaItem, MaPlayer, MaPlayerQueue, MaSearchResults } from '@/types/musicAssistant'
import { useSettingsStore } from './settings'
import { useSpotifyStore } from './spotify'

export const useMusicAssistantStore = defineStore('musicAssistant', () => {
  const settingsStore = useSettingsStore()
  const spotifyStore = useSpotifyStore()
  const { maBaseUrl, maToken } = storeToRefs(settingsStore)

  const connected = ref(false)
  const connecting = ref(false)
  const connectionError = ref('')
  const serverVersion = ref('')
  const players = ref<MaPlayer[]>([])
  const selectedPlayerId = ref('')
  const groupMemberIds = ref<string[]>([])
  const browseItems = ref<MaMediaItem[]>([])
  const browsePath = ref('')
  const browseTitle = ref('Library')
  const searching = ref(false)
  // Browse had no indicator at all and search had one nobody read, so
  // loading looked like stale results (QA Dec 15, 2026).
  const browsing = ref(false)

  let client: MusicAssistantClient | null = null
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null
  let reconnectDelayMs = 5000
  // When the last connect() failed — the disconnect handler must not
  // overwrite that diagnostic with its generic message (F35).
  let lastConnectErrorAt = 0
  // Fallback poll of the active queue while MA is the source (F24).
  let queuePollTimer: ReturnType<typeof setInterval> | null = null

  // Reconnect with backoff after an unexpected socket drop (100x-judge F6):
  // an always-on kitchen display must survive MA restarts / Wi-Fi blips.
  function scheduleReconnect() {
    if (reconnectTimer) return
    reconnectTimer = setTimeout(() => {
      reconnectTimer = null
      void connect().then((ok) => {
        if (ok) reconnectDelayMs = 5000
        else {
          reconnectDelayMs = Math.min(60000, reconnectDelayMs * 2)
          scheduleReconnect()
        }
      })
    }, reconnectDelayMs)
  }

  const selectedPlayer = computed(() =>
    players.value.find((p) => p.player_id === selectedPlayerId.value)
  )

  const selectedPlayerName = computed(() => {
    const player = selectedPlayer.value
    if (!player) return ''
    const groupCount = groupMemberIds.value.length
    return groupCount > 0 ? `${player.name} +${groupCount}` : player.name
  })

  // Library tiles are fine at 512. Now playing asks for 1024: the
  // art-only cover is 1024 CSS px on the Portal, so a 512 source was
  // a 2x upscale on the largest thing on screen (qa2-player).
  function imageUrl(item: MaMediaItem, size = 512): string {
    const image = item.image ?? item.metadata?.images?.[0]
    if (!image?.path) return ''
    if (image.path.startsWith('http') || image.path.startsWith('data:')) return image.path
    const base = maBaseUrl.value.replace(/\/+$/, '')
    // Current MA resolves covers by proxy id (verified Dec 12 against this
    // install: 200 image/jpeg). The legacy ?path=&provider= form 400s here,
    // so it stays only as a fallback for older servers without proxy_id.
    if (image.proxy_id) return `${base}/imageproxy/${image.proxy_id}?size=${size}&fmt=jpg`
    return `${base}/imageproxy?path=${encodeURIComponent(image.path)}&provider=${encodeURIComponent(image.provider)}&size=${size}`
  }

  async function connect(): Promise<boolean> {
    connecting.value = true
    connectionError.value = ''
    try {
      client?.disconnect()
      client = new MusicAssistantClient(maBaseUrl.value, maToken.value)
      client.onEvent((event) => {
        if (event.event === 'player_updated' && event.data) {
          const updated = event.data as MaPlayer
          const index = players.value.findIndex((p) => p.player_id === updated.player_id)
          if (index >= 0) players.value[index] = { ...players.value[index], ...updated }
          else players.value.push(updated)
        }
        // Now Playing must follow MA's queue as tracks advance (F24):
        // queue_updated carries the PlayerQueue with current_item.
        if (event.event === 'queue_updated' && event.data) {
          applyQueueState(event.data as MaPlayerQueue)
        }
      })
      client.onDisconnect(() => {
        connected.value = false
        // Don't bury a fresh connect error under the generic message (F35).
        if (Date.now() - lastConnectErrorAt > 2000) {
          connectionError.value = 'Music Assistant connection lost; reconnecting…'
        }
        scheduleReconnect()
      })
      await client.connect()
      serverVersion.value = client.serverInfo?.server_version ?? ''
      connected.value = true
      await fetchPlayers()
      registerTransport()
      spotifyStore.preferExternalSource('ma')
      startQueuePoll()
      return true
    } catch (err) {
      connected.value = false
      // One human sentence on screen; the raw exception stays in console
      // (100x-judge F49).
      console.error('MA connect failed:', err)
      connectionError.value =
        "Couldn't reach Music Assistant at that address. Check the URL and that MA is running."
      lastConnectErrorAt = Date.now()
      return false
    } finally {
      connecting.value = false
    }
  }

  function disconnect() {
    if (reconnectTimer) clearTimeout(reconnectTimer)
    reconnectTimer = null
    stopQueuePoll()
    client?.disconnect()
    client = null
    connected.value = false
  }

  async function fetchPlayers() {
    if (!client) return players.value
    const result = await client.command<MaPlayer[]>('players/all', {})
    players.value = (result ?? []).filter((p) => p.available !== false)
    if (!selectedPlayerId.value && players.value.length > 0) {
      selectedPlayerId.value = players.value[0].player_id
    }
    return players.value
  }

  function selectPlayer(playerId: string) {
    selectedPlayerId.value = playerId
    groupMemberIds.value = []
  }

  async function toggleGroupMember(playerId: string) {
    const target = selectedPlayerId.value
    if (!target || playerId === target) return
    const previousMembers = [...groupMemberIds.value]
    const isMember = groupMemberIds.value.includes(playerId)
    groupMemberIds.value = isMember
      ? groupMemberIds.value.filter((id) => id !== playerId)
      : [...groupMemberIds.value, playerId]
    if (!client) return
    try {
      await client.command('players/cmd/set_members', {
        target_player: target,
        player_ids_to_add: isMember ? [] : [playerId],
        player_ids_to_remove: isMember ? [playerId] : []
      })
      await fetchPlayers()
    } catch (err) {
      console.error('MA group update failed:', err)
      // Fall back to single-player group/ungroup commands.
      try {
        if (isMember) await client.command('players/cmd/ungroup', { player_id: playerId })
        else
          await client.command('players/cmd/group', {
            player_id: playerId,
            target_player: target
          })
        await fetchPlayers()
      } catch (fallbackErr) {
        console.error('MA group fallback failed:', fallbackErr)
        // Roll back the optimistic update and say so (100x-judge F7):
        // no silent fake success.
        groupMemberIds.value = previousMembers
        connectionError.value = 'Could not update the speaker group.'
        void fetchPlayers().catch(() => {})
      }
    }
  }

  async function setVolume(playerId: string, volumeLevel: number) {
    const previousVolume = players.value.find((p) => p.player_id === playerId)?.volume_level
    players.value = players.value.map((p) =>
      p.player_id === playerId ? { ...p, volume_level: volumeLevel } : p
    )
    if (!client) return
    try {
      await client.command('players/cmd/volume_set', {
        player_id: playerId,
        volume_level: volumeLevel
      })
    } catch (err) {
      console.error('MA volume_set failed:', err)
      // Roll back the optimistic volume and surface the failure (F7).
      players.value = players.value.map((p) =>
        p.player_id === playerId ? { ...p, volume_level: previousVolume } : p
      )
      connectionError.value = 'Could not set the volume.'
    }
  }

  async function resolveQueueId(playerId: string): Promise<string> {
    if (!client) return playerId
    try {
      const queue = await client.command<{ queue_id?: string } | null>(
        'player_queues/get_active_queue',
        { player_id: playerId }
      )
      return queue?.queue_id ?? playerId
    } catch {
      // Per MA docs, queue_id equals player_id unless the player is grouped.
      return playerId
    }
  }

  async function playMedia(item: MaMediaItem) {
    const playerId = selectedPlayerId.value
    if (!playerId) return
    if (!client) return
    const queueId = await resolveQueueId(playerId)
    const media = item.uri ?? `library://${item.media_type}/${item.item_id}`
    try {
      await client.command('player_queues/play_media', {
        queue_id: queueId,
        media,
        option: 'replace'
      })
    } catch (err) {
      // Surface the failure instead of an unhandled rejection (F7).
      console.error('MA play_media failed:', err)
      connectionError.value = 'Could not play that item.'
      throw err
    }
    // Reflect the chosen item in PlayThing's Now Playing immediately;
    // live queue events refine this once MA reports back.
    spotifyStore.setExternalPlaybackState(
      {
        timestamp: Date.now(),
        progress_ms: 0,
        is_playing: true,
        shuffle_state: false,
        repeat_state: 'off',
        device: { id: playerId, name: selectedPlayerName.value, type: 'Speaker' },
        item: {
          id: item.item_id,
          name: item.name,
          uri: media,
          duration_ms: (item.duration ?? 180) * 1000,
          artists: (item.artists ?? []).map((a) => ({ name: a.name })),
          album: { name: item.album?.name ?? '', images: [{ url: imageUrl(item, 1024) }] }
        }
      },
      'ma'
    )
  }

  async function queueCommand(command: string, extra: Record<string, unknown> = {}) {
    if (!client) return
    const queueId = await resolveQueueId(selectedPlayerId.value)
    await client.command(command, { queue_id: queueId, ...extra })
  }

  /**
   * Map an MA PlayerQueue (from a queue_updated event or get_active_queue)
   * into PlayThing's Now Playing state (100x-judge F24). Event payload
   * shapes are from MA docs and unverified live — see README-PORTAL.md.
   * Playing MA takes the screen; idle MA releases it to Spotify.
   * Paused MA only updates an MA screen. Selected player only.
   */
  function applyQueueState(queue: MaPlayerQueue, selectedQueue = false) {
    const queueId = queue.queue_id ?? queue.player_id
    if (!selectedQueue && queueId && selectedPlayerId.value && queueId !== selectedPlayerId.value) return
    const current = queue.current_item
    const media = current?.media_item
    if (!media) {
      spotifyStore.releaseExternalSource()
      return
    }
    if (queue.state !== 'playing' && spotifyStore.playbackSource !== 'ma') return
    spotifyStore.setExternalPlaybackState(
      {
        timestamp: Date.now(),
        progress_ms: Math.round((queue.elapsed_time ?? 0) * 1000),
        is_playing: queue.state === 'playing',
        shuffle_state: Boolean(queue.shuffle_enabled),
        repeat_state: queue.repeat_mode === 'one' ? 'track' : queue.repeat_mode === 'all' ? 'context' : 'off',
        device: {
          id: selectedPlayerId.value,
          name: selectedPlayerName.value,
          type: 'Speaker'
        },
        item: {
          id: media.item_id,
          name: media.name,
          uri: media.uri ?? '',
          duration_ms: Math.round((media.duration ?? 180) * 1000),
          artists: (media.artists ?? []).map((a) => ({ name: a.name })),
          album: { name: media.album?.name ?? '', images: [{ url: imageUrl(media, 1024) }] }
        }
      },
      'ma'
    )
  }

  function startQueuePoll() {
    stopQueuePoll()
    queuePollTimer = setInterval(async () => {
      if (!client || !selectedPlayerId.value) return
      try {
        const queue = await client.command<MaPlayerQueue | null>(
          'player_queues/get_active_queue',
          { player_id: selectedPlayerId.value }
        )
        if (queue) applyQueueState(queue, true)
      } catch {
        // Poll failures are silent; events remain the primary path.
      }
    }, 15000)
  }

  function stopQueuePoll() {
    if (queuePollTimer) clearInterval(queuePollTimer)
    queuePollTimer = null
  }

  function registerTransport() {
    spotifyStore.registerExternalTransport({
      play: () => void queueCommand('player_queues/play'),
      pause: () => void queueCommand('player_queues/pause'),
      next: () => void queueCommand('player_queues/next'),
      previous: () => void queueCommand('player_queues/previous'),
      shuffle: (state) => void queueCommand('player_queues/shuffle', { shuffle_enabled: state }),
      repeat: (mode) =>
        void queueCommand('player_queues/repeat', {
          repeat_mode: mode === 'track' ? 'one' : mode === 'context' ? 'all' : 'off'
        })
    })
  }

  // ── Library browsing ──────────────────────────────────────────────────

  async function browseLibrary(tab: 'artists' | 'albums' | 'tracks') {
    browseTitle.value = tab === 'artists' ? 'Artists' : tab === 'albums' ? 'Albums' : 'Tracks'
    browsePath.value = tab
    if (!client) {
      connectionError.value = 'Music Assistant is not connected.'
      return browseItems.value
    }
    browsing.value = true
    try {
      const result = await client.command<MaMediaItem[]>(`music/${tab}/library_items`, {
        limit: 200,
        order_by: 'name'
      })
      browseItems.value = result ?? []
      // A later success clears an earlier failure (the stale banner stayed up
      // after a retry loaded, Dec 12 Portal check).
      connectionError.value = ''
    } catch (err) {
      // Surface, keep previous items (F29).
      console.error('MA browse failed:', err)
      connectionError.value = 'Could not load the library.'
    } finally {
      browsing.value = false
    }
    return browseItems.value
  }

  async function browseInto(item: MaMediaItem) {
    if (item.media_type === 'track') {
      await playMedia(item)
      return 'played' as const
    }
    browseTitle.value = item.name
    browsePath.value = item.uri ?? item.item_id
    if (!client) {
      connectionError.value = 'Music Assistant is not connected.'
      return 'browsed' as const
    }
    browsing.value = true
    try {
      if (item.media_type === 'album') {
        browseItems.value =
          (await client.command<MaMediaItem[]>('music/albums/album_tracks', {
            item_id: item.item_id,
            provider_instance_id_or_domain: item.provider
          })) ?? []
      } else if (item.media_type === 'artist') {
        browseItems.value =
          (await client.command<MaMediaItem[]>('music/artists/artist_albums', {
            item_id: item.item_id,
            provider_instance_id_or_domain: item.provider
          })) ?? []
      } else {
        browseItems.value =
          (await client.command<MaMediaItem[]>('music/browse', {
            path: item.path ?? item.uri ?? ''
          })) ?? []
      }
      connectionError.value = ''
    } catch (err) {
      console.error('MA browse-into failed:', err)
      connectionError.value = 'Could not open that item.'
    } finally {
      browsing.value = false
    }
    return 'browsed' as const
  }

  async function searchLibrary(query: string) {
    searching.value = true
    try {
      browseTitle.value = 'Search'
      if (!client) {
        connectionError.value = 'Music Assistant is not connected.'
        return browseItems.value
      }
      const result = await client.command<MaSearchResults>('music/search', {
        search_query: query,
        media_types: ['track', 'album', 'artist'],
        limit: 50,
        library_only: true
      })
      browseItems.value = [
        ...(result?.tracks ?? []),
        ...(result?.albums ?? []),
        ...(result?.artists ?? [])
      ]
      connectionError.value = ''
      return browseItems.value
    } catch (err) {
      console.error('MA search failed:', err)
      connectionError.value = 'Search failed.'
      return browseItems.value
    } finally {
      searching.value = false
    }
  }

  return {
    connected,
    connecting,
    connectionError,
    serverVersion,
    players,
    selectedPlayerId,
    selectedPlayer,
    selectedPlayerName,
    groupMemberIds,
    browseItems,
    browsePath,
    browseTitle,
    searching,
    browsing,
    imageUrl,
    connect,
    disconnect,
    fetchPlayers,
    selectPlayer,
    toggleGroupMember,
    setVolume,
    playMedia,
    browseLibrary,
    browseInto,
    searchLibrary
  }
})
