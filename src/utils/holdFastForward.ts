export const HOLD_FAST_FORWARD_RATE = 2;
export const HOLD_FAST_FORWARD_DELAY_MS = 250;

const HOLD_FAST_FORWARD_IGNORE_SELECTOR = [
    'button',
    'input',
    'textarea',
    'select',
    'a',
    '[role="button"]',
    '[role="slider"]',
    '.videoOsdBottom',
    '.videoOsd-appBar',
    '.upNextContainer',
    '.skinHeader',
    '.dialogContainer',
    '.actionSheet',
    '.toast'
].join(',');

export interface HoldFastForwardPlayer {
    getPlaybackRate?: () => number | null;
    setPlaybackRate?: (value: number) => void;
    setTemporaryPlaybackRate?: (value: number) => boolean;
    restoreTemporaryPlaybackRate?: () => void;
    paused?: () => boolean;
}

interface HoldFastForwardOptions {
    getPlayer: () => HoldFastForwardPlayer | null | undefined;
    canStart?: () => boolean;
    onActivate?: () => void;
    onEnd?: () => void;
}

const canControlPlaybackRate = (player: HoldFastForwardPlayer) => {
    return typeof player.setTemporaryPlaybackRate === 'function'
        || typeof player.setPlaybackRate === 'function';
};

const getRestoreRate = (player: HoldFastForwardPlayer) => {
    let rate: number | null | undefined;

    try {
        rate = player.getPlaybackRate?.();
    } catch {
        rate = null;
    }

    return typeof rate === 'number' && Number.isFinite(rate) && rate > 0 ? rate : 1;
};

export const isHoldFastForwardTarget = (target: EventTarget | null) => {
    if (!(target instanceof Element)) {
        return false;
    }

    return !target.closest(HOLD_FAST_FORWARD_IGNORE_SELECTOR);
};

/**
 * Temporarily speeds up playback while the pointer is held on the video.
 * The temporary rate is kept off the player's reported/stored rate so it
 * cannot leak into playback session reports or the next video.
 */
export class HoldFastForward {
    private pending = false;
    private active = false;
    private timer: number | null = null;
    private player: HoldFastForwardPlayer | null = null;
    private restoreRate = 1;

    constructor(private readonly options: HoldFastForwardOptions) {}

    get isPending() {
        return this.pending;
    }

    get isActive() {
        return this.active;
    }

    start(target: EventTarget | null): boolean {
        if (this.pending || this.active) {
            return false;
        }

        if (!isHoldFastForwardTarget(target)) {
            return false;
        }

        if (this.options.canStart && !this.options.canStart()) {
            return false;
        }

        const player = this.options.getPlayer();
        if (!player || !canControlPlaybackRate(player) || player.paused?.()) {
            return false;
        }

        this.pending = true;
        this.player = player;
        this.restoreRate = getRestoreRate(player);
        this.timer = window.setTimeout(() => {
            this.timer = null;
            this.activate();
        }, HOLD_FAST_FORWARD_DELAY_MS);

        return true;
    }

    end(): boolean {
        if (this.timer !== null) {
            window.clearTimeout(this.timer);
            this.timer = null;
        }

        const wasActive = this.active;
        const player = this.player;

        this.pending = false;
        this.active = false;
        this.player = null;

        if (wasActive && player) {
            if (typeof player.restoreTemporaryPlaybackRate === 'function') {
                player.restoreTemporaryPlaybackRate();
            } else {
                player.setPlaybackRate?.(this.restoreRate);
            }
            this.options.onEnd?.();
        }

        return wasActive;
    }

    private activate() {
        if (!this.pending) {
            return;
        }

        this.pending = false;

        const player = this.player;
        if (
            !player
            || player !== this.options.getPlayer()
            || player.paused?.()
            || (this.options.canStart && !this.options.canStart())
        ) {
            this.player = null;
            return;
        }

        if (typeof player.setTemporaryPlaybackRate === 'function') {
            if (!player.setTemporaryPlaybackRate(HOLD_FAST_FORWARD_RATE)) {
                this.player = null;
                return;
            }
        } else {
            player.setPlaybackRate?.(HOLD_FAST_FORWARD_RATE);
        }

        this.active = true;
        this.options.onActivate?.();
    }
}
