import { describe, expect, it } from 'vitest';

import PlayQueueManager from './playqueuemanager';

const item = (Id: string): { Id: string, PlaylistItemId?: string } => ({ Id });

describe('PlayQueueManager.replaceWindow', () => {
    it('keeps only the previous, current and next items around the current item', () => {
        const manager = new PlayQueueManager();
        const previous = item('previous');
        const current = item('current');
        const next = item('next');
        manager.setPlaylist([previous, current, next]);
        manager.setPlaylistState(current.PlaylistItemId);

        const replaced = manager.replaceWindow(
            [item('before'), item('current'), item('after')],
            'current'
        );

        expect(replaced).toBe(current);
        expect(manager.getPlaylist().map(entry => entry.Id)).toEqual(['before', 'current', 'after']);
        expect(manager.getCurrentItem()).toBe(current);
        expect(manager.getCurrentPlaylistIndex()).toBe(1);
    });

    it('keeps the first and last item windows without inventing a neighbor', () => {
        const manager = new PlayQueueManager();
        const first = item('first');
        manager.setPlaylist([first, item('second')]);
        manager.setPlaylistState(first.PlaylistItemId);

        manager.replaceWindow([first, item('second')], 'first');

        expect(manager.getPlaylist().map(entry => entry.Id)).toEqual(['first', 'second']);
        expect(manager.getCurrentPlaylistIndex()).toBe(0);
    });

    it('does nothing when the current item is missing from the window', () => {
        const manager = new PlayQueueManager();
        const current = item('current');
        manager.setPlaylist([current]);
        manager.setPlaylistState(current.PlaylistItemId);

        expect(manager.replaceWindow([item('other')], 'current')).toBeNull();
        expect(manager.getPlaylist()).toEqual([current]);
    });
});
