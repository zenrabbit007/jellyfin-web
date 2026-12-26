import FormControl from '@mui/material/FormControl';
import FormHelperText from '@mui/material/FormHelperText';
import InputLabel from '@mui/material/InputLabel';
import MenuItem from '@mui/material/MenuItem';
import Select, { SelectChangeEvent } from '@mui/material/Select';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import React from 'react';

import { AUTO_LOGOUT_MINUTE_OPTIONS } from 'constants/autoLogout';
import globalize from 'lib/globalize';

import type { DisplaySettingsValues } from '../types/displaySettingsValues';

interface PrivacyPreferencesProps {
    onChange: (event: SelectChangeEvent) => void;
    values: DisplaySettingsValues;
}

export function PrivacyPreferences({ onChange, values }: Readonly<PrivacyPreferencesProps>) {
    return (
        <Stack spacing={3}>
            <Typography variant='h2'>{globalize.translate('HeaderPrivacy')}</Typography>

            <FormControl fullWidth>
                <InputLabel id='display-settings-auto-logout-label'>{globalize.translate('LabelAutoLogoutTimer')}</InputLabel>
                <Select
                    aria-describedby='display-settings-auto-logout-description'
                    inputProps={{
                        name: 'autoLogoutMinutes'
                    }}
                    labelId='display-settings-auto-logout-label'
                    onChange={onChange}
                    value={String(values.autoLogoutMinutes)}
                >
                    {AUTO_LOGOUT_MINUTE_OPTIONS.map(minutes => (
                        <MenuItem key={minutes} value={String(minutes)}>
                            {minutes === 0 ?
                                globalize.translate('Disabled') :
                                globalize.translate('ValueMinutes', minutes)}
                        </MenuItem>
                    ))}
                </Select>
                <FormHelperText id='display-settings-auto-logout-description'>
                    {globalize.translate('LabelAutoLogoutTimerHelp')}
                </FormHelperText>
            </FormControl>
        </Stack>
    );
}
