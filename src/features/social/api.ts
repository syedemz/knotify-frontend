/**
 * React Query hook for the news lists (story 18.F5.2).
 *
 * One infinite query per category with a stable key, so the pages survive the
 * list unmounting when the user switches subtab. Pages and the scroll offset
 * are kept for 10 minutes; nothing is persisted to device storage.
 *
 * Pull to refresh does not change the key: it fetches a new first page with a
 * new seed (a new order) and only on success replaces the cached pages, so a
 * failed refresh leaves the earlier headlines on screen.
 *
 * @module features/social/api
 */

import { useCallback, useState } from 'react';
import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import type { InfiniteData } from '@tanstack/react-query';

import { newsApi } from '@/services/api/endpoints';
import type { NewsCategory, NewsPage } from '@/types/api/News';

import { NEWS_KEEP_MS } from './newsSession';

/** Query key of one category's news pages. */
export function newsQueryKey(category: NewsCategory): readonly ['news', NewsCategory] {
  return ['news', category] as const;
}

type NewsData = InfiniteData<NewsPage, string | undefined>;

/** A new random seed: 10 characters from `a-z0-9`, valid for the backend. */
function newSeed(): string {
  return Math.random().toString(36).slice(2, 12).padEnd(10, '0');
}

/** Result of {@link useNewsFeed}. */
export interface NewsFeed {
  readonly query: ReturnType<typeof useNewsQuery>;
  /** Starts a new order from the first page. */
  readonly refresh: () => Promise<void>;
  readonly isRefreshing: boolean;
  /** True when the last refresh failed; earlier pages stay in the cache. */
  readonly refreshFailed: boolean;
}

function useNewsQuery(category: NewsCategory) {
  return useInfiniteQuery<NewsPage, Error, NewsData, readonly ['news', NewsCategory], string | undefined>({
    queryKey: newsQueryKey(category),
    queryFn: ({ pageParam }) => newsApi.getPage({ category, cursor: pageParam }),
    initialPageParam: undefined,
    getNextPageParam: (lastPage) => lastPage.next_cursor ?? undefined,
    staleTime: NEWS_KEEP_MS,
    gcTime: NEWS_KEEP_MS,
  });
}

/**
 * Infinite news feed for one category plus a pull-to-refresh action.
 */
export function useNewsFeed(category: NewsCategory): NewsFeed {
  const queryClient = useQueryClient();
  const query = useNewsQuery(category);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [refreshFailed, setRefreshFailed] = useState(false);

  const refresh = useCallback(async () => {
    setIsRefreshing(true);
    setRefreshFailed(false);
    try {
      const firstPage = await newsApi.getPage({ category, seed: newSeed() });
      queryClient.setQueryData<NewsData>(newsQueryKey(category), {
        pages: [firstPage],
        pageParams: [undefined],
      });
    } catch {
      setRefreshFailed(true);
    } finally {
      setIsRefreshing(false);
    }
  }, [category, queryClient]);

  return { query, refresh, isRefreshing, refreshFailed };
}
