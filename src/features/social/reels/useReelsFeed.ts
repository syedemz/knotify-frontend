/**
 * The reels feed (story 18.F6.2): seeded pages from `GET /v1/reels`, with the
 * reels this device has already shown left out.
 *
 * Seed and cursor follow the news list: the first page is asked for without a
 * seed (the server keeps one inside `next_cursor`) and later pages pass the
 * cursor back unchanged. A new seed is made only when the feed starts over,
 * which happens when every reel has been seen: the seen list is cleared (the
 * reel on screen stays in it) and the feed restarts in a new order.
 *
 * Reels from sources the app cannot play yet are left out without counting as
 * failures. The pages are kept in memory only.
 *
 * @module features/social/reels/useReelsFeed
 */

import { useCallback, useEffect, useRef, useState } from 'react';

import { reelsApi } from '@/services/api/endpoints';
import type { Reel } from '@/types/api/Reels';

import { PLAYABLE_SOURCES, REELS_PAGE_SIZE } from './reelsPaging';
import { appendSeen, loadSeenReels, saveSeenReels } from './seenReels';

/** A reel in the list; `key` stays unique when the feed starts over and an id comes back. */
export interface FeedReel extends Reel {
  readonly key: string;
}

/** Where the first load stands. */
export type FeedStatus = 'loading' | 'ready' | 'error' | 'empty';

/** Result of {@link useReelsFeed}. */
export interface ReelsFeed {
  readonly status: FeedStatus;
  readonly reels: readonly FeedReel[];
  /** The last request for more reels failed. */
  readonly moreFailed: boolean;
  /**
   * Fetches the next unseen reels. `aheadCount` is how many reels are still ahead of
   * the current one; the feed starts over only when it is 0.
   */
  readonly loadMore: (aheadCount: number) => Promise<void>;
  /** Remembers that this reel was shown. */
  readonly markSeen: (reelId: string) => void;
  /** Tries the first load again. */
  readonly reload: () => void;
}

const MAX_PAGES_PER_PULL = 25;

/** A new random seed: 10 characters from `a-z0-9`, valid for the backend. */
function newSeed(): string {
  return Math.random().toString(36).slice(2, 12).padEnd(10, '0');
}

/** The reels feed for the Reels subtab. */
export function useReelsFeed(): ReelsFeed {
  const [status, setStatus] = useState<FeedStatus>('loading');
  const [reels, setReels] = useState<readonly FeedReel[]>([]);
  const [moreFailed, setMoreFailed] = useState(false);
  const [reloadCount, setReloadCount] = useState(0);

  const seen = useRef<string[]>([]);
  const lastShownId = useRef<string | null>(null);
  const cursor = useRef<string | undefined>(undefined);
  const seed = useRef<string | undefined>(undefined);
  const exhausted = useRef(false);
  const round = useRef(0);
  const busy = useRef(false);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const persistSeen = useCallback(async () => {
    try {
      await saveSeenReels(seen.current);
    } catch (error) {
      console.warn('[reels/useReelsFeed] level=WARN message="could not save the seen list"', error);
    }
  }, []);

  const markSeen = useCallback(
    (reelId: string) => {
      lastShownId.current = reelId;
      seen.current = appendSeen(seen.current, reelId);
      void persistSeen();
    },
    [persistSeen],
  );

  /** Everything has been seen: forget it (keeping the reel on screen) and ask for a new order. */
  const restart = useCallback(() => {
    seen.current = lastShownId.current === null ? [] : [lastShownId.current];
    void persistSeen();
    seed.current = newSeed();
    cursor.current = undefined;
    exhausted.current = false;
    round.current += 1;
  }, [persistSeen]);

  /** Pages until it finds reels that are playable and unseen; restarts once when the feed runs out. */
  const pullFreshReels = useCallback(async (): Promise<FeedReel[]> => {
    let restarted = false;
    for (let attempt = 0; attempt < MAX_PAGES_PER_PULL; attempt += 1) {
      if (exhausted.current) {
        if (restarted) return [];
        restart();
        restarted = true;
      }
      const page = await reelsApi.getPage({
        cursor: cursor.current,
        seed: cursor.current === undefined ? seed.current : undefined,
        limit: REELS_PAGE_SIZE,
      });
      cursor.current = page.next_cursor ?? undefined;
      exhausted.current = page.next_cursor === null;
      const seenIds = new Set(seen.current);
      const fresh = page.reels
        .filter((reel) => PLAYABLE_SOURCES.includes(reel.source) && !seenIds.has(reel.id))
        .map((reel) => ({ ...reel, key: `${round.current}:${reel.id}` }));
      if (fresh.length > 0) return fresh;
    }
    return [];
  }, [restart]);

  const loadMore = useCallback(
    async (aheadCount: number) => {
      // When the feed is used up, wait until the user has reached the last reel
      // before starting over, so unseen reels still ahead are not repeated.
      if (busy.current || (exhausted.current && aheadCount > 0)) return;
      busy.current = true;
      setMoreFailed(false);
      try {
        const fresh = await pullFreshReels();
        if (alive.current && fresh.length > 0) setReels((current) => [...current, ...fresh]);
      } catch (error) {
        console.warn('[reels/useReelsFeed] level=WARN message="could not load more reels"', error);
        if (alive.current) setMoreFailed(true);
      } finally {
        busy.current = false;
      }
    },
    [pullFreshReels],
  );

  useEffect(() => {
    let cancelled = false;
    const loadFirstPage = async () => {
      busy.current = true;
      setStatus('loading');
      try {
        seen.current = await loadSeenReels();
        cursor.current = undefined;
        seed.current = undefined;
        exhausted.current = false;
        const fresh = await pullFreshReels();
        if (cancelled) return;
        setReels(fresh);
        setStatus(fresh.length > 0 ? 'ready' : 'empty');
      } catch (error) {
        console.warn('[reels/useReelsFeed] level=WARN message="could not load the first reels page"', error);
        if (!cancelled) setStatus('error');
      } finally {
        busy.current = false;
      }
    };
    void loadFirstPage();
    return () => {
      cancelled = true;
    };
  }, [pullFreshReels, reloadCount]);

  const reload = useCallback(() => {
    setReloadCount((count) => count + 1);
  }, []);

  return { status, reels, moreFailed, loadMore, markSeen, reload };
}
