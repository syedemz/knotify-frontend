/**
 * Android notification channels.
 *
 * The backend names a `channelId` on every Expo push (`messages` for chat,
 * `connections` for friend requests). Android silently drops a push whose
 * channel does not exist on the device, so these must be created at startup,
 * independent of push-token registration.
 *
 * Channel settings are immutable once created on a device (except name and
 * description) — pick the final values here before shipping.
 *
 * @module services/push/notificationChannels
 */

import * as Notifications from 'expo-notifications';

/** Brand pink (theme `brandPink`); also the notification accent colour. */
export const NOTIFICATION_ACCENT_COLOR = '#E91E63';

/**
 * Creates the Android channels. Caller is responsible for the Android guard.
 * `default` is kept for backward compatibility with older pushes.
 */
export async function setupNotificationChannels(): Promise<void> {
  await Notifications.setNotificationChannelAsync('default', {
    name: 'Default',
    importance: Notifications.AndroidImportance.MAX,
    lightColor: NOTIFICATION_ACCENT_COLOR,
  });
  await Notifications.setNotificationChannelAsync('messages', {
    name: 'Messages',
    importance: Notifications.AndroidImportance.MAX,
    enableVibrate: true,
    lightColor: NOTIFICATION_ACCENT_COLOR,
    // Message text is hidden on the lock screen and shown once unlocked.
    lockscreenVisibility: Notifications.AndroidNotificationVisibility.PRIVATE,
  });
  await Notifications.setNotificationChannelAsync('connections', {
    name: 'Connection requests',
    importance: Notifications.AndroidImportance.MAX,
    enableVibrate: true,
    lightColor: NOTIFICATION_ACCENT_COLOR,
    lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
  });
}
