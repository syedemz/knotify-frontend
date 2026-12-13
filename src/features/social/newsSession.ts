/**
 * In-memory scroll positions of the news lists (story 18.F5.2).
 *
 * Only the visible subtab is mounted, so a list loses its scroll offset when
 * the user switches tab. This store keeps the last offset per category for
 * {@link NEWS_KEEP_MS}, matching how long React Query keeps the pages. It is
 * never written to device storage and is gone when the app closes.
 *
 * @module features/social/newsSession
 */

import type { NewsCategory } from '@/types/api/News';

/** How long a left list keeps its pages and position: 10 minutes. */
export const NEWS_KEEP_MS = 10 * 60 * 1000;

interface SavedPosition {
  readonly offset: number;
  readonly savedAt: number;
}

const positions = new Map<NewsCategory, SavedPosition>();

/** Remembers where the list of `category` was scrolled to. */
export function saveNewsOffset(category: NewsCategory, offset: number, now: number = Date.now()): void {
  positions.set(category, { offset, savedAt: now });
}

/** The saved offset, or 0 when none was saved or it is older than 10 minutes. */
export function readNewsOffset(category: NewsCategory, now: number = Date.now()): number {
  const saved = positions.get(category);
  if (saved === undefined || now - saved.savedAt > NEWS_KEEP_MS) return 0;
  return saved.offset;
}

/** Forgets every saved position. Used by pull-to-refresh and tests. */
export function clearNewsOffset(category: NewsCategory): void {
  positions.delete(category);
}
