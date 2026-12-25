import { BaseItemKind } from '@jellyfin/sdk/lib/generated-client/models/base-item-kind';
import { ImageType } from '@jellyfin/sdk/lib/generated-client/models/image-type';
import { ItemFilter } from '@jellyfin/sdk/lib/generated-client/models/item-filter';
import { ItemSortBy } from '@jellyfin/sdk/lib/generated-client/models/item-sort-by';
import { SortOrder } from '@jellyfin/sdk/lib/generated-client/models/sort-order';
import { describe, expect, it, vi } from 'vitest';

vi.mock('components/layoutManager', () => ({
    default: { tv: false }
}));
vi.mock('scripts/settings/userSettings', () => ({
    libraryPageSize: () => undefined
}));

import { LibraryTab } from 'types/libraryTab';
import type { LibraryViewSettings } from 'types/library';

import { getLibraryPlaybackQuery, hasPlayableLibraryVideo } from './items';

const settings: LibraryViewSettings = {
    SortBy: [ItemSortBy.SortName],
    SortOrder: SortOrder.Ascending,
    StartIndex: 100,
    CardLayout: false,
    ImageType: ImageType.Primary,
    ViewMode: 'grid' as LibraryViewSettings['ViewMode'],
    ShowTitle: true
};

describe('hasPlayableLibraryVideo', () => {
    it('matches movie, music video and video item types', () => {
        expect(hasPlayableLibraryVideo([BaseItemKind.Movie])).toBe(true);
        expect(hasPlayableLibraryVideo([BaseItemKind.MusicVideo])).toBe(true);
        expect(hasPlayableLibraryVideo([BaseItemKind.Video])).toBe(true);
        expect(hasPlayableLibraryVideo([BaseItemKind.Episode])).toBe(false);
        expect(hasPlayableLibraryVideo()).toBe(false);
    });
});

describe('getLibraryPlaybackQuery', () => {
    it('builds a recursive library query sorted like the current view', () => {
        const query = getLibraryPlaybackQuery(
            LibraryTab.MusicVideos,
            'library-id',
            [BaseItemKind.MusicVideo],
            {
                ...settings,
                SortBy: [ItemSortBy.PremiereDate],
                SortOrder: SortOrder.Descending
            }
        );

        expect(query).toMatchObject({
            parentId: 'library-id',
            recursive: true,
            includeItemTypes: [BaseItemKind.MusicVideo],
            sortBy: [ItemSortBy.PremiereDate],
            sortOrder: [SortOrder.Descending],
            filters: [ItemFilter.IsNotFolder]
        });
        expect(query).not.toHaveProperty('startIndex');
        expect(query).not.toHaveProperty('limit');
    });

    it('merges the folder filter with the active status filters', () => {
        const query = getLibraryPlaybackQuery(
            LibraryTab.Movies,
            'library-id',
            [BaseItemKind.Movie],
            {
                ...settings,
                Filters: {
                    Status: [ItemFilter.IsUnplayed]
                }
            }
        );

        expect(query?.filters).toEqual([ItemFilter.IsUnplayed, ItemFilter.IsNotFolder]);
    });

    it('does not duplicate the folder filter', () => {
        const query = getLibraryPlaybackQuery(
            LibraryTab.Movies,
            'library-id',
            [BaseItemKind.Movie],
            {
                ...settings,
                Filters: {
                    Status: [ItemFilter.IsNotFolder]
                }
            }
        );

        expect(query?.filters).toEqual([ItemFilter.IsNotFolder]);
    });

    it('marks favorite views as favorites only', () => {
        expect(getLibraryPlaybackQuery(
            LibraryTab.Favorites,
            'library-id',
            [BaseItemKind.Movie],
            settings
        )?.isFavorite).toBe(true);
        expect(getLibraryPlaybackQuery(
            LibraryTab.Movies,
            'library-id',
            [BaseItemKind.Movie],
            settings
        )?.isFavorite).toBeUndefined();
    });

    it('does not recurse in folder views', () => {
        const query = getLibraryPlaybackQuery(
            LibraryTab.Folders,
            'library-id',
            [BaseItemKind.Video],
            settings
        );

        expect(query?.recursive).toBe(false);
    });

    it('returns undefined without a parent or playable item type', () => {
        expect(getLibraryPlaybackQuery(LibraryTab.Movies, undefined, [BaseItemKind.Movie], settings)).toBeUndefined();
        expect(getLibraryPlaybackQuery(LibraryTab.Series, 'library-id', [BaseItemKind.Series], settings)).toBeUndefined();
        expect(getLibraryPlaybackQuery(LibraryTab.Movies, 'library-id', [], settings)).toBeUndefined();
    });
});
