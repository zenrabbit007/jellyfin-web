import type { AxiosRequestConfig } from 'axios';
import type { BaseItemKind } from '@jellyfin/sdk/lib/generated-client/models/base-item-kind';
import { ImageType } from '@jellyfin/sdk/lib/generated-client/models/image-type';
import { ItemFields } from '@jellyfin/sdk/lib/generated-client/models/item-fields';
import { ItemFilter } from '@jellyfin/sdk/lib/generated-client/models/item-filter';
import { PersonKind } from '@jellyfin/sdk/lib/generated-client/models/person-kind';
import { SortOrder } from '@jellyfin/sdk/lib/generated-client/models/sort-order';
import { getPersonApi } from '@jellyfin/sdk/lib/utils/api/person-api';
import { getStudioApi } from '@jellyfin/sdk/lib/utils/api/studio-api';
import { getLibraryApi } from '@jellyfin/sdk/lib/utils/api/library-api';
import { getLiveTvApi } from '@jellyfin/sdk/lib/utils/api/live-tv-api';
import { useQuery } from '@tanstack/react-query';
import { VIDEO_PERSON_KINDS } from 'apps/modern/features/libraries/constants/personKinds';

import { type JellyfinApiContext, useApi } from 'hooks/useApi';
import { getAlphaPickerQuery, getFieldsQuery, getFiltersQuery, getLimitQuery } from 'utils/items';

import type { LibraryViewSettings, ParentId } from 'types/library';
import { LibraryTab } from 'types/libraryTab';
import type { ItemDtoQueryResult } from 'types/base/models/item-dto-query-result';

export interface ItemsViewPageOptions {
    startIndex: number;
    limit: number;
}

export const ITEMS_VIEW_BY_TYPE_VIEWS = [
    LibraryTab.Movies,
    LibraryTab.Favorites,
    LibraryTab.Collections,
    LibraryTab.Series,
    LibraryTab.Episodes,
    LibraryTab.Studios,
    LibraryTab.Albums,
    LibraryTab.AlbumArtists,
    LibraryTab.Artists,
    LibraryTab.Authors,
    LibraryTab.Persons,
    LibraryTab.Playlists,
    LibraryTab.Songs,
    LibraryTab.Books,
    LibraryTab.PhotoAlbums,
    LibraryTab.Photos,
    LibraryTab.Videos,
    LibraryTab.Channels,
    LibraryTab.SeriesTimers,
    LibraryTab.MusicVideos,
    LibraryTab.Folders,
    LibraryTab.Mixed
];

const getPageQuery = (
    libraryViewSettings: LibraryViewSettings,
    page?: ItemsViewPageOptions
) => {
    if (page) {
        return {
            limit: page.limit,
            startIndex: page.startIndex
        };
    }

    return {
        ...getLimitQuery(),
        startIndex: libraryViewSettings.StartIndex
    };
};

const fetchGetItemsViewByType = async (
    currentApi: JellyfinApiContext,
    viewType: LibraryTab | undefined,
    parentId: ParentId,
    itemType: BaseItemKind[],
    libraryViewSettings: LibraryViewSettings,
    options?: AxiosRequestConfig,
    page?: ItemsViewPageOptions
) => {
    const { api, user } = currentApi;
    if (api && user?.Id && viewType) {
        const isFavorite = libraryViewSettings.Filters?.Status?.includes(ItemFilter.IsFavorite) || undefined;
        const pageQuery = getPageQuery(libraryViewSettings, page);
        let response;
        switch (viewType) {
            case LibraryTab.AlbumArtists: {
                response = await getPersonApi(api).getPersons(
                    {
                        userId: user.Id,
                        parentId: parentId ?? undefined,
                        enableImageTypes: [libraryViewSettings.ImageType, ImageType.Backdrop],
                        ...getFieldsQuery(viewType, libraryViewSettings),
                        ...getFiltersQuery(viewType, libraryViewSettings),
                        ...pageQuery,
                        ...getAlphaPickerQuery(libraryViewSettings),
                        personTypes: [PersonKind.AlbumArtist]
                    },
                    {
                        signal: options?.signal
                    }
                );
                break;
            }
            case LibraryTab.Artists: {
                response = await getPersonApi(api).getPersons(
                    {
                        userId: user.Id,
                        parentId: parentId ?? undefined,
                        enableImageTypes: [libraryViewSettings.ImageType, ImageType.Backdrop],
                        ...getFieldsQuery(viewType, libraryViewSettings),
                        ...getFiltersQuery(viewType, libraryViewSettings),
                        ...pageQuery,
                        ...getAlphaPickerQuery(libraryViewSettings),
                        personTypes: [PersonKind.Artist]
                    },
                    {
                        signal: options?.signal
                    }
                );
                break;
            }
            case LibraryTab.Authors: {
                response = await getPersonApi(api).getPersons(
                    {
                        userId: user.Id,
                        parentId: parentId ?? undefined,
                        enableImageTypes: [libraryViewSettings.ImageType, ImageType.Backdrop],
                        fields: [ItemFields.PrimaryImageAspectRatio],
                        filters: libraryViewSettings?.Filters?.Status,
                        ...pageQuery,
                        ...getAlphaPickerQuery(libraryViewSettings),
                        personTypes: [PersonKind.Author]
                    },
                    {
                        signal: options?.signal
                    }
                );
                break;
            }
            case LibraryTab.Persons: {
                response = await getPersonApi(api).getPersons(
                    {
                        userId: user.Id,
                        parentId: parentId ?? undefined,
                        enableImageTypes: [libraryViewSettings.ImageType, ImageType.Backdrop],
                        fields: [ItemFields.PrimaryImageAspectRatio],
                        filters: libraryViewSettings?.Filters?.Status,
                        ...pageQuery,
                        ...getAlphaPickerQuery(libraryViewSettings),
                        personTypes: libraryViewSettings?.Filters?.PersonKinds?.length ? libraryViewSettings.Filters.PersonKinds : VIDEO_PERSON_KINDS
                    },
                    {
                        signal: options?.signal
                    }
                );
                break;
            }
            case LibraryTab.Studios:
                response = await getStudioApi(api).getStudios(
                    {
                        userId: user.Id,
                        parentId: parentId ?? undefined,
                        ...getFieldsQuery(viewType, libraryViewSettings),
                        ...pageQuery,
                        ...getAlphaPickerQuery(libraryViewSettings),
                        includeItemTypes: itemType,
                        isFavorite,
                        enableImageTypes: [ImageType.Thumb]
                    },
                    {
                        signal: options?.signal
                    }
                );
                break;
            case LibraryTab.Channels: {
                response = await getLiveTvApi(api).getLiveTvChannels(
                    {
                        userId: user.Id,
                        fields: [ItemFields.PrimaryImageAspectRatio],
                        ...(page ? pageQuery : { startIndex: libraryViewSettings.StartIndex }),
                        isFavorite,
                        enableImageTypes: [ImageType.Primary]
                    },
                    {
                        signal: options?.signal
                    }
                );
                break;
            }
            case LibraryTab.Folders: {
                response = await getLibraryApi(api).getItems(
                    {
                        userId: user.Id,
                        recursive: false,
                        imageTypeLimit: 1,
                        parentId: parentId ?? undefined,
                        enableImageTypes: [libraryViewSettings.ImageType, ImageType.Backdrop],
                        ...getFieldsQuery(viewType, libraryViewSettings),
                        ...getFiltersQuery(viewType, libraryViewSettings),
                        ...pageQuery,
                        ...getAlphaPickerQuery(libraryViewSettings),
                        sortBy: libraryViewSettings.SortBy,
                        sortOrder: [libraryViewSettings.SortOrder],
                        includeItemTypes: itemType
                    },
                    {
                        signal: options?.signal
                    }
                );
                break;
            }
            case LibraryTab.SeriesTimers:
                response = await getLiveTvApi(api).getSeriesTimers(
                    {
                        sortBy: 'SortName',
                        sortOrder: SortOrder.Ascending
                    },
                    {
                        signal: options?.signal
                    }
                );
                break;
            default: {
                response = await getLibraryApi(api).getItems(
                    {
                        userId: user.Id,
                        recursive: true,
                        imageTypeLimit: 1,
                        parentId: parentId ?? undefined,
                        enableImageTypes: [libraryViewSettings.ImageType, ImageType.Backdrop],
                        ...getFieldsQuery(viewType, libraryViewSettings),
                        ...getFiltersQuery(viewType, libraryViewSettings),
                        ...pageQuery,
                        ...getAlphaPickerQuery(libraryViewSettings),
                        isFavorite: viewType === LibraryTab.Favorites ? true : undefined,
                        sortBy: libraryViewSettings.SortBy,
                        sortOrder: [libraryViewSettings.SortOrder],
                        includeItemTypes: itemType
                    },
                    {
                        signal: options?.signal
                    }
                );
                break;
            }
        }
        return response.data as ItemDtoQueryResult;
    }

    return {};
};

export const fetchGetItemsViewByTypePage = (
    currentApi: JellyfinApiContext,
    viewType: LibraryTab | undefined,
    parentId: ParentId,
    itemType: BaseItemKind[],
    libraryViewSettings: LibraryViewSettings,
    page: ItemsViewPageOptions,
    options?: AxiosRequestConfig
) => fetchGetItemsViewByType(
    currentApi,
    viewType,
    parentId,
    itemType,
    libraryViewSettings,
    options,
    page
);

export const getItemsViewByTypeQueryKey = (
    userId: string | undefined,
    viewType: LibraryTab | undefined,
    parentId: ParentId,
    itemType: BaseItemKind[],
    libraryViewSettings: LibraryViewSettings
) => [
    'User',
    userId,
    'Items',
    parentId,
    'ViewByType',
    viewType,
    {
        itemType,
        libraryViewSettings
    }
];

export const useGetItemsViewByType = (
    viewType: LibraryTab | undefined,
    parentId: ParentId,
    itemType: BaseItemKind[] = [],
    libraryViewSettings: LibraryViewSettings,
    enabled = true
) => {
    const currentApi = useApi();
    return useQuery({
        queryKey: getItemsViewByTypeQueryKey(
            currentApi.user?.Id,
            viewType,
            parentId,
            itemType,
            libraryViewSettings
        ),
        queryFn: ({ signal }) =>
            fetchGetItemsViewByType(
                currentApi,
                viewType,
                parentId,
                itemType,
                libraryViewSettings!,
                { signal }
            ),
        refetchOnWindowFocus: false,
        enabled: enabled
            && !!currentApi.api && !!currentApi.user?.Id
            && !!viewType
            && ITEMS_VIEW_BY_TYPE_VIEWS.includes(viewType)
    });
};
