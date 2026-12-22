/**
 * API shape for a user notification row returned by
 * `GET /v1/notifications?limit=10`.
 *
 * @module types/api/Notification
 */

import type { DisplayPhoto } from './DisplayPhoto';

/**
 * Discriminant union of supported notification types.
 *
 * Maps directly to the `type` column in the Notifications DynamoDB table
 * (backend phase-15 F2.1).
 */
export type NotificationType =
  | 'chat_message'
  | 'friend_request'
  | 'friend_request_received'
  | 'friend_request_accepted';

/**
 * A single notification row as returned by the backend.
 *
 * The `read_at` field is `null` when the notification has not yet been read.
 * On `POST /v1/notifications/mark-all-read`, the backend sets `read_at` to the
 * current UTC timestamp for every unread row belonging to the authenticated
 * user.
 */
export interface AppNotification {
  /** Opaque notification identifier. */
  readonly notification_id: string;
  /** Discriminant field — determines the body copy and deep-link target. */
  readonly type: NotificationType;
  /**
   * Opaque user identifier of the actor that triggered this notification.
   *
   * - For `friend_request_received` (and legacy `friend_request`): the sender.
   * - For `friend_request_accepted`: the acceptor.
   * - For `chat_message`: the message sender.
   */
  readonly actor_user_id: string;
  /**
   * The actor's picture as decided by the server: FRIEND tier when the actor
   * is currently a friend, otherwise PUBLIC. `{ kind: 'default' }` when the
   * actor is unknown or deleted. Render it only through `UserPhoto`.
   */
  readonly actor_display_photo: DisplayPhoto;
  /** Display name of the actor. May be empty when the backend has no name. */
  readonly actor_first_name: string;
  /**
   * Optional opaque chat room identifier.
   *
   * Present for `chat_message` and `friend_request_accepted` types.
   * `null` for `friend_request_received`.
   */
  readonly room_id: string | null;
  /**
   * ISO-8601 timestamp when this notification was created.
   */
  readonly created_at: string;
  /**
   * ISO-8601 timestamp when this notification was read, or `null` if unread.
   */
  readonly read_at: string | null;
}

/**
 * Response envelope for `GET /v1/notifications?limit=N`.
 */
export interface NotificationsResponse {
  readonly notifications: readonly AppNotification[];
}
