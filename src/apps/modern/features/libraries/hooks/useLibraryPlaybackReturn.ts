import { type Dispatch, type RefObject, type SetStateAction, useEffect, useState } from 'react';

import { useUserSettings } from 'hooks/useUserSettings';
import type { ItemDto } from 'types/base/models/item-dto';
import type { LibraryViewSettings } from 'types/library';
import {
    claimLibraryPlaybackReturn,
    getPageStartForIndex,
    type LibraryPlaybackReturn
} from 'utils/libraryPlayback';

interface LibraryItemsResultLike {
    data?: {
        Items?: ItemDto[]
    }
    isPending?: boolean
    isFetching?: boolean
}

interface UseLibraryPlaybackReturnParams {
    libraryId?: string
    viewType?: string
    settingsKey?: string | null
    itemsResult?: LibraryItemsResultLike
    viewSettings?: LibraryViewSettings
    setViewSettings: Dispatch<SetStateAction<LibraryViewSettings>>
    containerRef: RefObject<HTMLDivElement>
    isVirtualFeedEnabled?: boolean
}

const findCard = (container: HTMLDivElement | null, itemId: string) => (
    Array.from(
        container?.querySelectorAll('.card[data-id], .listItem[data-id]') ?? []
    ).find(element => element.getAttribute('data-id') === itemId) as HTMLElement | undefined
);

/**
 * On returning to a library after video playback, moves the library to the item
 * that was playing last and focuses its card.
 */
export const useLibraryPlaybackReturn = ({
    libraryId,
    viewType,
    settingsKey,
    itemsResult,
    viewSettings,
    setViewSettings,
    containerRef,
    isVirtualFeedEnabled = false
}: UseLibraryPlaybackReturnParams) => {
    const { libraryPageSize } = useUserSettings();
    const [restoreTarget, setRestoreTarget] = useState<LibraryPlaybackReturn | null>(null);

    // Claim the pending return once when this library view opens.
    useEffect(() => {
        if (!libraryId || !viewType || !settingsKey) {
            return;
        }

        const target = claimLibraryPlaybackReturn(libraryId, viewType, settingsKey);
        if (target) {
            setRestoreTarget(target);
        }
    }, [libraryId, viewType, settingsKey]);

    // Move the view to the page containing the last played item, or directly
    // to the item when the virtual grid owns the scroll position.
    useEffect(() => {
        if (!restoreTarget) {
            return;
        }

        const startIndex = isVirtualFeedEnabled ?
            restoreTarget.index :
            getPageStartForIndex(restoreTarget.index, libraryPageSize);
        setViewSettings((prevState) => {
            if ((prevState.StartIndex ?? 0) === startIndex) {
                return prevState;
            }

            return {
                ...prevState,
                StartIndex: startIndex
            };
        });
    }, [restoreTarget, libraryPageSize, setViewSettings, isVirtualFeedEnabled]);

    // Focus and reveal the card once the target page or row has rendered.
    useEffect(() => {
        if (!restoreTarget) {
            return;
        }

        const expectedPageStart = getPageStartForIndex(restoreTarget.index, libraryPageSize);
        if (!isVirtualFeedEnabled && (viewSettings?.StartIndex ?? 0) !== expectedPageStart) {
            return;
        }

        const items = itemsResult?.data?.Items;
        if (!isVirtualFeedEnabled) {
            if (!items) {
                return;
            }

            if (!items.some(item => item.Id === restoreTarget.itemId)) {
                if (!itemsResult?.isFetching && !itemsResult?.isPending) {
                    console.warn('[LibraryPlaybackReturn] Last played item was not found in the restored library page', {
                        itemId: restoreTarget.itemId,
                        index: restoreTarget.index,
                        startIndex: expectedPageStart
                    });
                    setRestoreTarget(null);
                }
                return;
            }
        }

        const container = containerRef.current;
        if (!container) {
            return;
        }

        const tryFocus = () => {
            const card = findCard(container, restoreTarget.itemId);
            if (!card) {
                return false;
            }

            const activeElement = document.activeElement;
            const canFocus = !activeElement
                || !activeElement.isConnected
                || activeElement === document.body
                || activeElement === document.documentElement
                || container.contains(activeElement)
                || Boolean(activeElement.closest?.('.videoOsd-appBar, .videoOsdBottom'));

            if (canFocus) {
                if (!card.hasAttribute('tabindex')) {
                    card.setAttribute('tabindex', '-1');
                }
                card.focus({ preventScroll: true });
            }
            card.scrollIntoView?.({
                block: isVirtualFeedEnabled ? 'nearest' : 'center',
                inline: 'nearest'
            });
            setRestoreTarget(null);
            return true;
        };

        if (tryFocus()) {
            return;
        }

        if (!isVirtualFeedEnabled) {
            return;
        }

        // The virtual grid renders cards as its row window and feed pages load.
        const observer = new MutationObserver(() => {
            if (tryFocus()) {
                observer.disconnect();
            }
        });
        observer.observe(container, { childList: true, subtree: true });
        return () => observer.disconnect();
    }, [
        restoreTarget,
        itemsResult,
        viewSettings?.StartIndex,
        libraryPageSize,
        containerRef,
        isVirtualFeedEnabled
    ]);
};
