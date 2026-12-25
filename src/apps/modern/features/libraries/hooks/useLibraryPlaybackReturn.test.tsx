import type { BaseItemDto } from '@jellyfin/sdk/lib/generated-client/models/base-item-dto';
import { render, waitFor } from '@testing-library/react';
import React, { useRef, useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { LibraryViewSettings } from 'types/library';
import {
    noteLibraryPlaybackItem,
    rememberLibraryPlayback,
    resetLibraryPlayback
} from 'utils/libraryPlayback';

import { useLibraryPlaybackReturn } from './useLibraryPlaybackReturn';

vi.mock('hooks/useUserSettings', () => ({
    useUserSettings: () => ({
        libraryPageSize: 2
    })
}));

const items = [
    { Id: 'a', Name: 'A' },
    { Id: 'b', Name: 'B' },
    { Id: 'c', Name: 'C' },
    { Id: 'd', Name: 'D' },
    { Id: 'e', Name: 'E' }
] as BaseItemDto[];

const initialSettings: LibraryViewSettings = {
    StartIndex: 0,
    SortBy: [],
    SortOrder: undefined as never,
    CardLayout: false,
    ImageType: undefined as never,
    ViewMode: 'grid' as LibraryViewSettings['ViewMode'],
    ShowTitle: true
};

interface HarnessProps {
    onSettingsChange?: (settings: LibraryViewSettings) => void
}

const Harness = ({ onSettingsChange }: HarnessProps) => {
    const [settings, setSettings] = useState(initialSettings);
    const viewRef = useRef<HTMLDivElement>(null);
    const setViewSettings = (action: React.SetStateAction<LibraryViewSettings>) => {
        setSettings((prevState) => {
            const nextState = typeof action === 'function' ? action(prevState) : action;
            onSettingsChange?.(nextState);
            return nextState;
        });
    };
    const pageItems = items.slice(settings.StartIndex, settings.StartIndex + 2);
    const itemsResult = {
        data: { Items: pageItems },
        isPending: false,
        isFetching: false
    } as never;

    useLibraryPlaybackReturn({
        libraryId: 'movies',
        viewType: 'movies',
        settingsKey: 'movies',
        itemsResult,
        viewSettings: settings,
        setViewSettings,
        containerRef: viewRef
    });

    return (
        <div ref={viewRef}>
            <output aria-label='start index'>{settings.StartIndex}</output>
            {pageItems.map(item => (
                <div
                    key={item.Id}
                    className='card'
                    data-id={item.Id}
                />
            ))}
        </div>
    );
};

describe('useLibraryPlaybackReturn', () => {
    beforeEach(() => {
        resetLibraryPlayback();
        Element.prototype.scrollIntoView = vi.fn();
        document.body.focus();
    });

    it('moves to the page of the last played item and focuses its card', async () => {
        rememberLibraryPlayback(
            { query: {}, libraryId: 'movies', viewType: 'movies', settingsKey: 'movies' },
            items,
            'a'
        );
        noteLibraryPlaybackItem('d');

        const { getByRole, container } = render(<Harness />);

        await waitFor(() => {
            expect(getByRole('status', { name: 'start index' })).toHaveTextContent('2');
        });
        const card = container.querySelector('.card[data-id="d"]') as HTMLElement;
        expect(card).toHaveFocus();
        expect(card.scrollIntoView).toHaveBeenCalled();
    });

    it('returns to the previous item when previous navigation is the last action', async () => {
        rememberLibraryPlayback(
            { query: {}, libraryId: 'movies', viewType: 'movies', settingsKey: 'movies' },
            items,
            'e'
        );
        noteLibraryPlaybackItem('b');

        const { getByRole, container } = render(<Harness />);

        await waitFor(() => {
            expect(getByRole('status', { name: 'start index' })).toHaveTextContent('0');
        });
        expect(container.querySelector('.card[data-id="b"]')).toHaveFocus();
    });

    it('does not steal focus when another control is already focused', async () => {
        rememberLibraryPlayback(
            { query: {}, libraryId: 'movies', viewType: 'movies', settingsKey: 'movies' },
            items,
            'a'
        );
        const button = document.createElement('button');
        document.body.appendChild(button);
        button.focus();

        const { getByRole, container } = render(<Harness />);

        await waitFor(() => {
            expect(getByRole('status', { name: 'start index' })).toHaveTextContent('0');
        });
        expect(button).toHaveFocus();
        expect(container.querySelector('.card[data-id="a"]')).not.toHaveFocus();
        button.remove();
    });
});
