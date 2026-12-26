import type { BaseItemDto } from '@jellyfin/sdk/lib/generated-client/models/base-item-dto';
import { beforeEach, describe, expect, it } from 'vitest';

import {
    claimLibraryPlaybackReturn,
    getPageStartForIndex,
    noteLibraryPlaybackItem,
    rememberLibraryPlayback,
    resetLibraryPlayback
} from './libraryPlayback';

const items = [
    { Id: 'first' },
    { Id: 'second' },
    { Id: 'third' }
] as BaseItemDto[];

const options = {
    query: {},
    libraryId: 'movies',
    viewType: 'movies',
    settingsKey: 'movies'
};

describe('libraryPlayback', () => {
    beforeEach(() => {
        resetLibraryPlayback();
    });

    it('remembers the library context and claims it for the matching view', () => {
        rememberLibraryPlayback(options, items, 'second');

        const target = claimLibraryPlaybackReturn('movies', 'movies', 'movies');

        expect(target).toEqual({
            itemId: 'second',
            index: 1
        });
        expect(claimLibraryPlaybackReturn('movies', 'movies', 'movies')).toBeNull();
    });

    it('follows next and previous navigation to the item actually playing', () => {
        rememberLibraryPlayback(options, items, 'first');
        noteLibraryPlaybackItem('third');
        noteLibraryPlaybackItem('second');

        expect(claimLibraryPlaybackReturn('movies', 'movies', 'movies')).toEqual({
            itemId: 'second',
            index: 1
        });
    });

    it('ignores items that are not part of the library queue', () => {
        rememberLibraryPlayback(options, items, 'first');
        noteLibraryPlaybackItem('an-intro-or-extra');

        expect(claimLibraryPlaybackReturn('movies', 'movies', 'movies')).toEqual({
            itemId: 'first',
            index: 0
        });
    });

    it('does not claim the return for another library, view or settings key', () => {
        rememberLibraryPlayback(options, items, 'second');

        expect(claimLibraryPlaybackReturn('musicvideos', 'movies', 'movies')).toBeNull();
        expect(claimLibraryPlaybackReturn('movies', 'musicvideos', 'movies')).toBeNull();
        expect(claimLibraryPlaybackReturn('movies', 'movies', 'other')).toBeNull();
        expect(claimLibraryPlaybackReturn('movies', 'movies', 'movies')?.itemId).toBe('second');
    });

    it('requires the library view metadata to track a return', () => {
        rememberLibraryPlayback({ query: {} }, items, 'first');
        rememberLibraryPlayback({ ...options, libraryId: undefined }, items, 'first');
        rememberLibraryPlayback(options, items, 'missing');

        expect(claimLibraryPlaybackReturn('movies', 'movies', 'movies')).toBeNull();
    });

    it('tracks a windowed library queue by absolute index', () => {
        const window = [
            { Id: 'before' },
            { Id: 'current' },
            { Id: 'after' }
        ] as BaseItemDto[];
        rememberLibraryPlayback(options, window, 'current', 49);

        expect(claimLibraryPlaybackReturn('movies', 'movies', 'movies')).toEqual({
            itemId: 'current',
            index: 50
        });

        rememberLibraryPlayback(options, window, 'current', 49);
        noteLibraryPlaybackItem('after', 51);
        expect(claimLibraryPlaybackReturn('movies', 'movies', 'movies')).toEqual({
            itemId: 'after',
            index: 51
        });

        rememberLibraryPlayback(options, window, 'current', 49);
        noteLibraryPlaybackItem('not-in-window', 100);
        expect(claimLibraryPlaybackReturn('movies', 'movies', 'movies')).toEqual({
            itemId: 'not-in-window',
            index: 100
        });
    });

    it('computes the page start containing the target index', () => {
        expect(getPageStartForIndex(0, 100)).toBe(0);
        expect(getPageStartForIndex(250, 100)).toBe(200);
        expect(getPageStartForIndex(250, 0)).toBe(0);
        expect(getPageStartForIndex(-1, 100)).toBe(0);
    });
});
