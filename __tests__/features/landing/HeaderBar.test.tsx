/**
 * Tests for `src/features/landing/components/HeaderBar.tsx` (story 17.F2.5).
 *
 * Acceptance criteria covered:
 *
 * (a) Unread dot appears when `useNotificationsQuery` has at least one row
 *     with `read_at === null`.
 * (b) Unread dot is absent when all notifications are read (or list is empty).
 * (c) Bell tap opens the dropdown (`setDropdownVisible(true)`) and fires the
 *     mark-all-read mutation exactly once.
 * (d) The dropdown is hidden before the bell is tapped.
 * (e) `hasUnreadNotifications` prop no longer exists on `HeaderBarProps`
 *     (compile-time check: component renders without it).
 */

import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ThemeProvider } from '@/theme';

// ── Mock notifications api ────────────────────────────────────────────────────

const mockMarkAllReadMutate = jest.fn();
let mockNotificationsData: Array<{ notification_id: string; type?: string; read_at: string | null }> = [];

jest.mock('@/features/notifications/api', () => ({
  useNotificationsQuery: () => ({ data: mockNotificationsData }),
  useMarkAllNotificationsReadMutation: () => ({ mutate: mockMarkAllReadMutate }),
}));

// ── Mock NotificationsDropdown ────────────────────────────────────────────────

const mockDropdownVisible = { value: false };

jest.mock(
  '@/features/notifications/components/NotificationsDropdown',
  () => ({
    NotificationsDropdown: function ({
      visible,
      testID,
    }: {
      visible: boolean;
      testID?: string;
      onClose: () => void;
      notifications: unknown[];
    }) {
      const React = require('react') as typeof import('react');
      const RN = require('react-native') as typeof import('react-native');
      if (!visible) return null;
      return React.createElement(RN.View, { testID: testID ?? 'notifications-dropdown' });
    },
  }),
);

// ── Mock React Navigation (HeaderBar now calls useNavigation for filter nav) ──

const mockNavigate = jest.fn();

jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ navigate: mockNavigate, goBack: jest.fn() }),
}));

// ── Mock safe-area ────────────────────────────────────────────────────────────

jest.mock('react-native-safe-area-context', () => {
  const Rct = require('react') as typeof import('react');
  const INSETS = { top: 0, right: 0, bottom: 0, left: 0 };
  const ctx = Rct.createContext(INSETS);
  return {
    SafeAreaProvider: function (props: { children?: React.ReactNode }) {
      return Rct.createElement(ctx.Provider, { value: INSETS }, props.children);
    },
    useSafeAreaInsets: () => INSETS,
    SafeAreaInsetsContext: ctx,
  };
});

// ── Import under test (after mocks) ──────────────────────────────────────────

import { HeaderBar } from '@/features/landing/components/HeaderBar';

// ── Helpers ───────────────────────────────────────────────────────────────────

function renderHeader() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: 0 }, mutations: { retry: 0 } },
  });
  return render(
    <QueryClientProvider client={client}>
      <ThemeProvider>
        <HeaderBar />
      </ThemeProvider>
    </QueryClientProvider>,
  );
}

// ── Setup ─────────────────────────────────────────────────────────────────────

beforeEach(() => {
  jest.clearAllMocks();
  mockNotificationsData = [];
  mockDropdownVisible.value = false;
});

// ── Unread dot ────────────────────────────────────────────────────────────────

describe('HeaderBar — unread dot', () => {
  it('given at least one notification with read_at null, shows the unread dot', () => {
    mockNotificationsData = [
      { notification_id: 'n1', type: 'friend_request_received', read_at: null },
    ];

    renderHeader();

    expect(screen.getByTestId('landing-header-unread-dot')).toBeTruthy();
  });

  it('given all notifications are read, does not show the unread dot', () => {
    mockNotificationsData = [
      { notification_id: 'n1', type: 'friend_request_received', read_at: '2026-12-01T10:00:00Z' },
    ];

    renderHeader();

    expect(screen.queryByTestId('landing-header-unread-dot')).toBeNull();
  });

  it('given an empty notification list, does not show the unread dot', () => {
    mockNotificationsData = [];

    renderHeader();

    expect(screen.queryByTestId('landing-header-unread-dot')).toBeNull();
  });
});

// ── Bell tap ──────────────────────────────────────────────────────────────────

describe('HeaderBar — unread dot ignores non-renderable types', () => {
  it('given the only unread notification is a chat_message, does not show the unread dot', () => {
    mockNotificationsData = [
      { notification_id: 'n1', type: 'chat_message', read_at: null },
    ];
    renderHeader();
    expect(screen.queryByTestId('landing-header-unread-dot')).toBeNull();
  });

  it('given an unread friend_request_received, shows the unread dot', () => {
    mockNotificationsData = [
      { notification_id: 'n1', type: 'friend_request_received', read_at: null },
    ];
    renderHeader();
    expect(screen.getByTestId('landing-header-unread-dot')).toBeTruthy();
  });
});

describe('HeaderBar — bell tap', () => {
  it('given the bell is tapped, the notifications dropdown becomes visible', () => {
    renderHeader();

    expect(screen.queryByTestId('notifications-dropdown')).toBeNull();

    fireEvent.press(screen.getByTestId('landing-header-bell-button'));

    expect(screen.getByTestId('notifications-dropdown')).toBeTruthy();
  });

  it('given the bell is tapped, fires mark-all-read mutation exactly once', () => {
    renderHeader();

    fireEvent.press(screen.getByTestId('landing-header-bell-button'));

    expect(mockMarkAllReadMutate).toHaveBeenCalledTimes(1);
  });

  it('given the bell is tapped a second time, fires mark-all-read again', () => {
    renderHeader();

    fireEvent.press(screen.getByTestId('landing-header-bell-button'));
    // Close and re-open to simulate a second tap.
    // The dropdown closes on backdrop press which is handled inside the dropdown mock.
    // For this test, we just verify a second press fires another mutation call.
    fireEvent.press(screen.getByTestId('landing-header-bell-button'));

    expect(mockMarkAllReadMutate).toHaveBeenCalledTimes(2);
  });
});

// ── Dot disappears on open ────────────────────────────────────────────────────

describe('HeaderBar — dot disappears on open (via mark-all-read optimistic update)', () => {
  it('given unread notifications, after bell tap the mark-all-read mutation fires (which triggers optimistic read_at update)', () => {
    mockNotificationsData = [{ notification_id: 'n1', type: 'friend_request_received', read_at: null }];

    renderHeader();

    // Dot is visible before tap.
    expect(screen.getByTestId('landing-header-unread-dot')).toBeTruthy();

    // After tap, mutation fires — the optimistic update (tested separately in
    // api.test.tsx) will clear the dot. Here we assert the mutation was called.
    fireEvent.press(screen.getByTestId('landing-header-bell-button'));

    expect(mockMarkAllReadMutate).toHaveBeenCalledTimes(1);
  });
});
