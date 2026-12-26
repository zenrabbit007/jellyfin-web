export const AUTO_LOGOUT_SETTING_KEY = 'autoLogoutMinutes';
export const AUTO_LOGOUT_ACTIVITY_KEY = 'jellyfin-autoLogout-lastActivity';
export const DEFAULT_AUTO_LOGOUT_MINUTES = 15;
export const AUTO_LOGOUT_MINUTE_OPTIONS = [0, 5, 10, 15, 30, 60];

// Keep an accidental huge value from disabling the timeout for years.
const MAX_AUTO_LOGOUT_MINUTES = 24 * 60;

/**
 * Normalize a stored auto logout timeout.
 * An empty or invalid value falls back to the default so the privacy timer stays enabled;
 * zero or a negative number disables the timer.
 * @param value Stored setting value.
 * @returns Timeout in minutes.
 */
export function normalizeAutoLogoutMinutes(value: unknown): number {
    if (value === null || value === undefined || value === '') {
        return DEFAULT_AUTO_LOGOUT_MINUTES;
    }

    const minutes = Number(value);

    if (!Number.isFinite(minutes)) {
        return DEFAULT_AUTO_LOGOUT_MINUTES;
    }

    if (minutes <= 0) {
        return 0;
    }

    return Math.min(minutes, MAX_AUTO_LOGOUT_MINUTES);
}
