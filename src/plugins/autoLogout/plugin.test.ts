import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
    AUTO_LOGOUT_ACTIVITY_KEY,
    AUTO_LOGOUT_SETTING_KEY,
    normalizeAutoLogoutMinutes
} from 'constants/autoLogout';
import Events from 'utils/events';

import AutoLogoutPlugin from './plugin';

const mocks = vi.hoisted(() => ({
    state: {
        loggedIn: true,
        minutes: 15,
        playing: false,
        paused: false,
        logoutResult: undefined as Promise<void> | undefined
    },
    logout: vi.fn(),
    playbackManager: {
        isPlaying: () => mocks.state.playing,
        paused: () => mocks.state.paused
    },
    serverConnections: {
        currentApiClient: () => ({
            isLoggedIn: () => mocks.state.loggedIn
        })
    },
    currentSettings: {
        autoLogoutMinutes: () => mocks.state.minutes
    }
}));

vi.mock('components/playback/playbackmanager', () => ({
    playbackManager: mocks.playbackManager
}));
vi.mock('lib/jellyfin-apiclient', () => ({
    ServerConnections: mocks.serverConnections
}));
vi.mock('scripts/settings/userSettings', () => ({
    currentSettings: mocks.currentSettings
}));
vi.mock('utils/dashboard', () => ({
    default: {
        logout: mocks.logout
    }
}));

async function flushPromises() {
    await Promise.resolve();
    await Promise.resolve();
}

describe('AutoLogoutPlugin', () => {
    let plugin: AutoLogoutPlugin | undefined;
    let redirectToLogin: ReturnType<typeof vi.spyOn>;

    beforeEach(() => {
        vi.useFakeTimers();
        vi.setSystemTime(new Date('2026-01-01T00:00:00Z'));
        mocks.state.loggedIn = true;
        mocks.state.minutes = 15;
        mocks.state.playing = false;
        mocks.state.paused = false;
        mocks.logout.mockReset();
        mocks.logout.mockResolvedValue(undefined);

        const storage = new Map<string, string>();
        Object.defineProperty(window, 'localStorage', {
            configurable: true,
            value: {
                getItem: (key: string) => storage.get(key) ?? null,
                setItem: (key: string, value: string) => { storage.set(key, value); },
                removeItem: (key: string) => { storage.delete(key); },
                clear: () => storage.clear(),
                key: (index: number) => Array.from(storage.keys())[index] ?? null,
                get length() { return storage.size; }
            }
        });

        redirectToLogin = vi
            .spyOn(AutoLogoutPlugin.prototype as unknown as { redirectToLogin: () => void }, 'redirectToLogin')
            .mockImplementation(() => undefined);
    });

    afterEach(() => {
        plugin?.destroy();
        plugin = undefined;
        document.documentElement.style.visibility = '';
        document.documentElement.style.backgroundColor = '';
        vi.useRealTimers();
    });

    it('signs out after the configured idle timeout', async () => {
        plugin = new AutoLogoutPlugin();

        await vi.advanceTimersByTimeAsync(14 * 60 * 1000);
        expect(mocks.logout).not.toHaveBeenCalled();

        await vi.advanceTimersByTimeAsync(60 * 1000);
        await flushPromises();
        expect(mocks.logout).toHaveBeenCalledTimes(1);
    });

    it('does not sign out while disabled', async () => {
        mocks.state.minutes = 0;
        plugin = new AutoLogoutPlugin();

        await vi.advanceTimersByTimeAsync(24 * 60 * 60 * 1000);
        expect(mocks.logout).not.toHaveBeenCalled();
    });

    it('resets the timer on user input', async () => {
        plugin = new AutoLogoutPlugin();

        await vi.advanceTimersByTimeAsync(10 * 60 * 1000);
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown' }));

        await vi.advanceTimersByTimeAsync(14 * 60 * 1000);
        expect(mocks.logout).not.toHaveBeenCalled();

        await vi.advanceTimersByTimeAsync(60 * 1000);
        await flushPromises();
        expect(mocks.logout).toHaveBeenCalledTimes(1);
    });

    it('ignores small pointer jitter', async () => {
        plugin = new AutoLogoutPlugin();

        document.dispatchEvent(new MouseEvent('pointermove', { clientX: 100, clientY: 100 }));
        await vi.advanceTimersByTimeAsync(14 * 60 * 1000);
        document.dispatchEvent(new MouseEvent('pointermove', { clientX: 103, clientY: 102 }));

        await vi.advanceTimersByTimeAsync(60 * 1000);
        await flushPromises();
        expect(mocks.logout).toHaveBeenCalledTimes(1);
    });

    it('suspends the timer during playback and restarts it after playback stops', async () => {
        plugin = new AutoLogoutPlugin();

        mocks.state.playing = true;
        mocks.state.paused = false;
        await vi.advanceTimersByTimeAsync(60 * 60 * 1000);
        expect(mocks.logout).not.toHaveBeenCalled();

        mocks.state.playing = false;
        Events.trigger(mocks.playbackManager, 'playbackstop');
        await vi.advanceTimersByTimeAsync(14 * 60 * 1000);
        expect(mocks.logout).not.toHaveBeenCalled();

        await vi.advanceTimersByTimeAsync(60 * 1000);
        await flushPromises();
        expect(mocks.logout).toHaveBeenCalledTimes(1);
    });

    it('does not suspend while a video is paused', async () => {
        mocks.state.playing = true;
        mocks.state.paused = true;
        plugin = new AutoLogoutPlugin();

        await vi.advanceTimersByTimeAsync(15 * 60 * 1000);
        await flushPromises();
        expect(mocks.logout).toHaveBeenCalledTimes(1);
    });

    it('applies a changed timeout setting', async () => {
        plugin = new AutoLogoutPlugin();

        await vi.advanceTimersByTimeAsync(10 * 60 * 1000);
        mocks.state.minutes = 5;
        Events.trigger(mocks.currentSettings, 'change', [AUTO_LOGOUT_SETTING_KEY]);

        await vi.advanceTimersByTimeAsync(5 * 60 * 1000);
        await flushPromises();
        expect(mocks.logout).toHaveBeenCalledTimes(1);
    });

    it('does not sign out when no user is signed in', async () => {
        mocks.state.loggedIn = false;
        plugin = new AutoLogoutPlugin();

        await vi.advanceTimersByTimeAsync(60 * 60 * 1000);
        expect(mocks.logout).not.toHaveBeenCalled();
    });

    it('forces the login screen after signing out', async () => {
        window.localStorage.setItem('jellyfin_credentials', JSON.stringify({
            Servers: [{ Id: 'server', AccessToken: 'secret', UserId: 'user' }]
        }));
        plugin = new AutoLogoutPlugin();

        await vi.advanceTimersByTimeAsync(15 * 60 * 1000);
        await flushPromises();

        expect(mocks.logout).toHaveBeenCalledTimes(1);
        expect(redirectToLogin).toHaveBeenCalledTimes(1);
        const credentials = JSON.parse(window.localStorage.getItem('jellyfin_credentials') || '{}');
        expect(credentials.Servers[0].AccessToken).toBeNull();
        expect(credentials.Servers[0].UserId).toBeNull();
    });

    it('keeps the session alive when another tab is active', async () => {
        plugin = new AutoLogoutPlugin();

        await vi.advanceTimersByTimeAsync(10 * 60 * 1000);
        window.localStorage.setItem(AUTO_LOGOUT_ACTIVITY_KEY, String(Date.now()));

        await vi.advanceTimersByTimeAsync(10 * 60 * 1000);
        await flushPromises();
        expect(mocks.logout).not.toHaveBeenCalled();

        await vi.advanceTimersByTimeAsync(5 * 60 * 1000);
        await flushPromises();
        expect(mocks.logout).toHaveBeenCalledTimes(1);
    });

    it('redirects when another tab clears the stored credentials', () => {
        plugin = new AutoLogoutPlugin();

        window.dispatchEvent(new StorageEvent('storage', {
            key: 'jellyfin_credentials',
            newValue: JSON.stringify({
                Servers: [{ Id: 'server', AccessToken: null, UserId: null }]
            })
        }));

        expect(redirectToLogin).toHaveBeenCalledTimes(1);
        expect(document.documentElement.style.visibility).toBe('hidden');
    });

    it('clears the token and redirects when router sign-out hangs', async () => {
        mocks.logout.mockReturnValue(new Promise<void>(() => { /* never resolves */ }));
        window.localStorage.setItem('jellyfin_credentials', JSON.stringify({
            Servers: [{ Id: 'server', AccessToken: 'secret', UserId: 'user' }]
        }));
        plugin = new AutoLogoutPlugin();

        await vi.advanceTimersByTimeAsync(15 * 60 * 1000);
        expect(document.documentElement.style.visibility).toBe('hidden');

        await vi.advanceTimersByTimeAsync(3000);
        await flushPromises();

        expect(redirectToLogin).toHaveBeenCalledTimes(1);
        const credentials = JSON.parse(window.localStorage.getItem('jellyfin_credentials') || '{}');
        expect(credentials.Servers[0].AccessToken).toBeNull();
        expect(credentials.Servers[0].UserId).toBeNull();
    });

    it('signs out when the tab becomes visible after the deadline passed', async () => {
        plugin = new AutoLogoutPlugin();

        Object.defineProperty(document, 'visibilityState', {
            configurable: true,
            value: 'hidden'
        });
        // Simulate a suspended timer: move the clock forward without running intervals.
        vi.setSystemTime(new Date('2026-01-01T00:20:00Z'));
        Object.defineProperty(document, 'visibilityState', {
            configurable: true,
            value: 'visible'
        });
        document.dispatchEvent(new Event('visibilitychange'));
        await flushPromises();

        expect(mocks.logout).toHaveBeenCalledTimes(1);
    });
});

describe('normalizeAutoLogoutMinutes', () => {
    it('defaults empty and invalid values to 15 minutes', () => {
        expect(normalizeAutoLogoutMinutes(undefined)).toBe(15);
        expect(normalizeAutoLogoutMinutes(null)).toBe(15);
        expect(normalizeAutoLogoutMinutes('')).toBe(15);
        expect(normalizeAutoLogoutMinutes('nope')).toBe(15);
    });

    it('treats zero and negative values as disabled', () => {
        expect(normalizeAutoLogoutMinutes(0)).toBe(0);
        expect(normalizeAutoLogoutMinutes('0')).toBe(0);
        expect(normalizeAutoLogoutMinutes(-5)).toBe(0);
    });

    it('keeps positive values and clamps huge values', () => {
        expect(normalizeAutoLogoutMinutes('30')).toBe(30);
        expect(normalizeAutoLogoutMinutes(0.25)).toBe(0.25);
        expect(normalizeAutoLogoutMinutes(999999)).toBe(24 * 60);
    });
});
