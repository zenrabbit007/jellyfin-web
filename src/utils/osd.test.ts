import { describe, expect, it } from 'vitest';

import { OSD_HIDE_TIMEOUT_MS } from './osd';

describe('osd', () => {
    it('hides the OSD within one second including the fade transition', () => {
        const fadeTransitionMs = 300;

        expect(OSD_HIDE_TIMEOUT_MS).toBeGreaterThan(0);
        expect(OSD_HIDE_TIMEOUT_MS + fadeTransitionMs).toBeLessThanOrEqual(1000);
    });
});
