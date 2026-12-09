/**
 * MarriageLandingScreen.bellDot.test.tsx (story 17.F2.5 update)
 *
 * Verifies that the HeaderBar's unread-dot is driven by
 * `useNotificationsQuery` (the signed-in user's real notification state),
 * NOT by deck-card values or the old dummy-profile fixture.
 *
 * Since story 17.F2.5, `HeaderBar` owns the query and the dot derivation.
 * The dummyprofile.json coupling has been removed.
 *
 * The companion test (dot absent when no unread notifications) lives in
 * `HeaderBar.test.tsx` which tests HeaderBar in isolation.
 */

/* eslint-disable @typescript-eslint/no-explicit-any, @typescript-eslint/no-require-imports */

// Mock useDeckQuery so the test does not try to hit the real backend and
// the amplify import chain is short-circuited.
jest.mock('@/features/landing/hooks/useDeckQuery', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { DECK_FIXTURES } = require('@/features/discover/data/deckFixtures') as typeof import('@/features/discover/data/deckFixtures');
  return {
    useDeckQuery: () => ({
      data: { pages: [{ results: DECK_FIXTURES, next_cursor: null }], pageParams: [undefined] },
      fetchNextPage: jest.fn(),
      hasNextPage: false,
      isFetchingNextPage: false,
      isLoading: false,
      isError: false,
      error: null,
      refetch: jest.fn(),
    }),
    useInvalidateDeck: () => jest.fn(),
    buildFilterSignature: () => 'default',
    buildDeckQueryKey: (sig: string) => ['deck', sig] as const,
    DECK_QUERY_KEY_BASE: 'deck',
    DECK_PAGE_SIZE: 20,
  };
});

// Mock notifications api — drive the unread-dot via real query data, not dummy fixture.
jest.mock('@/features/notifications/api', () => ({
  useNotificationsQuery: () => ({
    data: [{ notification_id: 'n1', type: 'friend_request_received', read_at: null }],
  }),
  useMarkAllNotificationsReadMutation: () => ({ mutate: jest.fn() }),
  NOTIFICATIONS_QUERY_KEY: ['notifications'],
}));

// Mock NotificationsDropdown to prevent its own query client / nav dependencies.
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

// MarriageLandingScreen now calls useSendFriendRequestMutation() after story 16.FR3.
// Mock so tests do not require a QueryClient in the render tree.
jest.mock('@/features/friendRequests/api', () => ({
  useSendFriendRequestMutation: () => ({ mutate: jest.fn(), isPending: false }),
  useIncomingRequestsQuery: () => ({ data: [], isLoading: false, isError: false }),
  useOutgoingRequestsQuery: () => ({ data: [], isLoading: false, isError: false }),
  useAcceptFriendRequestMutation: () => ({ mutate: jest.fn(), isPending: false }),
  useDeclineFriendRequestMutation: () => ({ mutate: jest.fn(), isPending: false }),
  useCancelOutgoingRequestMutation: () => ({ mutate: jest.fn(), isPending: false }),
  // story 17.F4.7 — preflight hook; default to can_request: true so existing
  // confirmation-flow tests continue to exercise the full ask → confirm path.
  useCanRequestQuery: () => ({ data: { can_request: true }, isLoading: false }),
  OUTGOING_REQUESTS_QUERY_KEY: ['friend-requests', 'outgoing'] as const,
  INCOMING_REQUESTS_QUERY_KEY: ['friend-requests', 'incoming'] as const,
}));

// ── useBlockUserMutation mock (story 17.F4.5) ─────────────────────────────────
// DeckCard now mounts useBlockUserMutation. Mock it so the screen renders
// without a QueryClientProvider in this test file.
jest.mock('@/features/blocks/api', () => ({
  useBlockUserMutation: () => ({
    mutate: jest.fn(),
    isPending: false,
  }),
  useUnblockUserMutation: () => ({
    mutate: jest.fn(),
    isPending: false,
  }),
  useBlockedUsersQuery: () => ({ data: [], isLoading: false, isError: false }),
  BLOCKED_USERS_QUERY_KEY: ['blocked-users'] as const,
}));

// Preflight guard + QueryClient stub for focus-driven refetch. Default:
// preflight always allows; invalidations are tracked but ignored.
jest.mock('@/features/friendRequests/useFriendRequestPreflight', () => ({
  useFriendRequestPreflight: () => () => ({ canSend: true }),
}));
jest.mock('@tanstack/react-query', () => ({
  ...jest.requireActual('@tanstack/react-query'),
  useQueryClient: () => ({ invalidateQueries: jest.fn() }),
}));
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useFocusEffect: (cb: () => (() => void) | void) => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const Rct = require('react') as typeof import('react');
    Rct.useEffect(() => {
      const cleanup = cb();
      return cleanup ?? undefined;
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
  },
  // HeaderBar now calls useNavigation to push FilterScreen (story 17.F5.4).
  useNavigation: () => ({ navigate: jest.fn(), goBack: jest.fn() }),
}));
jest.mock('@/features/friends/api', () => ({
  FRIENDS_QUERY_KEY: ['friends'] as const,
  useFriendsQuery: jest.fn(),
}));

// MarriageLandingScreen now calls useBookmarks() — mock so tests do not
// require a real BookmarksProvider in the render tree.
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

import React from 'react';
import { render, screen } from '@testing-library/react-native';
import { ThemeProvider } from '@/theme';
import { MarriageLandingScreen } from '@/features/landing/screens/MarriageLandingScreen';

/* eslint-enable @typescript-eslint/no-explicit-any, @typescript-eslint/no-require-imports */

// ── Native-module mocks ───────────────────────────────────────────────────────

jest.mock('react-native-safe-area-context', () => {
  const RN = require('react-native') as typeof import('react-native');
  const Rct = require('react') as typeof import('react');
  const INSETS = { top: 0, right: 0, bottom: 0, left: 0 };
  const ctx = Rct.createContext(INSETS);
  return {
    SafeAreaProvider: function (props: any) {
      return Rct.createElement(ctx.Provider, { value: INSETS }, props.children);
    },
    useSafeAreaInsets: function () { return INSETS; },
    SafeAreaConsumer: function (props: any) { return props.children(INSETS); },
    SafeAreaView: function (props: any) {
      return Rct.createElement(RN.View, null, props.children);
    },
    SafeAreaInsetsContext: ctx,
    initialWindowMetrics: { insets: INSETS, frame: { x: 0, y: 0, width: 375, height: 812 } },
  };
});

jest.mock('expo-image', () => {
  const Rct = require('react') as typeof import('react');
  const RN = require('react-native') as typeof import('react-native');
  return {
    Image: function (props: any) {
      return Rct.createElement(RN.View, { testID: props.testID, accessibilityLabel: props.accessibilityLabel });
    },
  };
});

// ── Tests ─────────────────────────────────────────────────────────────────────

function renderScreen() {
  return render(
    <ThemeProvider>
      <MarriageLandingScreen />
    </ThemeProvider>,
  );
}

describe('bell-dot — driven by useNotificationsQuery (story 17.F2.5)', () => {
  it('shows the unread-dot when useNotificationsQuery returns a row with read_at = null', () => {
    renderScreen();
    // The dot appears because useNotificationsQuery is mocked to return an unread row.
    expect(screen.getByTestId('landing-header-unread-dot')).toBeTruthy();
  });

  it('unread-dot is visible regardless of which deck card is displayed', () => {
    renderScreen();
    // Press Dislike to advance to the second card (deck index 1)
    const passButton = screen.getByTestId('action-button-pass');
    passButton.props.onPress?.();
    // Dot should still be there — it's tied to the notification query, not the deck card.
    expect(screen.getByTestId('landing-header-unread-dot')).toBeTruthy();
  });
});
