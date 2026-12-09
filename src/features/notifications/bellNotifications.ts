/**
 * Bell-dropdown notification filtering.
 *
 * The bell only surfaces friend-request lifecycle events. Chat messages are
 * deliberately excluded (product decision) — they reach the user through push
 * and the Chat tab badge instead. `friend_request` is the legacy alias of
 * `friend_request_received`.
 *
 * @module features/notifications/bellNotifications
 */

import type { AppNotification } from '@/types/api/Notification';

const BELL_TYPES: ReadonlySet<string> = new Set([
  'friend_request',
  'friend_request_received',
  'friend_request_accepted',
]);

/**
 * Whether a notification is shown in the bell dropdown (and counts towards
 * the bell's unread dot).
 *
 * @param notification - A notification row from `GET /v1/notifications`.
 */
export function isBellNotification(notification: AppNotification): boolean {
  return BELL_TYPES.has(notification.type);
}
