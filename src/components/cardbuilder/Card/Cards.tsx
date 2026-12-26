import React, { type FC } from 'react';
import { setCardData } from '../cardBuilder';
import Card from './Card';
import type { ItemDto } from 'types/base/models/item-dto';
import type { CardOptions } from 'types/cardOptions';
import '../card.scss';

interface CardsProps {
    items: ItemDto[];
    cardOptions: CardOptions;
    startIndex?: number;
}

const Cards: FC<CardsProps> = ({ items, cardOptions, startIndex = 0 }) => {
    setCardData(items, cardOptions);

    const renderCards = () =>
        items.map((item, index) => (
            <Card
                key={item.Id}
                item={item}
                cardOptions={cardOptions}
                itemIndex={startIndex + index}
            />
        ));

    return <>{renderCards()}</>;
};

export default Cards;
