import { ThemeProvider, createTheme } from '@mui/material/styles';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React, { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';

import type { LibraryViewSettings } from 'types/library';

import Pagination from './Pagination';

const theme = createTheme();

vi.mock('lib/globalize', () => ({
    default: {
        translate: (key: string) => `translated:${key}`
    }
}));

interface PaginationHarnessProps {
    readonly pageSize?: number
    readonly total?: number
}

function PaginationHarness({ pageSize = 100, total = 577 }: PaginationHarnessProps) {
    const [settings, setSettings] = useState<LibraryViewSettings>({
        StartIndex: 0,
        SortBy: [],
        SortOrder: undefined as never,
        CardLayout: false,
        ImageType: undefined as never,
        ViewMode: undefined as never,
        ShowTitle: true
    });

    return (
        <>
            <Pagination
                setLibraryViewSettings={setSettings}
                index={settings.StartIndex}
                pageSize={pageSize}
                total={total}
            />
            <output aria-label='start index'>{settings.StartIndex}</output>
        </>
    );
}

function setup(props?: React.ComponentProps<typeof PaginationHarness>) {
    const user = userEvent.setup();
    window.scrollTo = vi.fn();
    render(
        <ThemeProvider theme={theme}>
            <PaginationHarness {...props} />
        </ThemeProvider>
    );
    const input = screen.getByRole('textbox', { name: 'translated:GoToPage' });
    const startIndex = screen.getByRole('status', { name: 'start index' });

    return { input, startIndex, user };
}

describe('Pagination', () => {
    it('shows the current page and total pages', () => {
        const { input } = setup();

        expect(input).toHaveValue('1');
        expect(screen.getByText('/ 6')).toBeVisible();
    });

    it('navigates to a typed page on Enter', async () => {
        const { input, startIndex, user } = setup();

        await user.clear(input);
        await user.type(input, '4{Enter}');

        expect(startIndex).toHaveTextContent('300');
        expect(input).toHaveValue('4');
    });

    it('navigates to a typed page on blur', async () => {
        const { input, startIndex, user } = setup();

        await user.clear(input);
        await user.type(input, '3');
        await user.tab();

        expect(startIndex).toHaveTextContent('200');
        expect(input).toHaveValue('3');
    });

    it('clamps typed pages to the available range', async () => {
        const { input, startIndex, user } = setup();

        await user.clear(input);
        await user.type(input, '99{Enter}');

        expect(startIndex).toHaveTextContent('500');
        expect(input).toHaveValue('6');

        await user.clear(input);
        await user.type(input, '0{Enter}');

        expect(startIndex).toHaveTextContent('0');
        expect(input).toHaveValue('1');
    });

    it('restores the current page when Escape is pressed', async () => {
        const { input, startIndex, user } = setup();

        await user.clear(input);
        await user.type(input, '5{Escape}');

        expect(startIndex).toHaveTextContent('0');
        expect(input).toHaveValue('1');
    });

    it('steps pages with the up and down arrow keys', async () => {
        const { input, startIndex, user } = setup();

        await user.click(input);
        await user.keyboard('{ArrowUp}');

        expect(startIndex).toHaveTextContent('100');
        expect(input).toHaveValue('2');

        await user.keyboard('{ArrowDown}');

        expect(startIndex).toHaveTextContent('0');
        expect(input).toHaveValue('1');
    });

    it('navigates with the previous and next buttons', async () => {
        const { input, startIndex, user } = setup();

        await user.click(screen.getByTitle('translated:Next'));

        expect(startIndex).toHaveTextContent('100');
        expect(input).toHaveValue('2');

        await user.click(screen.getByTitle('translated:Previous'));

        expect(startIndex).toHaveTextContent('0');
        expect(input).toHaveValue('1');
    });
});
