/**
 * React Query hooks for the notifications feature.
 *
 * Wraps `notificationsApi` from `src/services/api/endpoints.ts`.
 *
 * Query key: `['notifications']`.
 *
 * Hooks exported:
 * - `useNotificationsQuery()` — `GET /v1/notifications?limit=10`.
 * - `useMarkAllNotificationsReadMutation()` — `POST /v1/notifications/mark-all-read`.
 *   Optimistically sets every `read_at` to `now()` in the cache on `onMutate`
 *   so the bell dot disappears instantly, then invalidates the cache on success
 *   to reconcile with the server.
 *
 * @module features/notifications/api
 */

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { AppNotification } from '@/types/api/Notification';
import { notificationsApi } from '@/services/api/endpoints';

// ── Query key ─────────────────────────────────────────────────────────────────

/**
 * TanStack Query key for the signed-in user's notification list.
 *
 * Uses a single-element `const` tuple so every consumer that needs to
 * invalidate or optimistically update this cache can import the same
 * reference rather than hand-typing `['notifications']`.
 */
export const NOTIFICATIONS_QUERY_KEY = ['notifications'] as const;

// ── Query hook ────────────────────────────────────────────────────────────────

/**
 * Fetches the 10 most recent notifications for the signed-in user from
 * `GET /v1/notifications?limit=10`, sorted newest-first by the backend.
 *
 * Returns a standard TanStack `UseQueryResult`. The `data` array is
 * `undefined` while loading and `[]` when the user has no notifications.
 *
 * @example
 * ```tsx
 * const { data, isLoading } = useNotificationsQuery();
 * const hasUnread = data?.some(n => n.read_at === null) ?? false;
 * ```
 */
export function useNotificationsQuery() {
  return useQuery<readonly AppNotification[]>({
    queryKey: NOTIFICATIONS_QUERY_KEY,
    queryFn: () => notificationsApi.list(10),
    staleTime: 60_000,
  });
}

// ── Mutation hook ─────────────────────────────────────────────────────────────

/**
 * Marks every unread notification as read via
 * `POST /v1/notifications/mark-all-read`.
 *
 * **Optimistic update on `onMutate`:** sets every `read_at` field in the
 * `['notifications']` cache to the current ISO timestamp so the bell dot
 * disappears before the server responds. On error, the cache is rolled back
 * to its prior state.
 *
 * **Cache invalidation on `onSuccess`:** invalidates `['notifications']` to
 * reconcile any server-side differences with the optimistic snapshot.
 *
 * @example
 * ```tsx
 * const mutation = useMarkAllNotificationsReadMutation();
 * // Fire on dropdown open:
 * mutation.mutate();
 * ```
 */
export function useMarkAllNotificationsReadMutation() {
  const queryClient = useQueryClient();

  return useMutation<void, Error, void, { previous: readonly AppNotification[] | undefined }>({
    mutationFn: () => notificationsApi.markAllRead(),

    onMutate: async () => {
      // Cancel in-flight refetches so they don't overwrite our optimistic data.
      await queryClient.cancelQueries({ queryKey: NOTIFICATIONS_QUERY_KEY });

      // Snapshot the current cache for rollback.
      const previous = queryClient.getQueryData<readonly AppNotification[]>(
        NOTIFICATIONS_QUERY_KEY,
      );

      // Optimistically mark every notification as read.
      const now = new Date().toISOString();
      queryClient.setQueryData<readonly AppNotification[]>(
        NOTIFICATIONS_QUERY_KEY,
        (old) =>
          old?.map((n) => (n.read_at === null ? { ...n, read_at: now } : n)) ?? [],
      );

      return { previous };
    },

    onError: (_err, _vars, context) => {
      // Roll back to the snapshot so the bell dot is re-shown if the call fails.
      if (context?.previous !== undefined) {
        queryClient.setQueryData(NOTIFICATIONS_QUERY_KEY, context.previous);
      }
    },

    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: NOTIFICATIONS_QUERY_KEY });
    },
  });
}
