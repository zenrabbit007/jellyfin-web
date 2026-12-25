import React, { FC, useCallback, useEffect, useMemo, useState } from 'react';
import NavigateBeforeIcon from '@mui/icons-material/NavigateBefore';
import NavigateNextIcon from '@mui/icons-material/NavigateNext';
import Box from '@mui/material/Box';
import Chip from '@mui/material/Chip';
import IconButton from '@mui/material/IconButton';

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
        <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.25 }}>
            <IconButton
                size='small'
                color='inherit'
                title={globalize.translate('Previous')}
                aria-label={globalize.translate('Previous')}
                disabled={disabled || index == 0}
                onClick={onPreviousPageClick}
            >
                <NavigateBeforeIcon />
            </IconButton>

            <Chip
                label={
                    <Box
                        component='label'
                        htmlFor='library-page-number'
                        sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}
                    >
                        <Box component='span' sx={{ color: 'text.secondary' }}>
                            {globalize.translate('LabelPage')}
                        </Box>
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
                                p: 0,
                                py: 0.25,
                                border: 0,
                                borderBottom: '1px solid transparent',
                                borderRadius: 0,
                                bgcolor: 'transparent',
                                color: 'inherit',
                                font: 'inherit',
                                fontWeight: 700,
                                lineHeight: 1.2,
                                textAlign: 'center',
                                outline: 'none',
                                '&:hover': {
                                    borderBottomColor: 'text.secondary'
                                },
                                '&:focus': {
                                    borderBottomColor: 'primary.main'
                                },
                                '&:disabled': {
                                    opacity: 0.5
                                }
                            }}
                        />
                        <Box component='span' sx={{ color: 'text.secondary' }}>
                            / {totalPages}
                        </Box>
                    </Box>
                }
                sx={{
                    height: 32,
                    '& .MuiChip-label': {
                        display: 'flex',
                        alignItems: 'center',
                        px: 1.5
                    }
                }}
            />

            <IconButton
                size='small'
                color='inherit'
                title={globalize.translate('Next')}
                aria-label={globalize.translate('Next')}
                disabled={disabled || index + effectivePageSize >= total}
                onClick={onNextPageClick}
            >
                <NavigateNextIcon />
            </IconButton>
        </Box>
    );
};

export default Pagination;
