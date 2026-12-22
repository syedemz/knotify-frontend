/**
 * HeaderBar — sticky top bar for the Marriage landing page.
 *
 * Layout:
 * - Left: filter icon (press is a no-op until phase 17 F5.4).
 * - Right: notification bell icon, with a small red dot when the signed-in
 *   user has at least one notification where `read_at === null` (derived from
 *   `useNotificationsQuery` — no dummy data).
 *
 * Tapping the bell opens the `NotificationsDropdown` panel and immediately
 * fires `useMarkAllNotificationsReadMutation` so the dot disappears.
 *
 * Per user directive for phase 12: the Sort pill and the green lightning-bolt
 * bubble shown in some reference screenshots are intentionally OMITTED.
 * Only filter icon (left) and bell icon (right) appear.
 *
 * @module features/landing/components/HeaderBar
 */

import React, { useCallback, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SlidersHorizontal, Bell } from 'lucide-react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import { useTheme } from '@/theme';
import type { Theme } from '@/theme/theme';
import { t } from '@/labels';
import {
  useNotificationsQuery,
  useMarkAllNotificationsReadMutation,
} from '@/features/notifications/api';
import { isBellNotification } from '@/features/notifications/bellNotifications';
import { NotificationsDropdown } from '@/features/notifications/components/NotificationsDropdown';
import type { MarriageStackParamList } from '@/navigation/types';

// ── Types ─────────────────────────────────────────────────────────────────────

/**
 * Props for `HeaderBar`.
 *
 * The `hasUnreadNotifications` prop previously fed from dummy data has been
 * removed in story 17.F2.5. The unread state is now derived live from
 * `useNotificationsQuery`.
 */
export interface HeaderBarProps {
  // No props currently required. The interface is kept for forward-compat.
}

// ── Component ─────────────────────────────────────────────────────────────────

/**
 * Sticky header for the Marriage landing page.
 *
 * Renders a filter icon on the left and a notification bell on the right.
 * The bell shows a red dot when the signed-in user has unread notifications.
 * Tapping the bell opens the notification dropdown and marks all as read.
 */
export function HeaderBar(_props: HeaderBarProps): React.ReactElement {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const navigation =
    useNavigation<NativeStackNavigationProp<MarriageStackParamList>>();

  // ── Notifications state ──────────────────────────────────────────────────
  const { data: notifications = [], refetch: refetchNotifications } = useNotificationsQuery();
  const markAllRead = useMarkAllNotificationsReadMutation();

  const hasUnread = useMemo(
    () => notifications.some((n) => isBellNotification(n) && n.read_at === null),
    [notifications],
  );

  // ── Dropdown visibility ──────────────────────────────────────────────────
  const [dropdownVisible, setDropdownVisible] = useState(false);

  // Bottom edge of the header in window coordinates — the dropdown panel is
  // anchored just below it. `onLayout` seeds a value (the header sits at the
  // top of the screen); `measureInWindow` on bell press refines it.
  const containerRef = useRef<View>(null);
  const [headerBottom, setHeaderBottom] = useState(0);

  const handleLayout = useCallback((event: LayoutChangeEvent) => {
    const { y, height } = event.nativeEvent.layout;
    setHeaderBottom(y + height);
  }, []);

  const handleBellPress = useCallback(() => {
    containerRef.current?.measureInWindow((_x, y, _width, height) => {
      setHeaderBottom(y + height);
    });
    setDropdownVisible(true);
    // Fire mark-all-read immediately on open so the dot disappears instantly
    // via the optimistic update in the mutation.
    markAllRead.mutate();
  }, [markAllRead]);

  const handleDropdownClose = useCallback(() => {
    setDropdownVisible(false);
  }, []);

  return (
    <View
      ref={containerRef}
      onLayout={handleLayout}
      style={[styles.container, { paddingTop: insets.top + theme.spacing.sm }]}
      testID="landing-header-bar"
    >
      {/* Left: filter icon */}
      <Pressable
        onPress={() => navigation.navigate('FilterScreen')}
        accessibilityRole="button"
        accessibilityLabel={t('landing.header.filter')}
        testID="landing-header-filter-button"
        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        style={styles.iconButton}
      >
        <SlidersHorizontal
          size={22}
          color={theme.colors.text.primary}
          strokeWidth={1.8}
        />
      </Pressable>

      {/* Right: notification bell with optional unread dot */}
      <Pressable
        onPress={handleBellPress}
        accessibilityRole="button"
        accessibilityLabel={t('landing.header.notifications')}
        testID="landing-header-bell-button"
        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        style={styles.iconButton}
      >
        <View style={styles.bellWrapper}>
          <Bell
            size={22}
            color={theme.colors.text.primary}
            strokeWidth={1.8}
          />
          {hasUnread && (
            <View
              style={styles.unreadDot}
              testID="landing-header-unread-dot"
            />
          )}
        </View>
      </Pressable>

      {/* Notifications dropdown — full-screen Modal, panel anchored below the header */}
      <NotificationsDropdown
        visible={dropdownVisible}
        onClose={handleDropdownClose}
        notifications={notifications}
        onPhotoExpired={refetchNotifications}
        anchorTop={headerBottom}
        testID="notifications-dropdown"
      />
    </View>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────────

function createStyles(theme: Theme) {
  return StyleSheet.create({
    container: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: theme.spacing.lg,
      // paddingTop is applied inline from safe-area insets; keep bottom
      // padding here so touch targets stay comfortably tall.
      paddingBottom: theme.spacing.sm,
      backgroundColor: theme.colors.bg.primary,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: theme.colors.border.default,
      // Subtle elevation so the header stays visually distinct from any
      // white content immediately below (e.g. the rounded top of the hero).
      ...theme.shadows.sm,
      zIndex: 2,
    },
    iconButton: {
      width: 40,
      height: 40,
      alignItems: 'center',
      justifyContent: 'center',
    },
    bellWrapper: {
      position: 'relative',
    },
    unreadDot: {
      position: 'absolute',
      top: -1,
      right: -1,
      width: 8,
      height: 8,
      borderRadius: 4,
      backgroundColor: theme.colors.notification.dot,
      borderWidth: 1.5,
      borderColor: theme.colors.bg.primary,
    },
  });
}
