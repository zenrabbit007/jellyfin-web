import React, {
    type FC,
    useCallback,
    useEffect,
    useLayoutEffect,
    useMemo,
    useRef,
    useState
} from 'react';
import classNames from 'classnames';
import ResizeObserver from 'resize-observer-polyfill';

import Card from 'components/cardbuilder/Card/Card';
import { setCardData } from 'components/cardbuilder/cardBuilder';
import layoutManager from 'components/layoutManager';

import type { ItemsFeedController } from '../hooks/api/useItemsFeed';
import {
    getVirtualFeedAnchor,
    getVirtualFeedColumns,
    getVirtualFeedLayout,
    getVirtualFeedPageStartIndex,
    getVirtualFeedRowRange,
    getVirtualFeedScrollOffsetForIndex,
    type VirtualFeedLayout
} from '../utils/virtualFeed';
import type { CardOptions } from 'types/cardOptions';
import type { ItemDto } from 'types/base/models/item-dto';

import './VirtualItemsGrid.scss';

const WINDOW_SHIFT_MARGIN = 1;
const ROW_HEIGHT_EPSILON = 0.25;
const MemoizedCard = React.memo(Card);

interface RenderedRowWindow {
    startRow: number;
    endRow: number;
}

interface VirtualItemsGridProps {
    feed: ItemsFeedController;
    cardOptions: CardOptions;
    scrollToIndex?: number;
    pageSize: number;
    onPageChange?: (pageStartIndex: number) => void;
}

interface WindowMetrics {
    width: number;
    height: number;
}

const getWindowMetrics = (): WindowMetrics => ({
    width: typeof window === 'undefined' ? 0 : window.innerWidth,
    height: typeof window === 'undefined' ? 0 : window.innerHeight
});

const VirtualItemsGrid: FC<VirtualItemsGridProps> = ({
    feed,
    cardOptions,
    scrollToIndex,
    pageSize,
    onPageChange
}) => {
    const rootRef = useRef<HTMLDivElement | null>(null);
    const gridRef = useRef<HTMLDivElement | null>(null);
    const probeRef = useRef<HTMLDivElement | null>(null);
    const frameRef = useRef(0);
    const [containerWidth, setContainerWidth] = useState(0);
    const [metrics, setMetrics] = useState<WindowMetrics>(getWindowMetrics);
    const [rowHeight, setRowHeight] = useState(0);
    const [rowWindow, setRowWindow] = useState<RenderedRowWindow>({
        startRow: 0,
        endRow: -1
    });
    const layoutRef = useRef<VirtualFeedLayout | null>(null);
    const rowWindowRef = useRef<RenderedRowWindow>(rowWindow);
    const previousLayoutRef = useRef<VirtualFeedLayout | null>(null);
    const pendingScrollIndexRef = useRef<number | null>(null);
    const lastScrollToIndexRef = useRef<number | undefined>(undefined);
    const lastReportedPageStartRef = useRef<number | null>(null);
    const restoringAnchorRef = useRef(false);
    const pageSizeRef = useRef(pageSize);
    const onPageChangeRef = useRef(onPageChange);

    rowWindowRef.current = rowWindow;
    pageSizeRef.current = pageSize;
    onPageChangeRef.current = onPageChange;

    const sampleItemsRef = useRef<ItemDto[]>([]);
    const sampleItems = useMemo(() => {
        if (!feed.items.length) {
            return sampleItemsRef.current;
        }
        if (!sampleItemsRef.current.length || sampleItemsRef.current[0]?.Id !== feed.items[0]?.Id) {
            sampleItemsRef.current = feed.items.slice(0, feed.pageSize);
        }
        return sampleItemsRef.current;
    }, [ feed.items, feed.pageSize ]);
    const firstItem = feed.items[0];

    // Resolve the card shape (portrait/backdrop/square/banner) from the same
    // items the normal grid would use before measuring anything.
    const shapedCardOptions = useMemo(() => {
        const options = { ...cardOptions };
        if (sampleItems.length) {
            setCardData(sampleItems, options);
        }
        return options;
    }, [ cardOptions, sampleItems ]);

    const columns = useMemo(
        () => getVirtualFeedColumns(
            shapedCardOptions.shape,
            metrics.width,
            metrics.width > metrics.height * 1.3,
            layoutManager.tv
        ),
        [ shapedCardOptions.shape, metrics ]
    );

    const resolvedCardOptions = useMemo<CardOptions>(() => ({
        ...shapedCardOptions,
        width: Math.max(80, Math.round((containerWidth || 800) / columns))
    }), [ shapedCardOptions, containerWidth, columns ]);

    const layout = useMemo(
        () => getVirtualFeedLayout(feed.total, columns, rowHeight),
        [ feed.total, columns, rowHeight ]
    );
    layoutRef.current = layout;

    // Measure the natural height of a single card in a hidden probe with the
    // exact column width. The real grid then uses that as a fixed row height.
    useLayoutEffect(() => {
        const probe = probeRef.current;
        if (!probe) {
            return;
        }

        const measure = () => {
            const card = probe.querySelector('.card');
            if (!card) {
                return;
            }
            const height = card.getBoundingClientRect().height;
            if (height > 0) {
                setRowHeight(prev => Math.abs(prev - height) < ROW_HEIGHT_EPSILON ? prev : height);
            }
        };

        measure();
        const observer = new ResizeObserver(measure);
        observer.observe(probe);
        return () => observer.disconnect();
    }, [ columns, resolvedCardOptions ]);

    // Track the grid width without reading layout on scroll.
    useLayoutEffect(() => {
        const root = rootRef.current;
        if (!root) {
            return;
        }

        const updateWidth = () => {
            const nextWidth = Math.max(0, root.clientWidth);
            setContainerWidth(prev => Math.abs(prev - nextWidth) < 0.5 ? prev : nextWidth);
        };

        updateWidth();
        const observer = new ResizeObserver(updateWidth);
        observer.observe(root);
        return () => observer.disconnect();
    }, []);

    useEffect(() => {
        let frame = 0;
        const updateMetrics = () => {
            frame = 0;
            const next = getWindowMetrics();
            setMetrics(prev => (
                prev.width === next.width && prev.height === next.height ? prev : next
            ));
        };
        const onResize = () => {
            if (!frame) {
                frame = window.requestAnimationFrame(updateMetrics);
            }
        };

        window.addEventListener('resize', onResize, { passive: true });
        return () => {
            window.removeEventListener('resize', onResize);
            if (frame) {
                window.cancelAnimationFrame(frame);
            }
        };
    }, []);

    const updateWindow = useCallback(() => {
        const currentLayout = layoutRef.current;
        const root = rootRef.current;
        if (!root || !currentLayout || currentLayout.rowHeight <= 0 || currentLayout.totalRows <= 0) {
            return;
        }

        const rootTop = root.getBoundingClientRect().top;
        const scrollOffset = Math.max(0, -rootTop);
        const range = getVirtualFeedRowRange(
            scrollOffset,
            Math.max(1, window.innerHeight),
            currentLayout
        );
        if (range.endRow < range.startRow) {
            return;
        }

        const pageStart = getVirtualFeedPageStartIndex(
            scrollOffset,
            currentLayout,
            pageSizeRef.current
        );
        if (lastReportedPageStartRef.current !== pageStart) {
            lastReportedPageStartRef.current = pageStart;
            onPageChangeRef.current?.(pageStart);
        }

        setRowWindow((previous) => {
            const previousValid = previous.endRow >= previous.startRow;
            const outside = !previousValid
                || range.firstVisibleRow < previous.startRow
                || range.lastVisibleRow > previous.endRow;
            const nearEdge = previousValid && (
                range.firstVisibleRow <= previous.startRow + WINDOW_SHIFT_MARGIN
                || range.lastVisibleRow >= previous.endRow - WINDOW_SHIFT_MARGIN
            );
            if (!outside && !nearEdge) {
                return previous;
            }

            const next = {
                startRow: range.startRow,
                endRow: range.endRow
            };
            return next.startRow === previous.startRow && next.endRow === previous.endRow ?
                previous :
                next;
        });
    }, []);

    const scheduleWindowUpdate = useCallback(() => {
        if (frameRef.current) {
            return;
        }
        frameRef.current = window.requestAnimationFrame(() => {
            frameRef.current = 0;
            updateWindow();
        });
    }, [ updateWindow ]);

    useEffect(() => {
        window.addEventListener('scroll', scheduleWindowUpdate, { passive: true });
        return () => {
            window.removeEventListener('scroll', scheduleWindowUpdate);
            if (frameRef.current) {
                window.cancelAnimationFrame(frameRef.current);
                frameRef.current = 0;
            }
        };
    }, [ scheduleWindowUpdate ]);

    // Restore the reader's position when the number of columns or the row
    // height changes (window resize, orientation change, font loading).
    useLayoutEffect(() => {
        const previous = previousLayoutRef.current;
        const root = rootRef.current;
        previousLayoutRef.current = layout;
        if (!root || !previous || layout.rowHeight <= 0 || previous.rowHeight <= 0) {
            return;
        }
        if (previous.columns === layout.columns
            && Math.abs(previous.rowHeight - layout.rowHeight) < ROW_HEIGHT_EPSILON) {
            return;
        }
        if (restoringAnchorRef.current || pendingScrollIndexRef.current !== null) {
            return;
        }

        restoringAnchorRef.current = true;
        const rootTop = root.getBoundingClientRect().top;
        const documentTop = rootTop + window.scrollY;
        const oldScrollOffset = Math.max(0, -rootTop);
        const anchor = getVirtualFeedAnchor(oldScrollOffset, previous);
        const nextOffset = getVirtualFeedScrollOffsetForIndex(anchor.index, layout)
            + Math.min(anchor.rowOffset, Math.max(0, layout.rowHeight - 1));
        window.scrollTo(0, documentTop + Math.max(0, nextOffset));
        restoringAnchorRef.current = false;
    }, [ layout ]);

    // Scroll to an index requested by the page navigator (or a remembered
    // start index) once the grid has its real height.
    useLayoutEffect(() => {
        if (scrollToIndex === undefined) {
            return;
        }
        if (lastScrollToIndexRef.current !== scrollToIndex) {
            const reportedPageStart = lastReportedPageStartRef.current;
            lastScrollToIndexRef.current = scrollToIndex;
            if (reportedPageStart !== scrollToIndex) {
                pendingScrollIndexRef.current = scrollToIndex;
            }
        }
        if (pendingScrollIndexRef.current === null
            || layout.rowHeight <= 0
            || layout.totalRows <= 0) {
            return;
        }

        const root = rootRef.current;
        if (!root) {
            return;
        }

        const targetIndex = pendingScrollIndexRef.current;
        pendingScrollIndexRef.current = null;
        const documentTop = root.getBoundingClientRect().top + window.scrollY;
        const offset = getVirtualFeedScrollOffsetForIndex(targetIndex, layout);
        const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
        window.scrollTo(0, Math.min(maxScroll, documentTop + Math.max(0, offset)));
        updateWindow();
    }, [ scrollToIndex, layout, updateWindow ]);

    // Recompute the rendered row window after layout changes without waiting
    // for a scroll event.
    useLayoutEffect(() => {
        if (layout.rowHeight <= 0 || layout.totalRows <= 0) {
            return;
        }
        updateWindow();
    }, [ layout, updateWindow ]);

    // Fetch the pages covered by the rendered rows plus one page of prefetch.
    useEffect(() => {
        if (rowWindow.endRow < rowWindow.startRow || !layout.columns) {
            return;
        }
        feed.ensureRange(
            rowWindow.startRow * layout.columns,
            Math.min(layout.total, (rowWindow.endRow + 1) * layout.columns)
        );
    }, [ feed, layout.columns, layout.total, rowWindow.startRow, rowWindow.endRow ]);

    const startItemIndex = rowWindow.startRow * columns;
    const endItemIndex = Math.min(
        feed.total,
        (rowWindow.endRow + 1) * columns
    );

    const renderedCards = useMemo(() => {
        if (rowWindow.endRow < rowWindow.startRow || rowHeight <= 0) {
            return [];
        }
        const cards: React.ReactNode[] = [];
        for (let index = startItemIndex; index < endItemIndex; index++) {
            const item = feed.getItem(index);
            if (item) {
                cards.push(
                    <MemoizedCard
                        key={item.Id ?? `item-${index}`}
                        item={item}
                        cardOptions={resolvedCardOptions}
                        itemIndex={index}
                    />
                );
            } else {
                cards.push(
                    <div
                        key={`placeholder-${index}`}
                        className={classNames(
                            'card',
                            'jfp-card-placeholder',
                            resolvedCardOptions.shape && `${resolvedCardOptions.shape}Card`
                        )}
                        aria-hidden='true'
                    >
                        <div className='cardBox'>
                            <div className='cardScalable'>
                                <div className={`cardPadder cardPadder-${resolvedCardOptions.shape}`}></div>
                                <div className='jfp-card-placeholder-shimmer' />
                            </div>
                        </div>
                    </div>
                );
            }
        }
        return cards;
    }, [
        rowWindow.startRow,
        rowWindow.endRow,
        rowHeight,
        startItemIndex,
        endItemIndex,
        feed,
        resolvedCardOptions
    ]);

    return (
        <div
            ref={rootRef}
            className='jfp-virtual-feed'
            style={{
                height: layout.totalHeight > 0 ? `${layout.totalHeight}px` : undefined,
                position: 'relative'
            }}
        >
            {firstItem && (
                <div
                    ref={probeRef}
                    className='jfp-virtual-probe'
                    aria-hidden='true'
                    style={{ width: `${Math.max(1, (containerWidth || 800) / columns)}px` }}
                >
                    <Card item={firstItem} cardOptions={resolvedCardOptions} />
                </div>
            )}
            {rowHeight > 0 && (
                <div
                    ref={gridRef}
                    className='jfp-virtual-grid'
                    style={{
                        gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
                        gridAutoRows: `${rowHeight}px`,
                        transform: `translate3d(0, ${rowWindow.startRow * rowHeight}px, 0)`
                    }}
                >
                    {renderedCards}
                </div>
            )}
        </div>
    );
};

export default VirtualItemsGrid;
