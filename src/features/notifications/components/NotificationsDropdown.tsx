/**
 * NotificationsDropdown — bell dropdown panel for the landing header.
 *
 * Renders a positioned panel anchored to the top-right of the screen (via
 * `position: 'absolute'`). Lists the 10 most recent notifications from
 * `useNotificationsQuery`, newest-first. Each row shows:
 *
 * - Actor avatar (from `actor_photo_url`, falling back to initials).
 * - Body text interpolated from `t('notifications.<type>.body')` with the
 *   actor's first name.
 * - Relative timestamp (`t('notifications.timestamp.*')`).
 *
 * Tapping a row calls `dispatchNotification` (the shared routing helper from
 * `notificationHandlers.ts`) and closes the dropdown.
 *
 * Empty state: `t('notifications.empty')`.
 *
 * **Implementation note:** `position: 'absolute'` is used instead of a
 * `Modal` to avoid safe-area conflicts on iOS. The panel is clipped to the
 * screen via `maxHeight` and uses `ScrollView` for the list.
 *
 * @module features/notifications/components/NotificationsDropdown
 */

import React, { useCallback, useMemo } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { Text as RNText } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';

import { useTheme } from '@/theme';
import { textStyles } from '@/theme/typography';
import type { Theme } from '@/theme/theme';
import { t } from '@/labels';
import { Avatar } from '@/components';
import type { AppNotification } from '@/types/api/Notification';
import {
  dispatchNotification,
} from '@/services/push/notificationHandlers';
import { navigationRef } from '@/navigation/navigationRef';
import { useCreateOrGetRoomMutation } from '@/features/chat/api';

// ── Types ─────────────────────────────────────────────────────────────────────

/**
 * Props for `NotificationsDropdown`.
 */
export interface NotificationsDropdownProps {
  /**
   * Whether the dropdown panel is visible.
   */
  readonly visible: boolean;
  /**
   * Called when the user taps outside the panel or taps a row (after the
   * row's navigation has been dispatched).
   */
  readonly onClose: () => void;
  /**
   * The notification rows to display, sorted newest-first.
   * Typically `useNotificationsQuery().data ?? []`.
   */
  readonly notifications: readonly AppNotification[];
  /**
   * Optional testID for the outer panel (used in tests).
   *
   * @default 'notifications-dropdown'
   */
  readonly testID?: string;
}

// ── Helpers ───────────────────────────────────────────────────────────────────

/**
 * Returns a human-readable relative timestamp string for a notification's
 * `created_at` ISO string using the label keys under `notifications.timestamp`.
 *
 * @param isoString - ISO-8601 date string from the notification row.
 * @returns Localised relative time string.
 */
function formatRelativeTime(isoString: string): string {
  const diffMs = Date.now() - new Date(isoString).getTime();
  const diffSec = Math.floor(diffMs / 1000);
  const diffMin = Math.floor(diffSec / 60);
  const diffHour = Math.floor(diffMin / 60);
  const diffDay = Math.floor(diffHour / 24);

  if (diffMin < 1) return t('notifications.timestamp.justNow');
  if (diffHour < 1) return t('notifications.timestamp.minutesAgo').replace('{n}', String(diffMin));
  if (diffDay < 1) return t('notifications.timestamp.hoursAgo').replace('{n}', String(diffHour));
  return t('notifications.timestamp.daysAgo').replace('{n}', String(diffDay));
}

/**
 * Returns the body text for a notification row by interpolating the actor's
 * first name into the type-specific label.
 *
 * Falls back to the `chat_message` body for unknown types so a rogue type
 * never crashes the render.
 *
 * @param notification - The notification row.
 * @returns Localised body string.
 */
function formatNotificationBody(notification: AppNotification): string {
  const name = notification.actor_first_name ?? '';
  const knownTypes = ['friend_request', 'friend_request_accepted', 'chat_message'] as const;
  type KnownType = (typeof knownTypes)[number];

  const isKnown = (t: string): t is KnownType =>
    (knownTypes as readonly string[]).includes(t);

  const bodyKey = isKnown(notification.type)
    ? (`notifications.${notification.type}.body` as const)
    : 'notifications.chat_message.body';

  return t(bodyKey).replace('{name}', name);
}

// ── Component ─────────────────────────────────────────────────────────────────

/**
 * Absolute-positioned notification dropdown panel.
 *
 * Renders nothing when `visible === false` so the caller does not need to
 * unmount it — the panel simply has zero height when hidden.
 */
export function NotificationsDropdown({
  visible,
  onClose,
  notifications,
  testID = 'notifications-dropdown',
}: NotificationsDropdownProps): React.ReactElement | null {
  const theme = useTheme();
  const queryClient = useQueryClient();
  const createOrGetRoom = useCreateOrGetRoomMutation();
  const styles = useMemo(() => createStyles(theme), [theme]);

  /**
   * Handles a tap on a notification row: dispatches the deep-link navigation
   * via the shared `dispatchNotification` helper, then closes the dropdown.
   */
  const handleItemPress = useCallback(
    (notification: AppNotification) => {
      void dispatchNotification(
        {
          type: notification.type,
          room_id: notification.room_id ?? undefined,
          user_id: notification.actor_user_id,
        },
        {
          navigation: navigationRef,
          queryClient,
          createRoom: createOrGetRoom.mutateAsync,
        },
      );
      onClose();
    },
    [queryClient, createOrGetRoom.mutateAsync, onClose],
  );

  if (!visible) return null;

  return (
    <>
      {/* Invisible touch-absorbing backdrop — tapping outside closes the panel */}
      <Pressable
        style={styles.backdrop}
        onPress={onClose}
        accessibilityRole="button"
        accessibilityLabel="Close notifications"
        testID="notifications-dropdown-backdrop"
      />

      {/* Dropdown panel */}
      <View style={styles.panel} testID={testID} pointerEvents="box-none">
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {notifications.length === 0 ? (
            <View style={styles.emptyRow} testID="notifications-empty-state">
              <RNText style={[textStyles.body.md, styles.emptyText]}>
                {t('notifications.empty')}
              </RNText>
            </View>
          ) : (
            notifications.map((notification) => (
              <Pressable
                key={notification.notification_id}
                style={[
                  styles.row,
                  notification.read_at === null && styles.rowUnread,
                ]}
                onPress={() => handleItemPress(notification)}
                accessibilityRole="button"
                accessibilityLabel={formatNotificationBody(notification)}
                testID={`notification-row-${notification.notification_id}`}
              >
                {/* Actor avatar */}
                <Avatar
                  uri={notification.actor_photo_url ?? undefined}
                  initials={(notification.actor_first_name ?? '?').slice(0, 1).toUpperCase()}
                  size="sm"
                  accessibilityLabel={notification.actor_first_name ?? ''}
                />

                {/* Body + timestamp */}
                <View style={styles.textBlock}>
                  <RNText
                    style={[textStyles.body.sm, styles.bodyText]}
                    numberOfLines={2}
                  >
                    {formatNotificationBody(notification)}
                  </RNText>
                  <RNText style={[textStyles.caption, styles.timestampText]}>
                    {formatRelativeTime(notification.created_at)}
                  </RNText>
                </View>

                {/* Unread indicator dot */}
                {notification.read_at === null && (
                  <View style={styles.unreadDot} testID="notification-unread-dot" />
                )}
              </Pressable>
            ))
          )}
        </ScrollView>
      </View>
    </>
  );
}

// ── Styles ─────────────────────────────────────────────────────────────────────

function createStyles(theme: Theme) {
  return StyleSheet.create({
    // Full-screen invisible backdrop — sits below the panel in z-order but
    // above the rest of the screen content so taps outside the panel close it.
    backdrop: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      zIndex: 10,
    },
    // Dropdown panel anchored to the top-right of the screen, below the header.
    panel: {
      position: 'absolute',
      top: 0,
      right: theme.spacing.md,
      width: 300,
      maxHeight: 380,
      backgroundColor: theme.colors.bg.elevated,
      borderRadius: theme.radii.md,
      borderWidth: 1,
      borderColor: theme.colors.border.default,
      zIndex: 11,
      ...theme.shadows.md,
      overflow: 'hidden',
    },
    scroll: {
      flex: 1,
    },
    scrollContent: {
      paddingVertical: theme.spacing.xs,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      paddingHorizontal: theme.spacing.md,
      paddingVertical: theme.spacing.sm,
      gap: theme.spacing.sm,
    },
    rowUnread: {
      backgroundColor: theme.colors.bg.muted,
    },
    textBlock: {
      flex: 1,
      gap: theme.spacing.xs,
    },
    bodyText: {
      color: theme.colors.text.primary,
    },
    timestampText: {
      color: theme.colors.text.tertiary,
    },
    unreadDot: {
      width: 8,
      height: 8,
      borderRadius: 4,
      backgroundColor: theme.colors.notification.dot,
      marginTop: 4,
      flexShrink: 0,
    },
    emptyRow: {
      paddingHorizontal: theme.spacing.md,
      paddingVertical: theme.spacing.lg,
      alignItems: 'center',
    },
    emptyText: {
      color: theme.colors.text.tertiary,
    },
  });
}
