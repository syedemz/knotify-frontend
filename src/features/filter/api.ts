/**
 * React Query hooks for the deck-filter persistence feature.
 *
 * Wraps `filtersApi` from `src/services/api/endpoints.ts`.
 *
 * Query key: `['deck-filters']`.
 *
 * Hooks exported:
 * - `useDeckFiltersQuery()` — `GET /v1/profile/filters`.
 * - `useUpdateDeckFiltersMutation()` — `PATCH /v1/profile/filters`.
 *   On success: invalidates `['deck-filters']` and every `['deck', ...]` cache
 *   entry (predicate-match on tuple prefix so the invalidation is
 *   forward-compatible with 17.F5.6's `['deck', filterSignature]` extension).
 *   On error: calls the optional `onError` callback supplied by the caller so
 *   the calling component can surface a toast containing the backend error code.
 *
 * **Toast surface:** this hook does NOT render UI. The caller is responsible
 * for surfacing the error. The standard project pattern is:
 * ```tsx
 * const [toastMsg, setToastMsg] = useState<string | null>(null);
 * const mutation = useUpdateDeckFiltersMutation({
 *   onError: (code) => setToastMsg(code),
 * });
 * ```
 *
 * @module features/filter/api
 */

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { filtersApi } from '@/services/api/endpoints';
import { ApiError } from '@/services/api/errors';
import type { FiltersPayload } from '@/types/api/DeckFilterPreferences';

// ── Query key ─────────────────────────────────────────────────────────────────

/**
 * TanStack Query key for the signed-in user's saved deck-filter preferences.
 *
 * Uses a single-element `const` tuple so every consumer that needs to
 * invalidate or read this cache can import the same reference.
 */
export const DECK_FILTERS_QUERY_KEY = ['deck-filters'] as const;

// ── Query hook ────────────────────────────────────────────────────────────────

/**
 * Fetches the signed-in user's saved deck-filter preferences from
 * `GET /v1/profile/filters`.
 *
 * Returns a standard TanStack `UseQueryResult`. The `data` field is
 * `undefined` while loading.
 *
 * @example
 * ```tsx
 * const { data, isLoading } = useDeckFiltersQuery();
 * const ageMin = data?.deck_filter_preferences.age_min ?? 23;
 * ```
 */
export function useDeckFiltersQuery() {
  return useQuery<FiltersPayload, Error>({
    queryKey: DECK_FILTERS_QUERY_KEY,
    queryFn: () => filtersApi.get(),
  });
}

// ── Mutation options ──────────────────────────────────────────────────────────

/**
 * Optional callbacks accepted by {@link useUpdateDeckFiltersMutation}.
 *
 * The calling component supplies `onError` to surface a toast containing the
 * backend error code (e.g. `'invalid_filter_value'`).
 */
export interface UpdateDeckFiltersMutationOptions {
  /**
   * Called when the mutation fails.
   *
   * @param errorCode - Backend error code extracted from the `ApiError`, or
   *   `'UNKNOWN'` when the error is not an `ApiError`.
   */
  onError?: (errorCode: string) => void;

  /**
   * Called when the mutation succeeds.
   */
  onSuccess?: () => void;
}

// ── Mutation hook ─────────────────────────────────────────────────────────────

/**
 * Persists updated deck-filter preferences via `PATCH /v1/profile/filters`.
 *
 * **On success:**
 * - Invalidates `['deck-filters']` so the query re-fetches the saved state.
 * - Invalidates every `['deck', ...]` cache entry via predicate-match on the
 *   first tuple element (`q.queryKey[0] === 'deck'`), which is forward-compat
 *   with story 17.F5.6's `['deck', filterSignature]` key extension.
 *
 * **On error:**
 * - Calls the optional `onError` callback with the backend error code so the
 *   calling component can render a `Toast` with the code as the message.
 *   The error is NOT swallowed — React Query still puts the mutation into its
 *   `isError` state; `onError` is additive, not a replacement.
 *
 * @param options - Optional `onError` / `onSuccess` callbacks.
 *
 * @example
 * ```tsx
 * const [toastMsg, setToastMsg] = useState<string | null>(null);
 * const mutation = useUpdateDeckFiltersMutation({
 *   onError: (code) => setToastMsg(code),
 * });
 * mutation.mutate(payload);
 * ```
 */
export function useUpdateDeckFiltersMutation(
  options: UpdateDeckFiltersMutationOptions = {},
) {
  const queryClient = useQueryClient();
  const { onError: callerOnError, onSuccess: callerOnSuccess } = options;

  return useMutation<FiltersPayload, Error, FiltersPayload>({
    mutationFn: (payload) => filtersApi.update(payload),

    onSuccess: () => {
      // Invalidate saved filter preferences so the query re-fetches.
      void queryClient.invalidateQueries({ queryKey: DECK_FILTERS_QUERY_KEY });

      // Invalidate every ['deck', ...] variant (forward-compat with F5.6's
      // filter-signature key extension). Predicate-match covers ['deck'],
      // ['deck', <signature>], etc. without knowing the exact sub-key.
      void queryClient.invalidateQueries({
        predicate: (query) => {
          const key = query.queryKey;
          return Array.isArray(key) && key.length >= 1 && key[0] === 'deck';
        },
      });

      callerOnSuccess?.();
    },

    onError: (err) => {
      // Extract the backend error code from ApiError; fall back to 'UNKNOWN'.
      const code = err instanceof ApiError ? err.code : 'UNKNOWN';
      callerOnError?.(code);
    },
  });
}
