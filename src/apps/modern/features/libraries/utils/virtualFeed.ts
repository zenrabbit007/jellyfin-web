import { getPostersPerRow } from 'components/cardbuilder/utils/builder';
import { CardShape } from 'components/cardbuilder/utils/shape';

export const VIRTUAL_FEED_PAGE_SIZE = 100;
export const VIRTUAL_FEED_OVERSCAN_ROWS = 3;
export const VIRTUAL_FEED_PREFETCH_PAGES = 1;

export interface VirtualFeedLayout {
    total: number;
    columns: number;
    rowHeight: number;
    totalRows: number;
    totalHeight: number;
}

export interface VirtualFeedRowRange {
    firstVisibleRow: number;
    lastVisibleRow: number;
    startRow: number;
    endRow: number;
    startIndex: number;
    endIndex: number;
}

export const getVirtualFeedColumns = (
    shape: CardShape | string | undefined,
    windowWidth: number,
    isLandscape: boolean,
    isTv: boolean
): number => {
    const columns = Math.round(getPostersPerRow(
        shape || CardShape.Portrait,
        windowWidth,
        isLandscape,
        isTv
    ));

    return Math.max(1, columns || 1);
};

export const getVirtualFeedLayout = (
    total: number,
    columns: number,
    rowHeight: number
): VirtualFeedLayout => {
    const safeTotal = Math.max(0, total);
    const safeColumns = Math.max(1, columns);
    const safeRowHeight = Math.max(0, rowHeight);
    const totalRows = Math.ceil(safeTotal / safeColumns);

    return {
        total: safeTotal,
        columns: safeColumns,
        rowHeight: safeRowHeight,
        totalRows,
        totalHeight: totalRows * safeRowHeight
    };
};

export const getVirtualFeedRowRange = (
    scrollOffset: number,
    viewportHeight: number,
    layout: VirtualFeedLayout,
    overscanRows = VIRTUAL_FEED_OVERSCAN_ROWS
): VirtualFeedRowRange => {
    const { columns, rowHeight, totalRows } = layout;
    if (!totalRows || rowHeight <= 0) {
        return {
            firstVisibleRow: 0,
            lastVisibleRow: -1,
            startRow: 0,
            endRow: -1,
            startIndex: 0,
            endIndex: 0
        };
    }

    const clampedOffset = Math.max(0, scrollOffset);
    const firstVisibleRow = Math.min(
        totalRows - 1,
        Math.max(0, Math.floor(clampedOffset / rowHeight))
    );
    const lastVisibleRow = Math.min(
        totalRows - 1,
        Math.max(firstVisibleRow, Math.ceil((clampedOffset + Math.max(1, viewportHeight)) / rowHeight) - 1)
    );
    const startRow = Math.max(0, firstVisibleRow - overscanRows);
    const endRow = Math.min(totalRows - 1, lastVisibleRow + overscanRows);

    return {
        firstVisibleRow,
        lastVisibleRow,
        startRow,
        endRow,
        startIndex: Math.min(layout.total, startRow * columns),
        endIndex: Math.min(layout.total, (endRow + 1) * columns)
    };
};

export const getVirtualFeedAnchor = (
    scrollOffset: number,
    layout: VirtualFeedLayout
): { index: number; rowOffset: number } => {
    const { columns, rowHeight, total } = layout;
    if (!total || columns <= 0 || rowHeight <= 0) {
        return {
            index: 0,
            rowOffset: 0
        };
    }

    const row = Math.max(0, Math.floor(Math.max(0, scrollOffset) / rowHeight));
    const rowOffset = Math.max(0, scrollOffset - row * rowHeight);
    const index = Math.min(total - 1, row * columns);

    return {
        index,
        rowOffset
    };
};

export const getVirtualFeedScrollOffsetForIndex = (
    index: number,
    layout: VirtualFeedLayout
): number => {
    const { columns, rowHeight, total } = layout;
    if (!total || rowHeight <= 0) {
        return 0;
    }

    const clampedIndex = Math.min(Math.max(0, index), Math.max(0, total - 1));
    const row = Math.floor(clampedIndex / Math.max(1, columns));
    return row * rowHeight;
};

export const getVirtualFeedPageStartIndex = (
    scrollOffset: number,
    layout: VirtualFeedLayout,
    pageSize: number
): number => {
    const { columns, rowHeight, totalRows, total } = layout;
    if (!total || columns <= 0 || rowHeight <= 0 || totalRows <= 0 || pageSize <= 0) {
        return 0;
    }

    // A row can span a page boundary. Use the last item in the top visible
    // row as the page anchor: a jump to a page start lands in a row that
    // contains that start index, and the row's last item stays on that page.
    const firstVisibleRow = Math.min(
        totalRows - 1,
        Math.max(0, Math.floor(Math.max(0, scrollOffset) / rowHeight + 0.02))
    );
    const anchorIndex = Math.min(total - 1, firstVisibleRow * columns + columns - 1);
    return Math.floor(anchorIndex / pageSize) * pageSize;
};

export const getVirtualFeedPagesForRange = (
    startIndex: number,
    endIndex: number,
    total: number,
    pageSize = VIRTUAL_FEED_PAGE_SIZE,
    prefetchPages = VIRTUAL_FEED_PREFETCH_PAGES
): number[] => {
    const safePageSize = Math.max(1, pageSize);
    const safeStart = Math.max(0, Math.min(startIndex, Math.max(0, endIndex - 1)));
    const safeEnd = Math.max(safeStart + 1, endIndex);
    const maxPage = total > 0 ? Math.max(0, Math.ceil(total / safePageSize) - 1) : undefined;
    const firstPage = Math.max(0, Math.floor(safeStart / safePageSize) - prefetchPages);
    let lastPage = Math.floor((safeEnd - 1) / safePageSize) + prefetchPages;

    if (maxPage !== undefined) {
        lastPage = Math.min(maxPage, lastPage);
    }

    const pages = new Set<number>([0]);
    for (let page = firstPage; page <= lastPage; page++) {
        if (page <= (maxPage ?? page)) {
            pages.add(page);
        }
    }

    return Array.from(pages).sort((a, b) => a - b);
};
