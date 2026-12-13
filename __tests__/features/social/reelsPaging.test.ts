/**
 * Pure rules of the reels pager (story 18.F6.2): which page is current, and
 * when a player may exist.
 */

import { settledPageIndex, shouldMountPlayer } from '@/features/social/reels/reelsPaging';
import type { PlayerGate } from '@/features/social/reels/reelsPaging';
import { buildPlayerHtml, PLAYER_BASE_URL, setMutedScript } from '@/features/social/reels/reelsPlayerHtml';

describe('settledPageIndex', () => {
  it('given a scroll that stopped on page 2, then page 2 is current', () => {
    expect(settledPageIndex(1400, 700, 5)).toBe(2);
  });

  it('given an offset past the last page or before the first, then it clamps to the list', () => {
    expect(settledPageIndex(9000, 700, 5)).toBe(4);
    expect(settledPageIndex(-40, 700, 5)).toBe(0);
  });

  it('given an empty list, then the index is 0', () => {
    expect(settledPageIndex(0, 700, 0)).toBe(0);
  });
});

describe('shouldMountPlayer', () => {
  const allowed: PlayerGate = {
    isCurrent: true,
    screenFocused: true,
    appActive: true,
    online: true,
    waitingForTap: false,
  };

  it('given the current page with everything in order, then the player exists', () => {
    expect(shouldMountPlayer(allowed)).toBe(true);
  });

  it.each<[string, Partial<PlayerGate>]>([
    ['another page', { isCurrent: false }],
    ['the Social screen is not focused', { screenFocused: false }],
    ['the app is in the background', { appActive: false }],
    ['the phone is offline', { online: false }],
    ['data saver waits for a tap', { waitingForTap: true }],
  ])('given %s, then there is no player', (_label, change) => {
    expect(shouldMountPlayer({ ...allowed, ...change })).toBe(false);
  });
});

describe('player page', () => {
  it('given a video id, then the page uses the IFrame API, the app id as origin and plays with sound', () => {
    const html = buildPlayerHtml('abc123', false);
    expect(PLAYER_BASE_URL).toBe('https://com.knotify.app');
    expect(html).toContain('https://www.youtube.com/iframe_api');
    expect(html).toContain("videoId:'abc123'");
    expect(html).toContain("origin:'https://com.knotify.app'");
    expect(html).toContain('autoplay:1');
    expect(html).not.toContain('e.target.mute();');
  });

  it('given a muted start, then the page mutes the player before it plays', () => {
    expect(buildPlayerHtml('abc123', true)).toContain('e.target.mute();');
  });

  it('given a mute change, then the script calls setMuted with it', () => {
    expect(setMutedScript(true)).toContain('setMuted(true)');
    expect(setMutedScript(false)).toContain('setMuted(false)');
  });
});
