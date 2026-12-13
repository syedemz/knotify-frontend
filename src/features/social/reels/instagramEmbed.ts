/**
 * Instagram's official embed page for one reel (story 18.F6.3).
 *
 * The WebView opens the embed address of the reel. Instagram does not start the
 * video by itself; the page shows Instagram's own play button. When Instagram
 * asks for a login instead, or the page does not load, the preview card is shown.
 *
 * @module features/social/reels/instagramEmbed
 */

import type { Reel } from '@/types/api/Reels';

/** The embed page of an Instagram reel. */
export function instagramEmbedUrl(externalId: string): string {
  return `https://www.instagram.com/reel/${externalId}/embed/`;
}

/** The embed page must finish loading within this time. */
export const EMBED_LOAD_TIMEOUT_MS = 15_000;

/** Wait after the page loads before the page is checked. */
export const EMBED_CHECK_DELAY_MS = 2_000;

/** What the check script reports back. */
export interface EmbedCheckMessage {
  readonly type: 'embedCheck';
  /** The page holds Instagram's video (`EmbedVideo` / `EmbeddedMedia` / a `video` element). */
  readonly hasPlayer: boolean;
}

/**
 * Script injected into the embed page. After a short wait it reports once
 * whether the reel's video is on the page. Instagram's markup is not a contract,
 * so the rule is deliberately positive: anything that is not the video (the
 * "link may be broken" page, a login or sign-up wall, a blank page) gets the
 * preview card. Class names seen on 2026-12-13: `EmbedVideo` and `EmbeddedMedia`
 * for a working reel, `EmbedBrokenMedia` for a removed one.
 */
export function embedCheckScript(): string {
  return `(function(){
setTimeout(function(){
  var hasPlayer=!!document.querySelector('.EmbedVideo,.EmbeddedMedia,video');
  window.ReactNativeWebView.postMessage(JSON.stringify({type:'embedCheck',hasPlayer:hasPlayer}));
},${EMBED_CHECK_DELAY_MS});
})();true;`;
}

const INSTAGRAM_PLACEHOLDER_TITLE = 'Instagram reel';
const INSTAGRAM_PLACEHOLDER_AUTHOR = 'Instagram';
const INSTAGRAM_PLACEHOLDER_AUTHOR_URL = 'https://www.instagram.com/';

/**
 * The title and channel to show under a reel, or `null` where there is nothing
 * real to show. Instagram's public embed gives no title or author, so the
 * backend fills in placeholders for most hand-picked items; those count as absent.
 */
export function reelCredit(reel: Reel): { readonly title: string | null; readonly author: string | null } {
  if (reel.source !== 'instagram') return { title: reel.title, author: reel.author_name };
  const placeholderAuthor =
    reel.author_name === INSTAGRAM_PLACEHOLDER_AUTHOR && reel.author_url === INSTAGRAM_PLACEHOLDER_AUTHOR_URL;
  return {
    title: reel.title === INSTAGRAM_PLACEHOLDER_TITLE ? null : reel.title,
    author: placeholderAuthor ? null : reel.author_name,
  };
}
