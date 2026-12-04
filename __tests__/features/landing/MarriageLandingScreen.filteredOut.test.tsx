/**
 * MarriageLandingScreen.filteredOut.test.tsx — story 17.F5.7
 *
 * Acceptance criteria tested:
 *
 * (AC1) When `deck.length === 0 && !isLoading && !isFetchingNextPage`, the
 *       filtered-out empty state renders with the correct title, body, and CTA.
 * (AC2) When `deck.length === 0 && isLoading === true`, the filtered-out empty
 *       state does NOT render (initial loading state renders instead).
 * (AC3) When `deck.length === 0 && isFetchingNextPage === true`, the filtered-out
 *       empty state does NOT render (DeckRefreshingAnimation slot renders instead).
 * (AC4) Tapping the CTA button navigates to FilterScreen.
 */

import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react-native';
import { ThemeProvider } from '@/theme';
import { t } from '@/labels';

// ── Shared mutable mock state ─────────────────────────────────────────────────

let mockIsLoading = false;
let mockIsFetchingNextPage = false;
let mockIsError = false;
let mockPages: Array<{ results: unknown[]; next_cursor: string | null }> = [
  { results: [], next_cursor: null },
];

const mockNavigate = jest.fn();

jest.mock('@/features/landing/hooks/useDeckQuery', () => ({
  useDeckQuery: () => ({
    data: { pages: mockPages, pageParams: [undefined] },
    fetchNextPage: jest.fn(),
    hasNextPage: false,
    isFetchingNextPage: mockIsFetchingNextPage,
    isLoading: mockIsLoading,
    isError: mockIsError,
    error: null,
    refetch: jest.fn(),
  }),
  useInvalidateDeck: () => jest.fn(),
  buildFilterSignature: () => 'default',
  buildDeckQueryKey: (sig: string) => ['deck', sig] as const,
  DECK_QUERY_KEY_BASE: 'deck',
  DECK_PAGE_SIZE: 20,
}));

// ── Standard dependency mocks ─────────────────────────────────────────────────

jest.mock('@/features/notifications/api', () => ({
  useNotificationsQuery: () => ({ data: [] }),
  useMarkAllNotificationsReadMutation: () => ({ mutate: jest.fn() }),
  NOTIFICATIONS_QUERY_KEY: ['notifications'],
}));

jest.mock('@/features/notifications/components/NotificationsDropdown', () => ({
  NotificationsDropdown: function ({
    visible,
    testID,
  }: {
    visible: boolean;
    testID?: string;
    onClose: () => void;
    notifications: unknown[];
  }) {
    const Rct = require('react') as typeof import('react');
    const RN = require('react-native') as typeof import('react-native');
    if (!visible) return null;
    return Rct.createElement(RN.View, { testID: testID ?? 'notifications-dropdown' });
  },
}));

jest.mock('@/features/friendRequests/api', () => ({
  useSendFriendRequestMutation: () => ({ mutate: jest.fn(), isPending: false }),
  useIncomingRequestsQuery: () => ({ data: [], isLoading: false, isError: false }),
  useOutgoingRequestsQuery: () => ({ data: [], isLoading: false, isError: false }),
  useAcceptFriendRequestMutation: () => ({ mutate: jest.fn(), isPending: false }),
  useDeclineFriendRequestMutation: () => ({ mutate: jest.fn(), isPending: false }),
  useCancelOutgoingRequestMutation: () => ({ mutate: jest.fn(), isPending: false }),
  useCanRequestQuery: () => ({ data: { can_request: true }, isLoading: false }),
  OUTGOING_REQUESTS_QUERY_KEY: ['friend-requests', 'outgoing'] as const,
  INCOMING_REQUESTS_QUERY_KEY: ['friend-requests', 'incoming'] as const,
}));

jest.mock('@/features/blocks/api', () => ({
  useBlockUserMutation: () => ({ mutate: jest.fn(), isPending: false }),
  useUnblockUserMutation: () => ({ mutate: jest.fn(), isPending: false }),
  useBlockedUsersQuery: () => ({ data: [], isLoading: false, isError: false }),
  BLOCKED_USERS_QUERY_KEY: ['blocked-users'] as const,
}));

jest.mock('@/features/friendRequests/useFriendRequestPreflight', () => ({
  useFriendRequestPreflight: () => jest.fn(() => ({ canSend: true })),
}));

jest.mock('@tanstack/react-query', () => ({
  ...jest.requireActual('@tanstack/react-query'),
  useQueryClient: () => ({ invalidateQueries: jest.fn() }),
}));

jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useFocusEffect: (cb: () => (() => void) | void) => {
    const Rct = require('react') as typeof import('react');
    Rct.useEffect(() => {
      const cleanup = cb();
      return cleanup ?? undefined;
    }, []);
  },
  useNavigation: () => ({ navigate: mockNavigate, goBack: jest.fn() }),
}));

jest.mock('@/features/friends/api', () => ({
  FRIENDS_QUERY_KEY: ['friends'] as const,
  useFriendsQuery: jest.fn(),
}));

jest.mock('@/state/bookmarks/BookmarksProvider', () => ({
  useBookmarks: () => ({
    bookmarks: [],
    loading: false,
    addBookmark: jest.fn().mockResolvedValue(undefined),
    removeBookmark: jest.fn().mockResolvedValue(undefined),
    isBookmarked: jest.fn().mockReturnValue(false),
    getBookmark: () => undefined,
  }),
}));

jest.mock('react-native-safe-area-context', () => {
  const RN = require('react-native') as typeof import('react-native');
  const Rct = require('react') as typeof import('react');
  const INSETS = { top: 0, right: 0, bottom: 0, left: 0 };
  const ctx = Rct.createContext(INSETS);
  return {
    SafeAreaProvider: function (props: { children: React.ReactNode }) {
      return Rct.createElement(ctx.Provider, { value: INSETS }, props.children);
    },
    useSafeAreaInsets: function () { return INSETS; },
    SafeAreaConsumer: function (props: {
      children: (insets: typeof INSETS) => React.ReactNode;
    }) {
      return props.children(INSETS);
    },
    SafeAreaView: function (props: { children: React.ReactNode }) {
      return Rct.createElement(RN.View, null, props.children);
    },
    SafeAreaInsetsContext: ctx,
    initialWindowMetrics: {
      insets: INSETS,
      frame: { x: 0, y: 0, width: 375, height: 812 },
    },
  };
});

jest.mock('expo-image', () => {
  const Rct = require('react') as typeof import('react');
  const RN = require('react-native') as typeof import('react-native');
  return {
    Image: function (props: { testID?: string; accessibilityLabel?: string }) {
      return Rct.createElement(RN.View, {
        testID: props.testID,
        accessibilityLabel: props.accessibilityLabel,
      });
    },
  };
});

import { MarriageLandingScreen } from '@/features/landing/screens/MarriageLandingScreen';

// ── Setup ─────────────────────────────────────────────────────────────────────

beforeEach(() => {
  mockIsLoading = false;
  mockIsFetchingNextPage = false;
  mockIsError = false;
  mockPages = [{ results: [], next_cursor: null }];
  mockNavigate.mockClear();
});

function renderScreen() {
  return render(
    <ThemeProvider>
      <MarriageLandingScreen />
    </ThemeProvider>,
  );
}

// ── (AC1) Filtered-out empty state renders when deck is empty + not loading ───

describe('AC1: filtered-out empty state renders when deck is empty and data is loaded', () => {
  it('renders the filtered-out empty state container', () => {
    renderScreen();
    expect(screen.getByTestId('deck-filtered-out-empty-state')).toBeTruthy();
  });

  it('renders the correct title label', () => {
    renderScreen();
    expect(
      screen.getByText(t('deck.filteredOutTitle')),
    ).toBeTruthy();
  });

  it('renders the correct body label', () => {
    renderScreen();
    expect(
      screen.getByText(t('deck.filteredOutBody')),
    ).toBeTruthy();
  });

  it('renders the correct CTA button label', () => {
    renderScreen();
    expect(
      screen.getByTestId('deck-filtered-out-open-filters'),
    ).toBeTruthy();
  });

  it('renders the CTA button with the correct label text', () => {
    renderScreen();
    expect(screen.getByText(t('deck.filteredOutCta'))).toBeTruthy();
  });
});

// ── (AC2) Loading state takes precedence over filtered-out empty state ────────

describe('AC2: when deck is empty but initial load is in progress, filtered-out state does NOT render', () => {
  it('does not show the filtered-out empty state during initial loading', () => {
    mockIsLoading = true;
    renderScreen();
    expect(
      screen.queryByTestId('deck-filtered-out-empty-state'),
    ).toBeNull();
  });

  it('shows the loading state (not filtered-out) during initial loading', () => {
    mockIsLoading = true;
    renderScreen();
    // The loading branch renders a LoadingState — verify filtered-out is absent
    expect(
      screen.queryByTestId('deck-filtered-out-open-filters'),
    ).toBeNull();
  });
});

// ── (AC3) isFetchingNextPage takes precedence over filtered-out empty state ───

describe('AC3: when deck is empty but next-page fetch is in-flight, filtered-out state does NOT render', () => {
  it('does not show the filtered-out empty state while isFetchingNextPage is true', () => {
    mockIsFetchingNextPage = true;
    renderScreen();
    expect(
      screen.queryByTestId('deck-filtered-out-empty-state'),
    ).toBeNull();
  });

  it('renders the DeckRefreshingAnimation (between-deck loading) instead', () => {
    mockIsFetchingNextPage = true;
    renderScreen();
    expect(screen.getByTestId('deck-next-page-loading')).toBeTruthy();
  });
});

// ── (AC4) CTA navigates to FilterScreen ──────────────────────────────────────

describe('AC4: CTA button navigates to FilterScreen', () => {
  it('calls navigation.navigate("FilterScreen") when the CTA is tapped', () => {
    renderScreen();
    fireEvent.press(screen.getByTestId('deck-filtered-out-open-filters'));
    expect(mockNavigate).toHaveBeenCalledWith('FilterScreen');
  });

  it('calls navigate exactly once per tap', () => {
    renderScreen();
    fireEvent.press(screen.getByTestId('deck-filtered-out-open-filters'));
    expect(mockNavigate).toHaveBeenCalledTimes(1);
  });
});
