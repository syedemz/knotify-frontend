/**
 * NotificationsDropdown — bell dropdown panel for the landing header.
 *
 * Renders in a transparent full-screen `Modal` so that:
 *
 * - the backdrop covers the whole screen (tapping anywhere outside closes it,
 *   including on Android where touches outside a parent's bounds are dropped);
 * - the Android back button closes it (`onRequestClose`);
 * - the panel can be anchored just BELOW the header (`anchorTop`) instead of
 *   overlapping the header icons.
 *
 * Only friend-request lifecycle rows are shown (see `bellNotifications.ts`);
 * chat messages are intentionally filtered out. Each row shows the actor's
 * avatar (photo, falling back to the first-name initial), a bold name + action
 * text, and a relative timestamp. Tapping a row calls `dispatchNotification`
 * (shared with push taps) and closes the dropdown.
 *
 * Empty state: `t('notifications.empty')`.
 *
 * @module features/notifications/components/NotificationsDropdown
 */

import React, { useCallback, useMemo, useState } from 'react';
import {
  Modal,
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
import { isBellNotification } from '@/features/notifications/bellNotifications';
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
   * Called once when an actor's signed photo URL no longer loads. Pass the
   * notifications query's `refetch`.
   */
  readonly onPhotoExpired?: () => Promise<unknown>;
  /**
   * Window-relative Y coordinate of the header's bottom edge (safe-area inset
   * already included). The panel is placed a small gap below it.
   */
  readonly anchorTop: number;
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
 * Returns the name shown for a notification's actor, falling back to a
 * generic label when the backend has no first name.
 *
 * @param notification - The notification row.
 */
function formatActorName(notification: AppNotification): string {
  const name = notification.actor_first_name.trim();
  return name === '' ? t('notifications.unknownActor') : name;
}

/**
 * Returns the action text (without the actor name) for a bell notification.
 * `friend_request` is the legacy alias of `friend_request_received`.
 *
 * @param notification - A bell-renderable notification row.
 */
function formatActionText(notification: AppNotification): string {
  return notification.type === 'friend_request_accepted'
    ? t('notifications.friend_request_accepted.action')
    : t('notifications.friend_request_received.action');
}

// ── Component ─────────────────────────────────────────────────────────────────

/**
 * Bell dropdown rendered in a transparent full-screen modal.
 *
 * Renders nothing when `visible === false`.
 */
export function NotificationsDropdown({
  visible,
  onClose,
  notifications,
  onPhotoExpired,
  anchorTop,
  testID = 'notifications-dropdown',
}: NotificationsDropdownProps): React.ReactElement | null {
  const theme = useTheme();
  const queryClient = useQueryClient();
  const createOrGetRoom = useCreateOrGetRoomMutation();
  const styles = useMemo(() => createStyles(theme, anchorTop), [theme, anchorTop]);
  const rows = useMemo(() => notifications.filter(isBellNotification), [notifications]);
  // Notifications found stale (request declined / connection gone) during this
  // session — rendered de-emphasised. Local only; no backend call.
  const [staleIds, setStaleIds] = useState<ReadonlySet<string>>(() => new Set());

  /**
   * Handles a tap on a notification row: dispatches the deep-link navigation
   * via the shared `dispatchNotification` helper, then closes the dropdown.
   */
  const handleItemPress = useCallback(
    (notification: AppNotification) => {
      void (async () => {
        const result = await dispatchNotification(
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
        if (result === 'stale') {
          setStaleIds((prev) => new Set(prev).add(notification.notification_id));
        }
      })();
      onClose();
    },
    [queryClient, createOrGetRoom.mutateAsync, onClose],
  );

  if (!visible) return null;

  return (
    <Modal
      transparent
      visible
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      {/* Full-screen invisible backdrop — tapping outside the panel closes it */}
      <Pressable
        style={styles.backdrop}
        onPress={onClose}
        accessibilityRole="button"
        accessibilityLabel="Close notifications"
        testID="notifications-dropdown-backdrop"
      />

      <View style={styles.panel} testID={testID}>
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {rows.length === 0 ? (
            <View style={styles.emptyRow} testID="notifications-empty-state">
              <RNText style={[textStyles.body.md, styles.emptyText]}>
                {t('notifications.empty')}
              </RNText>
            </View>
          ) : (
            rows.map((notification) => {
              const actorName = formatActorName(notification);
              const actionText = formatActionText(notification);
              const isUnread = notification.read_at === null;
              return (
                <Pressable
                  key={notification.notification_id}
                  style={[
                    styles.row,
                    isUnread && styles.rowUnread,
                    staleIds.has(notification.notification_id) && styles.rowStale,
                  ]}
                  onPress={() => handleItemPress(notification)}
                  accessibilityRole="button"
                  accessibilityLabel={`${actorName} ${actionText}`}
                  testID={`notification-row-${notification.notification_id}`}
                >
                  <Avatar
                    displayPhoto={notification.actor_display_photo}
                    onExpired={onPhotoExpired}
                    initials={actorName.slice(0, 1)}
                    size="md"
                    accessibilityLabel={actorName}
                  />

                  <View style={styles.textBlock}>
                    <RNText
                      style={[textStyles.body.sm, styles.bodyText]}
                      numberOfLines={2}
                    >
                      <RNText style={[textStyles.label.sm, styles.actorName]}>
                        {actorName}
                      </RNText>
                      {` ${actionText}`}
                    </RNText>
                    <RNText style={[textStyles.caption, styles.timestampText]}>
                      {formatRelativeTime(notification.created_at)}
                    </RNText>
                  </View>

                  {isUnread && (
                    <View style={styles.unreadDot} testID="notification-unread-dot" />
                  )}
                </Pressable>
              );
            })
          )}
        </ScrollView>
      </View>
    </Modal>
  );
}

// ── Styles ─────────────────────────────────────────────────────────────────────

function createStyles(theme: Theme, anchorTop: number) {
  return StyleSheet.create({
    // Full-screen invisible backdrop inside the Modal.
    backdrop: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
    },
    // Panel hangs just below the header's bottom edge, inset from the right.
    panel: {
      position: 'absolute',
      top: anchorTop + theme.spacing.xs,
      right: theme.spacing.sm,
      width: 320,
      maxHeight: 420,
      backgroundColor: theme.colors.bg.elevated,
      borderRadius: theme.radii.lg,
      borderWidth: 1,
      borderColor: theme.colors.border.default,
      ...theme.shadows.md,
      overflow: 'hidden',
    },
    scroll: {
      flexGrow: 0,
    },
    scrollContent: {
      paddingVertical: theme.spacing.xs,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: theme.spacing.md,
      paddingVertical: theme.spacing.md,
      gap: theme.spacing.md,
    },
    rowUnread: {
      backgroundColor: theme.colors.bg.muted,
    },
    rowStale: {
      opacity: 0.45,
    },
    textBlock: {
      flex: 1,
      gap: theme.spacing.xxs,
    },
    bodyText: {
      color: theme.colors.text.secondary,
    },
    actorName: {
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
      flexShrink: 0,
    },
    emptyRow: {
      paddingHorizontal: theme.spacing.lg,
      paddingVertical: theme.spacing.xxl,
      alignItems: 'center',
    },
    emptyText: {
      color: theme.colors.text.tertiary,
    },
  });
}
