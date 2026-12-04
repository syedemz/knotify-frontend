/**
 * Tests for `NotificationsDropdown` (story 17.F2.5).
 *
 * Acceptance criteria covered:
 *
 * (a) Empty state renders when `notifications.length === 0`.
 * (b) Notification rows render for a non-empty list.
 * (c) Tapping a row calls `dispatchNotification` and closes the dropdown
 *     (invokes `onClose`).
 * (d) Component renders nothing when `visible === false`.
 * (e) Backdrop tap calls `onClose`.
 */

import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ThemeProvider } from '@/theme';
import type { AppNotification } from '@/types/api/Notification';

// ── Mock dispatchNotification ─────────────────────────────────────────────────

const mockDispatchNotification = jest.fn();

jest.mock('@/services/push/notificationHandlers', () => ({
  dispatchNotification: (...args: unknown[]) => mockDispatchNotification(...args),
}));

// ── Mock navigationRef ────────────────────────────────────────────────────────

jest.mock('@/navigation/navigationRef', () => ({
  navigationRef: { isReady: () => true, navigate: jest.fn() },
}));

// ── Mock useCreateOrGetRoomMutation ───────────────────────────────────────────

jest.mock('@/features/chat/api', () => ({
  useCreateOrGetRoomMutation: () => ({ mutateAsync: jest.fn() }),
}));

// ── Mock expo-image (used by Avatar) ─────────────────────────────────────────

jest.mock('expo-image', () => {
  const Rct = require('react') as typeof import('react');
  const RN = require('react-native') as typeof import('react-native');
  return {
    Image: function (props: Record<string, unknown>) {
      return Rct.createElement(RN.View, { testID: props.testID as string });
    },
  };
});

// ── Import under test (after mocks) ──────────────────────────────────────────

import { NotificationsDropdown } from '@/features/notifications/components/NotificationsDropdown';

// ── Helpers ───────────────────────────────────────────────────────────────────

function makeNotification(overrides: Partial<AppNotification> = {}): AppNotification {
  return {
    notification_id: 'notif-1',
    type: 'friend_request',
    actor_user_id: 'user-abc',
    actor_photo_url: null,
    actor_first_name: 'Zara',
    room_id: null,
    created_at: new Date().toISOString(),
    read_at: null,
    ...overrides,
  };
}

function makeClient(): QueryClient {
  return new QueryClient({
    defaultOptions: { queries: { retry: 0 }, mutations: { retry: 0 } },
  });
}

type RenderProps = {
  visible?: boolean;
  onClose?: () => void;
  notifications?: readonly AppNotification[];
};

function renderDropdown({
  visible = true,
  onClose = jest.fn(),
  notifications = [],
}: RenderProps = {}) {
  const client = makeClient();
  return render(
    <QueryClientProvider client={client}>
      <ThemeProvider>
        <NotificationsDropdown
          visible={visible}
          onClose={onClose}
          notifications={notifications}
        />
      </ThemeProvider>
    </QueryClientProvider>,
  );
}

// ── Setup ─────────────────────────────────────────────────────────────────────

beforeEach(() => {
  jest.clearAllMocks();
  mockDispatchNotification.mockResolvedValue(undefined);
});

// ── Visibility ────────────────────────────────────────────────────────────────

describe('NotificationsDropdown — visibility', () => {
  it('renders nothing when visible is false', () => {
    renderDropdown({ visible: false });
    expect(screen.queryByTestId('notifications-dropdown')).toBeNull();
  });

  it('renders the panel when visible is true', () => {
    renderDropdown({ visible: true });
    expect(screen.getByTestId('notifications-dropdown')).toBeTruthy();
  });
});

// ── Empty state ───────────────────────────────────────────────────────────────

describe('NotificationsDropdown — empty state', () => {
  it('given notifications is empty, renders the empty state', () => {
    renderDropdown({ notifications: [] });
    expect(screen.getByTestId('notifications-empty-state')).toBeTruthy();
  });

  it('given notifications is empty, does not render any notification rows', () => {
    renderDropdown({ notifications: [] });
    expect(screen.queryByTestId(/notification-row-/)).toBeNull();
  });
});

// ── Notification rows ─────────────────────────────────────────────────────────

describe('NotificationsDropdown — notification rows', () => {
  it('given a non-empty list, renders a row per notification', () => {
    const notifications = [
      makeNotification({ notification_id: 'n1' }),
      makeNotification({ notification_id: 'n2' }),
    ];

    renderDropdown({ notifications });

    expect(screen.getByTestId('notification-row-n1')).toBeTruthy();
    expect(screen.getByTestId('notification-row-n2')).toBeTruthy();
    expect(screen.queryByTestId('notifications-empty-state')).toBeNull();
  });

  it('renders the unread dot for a notification with read_at = null', () => {
    const notifications = [makeNotification({ notification_id: 'n1', read_at: null })];
    renderDropdown({ notifications });
    expect(screen.getAllByTestId('notification-unread-dot').length).toBeGreaterThan(0);
  });

  it('does not render an unread dot for a read notification', () => {
    const notifications = [
      makeNotification({ notification_id: 'n1', read_at: '2026-12-01T10:00:00Z' }),
    ];
    renderDropdown({ notifications });
    expect(screen.queryByTestId('notification-unread-dot')).toBeNull();
  });
});

// ── Item tap ──────────────────────────────────────────────────────────────────

describe('NotificationsDropdown — item tap', () => {
  it('given a friend_request row tap, calls dispatchNotification with the correct payload', () => {
    const notification = makeNotification({
      notification_id: 'n1',
      type: 'friend_request',
      actor_user_id: 'user-xyz',
      room_id: null,
    });

    renderDropdown({ notifications: [notification] });

    fireEvent.press(screen.getByTestId('notification-row-n1'));

    expect(mockDispatchNotification).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'friend_request',
        user_id: 'user-xyz',
      }),
      expect.objectContaining({ navigation: expect.anything() }),
    );
  });

  it('given a row tap, calls onClose', () => {
    const onClose = jest.fn();
    const notification = makeNotification({ notification_id: 'n1' });

    renderDropdown({ notifications: [notification], onClose });

    fireEvent.press(screen.getByTestId('notification-row-n1'));

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('given a chat_message row tap, dispatches with room_id in the payload', () => {
    const notification = makeNotification({
      notification_id: 'n2',
      type: 'chat_message',
      actor_user_id: 'user-abc',
      room_id: 'room-123',
    });

    renderDropdown({ notifications: [notification] });

    fireEvent.press(screen.getByTestId('notification-row-n2'));

    expect(mockDispatchNotification).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'chat_message',
        room_id: 'room-123',
      }),
      expect.anything(),
    );
  });
});

// ── Backdrop ──────────────────────────────────────────────────────────────────

describe('NotificationsDropdown — backdrop', () => {
  it('tapping the backdrop calls onClose', () => {
    const onClose = jest.fn();
    renderDropdown({ onClose });

    fireEvent.press(screen.getByTestId('notifications-dropdown-backdrop'));

    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
