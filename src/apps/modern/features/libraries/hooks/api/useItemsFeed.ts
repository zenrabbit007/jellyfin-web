import type { BaseItemKind } from '@jellyfin/sdk/lib/generated-client/models/base-item-kind';
import { useQueries, useQueryClient } from '@tanstack/react-query';
import { useCallback, useMemo, useState } from 'react';

import { useApi } from 'hooks/useApi';
import type { ItemDto } from 'types/base/models/item-dto';
import type { ItemDtoQueryResult } from 'types/base/models/item-dto-query-result';
import type { LibraryViewSettings, ParentId } from 'types/library';
import type { LibraryTab } from 'types/libraryTab';

import { getVirtualFeedPagesForRange, VIRTUAL_FEED_PAGE_SIZE } from '../../utils/virtualFeed';
import {
    fetchGetItemsViewByTypePage,
    ITEMS_VIEW_BY_TYPE_VIEWS
} from './useItemsViewByType';

export type ItemsFeedPageStatus = 'idle' | 'loading' | 'loaded' | 'error';

export interface LibraryItemsResult {
    data?: ItemDtoQueryResult;
    isPending: boolean;
    isPlaceholderData?: boolean;
    refetch: () => void;
}

export interface ItemsFeedController {
    pageSize: number;
    total: number;
    items: ItemDto[];
    isPending: boolean;
    isFetching: boolean;
    getItem: (index: number) => ItemDto | undefined;
    getPageStatus: (page: number) => ItemsFeedPageStatus;
    ensureRange: (startIndex: number, endIndex: number) => void;
    refetch: () => void;
    itemsResult: LibraryItemsResult;
}

interface UseItemsFeedOptions {
    viewType?: LibraryTab;
    parentId: ParentId;
    itemType?: BaseItemKind[];
    libraryViewSettings?: LibraryViewSettings;
    enabled: boolean;
}

interface RequestedPagesState {
    signature: string;
    pages: number[];
}

const arraysEqual = (left: number[], right: number[]) => (
    left.length === right.length && left.every((value, index) => value === right[index])
);

export const useItemsFeed = ({
    viewType,
    parentId,
    itemType = [],
    libraryViewSettings,
    enabled
}: UseItemsFeedOptions): ItemsFeedController => {
    const currentApi = useApi();
    const queryClient = useQueryClient();
    const normalizedSettings = useMemo(
        () => libraryViewSettings ? { ...libraryViewSettings, StartIndex: 0 } : undefined,
        [libraryViewSettings]
    );
    const signature = useMemo(
        () => JSON.stringify([
            currentApi.user?.Id,
            parentId,
            viewType,
            itemType,
            normalizedSettings
        ]),
        [currentApi.user?.Id, parentId, viewType, itemType, normalizedSettings]
    );
    const apiEnabled = enabled
        && !!currentApi.api
        && !!currentApi.user?.Id
        && !!viewType
        && !!normalizedSettings
        && ITEMS_VIEW_BY_TYPE_VIEWS.includes(viewType);
    const [requestedPagesState, setRequestedPagesState] = useState<RequestedPagesState>({
        signature,
        pages: [0]
    });
    const effectivePages = useMemo(
        () => requestedPagesState.signature === signature ? requestedPagesState.pages : [0],
        [requestedPagesState.pages, requestedPagesState.signature, signature]
    );

    const queryBaseKey = useMemo(
        () => [
            'User',
            currentApi.user?.Id,
            'Items',
            parentId,
            'ViewByType',
            viewType,
            'Feed',
            signature
        ],
        [currentApi.user?.Id, parentId, viewType, signature]
    );

    const queries = useMemo(
        () => effectivePages.map((page) => ({
            queryKey: [...queryBaseKey, page],
            queryFn: ({ signal }: { signal: AbortSignal }) => fetchGetItemsViewByTypePage(
                currentApi,
                viewType,
                parentId,
                itemType,
                normalizedSettings!,
                {
                    startIndex: page * VIRTUAL_FEED_PAGE_SIZE,
                    limit: VIRTUAL_FEED_PAGE_SIZE
                },
                { signal }
            ),
            enabled: apiEnabled,
            refetchOnWindowFocus: false,
            staleTime: 30_000,
            retry: 1
        })),
        [
            effectivePages,
            queryBaseKey,
            currentApi,
            viewType,
            parentId,
            itemType,
            normalizedSettings,
            apiEnabled
        ]
    );
    const pageQueries = useQueries({ queries });

    const pageResults = useMemo(() => {
        const map = new Map<number, typeof pageQueries[number]>();
        effectivePages.forEach((page, index) => {
            const result = pageQueries[index];
            if (result) {
                map.set(page, result);
            }
        });
        return map;
    }, [effectivePages, pageQueries]);

    const initialResult = pageResults.get(0);
    const total = useMemo(() => {
        if (initialResult?.data?.TotalRecordCount !== undefined) {
            return initialResult.data.TotalRecordCount;
        }
        for (const result of pageResults.values()) {
            if (result.data?.TotalRecordCount !== undefined) {
                return result.data.TotalRecordCount;
            }
        }
        return 0;
    }, [initialResult, pageResults]);

    const ensureRange = useCallback((startIndex: number, endIndex: number) => {
        if (!apiEnabled) {
            return;
        }
        const pages = getVirtualFeedPagesForRange(
            startIndex,
            endIndex,
            total,
            VIRTUAL_FEED_PAGE_SIZE
        );
        setRequestedPagesState((previous) => {
            if (previous.signature === signature && arraysEqual(previous.pages, pages)) {
                return previous;
            }
            return {
                signature,
                pages
            };
        });
    }, [apiEnabled, signature, total]);

    const loadedItems = useMemo(() => {
        const items: ItemDto[] = [];
        const sortedPages = Array.from(pageResults.keys()).sort((a, b) => a - b);
        sortedPages.forEach((page) => {
            const pageItems = pageResults.get(page)?.data?.Items;
            if (pageItems) {
                items.push(...pageItems);
            }
        });
        return items;
    }, [pageResults]);

    const getItem = useCallback((index: number): ItemDto | undefined => {
        if (index < 0) {
            return undefined;
        }
        const page = Math.floor(index / VIRTUAL_FEED_PAGE_SIZE);
        const pageItems = pageResults.get(page)?.data?.Items;
        return pageItems?.[index % VIRTUAL_FEED_PAGE_SIZE];
    }, [pageResults]);

    const getPageStatus = useCallback((page: number): ItemsFeedPageStatus => {
        const result = pageResults.get(page);
        if (!result) {
            return 'idle';
        }
        if (result.data && !result.isError) {
            return 'loaded';
        }
        if (result.isError) {
            return 'error';
        }
        return 'loading';
    }, [pageResults]);

    const refetch = useCallback(() => {
        void queryClient.invalidateQueries({
            queryKey: [
                'User',
                currentApi.user?.Id,
                'Items',
                parentId,
                'ViewByType',
                viewType,
                'Feed'
            ]
        });
    }, [queryClient, currentApi.user?.Id, parentId, viewType]);

    const isPending = !initialResult || initialResult.isPending;
    const isFetching = pageQueries.some(result => result.isFetching);

    const itemsResult = useMemo<LibraryItemsResult>(() => ({
        data: initialResult?.data ? {
            Items: loadedItems,
            TotalRecordCount: total
        } : undefined,
        isPending,
        isPlaceholderData: false,
        refetch
    }), [initialResult?.data, loadedItems, total, isPending, refetch]);

    return useMemo<ItemsFeedController>(() => ({
        pageSize: VIRTUAL_FEED_PAGE_SIZE,
        total,
        items: loadedItems,
        isPending,
        isFetching,
        getItem,
        getPageStatus,
        ensureRange,
        refetch,
        itemsResult
    }), [
        total,
        loadedItems,
        isPending,
        isFetching,
        getItem,
        getPageStatus,
        ensureRange,
        refetch,
        itemsResult
    ]);
};
