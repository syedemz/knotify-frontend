/**
 * The reels this device has already shown (story 18.F6.2).
 *
 * Only reel ids are stored (`<source>#<external_id>`), at most the last 500,
 * under one AsyncStorage key. No URLs, titles or names. The server keeps no
 * per-user state, so this list is what keeps repeats out of the feed.
 *
 * @module features/social/reels/seenReels
 */

import AsyncStorage from '@react-native-async-storage/async-storage';

/** AsyncStorage key of the seen-reel ids. */
export const SEEN_REELS_KEY = 'reels.seen';

/** How many ids are remembered. */
export const SEEN_REELS_LIMIT = 500;

/** Adds `id` as the most recent entry and keeps the last {@link SEEN_REELS_LIMIT}. */
export function appendSeen(ids: readonly string[], id: string): string[] {
  const next = ids.filter((existing) => existing !== id);
  next.push(id);
  return next.length > SEEN_REELS_LIMIT ? next.slice(next.length - SEEN_REELS_LIMIT) : next;
}

/**
 * Reads the list. A missing or damaged value gives an empty list (the feed then
 * simply shows reels again); a damaged value is logged.
 */
export async function loadSeenReels(): Promise<string[]> {
  const raw = await AsyncStorage.getItem(SEEN_REELS_KEY);
  if (raw === null) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.every((entry) => typeof entry === 'string')) {
      return (parsed as string[]).slice(-SEEN_REELS_LIMIT);
    }
  } catch (error) {
    console.warn('[reels/seenReels] level=WARN message="seen list is not valid JSON, starting empty"', error);
    return [];
  }
  console.warn('[reels/seenReels] level=WARN message="seen list has an unexpected shape, starting empty"');
  return [];
}

/** Writes the list. */
export async function saveSeenReels(ids: readonly string[]): Promise<void> {
  await AsyncStorage.setItem(SEEN_REELS_KEY, JSON.stringify(ids));
}
