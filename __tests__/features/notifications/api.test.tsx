/**
 * Tests for `src/features/notifications/api.ts` (story 17.F2.5).
 *
 * Acceptance criteria covered:
 *
 * (a) `NOTIFICATIONS_QUERY_KEY` is `['notifications']`.
 * (b) `useNotificationsQuery` calls `notificationsApi.list(10)`.
 * (c) `useMarkAllNotificationsReadMutation` optimistically sets every
 *     `read_at` to `now()` on `onMutate`.
 * (d) `useMarkAllNotificationsReadMutation` rolls back on error.
 * (e) `useMarkAllNotificationsReadMutation` invalidates `['notifications']`
 *     on success.
 */

import React from 'react';
import { renderHook, act, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

// ── Mock notificationsApi ─────────────────────────────────────────────────────

const mockList = jest.fn();
const mockMarkAllRead = jest.fn();

jest.mock('@/services/api/endpoints', () => ({
  notificationsApi: {
    list: (...args: unknown[]) => mockList(...args),
    markAllRead: (...args: unknown[]) => mockMarkAllRead(...args),
  },
}));

// ── Import under test (after mocks) ──────────────────────────────────────────

import {
  NOTIFICATIONS_QUERY_KEY,
  useNotificationsQuery,
  useMarkAllNotificationsReadMutation,
} from '@/features/notifications/api';
import type { AppNotification } from '@/types/api/Notification';

// ── Helpers ───────────────────────────────────────────────────────────────────

function makeNotification(overrides: Partial<AppNotification> = {}): AppNotification {
  return {
    notification_id: 'notif-1',
    type: 'friend_request',
    actor_user_id: 'user-abc',
    actor_display_photo: { kind: 'default' },
    actor_first_name: 'Zara',
    room_id: null,
    created_at: new Date().toISOString(),
    read_at: null,
    ...overrides,
  };
}

function makeWrapper(): React.ComponentType<{ children?: React.ReactNode }> {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: 0, gcTime: 0 },
      mutations: { retry: 0 },
    },
  });
  return function Wrapper({ children }: { children?: React.ReactNode }) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  };
}

function makeWrapperWithClient(): {
  wrapper: React.ComponentType<{ children?: React.ReactNode }>;
  client: QueryClient;
} {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: 0 },
      mutations: { retry: 0 },
    },
  });
  const wrapper = function Wrapper({ children }: { children?: React.ReactNode }) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  };
  return { wrapper, client };
}

// ── Setup / teardown ──────────────────────────────────────────────────────────

beforeEach(() => {
  jest.clearAllMocks();
});

// ── NOTIFICATIONS_QUERY_KEY ───────────────────────────────────────────────────

describe('NOTIFICATIONS_QUERY_KEY', () => {
  it("is the tuple ['notifications']", () => {
    expect(NOTIFICATIONS_QUERY_KEY).toEqual(['notifications']);
  });
});

// ── useNotificationsQuery ─────────────────────────────────────────────────────

describe('useNotificationsQuery', () => {
  it('given a successful API response, returns notification rows', async () => {
    const rows = [makeNotification({ notification_id: 'notif-1' })];
    mockList.mockResolvedValue(rows);

    const { result } = renderHook(() => useNotificationsQuery(), {
      wrapper: makeWrapper(),
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(result.current.data).toEqual(rows);
    expect(mockList).toHaveBeenCalledWith(10);
  });

  it('calls notificationsApi.list with limit 10', async () => {
    mockList.mockResolvedValue([]);

    renderHook(() => useNotificationsQuery(), { wrapper: makeWrapper() });

    await waitFor(() => expect(mockList).toHaveBeenCalled());
    expect(mockList).toHaveBeenCalledWith(10);
  });
});

// ── useMarkAllNotificationsReadMutation — optimistic update ───────────────────

describe('useMarkAllNotificationsReadMutation — optimistic update', () => {
  it('given unread notifications in cache, on mutate, sets all read_at to a non-null timestamp', async () => {
    const unreadNotification = makeNotification({ notification_id: 'n1', read_at: null });
    const { wrapper, client } = makeWrapperWithClient();

    // Seed cache with unread notification.
    client.setQueryData<readonly AppNotification[]>(['notifications'], [unreadNotification]);

    // Create a mutation that never resolves (so we can observe onMutate state).
    mockMarkAllRead.mockReturnValue(new Promise(() => undefined));

    const { result } = renderHook(() => useMarkAllNotificationsReadMutation(), {
      wrapper,
    });

    await act(async () => {
      result.current.mutate();
      // Give onMutate (which is async) time to run through cancelQueries + setQueryData.
      await new Promise((resolve) => setTimeout(resolve, 20));
    });

    const cached = client.getQueryData<readonly AppNotification[]>(['notifications']);
    expect(cached).toBeDefined();
    expect(cached?.[0]?.read_at).not.toBeNull();
  });

  it('given a notification that is already read, on mutate, leaves read_at unchanged', async () => {
    const alreadyRead = makeNotification({
      notification_id: 'n2',
      read_at: '2026-12-01T10:00:00Z',
    });
    const { wrapper, client } = makeWrapperWithClient();
    client.setQueryData<readonly AppNotification[]>(['notifications'], [alreadyRead]);

    mockMarkAllRead.mockReturnValue(new Promise(() => undefined));

    const { result } = renderHook(() => useMarkAllNotificationsReadMutation(), {
      wrapper,
    });

    await act(async () => {
      result.current.mutate();
      await new Promise((resolve) => setTimeout(resolve, 20));
    });

    const cached = client.getQueryData<readonly AppNotification[]>(['notifications']);
    expect(cached?.[0]?.read_at).toBe('2026-12-01T10:00:00Z');
  });
});

// ── useMarkAllNotificationsReadMutation — rollback on error ───────────────────

describe('useMarkAllNotificationsReadMutation — rollback on error', () => {
  it('given a failed mutation, rolls back the cache to the pre-optimistic state', async () => {
    const unread = makeNotification({ notification_id: 'n3', read_at: null });
    const { wrapper, client } = makeWrapperWithClient();
    client.setQueryData<readonly AppNotification[]>(['notifications'], [unread]);

    mockMarkAllRead.mockRejectedValue(new Error('server error'));

    const { result } = renderHook(() => useMarkAllNotificationsReadMutation(), {
      wrapper,
    });

    await act(async () => {
      result.current.mutate();
      // Wait for the mutation + rollback to settle.
      await new Promise((resolve) => setTimeout(resolve, 100));
    });

    // Cache should be rolled back to the original unread state.
    const cached = client.getQueryData<readonly AppNotification[]>(['notifications']);
    expect(cached?.[0]?.read_at).toBeNull();
  });
});

// ── useMarkAllNotificationsReadMutation — invalidate on success ───────────────

describe('useMarkAllNotificationsReadMutation — invalidate on success', () => {
  it('given a successful mutation, invalidates the notifications query', async () => {
    mockMarkAllRead.mockResolvedValue(undefined);
    mockList.mockResolvedValue([]);

    const { wrapper, client } = makeWrapperWithClient();
    const invalidateSpy = jest.spyOn(client, 'invalidateQueries');

    const { result } = renderHook(() => useMarkAllNotificationsReadMutation(), {
      wrapper,
    });

    await act(async () => {
      result.current.mutate();
      await new Promise((resolve) => setTimeout(resolve, 50));
    });

    expect(invalidateSpy).toHaveBeenCalledWith(
      expect.objectContaining({ queryKey: NOTIFICATIONS_QUERY_KEY }),
    );

    invalidateSpy.mockRestore();
  });
});
