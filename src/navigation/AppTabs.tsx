/**
 * Main application tab navigator.
 *
 * Registers the five bottom tabs: Marriage, Explore, Social, Chat, Menu.
 * - `Marriage` renders `MarriageLandingScreen` (phase 12.4).
 * - `Explore` renders `ExploreStack` (phase 13.5) — a nested native stack
 *   with Friends + Requests + Bookmarks subtabs and OtherProfileScreen.
 * - `Social` renders `SocialStack` (story 18.F5.1) — Kashmir News,
 *   International News and Reels subtabs.
 * - `Chat` renders `ChatStack` (phase 15.4) — a nested native stack with
 *   `ChatListScreen` and `ChatRoomScreen`.
 * - `Menu` renders `MenuStack` — a nested native stack that starts at
 *   `MenuHomeScreen` and can push to `MyProfileScreen`.
 *
 * **Tab-bar collapse (Marriage tab only)**
 * A custom `tabBar` prop wraps the default `BottomTabBar` in an
 * `Animated.View`. The wrapper reads `tabBarHidden` (a module-scope
 * Reanimated shared value written by `MarriageLandingScreen`) via
 * `useAnimatedStyle`. When the focused route is `Marriage` and the user
 * scrolls down past 8 px, `tabBarHidden` transitions from 0 → 1,
 * which maps to:
 * - `translateY`: 0 → `TAB_BAR_HEIGHT` (slides the bar off-screen)
 * - `opacity`: 1 → 0 (fades simultaneously)
 * On any other focused route the transform is forced to identity so the
 * bar always stays visible on Explore / Chat / Menu regardless of the
 * shared value's last written state.
 *
 * The custom-`tabBar` approach avoids the RN-Navigation-7 crash where
 * passing a Reanimated animated style directly into `screenOptions.tabBarStyle`
 * triggers "attempted to set the key 'current' with the value undefined on an
 * object that is meant to be immutable and has been frozen" — RN freezes the
 * screen options object, then Reanimated tries to attach a view ref to it.
 *
 * @module navigation/AppTabs
 */

import React from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  createBottomTabNavigator,
  BottomTabBar,
  type BottomTabBarProps,
} from '@react-navigation/bottom-tabs';
import { getFocusedRouteNameFromRoute } from '@react-navigation/native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import { Heart, Compass, Newspaper, MessageCircle, Menu } from 'lucide-react-native';

import { t } from '@/labels';
import { MarriageStack } from './MarriageStack';
import { MenuStack } from './MenuStack';
import { ExploreStack } from './ExploreStack';
import { SocialStack } from './SocialStack';
import { ChatStack } from './ChatStack';
import { tabBarHidden } from '@/state/ui/tabBarHidden';
import type { Sex } from '@/assets/dummyPhotoRegistry';
import { UserPhoto } from '@/components/UserPhoto';
import { ownDisplayPhoto } from '@/Helper/photoSource';
import type { DisplayPhoto } from '@/types/api/DisplayPhoto';
import { useOwnProfile } from '@/state/ownProfile/OwnProfileProvider';
import { FriendRequestSubscriptionListener } from '@/features/friendRequests/FriendRequestSubscriptionListener';
import { useNotificationTapListener } from '@/services/push/notificationHandlers';
import { useRoomsQuery } from '@/features/chat/api';
import { useIncomingRequestsQuery } from '@/features/friendRequests/api';
import { useNotificationsQuery } from '@/features/notifications/api';
import { TabCountBadge } from '@/components/catalog/TabCountBadge';
import { TabDotBadge } from '@/components/catalog/TabDotBadge';
import type { AppTabsParamList } from './types';

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

/**
 * Height of the native React Navigation tab bar used for the translateY
 * animation. Matches the default height on both iOS and Android.
 */
const TAB_BAR_HEIGHT = 49;

// ---------------------------------------------------------------------------
// Menu tab icon
// ---------------------------------------------------------------------------

/**
 * Props for the menu tab avatar icon.
 */
interface MenuTabIconProps {
  /** Own picture, or `undefined` while the own profile has not loaded. */
  displayPhoto: DisplayPhoto | undefined;
  sex: Sex | null | undefined;
  onExpired: () => Promise<unknown>;
  color: string;
  size: number;
}

/**
 * Renders the user's picture cropped to a 24×24 circle.
 * Falls back to the `Menu` lucide icon until the own profile has loaded.
 */
function MenuTabIcon({
  displayPhoto,
  sex,
  onExpired,
  color,
  size,
}: MenuTabIconProps): React.JSX.Element {
  if (displayPhoto === undefined) {
    return <Menu color={color} size={size} />;
  }

  return (
    <View
      style={{
        width: 24,
        height: 24,
        borderRadius: 12,
        overflow: 'hidden',
      }}
    >
      <UserPhoto
        displayPhoto={displayPhoto}
        sex={sex}
        size="thumb"
        accessibilityLabel={t('nav.tabs.menu')}
        onExpired={onExpired}
      />
    </View>
  );
}

// ---------------------------------------------------------------------------
// Navigator
// ---------------------------------------------------------------------------

const Tab = createBottomTabNavigator<AppTabsParamList>();

// Menu tab avatar is resolved per-render from the real own-profile (see
// AppTabs body). The old module-level dummyprofile.json lookup was removed
// when the real backend wiring landed — see context.md "Recent changes".

/**
 * Custom tab bar. Wraps the default `BottomTabBar` in an `Animated.View`
 * whose transform reads `tabBarHidden` only when the currently focused
 * route is `Marriage` or `Explore`. Any other focused route pins the
 * transform to identity so the bar stays visible.
 *
 * **Chat + ChatRoomScreen:** When the Chat tab is focused and its nested
 * focused sub-route is `ChatRoomScreen`, the tab-bar overlay is removed
 * entirely (`return null`). This allows the composer at the bottom of
 * `ChatRoomScreen` to sit flush against the physical screen bottom without
 * being occluded by the absolute-positioned tab-bar overlay.
 *
 * The `Marriage` and `Explore` collapse animation is not affected.
 */
function CollapsingTabBar(props: BottomTabBarProps): React.JSX.Element | null {
  const focusedTabRoute = props.state.routes[props.state.index];
  const focusedRouteName = focusedTabRoute?.name;

  // Determine whether ChatRoomScreen is the nested-focused route inside the
  // Chat tab. Computed before all hook calls so the result is stable, but
  // the early return (return null) happens AFTER all hooks are called —
  // satisfying the Rules of Hooks.
  const chatNestedRoute =
    focusedRouteName === 'Chat' && focusedTabRoute !== undefined
      ? (getFocusedRouteNameFromRoute(focusedTabRoute) ?? 'ChatListScreen')
      : null;
  const hiddenForChatRoom = chatNestedRoute === 'ChatRoomScreen';

  // All hooks are declared unconditionally before any conditional return.
  const insets = useSafeAreaInsets();
  // The tab bar's rendered height includes the bottom safe-area inset
  // (Android gesture-bar padding / iOS home-indicator). Translating by the
  // full amount slides the ENTIRE bar off-screen — otherwise the safe-area
  // padding would remain visible as a white strip after the labels leave.
  const totalHiddenDistance = TAB_BAR_HEIGHT + insets.bottom;

  const animatedStyle = useAnimatedStyle(() => {
    // Marriage tab writes to the shared value from MarriageLandingScreen's
    // scroll handler. Explore tab writes to the SAME shared value from
    // OtherProfileScreen's scroll handler (phase 13). ExploreHomeScreen
    // itself does not write — OtherProfileScreen resets the value to 0 on
    // mount + unmount so ExploreHomeScreen always sees the bar visible.
    const participates =
      focusedRouteName === 'Marriage' || focusedRouteName === 'Explore';
    const hidden = participates ? tabBarHidden.value : 0;
    return {
      transform: [{ translateY: hidden * totalHiddenDistance }],
      opacity: 1 - hidden,
    };
  }, [focusedRouteName, totalHiddenDistance]);

  // Hide the tab-bar overlay entirely when ChatRoomScreen is nested-focused
  // inside the Chat tab. The composer would otherwise be occluded by the
  // absolute-positioned tab bar overlay.
  if (hiddenForChatRoom) {
    return null;
  }

  // Absolute overlay: React Navigation would otherwise shrink each screen
  // container to sit ABOVE the tab bar. That means an absolute-positioned
  // child (like the action bar) with `bottom: 0` is pinned to the tab bar's
  // TOP edge, not the physical screen bottom — so no translation can push it
  // into the tab bar's vacated space. Overlaying the bar lets screens fill
  // the full physical height, and the action bar's collapse geometry works.
  return (
    <Animated.View style={[styles.overlay, animatedStyle]}>
      <BottomTabBar {...props} />
    </Animated.View>
  );
}

const styles = {
  overlay: {
    position: 'absolute' as const,
    bottom: 0,
    left: 0,
    right: 0,
  },
};

/**
 * Bottom-tab navigator for the authenticated main application.
 *
 * Tabs: `Marriage` / `Explore` / `Social` / `Chat` / `Menu`.
 * Mounted when `status === 'authenticated' && profileComplete === true`
 * (or when the mock-only onboarding completion flag is set in phase 12).
 * Chat tab wired to `ChatStack` in story 15.4 (previously an `EmptyState`
 * placeholder).
 *
 * @see {@link AppTabsParamList} for typed navigation.
 */
export function AppTabs(): React.JSX.Element {
  // Menu tab picture comes from the own profile (SELF tier: the owner's clear
  // photo, or the active avatar). While the own profile has not loaded,
  // `MenuTabIcon` shows the lucide icon.
  const { profile, refresh: refreshOwnProfile } = useOwnProfile();
  const menuPhoto = profile === null ? undefined : ownDisplayPhoto(profile);

  // Mount the push-notification tap + foreground-delivery handler.
  // Called unconditionally per Rules of Hooks; the hook guards internally
  // against unauthenticated state via a stable ref check.
  useNotificationTapListener();

  // ── Chat tab: sum of unreadCount across all rooms ──────────────────────────
  const { data: rooms = [] } = useRoomsQuery();
  const chatUnreadTotal = rooms.reduce((sum, r) => sum + (r.unreadCount ?? 0), 0);

  // ── Explore tab: dot visible when incoming requests OR unread
  //   friend_request_accepted notification exists ─────────────────────────────
  const { data: incomingRequests = [] } = useIncomingRequestsQuery();
  const { data: notifications = [] } = useNotificationsQuery();
  const hasUnreadFriendAccepted = notifications.some(
    (n) => n.type === 'friend_request_accepted' && n.read_at === null,
  );
  const exploreHasDot = incomingRequests.length > 0 || hasUnreadFriendAccepted;

  return (
    <>
      {/* Subscription-driven modal triggers for friend request lifecycle events.
          Mounts above Tab.Navigator so modals render over the tab shell on
          every tab, regardless of which tab is currently focused. */}
      <FriendRequestSubscriptionListener />
      <Tab.Navigator
        screenOptions={{ headerShown: false }}
        tabBar={(props) => <CollapsingTabBar {...props} />}
      >
      <Tab.Screen
        name="Marriage"
        component={MarriageStack}
        options={{
          tabBarLabel: t('nav.tabs.marriage'),
          tabBarIcon: ({ color, size }: { color: string; size: number }) => (
            <Heart color={color} size={size} />
          ),
        }}
      />
      <Tab.Screen
        name="Explore"
        component={ExploreStack}
        options={{
          tabBarLabel: t('nav.tabs.explore'),
          tabBarIcon: ({ color, size }: { color: string; size: number }) => (
            <View>
              <Compass color={color} size={size} />
              <TabDotBadge
                visible={exploreHasDot}
                accessibilityLabel={t('nav.tabs.exploreDotA11y')}
                testID="explore-tab-dot"
              />
            </View>
          ),
        }}
      />
      <Tab.Screen
        name="Social"
        component={SocialStack}
        options={{
          tabBarLabel: t('nav.tabs.social'),
          tabBarIcon: ({ color, size }: { color: string; size: number }) => (
            <Newspaper color={color} size={size} />
          ),
        }}
      />
      <Tab.Screen
        name="Chat"
        component={ChatStack}
        options={({ route }) => {
          // Reclaim the tab-bar slot when ChatRoomScreen is the nested focused
          // route. Returning our custom `CollapsingTabBar` as null only hides
          // the bar visually — React Navigation still reserves the layout slot
          // and the composer ends up sitting above a blank strip. Setting
          // `tabBarStyle: { display: 'none' }` tells the navigator to fully
          // remove the slot so ChatRoomScreen's KeyboardAvoidingView expands
          // all the way down to the gesture/home area.
          const nested = getFocusedRouteNameFromRoute(route) ?? 'ChatListScreen';
          const hide = nested === 'ChatRoomScreen';
          return {
            tabBarLabel: t('nav.tabs.chat'),
            tabBarIcon: ({ color, size }: { color: string; size: number }) => (
              <View>
                <MessageCircle color={color} size={size} />
                <TabCountBadge
                  count={chatUnreadTotal}
                  accessibilityLabel={t('nav.tabs.chatBadgeA11y').replace('{count}', String(chatUnreadTotal))}
                  testID="chat-tab-badge"
                />
              </View>
            ),
            tabBarStyle: hide ? { display: 'none' as const } : undefined,
          };
        }}
      />
      <Tab.Screen
        name="Menu"
        component={MenuStack}
        options={{
          tabBarLabel: t('nav.tabs.menu'),
          tabBarIcon: ({ color, size }: { color: string; size: number }) => (
            <MenuTabIcon
              displayPhoto={menuPhoto}
              sex={profile?.sex}
              onExpired={refreshOwnProfile}
              color={color}
              size={size}
            />
          ),
        }}
      />
    </Tab.Navigator>
    </>
  );
}
