import { CollectionType } from '@jellyfin/sdk/lib/generated-client/models/collection-type';
import React, { type FC, type PropsWithChildren, createContext, useContext, useMemo } from 'react';
import { useLocation } from 'react-router-dom';
import { useLocalStorage } from 'usehooks-ts';

import { useGetItemsViewByType } from 'apps/modern/features/libraries/hooks/api/useItemsViewByType';
import { type ItemsFeedController, type LibraryItemsResult, useItemsFeed } from 'apps/modern/features/libraries/hooks/api/useItemsFeed';
import useCurrentTab from 'hooks/useCurrentTab';
import { LibraryViewSettings, ViewMode } from 'types/library';
import { LibraryTab } from 'types/libraryTab';
import { LibraryTabContent } from 'types/libraryTabContent';

import { LibraryRoutes } from '../constants/libraryRoutes';
import { isLibraryPath } from '../utils/path';
import { getDefaultLibraryViewSettings, getSettingsKey } from '../utils/settings';
import { getViewContent } from '../utils/viewContent';

interface LibraryState {
    collectionType?: CollectionType;
    content?: LibraryTabContent;
    isLibraryPath: boolean;
    id?: string;
    settingsKey?: string | null;
    itemsResult?: LibraryItemsResult;
    feed?: ItemsFeedController;
    isVirtualFeedEnabled?: boolean;
    viewSettings?: LibraryViewSettings;
    setViewSettings?: React.Dispatch<React.SetStateAction<LibraryViewSettings>>;
}

const DEFAULT_LIBRARY_STATE: LibraryState = {
    isLibraryPath: false
};

export const LibraryContext = createContext<LibraryState>(DEFAULT_LIBRARY_STATE);
export const useLibrary = () => useContext(LibraryContext);

export const LibraryProvider: FC<PropsWithChildren<unknown>> = ({ children }) => {
    const { pathname } = useLocation();
    const { libraryId, activeTab, settingsKey } = useCurrentTab();

    const route = useMemo(() => LibraryRoutes.find(({ path }) => path === pathname), [pathname]);
    const collectionType = route?.type;
    const isLibPath = isLibraryPath(pathname);
    const id = libraryId ?? undefined;

    const content = useMemo(() => collectionType && getViewContent(collectionType, activeTab), [collectionType, activeTab]);
    const viewType = content?.viewType;

    // Local storage requires the view type to be known upfront so default to movies if unknown
    const settingsViewType = viewType ?? LibraryTab.Movies;
    const [viewSettings, setViewSettings] = useLocalStorage<LibraryViewSettings>(
        getSettingsKey(settingsViewType, settingsKey),
        getDefaultLibraryViewSettings(settingsViewType)
    );

    const libraryViewSettings = viewSettings ?? getDefaultLibraryViewSettings(settingsViewType);
    const isVirtualFeedEnabled = libraryViewSettings.ViewMode === ViewMode.GridView
        && !!viewType
        && viewType !== LibraryTab.Channels
        && viewType !== LibraryTab.SeriesTimers;
    const listItemsResult = useGetItemsViewByType(
        viewType,
        libraryId,
        content?.itemType,
        libraryViewSettings,
        !isVirtualFeedEnabled
    );
    const feed = useItemsFeed({
        viewType,
        parentId: libraryId,
        itemType: content?.itemType,
        libraryViewSettings,
        enabled: isVirtualFeedEnabled
    });
    const itemsResult = isVirtualFeedEnabled ? feed.itemsResult : listItemsResult;

    const state = useMemo(() => ({
        ...DEFAULT_LIBRARY_STATE,
        collectionType,
        isLibraryPath: isLibPath,
        id,
        settingsKey,
        content,
        viewSettings: libraryViewSettings,
        setViewSettings,
        itemsResult,
        feed: isVirtualFeedEnabled ? feed : undefined,
        isVirtualFeedEnabled
    }), [
        collectionType,
        isLibPath,
        id,
        settingsKey,
        content,
        libraryViewSettings,
        setViewSettings,
        itemsResult,
        feed,
        isVirtualFeedEnabled
    ]);

    return (
        <LibraryContext.Provider value={state}>
            {children}
        </LibraryContext.Provider>
    );
};
