/**
 * AsyncStorage helper for the persisted bookmark list.
 *
 * Only user ids are stored, under a single key (`dummy.bookmarks`) as a JSON
 * array of strings. A picture never reaches the device storage: signed photo
 * URLs expire, and a clear photo must not outlive the owner's choice to hide
 * it. Names and pictures always come from a fresh `GET /v1/bookmarks`
 * response (see `BookmarksProvider`).
 *
 * **Migration.** Earlier builds stored whole `DummyDeckProfile` objects here,
 * photo fields included. {@link getBookmarkIds} rewrites such a value as ids
 * only the first time it is read, and reports those ids as `legacyIds` so the
 * caller can send them to the server.
 *
 * **Fail-open policy.** Every read is wrapped in a try/catch. On any JSON
 * parse error (corrupt storage), the helper logs `console.warn` and returns an
 * empty list rather than throwing.
 *
 * **Zero React imports.** This module is safe to import from non-React code.
 *
 * @module features/bookmarks/storage/bookmarksStorage
 */

import AsyncStorage from '@react-native-async-storage/async-storage';

// ── Constants ─────────────────────────────────────────────────────────────────

/**
 * The AsyncStorage key under which the bookmarked user ids are persisted.
 *
 * The `dummy.` prefix is kept so a device that still holds the old value
 * under this key is migrated in place.
 */
export const BOOKMARKS_STORAGE_KEY = 'dummy.bookmarks';

// ── Types ─────────────────────────────────────────────────────────────────────

/** Result of {@link getBookmarkIds}. */
export interface StoredBookmarkIds {
  /** All bookmarked user ids, in the order they were added. */
  readonly ids: string[];
  /**
   * Ids that were read from the old whole-profile format. Empty once the
   * stored value has been migrated, so they are reported exactly once.
   */
  readonly legacyIds: string[];
}

// ── Reads ─────────────────────────────────────────────────────────────────────

/**
 * Reads the persisted bookmarked user ids. A value written by an earlier
 * build (an array of profile objects) is rewritten as ids only.
 *
 * Returns empty lists when the key is absent or when the stored value cannot
 * be parsed (fail-open). Never throws.
 */
export async function getBookmarkIds(): Promise<StoredBookmarkIds> {
  const raw = await AsyncStorage.getItem(BOOKMARKS_STORAGE_KEY);
  if (raw === null) {
    return { ids: [], legacyIds: [] };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    console.warn(
      '[bookmarksStorage] getBookmarkIds: failed to parse stored JSON — returning empty list',
    );
    return { ids: [], legacyIds: [] };
  }
  if (!Array.isArray(parsed)) {
    return { ids: [], legacyIds: [] };
  }

  const ids: string[] = [];
  const legacyIds: string[] = [];
  for (const entry of parsed as unknown[]) {
    if (typeof entry === 'string') {
      ids.push(entry);
    } else if (typeof entry === 'object' && entry !== null) {
      const userId = (entry as { user_id?: unknown }).user_id;
      if (typeof userId === 'string') {
        ids.push(userId);
        legacyIds.push(userId);
      }
    }
  }
  const unique = [...new Set(ids)];
  if (legacyIds.length > 0 || unique.length !== ids.length) {
    await saveBookmarkIds(unique);
  }
  return { ids: unique, legacyIds: [...new Set(legacyIds)] };
}

// ── Writes ────────────────────────────────────────────────────────────────────

/** Overwrites the persisted list with the given user ids. */
export async function saveBookmarkIds(ids: readonly string[]): Promise<void> {
  await AsyncStorage.setItem(BOOKMARKS_STORAGE_KEY, JSON.stringify(ids));
}

/**
 * Removes the stored list entirely. Called when the user signs out and by the
 * mock-only teardown checklist.
 */
export async function clearBookmarks(): Promise<void> {
  await AsyncStorage.removeItem(BOOKMARKS_STORAGE_KEY);
}
