/**
 * Keeps a reel player's WebView on its player page.
 *
 * The YouTube and Instagram embeds draw their own buttons (like, share, the
 * channel name). Tapping one tries to navigate the WebView to youtube.com or a
 * sign-in page, which left an empty, broken page where the reel was. Every load
 * that is not the player itself is refused, so those taps do nothing.
 *
 * Android does not say whether a request is for the top frame, so the check is
 * by address only: the player page and the embed frames it loads stay allowed.
 *
 * @module features/social/reels/playerNavigation
 */

import type { ShouldStartLoadRequest } from 'react-native-webview/lib/WebViewTypes';

/** Builds an `onShouldStartLoadWithRequest` that allows only addresses starting with one of `allowedPrefixes`. */
export function playerLoadGuard(allowedPrefixes: readonly string[]): (request: ShouldStartLoadRequest) => boolean {
  return (request) => {
    const { url } = request;
    if (url.startsWith('about:') || url.startsWith('data:') || url.startsWith('blob:')) return true;
    return allowedPrefixes.some((prefix) => url.startsWith(prefix));
  };
}

/** Frames the YouTube IFrame player loads under its own page. */
export const YOUTUBE_EMBED_PREFIXES: readonly string[] = [
  'https://www.youtube.com/embed/',
  'https://www.youtube-nocookie.com/embed/',
];
