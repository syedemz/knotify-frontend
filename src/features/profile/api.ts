/**
 * React Query hooks for fetching and mutating user profiles.
 *
 * Wraps the `profileApi` REST helpers from
 * `src/services/api/endpoints.ts` per architecture §8.3 and §7.3.
 *
 * Hooks exported:
 * - `useProfileQuery(userId)` — `GET /profiles/:userId`.
 * - `useUpdateProfileMutation()` — `PATCH /v1/profile/me`.
 *
 * @module features/profile/api
 */

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { profileApi } from '@/services/api/endpoints';
import { ApiError } from '@/services/api/errors';
import { t } from '@/labels';
import { FRIENDS_QUERY_KEY } from '@/features/friends/api';
import { ROOMS_QUERY_KEY } from '@/features/chat/api';
import type { UserProfile, UserProfileWritable } from '@/types/api/UserProfile';

// ── Query key factory ─────────────────────────────────────────────────────────

/**
 * Returns the TanStack Query key for a single user's profile.
 *
 * Uses a two-element tuple per §7.3: `['profile', userId]`. Downstream
 * invalidations (e.g. after a profile update) can target an individual
 * profile entry without touching the own-profile (`/profile/me`) cache.
 *
 * @param userId - The `user_id` (Cognito sub) of the profile to cache.
 */
export const profileQueryKey = (userId: string) => ['profile', userId] as const;

/**
 * Query key for the signed-in user's own profile (`/profile/me`).
 *
 * Uses the two-element tuple `['profile', 'me']` consistent with
 * `profileQueryKey` so predicate-match invalidations on `key[0] === 'profile'`
 * cover both own-profile and other-profile caches simultaneously.
 */
export const OWN_PROFILE_QUERY_KEY = ['profile', 'me'] as const;

// ── Query hook ────────────────────────────────────────────────────────────────

/**
 * Fetches a single user's public profile from `GET /profiles/:userId`.
 *
 * Uses the project-wide default stale / retry / gcTime settings from
 * `QueryProvider` (§7.3: staleTime 5 min, 2 retries, gcTime 10 min).
 *
 * Query key: `['profile', userId]`.
 *
 * Returns `undefined` data while loading. The caller should guard on
 * `isLoading` and `isError` before accessing `data`.
 *
 * When the backend returns 404 (no matching user), the query enters the error
 * state with an `ApiError` whose `status === 404`.
 *
 * @param userId - The `user_id` to look up.
 *
 * @example
 * ```tsx
 * const { data: profile, isLoading, isError } = useProfileQuery(someUserId);
 * if (isLoading) return <LoadingState />;
 * if (isError || !profile) return <ErrorState />;
 * return <ProfileScrollView profile={profile} viewer="other" />;
 * ```
 */
export function useProfileQuery(userId: string) {
  return useQuery<UserProfile, Error>({
    queryKey: profileQueryKey(userId),
    queryFn: () => profileApi.getProfileById(userId),
    // Disable the query when userId is empty — prevents spurious network
    // requests when a component mounts before its userId prop is resolved.
    enabled: userId.length > 0,
  });
}

// ── Mutation types ─────────────────────────────────────────────────────────────

/**
 * Optional callbacks accepted by {@link useUpdateProfileMutation}.
 *
 * The calling component supplies `onError` to surface a toast message.
 * The hook pre-resolves the message string based on the backend error code
 * so the caller only needs to manage `useState<string | null>` and render
 * a `<Toast>` component.
 */
export interface UpdateProfileMutationOptions {
  /**
   * Called when the mutation fails, with a pre-resolved user-facing toast
   * message. The message is `t('profileEdit.immutableFieldError')` when the
   * backend error code is `'immutable_field'`; `t('profileEdit.updateError')`
   * otherwise.
   *
   * @param message - The resolved toast message to display.
   */
  onError?: (message: string) => void;

  /**
   * Called when the mutation succeeds.
   */
  onSuccess?: (data: UserProfile) => void;
}

/**
 * Rollback context returned by `onMutate` and consumed by `onError`.
 */
interface UpdateProfileMutationContext {
  /** Snapshot of the `['profile', 'me']` cache captured before the optimistic write. */
  previous: UserProfile | undefined;
}

// ── Mutation hook ─────────────────────────────────────────────────────────────

/**
 * Updates the signed-in user's own profile via `PATCH /v1/profile/me`.
 *
 * **Optimistic update on `onMutate`:** merges the patch into the
 * `['profile', 'me']` cache immediately so the UI reflects the change before
 * the server responds. The previous cache snapshot is saved for rollback.
 *
 * **Rollback on `onError`:** restores the `['profile', 'me']` cache to its
 * pre-optimistic state. The optional `onError` callback receives a
 * pre-resolved toast message:
 * - `t('profileEdit.immutableFieldError')` — when `error.code === 'immutable_field'`
 * - `t('profileEdit.updateError')` — for all other failures
 *
 * **Cache invalidation on `onSuccess`:** invalidates the following caches so
 * every surface reflects the updated profile:
 * - `['profile', 'me']` — own-profile detail
 * - `['deck', *]` — predicate-match on `key[0] === 'deck'` (profile changes
 *   affect deck candidate presentation)
 * - `['profile', <any userId>]` — predicate-match on `key[0] === 'profile'`
 *   (covers any cached viewer profile)
 * - `['friends']` — friend list avatars / names
 * - `['rooms']` — chat room header info
 * - `['can-request', *]` — predicate-match on `key[0] === 'can-request'`
 *   (profile edits can change inbound-request eligibility — story 17.F4.7)
 *
 * @param options - Optional `onError` / `onSuccess` callbacks.
 *
 * @example
 * ```tsx
 * const [toastMsg, setToastMsg] = useState<string | null>(null);
 * const mutation = useUpdateProfileMutation({
 *   onError: (msg) => setToastMsg(msg),
 *   onSuccess: () => onClose(),
 * });
 * mutation.mutate({ about_me: 'Updated bio' });
 * ```
 */
export function useUpdateProfileMutation(
  options: UpdateProfileMutationOptions = {},
) {
  const queryClient = useQueryClient();
  const { onError: callerOnError, onSuccess: callerOnSuccess } = options;

  return useMutation<UserProfile, Error, Partial<UserProfileWritable>, UpdateProfileMutationContext>({
    mutationFn: (patch) => profileApi.updateMe(patch),

    onMutate: async (patch) => {
      // Cancel any in-flight refetches so they do not overwrite the optimistic
      // write before the server responds.
      await queryClient.cancelQueries({ queryKey: OWN_PROFILE_QUERY_KEY });

      // Snapshot the current cache for rollback.
      const previous = queryClient.getQueryData<UserProfile>(OWN_PROFILE_QUERY_KEY);

      // Optimistically merge the patch into the cache.
      // Guard with `prev ?? patch` for the theoretical case where the cache
      // is empty (should not occur for an authenticated user, but safe to handle).
      queryClient.setQueryData<UserProfile>(OWN_PROFILE_QUERY_KEY, (prev) =>
        prev !== undefined
          ? ({ ...prev, ...patch } as UserProfile)
          : (patch as UserProfile),
      );

      return { previous };
    },

    onError: (err, _variables, context) => {
      // Rollback the optimistic write before surfacing the error.
      if (context?.previous !== undefined) {
        queryClient.setQueryData(OWN_PROFILE_QUERY_KEY, context.previous);
      }

      // Resolve the toast message: special-case immutable_field, generic otherwise.
      const message =
        err instanceof ApiError && err.code === 'immutable_field'
          ? t('profileEdit.immutableFieldError')
          : t('profileEdit.updateError');

      callerOnError?.(message);
    },

    onSuccess: (data) => {
      // 1. Invalidate own-profile to reconcile any server-side differences.
      void queryClient.invalidateQueries({ queryKey: OWN_PROFILE_QUERY_KEY });

      // 2. Deck: profile changes affect candidate presentation.
      //    Predicate-match covers ['deck'], ['deck', <filterSig>], etc.
      //    (story 17.F5.6 — useDeckQuery key is now ['deck', filterSignature])
      void queryClient.invalidateQueries({
        predicate: (query) => {
          const key = query.queryKey;
          return Array.isArray(key) && key[0] === 'deck';
        },
      });

      // 3. Other user profile caches (viewer profiles, search, etc.).
      //    Predicate-match covers ['profile', 'me'] and ['profile', <userId>].
      void queryClient.invalidateQueries({
        predicate: (query) => {
          const key = query.queryKey;
          return Array.isArray(key) && key[0] === 'profile';
        },
      });

      // 4. Friends list — names / avatars may have changed.
      void queryClient.invalidateQueries({ queryKey: FRIENDS_QUERY_KEY });

      // 5. Chat rooms — room header info uses profile snapshot.
      void queryClient.invalidateQueries({ queryKey: ROOMS_QUERY_KEY });

      // 6. Can-request eligibility — profile edits can change inbound-request
      //    criteria gate (story 17.F4.7, C5 decision 2026-12-03).
      //    Predicate-match covers ['can-request', <any userId>].
      void queryClient.invalidateQueries({
        predicate: (query) => {
          const key = query.queryKey;
          return Array.isArray(key) && key[0] === 'can-request';
        },
      });

      callerOnSuccess?.(data);
    },
  });
}
