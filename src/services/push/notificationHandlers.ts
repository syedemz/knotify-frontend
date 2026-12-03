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
 * Both listeners dispatch navigation + cache invalidation based on the
 * `notification.request.content.data.type` field:
 *
 * | `type`                   | navigation target            | cache invalidated             |
 * |--------------------------|------------------------------|-------------------------------|
 * | `chat_message`           | `Chat → ChatRoomScreen`      | `['messages', roomId]`, `['rooms']` |
 * | `friend_request`         | `Explore → OtherProfileScreen` | `['friend-requests','incoming']` |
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
interface NotificationData {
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
   * Present for `friend_request` (the sender) and `friend_request_accepted`
   * (the acceptor) when `room_id` is absent.
   */
  readonly user_id?: string;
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
  ref.navigate('Chat', { screen: 'ChatRoomScreen', params: { roomId } });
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
  });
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
   * Dispatches navigation + cache invalidation for a single notification data
   * payload. Called by both the tap listener and the foreground listener.
   *
   * @param data - The `notification.request.content.data` field.
   */
  const handleNotificationData = useCallback(
    async (data: NotificationData): Promise<void> => {
      if (statusRef.current !== 'authenticated') return;

      const { type } = data;

      if (type === 'chat_message') {
        const roomId = data.room_id;
        if (typeof roomId !== 'string' || roomId === '') {
          console.warn(
            '[useNotificationTapListener] chat_message notification missing room_id',
            data,
          );
          return;
        }
        // Invalidate before navigating so the screen loads fresh data.
        void queryClient.invalidateQueries({ queryKey: messagesQueryKey(roomId) });
        void queryClient.invalidateQueries({ queryKey: ROOMS_QUERY_KEY });
        navigateToChatRoom(navigationRef, roomId);
        return;
      }

      if (type === 'friend_request') {
        const userId = data.user_id;
        if (typeof userId !== 'string' || userId === '') {
          console.warn(
            '[useNotificationTapListener] friend_request notification missing user_id',
            data,
          );
          return;
        }
        void queryClient.invalidateQueries({ queryKey: INCOMING_REQUESTS_QUERY_KEY });
        navigateToOtherProfile(navigationRef, userId);
        return;
      }

      if (type === 'friend_request_accepted') {
        // Prefer a pre-computed room_id from the payload to avoid a round-trip.
        const payloadRoomId = data.room_id;
        if (typeof payloadRoomId === 'string' && payloadRoomId !== '') {
          navigateToChatRoom(navigationRef, payloadRoomId);
          return;
        }

        // Fallback: resolve via createOrGetRoom. Guard against concurrent calls.
        const userId = data.user_id;
        if (typeof userId !== 'string' || userId === '') {
          console.warn(
            '[useNotificationTapListener] friend_request_accepted notification missing both room_id and user_id',
            data,
          );
          return;
        }

        if (isResolvingRoomRef.current) return;
        isResolvingRoomRef.current = true;

        try {
          const room = await mutateAsyncRef.current({ otherUserId: userId });
          navigateToChatRoom(navigationRef, room.roomId);
        } catch (err) {
          console.warn(
            '[useNotificationTapListener] friend_request_accepted room resolution failed',
            err,
          );
        } finally {
          isResolvingRoomRef.current = false;
        }
        return;
      }

      // Unknown type — log and ignore.
      console.warn(
        '[useNotificationTapListener] unknown notification type, ignoring',
        type,
      );
    },
    [queryClient],
  );

  // ── Listener registration ─────────────────────────────────────────────────

  useEffect(() => {
    // Tap listener: fires when the user taps a notification while the app is
    // backgrounded or killed.
    const tapSub = Notifications.addNotificationResponseReceivedListener(
      (response) => {
        // Cast via `unknown` first because `content.data` is typed as
        // `Record<string, unknown>` by expo-notifications, which does not
        // structurally overlap with `NotificationData` (required `type` field).
        const data = response.notification.request.content.data as unknown as NotificationData;
        void handleNotificationData(data);
      },
    );

    // Foreground listener: fires when a push arrives while the app is in the
    // foreground. Same dispatch logic — the system banner was already shown by
    // the `setNotificationHandler` in App.tsx; this handler updates app state.
    const fgSub = Notifications.addNotificationReceivedListener(
      (notification) => {
        // Cast via `unknown` for the same reason as the tap listener above.
        const data = notification.request.content.data as unknown as NotificationData;
        void handleNotificationData(data);
      },
    );

    return () => {
      tapSub.remove();
      fgSub.remove();
    };
  }, [handleNotificationData]);
}
