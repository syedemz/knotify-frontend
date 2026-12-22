/**
 * Screen-wiring tests for MarriageLandingScreen (phase 12 → phase 13 update).
 *
 * Phase 13 refactor: the screen now renders a deck of condensed DeckCards
 * (CandidateHero + 4 sections each) instead of a single full-profile
 * ProfileScrollView. This file has been updated to match the phase-13 behavior.
 *
 * (a) Renders hero with the first deck card's first_name "Aisha" visible.
 * (b) DeckCard sections: 4 sections rendered, 10 sections NOT rendered.
 * (c) Action buttons: Like → "Friend request sent"; Pass → no toast;
 *     Star → "Added to bookmarks" (phase-14 behavior; old actionUnavailable retired).
 * (d) HeaderBar: filter + bell present; NO Sort pill / lightning bubble;
 *     unread-dot derived from dummyprofile (defaults to false → dot absent).
 *
 * Animation is NOT tested — Reanimated worklets are mocked to no-op by the
 * global `jest.setup.ts` (registered via `setupFiles` in `jest.config.js`).
 */

/* eslint-disable @typescript-eslint/no-explicit-any, @typescript-eslint/no-require-imports */
import React from 'react';
import { render, screen, fireEvent, act } from '@testing-library/react-native';
import { ThemeProvider } from '@/theme';
import { t } from '@/labels';

// ── useDeckQuery mock — returns DECK_FIXTURES so existing assertions pass ─────
// MarriageLandingScreen now reads from this hook instead of importing
// DECK_FIXTURES directly. Mock returns the same fixtures so wiring tests
// keep their expectations.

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

// ── Notifications mocks (story 17.F2.5) ──────────────────────────────────────
// HeaderBar now calls useNotificationsQuery + useMarkAllNotificationsReadMutation.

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

// ── Native-module mocks ───────────────────────────────────────────────────────

jest.mock('react-native-safe-area-context', () => {
  const RN = require('react-native') as typeof import('react-native');
  const Rct = require('react') as typeof import('react');
  const INSETS = { top: 0, right: 0, bottom: 0, left: 0 };
  const ctx = Rct.createContext(INSETS);
  return {
    SafeAreaProvider: function (props: any) {
      return Rct.createElement(
        ctx.Provider,
        { value: INSETS },
        Rct.createElement(RN.View, null, props.children),
      );
    },
    SafeAreaConsumer: function (props: any) {
      return props.children(INSETS);
    },
    SafeAreaView: function (props: any) {
      return Rct.createElement(RN.View, null, props.children);
    },
    SafeAreaInsetsContext: ctx,
    useSafeAreaInsets: function () { return INSETS; },
    useSafeAreaFrame: function () {
      return { x: 0, y: 0, width: 375, height: 812 };
    },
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
    Image: function (props: any) {
      return Rct.createElement(RN.View, {
        testID: props.testID,
        accessibilityLabel: props.accessibilityLabel,
      });
    },
  };
});

// ── useSendFriendRequestMutation mock ─────────────────────────────────────────
// MarriageLandingScreen calls useSendFriendRequestMutation() after story 16.FR3.
// Mock it so tests do not require a QueryClient in the render tree.

jest.mock('@/features/friendRequests/api', () => ({
  useSendFriendRequestMutation: () => ({
    mutate: jest.fn(),
    isPending: false,
  }),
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

// Preflight guard — returns `canSend: true` by default. Individual tests
// can override by capturing the mock and reconfiguring.
const mockPreflight = jest.fn(() => ({ canSend: true }));
jest.mock('@/features/friendRequests/useFriendRequestPreflight', () => ({
  useFriendRequestPreflight: () => mockPreflight,
}));

// useFocusEffect fires the callback once on mount (mimics initial focus).
// useQueryClient stub for the focus-driven invalidation.
const mockInvalidateQueries = jest.fn();
jest.mock('@tanstack/react-query', () => ({
  ...jest.requireActual('@tanstack/react-query'),
  useQueryClient: () => ({ invalidateQueries: mockInvalidateQueries }),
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

// FRIENDS_QUERY_KEY referenced by the focus-refetch block.
jest.mock('@/features/friends/api', () => ({
  FRIENDS_QUERY_KEY: ['friends'] as const,
  useFriendsQuery: jest.fn(),
}));

// ── useBookmarks mock ─────────────────────────────────────────────────────────
// MarriageLandingScreen now calls useBookmarks() — mock it so tests do not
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

/* eslint-enable @typescript-eslint/no-explicit-any, @typescript-eslint/no-require-imports */

import { MarriageLandingScreen } from '@/features/landing/screens/MarriageLandingScreen';

// ── Helper ────────────────────────────────────────────────────────────────────

function renderScreen() {
  return render(
    <ThemeProvider>
      <MarriageLandingScreen />
    </ThemeProvider>,
  );
}

// ── (a) Hero renders with first_name "Aisha" (first deck card) ───────────────

describe('(a) hero renders Aisha (first deck card)', () => {
  it('renders candidate-hero testID', () => {
    renderScreen();
    expect(screen.getByTestId('candidate-hero')).toBeTruthy();
  });

  it('shows first deck card name "Aisha" in the hero name', () => {
    renderScreen();
    const nameEl = screen.getByTestId('candidate-hero-name');
    expect(nameEl).toBeTruthy();
    expect(screen.getAllByText(/Aisha/).length).toBeGreaterThanOrEqual(1);
  });
});

// ── (b) DeckCard sections — 4 present, 10 absent ─────────────────────────────

describe('(b) DeckCard sections present/absent', () => {
  beforeEach(() => {
    renderScreen();
  });

  it('CandidateHero is in the tree', () => {
    expect(screen.getByTestId('candidate-hero')).toBeTruthy();
  });

  it('HeroBlock is NOT in the tree (not used in DeckCard)', () => {
    expect(screen.queryByTestId('hero-block')).toBeNull();
  });

  it('AboutMeSection is in the tree', () => {
    expect(screen.getByTestId('about-me-section')).toBeTruthy();
  });

  it('MarriageIntentionsSection is in the tree', () => {
    expect(screen.getByTestId('marriage-intentions-section')).toBeTruthy();
  });

  it('EducationSection is in the tree', () => {
    expect(screen.getByTestId('education-section')).toBeTruthy();
  });

  it('ProfessionalCareerSection is in the tree', () => {
    expect(screen.getByTestId('professional-career-section')).toBeTruthy();
  });

  // Sections excluded from DeckCard (condensed view)
  it('FaithSection is NOT in the tree (deck card shows condensed view)', () => {
    expect(screen.queryByTestId('faith-section')).toBeNull();
  });

  it('FuturePlansSection is NOT in the tree', () => {
    expect(screen.queryByTestId('future-plans-section')).toBeNull();
  });

  it('gallery section is NOT in the tree', () => {
    expect(screen.queryByTestId('profile-gallery-section')).toBeNull();
  });

  it('PersonalitySection is NOT in the tree', () => {
    expect(screen.queryByTestId('personality-section')).toBeNull();
  });

  it('ParentsSection is NOT in the tree', () => {
    expect(screen.queryByTestId('parents-section')).toBeNull();
  });

  it('AddressSection is NOT in the tree', () => {
    expect(screen.queryByTestId('address-section')).toBeNull();
  });

  it('SiblingsSection is NOT in the tree', () => {
    expect(screen.queryByTestId('siblings-section')).toBeNull();
  });

  it('VerifiedProfileSection is NOT in the tree', () => {
    expect(screen.queryByTestId('verified-profile-section')).toBeNull();
  });

  it('ContactActionsSection is NOT in the tree (deck card shows condensed view)', () => {
    expect(screen.queryByTestId('contact-actions-section')).toBeNull();
  });
});

// ── (c) Action button behaviour ───────────────────────────────────────────────

describe('(c) action button behaviour', () => {
  it('tapping the like (✓) button opens the send-request modal (not the snackbar directly)', () => {
    renderScreen();
    fireEvent.press(screen.getByTestId('action-button-like'));
    // Like now opens a confirmation modal instead of firing the snackbar
    // directly — see SendRequestModal. The snackbar only appears after the
    // full ask → confirm → sending flow completes.
    expect(screen.getByTestId('send-request-card')).toBeTruthy();
    expect(screen.queryByText(t('landing.likeSent'))).toBeNull();
  });

  it('completing the send-request modal flow fires t("landing.likeSent") snackbar', () => {
    jest.useFakeTimers();
    try {
      renderScreen();
      fireEvent.press(screen.getByTestId('action-button-like'));
      // Step 1: ask → Yes
      fireEvent.press(screen.getByTestId('send-request-yes-ask'));
      // Step 2: confirm → Yes
      fireEvent.press(screen.getByTestId('send-request-yes-confirm'));
      // Step 3: sending — advance past the 1000 ms pleasewait hold
      act(() => {
        jest.advanceTimersByTime(1100);
      });
      expect(screen.getByText(t('landing.likeSent'))).toBeTruthy();
    } finally {
      jest.useRealTimers();
    }
  });

  it('cancelling the send-request modal (No at first step) does NOT fire the snackbar', () => {
    renderScreen();
    fireEvent.press(screen.getByTestId('action-button-like'));
    fireEvent.press(screen.getByTestId('send-request-no-ask'));
    expect(screen.queryByText(t('landing.likeSent'))).toBeNull();
  });

  it('tapping the pass (X) button does NOT show any snackbar', () => {
    renderScreen();
    fireEvent.press(screen.getByTestId('action-button-pass'));
    expect(screen.queryByText(t('landing.actionUnavailable'))).toBeNull();
    expect(screen.queryByText(t('landing.likeSent'))).toBeNull();
  });

  it('tapping the star (⭐) button shows t("landing.bookmark.added") snackbar (phase-14 behavior)', async () => {
    // isBookmarked returns false by default (mock above), so Star adds a bookmark.
    renderScreen();
    await act(async () => {
      fireEvent.press(screen.getByTestId('action-button-super-like'));
    });
    expect(screen.getByText(t('landing.bookmark.added'))).toBeTruthy();
  });
});

// ── (d) HeaderBar: filter + bell icons present; no Sort pill / lightning ──────

describe('(d) HeaderBar renders filter and bell; no Sort pill or lightning', () => {
  beforeEach(() => {
    renderScreen();
  });

  it('renders the landing header bar', () => {
    expect(screen.getByTestId('landing-header-bar')).toBeTruthy();
  });

  it('renders the filter icon button', () => {
    expect(screen.getByTestId('landing-header-filter-button')).toBeTruthy();
  });

  it('renders the bell icon button', () => {
    expect(screen.getByTestId('landing-header-bell-button')).toBeTruthy();
  });

  it('does NOT render a Sort pill test ID', () => {
    expect(screen.queryByTestId('landing-header-sort-pill')).toBeNull();
  });

  it('does NOT render a lightning bubble test ID', () => {
    expect(screen.queryByTestId('landing-header-lightning-bubble')).toBeNull();
  });

  it('does NOT render the unread-dot (dummyprofile has_unread_notifications=false)', () => {
    // Phase 13: unread-dot is derived from dummyprofile.json (current user),
    // not from dummyfemale.json (deck candidate). The real dummyprofile.json
    // has has_unread_notifications: false, so no dot appears.
    expect(screen.queryByTestId('landing-header-unread-dot')).toBeNull();
  });
});
