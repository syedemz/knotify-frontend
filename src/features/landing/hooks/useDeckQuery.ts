/**
 * `useDeckQuery` — TanStack Query infinite-query hook for the landing-page deck.
 *
 * Wraps `matchApi.getDeck()` with cursor-based pagination. Each page delivers
 * up to `DECK_PAGE_SIZE` (20) profiles. When the index approaches the end of
 * the loaded pool, `MarriageLandingScreen` calls `fetchNextPage()` to load the
 * next cursor-bucket; the new results are appended to `data.pages` and
 * flattened into `deck` for rendering.
 *
 * **Query key: `['deck', filterSignature]`** (story 17.F5.6).
 *
 * The filter signature is a deterministic string derived from the saved
 * `useDeckFiltersQuery` data. When the user taps Apply on the FilterScreen,
 * `useUpdateDeckFiltersMutation` invalidates `['deck-filters']` which causes
 * `useDeckFiltersQuery` to return a new object; the signature changes; the
 * deck query key changes; React Query treats it as a new query and
 * auto-fetches — no manual invalidation needed from the filter save path.
 *
 * The first element is `'deck'` (not `'match'`) so that the existing
 * predicate-based sibling invalidations in `blocks/api.ts`,
 * `friends/api.ts`, `filter/api.ts`, and `SendRequestModal.tsx`
 * (which all test `q.queryKey[0] === 'deck'`) correctly cover this key.
 *
 * **Page size sentinel (story 17.F6.1):** `DECK_PAGE_SIZE = 20` mirrors the
 * backend `_DECK_PAGE_SIZE` constant in
 * `knotify-backend/infrastructure/src/functions/match/handler.py`. Callers
 * use this constant to decide when a page is "short" (fewer results than the
 * maximum) so they can trigger a next-page pre-fetch.
 *
 * @module features/landing/hooks/useDeckQuery
 */

import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query';

import { matchApi } from '@/services/api/endpoints';
import { useDeckFiltersQuery } from '@/features/filter/api';
import type { DeckResponse } from '@/types/api/DeckProfile';
import type { FiltersPayload } from '@/types/api/DeckFilterPreferences';

// ── Page size sentinel ────────────────────────────────────────────────────────

/**
 * Maximum number of profiles returned per deck page, mirroring the backend
 * `_DECK_PAGE_SIZE` constant.  A page with fewer than this many results
 * signals the cursor reached the end of the current hour-bucket; the caller
 * should trigger `fetchNextPage()` to advance the cursor.
 */
export const DECK_PAGE_SIZE = 20;

// ── Filter signature helper ───────────────────────────────────────────────────

/**
 * Builds a stable, deterministic string from a {@link FiltersPayload} so it
 * can be used as a React Query key segment.
 *
 * Rules:
 * - Top-level keys of the payload envelope are sorted before stringifying.
 * - Nested array fields inside `deck_filter_preferences` are sorted
 *   lexicographically before stringifying so key order variations produce the
 *   same signature.
 * - `age_min` and `age_max` are scalars — no sorting needed.
 *
 * @param filters - The saved filter payload from `useDeckFiltersQuery`, or
 *   `undefined` when the query has not yet resolved or the user is not
 *   authenticated.
 * @returns A stable string suitable as a React Query key segment.  When
 *   `filters` is `undefined` the returned value is `'default'` so the deck
 *   query still mounts before the filter query resolves.
 */
export function buildFilterSignature(filters: FiltersPayload | undefined): string {
  if (filters === undefined) {
    return 'default';
  }

  const prefs = filters.deck_filter_preferences;

  // Sort every array field in deck_filter_preferences so a different insertion
  // order does not produce a different signature.
  const sortedPrefs = {
    age_max: prefs.age_max,
    age_min: prefs.age_min,
    countries: [...prefs.countries].sort(),
    districts: [...prefs.districts].sort(),
    marital_statuses: [...prefs.marital_statuses].sort(),
    min_education_level: prefs.min_education_level,
    professional_categories: [...prefs.professional_categories].sort(),
    religions: [...prefs.religions].sort(),
    sects: [...prefs.sects].sort(),
  };

  // Build the outer envelope with sorted top-level keys.
  const envelope = {
    deck_filter_preferences: sortedPrefs,
    inbound_profession_filter_enabled: filters.inbound_profession_filter_enabled,
    inbound_profession_filter_values: [...filters.inbound_profession_filter_values].sort(),
  };

  // JSON.stringify with an explicit replacer that sorts the keys of every
  // encountered object ensures the output is stable regardless of JS runtime
  // key-insertion order.
  return JSON.stringify(envelope, (_key, value: unknown) => {
    if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
      const sorted: Record<string, unknown> = {};
      for (const k of Object.keys(value as Record<string, unknown>).sort()) {
        sorted[k] = (value as Record<string, unknown>)[k];
      }
      return sorted;
    }
    return value;
  });
}

// ── Query key ─────────────────────────────────────────────────────────────────

/**
 * Base namespace element for every deck query.  The full key is a two-element
 * tuple `['deck', filterSignature]`.  Callers that need to invalidate the deck
 * across all signatures must use a predicate match on `q.queryKey[0] === 'deck'`
 * rather than a static key reference.
 *
 * @example
 * ```ts
 * queryClient.invalidateQueries({
 *   predicate: (q) => q.queryKey[0] === 'deck',
 * });
 * ```
 */
export const DECK_QUERY_KEY_BASE = 'deck' as const;

/**
 * Builds the full two-element query key for a specific filter signature.
 *
 * @param filterSignature - The stable string from {@link buildFilterSignature}.
 */
export function buildDeckQueryKey(
  filterSignature: string,
): readonly ['deck', string] {
  return ['deck', filterSignature] as const;
}

// ── Hooks ─────────────────────────────────────────────────────────────────────

/**
 * Fetches the current deck of candidate profiles with cursor-based infinite
 * pagination, scoped to the current saved filter settings.
 *
 * Uses `useInfiniteQuery`. Each page of data is a `DeckResponse` envelope
 * carrying `results` (the profiles) and `next_cursor` (opaque cursor string
 * for the next page, or `null` when the pool is fully exhausted).
 *
 * Consumers flatten pages with `data.pages.flatMap(p => p.results)` to get a
 * plain `DeckProfile[]`.  The screen uses `fetchNextPage()` to load subsequent
 * pages when the user nears the end of the current pool.
 *
 * @returns TanStack Query infinite result with `data`, `fetchNextPage`,
 *   `hasNextPage`, and `isFetchingNextPage`.
 */
export function useDeckQuery() {
  const { data: filters } = useDeckFiltersQuery();
  const filterSignature = buildFilterSignature(filters);
  const queryKey = buildDeckQueryKey(filterSignature);

  return useInfiniteQuery<
    DeckResponse,
    Error,
    { pages: DeckResponse[]; pageParams: (string | undefined)[] },
    readonly ['deck', string],
    string | undefined
  >({
    queryKey,
    queryFn: async ({ pageParam }) => {
      return matchApi.getDeck(pageParam);
    },
    initialPageParam: undefined,
    getNextPageParam: (lastPage) => lastPage.next_cursor ?? undefined,
  });
}

/**
 * Returns a function that invalidates every deck query across all filter
 * signatures.  Uses a predicate match on the first tuple element so it covers
 * `['deck', 'default']`, `['deck', <any-sig>]`, etc.
 *
 * Use after a card is actioned (accept / decline / skip) so the refreshed deck
 * re-fetches regardless of the current signature.
 */
export function useInvalidateDeck(): () => Promise<void> {
  const queryClient = useQueryClient();
  return () =>
    queryClient.invalidateQueries({
      predicate: (query) => {
        const key = query.queryKey;
        return Array.isArray(key) && key[0] === DECK_QUERY_KEY_BASE;
      },
    });
}
