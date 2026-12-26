import type { BaseItemDto } from '@jellyfin/sdk/lib/generated-client/models/base-item-dto';

import type { LibraryPlaybackOptions } from 'types/playOptions';

interface ActiveLibraryPlayback {
    libraryId: string
    viewType: string
    settingsKey: string
    itemIds: string[]
    currentItemId: string | null
    currentIndex: number | null
}

export interface LibraryPlaybackReturn {
    itemId: string
    index: number
}

let activeLibraryPlayback: ActiveLibraryPlayback | null = null;

/**
 * Remembers the library view a playback queue was built from so the library can
 * be returned to the item that was last playing.
 */
export const rememberLibraryPlayback = (
    options: LibraryPlaybackOptions | undefined,
    items: BaseItemDto[],
    firstItemId: string,
    baseIndex = 0
) => {
    if (
        !options?.libraryId
        || !options.viewType
        || !options.settingsKey
        || !items?.length
    ) {
        return;
    }

    const itemIds = items.map(item => item.Id).filter((id): id is string => Boolean(id));
    const firstIndex = itemIds.indexOf(firstItemId);
    if (firstIndex < 0) {
        return;
    }

    activeLibraryPlayback = {
        libraryId: options.libraryId,
        viewType: options.viewType,
        settingsKey: options.settingsKey,
        itemIds,
        currentItemId: firstItemId,
        currentIndex: baseIndex + firstIndex
    };
};

/**
 * Follows the item that is actually playing, whatever navigation (next,
 * previous, queue selection) led to it.
 */
export const noteLibraryPlaybackItem = (itemId: string | null | undefined, index?: number) => {
    if (!activeLibraryPlayback || !itemId) {
        return;
    }

    const itemIndex = typeof index === 'number' && Number.isInteger(index) && index >= 0 ?
        index :
        activeLibraryPlayback.itemIds.indexOf(itemId);
    if (itemIndex < 0) {
        return;
    }

    activeLibraryPlayback.currentItemId = itemId;
    activeLibraryPlayback.currentIndex = itemIndex;
};

/**
 * Takes the pending return target when the matching library view opens. The
 * claim is consumed once so a later render cannot steal focus again.
 */
export const claimLibraryPlaybackReturn = (
    libraryId: string | null | undefined,
    viewType: string | null | undefined,
    settingsKey: string | null | undefined
): LibraryPlaybackReturn | null => {
    const playback = activeLibraryPlayback;
    if (
        !playback
        || !libraryId
        || !viewType
        || !settingsKey
        || playback.libraryId !== libraryId
        || playback.viewType !== viewType
        || playback.settingsKey !== settingsKey
    ) {
        return null;
    }

    if (!playback.currentItemId || playback.currentIndex === null) {
        return null;
    }

    const result = {
        itemId: playback.currentItemId,
        index: playback.currentIndex
    };
    activeLibraryPlayback = null;
    return result;
};

export const getPageStartForIndex = (index: number, pageSize: number | null | undefined) => {
    if (!Number.isFinite(index) || index < 0) {
        return 0;
    }

    if (!pageSize || pageSize <= 0) {
        return 0;
    }

    return Math.floor(index / pageSize) * pageSize;
};

export const resetLibraryPlayback = () => {
    activeLibraryPlayback = null;
};
