import type { BaseItemDto } from '@jellyfin/sdk/lib/generated-client/models/base-item-dto';

export interface LibraryPlaybackOptions {
    /** The query used to build the play queue from the current library view */
    query: Record<string, unknown>
    /** The zero-based index of the clicked item in the library query */
    itemIndex?: number
    /** The library the queue was built from */
    libraryId?: string
    /** The library tab's view type */
    viewType?: string
    /** The localStorage settings key of the library view */
    settingsKey?: string
}

export interface PlayOptions {
    /** The aspect ratio of the player */
    aspectRatio?: string
    /** The index of the audio stream to play */
    audioStreamIndex?: number
    /** Whether to play in fullscreen mode */
    fullscreen?: boolean
    /** The IDs of the items to play, used when items are not passed directly */
    ids?: string[]
    /** Whether this is the first item in the play queue */
    isFirstItem?: boolean
    /** Build a play queue from the current library view before starting playback */
    libraryPlayback?: LibraryPlaybackOptions
    /** The list of items in the play queue */
    items?: BaseItemDto[] | null
    /** The media source ID to play for the current item */
    mediaSourceId?: string
    /** Additional legacy-shaped item query parameters, see toItemsRequest */
    queryOptions?: Record<string, unknown>
    /** The ID of the server the items belong to */
    serverId?: string
    /** Whether to shuffle the play queue */
    shuffle?: boolean
    /** The index of the item to start playing from */
    startIndex?: number
    /** The position to start playing from */
    startPositionTicks?: number
    /** The index of the subtitle stream to play */
    subtitleStreamIndex?: number
}
