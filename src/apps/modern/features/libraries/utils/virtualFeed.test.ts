import { describe, expect, it } from 'vitest';

import { CardShape } from 'components/cardbuilder/utils/shape';

import {
    getVirtualFeedAnchor,
    getVirtualFeedColumns,
    getVirtualFeedLayout,
    getVirtualFeedPageStartIndex,
    getVirtualFeedPagesForRange,
    getVirtualFeedRowRange,
    getVirtualFeedScrollOffsetForIndex
} from './virtualFeed';

describe('virtualFeed', () => {
    describe('getVirtualFeedLayout', () => {
        it('computes total rows and height for a uniform grid', () => {
            const layout = getVirtualFeedLayout(583, 6, 350);

            expect(layout.totalRows).toBe(98);
            expect(layout.totalHeight).toBe(98 * 350);
        });

        it('handles an empty library and protects against zero columns', () => {
            expect(getVirtualFeedLayout(0, 0, 0)).toEqual({
                total: 0,
                columns: 1,
                rowHeight: 0,
                totalRows: 0,
                totalHeight: 0
            });
        });

        it('keeps a partial last row out of the height', () => {
            const layout = getVirtualFeedLayout(7, 3, 100);

            expect(layout.totalRows).toBe(3);
            expect(layout.totalHeight).toBe(300);
        });
    });

    describe('getVirtualFeedRowRange', () => {
        const layout = getVirtualFeedLayout(583, 6, 350);

        it('renders the first visible rows plus overscan', () => {
            const range = getVirtualFeedRowRange(0, 700, layout, 3);

            expect(range.firstVisibleRow).toBe(0);
            expect(range.lastVisibleRow).toBe(1);
            expect(range.startRow).toBe(0);
            expect(range.endRow).toBe(4);
            expect(range.startIndex).toBe(0);
            expect(range.endIndex).toBe(30);
        });

        it('moves the window with the scroll offset', () => {
            const range = getVirtualFeedRowRange(3500, 700, layout, 3);

            expect(range.firstVisibleRow).toBe(10);
            expect(range.lastVisibleRow).toBe(11);
            expect(range.startRow).toBe(7);
            expect(range.endRow).toBe(14);
            expect(range.startIndex).toBe(42);
            expect(range.endIndex).toBe(90);
        });

        it('clamps the window at the bottom of the library', () => {
            const range = getVirtualFeedRowRange(1_000_000, 700, layout, 3);

            expect(range.firstVisibleRow).toBe(97);
            expect(range.lastVisibleRow).toBe(97);
            expect(range.startRow).toBe(94);
            expect(range.endRow).toBe(97);
            expect(range.startIndex).toBe(564);
            expect(range.endIndex).toBe(583);
        });

        it('returns an empty range for an empty layout', () => {
            const empty = getVirtualFeedLayout(0, 6, 350);

            expect(getVirtualFeedRowRange(0, 700, empty).endRow).toBe(-1);
            expect(getVirtualFeedRowRange(0, 700, empty).endIndex).toBe(0);
        });
    });

    describe('anchoring', () => {
        const layout = getVirtualFeedLayout(583, 6, 350);

        it('captures the first visible item and the pixel offset into its row', () => {
            expect(getVirtualFeedAnchor(3500 + 120, layout)).toEqual({
                index: 60,
                rowOffset: 120
            });
        });

        it('restores an item to the top of its new row', () => {
            const narrowLayout = getVirtualFeedLayout(583, 4, 420);

            expect(getVirtualFeedScrollOffsetForIndex(60, narrowLayout)).toBe(15 * 420);
        });

        it('clamps the target to the end of the library', () => {
            expect(getVirtualFeedScrollOffsetForIndex(99999, layout)).toBe(97 * 350);
            expect(getVirtualFeedScrollOffsetForIndex(-5, layout)).toBe(0);
        });
    });

    describe('getVirtualFeedPageStartIndex', () => {
        const layout = getVirtualFeedLayout(583, 6, 350);

        it('reports the first page at the top and the last page at the end', () => {
            expect(getVirtualFeedPageStartIndex(0, layout, 100)).toBe(0);
            expect(getVirtualFeedPageStartIndex(1_000_000, layout, 100)).toBe(500);
        });

        it('maps a row that crosses a page boundary to the page holding the jump target', () => {
            // Row 16 holds items 96-101; a jump to item 100 lands on this row.
            expect(getVirtualFeedPageStartIndex(16 * 350, layout, 100)).toBe(100);
            expect(getVirtualFeedPageStartIndex(33 * 350, layout, 100)).toBe(200);
        });

        it('works for other column counts and ignores fractional scroll rounding', () => {
            const wide = getVirtualFeedLayout(1119, 7, 420);
            expect(getVirtualFeedPageStartIndex(14 * 420 - 2, wide, 100)).toBe(100);
            const narrow = getVirtualFeedLayout(1119, 5, 300);
            expect(getVirtualFeedPageStartIndex(20 * 300, narrow, 100)).toBe(100);
        });

        it('uses the current library page size', () => {
            expect(getVirtualFeedPageStartIndex(16 * 350, layout, 50)).toBe(100);
            expect(getVirtualFeedPageStartIndex(16 * 350, layout, 200)).toBe(0);
        });
    });

    describe('getVirtualFeedPagesForRange', () => {
        it('always requests page zero and prefetches the next page', () => {
            expect(getVirtualFeedPagesForRange(0, 36, 583, 100, 1)).toEqual([0, 1]);
        });

        it('includes the page before and after a middle range', () => {
            expect(getVirtualFeedPagesForRange(350, 420, 583, 100, 1)).toEqual([0, 2, 3, 4, 5]);
        });

        it('does not request pages past the end of the library', () => {
            expect(getVirtualFeedPagesForRange(560, 583, 583, 100, 1)).toEqual([0, 4, 5]);
        });

        it('can prefetch around a jump without loading every page in between', () => {
            expect(getVirtualFeedPagesForRange(5000, 5060, 11051, 100, 1)).toEqual([0, 49, 50, 51]);
        });
    });

    describe('getVirtualFeedColumns', () => {
        it('matches the existing poster breakpoints', () => {
            expect(getVirtualFeedColumns(CardShape.Portrait, 500, false, false)).toBe(3);
            expect(getVirtualFeedColumns(CardShape.Portrait, 800, false, false)).toBe(5);
            expect(getVirtualFeedColumns(CardShape.Portrait, 1600, false, false)).toBe(8);
        });

        it('uses backdrop breakpoints when a library is wide', () => {
            expect(getVirtualFeedColumns(CardShape.Backdrop, 600, false, false)).toBe(2);
            expect(getVirtualFeedColumns(CardShape.Backdrop, 1300, false, false)).toBe(4);
            expect(getVirtualFeedColumns(CardShape.Backdrop, 2600, false, false)).toBe(6);
        });
    });
});
