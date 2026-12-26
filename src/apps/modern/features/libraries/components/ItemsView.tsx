import { ImageType } from '@jellyfin/sdk/lib/generated-client/models/image-type';
import { ItemSortBy } from '@jellyfin/sdk/lib/generated-client/models/item-sort-by';
import Box from '@mui/material/Box';
import classNames from 'classnames';
import React, { type FC, SetStateAction, useCallback, useMemo, useRef } from 'react';

import { useLibrary } from 'apps/modern/features/libraries/hooks/useLibrary';
import { useLibraryPlaybackReturn } from 'apps/modern/features/libraries/hooks/useLibraryPlaybackReturn';
import { getDefaultLibraryViewSettings } from 'apps/modern/features/libraries/utils/settings';
import { getLibraryPlaybackQuery } from 'utils/items';
import Cards from 'components/cardbuilder/Card/Cards';
import { CardShape } from 'components/cardbuilder/utils/shape';
import NoItemsMessage from 'components/common/NoItemsMessage';
import Lists from 'components/listview/List/Lists';
import Loading from 'components/loading/LoadingComponent';
import { ItemAction } from 'constants/itemAction';
import ItemsContainer from 'elements/emby-itemscontainer/ItemsContainer';
import { useApi } from 'hooks/useApi';
import { useUserSettings } from 'hooks/useUserSettings';
import type { CardOptions } from 'types/cardOptions';
import { type LibraryViewSettings, ViewMode } from 'types/library';
import { LibraryTab } from 'types/libraryTab';
import type { ListOptions } from 'types/listOptions';

import AlphabetPicker from './AlphabetPicker';
import VirtualItemsGrid from './VirtualItemsGrid';
import useMediaQuery from '@mui/material/useMediaQuery';

const ItemsView: FC = () => {
    const {
        id: parentId,
        settingsKey,
        collectionType,
        content,
        itemsResult,
        viewSettings,
        setViewSettings,
        feed,
        isVirtualFeedEnabled
    } = useLibrary();
    const viewType = content?.viewType ?? LibraryTab.Movies;
    const libraryViewSettings = viewSettings ?? getDefaultLibraryViewSettings(viewType);
    const setLibraryViewSettings = useMemo(
        // eslint-disable-next-line @typescript-eslint/no-unused-vars
        () => setViewSettings ?? ((action: SetStateAction<LibraryViewSettings>) => { /* no-op */ }),
        [setViewSettings]
    );
    const viewRef = useRef<HTMLDivElement>(null);
    useLibraryPlaybackReturn({
        libraryId: parentId,
        viewType,
        settingsKey,
        itemsResult,
        viewSettings,
        setViewSettings: setLibraryViewSettings,
        containerRef: viewRef,
        isVirtualFeedEnabled
    });
    const { isAlphabetPickerEnabled, noItemsMessage } = content ?? {};
    const playbackQuery = useMemo(
        () => getLibraryPlaybackQuery(
            viewType,
            parentId,
            content?.itemType,
            libraryViewSettings
        ),
        [viewType, parentId, content?.itemType, libraryViewSettings]
    );
    const playbackContext = useMemo(
        () => (
            playbackQuery && parentId && settingsKey ?
                {
                    query: playbackQuery,
                    libraryId: parentId,
                    viewType,
                    settingsKey
                } :
                undefined
        ),
        [playbackQuery, parentId, viewType, settingsKey]
    );
    // Check if the alphabet picker will fit in the current viewport
    const isAlphabetPickerSupported = useMediaQuery(t => [
        // Extra small screens have no padding around letters but larger AppBar
        `${t.breakpoints.down('sm')} and (min-height: 575px)`,
        // Small screens have padding around letters but smaller AppBar
        // NOTE: Helper methods down/up add "@media" to the query string so use the value directly
        `(min-width: ${t.breakpoints.values.sm}px) and (min-height: 610px)`
    ].join(', '));

    const { serverId, user } = useApi();
    const { libraryPageSize } = useUserSettings();
    const virtualPageSize = libraryPageSize > 0 ? libraryPageSize : 100;

    // The query key for all items for the current user.
    // This should be used to invalidate queries that affect multiple parents, such as collections and playlists.
    const allItemsQueryKey = useMemo(() => ['User', user?.Id, 'Items'], [user?.Id]);
    // The query key for all views for the current parent item.
    const allViewsQueryKey = useMemo(() => [...allItemsQueryKey, parentId, 'ViewByType'], [allItemsQueryKey, parentId]);

    const getListOptions = useCallback(() => {
        const listOptions: ListOptions = {
            items: itemsResult?.data?.Items ?? [],
            context: collectionType
        };

        if (viewType === LibraryTab.Songs) {
            listOptions.showParentTitle = true;
            listOptions.action = ItemAction.PlayAllFromHere;
            listOptions.smallIcon = true;
            listOptions.showArtist = true;
            listOptions.addToListButton = true;
        } else if (viewType === LibraryTab.Albums) {
            listOptions.sortBy = libraryViewSettings.SortBy[0];
            listOptions.addToListButton = true;
        } else if (viewType === LibraryTab.Episodes) {
            listOptions.showParentTitle = true;
        }

        return listOptions;
    }, [itemsResult?.data?.Items, collectionType, viewType, libraryViewSettings.SortBy]);

    const getCardOptions = useCallback(() => {
        let shape;
        let preferThumb;
        let preferDisc;
        let preferLogo;

        if (libraryViewSettings.ImageType === ImageType.Banner) {
            shape = CardShape.Banner;
        } else if (libraryViewSettings.ImageType === ImageType.Disc) {
            shape = CardShape.Square;
            preferDisc = true;
        } else if (libraryViewSettings.ImageType === ImageType.Logo) {
            shape = CardShape.Backdrop;
            preferLogo = true;
        } else if (libraryViewSettings.ImageType === ImageType.Thumb) {
            shape = CardShape.Backdrop;
            preferThumb = true;
        } else {
            shape = CardShape.Auto;
        }

        const cardOptions: CardOptions = {
            shape,
            showTitle: libraryViewSettings.ShowTitle,
            showYear: libraryViewSettings.ShowYear,
            cardLayout: libraryViewSettings.CardLayout,
            centerText: true,
            context: collectionType,
            coverImage: true,
            preferThumb,
            preferDisc,
            preferLogo,
            overlayText: !libraryViewSettings.ShowTitle,
            imageType: libraryViewSettings.ImageType,
            queryKey: allViewsQueryKey,
            serverId
        };

        if (
            viewType === LibraryTab.Songs
            || viewType === LibraryTab.Albums
            || viewType === LibraryTab.Episodes
        ) {
            cardOptions.showParentTitle = libraryViewSettings.ShowTitle;
            cardOptions.overlayPlayButton = true;
        } else if (viewType === LibraryTab.Artists || viewType === LibraryTab.Authors || viewType === LibraryTab.Persons) {
            cardOptions.lines = 1;
            cardOptions.showYear = false;
            cardOptions.overlayPlayButton = true;
        } else if (viewType === LibraryTab.Channels) {
            cardOptions.shape = CardShape.Square;
            cardOptions.showDetailsMenu = true;
            cardOptions.showCurrentProgram = true;
            cardOptions.showCurrentProgramTime = true;
        } else if (viewType === LibraryTab.SeriesTimers) {
            cardOptions.shape = CardShape.Backdrop;
            cardOptions.showSeriesTimerTime = true;
            cardOptions.showSeriesTimerChannel = true;
            cardOptions.overlayMoreButton = true;
            cardOptions.lines = 3;
        } else if (viewType === LibraryTab.Movies) {
            cardOptions.overlayPlayButton = true;
        } else if (viewType === LibraryTab.Series || viewType === LibraryTab.Studios) {
            cardOptions.overlayMoreButton = true;
        }

        return cardOptions;
    }, [
        libraryViewSettings.ShowTitle,
        libraryViewSettings.ImageType,
        libraryViewSettings.ShowYear,
        libraryViewSettings.CardLayout,
        collectionType,
        allViewsQueryKey,
        serverId,
        viewType
    ]);

    const cardOptions = useMemo(() => getCardOptions(), [getCardOptions]);
    const handleVirtualPageChange = useCallback((pageStartIndex: number) => {
        setLibraryViewSettings((prevState) => (
            prevState.StartIndex === pageStartIndex ?
                prevState :
                { ...prevState, StartIndex: pageStartIndex }
        ));
    }, [setLibraryViewSettings]);

    const virtualFeedKey = useMemo(() => JSON.stringify({
        viewType,
        collectionType,
        parentId,
        itemType: content?.itemType,
        SortBy: libraryViewSettings.SortBy,
        SortOrder: libraryViewSettings.SortOrder,
        Filters: libraryViewSettings.Filters,
        Alphabet: libraryViewSettings.Alphabet,
        ImageType: libraryViewSettings.ImageType,
        ShowTitle: libraryViewSettings.ShowTitle,
        ShowYear: libraryViewSettings.ShowYear,
        CardLayout: libraryViewSettings.CardLayout
    }), [
        viewType,
        collectionType,
        parentId,
        content?.itemType,
        libraryViewSettings.SortBy,
        libraryViewSettings.SortOrder,
        libraryViewSettings.Filters,
        libraryViewSettings.Alphabet,
        libraryViewSettings.ImageType,
        libraryViewSettings.ShowTitle,
        libraryViewSettings.ShowYear,
        libraryViewSettings.CardLayout
    ]);

    const getItems = useCallback(() => {
        if (libraryViewSettings.ViewMode === ViewMode.GridView && feed && isVirtualFeedEnabled) {
            if (!feed.total) {
                return <NoItemsMessage message={noItemsMessage ?? 'MessageNoItemsAvailable'} />;
            }
            return (
                <VirtualItemsGrid
                    key={virtualFeedKey}
                    feed={feed}
                    cardOptions={cardOptions}
                    scrollToIndex={libraryViewSettings.StartIndex}
                    pageSize={virtualPageSize}
                    onPageChange={handleVirtualPageChange}
                />
            );
        }

        if (!itemsResult?.data?.Items?.length) {
            return <NoItemsMessage message={noItemsMessage ?? 'MessageNoItemsAvailable'} />;
        }

        if (libraryViewSettings.ViewMode === ViewMode.ListView) {
            return (
                <Lists
                    items={itemsResult?.data?.Items ?? []}
                    listOptions={getListOptions()}
                    startIndex={libraryViewSettings.StartIndex ?? 0}
                />
            );
        }
        return (
            <Cards
                items={itemsResult?.data?.Items ?? []}
                cardOptions={cardOptions}
                startIndex={libraryViewSettings.StartIndex ?? 0}
            />
        );
    }, [
        libraryViewSettings.ViewMode,
        libraryViewSettings.StartIndex,
        virtualPageSize,
        handleVirtualPageChange,
        itemsResult?.data?.Items,
        feed,
        isVirtualFeedEnabled,
        virtualFeedKey,
        cardOptions,
        getListOptions,
        noItemsMessage
    ]);

    const handleAlphabetChange = useCallback((newValue: string | null | undefined) => {
        setLibraryViewSettings((prevState) => ({
            ...prevState,
            StartIndex: 0,
            Alphabet: newValue
        }));
    }, [setLibraryViewSettings]);

    const hasSortName = !libraryViewSettings.SortBy.includes(ItemSortBy.Random);

    const itemsContainerClass = classNames(
        'padded-left padded-right',
        libraryViewSettings.ViewMode === ViewMode.ListView ?
            'vertical-list' :
            'vertical-wrap'
    );

    return (
        <Box
            ref={viewRef}
            className='padded-bottom-page'
        >
            {isAlphabetPickerSupported && isAlphabetPickerEnabled && hasSortName && (
                <AlphabetPicker
                    value={libraryViewSettings.Alphabet}
                    onChange={handleAlphabetChange}
                />
            )}

            {(!itemsResult || itemsResult.isPending) ? (
                <Loading />
            ) : (
                <ItemsContainer
                    className={itemsContainerClass}
                    parentId={parentId}
                    playbackContext={playbackContext}
                    reloadItems={itemsResult?.refetch}
                    queryKey={allItemsQueryKey}
                >
                    {getItems()}
                </ItemsContainer>
            )}
        </Box>
    );
};

export default ItemsView;
