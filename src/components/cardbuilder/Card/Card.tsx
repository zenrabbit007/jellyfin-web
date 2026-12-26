import React, { type FC } from 'react';
import useCard from './useCard';
import CardWrapper from './CardWrapper';
import CardBox from './CardBox';

import type { CardOptions } from 'types/cardOptions';
import type { ItemDto } from 'types/base/models/item-dto';

interface CardProps {
    item: ItemDto;
    cardOptions: CardOptions;
    itemIndex?: number;
}

const Card: FC<CardProps> = ({ item, cardOptions, itemIndex }) => {
    const { getCardWrapperProps, getCardBoxProps } = useCard({ item, cardOptions, itemIndex } );
    const cardWrapperProps = getCardWrapperProps();
    const cardBoxProps = getCardBoxProps();
    return (
        <CardWrapper {...cardWrapperProps}>
            <CardBox {...cardBoxProps} />
        </CardWrapper>
    );
};

export default Card;
