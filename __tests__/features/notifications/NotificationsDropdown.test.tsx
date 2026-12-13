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
import { StyleSheet } from 'react-native';
import { render, screen, fireEvent, act } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ThemeProvider } from '@/theme';
import type { AppNotification } from '@/types/api/Notification';
import {
  PHOTO_CASES,
  expectPhotoDrawn,
  resetRenderedImages,
} from '../../../test-utils/photoCases';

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

jest.mock('expo-image', () => require('../../../test-utils/photoCases').expoImageMock());

// ── Import under test (after mocks) ──────────────────────────────────────────

import { NotificationsDropdown } from '@/features/notifications/components/NotificationsDropdown';

// ── Helpers ───────────────────────────────────────────────────────────────────

function makeNotification(overrides: Partial<AppNotification> = {}): AppNotification {
  return {
    notification_id: 'notif-1',
    type: 'friend_request_received',
    actor_user_id: 'user-abc',
    actor_display_photo: { kind: 'default' },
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
  anchorTop?: number;
};

function renderDropdown({
  visible = true,
  onClose = jest.fn(),
  notifications = [],
  anchorTop = 0,
}: RenderProps = {}) {
  const client = makeClient();
  return render(
    <QueryClientProvider client={client}>
      <ThemeProvider>
        <NotificationsDropdown
          visible={visible}
          onClose={onClose}
          notifications={notifications}
          anchorTop={anchorTop}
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
  it('given a legacy friend_request row tap, calls dispatchNotification with the correct payload', () => {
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

  it('given a friend_request_accepted row tap, dispatches with room_id and actor user_id', () => {
    const notification = makeNotification({
      notification_id: 'n2',
      type: 'friend_request_accepted',
      actor_user_id: 'user-abc',
      room_id: 'room-123',
    });

    renderDropdown({ notifications: [notification] });

    fireEvent.press(screen.getByTestId('notification-row-n2'));

    expect(mockDispatchNotification).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'friend_request_accepted',
        room_id: 'room-123',
        user_id: 'user-abc',
      }),
      expect.anything(),
    );
  });

  it('given a friend_request_received row tap, dispatches the received type with the actor user_id', () => {
    renderDropdown({
      notifications: [
        makeNotification({
          notification_id: 'n3',
          type: 'friend_request_received',
          actor_user_id: 'user-sender',
        }),
      ],
    });

    fireEvent.press(screen.getByTestId('notification-row-n3'));

    expect(mockDispatchNotification).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'friend_request_received', user_id: 'user-sender' }),
      expect.anything(),
    );
  });
});

// ── Content ───────────────────────────────────────────────────────────────────

describe('NotificationsDropdown — row content', () => {
  it('given a friend_request_received row, shows the actor name and the connection-request copy (not the chat copy)', () => {
    renderDropdown({
      notifications: [makeNotification({ type: 'friend_request_received', actor_first_name: 'Emad' })],
    });

    expect(screen.getByText('Emad')).toBeTruthy();
    expect(screen.getByText(/sent you a connection request/)).toBeTruthy();
    expect(screen.queryByText(/sent you a message/)).toBeNull();
  });

  it('given a friend_request_accepted row, shows the accepted copy', () => {
    renderDropdown({
      notifications: [makeNotification({ type: 'friend_request_accepted', actor_first_name: 'Zara' })],
    });

    expect(screen.getByText(/accepted your connection request/)).toBeTruthy();
  });

  it('given an empty actor first name, falls back to a generic label instead of a leading blank', () => {
    renderDropdown({
      notifications: [makeNotification({ actor_first_name: '' })],
    });

    expect(screen.getByText('Someone')).toBeTruthy();
  });

  it('given an actor without a photo, shows the first-name initial', () => {
    renderDropdown({
      notifications: [makeNotification({ actor_first_name: 'Emad', actor_display_photo: { kind: 'default' } })],
    });

    expect(screen.getByText('E')).toBeTruthy();
  });
});

// ── Type filtering ────────────────────────────────────────────────────────────

describe('NotificationsDropdown — type filtering', () => {
  it('given a chat_message notification, does not render a row for it', () => {
    renderDropdown({
      notifications: [
        makeNotification({ notification_id: 'chat-1', type: 'chat_message', room_id: 'r1' }),
      ],
    });

    expect(screen.queryByTestId('notification-row-chat-1')).toBeNull();
  });

  it('given only chat_message notifications, renders the empty state', () => {
    renderDropdown({
      notifications: [makeNotification({ notification_id: 'chat-1', type: 'chat_message' })],
    });

    expect(screen.getByTestId('notifications-empty-state')).toBeTruthy();
  });

  it('given a mix of types, renders only friend-request rows', () => {
    renderDropdown({
      notifications: [
        makeNotification({ notification_id: 'a', type: 'friend_request_received' }),
        makeNotification({ notification_id: 'b', type: 'chat_message' }),
        makeNotification({ notification_id: 'c', type: 'friend_request_accepted' }),
        makeNotification({ notification_id: 'd', type: 'friend_request' }),
      ],
    });

    expect(screen.getByTestId('notification-row-a')).toBeTruthy();
    expect(screen.queryByTestId('notification-row-b')).toBeNull();
    expect(screen.getByTestId('notification-row-c')).toBeTruthy();
    expect(screen.getByTestId('notification-row-d')).toBeTruthy();
  });
});

// ── Overlay / positioning ─────────────────────────────────────────────────────

describe('NotificationsDropdown — overlay', () => {
  it('renders inside a transparent Modal so the backdrop covers the whole screen', () => {
    const { UNSAFE_getByType } = renderDropdown();
    const { Modal } = require('react-native') as typeof import('react-native');
    const modal = UNSAFE_getByType(Modal);

    expect(modal.props.transparent).toBe(true);
    expect(modal.props.visible).toBe(true);
  });

  it('given Android back button (onRequestClose), calls onClose', () => {
    const onClose = jest.fn();
    const { UNSAFE_getByType } = renderDropdown({ onClose });
    const { Modal } = require('react-native') as typeof import('react-native');

    act(() => {
      UNSAFE_getByType(Modal).props.onRequestClose();
    });

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('anchors the panel just below the supplied header bottom edge with a small gap', () => {
    renderDropdown({ anchorTop: 100 });

    const style = StyleSheet.flatten(screen.getByTestId('notifications-dropdown').props.style);
    expect(style.top).toBeGreaterThan(100);
    expect(style.top).toBeLessThanOrEqual(108);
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

// ── Actor picture: avatar, blurred, clear, default (story 18.F2.3) ────────────

describe('NotificationsDropdown — actor picture follows actor_display_photo', () => {
  beforeEach(() => resetRenderedImages());

  it.each(['avatar', 'blurred', 'clear'] as const)(
    'given a %s actor_display_photo, then the row draws it at thumb size',
    (name) => {
      renderDropdown({
        notifications: [makeNotification({ actor_display_photo: PHOTO_CASES[name] })],
      });
      expectPhotoDrawn(name, { sizes: ['thumb'] });
    },
  );

  it('given a default actor_display_photo, then the row shows the actor initial because the sex is unknown', () => {
    renderDropdown({
      notifications: [makeNotification({ actor_display_photo: PHOTO_CASES.default })],
    });
    expect(screen.getByText('Z')).toBeTruthy();
  });
});
