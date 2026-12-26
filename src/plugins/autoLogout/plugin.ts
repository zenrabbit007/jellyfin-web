import { playbackManager } from 'components/playback/playbackmanager';
import {
    AUTO_LOGOUT_SETTING_KEY,
    normalizeAutoLogoutMinutes
} from 'constants/autoLogout';
import { ServerConnections } from 'lib/jellyfin-apiclient';
import { currentSettings } from 'scripts/settings/userSettings';
import dashboard from 'utils/dashboard';
import Events from 'utils/events';

const TICK_INTERVAL_MS = 1000;
const POINTER_MOVE_THRESHOLD_PX = 10;
const LOGOUT_WAIT_MS = 3000;
const ACTIVITY_EVENTS = ['keydown', 'pointerdown', 'pointermove', 'wheel', 'touchstart'];

class AutoLogoutPlugin {
    name = 'Auto Logout';
    id = 'autologout';
    type = 'autologout';

    private intervalId?: number;
    private lastActivity = Date.now();
    private lastPointerX?: number;
    private lastPointerY?: number;
    private loggingOut = false;

    constructor() {
        ACTIVITY_EVENTS.forEach(eventName => {
            document.addEventListener(eventName, this.onActivity, { capture: true, passive: true });
        });
        document.addEventListener('visibilitychange', this.checkNow);
        window.addEventListener('focus', this.checkNow);
        window.addEventListener('pageshow', this.checkNow);

        Events.on(ServerConnections, 'localusersignedin', this.onSignedIn);
        Events.on(ServerConnections, 'localusersignedout', this.onSignedOut);
        Events.on(currentSettings, 'change', this.onSettingsChange);

        Events.on(playbackManager, 'playbackstart', this.checkNow);
        Events.on(playbackManager, 'playbackstop', this.onPlaybackStopped);
        Events.on(playbackManager, 'playbackerror', this.onPlaybackStopped);
        Events.on(playbackManager, 'playerchange', this.checkNow);

        this.intervalId = window.setInterval(this.tick, TICK_INTERVAL_MS);
        this.checkNow();
    }

    private onActivity = (event: Event) => {
        if (event.type === 'pointermove') {
            const pointerEvent = event as MouseEvent;

            if (typeof pointerEvent.clientX !== 'number' || typeof pointerEvent.clientY !== 'number') {
                return;
            }

            if (this.lastPointerX !== undefined && this.lastPointerY !== undefined) {
                const dx = Math.abs(pointerEvent.clientX - this.lastPointerX);
                const dy = Math.abs(pointerEvent.clientY - this.lastPointerY);

                // Ignore cursor drift/jitter, like the client's own mouse idle tracker.
                if (dx < POINTER_MOVE_THRESHOLD_PX && dy < POINTER_MOVE_THRESHOLD_PX) {
                    return;
                }
            }

            this.lastPointerX = pointerEvent.clientX;
            this.lastPointerY = pointerEvent.clientY;
        }

        this.noteActivity();
    };

    private onSignedIn = () => {
        this.loggingOut = false;
        this.noteActivity();
        this.tick();
    };

    private onSignedOut = () => {
        this.loggingOut = false;
        this.noteActivity();
    };

    private onSettingsChange = (_event: unknown, name?: string) => {
        if (name !== AUTO_LOGOUT_SETTING_KEY) {
            return;
        }

        this.noteActivity();
        this.tick();
    };

    private onPlaybackStopped = () => {
        this.noteActivity();
        this.tick();
    };

    private checkNow = () => {
        this.tick();
    };

    private noteActivity() {
        this.lastActivity = Date.now();
    }

    private isLoggedIn() {
        const apiClient = ServerConnections.currentApiClient();

        if (typeof apiClient?.isLoggedIn === 'function') {
            return apiClient.isLoggedIn();
        }

        return Boolean(apiClient?.getCurrentUserId?.() && apiClient?.accessToken?.());
    }

    private isPlaying() {
        try {
            return Boolean(playbackManager.isPlaying() && !playbackManager.paused());
        } catch {
            return false;
        }
    }

    private getTimeoutMinutes() {
        return normalizeAutoLogoutMinutes(currentSettings.autoLogoutMinutes());
    }

    private tick = () => {
        if (this.loggingOut || !this.isLoggedIn()) {
            return;
        }

        const now = Date.now();
        const timeoutMinutes = this.getTimeoutMinutes();

        if (timeoutMinutes <= 0) {
            return;
        }

        if (this.isPlaying()) {
            // The desktop client suspends its idle timer during playback.
            this.lastActivity = now;
            return;
        }

        if (now - this.lastActivity >= timeoutMinutes * 60 * 1000) {
            void this.logout();
        }
    };

    destroy() {
        if (this.intervalId !== undefined) {
            window.clearInterval(this.intervalId);
            this.intervalId = undefined;
        }

        ACTIVITY_EVENTS.forEach(eventName => {
            document.removeEventListener(eventName, this.onActivity, { capture: true });
        });
        document.removeEventListener('visibilitychange', this.checkNow);
        window.removeEventListener('focus', this.checkNow);
        window.removeEventListener('pageshow', this.checkNow);

        Events.off(ServerConnections, 'localusersignedin', this.onSignedIn);
        Events.off(ServerConnections, 'localusersignedout', this.onSignedOut);
        Events.off(currentSettings, 'change', this.onSettingsChange);
        Events.off(playbackManager, 'playbackstart', this.checkNow);
        Events.off(playbackManager, 'playbackstop', this.onPlaybackStopped);
        Events.off(playbackManager, 'playbackerror', this.onPlaybackStopped);
        Events.off(playbackManager, 'playerchange', this.checkNow);
    }

    private clearStoredAccessTokens() {
        try {
            const raw = window.localStorage.getItem('jellyfin_credentials');

            if (!raw) {
                return;
            }

            const credentials = JSON.parse(raw);

            if (Array.isArray(credentials?.Servers)) {
                credentials.Servers.forEach((server: Record<string, unknown>) => {
                    server.UserId = null;
                    server.AccessToken = null;
                    server.ExchangeToken = null;
                });
                window.localStorage.setItem('jellyfin_credentials', JSON.stringify(credentials));
            }
        } catch {
            window.localStorage.removeItem('jellyfin_credentials');
        }
    }

    private redirectToLogin() {
        const loginUrl = `${window.location.pathname}${window.location.search}#/login`;
        window.location.replace(loginUrl);
    }

    private async logout() {
        if (this.loggingOut) {
            return;
        }

        this.loggingOut = true;
        console.info('[AutoLogout] Signing out after inactivity');

        let timer: number | undefined;

        try {
            // The router can wait forever on a pending view transition, and a network
            // sign-out request can hang. Do not let either keep the authenticated
            // library view on screen after the timeout has elapsed.
            await Promise.race([
                dashboard.logout(),
                new Promise<void>(resolve => {
                    timer = window.setTimeout(resolve, LOGOUT_WAIT_MS);
                })
            ]);
        } catch (error) {
            console.error('[AutoLogout] Sign out failed, clearing stored credentials', error);
        } finally {
            if (timer !== undefined) {
                window.clearTimeout(timer);
            }
        }

        // Fail closed: guarantee the local token is gone and force a fresh load of
        // the login route so no authenticated view can remain rendered.
        this.clearStoredAccessTokens();
        this.redirectToLogin();
    }
}

export default AutoLogoutPlugin;
