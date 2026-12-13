/**
 * Bookmarks state, exposed via `useBookmarks()`.
 *
 * **What is stored.** Only the bookmarked user ids are persisted on the device
 * (see `bookmarksStorage`). Names, ages and pictures are never stored: they
 * come from a fresh `GET /v1/bookmarks` response (PUBLIC tier `display_photo`),
 * so an old clear photo cannot survive on the device and a photo the owner has
 * since hidden shows blurred.
 *
 * **Why ids in memory.** AsyncStorage reads are async; render bodies are
 * synchronous. The id list is mirrored in state so `isBookmarked` can be
 * called directly in render bodies without awaiting storage.
 *
 * **Session profiles.** A profile bookmarked from the deck is kept in memory
 * only, so the card shows at once and keeps the deck-only fields the
 * bookmarks endpoint does not return. A server row, when it arrives,
 * replaces its photo.
 *
 * @module state/bookmarks/BookmarksProvider
 */

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';

import { bookmarksApi } from '@/services/api/endpoints';
import { useAuth } from '@/state/auth/AuthProvider';
import { BOOKMARKS_QUERY_KEY } from '@/features/bookmarks/queryKey';
import * as bookmarksStorage from '@/features/bookmarks/storage/bookmarksStorage';
import { toUiDeck } from '@/features/landing/toUiDeck';
import type { DeckRow } from '@/types/api/DeckProfile';
import type { DummyDeckProfile } from '@/types/DummyDeckProfile';

// ── Types ─────────────────────────────────────────────────────────────────────

/** The value exposed by `useBookmarks()`. */
export interface BookmarksContextValue {
  /**
   * The bookmarked profiles, in the order they were bookmarked. A bookmark
   * whose profile has not arrived yet (cold start, before the first
   * response) is left out.
   */
  readonly bookmarks: DummyDeckProfile[];

  /** `true` while the stored ids are being read. */
  readonly loading: boolean;

  /**
   * Bookmarks a profile: stores its id, keeps the profile for this session
   * and tells the server. Idempotent.
   */
  readonly addBookmark: (profile: DummyDeckProfile) => Promise<void>;

  /** Removes the bookmark for `userId` and tells the server. Idempotent. */
  readonly removeBookmark: (userId: string) => Promise<void>;

  /** Synchronous check: `true` if `userId` is currently bookmarked. */
  readonly isBookmarked: (userId: string) => boolean;

  /**
   * Synchronous lookup: the bookmarked profile for `userId`, or `undefined`
   * if it is not bookmarked or has not arrived yet.
   */
  readonly getBookmark: (userId: string) => DummyDeckProfile | undefined;

  /**
   * Called once when a bookmark's signed photo URL no longer loads: fetches
   * a fresh list.
   */
  readonly refreshBookmarks: () => Promise<unknown>;
}

// ── Context ───────────────────────────────────────────────────────────────────

const BookmarksContext = createContext<BookmarksContextValue | undefined>(undefined);

// ── Provider ──────────────────────────────────────────────────────────────────

interface BookmarksProviderProps {
  /** React subtree that can call `useBookmarks()`. */
  readonly children?: React.ReactNode;
}

/**
 * Provider for the bookmarks state. Insert between `OnboardingCompletionProvider`
 * and `NavigationContainer` in `App.tsx` (it needs `AuthProvider` and the
 * query client above it).
 *
 * @param props - {@link BookmarksProviderProps}
 */
export function BookmarksProvider({ children }: BookmarksProviderProps): React.JSX.Element {
  const { status } = useAuth();
  const queryClient = useQueryClient();
  const [ids, setIds] = useState<string[]>([]);
  const [sessionProfiles, setSessionProfiles] = useState<Record<string, DummyDeckProfile>>({});
  const [loading, setLoading] = useState<boolean>(true);
  const legacyIdsRef = useRef<string[]>([]);

  // Read the stored ids once. Ids from the old whole-profile format are held
  // back until the user is signed in, then sent to the server.
  useEffect(() => {
    let cancelled = false;
    const hydrate = async (): Promise<void> => {
      const stored = await bookmarksStorage.getBookmarkIds();
      if (!cancelled) {
        legacyIdsRef.current = stored.legacyIds;
        setIds(stored.ids);
        setLoading(false);
      }
    };
    void hydrate();
    return () => {
      cancelled = true;
    };
  }, []);

  const signedIn = status === 'authenticated';

  const listQuery = useQuery<readonly DeckRow[], Error>({
    queryKey: BOOKMARKS_QUERY_KEY,
    queryFn: () => bookmarksApi.list(),
    enabled: signedIn,
  });

  // Send migrated legacy bookmarks to the server once.
  useEffect(() => {
    if (!signedIn || loading || legacyIdsRef.current.length === 0) return;
    const legacy = legacyIdsRef.current;
    legacyIdsRef.current = [];
    void Promise.allSettled(legacy.map((id) => bookmarksApi.add(id))).then((results) => {
      results.forEach((result, index) => {
        if (result.status === 'rejected') {
          console.warn(
            `[BookmarksProvider] could not send migrated bookmark ${legacy[index]}`,
            result.reason,
          );
        }
      });
      void queryClient.invalidateQueries({ queryKey: BOOKMARKS_QUERY_KEY });
    });
  }, [signedIn, loading, queryClient]);

  // A signed-out device keeps no bookmark of the previous account. Waits for
  // the stored ids to be read so they cannot be set back afterwards.
  useEffect(() => {
    if (status !== 'unauthenticated' || loading) return;
    setIds([]);
    setSessionProfiles({});
    bookmarksStorage.clearBookmarks().catch((err: unknown) => {
      console.warn('[BookmarksProvider] could not clear the stored bookmarks', err);
    });
  }, [status, loading]);

  const addBookmark = useCallback(
    async (profile: DummyDeckProfile): Promise<void> => {
      const next = ids.includes(profile.user_id) ? ids : [...ids, profile.user_id];
      setIds(next);
      setSessionProfiles((prev) => ({ ...prev, [profile.user_id]: profile }));
      await bookmarksStorage.saveBookmarkIds(next);
      await bookmarksApi.add(profile.user_id);
      await queryClient.invalidateQueries({ queryKey: BOOKMARKS_QUERY_KEY });
    },
    [ids, queryClient],
  );

  const removeBookmark = useCallback(
    async (userId: string): Promise<void> => {
      const next = ids.filter((id) => id !== userId);
      setIds(next);
      setSessionProfiles((prev) => {
        const { [userId]: _removed, ...rest } = prev;
        return rest;
      });
      await bookmarksStorage.saveBookmarkIds(next);
      await bookmarksApi.remove(userId);
      await queryClient.invalidateQueries({ queryKey: BOOKMARKS_QUERY_KEY });
    },
    [ids, queryClient],
  );

  const bookmarks = useMemo<DummyDeckProfile[]>(() => {
    const serverRows = new Map<string, DeckRow>(
      (listQuery.data ?? []).map((row) => [row.user_id, row]),
    );
    const result: DummyDeckProfile[] = [];
    for (const id of ids) {
      const session = sessionProfiles[id];
      const row = serverRows.get(id);
      if (row !== undefined) {
        // Server row over the session profile: a fresh photo wins, deck-only
        // fields the endpoint does not return are kept.
        result.push(toUiDeck({ ...session, ...row } as DeckRow));
      } else if (session !== undefined) {
        result.push(session);
      }
    }
    return result;
  }, [ids, sessionProfiles, listQuery.data]);

  const isBookmarked = useCallback((userId: string): boolean => ids.includes(userId), [ids]);

  const getBookmark = useCallback(
    (userId: string): DummyDeckProfile | undefined =>
      bookmarks.find((b) => b.user_id === userId),
    [bookmarks],
  );

  const refreshBookmarks = useCallback(
    () => queryClient.invalidateQueries({ queryKey: BOOKMARKS_QUERY_KEY }),
    [queryClient],
  );

  const value: BookmarksContextValue = {
    bookmarks,
    loading,
    addBookmark,
    removeBookmark,
    isBookmarked,
    getBookmark,
    refreshBookmarks,
  };

  return <BookmarksContext.Provider value={value}>{children}</BookmarksContext.Provider>;
}

// ── Hook ──────────────────────────────────────────────────────────────────────

/**
 * Returns the bookmarks state and actions from the nearest
 * {@link BookmarksProvider}.
 *
 * @throws {Error} When called outside a `BookmarksProvider`.
 */
export function useBookmarks(): BookmarksContextValue {
  const ctx = useContext(BookmarksContext);
  if (ctx === undefined) {
    throw new Error('useBookmarks must be used within a BookmarksProvider');
  }
  return ctx;
}
