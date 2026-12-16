// Music Assistant API types (subset used by PlayThing-Portal).
// Field names follow the MA server models (music_assistant_models):
// Player, PlayerQueue, MediaItem / ItemMapping, BrowseFolder.
// Sources: https://www.music-assistant.io/api/ and the MA server
// API research notes (command reference + data models).

export type MaPlaybackState = 'idle' | 'paused' | 'playing' | string

export interface MaPlayer {
  player_id: string
  provider: string
  type: string // "player" | "group" | "stereo_pair" | "protocol"
  name: string
  display_name?: string | null
  available: boolean
  powered?: boolean | null
  playback_state?: MaPlaybackState
  volume_level?: number | null
  volume_muted?: boolean | null
  group_volume?: number | null
  group_members?: string[]
  group_childs?: string[]
  synced_to?: string | null
  active_group?: string | null
  can_group_with?: string[]
  hide_player_in_ui?: boolean
  enabled?: boolean
  current_media?: {
    uri?: string
    title?: string
    artist?: string
    album?: string
    image_url?: string
    duration?: number
  } | null
}

export interface MaImage {
  type?: string
  path: string
  provider: string
  remotely_accessible?: boolean
  /** Opaque cover id; current MA resolves covers at /imageproxy/{proxy_id}. */
  proxy_id?: string
}

export interface MaMediaItem {
  item_id: string
  provider: string
  name: string
  uri?: string | null
  media_type: string // track | album | artist | playlist | folder | ...
  version?: string
  favorite?: boolean
  /** Seconds. */
  duration?: number
  track_number?: number | null
  disc_number?: number | null
  year?: number | null
  artists?: Array<{ name: string; item_id?: string; provider?: string }>
  album?: { name: string; item_id?: string; provider?: string } | null
  metadata?: {
    images?: MaImage[] | null
    description?: string | null
  } | null
  image?: MaImage | null
  // BrowseFolder fields
  path?: string
  is_playable?: boolean
}

export interface MaQueueItem {
  media_item?: MaMediaItem | null
}

export interface MaPlayerQueue {
  queue_id?: string
  player_id?: string
  state?: MaPlaybackState
  current_item?: MaQueueItem | null
  /** Seconds into the current item. */
  elapsed_time?: number | null
  shuffle_enabled?: boolean
  repeat_mode?: 'off' | 'one' | 'all' | string
}

export interface MaSearchResults {
  tracks?: MaMediaItem[]
  albums?: MaMediaItem[]
  artists?: MaMediaItem[]
  playlists?: MaMediaItem[]
  radios?: MaMediaItem[]
}

export interface MaServerInfo {
  server_id?: string
  server_version?: string
  schema_version?: number
  base_url?: string
  name?: string
  status?: string
}

export interface MaEvent {
  event: string
  object_id?: string
  data?: unknown
}
