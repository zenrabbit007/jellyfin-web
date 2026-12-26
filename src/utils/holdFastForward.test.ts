import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
    HOLD_FAST_FORWARD_DELAY_MS,
    HOLD_FAST_FORWARD_RATE,
    HoldFastForward,
    type HoldFastForwardPlayer,
    isHoldFastForwardTarget
} from './holdFastForward';

const createPlayer = (rate = 1) => {
    const player = {
        playbackRate: rate,
        reportedRate: rate,
        paused: vi.fn(() => false),
        getPlaybackRate: vi.fn(() => player.playbackRate),
        setPlaybackRate: vi.fn((value: number) => {
            player.playbackRate = value;
            player.reportedRate = value;
        }),
        setTemporaryPlaybackRate: vi.fn((value: number) => {
            player.playbackRate = value;
            return true;
        }),
        restoreTemporaryPlaybackRate: vi.fn(() => {
            player.playbackRate = player.reportedRate;
        }),
        getPlaybackRateForReporting: vi.fn(() => player.reportedRate)
    };

    return player;
};

describe('holdFastForward', () => {
    beforeEach(() => {
        vi.useFakeTimers();
    });

    afterEach(() => {
        vi.useRealTimers();
        document.body.innerHTML = '';
    });

    it('ignores controls and OSD chrome but allows the video surface', () => {
        const video = document.createElement('video');
        const button = document.createElement('button');
        const osd = document.createElement('div');
        const osdBottom = document.createElement('div');
        osdBottom.className = 'videoOsdBottom';
        osd.appendChild(osdBottom);
        const slider = document.createElement('div');
        slider.setAttribute('role', 'slider');

        expect(isHoldFastForwardTarget(video)).toBe(true);
        expect(isHoldFastForwardTarget(document.body)).toBe(true);
        expect(isHoldFastForwardTarget(button)).toBe(false);
        expect(isHoldFastForwardTarget(slider)).toBe(false);
        expect(isHoldFastForwardTarget(osdBottom)).toBe(false);
        expect(isHoldFastForwardTarget(osd)).toBe(true);
        expect(isHoldFastForwardTarget(null)).toBe(false);
    });

    it('speeds up only after the hold delay and restores the previous rate on release', () => {
        const player = createPlayer(1.5);
        const onActivate = vi.fn();
        const gesture = new HoldFastForward({
            getPlayer: () => player,
            onActivate
        });

        expect(gesture.start(document.body)).toBe(true);
        expect(gesture.isPending).toBe(true);
        vi.advanceTimersByTime(HOLD_FAST_FORWARD_DELAY_MS - 1);
        expect(player.setTemporaryPlaybackRate).not.toHaveBeenCalled();

        vi.advanceTimersByTime(1);
        expect(gesture.isActive).toBe(true);
        expect(player.setTemporaryPlaybackRate).toHaveBeenCalledWith(HOLD_FAST_FORWARD_RATE);
        expect(player.playbackRate).toBe(HOLD_FAST_FORWARD_RATE);
        expect(player.getPlaybackRateForReporting?.()).toBe(1.5);
        expect(onActivate).toHaveBeenCalledTimes(1);

        expect(gesture.end()).toBe(true);
        expect(player.restoreTemporaryPlaybackRate).toHaveBeenCalledTimes(1);
        expect(player.playbackRate).toBe(1.5);
        expect(player.getPlaybackRateForReporting?.()).toBe(1.5);
        expect(gesture.isActive).toBe(false);
    });

    it('treats a release before the delay as a regular click', () => {
        const player = createPlayer();
        const gesture = new HoldFastForward({ getPlayer: () => player });

        gesture.start(document.body);
        vi.advanceTimersByTime(HOLD_FAST_FORWARD_DELAY_MS - 1);
        expect(gesture.end()).toBe(false);

        vi.advanceTimersByTime(100);
        expect(player.setTemporaryPlaybackRate).not.toHaveBeenCalled();
        expect(player.setPlaybackRate).not.toHaveBeenCalled();
    });

    it('does not start while paused, disabled, or when the player changes', () => {
        const player = createPlayer();
        const gesture = new HoldFastForward({ getPlayer: () => player });

        player.paused.mockReturnValue(true);
        expect(gesture.start(document.body)).toBe(false);

        player.paused.mockReturnValue(false);
        let canStart = false;
        const guarded = new HoldFastForward({
            getPlayer: () => player,
            canStart: () => canStart
        });
        expect(guarded.start(document.body)).toBe(false);

        canStart = true;
        expect(guarded.start(document.body)).toBe(true);
        canStart = false;
        vi.advanceTimersByTime(HOLD_FAST_FORWARD_DELAY_MS);
        expect(player.setTemporaryPlaybackRate).not.toHaveBeenCalled();
        expect(guarded.isActive).toBe(false);

        let currentPlayer: HoldFastForwardPlayer = player;
        const swapped = new HoldFastForward({ getPlayer: () => currentPlayer });
        expect(swapped.start(document.body)).toBe(true);
        currentPlayer = createPlayer();
        vi.advanceTimersByTime(HOLD_FAST_FORWARD_DELAY_MS);
        expect(player.setTemporaryPlaybackRate).not.toHaveBeenCalled();
        expect(swapped.isActive).toBe(false);
    });

    it('cancels a pending hold if playback pauses before activation', () => {
        const player = createPlayer();
        const gesture = new HoldFastForward({ getPlayer: () => player });

        expect(gesture.start(document.body)).toBe(true);
        player.paused.mockReturnValue(true);
        vi.advanceTimersByTime(HOLD_FAST_FORWARD_DELAY_MS);

        expect(player.setTemporaryPlaybackRate).not.toHaveBeenCalled();
        expect(gesture.isActive).toBe(false);
    });

    it('falls back to setPlaybackRate for players without temporary-rate support', () => {
        const player: HoldFastForwardPlayer = {
            getPlaybackRate: vi.fn(() => 1.25),
            setPlaybackRate: vi.fn()
        };
        const gesture = new HoldFastForward({ getPlayer: () => player });

        expect(gesture.start(document.body)).toBe(true);
        vi.advanceTimersByTime(HOLD_FAST_FORWARD_DELAY_MS);
        expect(player.setPlaybackRate).toHaveBeenCalledWith(HOLD_FAST_FORWARD_RATE);

        gesture.end();
        expect(player.setPlaybackRate).toHaveBeenLastCalledWith(1.25);
    });
});
