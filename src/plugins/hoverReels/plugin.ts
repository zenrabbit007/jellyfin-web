import { ServerConnections } from 'lib/jellyfin-apiclient';

const DWELL_MS = 300;
const MOVING_PX = 6;
const LEAVE_GRACE_MS = 120;
const RETRY_FAILED_MS = 60000;
const FETCH_TIMEOUT_MS = 15000;
const CACHE_LIMIT = 12;
const CARD_SELECTOR = '.card[data-id]';
const VIDEO_TYPES = new Set(['Movie', 'Episode', 'Video', 'MusicVideo', 'Trailer']);
const OVERLAY_CLASS = 'hover-reel-overlay';
const VISIBLE_CLASS = 'hover-reel-visible';
const LOADING_CLASS = 'hover-reel-loading';
const STYLE_ID = 'hover-reel-style';

const STYLE = `
.${OVERLAY_CLASS} {
    position: absolute;
    top: 0;
    left: 0;
    width: 100%;
    height: 100%;
    overflow: hidden;
    background: #000;
    opacity: 0;
    transition: opacity 180ms ease-out;
    pointer-events: none;
    z-index: 2;
}
.${OVERLAY_CLASS}.${VISIBLE_CLASS} { opacity: 1; }
.${OVERLAY_CLASS}.${LOADING_CLASS} { background: transparent; opacity: 1; }
.${OVERLAY_CLASS}.${LOADING_CLASS}::after {
    content: '';
    position: absolute;
    left: 0;
    bottom: 0;
    height: 3px;
    width: 100%;
    background: linear-gradient(90deg, transparent, #fff, transparent);
    animation: hover-reel-loading 1s linear infinite;
}
.${OVERLAY_CLASS} video {
    position: absolute;
    top: 0;
    left: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
    background: #000;
}
@keyframes hover-reel-loading {
    from { transform: translateX(-100%); }
    to { transform: translateX(100%); }
}
`;

interface CardItem {
    id: string
    key: string
}

function isEnabled() {
    try {
        return window.localStorage.getItem('hoverReels') !== 'off';
    } catch {
        return true;
    }
}

function debugEnabled() {
    try {
        return window.localStorage.getItem('hoverReelsDebug') === '1';
    } catch {
        return false;
    }
}

function injectStyle() {
    if (document.getElementById(STYLE_ID)) {
        return;
    }
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = STYLE;
    document.head.appendChild(style);
}

class HoverReelsPlugin {
    name = 'Hover Reels';
    id = 'hoverreels';
    type = 'hoverreels';

    private cache = new Map<string, string>();
    private failed = new Map<string, number>();

    private hoverCard: HTMLElement | null = null;
    private previewCard: HTMLElement | null = null;
    private overlay: HTMLElement | null = null;
    private overlayCard: HTMLElement | null = null;
    private video: HTMLVideoElement | null = null;
    private shownKey: string | null = null;
    private pendingKey: string | null = null;

    private pointerX = 0;
    private pointerY = 0;
    private lastMoveX = 0;
    private lastMoveY = 0;
    private dwellTimer: number | undefined = undefined;
    private leaveTimer: number | undefined = undefined;

    constructor() {
        injectStyle();
        document.addEventListener('pointerover', this.onPointerOver, true);
        document.addEventListener('pointerout', this.onPointerOut, true);
        document.addEventListener('pointermove', this.onPointerMove, true);
        document.addEventListener('pointerdown', this.onInterrupt, true);
        document.addEventListener('wheel', this.onInterrupt, { capture: true, passive: true });
        document.addEventListener('scroll', this.onInterrupt, { capture: true, passive: true });
        document.addEventListener('viewshow', this.stopAll);
        document.addEventListener('viewhide', this.stopAll);
        window.addEventListener('blur', this.onInterrupt);
        window.addEventListener('hashchange', this.stopAll);
        window.addEventListener('popstate', this.stopAll);
        document.addEventListener('visibilitychange', this.onVisibility);
        this.debug('Hover Reels: installed');
    }

    private debug(message: string) {
        if (debugEnabled()) {
            console.info(message);
        }
    }

    private onVisibility = () => {
        if (document.hidden) {
            this.stopAll();
        }
    };

    // ------------------------------------------------------------------ pointer

    private onPointerOver = (event: PointerEvent) => {
        this.trackPointer(event);
        const card = this.cardAt(this.pointerX, this.pointerY);
        if (!card) {
            return;
        }
        this.setHoverCard(card);
    };

    private onPointerOut = (event: PointerEvent) => {
        this.trackPointer(event);
        if (!this.hoverCard) {
            return;
        }
        const related = event.relatedTarget;
        const next = related instanceof Element ? related.closest<HTMLElement>(CARD_SELECTOR) : null;
        if (next === this.hoverCard) {
            return;
        }
        this.cancelLeave();
        this.leaveTimer = window.setTimeout(() => {
            this.leaveTimer = undefined;
            this.recheckHover();
        }, LEAVE_GRACE_MS);
    };

    private recheckHover() {
        const card = this.cardAt(this.pointerX, this.pointerY);
        if (card === this.hoverCard) {
            return;
        }
        this.setHoverCard(card);
    }

    private onPointerMove = (event: PointerEvent) => {
        this.trackPointer(event);
        if (this.dwellTimer === undefined) {
            return;
        }
        if (Math.abs(event.clientX - this.lastMoveX) < MOVING_PX
            && Math.abs(event.clientY - this.lastMoveY) < MOVING_PX) {
            return;
        }
        this.lastMoveX = event.clientX;
        this.lastMoveY = event.clientY;
        this.armDwell();
    };

    private onInterrupt = (event: Event) => {
        this.stopAll();
        const type = event.type;
        if (type !== 'scroll' && type !== 'wheel') {
            return;
        }
        this.leaveTimer = window.setTimeout(() => {
            this.leaveTimer = undefined;
            this.setHoverCard(this.cardAt(this.pointerX, this.pointerY));
        }, LEAVE_GRACE_MS);
    };

    private trackPointer(event: PointerEvent) {
        if (typeof event.clientX === 'number' && typeof event.clientY === 'number') {
            this.pointerX = event.clientX;
            this.pointerY = event.clientY;
        }
    }

    private cardAt(x: number, y: number): HTMLElement | null {
        let stack: Element[];
        if (typeof document.elementsFromPoint === 'function') {
            stack = document.elementsFromPoint(x, y);
        } else {
            const element = document.elementFromPoint(x, y);
            stack = element ? [element] : [];
        }

        for (const element of stack) {
            const card = this.findCard(element);
            if (card) {
                return card;
            }
        }

        if (this.hoverCard) {
            const box = this.hoverCard.getBoundingClientRect();
            if (x >= box.left && x <= box.right && y >= box.top && y <= box.bottom) {
                return this.hoverCard;
            }
        }
        return null;
    }

    private findCard(target: EventTarget | Element | null): HTMLElement | null {
        if (!(target instanceof Element)) {
            return null;
        }
        return target.closest<HTMLElement>(CARD_SELECTOR);
    }

    private cardItem(card: HTMLElement): CardItem | null {
        const id = card.getAttribute('data-id');
        if (!id) {
            return null;
        }
        const mediaType = card.getAttribute('data-mediatype');
        const type = card.getAttribute('data-type');
        if (mediaType !== 'Video' && !(mediaType === null && type !== null && VIDEO_TYPES.has(type))) {
            return null;
        }
        const serverId = card.getAttribute('data-serverid');
        return { id, key: serverId ? `${serverId}:${id}` : id };
    }

    private setHoverCard(card: HTMLElement | null) {
        if (card === this.hoverCard) {
            return;
        }
        this.hoverCard = card;
        this.cancelDwell();
        this.cancelLeave();

        if (!card) {
            this.leaveTimer = window.setTimeout(() => {
                this.leaveTimer = undefined;
                this.hidePreview();
            }, LEAVE_GRACE_MS);
            return;
        }

        if (this.previewCard && this.previewCard !== card) {
            const sameItem = this.cardItem(this.previewCard)?.key === this.cardItem(card)?.key;
            if (sameItem) {
                this.adoptCard(card);
            } else {
                this.hidePreview();
            }
        }

        this.lastMoveX = this.pointerX;
        this.lastMoveY = this.pointerY;
        this.armDwell();
    }

    private armDwell() {
        this.cancelDwell();
        const card = this.hoverCard;
        this.dwellTimer = window.setTimeout(() => {
            this.dwellTimer = undefined;
            void this.startPreview(card);
        }, DWELL_MS);
    }

    private cancelDwell() {
        if (this.dwellTimer !== undefined) {
            window.clearTimeout(this.dwellTimer);
            this.dwellTimer = undefined;
        }
    }

    private cancelLeave() {
        if (this.leaveTimer !== undefined) {
            window.clearTimeout(this.leaveTimer);
            this.leaveTimer = undefined;
        }
    }

    private hoveredCard(itemKey: string): HTMLElement | null {
        if (this.hoverCard && this.cardItem(this.hoverCard)?.key === itemKey) {
            return this.hoverCard;
        }
        const under = this.cardAt(this.pointerX, this.pointerY);
        if (under && this.cardItem(under)?.key === itemKey) {
            this.cancelDwell();
            this.cancelLeave();
            this.hoverCard = under;
            return under;
        }
        return null;
    }

    // ------------------------------------------------------------------ preview

    private async startPreview(card: HTMLElement | null) {
        if (!card || card !== this.hoverCard || !isEnabled()) {
            return;
        }
        const item = this.cardItem(card);
        if (!item) {
            return;
        }
        if (this.shownKey === item.key && this.video) {
            if (this.previewCard !== card) {
                this.adoptCard(card);
            }
            return;
        }
        if (this.pendingKey === item.key) {
            if (!this.overlay) {
                this.showLoading(card);
            }
            return;
        }

        const cached = this.cache.get(item.key);
        if (cached) {
            this.debug(`Hover Reels: cached ${item.key}`);
            this.showReel(card, item.key, cached);
            return;
        }

        if (this.recentlyFailed(item.key)) {
            return;
        }

        await this.loadReel(card, item);
    }

    private async loadReel(card: HTMLElement, item: CardItem) {
        this.showLoading(card);
        this.pendingKey = item.key;

        try {
            const objectUrl = await this.fetchReel(item.id);
            this.store(item.key, objectUrl);
            if (this.pendingKey === item.key) {
                this.pendingKey = null;
            }
            const cardNow = this.hoveredCard(item.key);
            if (cardNow) {
                this.showReel(cardNow, item.key, objectUrl);
            }
        } catch (error) {
            if (this.pendingKey === item.key) {
                this.pendingKey = null;
            }
            this.markFailed(item.key);
            this.debug(`Hover Reels: failed ${item.key}: ${String(error)}`);
            if (this.hoverCard && this.cardItem(this.hoverCard)?.key === item.key) {
                this.hidePreview();
            }
        }
    }

    private async fetchReel(itemId: string): Promise<string> {
        const apiClient = ServerConnections.currentApiClient();
        if (!apiClient) {
            throw new Error('no ApiClient');
        }
        const token = apiClient.accessToken();
        const params: Record<string, string> = {};
        if (token) {
            params.ApiKey = token;
        }
        const url = apiClient.getUrl(`Videos/${itemId}/Reel`, params);

        // eslint-disable-next-line compat/compat
        const controller = new AbortController();
        const timer = window.setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
        try {
            const response = await fetch(url, {
                credentials: 'same-origin',
                signal: controller.signal
            });
            if (!response.ok) {
                throw new Error(`HTTP ${response.status}`);
            }
            const blob = await response.blob();
            if (!blob.size) {
                throw new Error('empty reel');
            }
            return URL.createObjectURL(blob);
        } finally {
            window.clearTimeout(timer);
        }
    }

    private showLoading(card: HTMLElement) {
        this.removeVideo();
        this.previewCard = card;
        this.shownKey = null;
        const overlay = this.ensureOverlay(card);
        overlay.classList.remove(VISIBLE_CLASS);
        overlay.classList.add(LOADING_CLASS);
    }

    private showReel(card: HTMLElement, itemKey: string, objectUrl: string) {
        this.removeVideo();
        const overlay = this.ensureOverlay(card);
        overlay.classList.remove(LOADING_CLASS);

        const video = document.createElement('video');
        video.muted = true;
        video.loop = true;
        video.playsInline = true;
        video.autoplay = true;
        video.setAttribute('muted', '');
        video.setAttribute('playsinline', '');
        video.preload = 'auto';
        video.src = objectUrl;

        video.addEventListener('canplay', () => {
            if (this.video === video) {
                overlay.classList.add(VISIBLE_CLASS);
                void video.play().catch(() => { /* autoplay may be blocked */ });
            }
        });
        video.addEventListener('error', () => {
            if (this.video === video) {
                this.markFailed(itemKey);
                this.hidePreview();
            }
        });

        overlay.appendChild(video);
        this.video = video;
        this.previewCard = card;
        this.shownKey = itemKey;

        void video.play().catch(() => { /* autoplay may be blocked */ });
    }

    private adoptCard(card: HTMLElement) {
        const previous = this.overlay;
        const video = this.video;
        const wasLoading = previous?.classList.contains(LOADING_CLASS) === true;
        const wasVisible = previous?.classList.contains(VISIBLE_CLASS) === true;

        this.overlay = null;
        this.overlayCard = null;
        const overlay = this.ensureOverlay(card);
        overlay.classList.toggle(LOADING_CLASS, wasLoading && !video);
        overlay.classList.toggle(VISIBLE_CLASS, wasVisible || !!video);

        if (video) {
            overlay.appendChild(video);
        }
        if (previous && previous !== overlay) {
            previous.remove();
        }
        this.previewCard = card;
    }

    private ensureOverlay(card: HTMLElement): HTMLElement {
        if (this.overlay && this.overlayCard === card && this.overlay.isConnected) {
            return this.overlay;
        }
        this.removeOverlay();

        const image = card.querySelector<HTMLElement>('.cardImageContainer');
        const container = card.querySelector<HTMLElement>('.cardScalable') || image || card;
        if (window.getComputedStyle(container).position === 'static') {
            container.style.position = 'relative';
        }

        const overlay = document.createElement('div');
        overlay.className = OVERLAY_CLASS;
        const radius = image ? window.getComputedStyle(image).borderRadius : '';
        if (radius && radius !== '0px') {
            overlay.style.borderRadius = radius;
        }
        container.appendChild(overlay);
        this.overlay = overlay;
        this.overlayCard = card;
        return overlay;
    }

    private hidePreview() {
        this.removeVideo();
        this.removeOverlay();
        this.previewCard = null;
        this.shownKey = null;
    }

    private removeVideo() {
        if (this.video) {
            const video = this.video;
            this.video = null;
            video.pause();
            video.removeAttribute('src');
            try {
                video.load();
            } catch {
                // Ignore teardown errors.
            }
            video.remove();
        }
    }

    private removeOverlay() {
        if (this.overlay) {
            this.overlay.remove();
            this.overlay = null;
            this.overlayCard = null;
        }
    }

    private stopAll = () => {
        this.hoverCard = null;
        this.cancelDwell();
        this.cancelLeave();
        this.hidePreview();
    };

    // ------------------------------------------------------------------ cache

    private store(itemKey: string, objectUrl: string) {
        this.cache.set(itemKey, objectUrl);
        while (this.cache.size > CACHE_LIMIT) {
            const oldestKey = this.cache.keys().next().value;
            if (oldestKey === undefined) {
                break;
            }
            const oldestUrl = this.cache.get(oldestKey);
            this.cache.delete(oldestKey);
            if (oldestKey !== this.shownKey && oldestUrl) {
                URL.revokeObjectURL(oldestUrl);
            }
        }
    }

    private markFailed(itemKey: string) {
        this.failed.set(itemKey, window.performance?.now?.() ?? Date.now());
    }

    private recentlyFailed(itemKey: string) {
        const at = this.failed.get(itemKey);
        if (at === undefined) {
            return false;
        }
        const now = window.performance?.now?.() ?? Date.now();
        if (now - at < RETRY_FAILED_MS) {
            return true;
        }
        this.failed.delete(itemKey);
        return false;
    }
}

export default HoverReelsPlugin;
