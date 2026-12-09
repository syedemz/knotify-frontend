/**
 * Push notification tap + foreground delivery handlers.
 *
 * `useNotificationTapListener()` is the single exported hook. It mounts:
 *
 * - `Notifications.addNotificationResponseReceivedListener` — fires when the
 *   user taps a notification while the app is backgrounded or killed.
 * - `Notifications.addNotificationReceivedListener` — fires when a push
 *   arrives while the app is in the foreground.
 *
 * Both listeners call the shared `dispatchNotification()` module-level
 * function, which is **also** exported for use by `NotificationsDropdown` so
 * that the routing logic lives in exactly one place.
 *
 * Both listeners dispatch navigation + cache invalidation based on the
 * `notification.request.content.data.type` field:
 *
 * | `type`                   | navigation target            | cache invalidated             |
 * |--------------------------|------------------------------|-------------------------------|
 * | `chat_message`           | `Chat → ChatRoomScreen`      | `['messages', roomId]`, `['rooms']` |
 * | `friend_request_received` (alias `friend_request`) | `Explore → OtherProfileScreen` | `['friend-requests','incoming']` |
 * | `friend_request_accepted`| `Chat → ChatRoomScreen`      | —  (room resolved first)      |
 * | unknown                  | (logged + ignored)           | —                             |
 *
 * For `friend_request_accepted`: the payload may carry a `room_id` directly
 * (preferred) or a `user_id` (the acceptor). When `room_id` is absent, the
 * hook calls `useCreateOrGetRoomMutation.mutateAsync` to resolve the roomId
 * before navigating. A pending-navigation guard (`isResolvingRoomRef`)
 * prevents concurrent resolution races.
 *
 * **Rules of Hooks compliance:** `useNotificationTapListener` is called
 * unconditionally at the top of `AppTabs`. The hook itself returns early
 * when `useAuth().status !== 'authenticated'` — it does NOT skip any hook
 * calls internally; all hooks run on every render.
 *
 * @module services/push/notificationHandlers
 */

import { useCallback, useEffect, useRef } from 'react';
import * as Notifications from 'expo-notifications';
import type { NavigationContainerRefWithCurrent } from '@react-navigation/native';
import type { QueryClient } from '@tanstack/react-query';

import { useAuth } from '@/state/auth/AuthProvider';
import { useQueryClient } from '@tanstack/react-query';
import { useCreateOrGetRoomMutation, ROOMS_QUERY_KEY, messagesQueryKey } from '@/features/chat/api';
import { INCOMING_REQUESTS_QUERY_KEY } from '@/features/friendRequests/api';
import { FRIENDS_QUERY_KEY } from '@/features/friends/api';
import { friendRequestsApi, friendsApi } from '@/services/api/endpoints';
import { navigationRef } from '@/navigation/navigationRef';
import type { AppTabsParamList } from '@/navigation/types';
import { showToast } from '@/state/toast/toastBus';
import { t } from '@/labels';
import type { FriendRequest } from '@/types/api/FriendRequest';
import type { Friend } from '@/types/api/Friend';
import type { ToastTone } from '@/components/Toast';

// ── Types ────────────────────────────────────────────────────────────────────

/**
 * Shape of the push notification payload `data` field.
 *
 * All fields beyond `type` are optional because the backend may send a subset
 * depending on the notification category.
 */
export interface NotificationData {
  /** Discriminant field — determines the navigation target. */
  readonly type: string;
  /**
   * Chat room identifier.
   *
   * Present for `chat_message` and optionally for `friend_request_accepted`.
   */
  readonly room_id?: string;
  /**
   * User identifier.
   *
   * Present for `friend_request_received` (the sender) and `friend_request_accepted`
   * (the acceptor) when `room_id` is absent.
   */
  readonly user_id?: string;
}

/**
 * Dependencies required by `dispatchNotification`.
 *
 * Both `useNotificationTapListener` and `NotificationsDropdown`'s item-tap
 * handler pass these in, ensuring the routing logic lives in one place.
 */
export interface DispatchDependencies {
  /**
   * The global navigation container ref used to perform cross-stack navigation
   * from outside the React component tree.
   */
  navigation: NavigationContainerRefWithCurrent<AppTabsParamList>;
  /** TanStack React Query client for cache invalidation. */
  queryClient: QueryClient;
  /**
   * Async function that resolves or creates a chat room for a given
   * `otherUserId`. Used when a `friend_request_accepted` payload omits
   * `room_id`.
   *
   * @param args - `{ otherUserId: string }`.
   * @returns A promise resolving to `{ roomId: string }`.
   */
  createRoom: (args: { otherUserId: string }) => Promise<{ roomId: string }>;
  /**
   * Fetches FRESH incoming friend requests. Defaults to
   * `queryClient.fetchQuery` with the shared key/fn and `staleTime: 0`.
   */
  fetchIncomingRequests?: () => Promise<readonly FriendRequest[]>;
  /** Fetches the FRESH friends list. Same defaults as above. */
  fetchFriends?: () => Promise<readonly Friend[]>;
  /** Toast sink. Defaults to the global toast bus. */
  showToast?: (message: string, tone?: ToastTone) => void;
}

// ── Navigation helpers ────────────────────────────────────────────────────────

/**
 * Navigation ref used to dispatch navigation from outside the React tree.
 *
 * The app's top-level navigator while authenticated IS the bottom-tab
 * navigator (`RootNavigator` renders `<AppTabs />` directly — there is no
 * stack screen named `AppTabs`), so the ref is typed against
 * `AppTabsParamList` and tab-level `navigate('Chat' | 'Explore', …)` is
 * handled directly.
 */
type AppNavigationRef = NavigationContainerRefWithCurrent<AppTabsParamList>;

/**
 * Navigates to `Chat → ChatRoomScreen` for the given `roomId`.
 *
 * @param ref - The global navigation container ref.
 * @param roomId - Opaque room identifier.
 */
function navigateToChatRoom(ref: AppNavigationRef, roomId: string): void {
  if (!ref.isReady()) return;
  ref.navigate('Chat', {
    screen: 'ChatRoomScreen',
    params: { roomId },
    initial: false,
  });
}

/**
 * Navigates to `Explore → OtherProfileScreen` with the given `userId`.
 *
 * @param ref - The global navigation container ref.
 * @param userId - The id of the user whose profile to show.
 * @param source - How the profile is being reached (`'request'` for a pending
 *   incoming request, `'friend'` for an existing friend).
 */
function navigateToOtherProfile(
  ref: AppNavigationRef,
  userId: string,
  source: 'request' | 'friend',
): void {
  if (!ref.isReady()) return;
  ref.navigate('Explore', {
    screen: 'OtherProfileScreen',
    params: { userId, source },
    initial: false,
  });
}

// ── Shared dispatch function ──────────────────────────────────────────────────

/**
 * Outcome of a `dispatchNotification` call.
 *
 * - `navigated` — validated and navigated (or, for `navigate: false`, just
 *   refreshed caches).
 * - `stale` — the notification no longer reflects server state; nothing was
 *   opened and a toast was shown.
 * - `error` — something failed (network, room resolution); a toast was shown.
 * - `ignored` — malformed / unknown payload.
 */
export type DispatchResult = 'navigated' | 'stale' | 'error' | 'ignored';

/**
 * Builds the default (React Query backed) server-state fetchers. Both force a
 * fresh network read (`staleTime: 0`) so a stale cache can never validate a
 * stale notification.
 *
 * @param queryClient - The app query client.
 */
export function createDefaultFetchers(
  queryClient: QueryClient,
): Required<Pick<DispatchDependencies, 'fetchIncomingRequests' | 'fetchFriends'>> {
  return {
    fetchIncomingRequests: () =>
      queryClient.fetchQuery({
        queryKey: INCOMING_REQUESTS_QUERY_KEY,
        queryFn: () => friendRequestsApi.listIncoming(),
        staleTime: 0,
      }),
    fetchFriends: () =>
      queryClient.fetchQuery({
        queryKey: FRIENDS_QUERY_KEY,
        queryFn: () => friendsApi.list(),
        staleTime: 0,
      }),
  };
}

/**
 * Validates a notification against current server state and dispatches
 * navigation + cache invalidation for it.
 *
 * This is the **single source of truth** for notification routing. Both
 * `useNotificationTapListener` and `NotificationsDropdown`'s item-tap handler
 * delegate to this function.
 *
 * Never throws and never rejects: every failure is converted into a toast and
 * a `DispatchResult`.
 *
 * @param data - Notification payload (from push data or REST notification row).
 * @param deps - Navigation ref, query client, fetchers, room-resolver, toast.
 * @param options - `navigate: false` (foreground arrival) only refreshes
 *   caches: no validation fetch, no navigation, no toast.
 * @returns The outcome (see {@link DispatchResult}).
 */
export async function dispatchNotification(
  data: NotificationData,
  deps: DispatchDependencies,
  options: { navigate?: boolean } = {},
): Promise<DispatchResult> {
  const { navigation, queryClient, createRoom } = deps;
  const toast = deps.showToast ?? showToast;
  const defaults = createDefaultFetchers(queryClient);
  const fetchIncomingRequests = deps.fetchIncomingRequests ?? defaults.fetchIncomingRequests;
  const fetchFriends = deps.fetchFriends ?? defaults.fetchFriends;
  const { type } = data;
  // Default true so the tap-handler and the in-app dropdown tap navigate. The
  // foreground-arrival listener passes { navigate: false } so an incoming
  // push does NOT yank the user out of the current screen.
  const navigate = options.navigate ?? true;

  try {
    if (type === 'chat_message') {
      const roomId = data.room_id;
      if (typeof roomId !== 'string' || roomId === '') {
        console.warn('[dispatchNotification] chat_message notification missing room_id', data);
        return 'ignored';
      }
      void queryClient.invalidateQueries({ queryKey: messagesQueryKey(roomId) });
      void queryClient.invalidateQueries({ queryKey: ROOMS_QUERY_KEY });
      if (navigate) navigateToChatRoom(navigation, roomId);
      return 'navigated';
    }

    // `friend_request_received` is what the backend emits today;
    // `friend_request` is the legacy alias.
    if (type === 'friend_request' || type === 'friend_request_received') {
      const userId = data.user_id;
      if (typeof userId !== 'string' || userId === '') {
        console.warn('[dispatchNotification] friend_request notification missing user_id', data);
        return 'ignored';
      }
      void queryClient.invalidateQueries({ queryKey: INCOMING_REQUESTS_QUERY_KEY });
      if (!navigate) return 'navigated';

      const incoming = await fetchIncomingRequests();
      const hasPending = incoming.some(
        (r) => r.from_user_id === userId && r.status === 'pending',
      );
      if (hasPending) {
        navigateToOtherProfile(navigation, userId, 'request');
        return 'navigated';
      }
      // Accepted in the meantime (e.g. from another screen/device): open the
      // profile exactly as the Friends list does (`source: 'friend'`).
      const friends = await fetchFriends();
      if (friends.some((f) => f.user_id === userId)) {
        navigateToOtherProfile(navigation, userId, 'friend');
        return 'navigated';
      }
      toast(t('notifications.staleRequest'), 'info');
      return 'stale';
    }

    if (type === 'friend_request_accepted') {
      const payloadRoomId = data.room_id;
      const userId = data.user_id;
      const hasRoomId = typeof payloadRoomId === 'string' && payloadRoomId !== '';
      const hasUserId = typeof userId === 'string' && userId !== '';
      if (!hasRoomId && !hasUserId) {
        console.warn(
          '[dispatchNotification] friend_request_accepted notification missing both room_id and user_id',
          data,
        );
        return 'ignored';
      }
      // Foreground arrival: nothing to open, and we must not trigger a
      // side-effecting createRoom call just from receiving a push.
      if (!navigate) return 'navigated';

      // The actor must still be a friend. A payload carrying only `room_id`
      // (no actor id) cannot be verified; the room itself renders read-only if
      // the friendship has ended, so it is opened as-is.
      if (hasUserId) {
        const friends = await fetchFriends();
        if (!friends.some((f) => f.user_id === userId)) {
          toast(t('notifications.staleConnection'), 'info');
          return 'stale';
        }
      }

      let roomId: string;
      if (hasRoomId) {
        roomId = payloadRoomId;
      } else {
        try {
          roomId = (await createRoom({ otherUserId: userId as string })).roomId;
        } catch (err) {
          console.warn(
            '[dispatchNotification] friend_request_accepted room resolution failed',
            err,
          );
          toast(t('notifications.staleConnection'), 'info');
          return 'error';
        }
      }
      navigateToChatRoom(navigation, roomId);
      return 'navigated';
    }

    console.warn('[dispatchNotification] unknown notification type, ignoring', type);
    return 'ignored';
  } catch (err) {
    console.warn('[dispatchNotification] failed to open notification', err);
    toast(t('notifications.openFailed'), 'error');
    return 'error';
  }
}

// ── Hook ─────────────────────────────────────────────────────────────────────

/**
 * Mounts Expo notification listeners for tap (backgrounded/killed-app) and
 * foreground delivery events, and cleans them up on unmount.
 *
 * Returns `void` — this hook is called purely for its side-effects (listener
 * registration). It is **not** renderable.
 *
 * **Mount constraint:** call this hook inside `AppTabs.tsx` at the component
 * top level (unconditionally, per Rules of Hooks). The hook early-returns from
 * its listener callbacks when the auth status is not `'authenticated'`.
 *
 * @example
 * ```tsx
 * // Inside AppTabs:
 * useNotificationTapListener();
 * ```
 */
export function useNotificationTapListener(): void {
  const { status } = useAuth();
  const queryClient = useQueryClient();
  const createOrGetRoom = useCreateOrGetRoomMutation();

  // Guard against concurrent room-resolution calls for `friend_request_accepted`
  // when the payload omits `room_id`. Without this, two rapid taps would fire
  // two concurrent mutateAsync calls and navigate twice.
  const isResolvingRoomRef = useRef(false);

  // Stable ref to `status` so the listener callbacks always see the latest
  // auth state without requiring subscription teardown/re-establish.
  const statusRef = useRef(status);
  useEffect(() => {
    statusRef.current = status;
  });

  // Stable ref to `createOrGetRoom.mutateAsync` for the same reason.
  const mutateAsyncRef = useRef(createOrGetRoom.mutateAsync);
  useEffect(() => {
    mutateAsyncRef.current = createOrGetRoom.mutateAsync;
  });

  // ── Dispatch helper ───────────────────────────────────────────────────────

  /**
   * Wraps `dispatchNotification` with the hook's auth guard and concurrent-
   * resolution guard. Called by both the tap listener and the foreground
   * listener.
   *
   * @param data - The `notification.request.content.data` field.
   */
  const handleNotificationData = useCallback(
    async (
      data: NotificationData,
      options: { navigate?: boolean } = {},
    ): Promise<void> => {
      if (statusRef.current !== 'authenticated') return;

      // For `friend_request_accepted` without `room_id` we guard against
      // concurrent calls here before delegating to dispatchNotification so
      // the guard ref is still respected.
      if (
        data.type === 'friend_request_accepted' &&
        (typeof data.room_id !== 'string' || data.room_id === '')
      ) {
        if (isResolvingRoomRef.current) return;
        isResolvingRoomRef.current = true;
        try {
          await dispatchNotification(
            data,
            {
              navigation: navigationRef,
              queryClient,
              createRoom: mutateAsyncRef.current,
            },
            options,
          );
        } finally {
          isResolvingRoomRef.current = false;
        }
        return;
      }

      await dispatchNotification(
        data,
        {
          navigation: navigationRef,
          queryClient,
          createRoom: mutateAsyncRef.current,
        },
        options,
      );
    },
    [queryClient],
  );

  // ── Listener registration ─────────────────────────────────────────────────

  useEffect(() => {
    // Tap listener: fires when the user explicitly taps the notification
    // (from the lock screen, notification shade, or in-app banner). The
    // user's intent is clear — navigate to the target screen, so pass the
    // default `navigate: true`.
    const tapSub = Notifications.addNotificationResponseReceivedListener(
      (response) => {
        // Cast via `unknown` first because `content.data` is typed as
        // `Record<string, unknown>` by expo-notifications, which does not
        // structurally overlap with `NotificationData` (required `type` field).
        const data = response.notification.request.content.data as unknown as NotificationData;
        void handleNotificationData(data, { navigate: true });
      },
    );

    // Foreground listener: fires silently when a push arrives while the app
    // is in the foreground. The user has NOT tapped anything — they are
    // doing something else in the app — so we must NOT force-navigate them
    // out of their current screen. Pass `navigate: false` so we only
    // refresh caches (chat-tab badge, messages pages, etc.). The system
    // banner (shown by `setNotificationHandler` in App.tsx) stays visible,
    // and tapping that banner reaches the tap listener above which DOES
    // navigate.
    const fgSub = Notifications.addNotificationReceivedListener(
      (notification) => {
        const data = notification.request.content.data as unknown as NotificationData;
        void handleNotificationData(data, { navigate: false });
      },
    );

    return () => {
      tapSub.remove();
      fgSub.remove();
    };
  }, [handleNotificationData]);
}
