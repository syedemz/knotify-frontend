/**
 * playerLoadGuard: a reel player's WebView stays on its player page, so taps on
 * the embed's own like / share / channel buttons cannot navigate it away.
 */

import type { ShouldStartLoadRequest } from 'react-native-webview/lib/WebViewTypes';

import { playerLoadGuard, YOUTUBE_EMBED_PREFIXES } from '@/features/social/reels/playerNavigation';
import { PLAYER_BASE_URL } from '@/features/social/reels/reelsPlayerHtml';

function request(url: string): ShouldStartLoadRequest {
  return { url } as ShouldStartLoadRequest;
}

describe('playerLoadGuard', () => {
  const allow = playerLoadGuard([PLAYER_BASE_URL, ...YOUTUBE_EMBED_PREFIXES]);

  it.each([
    PLAYER_BASE_URL,
    'https://www.youtube.com/embed/abc123?autoplay=1',
    'https://www.youtube-nocookie.com/embed/abc123',
    'about:blank',
  ])('given the player or its frames (%s), then the load goes ahead', (url) => {
    expect(allow(request(url))).toBe(true);
  });

  it.each([
    'https://www.youtube.com/shorts/abc123',
    'https://accounts.google.com/ServiceLogin?continue=like',
    'https://m.youtube.com/channel/c1',
    'intent://www.youtube.com/shorts/abc123#Intent;scheme=https;end',
  ])('given a tap that leaves the player (%s), then it is refused', (url) => {
    expect(allow(request(url))).toBe(false);
  });

  it('given an Instagram embed, then only that embed page is allowed', () => {
    const allowEmbed = playerLoadGuard(['https://www.instagram.com/reel/ig1/embed/']);
    expect(allowEmbed(request('https://www.instagram.com/reel/ig1/embed/captioned/'))).toBe(true);
    expect(allowEmbed(request('https://www.instagram.com/accounts/login/'))).toBe(false);
  });
});
