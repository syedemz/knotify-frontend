/**
 * Tests for `src/services/push/notificationHandlers.ts` (story 17.F2.4).
 *
 * Acceptance criteria covered:
 *
 * (a) `chat_message` type → navigates to Chat → ChatRoomScreen with roomId;
 *     invalidates `['messages', roomId]` and `['rooms']`.
 * (b) `friend_request` type → navigates to Explore → OtherProfileScreen with
 *     `{ userId, source: 'request' }`; invalidates `['friend-requests','incoming']`.
 * (c) `friend_request_accepted` with `room_id` in payload → navigates directly
 *     to ChatRoomScreen without calling createOrGetRoom.
 * (d) `friend_request_accepted` without `room_id` → calls
 *     `createOrGetRoom.mutateAsync({ otherUserId: userId })` then navigates to
 *     ChatRoomScreen.
 * (e) Unknown `type` → logs a warning (console.warn) and does not navigate.
 * (f) When auth status is `'unauthenticated'` → callbacks are skipped entirely.
 * (g) Listeners are cleaned up on unmount (remove() called for both subscriptions).
 * (h) Both `addNotificationResponseReceivedListener` (tap) and
 *     `addNotificationReceivedListener` (foreground) dispatch the same logic.
 *
 * Tests stub:
 * - `expo-notifications` — capture listener callbacks.
 * - `@/navigation/navigationRef` — mock isReady + navigate.
 * - `@/state/auth/AuthProvider` — mock useAuth().status.
 * - `@tanstack/react-query` — mock useQueryClient + invalidateQueries.
 * - `@/features/chat/api` — mock useCreateOrGetRoomMutation.
 * - `@/features/friendRequests/api` — INCOMING_REQUESTS_QUERY_KEY (real value).
 */

import React from 'react';
import { renderHook, act } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

// ── expo-notifications mock ───────────────────────────────────────────────────

type ListenerCallback = (arg: unknown) => void;

let capturedTapListener: ListenerCallback | null = null;
let capturedFgListener: ListenerCallback | null = null;
const mockTapRemove = jest.fn();
const mockFgRemove = jest.fn();

jest.mock('expo-notifications', () => ({
  addNotificationResponseReceivedListener: (cb: ListenerCallback) => {
    capturedTapListener = cb;
    return { remove: mockTapRemove };
  },
  addNotificationReceivedListener: (cb: ListenerCallback) => {
    capturedFgListener = cb;
    return { remove: mockFgRemove };
  },
}));

// ── navigationRef mock ────────────────────────────────────────────────────────

const mockNavigate = jest.fn();
let mockIsReady = true;

jest.mock('@/navigation/navigationRef', () => ({
  navigationRef: {
    isReady: () => mockIsReady,
    navigate: (...args: unknown[]) => mockNavigate(...args),
  },
}));

// ── auth mock ─────────────────────────────────────────────────────────────────

let mockAuthStatus: 'authenticated' | 'unauthenticated' | 'loading' = 'authenticated';

jest.mock('@/state/auth/AuthProvider', () => ({
  useAuth: () => ({ status: mockAuthStatus }),
}));

// ── queryClient mock ──────────────────────────────────────────────────────────

const mockInvalidateQueries = jest.fn();

// Keep react-query's real implementation for the Provider; override the client
// returned by useQueryClient so we can spy on invalidation calls.
jest.mock('@tanstack/react-query', () => {
  const actual = jest.requireActual<typeof import('@tanstack/react-query')>(
    '@tanstack/react-query',
  );
  return {
    ...actual,
    useQueryClient: () => ({
      invalidateQueries: (...args: unknown[]) => mockInvalidateQueries(...args),
      // Server-state validation: pending requests from these users, and these
      // users are friends. (dispatchNotification itself is covered in
      // dispatchNotification.test.ts.)
      fetchQuery: async ({ queryKey }: { queryKey: readonly string[] }) =>
        queryKey[0] === 'friend-requests'
          ? ['user-123', 'user-456'].map((id) => ({ from_user_id: id, status: 'pending' }))
          : ['user-acceptor', 'user-friend'].map((id) => ({ user_id: id })),
    }),
  };
});

// ── chat api mock ─────────────────────────────────────────────────────────────

const mockMutateAsync = jest.fn();

jest.mock('@/features/chat/api', () => ({
  useCreateOrGetRoomMutation: () => ({ mutateAsync: mockMutateAsync }),
  ROOMS_QUERY_KEY: ['rooms'],
  messagesQueryKey: (roomId: string) => ['messages', roomId],
}));

// ── friendRequests api mock ───────────────────────────────────────────────────

jest.mock('@/features/friendRequests/api', () => ({
  INCOMING_REQUESTS_QUERY_KEY: ['friend-requests', 'incoming'],
}));
jest.mock('@/features/friends/api', () => ({ FRIENDS_QUERY_KEY: ['friends'] }));
jest.mock('@/services/api/endpoints', () => ({
  friendRequestsApi: { listIncoming: jest.fn() },
  friendsApi: { list: jest.fn() },
}));

// ── Import under test (after mocks) ──────────────────────────────────────────

import { useNotificationTapListener } from '@/services/push/notificationHandlers';

// ── Test wrapper ──────────────────────────────────────────────────────────────

function makeWrapper(): React.ComponentType<{ children?: React.ReactNode }> {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: 0 }, mutations: { retry: 0 } },
  });
  return function Wrapper({ children }: { children?: React.ReactNode }) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  };
}

/** Builds a fake notification response (tap event). */
function makeTapEvent(data: Record<string, unknown>) {
  return {
    notification: {
      request: {
        content: { data },
      },
    },
  };
}

/** Builds a fake foreground notification event. */
function makeFgEvent(data: Record<string, unknown>) {
  return {
    request: {
      content: { data },
    },
  };
}

// ── Setup / teardown ──────────────────────────────────────────────────────────

beforeEach(() => {
  jest.clearAllMocks();
  capturedTapListener = null;
  capturedFgListener = null;
  mockAuthStatus = 'authenticated';
  mockIsReady = true;
  mockMutateAsync.mockResolvedValue({ roomId: 'room-resolved' });
});

// ── Listener registration ─────────────────────────────────────────────────────

describe('useNotificationTapListener — listener registration', () => {
  it('registers both tap and foreground listeners on mount', () => {
    renderHook(() => useNotificationTapListener(), { wrapper: makeWrapper() });

    expect(capturedTapListener).not.toBeNull();
    expect(capturedFgListener).not.toBeNull();
  });

  it('removes both listeners on unmount', () => {
    const { unmount } = renderHook(() => useNotificationTapListener(), {
      wrapper: makeWrapper(),
    });

    unmount();

    expect(mockTapRemove).toHaveBeenCalledTimes(1);
    expect(mockFgRemove).toHaveBeenCalledTimes(1);
  });
});

// ── chat_message type ─────────────────────────────────────────────────────────

describe('useNotificationTapListener — chat_message (tap)', () => {
  it('given chat_message notification, when tapped, then navigates to ChatRoomScreen with roomId', async () => {
    renderHook(() => useNotificationTapListener(), { wrapper: makeWrapper() });

    await act(async () => {
      capturedTapListener!(makeTapEvent({ type: 'chat_message', room_id: 'room-abc' }));
    });

    expect(mockNavigate).toHaveBeenCalledWith(
      'Chat',
      expect.objectContaining({ screen: 'ChatRoomScreen', params: { roomId: 'room-abc' } }),
    );
  });

  it('given chat_message notification, when tapped, then invalidates messages query for the room', async () => {
    renderHook(() => useNotificationTapListener(), { wrapper: makeWrapper() });

    await act(async () => {
      capturedTapListener!(makeTapEvent({ type: 'chat_message', room_id: 'room-abc' }));
    });

    expect(mockInvalidateQueries).toHaveBeenCalledWith(
      expect.objectContaining({ queryKey: ['messages', 'room-abc'] }),
    );
  });

  it('given chat_message notification, when tapped, then invalidates rooms query', async () => {
    renderHook(() => useNotificationTapListener(), { wrapper: makeWrapper() });

    await act(async () => {
      capturedTapListener!(makeTapEvent({ type: 'chat_message', room_id: 'room-abc' }));
    });

    expect(mockInvalidateQueries).toHaveBeenCalledWith(
      expect.objectContaining({ queryKey: ['rooms'] }),
    );
  });
});

// ── chat_message foreground ───────────────────────────────────────────────────

describe('useNotificationTapListener — chat_message (foreground)', () => {
  it('given chat_message foreground notification, then DOES NOT navigate (user is already using the app)', async () => {
    renderHook(() => useNotificationTapListener(), { wrapper: makeWrapper() });

    await act(async () => {
      capturedFgListener!(makeFgEvent({ type: 'chat_message', room_id: 'room-fg' }));
    });

    // The foreground path invalidates caches but must not force-navigate
    // away from whatever screen the user is currently on. Previous behaviour
    // yanked the user into the chat room on every incoming message.
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it('given chat_message foreground notification, then invalidates both caches', async () => {
    renderHook(() => useNotificationTapListener(), { wrapper: makeWrapper() });

    await act(async () => {
      capturedFgListener!(makeFgEvent({ type: 'chat_message', room_id: 'room-fg' }));
    });

    expect(mockInvalidateQueries).toHaveBeenCalledWith(
      expect.objectContaining({ queryKey: ['messages', 'room-fg'] }),
    );
    expect(mockInvalidateQueries).toHaveBeenCalledWith(
      expect.objectContaining({ queryKey: ['rooms'] }),
    );
  });
});

// ── friend_request type ───────────────────────────────────────────────────────

describe('useNotificationTapListener — friend_request', () => {
  it('given friend_request notification, when tapped, then navigates to OtherProfileScreen with userId and source: request', async () => {
    renderHook(() => useNotificationTapListener(), { wrapper: makeWrapper() });

    await act(async () => {
      capturedTapListener!(makeTapEvent({ type: 'friend_request', user_id: 'user-123' }));
    });

    expect(mockNavigate).toHaveBeenCalledWith(
      'Explore',
      expect.objectContaining({
        screen: 'OtherProfileScreen',
        params: { userId: 'user-123', source: 'request' },
      }),
    );
  });

  it('given friend_request notification, when tapped, then invalidates incoming friend-requests cache', async () => {
    renderHook(() => useNotificationTapListener(), { wrapper: makeWrapper() });

    await act(async () => {
      capturedTapListener!(makeTapEvent({ type: 'friend_request', user_id: 'user-123' }));
    });

    expect(mockInvalidateQueries).toHaveBeenCalledWith(
      expect.objectContaining({ queryKey: ['friend-requests', 'incoming'] }),
    );
  });
});

describe('useNotificationTapListener — friend_request_received', () => {
  it('given friend_request_received notification, when tapped, then navigates to OtherProfileScreen with source: request', async () => {
    renderHook(() => useNotificationTapListener(), { wrapper: makeWrapper() });

    await act(async () => {
      capturedTapListener!(makeTapEvent({ type: 'friend_request_received', user_id: 'user-456' }));
    });

    expect(mockNavigate).toHaveBeenCalledWith(
      'Explore',
      expect.objectContaining({
        screen: 'OtherProfileScreen',
        params: { userId: 'user-456', source: 'request' },
      }),
    );
  });

  it('given friend_request_received notification, when tapped, then invalidates incoming friend-requests cache', async () => {
    renderHook(() => useNotificationTapListener(), { wrapper: makeWrapper() });

    await act(async () => {
      capturedTapListener!(makeTapEvent({ type: 'friend_request_received', user_id: 'user-456' }));
    });

    expect(mockInvalidateQueries).toHaveBeenCalledWith(
      expect.objectContaining({ queryKey: ['friend-requests', 'incoming'] }),
    );
  });
});

// ── friend_request_accepted with room_id ──────────────────────────────────────

describe('useNotificationTapListener — friend_request_accepted with room_id', () => {
  it('given friend_request_accepted with room_id, when tapped, then navigates directly to ChatRoomScreen without calling createOrGetRoom', async () => {
    renderHook(() => useNotificationTapListener(), { wrapper: makeWrapper() });

    await act(async () => {
      capturedTapListener!(makeTapEvent({ type: 'friend_request_accepted', room_id: 'room-precomputed' }));
    });

    expect(mockMutateAsync).not.toHaveBeenCalled();
    expect(mockNavigate).toHaveBeenCalledWith(
      'Chat',
      expect.objectContaining({ screen: 'ChatRoomScreen', params: { roomId: 'room-precomputed' } }),
    );
  });
});

// ── friend_request_accepted without room_id ───────────────────────────────────

describe('useNotificationTapListener — friend_request_accepted without room_id', () => {
  it('given friend_request_accepted without room_id, when tapped, then calls createOrGetRoom with user_id and navigates to resolved roomId', async () => {
    mockMutateAsync.mockResolvedValue({ roomId: 'room-resolved-456' });
    renderHook(() => useNotificationTapListener(), { wrapper: makeWrapper() });

    await act(async () => {
      capturedTapListener!(makeTapEvent({ type: 'friend_request_accepted', user_id: 'user-acceptor' }));
    });

    expect(mockMutateAsync).toHaveBeenCalledWith({ otherUserId: 'user-acceptor' });
    expect(mockNavigate).toHaveBeenCalledWith(
      'Chat',
      expect.objectContaining({ screen: 'ChatRoomScreen', params: { roomId: 'room-resolved-456' } }),
    );
  });

  it('given friend_request_accepted without room_id, when createOrGetRoom fails, then logs warning and does not navigate', async () => {
    const consoleWarnSpy = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    mockMutateAsync.mockRejectedValue(new Error('network error'));
    renderHook(() => useNotificationTapListener(), { wrapper: makeWrapper() });

    await act(async () => {
      capturedTapListener!(makeTapEvent({ type: 'friend_request_accepted', user_id: 'user-acceptor' }));
    });

    expect(mockNavigate).not.toHaveBeenCalled();
    expect(consoleWarnSpy).toHaveBeenCalledWith(
      expect.stringContaining('room resolution failed'),
      expect.any(Error),
    );
    consoleWarnSpy.mockRestore();
  });
});

// ── Unknown type ──────────────────────────────────────────────────────────────

describe('useNotificationTapListener — unknown type', () => {
  it('given an unknown notification type, when received, then logs a warning and does not navigate', async () => {
    const consoleWarnSpy = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    renderHook(() => useNotificationTapListener(), { wrapper: makeWrapper() });

    await act(async () => {
      capturedTapListener!(makeTapEvent({ type: 'some_unknown_event' }));
    });

    expect(mockNavigate).not.toHaveBeenCalled();
    expect(consoleWarnSpy).toHaveBeenCalledWith(
      expect.stringContaining('unknown notification type'),
      'some_unknown_event',
    );
    consoleWarnSpy.mockRestore();
  });

  it('given an unknown notification type, when received via foreground listener, then logs warning and does not navigate', async () => {
    const consoleWarnSpy = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    renderHook(() => useNotificationTapListener(), { wrapper: makeWrapper() });

    await act(async () => {
      capturedFgListener!(makeFgEvent({ type: 'deck_matched' }));
    });

    expect(mockNavigate).not.toHaveBeenCalled();
    expect(consoleWarnSpy).toHaveBeenCalled();
    consoleWarnSpy.mockRestore();
  });
});

// ── Unauthenticated guard ─────────────────────────────────────────────────────

describe('useNotificationTapListener — unauthenticated guard', () => {
  it('given auth status is unauthenticated, when any notification type is received, then does not navigate', async () => {
    mockAuthStatus = 'unauthenticated';
    renderHook(() => useNotificationTapListener(), { wrapper: makeWrapper() });

    await act(async () => {
      capturedTapListener!(makeTapEvent({ type: 'chat_message', room_id: 'room-abc' }));
    });

    expect(mockNavigate).not.toHaveBeenCalled();
    expect(mockInvalidateQueries).not.toHaveBeenCalled();
  });

  it('given auth status is loading, when any notification type is received, then does not navigate', async () => {
    mockAuthStatus = 'loading';
    renderHook(() => useNotificationTapListener(), { wrapper: makeWrapper() });

    await act(async () => {
      capturedTapListener!(makeTapEvent({ type: 'friend_request', user_id: 'user-123' }));
    });

    expect(mockNavigate).not.toHaveBeenCalled();
  });
});

// ── navigationRef not ready ───────────────────────────────────────────────────

describe('useNotificationTapListener — navigation not ready', () => {
  it('given navigationRef.isReady() returns false, when chat_message received, then does not navigate', async () => {
    mockIsReady = false;
    renderHook(() => useNotificationTapListener(), { wrapper: makeWrapper() });

    await act(async () => {
      capturedTapListener!(makeTapEvent({ type: 'chat_message', room_id: 'room-abc' }));
    });

    expect(mockNavigate).not.toHaveBeenCalled();
  });
});
