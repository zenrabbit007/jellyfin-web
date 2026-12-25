import React, { FC, useCallback, useEffect, useMemo, useState } from 'react';
import NavigateBeforeIcon from '@mui/icons-material/NavigateBefore';
import NavigateNextIcon from '@mui/icons-material/NavigateNext';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import ButtonGroup from '@mui/material/ButtonGroup';
import Typography from '@mui/material/Typography';
import useMediaQuery from '@mui/material/useMediaQuery';

import globalize from 'lib/globalize';
import type { LibraryViewSettings } from 'types/library';

interface PaginationProps {
    setLibraryViewSettings: React.Dispatch<React.SetStateAction<LibraryViewSettings>>
    index: number
    pageSize: number
    total: number
    disabled?: boolean
}

const Pagination: FC<PaginationProps> = ({
    setLibraryViewSettings,
    index,
    pageSize,
    total,
    disabled
}) => {
    const isSmallScreen = useMediaQuery(t => t.breakpoints.up('sm'));
    const effectivePageSize = Math.max(1, pageSize);
    const totalPages = Math.max(1, Math.ceil(total / effectivePageSize));
    const currentPage = Math.min(
        totalPages,
        Math.max(1, Math.floor(index / effectivePageSize) + 1)
    );
    const [pageInput, setPageInput] = useState(String(currentPage));

    useEffect(() => {
        setPageInput(String(currentPage));
    }, [currentPage]);

    const goToPage = useCallback((pageNumber: number) => {
        const targetPage = Math.min(totalPages, Math.max(1, pageNumber));
        if (targetPage === currentPage) {
            return;
        }

        setLibraryViewSettings((prevState) => ({
            ...prevState,
            StartIndex: (targetPage - 1) * effectivePageSize
        }));
        window.scrollTo(0, 0);
    }, [currentPage, effectivePageSize, setLibraryViewSettings, totalPages]);

    const onNextPageClick = useCallback(() => {
        setLibraryViewSettings((prevState) => ({
            ...prevState,
            StartIndex: index + effectivePageSize
        }));
        window.scrollTo(0, 0);
    }, [index, effectivePageSize, setLibraryViewSettings]);

    const onPreviousPageClick = useCallback(() => {
        setLibraryViewSettings((prevState) => ({
            ...prevState,
            StartIndex: Math.max(0, index - effectivePageSize)
        }));
        window.scrollTo(0, 0);
    }, [index, effectivePageSize, setLibraryViewSettings]);

    const commitPageInput = useCallback(() => {
        const parsedPage = Number.parseInt(pageInput, 10);
        if (Number.isNaN(parsedPage)) {
            setPageInput(String(currentPage));
            return;
        }

        const targetPage = Math.min(totalPages, Math.max(1, parsedPage));
        setPageInput(String(targetPage));
        goToPage(targetPage);
    }, [currentPage, goToPage, pageInput, totalPages]);

    const onPageInputKeyDown = useCallback((event: React.KeyboardEvent<HTMLInputElement>) => {
        if (event.key === 'Enter') {
            event.preventDefault();
            commitPageInput();
        } else if (event.key === 'Escape') {
            event.preventDefault();
            event.stopPropagation();
            setPageInput(String(currentPage));
        } else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
            event.preventDefault();
            event.stopPropagation();
            const parsedPage = Number.parseInt(pageInput, 10);
            const basePage = Number.isNaN(parsedPage) ?
                currentPage :
                Math.min(totalPages, Math.max(1, parsedPage));
            const targetPage = Math.min(
                totalPages,
                Math.max(1, basePage + (event.key === 'ArrowUp' ? 1 : -1))
            );
            setPageInput(String(targetPage));
            goToPage(targetPage);
        }
    }, [commitPageInput, currentPage, goToPage, pageInput, totalPages]);

    const pageInputWidth = useMemo(
        () => `${Math.max(2, String(totalPages).length)}ch`,
        [totalPages]
    );

    return (
        <ButtonGroup
            color='inherit'
            variant='text'
            size={isSmallScreen ? undefined : 'small'}
        >
            <Button
                title={globalize.translate('Previous')}
                disabled={disabled || index == 0}
                onClick={onPreviousPageClick}
            >
                <NavigateBeforeIcon />
            </Button>

            <Box
                sx={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 0.5,
                    px: 1,
                    borderLeft: '1px solid',
                    borderRight: '1px solid',
                    borderColor: 'divider',
                    color: 'inherit'
                }}
            >
                <Typography
                    component='label'
                    htmlFor='library-page-number'
                    variant='body2'
                    sx={{ whiteSpace: 'nowrap', color: 'text.secondary' }}
                >
                    {globalize.translate('LabelPage')}
                </Typography>
                <Box
                    component='input'
                    id='library-page-number'
                    type='text'
                    inputMode='numeric'
                    pattern='[0-9]*'
                    value={pageInput}
                    disabled={disabled}
                    aria-label={globalize.translate('GoToPage')}
                    title={globalize.translate('GoToPage')}
                    onChange={(event: React.ChangeEvent<HTMLInputElement>) => {
                        setPageInput(event.target.value.replace(/\D/g, ''));
                    }}
                    onKeyDown={onPageInputKeyDown}
                    onBlur={commitPageInput}
                    onFocus={(event: React.FocusEvent<HTMLInputElement>) => event.currentTarget.select()}
                    sx={{
                        width: pageInputWidth,
                        px: 0.5,
                        py: 0.25,
                        border: '1px solid',
                        borderColor: 'divider',
                        borderRadius: 1,
                        bgcolor: 'action.hover',
                        color: 'inherit',
                        font: 'inherit',
                        fontSize: '0.875rem',
                        lineHeight: 1.4,
                        textAlign: 'center',
                        outline: 'none',
                        '&:focus-visible': {
                            borderColor: 'primary.main'
                        },
                        '&:disabled': {
                            opacity: 0.5
                        }
                    }}
                />
                <Typography
                    component='span'
                    variant='body2'
                    sx={{ whiteSpace: 'nowrap', color: 'text.secondary' }}
                >
                    / {totalPages}
                </Typography>
            </Box>

            <Button
                title={globalize.translate('Next')}
                disabled={disabled || index + effectivePageSize >= total}
                onClick={onNextPageClick}
            >
                <NavigateNextIcon />
            </Button>
        </ButtonGroup>
    );
};

export default Pagination;
