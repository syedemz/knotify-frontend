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
import { useOwnProfile } from '@/state/ownProfile/OwnProfileProvider';
import { FRIENDS_QUERY_KEY } from '@/features/friends/api';
import { ROOMS_QUERY_KEY } from '@/features/chat/api';
import type { SerializedSibling } from '@/features/onboarding/buildPatchBody';
import type { PublicProfile, UserProfile, UserProfileWritable } from '@/types/api/UserProfile';

// ── Query key factory ─────────────────────────────────────────────────────────

/**
 * Returns the TanStack Query key for a single user's profile.
 *
 * Uses a two-element tuple per §7.3: `['profile', userId]`. This is for OTHER
 * users' profiles (`GET /profiles/:userId`, deck-view fields only). The
 * signed-in user's own profile is NOT in React Query — it lives in
 * `OwnProfileProvider` (`useOwnProfile()`).
 *
 * @param userId - The `user_id` (Cognito sub) of the profile to cache.
 */
export const profileQueryKey = (userId: string) => ['profile', userId] as const;

/** Prefix shared by every other-user profile query: `['profile']`. */
export const PROFILES_QUERY_KEY = ['profile'] as const;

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
  return useQuery<PublicProfile, Error>({
    queryKey: profileQueryKey(userId),
    queryFn: () => profileApi.getProfileById(userId),
    // Disable the query when userId is empty — prevents spurious network
    // requests when a component mounts before its userId prop is resolved.
    enabled: userId.length > 0,
  });
}

// ── Mutation types ─────────────────────────────────────────────────────────────

/**
 * Body accepted by `useUpdateProfileMutation`: any writable profile column
 * plus `siblings` (full-replace array, serialized to the wire shape).
 */
export type UpdateProfilePatch = Partial<UserProfileWritable> & {
  readonly siblings?: readonly SerializedSibling[];
};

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

// ── Mutation hook ─────────────────────────────────────────────────────────────

/**
 * Updates the signed-in user's own profile via `PATCH /v1/profile/me`.
 *
 * **Source of truth:** the own profile lives in `OwnProfileProvider`. On
 * success the PATCH 200 body (the full updated profile) is applied to the
 * provider via `applyServerProfile`, so every consumer — MyProfileScreen, the
 * Menu tab avatar, the edit modals — updates immediately and the AsyncStorage
 * cache is refreshed. On failure nothing is applied; the UI keeps the last
 * good profile and the optional `onError` callback receives a toast message:
 * - `t('profileEdit.immutableFieldError')` — when `error.code === 'immutable_field'`
 * - `t('profileEdit.updateError')` — for all other failures
 *
 * **Preferences merge:** the backend replaces `preferences` wholesale, so a
 * patch carrying `preferences` is merged over the LATEST own profile's
 * preferences at save time (read from the provider, not from a render
 * closure). Callers send only the preference keys they own.
 *
 * **Cache invalidation on `onSuccess`:**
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
 * mutation.mutate({ job_title: 'Updated title' });
 * ```
 */
export function useUpdateProfileMutation(
  options: UpdateProfileMutationOptions = {},
) {
  const queryClient = useQueryClient();
  const { applyServerProfile, getLatestProfile } = useOwnProfile();
  const { onError: callerOnError, onSuccess: callerOnSuccess } = options;

  return useMutation<UserProfile, Error, UpdateProfilePatch>({
    mutationFn: (patch) => {
      const body =
        patch.preferences === undefined || patch.preferences === null
          ? patch
          : {
              ...patch,
              preferences: {
                ...getLatestProfile()?.preferences,
                ...patch.preferences,
              },
            };
      return profileApi.updateMe(body);
    },

    onError: (err) => {
      // Resolve the toast message: special-case immutable_field, generic otherwise.
      const message =
        err instanceof ApiError && err.code === 'immutable_field'
          ? t('profileEdit.immutableFieldError')
          : t('profileEdit.updateError');

      callerOnError?.(message);
    },

    onSuccess: (data) => {
      // 1. Own profile: apply the authoritative server response so the UI
      //    reflects the edit instantly and the persisted cache is refreshed.
      applyServerProfile(data);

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
