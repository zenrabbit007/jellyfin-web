import React, { type FC } from 'react';
import groupBy from 'lodash-es/groupBy';
import Box from '@mui/material/Box';
import { getIndex } from './listHelper';
import ListGroupHeaderWrapper from './ListGroupHeaderWrapper';
import List from './List';

import type { ItemDto } from 'types/base/models/item-dto';
import type { ListOptions } from 'types/listOptions';
import '../listview.scss';

interface ListsProps {
    items: ItemDto[];
    listOptions?: ListOptions;
    startIndex?: number;
}

const Lists: FC<ListsProps> = ({ items = [], listOptions = {}, startIndex = 0 }) => {
    const indexedItems = items.map((item, itemIndex) => ({ item, itemIndex }));
    const groupedData = groupBy(indexedItems, ({ item }) => {
        if (listOptions.showIndex) {
            return getIndex(item, listOptions);
        }
        return '';
    });

    const renderListItem = (item: ItemDto, index: number, itemIndex: number) => {
        return (
            <List
                key={`${item.Id}-${itemIndex}`}
                index={index}
                itemIndex={startIndex + itemIndex}
                item={item}
                listOptions={listOptions}
            />
        );
    };

    return (
        <>
            {Object.entries(groupedData).map(
                ([itemGroupTitle, getItems], index) => (
                    // eslint-disable-next-line react/no-array-index-key
                    <Box key={index}>
                        {itemGroupTitle && (
                            <ListGroupHeaderWrapper index={index}>
                                {itemGroupTitle}
                            </ListGroupHeaderWrapper>
                        )}
                        {getItems.map(({ item, itemIndex }) => renderListItem(item, index, itemIndex))}
                    </Box>
                )
            )}
        </>
    );
};

export default Lists;
