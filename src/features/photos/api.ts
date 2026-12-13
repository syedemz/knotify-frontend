/**
 * React Query hooks for photos: the own gallery, privacy settings and
 * per-friend access.
 *
 * Every successful write refreshes what the server derives from it: the own
 * profile (its `display_photo` and settings), the friends list
 * (`photos_shared_by_me`, friend photos) and, when one person is affected,
 * that person's profile.
 *
 * @module features/photos/api
 */

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { QueryClient } from '@tanstack/react-query';

import { FRIENDS_QUERY_KEY } from '@/features/friends/api';
import { profileQueryKey } from '@/features/profile/api';
import { friendsApi, galleryApi, photoSettingsApi } from '@/services/api/endpoints';
import { uploadGalleryPhoto, type UploadPhase } from '@/services/uploads/galleryUpload';
import { useOwnProfile } from '@/state/ownProfile/OwnProfileProvider';
import type { Friend } from '@/types/api/Friend';
import type { UserProfile } from '@/types/api/UserProfile';
import type {
  OwnGalleryPhoto,
  PhotoAccessResponse,
  PhotoSettings,
  PhotoSettingsPatch,
} from '@/types/api/DisplayPhoto';

/** Query key of the caller's own ready photos. */
export const GALLERY_QUERY_KEY = ['photos', 'gallery'] as const;

/** Query key of the caller's own photo-privacy state. */
export const PHOTO_SETTINGS_QUERY_KEY = ['photos', 'settings'] as const;

/** Refreshes the friends list and, when given, one person's profile. */
function invalidateFriendSide(queryClient: QueryClient, userId?: string): void {
  void queryClient.invalidateQueries({ queryKey: FRIENDS_QUERY_KEY });
  if (userId !== undefined) {
    void queryClient.invalidateQueries({ queryKey: profileQueryKey(userId) });
  }
}

/**
 * Returns a function that refreshes everything an own photo or settings
 * change can alter: gallery, settings, own profile and friends.
 */
function useRefreshAfterOwnPhotoChange(): () => void {
  const queryClient = useQueryClient();
  const { refresh } = useOwnProfile();
  return () => {
    void queryClient.invalidateQueries({ queryKey: GALLERY_QUERY_KEY });
    void queryClient.invalidateQueries({ queryKey: PHOTO_SETTINGS_QUERY_KEY });
    void refresh();
    invalidateFriendSide(queryClient);
  };
}

/** The caller's ready photos, main first (`GET /profile/gallery`). */
export function useGalleryQuery() {
  return useQuery<readonly OwnGalleryPhoto[], Error>({
    queryKey: GALLERY_QUERY_KEY,
    queryFn: () => galleryApi.list(),
  });
}

/** The caller's photo-privacy state (`GET /profile/photo-settings`). */
export function usePhotoSettingsQuery() {
  return useQuery<PhotoSettings, Error>({
    queryKey: PHOTO_SETTINGS_QUERY_KEY,
    queryFn: () => photoSettingsApi.get(),
  });
}

/** Variables of {@link useUploadPhotoMutation}. */
export interface UploadPhotoVars {
  /** Local `file://` or `content://` URI of the picked image. */
  readonly uri: string;
  /** Called with `'uploading'`, then `'processing'`. */
  readonly onPhase?: (phase: UploadPhase) => void;
}

/**
 * Uploads one picture and resolves with its photo id once the server has
 * finished processing it. Rejects with a `PhotoUploadError`.
 */
export function useUploadPhotoMutation() {
  const refreshAfterChange = useRefreshAfterOwnPhotoChange();
  return useMutation<string, Error, UploadPhotoVars>({
    mutationFn: ({ uri, onPhase }) => uploadGalleryPhoto({ uri }, onPhase),
    onSuccess: refreshAfterChange,
  });
}

/** Deletes one photo (`DELETE /profile/gallery/{photoId}`). */
export function useDeletePhotoMutation() {
  const refreshAfterChange = useRefreshAfterOwnPhotoChange();
  return useMutation<void, Error, string>({
    mutationFn: (photoId) => galleryApi.remove(photoId),
    onSuccess: refreshAfterChange,
  });
}

/** Makes a ready photo the main photo (`PUT /profile/gallery/{photoId}/main`). */
export function useSetMainPhotoMutation() {
  const refreshAfterChange = useRefreshAfterOwnPhotoChange();
  return useMutation<OwnGalleryPhoto, Error, string>({
    mutationFn: (photoId) => galleryApi.setMain(photoId),
    onSuccess: refreshAfterChange,
  });
}

/**
 * What the server will hold after it accepts `patch`: activating the avatar
 * switches both visibility fields off, anything else changes only the fields
 * sent. Mirrors the backend so the screen can answer before the reply.
 */
export function applyPhotoSettingsPatch(
  current: PhotoSettings,
  patch: PhotoSettingsPatch,
): PhotoSettings {
  const next: PhotoSettings = { ...current, ...patch };
  if (patch.avatar_active === true) {
    return { ...next, public_photos_visible: false, friends_photos_visible: false };
  }
  return next;
}

/** What {@link useUpdatePhotoSettingsMutation} keeps to undo an optimistic change. */
interface SettingsRollback {
  readonly previousSettings: PhotoSettings | undefined;
  readonly previousProfile: UserProfile | null;
}

/**
 * Changes visibility toggles or the avatar (`PATCH /profile/photo-settings`).
 *
 * The change shows at once in the settings cache and the own profile (so the
 * Preview tab follows); a failed save puts both back. On success the cache
 * holds the full state the server answers with.
 */
export function useUpdatePhotoSettingsMutation() {
  const queryClient = useQueryClient();
  const refreshAfterChange = useRefreshAfterOwnPhotoChange();
  const { applyServerProfile, getLatestProfile } = useOwnProfile();
  return useMutation<PhotoSettings, Error, PhotoSettingsPatch, SettingsRollback>({
    mutationFn: (patch) => photoSettingsApi.update(patch),
    onMutate: async (patch) => {
      await queryClient.cancelQueries({ queryKey: PHOTO_SETTINGS_QUERY_KEY });
      const previousSettings = queryClient.getQueryData<PhotoSettings>(PHOTO_SETTINGS_QUERY_KEY);
      const previousProfile = getLatestProfile();
      if (previousSettings !== undefined) {
        queryClient.setQueryData(
          PHOTO_SETTINGS_QUERY_KEY,
          applyPhotoSettingsPatch(previousSettings, patch),
        );
      }
      if (previousProfile !== null) {
        applyServerProfile({ ...previousProfile, ...applyPhotoSettingsPatch(previousProfile, patch) });
      }
      return { previousSettings, previousProfile };
    },
    onError: (_error, _patch, rollback) => {
      if (rollback === undefined) return;
      queryClient.setQueryData(PHOTO_SETTINGS_QUERY_KEY, rollback.previousSettings);
      if (rollback.previousProfile !== null) applyServerProfile(rollback.previousProfile);
    },
    onSuccess: (settings) => {
      queryClient.setQueryData(PHOTO_SETTINGS_QUERY_KEY, settings);
      refreshAfterChange();
    },
  });
}

/** Variables of the per-friend access mutations. */
export interface PhotoAccessVars {
  /** `user_id` of the friend. */
  readonly userId: string;
}

/** What the per-friend access mutations keep to undo an optimistic change. */
interface AccessRollback {
  readonly previousFriends: readonly Friend[] | undefined;
}

/** Puts `photos_shared_by_me` on one friend of the cached friends list. */
function setSharedWithFriend(queryClient: QueryClient, userId: string, shared: boolean): void {
  queryClient.setQueryData<readonly Friend[]>(FRIENDS_QUERY_KEY, (friends) =>
    friends?.map((friend) =>
      friend.user_id === userId ? { ...friend, photos_shared_by_me: shared } : friend,
    ),
  );
}

/**
 * Builds a per-friend access mutation. The switch follows the tap at once
 * (the friends list changes first); a failed save puts the list back, and a
 * finished one refreshes the friend side from the server.
 */
function usePhotoAccessMutation(
  shared: boolean,
  send: (userId: string) => Promise<PhotoAccessResponse>,
) {
  const queryClient = useQueryClient();
  return useMutation<PhotoAccessResponse, Error, PhotoAccessVars, AccessRollback>({
    mutationFn: ({ userId }) => send(userId),
    onMutate: async ({ userId }) => {
      await queryClient.cancelQueries({ queryKey: FRIENDS_QUERY_KEY });
      const previousFriends = queryClient.getQueryData<readonly Friend[]>(FRIENDS_QUERY_KEY);
      setSharedWithFriend(queryClient, userId, shared);
      return { previousFriends };
    },
    onError: (_error, _vars, rollback) => {
      if (rollback === undefined) return;
      queryClient.setQueryData(FRIENDS_QUERY_KEY, rollback.previousFriends);
    },
    onSuccess: (_data, { userId }) => invalidateFriendSide(queryClient, userId),
  });
}

/** Lets one friend see the caller's clear photos (`PUT /friends/{userId}/photo-access`). */
export function useGrantPhotoAccessMutation() {
  return usePhotoAccessMutation(true, (userId) => friendsApi.grantPhotoAccess(userId));
}

/** Withdraws that access (`DELETE /friends/{userId}/photo-access`). */
export function useRevokePhotoAccessMutation() {
  return usePhotoAccessMutation(false, (userId) => friendsApi.revokePhotoAccess(userId));
}
