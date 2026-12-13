/**
 * Pure rules for the reels pager and for when a player may exist
 * (story 18.F6.2). No React, so every rule is tested on its own.
 *
 * @module features/social/reels/reelsPaging
 */

import type { ReelSource } from '@/types/api/Reels';

/** Failures in a row (skipped reels) before the error state with Retry appears. */
export const FAILURE_LIMIT = 3;

/** Reels fetched per page. */
export const REELS_PAGE_SIZE = 10;

/** The next page is requested when this few unseen reels are left ahead. */
export const PREFETCH_AHEAD = 3;

/**
 * Sources the feed can play today. Items from other sources are left out of the
 * list (not counted as failures). Story 18.F6.3 adds `'instagram'` here.
 */
export const PLAYABLE_SOURCES: readonly ReelSource[] = ['youtube'];

/**
 * The page a paging scroll settled on. A page counts as the current one only
 * when its scroll offset is reached (fully visible), so a player never starts
 * while two pages are still sharing the screen.
 */
export function settledPageIndex(offsetY: number, pageHeight: number, pageCount: number): number {
  const page = Math.round(offsetY / pageHeight);
  return Math.min(Math.max(page, 0), Math.max(pageCount - 1, 0));
}

/** Inputs of {@link shouldMountPlayer}. */
export interface PlayerGate {
  /** The page is the settled, current one. */
  readonly isCurrent: boolean;
  /** The Social screen is the focused screen (not another tab or a pushed screen). */
  readonly screenFocused: boolean;
  /** The app is in the foreground. */
  readonly appActive: boolean;
  readonly online: boolean;
  /** Data saver is on and the user has not tapped Play for this reel yet. */
  readonly waitingForTap: boolean;
}

/**
 * Whether the page's WebView exists. A player that must stop is unmounted, not
 * paused: that is the one way to be sure no audio continues in the background,
 * and it keeps at most one WebView alive.
 */
export function shouldMountPlayer(gate: PlayerGate): boolean {
  return gate.isCurrent && gate.screenFocused && gate.appActive && gate.online && !gate.waitingForTap;
}
