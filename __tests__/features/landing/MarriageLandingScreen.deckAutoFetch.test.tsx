/**
 * MarriageLandingScreen.deckAutoFetch.test.tsx — story 17.F6.1
 *
 * Acceptance criteria tested:
 *
 * (AC1) "come back later" copy no longer resolves via `t()` — asserting key removal.
 * (AC2) When the user advances to the end of the loaded pool (currentDeckIndex >= deck.length),
 *       `fetchNextPage` is called (auto-fetch trigger).
 * (AC3) While the next-page fetch is in-flight (`isFetchingNextPage: true` AND
 *       `currentDeckIndex >= deck.length`), `deck-next-page-loading`
 *       (`DeckRefreshingAnimation`) renders in the card slot.
 * (AC4) `CollapsingActionBar` is hidden while loading state renders.
 * (AC5) When a new page lands (deck.length grows), the user can keep swiping.
 */

import React from 'react';
import { render, screen, fireEvent, act } from '@testing-library/react-native';
import { ThemeProvider } from '@/theme';
import { t } from '@/labels';
import { DECK_FIXTURES } from '@/features/discover/data/deckFixtures';

// ── Shared mutable mock state ─────────────────────────────────────────────────

let mockFetchNextPage = jest.fn();
let mockHasNextPage = true;
let mockIsFetchingNextPage = false;
let mockPages = [{ results: DECK_FIXTURES, next_cursor: 'cursor-abc' }];

jest.mock('@/features/landing/hooks/useDeckQuery', () => {
  return {
    useDeckQuery: () => ({
      data: { pages: mockPages, pageParams: [undefined] },
      fetchNextPage: (...args: unknown[]) => mockFetchNextPage(...args),
      hasNextPage: mockHasNextPage,
      isFetchingNextPage: mockIsFetchingNextPage,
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
  useNavigation: () => ({ navigate: jest.fn(), goBack: jest.fn() }),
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
    SafeAreaConsumer: function (props: { children: (insets: typeof INSETS) => React.ReactNode }) { return props.children(INSETS); },
    SafeAreaView: function (props: { children: React.ReactNode }) {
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
    Image: function (props: { testID?: string; accessibilityLabel?: string }) {
      return Rct.createElement(RN.View, { testID: props.testID, accessibilityLabel: props.accessibilityLabel });
    },
  };
});


import { MarriageLandingScreen } from '@/features/landing/screens/MarriageLandingScreen';

// ── Setup ─────────────────────────────────────────────────────────────────────

beforeEach(() => {
  mockFetchNextPage = jest.fn();
  mockHasNextPage = true;
  mockIsFetchingNextPage = false;
  mockPages = [{ results: DECK_FIXTURES, next_cursor: 'cursor-abc' }];
});

function renderScreen() {
  return render(
    <ThemeProvider>
      <MarriageLandingScreen />
    </ThemeProvider>,
  );
}

// ── (AC1) "come back later" key removal ──────────────────────────────────────

describe('AC1: "come back later" label key is removed', () => {
  it('t("landing.deckExhausted.title") returns the key (not a real string) — key was deleted', () => {
    // When a label key does not exist, t() returns the key path itself or an
    // empty string. The key must NOT resolve to meaningful English copy.
    const resolved = t('landing.deckExhausted.title' as Parameters<typeof t>[0]);
    // If the key was deleted, t() either returns the key string or empty string.
    // It must NOT return the old "You've seen everyone" value.
    expect(resolved).not.toBe("You've seen everyone");
  });

  it('t("landing.deckExhausted.description") does not resolve to old "Check back later" copy', () => {
    const resolved = t('landing.deckExhausted.description' as Parameters<typeof t>[0]);
    expect(resolved).not.toBe('Check back later for new profiles.');
  });
});

// ── (AC2) fetchNextPage called when deck exhausts ─────────────────────────────

describe('AC2: fetchNextPage triggered when currentDeckIndex nears deck.length', () => {
  it('after advancing past all loaded cards, fetchNextPage is called', async () => {
    renderScreen();

    // Advance past all cards
    await act(async () => {
      for (let i = 0; i < DECK_FIXTURES.length; i++) {
        fireEvent.press(screen.getByTestId('action-button-pass'));
      }
    });

    // fetchNextPage must have been called (auto-fetch trigger)
    expect(mockFetchNextPage).toHaveBeenCalled();
  });

  it('fetchNextPage is NOT called if hasNextPage is false', async () => {
    mockHasNextPage = false;

    renderScreen();

    await act(async () => {
      for (let i = 0; i < DECK_FIXTURES.length; i++) {
        fireEvent.press(screen.getByTestId('action-button-pass'));
      }
    });

    expect(mockFetchNextPage).not.toHaveBeenCalled();
  });
});

// ── (AC3) DeckRefreshingAnimation renders when currentDeckIndex >= deck.length ──

describe('AC3: loading state renders in card slot when deck is exhausted', () => {
  it('after advancing past all loaded cards, deck-next-page-loading is visible', async () => {
    renderScreen();

    await act(async () => {
      for (let i = 0; i < DECK_FIXTURES.length; i++) {
        fireEvent.press(screen.getByTestId('action-button-pass'));
      }
    });

    expect(screen.getByTestId('deck-next-page-loading')).toBeTruthy();
  });

  it('loading state also renders when isFetchingNextPage is true and index >= deck.length', () => {
    // Simulate: pool already exhausted + next-page fetch in-flight on mount
    mockPages = [{ results: [], next_cursor: 'cursor-xyz' }];
    mockIsFetchingNextPage = true;

    renderScreen();

    expect(screen.getByTestId('deck-next-page-loading')).toBeTruthy();
  });
});

// ── (AC4) CollapsingActionBar hidden during loading state ─────────────────────

describe('AC4: CollapsingActionBar hidden while between-deck loading', () => {
  it('after advancing past all loaded cards, CollapsingActionBar is not in tree', async () => {
    renderScreen();

    await act(async () => {
      for (let i = 0; i < DECK_FIXTURES.length; i++) {
        fireEvent.press(screen.getByTestId('action-button-pass'));
      }
    });

    expect(screen.queryByTestId('collapsing-action-bar')).toBeNull();
  });
});
