/**
 * `useDeckQuery` — TanStack Query hook for the landing-page deck.
 *
 * Wraps `matchApi.getDeck()` with the project's standard query defaults
 * (staleTime 5 min, 2 retries on failure, 10 min gcTime — see
 * `QueryProvider`). Consumers get loading / error / success states, plus
 * `refetch()` for pull-to-refresh and `invalidate()` after a card is
 * actioned (accept / decline / skip).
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
 * @module features/landing/hooks/useDeckQuery
 */

import { useQuery, useQueryClient } from '@tanstack/react-query';

import { matchApi } from '@/services/api/endpoints';
import { useDeckFiltersQuery } from '@/features/filter/api';
import type { DeckProfile } from '@/types/api/DeckProfile';
import type { FiltersPayload } from '@/types/api/DeckFilterPreferences';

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
 * Fetches the current deck of candidate profiles, scoped to the current saved
 * filter settings.
 *
 * The deck query key is `['deck', filterSignature]`.  When the user saves new
 * filter preferences the signature changes and React Query automatically
 * re-fetches this query without any explicit invalidation call in the Apply
 * path.
 *
 * The backend returns `{ results, next_cursor }` — this hook plucks
 * `.results` so consumers see a plain `DeckProfile[]`.
 *
 * @returns TanStack Query result with `data: DeckProfile[]`, `isLoading`,
 *   `isError`, `error`, and `refetch` surfaced to the caller.
 */
export function useDeckQuery() {
  const { data: filters } = useDeckFiltersQuery();
  const filterSignature = buildFilterSignature(filters);
  const queryKey = buildDeckQueryKey(filterSignature);

  return useQuery<DeckProfile[], Error>({
    queryKey,
    queryFn: async () => {
      const envelope = await matchApi.getDeck();
      return envelope.results;
    },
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
