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
import { navigationRef } from '@/navigation/navigationRef';
import type { RootParamList } from '@/navigation/types';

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
  navigation: NavigationContainerRefWithCurrent<RootParamList>;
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
}

// ── Navigation helpers ────────────────────────────────────────────────────────

/**
 * Type alias for the navigation ref used to dispatch cross-stack navigation
 * from outside the React component tree.
 */
type AppNavigationRef = NavigationContainerRefWithCurrent<RootParamList>;

/**
 * Navigates to `Chat → ChatRoomScreen` for the given `roomId`.
 *
 * Uses the global `navigationRef` so it works both from within the component
 * tree and from notification listeners that fire on cold-launch.
 *
 * @param ref - The global navigation container ref.
 * @param roomId - Opaque room identifier.
 */
function navigateToChatRoom(ref: AppNavigationRef, roomId: string): void {
  if (!ref.isReady()) return;
  ref.navigate('AppTabs', undefined);
  // @ts-expect-error — nested navigator navigate overload; RootParamList does
  // not describe AppTabs' internal stacks, so we use the runtime navigate API.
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
 */
function navigateToOtherProfile(ref: AppNavigationRef, userId: string): void {
  if (!ref.isReady()) return;
  ref.navigate('AppTabs', undefined);
  // @ts-expect-error — nested navigator navigate overload.
  ref.navigate('Explore', {
    screen: 'OtherProfileScreen',
    params: { userId, source: 'request' },
    initial: false,
  });
}

// ── Shared dispatch function ──────────────────────────────────────────────────

/**
 * Dispatches navigation + cache invalidation for a single notification
 * payload.
 *
 * This is the **single source of truth** for notification routing. Both
 * `useNotificationTapListener` and `NotificationsDropdown`'s item-tap handler
 * delegate to this function so the type→destination mapping is never
 * duplicated.
 *
 * The function is `async` because `friend_request_accepted` without a
 * `room_id` requires an async room-resolution call.
 *
 * @param data - Notification payload (from push data or REST notification row).
 * @param deps - Navigation ref, query client, and room-resolver.
 * @returns A promise that resolves when navigation has been dispatched (or
 *   the notification has been safely ignored for unknown types).
 */
export async function dispatchNotification(
  data: NotificationData,
  deps: DispatchDependencies,
  options: { navigate?: boolean } = {},
): Promise<void> {
  const { navigation, queryClient, createRoom } = deps;
  const { type } = data;
  // Default true so existing callsites (tap-handler, in-app dropdown item
  // tap) keep their navigation behaviour. The foreground-arrival listener
  // passes { navigate: false } so an incoming push does NOT yank the user
  // out of whatever screen they are currently on — it just refreshes the
  // relevant caches (chat-tab badge etc.) in the background.
  const navigate = options.navigate ?? true;

  if (type === 'chat_message') {
    const roomId = data.room_id;
    if (typeof roomId !== 'string' || roomId === '') {
      console.warn(
        '[dispatchNotification] chat_message notification missing room_id',
        data,
      );
      return;
    }
    void queryClient.invalidateQueries({ queryKey: messagesQueryKey(roomId) });
    void queryClient.invalidateQueries({ queryKey: ROOMS_QUERY_KEY });
    if (navigate) {
      navigateToChatRoom(navigation, roomId);
    }
    return;
  }

  // `friend_request_received` is what the backend emits today; `friend_request`
  // is the legacy alias kept so older rows / payloads still route.
  if (type === 'friend_request' || type === 'friend_request_received') {
    const userId = data.user_id;
    if (typeof userId !== 'string' || userId === '') {
      console.warn(
        '[dispatchNotification] friend_request notification missing user_id',
        data,
      );
      return;
    }
    void queryClient.invalidateQueries({ queryKey: INCOMING_REQUESTS_QUERY_KEY });
    if (navigate) {
      navigateToOtherProfile(navigation, userId);
    }
    return;
  }

  if (type === 'friend_request_accepted') {
    const payloadRoomId = data.room_id;
    if (typeof payloadRoomId === 'string' && payloadRoomId !== '') {
      if (navigate) {
        navigateToChatRoom(navigation, payloadRoomId);
      }
      return;
    }

    const userId = data.user_id;
    if (typeof userId !== 'string' || userId === '') {
      console.warn(
        '[dispatchNotification] friend_request_accepted notification missing both room_id and user_id',
        data,
      );
      return;
    }

    if (!navigate) {
      // Foreground arrival with no pre-resolved room — nothing to invalidate
      // without first creating the room, and we don't want to trigger a
      // side-effecting createRoom call just from receiving a push. Caller
      // (tap handler) will do that path when the user actually taps.
      return;
    }

    try {
      const room = await createRoom({ otherUserId: userId });
      navigateToChatRoom(navigation, room.roomId);
    } catch (err) {
      console.warn(
        '[dispatchNotification] friend_request_accepted room resolution failed',
        err,
      );
    }
    return;
  }

  // Unknown type — log and ignore.
  console.warn(
    '[dispatchNotification] unknown notification type, ignoring',
    type,
  );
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
