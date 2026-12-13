/**
 * Typed REST endpoint helpers.
 *
 * Centralises the `method` + `path` pair for each backend route so callers
 * don't hand-type HTTP paths. Each helper is a thin wrapper over
 * {@link request} from `./httpClient`; typing comes from the `UserProfile` /
 * `UserProfileWritable` / `Friend` shapes in `src/types/api/`.
 *
 * Backend config authority: `knotify-backend/backend-config.json` →
 * `restApi.routes`.
 *
 * @module services/api/endpoints
 */

import { request } from './httpClient';
import type {
  PublicProfile,
  UserProfile,
  UserProfileWritable,
} from '@/types/api/UserProfile';
import type { DeckResponse, DeckRow } from '@/types/api/DeckProfile';
import type { Friend } from '@/types/api/Friend';
import type { FriendRequest } from '@/types/api/FriendRequest';
import type {
  AppNotification,
  NotificationsResponse,
} from '@/types/api/Notification';
import type {
  DisplayPhoto,
  GalleryPhotoStatusResponse,
  GalleryUploadSlot,
  OwnGalleryPhoto,
  PhotoAccessResponse,
  PhotoSettings,
  PhotoSettingsPatch,
} from '@/types/api/DisplayPhoto';
import type { NewsCategory, NewsPage } from '@/types/api/News';
import type { ReelsPage } from '@/types/api/Reels';
import type { FiltersPayload } from '@/types/api/DeckFilterPreferences';
import type {
  IdentityDocumentSlot,
  IdentityDocumentSlotRequest,
  IdentityDocumentStatusResponse,
} from '@/types/api/IdentityDocument';

// ── Profile ──────────────────────────────────────────────────────────────────

/** Body of the 202 response from `DELETE /profile/me`. */
export interface DeleteAccountResponse {
  /** ARN of the asynchronous account-deletion execution. */
  executionArn: string;
}

/**
 * Typed helpers for `/profile/*` endpoints.
 */
export const profileApi = {
  /** `GET /profile/me` — fetch the signed-in user's own profile. */
  getMe: (): Promise<UserProfile> =>
    request<UserProfile>({ method: 'GET', path: '/profile/me' }),

  /**
   * `PATCH /profile/me` — update the signed-in user's own profile.
   *
   * Partial writes only. The backend enforces the immutable-after-set
   * constraint on `first_name`, `last_name`, `sex`, `birthday`, etc.
   */
  updateMe: (patch: Partial<UserProfileWritable>): Promise<UserProfile> =>
    request<UserProfile>({ method: 'PATCH', path: '/profile/me', body: patch }),

  /**
   * `DELETE /profile/me` — soft-delete the signed-in user's account.
   *
   * The backend disables the Cognito user immediately and finishes the
   * cleanup asynchronously; it answers 202 with the step-function execution
   * ARN. `purge_immediately: false` keeps the standard retention window.
   *
   * @returns The accepted deletion's `executionArn`.
   */
  deleteAccount: (): Promise<DeleteAccountResponse> =>
    request<DeleteAccountResponse>({
      method: 'DELETE',
      path: '/profile/me',
      body: { purge_immediately: false },
    }),

  /**
   * `GET /profiles/:userId` — fetch another user's public profile by their
   * `user_id` (Cognito sub).
   *
   * Per architecture §8.3. Used wherever the client needs to resolve a
   * `user_id → UserProfile` without the full friendship context — e.g. modal
   * listener hosts, ChatListScreen row headers, ChatRoomScreen header.
   *
   * The amount returned depends on the relationship (see `PublicProfile.view`):
   * `full` for friends, `request` for pending requests (no phone number),
   * `deck` (13 card fields) for anyone else. Fields outside the returned view
   * are absent. Throws {@link ApiError} with `status === 404` when the user is
   * unknown or blocked in either direction.
   *
   * @param userId - The `user_id` (Cognito sub) to look up.
   * @returns The {@link PublicProfile} for that user.
   */
  getProfileById: (userId: string): Promise<PublicProfile> =>
    request<PublicProfile>({ method: 'GET', path: `/profiles/${userId}` }),
} as const;

// ── Match ────────────────────────────────────────────────────────────────────

/**
 * Typed helpers for `/match/*` endpoints.
 *
 * `/match/deck` requires `profile_complete_verified=true` on the viewer. The
 * backend returns 403 otherwise — `RootNavigator` already gates on
 * `profileComplete`, so this is a defensive edge.
 */
export const matchApi = {
  /**
   * `GET /match/deck` — fetch the current deck of candidate profiles.
   *
   * Returns the full {@link DeckResponse} envelope — callers get both
   * `results` (array of {@link DeckProfile}) and `next_cursor` (for
   * pagination). Pass an opaque `cursor` string from a previous response's
   * `next_cursor` to fetch subsequent pages.
   *
   * @param cursor - Optional opaque cursor string from a previous response's
   *   `next_cursor` field. When omitted the backend starts at the first page
   *   for the current shuffle epoch.
   */
  getDeck: (cursor?: string): Promise<DeckResponse> =>
    request<DeckResponse>({
      method: 'GET',
      path: '/match/deck',
      query: cursor !== undefined ? { cursor } : undefined,
    }),
} as const;

// ── Bookmarks ────────────────────────────────────────────────────────────────

/**
 * Typed helpers for `/bookmarks` endpoints. Rows come back at PUBLIC tier,
 * so a blurred photo stays blurred even for a friend.
 */
export const bookmarksApi = {
  /** `GET /bookmarks` — the signed-in user's bookmarked profiles. */
  list: async (): Promise<readonly DeckRow[]> => {
    const resp = await request<{ bookmarks: DeckRow[] }>({
      method: 'GET',
      path: '/bookmarks',
    });
    return resp.bookmarks;
  },

  /** `POST /bookmarks` — bookmark a user (idempotent). */
  add: (userId: string): Promise<unknown> =>
    request<unknown>({ method: 'POST', path: '/bookmarks', body: { userId } }),

  /** `DELETE /bookmarks/{userId}` — remove a bookmark (idempotent). */
  remove: (userId: string): Promise<unknown> =>
    request<unknown>({ method: 'DELETE', path: `/bookmarks/${userId}` }),
} as const;

// ── Friends ──────────────────────────────────────────────────────────────────

/**
 * Typed helpers for `/friends/*` endpoints.
 *
 * The backend normalises the `user_a`/`user_b` canonicalization server-side;
 * the client always receives the counterpart's profile — never the raw
 * friendship row (see architecture §11.7).
 */
export const friendsApi = {
  /**
   * `GET /friends` — fetch the signed-in user's accepted friends list.
   *
   * Returns an array of {@link Friend} items. Each item is the counterpart
   * user's full profile. The endpoint requires a valid session JWT.
   *
   * @returns An array of {@link Friend} profiles (may be empty).
   */
  list: async (): Promise<readonly Friend[]> => {
    const resp = await request<{ friends?: Friend[] } | Friend[]>({
      method: 'GET',
      path: '/friends',
    });
    return Array.isArray(resp) ? resp : (resp.friends ?? []);
  },

  /**
   * `DELETE /friends/{userId}` — remove the friendship with the given user.
   *
   * The server call is idempotent — 200 is returned whether or not a
   * friendship row existed. After the Aurora DELETE commits, the backend
   * also flips `friendship_active=false` on the shared `ChatRooms`
   * DynamoDB row so future `sendMessage` calls from either side return
   * `RoomReadOnly`. See `knotify-backend/.../friends/handler.py`
   * `_handle_delete_friend`.
   *
   * The response body (`{"deleted": true}` or with
   * `chat_room_update_pending`) is ignored by the client — a 2xx status
   * means the friendship is severed.
   *
   * @param userId - `user_id` of the counterpart to unfriend.
   */
  unfriend: (userId: string): Promise<void> =>
    request<void>({
      method: 'DELETE',
      path: `/friends/${userId}`,
    }),

  /**
   * `PUT /friends/{userId}/photo-access` — let one friend see the caller's
   * clear photos. Idempotent. `404 not_friends` when the id is not a current
   * friend; `409 avatar_active` while the caller's avatar is on.
   */
  grantPhotoAccess: (userId: string): Promise<PhotoAccessResponse> =>
    request<PhotoAccessResponse>({
      method: 'PUT',
      path: `/friends/${userId}/photo-access`,
    }),

  /**
   * `DELETE /friends/{userId}/photo-access` — withdraw the grant. Idempotent,
   * allowed while the avatar is active.
   */
  revokePhotoAccess: (userId: string): Promise<PhotoAccessResponse> =>
    request<PhotoAccessResponse>({
      method: 'DELETE',
      path: `/friends/${userId}/photo-access`,
    }),
} as const;

// ── Friend requests ───────────────────────────────────────────────────────────

/**
 * Typed helpers for `/friend-requests/*` endpoints per architecture §11.2.8.
 *
 * GET methods use a `direction` query parameter.
 * Mutation methods (POST / DELETE) added in story 16.FR2.
 */
export const friendRequestsApi = {
  /**
   * `GET /friend-requests?direction=incoming` — fetch pending friend requests
   * sent to the signed-in user.
   *
   * Returns an array of {@link FriendRequest} rows. The endpoint requires a
   * valid session JWT.
   *
   * @returns An array of incoming {@link FriendRequest} rows (may be empty).
   */
  listIncoming: async (): Promise<readonly FriendRequest[]> => {
    const resp = await request<{ friend_requests?: FriendRequest[] } | FriendRequest[]>({
      method: 'GET',
      path: '/friend-requests',
      query: { direction: 'incoming' },
    });
    return Array.isArray(resp) ? resp : (resp.friend_requests ?? []);
  },

  /**
   * `GET /friend-requests?direction=outgoing` — fetch pending friend requests
   * sent by the signed-in user.
   *
   * Returns an array of {@link FriendRequest} rows. The endpoint requires a
   * valid session JWT.
   *
   * @returns An array of outgoing {@link FriendRequest} rows (may be empty).
   */
  listOutgoing: async (): Promise<readonly FriendRequest[]> => {
    const resp = await request<{ friend_requests?: FriendRequest[] } | FriendRequest[]>({
      method: 'GET',
      path: '/friend-requests',
      query: { direction: 'outgoing' },
    });
    return Array.isArray(resp) ? resp : (resp.friend_requests ?? []);
  },

  /**
   * `POST /friend-requests` — send a new friend request to the given user.
   *
   * Returns the newly-created {@link FriendRequest} row. Throws
   * {@link ApiError} with `status === 409` when a request to that user is
   * already pending (the callsite checks `ApiError.code` and renders an
   * "already sent" affordance instead of an error banner per §11.2.8).
   *
   * @param toUserId - `user_id` of the target recipient.
   * @returns The created {@link FriendRequest} row.
   */
  send: (toUserId: string): Promise<FriendRequest> =>
    request<FriendRequest>({
      method: 'POST',
      path: '/friend-requests',
      body: { toUserId },
    }),

  /**
   * `POST /friend-requests/{id}/accept` — accept an incoming friend request.
   *
   * Returns the updated {@link FriendRequest} row (status becomes `'accepted'`).
   *
   * @param requestId - The `request_id` of the request to accept.
   * @returns The updated {@link FriendRequest} row.
   */
  accept: (requestId: string): Promise<FriendRequest> =>
    request<FriendRequest>({
      method: 'POST',
      path: `/friend-requests/${requestId}/accept`,
    }),

  /**
   * `POST /friend-requests/{id}/decline` — decline an incoming friend request.
   *
   * Returns the updated {@link FriendRequest} row (status becomes `'declined'`).
   *
   * @param requestId - The `request_id` of the request to decline.
   * @returns The updated {@link FriendRequest} row.
   */
  decline: (requestId: string): Promise<FriendRequest> =>
    request<FriendRequest>({
      method: 'POST',
      path: `/friend-requests/${requestId}/decline`,
    }),

  /**
   * `DELETE /friend-requests/{id}` — cancel an outgoing friend request that
   * the signed-in user sent.
   *
   * Returns the updated {@link FriendRequest} row (status becomes `'cancelled'`).
   *
   * @param requestId - The `request_id` of the outgoing request to cancel.
   * @returns The updated {@link FriendRequest} row.
   */
  cancel: (requestId: string): Promise<FriendRequest> =>
    request<FriendRequest>({
      method: 'DELETE',
      path: `/friend-requests/${requestId}`,
    }),
} as const;

// ── Blocks ────────────────────────────────────────────────────────────────────

/**
 * Minimal shape of a blocked-user record returned by `GET /blocks`.
 *
 * Per architecture §11.2.8: each row contains the `user_id` of the user the
 * signed-in user has blocked. Backend phase-15 story F4.1 enriches the
 * response with a lightweight profile snapshot so the Blocked grid in
 * ExploreHomeScreen (story 17.F4.6) can render the name and photo without
 * a secondary profile fetch per card. All enrichment fields are optional so
 * the existing `BlockedUsersScreen` (story 16.10) continues to work if the
 * backend rolls out the enrichment gradually.
 */
export interface BlockedUser {
  /** `user_id` of the blocked user. */
  user_id: string;
  /** ISO-8601 timestamp when the block was created. */
  created_at: string;
  /**
   * Given name snapshot — populated by backend phase-15 F4.1.
   * Absent when the backend has not yet enriched the response.
   */
  first_name?: string;
  /**
   * Family name snapshot — populated by backend phase-15 F4.1.
   * Absent when the backend has not yet enriched the response.
   */
  last_name?: string;
  /**
   * The blocked user's picture at PUBLIC tier, decided by the server.
   * Render it only through `UserPhoto`.
   */
  display_photo?: DisplayPhoto;
  /**
   * Biological sex of the blocked user, used to select the gender-based
   * avatar placeholder when no photo is available.
   * Absent when the backend has not yet enriched the response.
   */
  sex?: 'Male' | 'Female';
  /**
   * Age in years at time of block.
   * Absent when the backend has not yet enriched the response.
   */
  age?: number | null;
  /**
   * Job title snapshot.
   * Absent when the backend has not yet enriched the response.
   */
  job_title?: string | null;
}

/**
 * Typed helpers for `/blocks/*` endpoints per architecture §11.2.8.
 */
export const blocksApi = {
  /**
   * `GET /blocks` — fetch the list of users the signed-in user has blocked.
   *
   * Returns an array of {@link BlockedUser} records. The endpoint requires a
   * valid session JWT.
   *
   * @returns An array of {@link BlockedUser} records (may be empty).
   */
  list: async (): Promise<readonly BlockedUser[]> => {
    const resp = await request<{ blocks?: BlockedUser[] } | BlockedUser[]>({
      method: 'GET',
      path: '/blocks',
    });
    return Array.isArray(resp) ? resp : (resp.blocks ?? []);
  },

  /**
   * `POST /blocks` — block a user.
   *
   * Returns the newly-created {@link BlockedUser} record. Throws
   * {@link ApiError} on failure (e.g. 404 when `userId` does not exist).
   *
   * @param userId - `user_id` of the user to block.
   * @returns The created {@link BlockedUser} record.
   */
  block: (userId: string): Promise<BlockedUser> =>
    request<BlockedUser>({
      method: 'POST',
      path: '/blocks',
      body: { userId },
    }),

  /**
   * `DELETE /blocks/{userId}` — unblock a previously-blocked user.
   *
   * Returns the deleted {@link BlockedUser} record. Throws {@link ApiError}
   * with `status === 404` when no matching block exists.
   *
   * @param userId - `user_id` of the user to unblock.
   * @returns The deleted {@link BlockedUser} record.
   */
  unblock: (userId: string): Promise<BlockedUser> =>
    request<BlockedUser>({ method: 'DELETE', path: `/blocks/${userId}` }),
} as const;

// ── Notifications ─────────────────────────────────────────────────────────────

/**
 * Typed helpers for `/v1/notifications/*` endpoints.
 *
 * Both endpoints require a valid session JWT.
 */
export const notificationsApi = {
  /**
   * `GET /v1/notifications?limit=N` — fetch the most recent N notifications
   * for the signed-in user, sorted newest-first.
   *
   * @param limit - Maximum number of rows to return (backend default: 10).
   * @returns An array of {@link AppNotification} rows (may be empty).
   */
  list: async (limit: number): Promise<readonly AppNotification[]> => {
    const resp = await request<NotificationsResponse | readonly AppNotification[]>({
      method: 'GET',
      path: '/notifications',
      query: { limit },
    });
    if (Array.isArray(resp)) return resp;
    // resp is NotificationsResponse when not an array
    const envelope = resp as NotificationsResponse;
    return envelope.notifications ?? [];
  },

  /**
   * `POST /v1/notifications/mark-all-read` — mark every unread notification
   * as read for the signed-in user.
   *
   * Returns `void` — the client performs an optimistic cache update rather
   * than relying on the response body.
   */
  markAllRead: (): Promise<void> =>
    request<void>({
      method: 'POST',
      path: '/notifications/mark-all-read',
    }),
} as const;

// Re-export the Notification type for convenience.
export type { AppNotification } from '@/types/api/Notification';

// ── Filters ───────────────────────────────────────────────────────────────────

/**
 * Typed helpers for `/v1/profile/filters` endpoints.
 *
 * Both endpoints require a valid session JWT. The shape of the request and
 * response body is {@link FiltersPayload} defined in
 * `src/types/api/DeckFilterPreferences.ts`.
 */
export const filtersApi = {
  /**
   * `GET /v1/profile/filters` — fetch the signed-in user's saved deck-filter
   * preferences and inbound-profession gate settings.
   *
   * Returns the full {@link FiltersPayload} envelope including
   * `deck_filter_preferences`, `inbound_profession_filter_enabled`, and
   * `inbound_profession_filter_values`.
   *
   * @returns The caller's current {@link FiltersPayload}.
   */
  get: (): Promise<FiltersPayload> =>
    request<FiltersPayload>({ method: 'GET', path: '/profile/filters' }),

  /**
   * `PATCH /v1/profile/filters` — replace the signed-in user's saved
   * deck-filter preferences.
   *
   * The backend performs a full replacement (not a merge) of all three stored
   * columns on each call. Throws {@link ApiError} with code
   * `'invalid_filter_value'` on enum-validation failures, or
   * `'invalid_filter'` on range violations.
   *
   * @param payload - Full {@link FiltersPayload} to persist.
   * @returns The updated {@link FiltersPayload} as confirmed by the backend.
   */
  update: (payload: FiltersPayload): Promise<FiltersPayload> =>
    request<FiltersPayload>({
      method: 'PATCH',
      path: '/profile/filters',
      body: payload,
    }),
} as const;

// ── Photo presign ─────────────────────────────────────────────────────────────

/**
 * Request body shape for both presign endpoints.
 *
 * Both `POST /v1/profile/selfie` and `POST /v1/profile/photos` accept the same
 * two fields so the backend can validate the MIME type and choose the correct
 * S3 prefix.
 */
export interface PresignRequestBody {
  /** MIME type of the file, e.g. `'image/jpeg'`. */
  contentType: string;
  /** Original filename, used by the backend to build the S3 object key. */
  fileName: string;
}

/**
 * Response from either presign endpoint.
 *
 * The backend returns a time-limited presigned S3 URL for a `PUT` request and
 * the final S3 object key the client should store after the upload succeeds.
 */
export interface PresignResponse {
  /** Presigned S3 URL for a single `PUT` with the specified content-type. */
  uploadUrl: string;
  /** S3 object key to persist in the user's profile after the upload. */
  objectKey: string;
  /** ISO-8601 expiry time for the presigned URL. */
  expiresAt: string;
}

/**
 * Typed helpers for the photo-presign endpoints.
 *
 * These call the backend to obtain a presigned S3 `PUT` URL. The actual S3
 * upload is performed by the caller using a plain `fetch` — it must NOT go
 * through the {@link request} helper because S3 does not accept knotify JWTs.
 */
export const photoPresignApi = {
  /**
   * `POST /v1/profile/selfie` — request a presigned S3 URL for uploading a
   * registration selfie.
   *
   * The backend places the object in the sex-partitioned selfie bucket under
   * the `Selfie/` prefix. The returned `objectKey` should be stored in
   * `draft.selfie_key` and included in the final onboarding PATCH.
   *
   * @param body - `{ contentType, fileName }` for the selfie file.
   * @returns A {@link PresignResponse} with the presigned URL and object key.
   * @throws {@link ApiError} on any non-2xx backend response.
   */
  presignSelfie: (body: PresignRequestBody): Promise<PresignResponse> =>
    request<PresignResponse>({
      method: 'POST',
      path: '/profile/selfie',
      body,
    }),
} as const;

// ── Photos ────────────────────────────────────────────────────────────────────

/**
 * Typed helpers for `/profile/gallery/*` (up to 6 photos per user).
 *
 * Upload flow: `createSlot` → multipart POST to S3 → `complete` →
 * poll `getStatus` until `ready` or `failed`.
 */
export const galleryApi = {
  /** `POST /profile/gallery` — create a photo slot and get the presigned form. */
  createSlot: (): Promise<GalleryUploadSlot> =>
    request<GalleryUploadSlot>({ method: 'POST', path: '/profile/gallery' }),

  /** `POST /profile/gallery/{photoId}/complete` — start processing; answers at once. */
  complete: (photoId: string): Promise<GalleryPhotoStatusResponse> =>
    request<GalleryPhotoStatusResponse>({
      method: 'POST',
      path: `/profile/gallery/${photoId}/complete`,
    }),

  /** `GET /profile/gallery/{photoId}` — processing status of one photo. */
  getStatus: (photoId: string): Promise<GalleryPhotoStatusResponse> =>
    request<GalleryPhotoStatusResponse>({
      method: 'GET',
      path: `/profile/gallery/${photoId}`,
    }),

  /** `GET /profile/gallery` — the caller's ready photos, main first. */
  list: async (): Promise<readonly OwnGalleryPhoto[]> => {
    const resp = await request<{ photos: OwnGalleryPhoto[] }>({
      method: 'GET',
      path: '/profile/gallery',
    });
    return resp.photos;
  },

  /** `DELETE /profile/gallery/{photoId}` — delete one photo. */
  remove: (photoId: string): Promise<void> =>
    request<void>({ method: 'DELETE', path: `/profile/gallery/${photoId}` }),

  /** `DELETE /profile/gallery` — delete every photo of the caller. */
  removeAll: (): Promise<void> =>
    request<void>({ method: 'DELETE', path: '/profile/gallery' }),

  /** `PUT /profile/gallery/{photoId}/main` — make a ready photo the main photo. */
  setMain: async (photoId: string): Promise<OwnGalleryPhoto> => {
    const resp = await request<{ photo: OwnGalleryPhoto }>({
      method: 'PUT',
      path: `/profile/gallery/${photoId}/main`,
    });
    return resp.photo;
  },
} as const;

/**
 * Typed helpers for `/profile/identity-document`.
 *
 * Upload flow: `createSlot` -> multipart POST to S3 -> `complete`. `getStatus`
 * can be called at any time. The backend never returns the document itself.
 */
export const identityDocumentApi = {
  /** `POST /profile/identity-document` — get the presigned form for one file. */
  createSlot: (body: IdentityDocumentSlotRequest): Promise<IdentityDocumentSlot> =>
    request<IdentityDocumentSlot>({ method: 'POST', path: '/profile/identity-document', body }),

  /** `POST /profile/identity-document/{documentId}/complete` — the server checks size and first bytes. */
  complete: (documentId: string): Promise<IdentityDocumentStatusResponse> =>
    request<IdentityDocumentStatusResponse>({
      method: 'POST',
      path: `/profile/identity-document/${documentId}/complete`,
    }),

  /** `GET /profile/identity-document` — `none`, `pending` or `uploaded`. */
  getStatus: (): Promise<IdentityDocumentStatusResponse> =>
    request<IdentityDocumentStatusResponse>({ method: 'GET', path: '/profile/identity-document' }),
} as const;

/** Typed helpers for `/profile/photo-settings` (visibility toggles and avatar). */
export const photoSettingsApi = {
  /** `GET /profile/photo-settings` — the full own state. */
  get: (): Promise<PhotoSettings> =>
    request<PhotoSettings>({ method: 'GET', path: '/profile/photo-settings' }),

  /**
   * `PATCH /profile/photo-settings` — change any of the four fields. Returns
   * the full state after the change. Choosing an avatar goes through here,
   * never through `PATCH /profile/me`.
   */
  update: (patch: PhotoSettingsPatch): Promise<PhotoSettings> =>
    request<PhotoSettings>({
      method: 'PATCH',
      path: '/profile/photo-settings',
      body: patch,
    }),
} as const;

// ── News ─────────────────────────────────────────────────────────────────────

/** Parameters of {@link newsApi.getPage}. */
export interface NewsPageParams {
  readonly category: NewsCategory;
  /** Previous page's `next_cursor`, passed back unchanged. */
  readonly cursor?: string;
  /** Starts a new order; only for a first page (no cursor). */
  readonly seed?: string;
}

/**
 * Typed helper for `GET /v1/news` (backend story 16.F5.2).
 */
export const newsApi = {
  /** One page of headlines for a category. */
  getPage: ({ category, cursor, seed }: NewsPageParams): Promise<NewsPage> =>
    request<NewsPage>({
      method: 'GET',
      path: '/news',
      query: {
        category,
        ...(cursor !== undefined && { cursor }),
        ...(seed !== undefined && { seed }),
      },
    }),
} as const;

// ── Reels ────────────────────────────────────────────────────────────────────

/** Parameters of {@link reelsApi.getPage}. */
export interface ReelsPageParams {
  /** Previous page's `next_cursor`, passed back unchanged. */
  readonly cursor?: string;
  /** Starts a new order; only for a first page (no cursor). */
  readonly seed?: string;
  /** 1 to 20; the server default is 10. */
  readonly limit?: number;
}

/**
 * Typed helper for `GET /v1/reels` (backend story 16.F6.1).
 */
export const reelsApi = {
  /** One page of the seeded reels feed. */
  getPage: ({ cursor, seed, limit }: ReelsPageParams = {}): Promise<ReelsPage> =>
    request<ReelsPage>({
      method: 'GET',
      path: '/reels',
      query: {
        ...(cursor !== undefined && { cursor }),
        ...(seed !== undefined && { seed }),
        ...(limit !== undefined && { limit }),
      },
    }),
} as const;
