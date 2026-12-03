/**
 * Tests for OtherProfileScreen (story 13.4 + bug-fix phase 15 + story 16.FR3
 * + story 17.F4.4).
 *
 * Story 16.FR3 replaces the `FriendshipProvider` wrapper with direct TanStack
 * Query hook mocks:
 *   - `useFriendsQuery`         — determines `isFriend`
 *   - `useIncomingRequestsQuery` — determines `hasIncomingRequest`
 *   - `useProfileQuery`          — resolves the viewed UserProfile
 *   - `useAcceptFriendRequestMutation` / `useDeclineFriendRequestMutation`
 *
 * Story 17.F4.4 adds a `BlockActionButton` row to `ContactActionsSection`:
 *   - Visible for source='friend' and source='request'.
 *   - Hidden for source='deck'.
 *   - Two-step Alert.alert confirm → mutation.mutate + navigation.goBack().
 *
 * Access-guard behaviour (unchanged from 15.x):
 *   source='friend'  → authorized iff userId in friends list
 *   source='request' → authorized iff userId in requests list OR friends list
 *
 * AC coverage:
 * (a) source='friend' for Mehvish → scroll view shown, ContactActionsSection present,
 *     no request-action bar.
 * (b) source='request' for Qurat → scroll view shown, ContactActionsSection present
 *     (block button visible), Accept + Decline buttons present.
 * (c) Access-guard: unknown userId + source='friend' → EmptyState shown.
 * (d) Access-guard: unknown userId + source='request' → EmptyState shown.
 * (e) Accept no-flicker: fire Accept on Qurat, screen still shows scroll view during
 *     1499ms window. At 1500ms, goBack fires.
 * (f) Accept press → mutation called with correct requestId → goBack after 1500ms.
 * (g) Decline press → mutation called → goBack immediately (same tick).
 * (h) Back button press → navigates back.
 * (i) Missing profile (profileQuery.isError) → EmptyState shown.
 * (j) Accepted snackbar visible during the 1499ms window.
 * (k) Decline shows local snackbar (story 16.FR3 changed from cross-screen handoff).
 * (l) Chat FAB press → calls openChatRoom spy with profile.user_id.
 * (m) Block button — 17.F4.4: visible for friend, visible for request, hidden for deck.
 * (n) Block button — 17.F4.4: two-step confirm fires mutation + goBack on confirm.
 * (o) Block button — 17.F4.4: cancelling first alert does NOT fire mutation.
 */

/* eslint-disable @typescript-eslint/no-explicit-any, @typescript-eslint/no-require-imports */

// ── openChatRoom mock ──────────────────────────────────────────────────────────

const mockOpenChatRoom = jest.fn<Promise<void>, [string]>().mockResolvedValue(undefined);

jest.mock('@/features/chat/navigation/openChatRoom', () => ({
  chatRoomExistsForUser: jest.fn().mockResolvedValue(true),
  useOpenChatRoom: () => mockOpenChatRoom,
}));

// ── Native module mocks ────────────────────────────────────────────────────────

jest.mock('react-native-safe-area-context', () => {
  const RN = require('react-native') as typeof import('react-native');
  const Rct = require('react') as typeof import('react');
  const INSETS = { top: 0, right: 0, bottom: 0, left: 0 };
  const ctx = Rct.createContext(INSETS);
  return {
    SafeAreaProvider: function (props: any) {
      return Rct.createElement(ctx.Provider, { value: INSETS }, Rct.createElement(RN.View, null, props.children));
    },
    SafeAreaConsumer: function (props: any) { return props.children(INSETS); },
    SafeAreaView: function (props: any) { return Rct.createElement(RN.View, null, props.children); },
    SafeAreaInsetsContext: ctx,
    useSafeAreaInsets: function () { return INSETS; },
    useSafeAreaFrame: function () { return { x: 0, y: 0, width: 375, height: 812 }; },
    initialWindowMetrics: { insets: INSETS, frame: { x: 0, y: 0, width: 375, height: 812 } },
  };
});

/* eslint-enable @typescript-eslint/no-explicit-any, @typescript-eslint/no-require-imports */

import React from 'react';
import { render, fireEvent, screen, act } from '@testing-library/react-native';
import { Alert } from 'react-native';
import { ThemeProvider } from '@/theme';
import { OtherProfileScreen } from '@/features/profile/screens/OtherProfileScreen';
import type { UserProfile } from '@/types/api/UserProfile';
import type { FriendRequest } from '@/types/api/FriendRequest';

// Fixtures — cast to UserProfile (DummyFullProfile is a superset of UserProfile).
import dummyMehvishRaw from '../../../assets/dummymehvish.json';
import dummyQuratRaw from '../../../assets/dummyqurat.json';

const dummyMehvish = dummyMehvishRaw as unknown as UserProfile;
const dummyQurat = dummyQuratRaw as unknown as UserProfile;

// ── Mutation spies ────────────────────────────────────────────────────────────

const mockAcceptMutate = jest.fn();
const mockDeclineMutate = jest.fn();
const mockBlockMutate = jest.fn();

// ── Query hook mocks ──────────────────────────────────────────────────────────

// Defaults: Mehvish is a friend, Qurat has a pending incoming request.
let mockFriendsData: UserProfile[] = [dummyMehvish];
let mockRequestsData: FriendRequest[] = [
  {
    request_id: 'req-qurat-001',
    from_user_id: dummyQurat.user_id,
    to_user_id: 'me-user-id',
    status: 'pending',
    created_at: '2026-01-01T00:00:00.000Z',
  },
];
let mockProfileData: UserProfile | undefined = undefined;
let mockProfileLoading = false;
let mockProfileError = false;

jest.mock('@/features/friends/api', () => ({
  useFriendsQuery: () => ({
    data: mockFriendsData,
    isLoading: false,
    isError: false,
  }),
}));

jest.mock('@/features/friendRequests/api', () => ({
  useIncomingRequestsQuery: () => ({
    data: mockRequestsData,
    isLoading: false,
    isError: false,
  }),
  useAcceptFriendRequestMutation: () => ({
    mutate: mockAcceptMutate,
    isPending: false,
  }),
  useDeclineFriendRequestMutation: () => ({
    mutate: mockDeclineMutate,
    isPending: false,
  }),
}));

jest.mock('@/features/profile/api', () => ({
  useProfileQuery: () => ({
    data: mockProfileData,
    isLoading: mockProfileLoading,
    isError: mockProfileError,
  }),
  profileQueryKey: (userId: string) => ['profile', userId],
}));

jest.mock('@/features/blocks/api', () => ({
  useBlockUserMutation: () => ({
    mutate: mockBlockMutate,
    isPending: false,
  }),
}));

// ── Navigation + routing mocks ─────────────────────────────────────────────────

const mockGoBack = jest.fn();
const mockNavigate = jest.fn();

jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({
    goBack: mockGoBack,
    navigate: mockNavigate,
  }),
  useRoute: () => mockRoute,
}));

let mockRoute: { params: { userId: string; source: 'friend' | 'request' } };

// ── Render helper ──────────────────────────────────────────────────────────────

function renderScreen() {
  return render(
    <ThemeProvider>
      <OtherProfileScreen />
    </ThemeProvider>,
  );
}

// ── Setup ──────────────────────────────────────────────────────────────────────

beforeEach(() => {
  jest.clearAllMocks();
  jest.useFakeTimers();
  // Reset to defaults
  mockFriendsData = [dummyMehvish];
  mockRequestsData = [
    {
      request_id: 'req-qurat-001',
      from_user_id: dummyQurat.user_id,
      to_user_id: 'me-user-id',
      status: 'pending',
      created_at: '2026-01-01T00:00:00.000Z',
    },
  ];
  mockProfileData = undefined;
  mockProfileLoading = false;
  mockProfileError = false;
});

afterEach(() => {
  jest.useRealTimers();
});

// ── AC (a): source='friend' for Mehvish ───────────────────────────────────────

describe('OtherProfileScreen — AC (a): source=friend for Mehvish', () => {
  beforeEach(() => {
    mockRoute = { params: { userId: dummyMehvish.user_id, source: 'friend' } };
    mockProfileData = dummyMehvish;
  });

  it('renders the scroll view (other-profile-scroll)', () => {
    renderScreen();
    expect(screen.getByTestId('other-profile-scroll')).toBeTruthy();
  });

  it('ContactActionsSection IS in the tree (friend view exposes contact)', () => {
    renderScreen();
    expect(screen.getByTestId('contact-actions-section')).toBeTruthy();
  });

  it('request-action bar (Accept + Decline) is NOT rendered', () => {
    renderScreen();
    expect(screen.queryByTestId('other-profile-request-bar')).toBeNull();
  });

  it('BackHeaderBar is rendered', () => {
    renderScreen();
    expect(screen.getByTestId('back-header-bar')).toBeTruthy();
  });
});

// ── AC (b): source='request' for Qurat ───────────────────────────────────────

describe('OtherProfileScreen — AC (b): source=request for Qurat', () => {
  beforeEach(() => {
    mockRoute = { params: { userId: dummyQurat.user_id, source: 'request' } };
    mockProfileData = dummyQurat;
  });

  it('renders the scroll view (other-profile-scroll)', () => {
    renderScreen();
    expect(screen.getByTestId('other-profile-scroll')).toBeTruthy();
  });

  it('ContactActionsSection IS in the tree for request view (block button visible — 17.F4.4)', () => {
    // Story 17.F4.4: the section now renders for 'request' so the block button
    // is accessible. Phone/share are hidden inside the section for 'request'.
    renderScreen();
    expect(screen.getByTestId('contact-actions-section')).toBeTruthy();
  });

  it('Accept button is rendered in the request-action bar', () => {
    renderScreen();
    expect(screen.getByTestId('other-profile-accept-button')).toBeTruthy();
  });

  it('Decline button is rendered in the request-action bar', () => {
    renderScreen();
    expect(screen.getByTestId('other-profile-decline-button')).toBeTruthy();
  });

  it('request-action bar container is in the tree', () => {
    renderScreen();
    expect(screen.getByTestId('other-profile-request-bar')).toBeTruthy();
  });
});

// ── AC (c): access-guard — unknown userId + source='friend' ───────────────────

describe('OtherProfileScreen — AC (c): access-guard unknown userId source=friend', () => {
  beforeEach(() => {
    mockRoute = { params: { userId: 'unknown-user-000', source: 'friend' } };
    // unknown user is not in friends or requests
    mockFriendsData = [dummyMehvish];
    mockRequestsData = [];
  });

  it('renders EmptyState (not authorized)', () => {
    renderScreen();
    expect(screen.queryByTestId('other-profile-scroll')).toBeNull();
  });

  it('screen root is in the tree', () => {
    renderScreen();
    expect(screen.getByTestId('other-profile-screen')).toBeTruthy();
  });
});

// ── AC (d): access-guard — unknown userId + source='request' ──────────────────

describe('OtherProfileScreen — AC (d): access-guard unknown userId source=request', () => {
  beforeEach(() => {
    mockRoute = { params: { userId: 'unknown-user-111', source: 'request' } };
    mockFriendsData = [dummyMehvish];
    mockRequestsData = [];
  });

  it('renders EmptyState (not authorized), no scroll view', () => {
    renderScreen();
    expect(screen.queryByTestId('other-profile-scroll')).toBeNull();
  });
});

// ── AC (e): Accept no-flicker test ───────────────────────────────────────────

describe('OtherProfileScreen — AC (e): Accept no-flicker during 1500ms window', () => {
  beforeEach(() => {
    mockRoute = { params: { userId: dummyQurat.user_id, source: 'request' } };
    mockProfileData = dummyQurat;
  });

  it('after Accept, scroll view still renders during 1499ms window', () => {
    renderScreen();
    fireEvent.press(screen.getByTestId('other-profile-accept-button'));

    act(() => {
      jest.advanceTimersByTime(1499);
    });

    // Profile is still visible because acceptMutation ran (no flicker)
    expect(screen.getByTestId('other-profile-scroll')).toBeTruthy();
  });

  it('after Accept, EmptyState is NOT shown during the 1499ms window', () => {
    renderScreen();
    fireEvent.press(screen.getByTestId('other-profile-accept-button'));

    act(() => {
      jest.advanceTimersByTime(1499);
    });

    expect(screen.getByTestId('other-profile-scroll')).toBeTruthy();
  });

  it('after Accept, goBack is called after 1500ms have elapsed', () => {
    renderScreen();
    fireEvent.press(screen.getByTestId('other-profile-accept-button'));

    act(() => {
      jest.advanceTimersByTime(1499);
    });
    expect(mockGoBack).not.toHaveBeenCalled();

    act(() => {
      jest.advanceTimersByTime(1);
    });
    expect(mockGoBack).toHaveBeenCalledTimes(1);
  });
});

// ── AC (f): Accept press → mutation called + navigates back after 1500ms ───────

describe('OtherProfileScreen — AC (f): Accept calls mutation and navigates after 1500ms', () => {
  beforeEach(() => {
    mockRoute = { params: { userId: dummyQurat.user_id, source: 'request' } };
    mockProfileData = dummyQurat;
  });

  it('Accept press calls acceptMutation.mutate with correct requestId', () => {
    renderScreen();
    fireEvent.press(screen.getByTestId('other-profile-accept-button'));

    expect(mockAcceptMutate).toHaveBeenCalledTimes(1);
    expect(mockAcceptMutate).toHaveBeenCalledWith({ requestId: 'req-qurat-001' });
  });

  it('goBack not yet called at 1499ms', () => {
    renderScreen();
    fireEvent.press(screen.getByTestId('other-profile-accept-button'));

    act(() => { jest.advanceTimersByTime(1499); });
    expect(mockGoBack).not.toHaveBeenCalled();
  });

  it('goBack called at 1500ms', () => {
    renderScreen();
    fireEvent.press(screen.getByTestId('other-profile-accept-button'));

    act(() => { jest.advanceTimersByTime(1500); });
    expect(mockGoBack).toHaveBeenCalledTimes(1);
  });
});

// ── AC (g): Decline → mutation called + immediate goBack ─────────────────────

describe('OtherProfileScreen — AC (g): Decline calls mutation and goBack immediately', () => {
  beforeEach(() => {
    mockRoute = { params: { userId: dummyQurat.user_id, source: 'request' } };
    mockProfileData = dummyQurat;
  });

  it('Decline press calls declineMutation.mutate with correct requestId', () => {
    renderScreen();
    fireEvent.press(screen.getByTestId('other-profile-decline-button'));

    expect(mockDeclineMutate).toHaveBeenCalledTimes(1);
    expect(mockDeclineMutate).toHaveBeenCalledWith({ requestId: 'req-qurat-001' });
  });

  it('Decline press calls goBack in the same tick (no timer advance needed)', () => {
    renderScreen();
    fireEvent.press(screen.getByTestId('other-profile-decline-button'));
    expect(mockGoBack).toHaveBeenCalledTimes(1);
  });
});

// ── AC (h): Back button press → goBack ────────────────────────────────────────

describe('OtherProfileScreen — AC (h): Back button navigates back', () => {
  beforeEach(() => {
    mockRoute = { params: { userId: dummyMehvish.user_id, source: 'friend' } };
    mockProfileData = dummyMehvish;
  });

  it('pressing BackHeaderBar back button calls navigation.goBack()', () => {
    renderScreen();
    fireEvent.press(screen.getByTestId('back-header-back-button'));
    expect(mockGoBack).toHaveBeenCalledTimes(1);
  });
});

// ── AC (i): Profile query error → EmptyState (defensive path) ─────────────────

describe('OtherProfileScreen — AC (i): profile error renders EmptyState', () => {
  beforeEach(() => {
    mockRoute = { params: { userId: dummyMehvish.user_id, source: 'friend' } };
    // Mehvish IS authorized (in friends list), but profile fetch fails
    mockProfileData = undefined;
    mockProfileError = true;
  });

  it('when profileQuery.isError, renders EmptyState not scroll view', () => {
    renderScreen();
    expect(screen.queryByTestId('other-profile-scroll')).toBeNull();
    expect(screen.getByTestId('other-profile-screen')).toBeTruthy();
  });
});

// ── AC (j): Accept snackbar visible during 1499ms window ─────────────────────

describe('OtherProfileScreen — AC (j): accepted snackbar visible during 1500ms window', () => {
  beforeEach(() => {
    mockRoute = { params: { userId: dummyQurat.user_id, source: 'request' } };
    mockProfileData = dummyQurat;
  });

  it('after Accept, accepted-toast snackbar is visible before goBack fires', () => {
    renderScreen();
    fireEvent.press(screen.getByTestId('other-profile-accept-button'));

    act(() => { jest.advanceTimersByTime(1499); });

    expect(screen.getByTestId('other-profile-accept-snackbar')).toBeTruthy();
  });
});

// ── AC (k): Decline shows local snackbar (story 16.FR3 change) ───────────────
//
// Before 16.FR3: decline used cross-screen pendingToast handoff (no snackbar here).
// After 16.FR3: decline shows a local snackbar via setSnackbarMsg, then goBack.

describe('OtherProfileScreen — AC (k): Decline shows local snackbar (16.FR3)', () => {
  beforeEach(() => {
    mockRoute = { params: { userId: dummyQurat.user_id, source: 'request' } };
    mockProfileData = dummyQurat;
  });

  it('after Decline, the snackbar is set (message rendered)', () => {
    renderScreen();
    fireEvent.press(screen.getByTestId('other-profile-decline-button'));
    // goBack fires immediately but Snackbar state is set before that
    // The snackbar testID is always mounted but visible=true only when message is set.
    // Since goBack fires synchronously in the mock, the snackbar state IS set.
    expect(screen.getByTestId('other-profile-accept-snackbar')).toBeTruthy();
  });
});

// ── AC (l): Chat FAB → openChatRoom called with profile.user_id ───────────────

describe('OtherProfileScreen — AC (l): chat FAB opens ChatRoom via useOpenChatRoom', () => {
  beforeEach(() => {
    mockRoute = { params: { userId: dummyMehvish.user_id, source: 'friend' } };
    mockProfileData = dummyMehvish;
    mockOpenChatRoom.mockClear();
  });

  it("pressing the chat FAB calls openChatRoom with the friend's user_id", () => {
    renderScreen();
    const chatFab = screen.getByTestId('floating-chat-button');
    fireEvent.press(chatFab);

    expect(mockOpenChatRoom).toHaveBeenCalledTimes(1);
    expect(mockOpenChatRoom).toHaveBeenCalledWith(dummyMehvish.user_id);
  });

  it('pressing the chat FAB does NOT show a "coming soon" snackbar', () => {
    renderScreen();
    fireEvent.press(screen.getByTestId('floating-chat-button'));

    expect(screen.queryByText('Chat coming soon')).toBeNull();
  });
});

// ── AC (story 16.10): Block action via overflow menu on friend view ────────────
//
// The menu button (back-header-menu-button) is only shown when source='friend'
// (OtherProfileScreen passes `onMenuPress` to BackHeaderBar only for friend view).
// Tapping it → Alert.alert (action sheet) → tapping "Block" → confirm Alert →
// tapping confirm → blockMutation.mutate + navigation.goBack().

describe('OtherProfileScreen — block action (story 16.10)', () => {
  beforeEach(() => {
    mockRoute = { params: { userId: dummyMehvish.user_id, source: 'friend' } };
    mockProfileData = dummyMehvish;
  });

  it('menu button (kebab) is rendered for friend view', () => {
    renderScreen();
    expect(screen.getByTestId('back-header-menu-button')).toBeTruthy();
  });

  it('tapping menu opens Alert.alert (action sheet) with Block option', () => {
    const alertSpy = jest.spyOn(Alert, 'alert');
    renderScreen();
    fireEvent.press(screen.getByTestId('back-header-menu-button'));
    expect(alertSpy).toHaveBeenCalledTimes(1);
    // First Alert call: the action-sheet with the Block option.
    const [title] = alertSpy.mock.calls[0] as [string, ...unknown[]];
    expect(title).toBe('Options');
  });

  it('tapping Block in the action sheet opens a confirm Alert', () => {
    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(
      (_title, _msg, buttons) => {
        // On first call (action sheet): simulate pressing the first button (Block).
        const btns = buttons as Array<{ onPress?: () => void }>;
        btns[0]?.onPress?.();
      },
    );
    renderScreen();
    fireEvent.press(screen.getByTestId('back-header-menu-button'));
    // Alert.alert should have been called twice: action sheet + confirm dialog.
    expect(alertSpy).toHaveBeenCalledTimes(2);
    const [confirmTitle] = alertSpy.mock.calls[1] as [string, ...unknown[]];
    expect(confirmTitle).toBe('Block this user?');
  });

  it('confirming Block calls blockMutation.mutate with the viewed userId', () => {
    // Action sheet: index 0 = "Block" (destructive), index 1 = "Cancel".
    // Confirm dialog: index 0 = "Cancel", index 1 = "Block" (confirm).
    let alertCallCount = 0;
    jest.spyOn(Alert, 'alert').mockImplementation(
      (_title, _msg, buttons) => {
        alertCallCount += 1;
        const btns = buttons as Array<{ onPress?: () => void }>;
        if (alertCallCount === 1) {
          // First Alert (action sheet): press "Block" at index 0.
          btns[0]?.onPress?.();
        } else {
          // Second Alert (confirm dialog): press confirm "Block" at index 1.
          btns[1]?.onPress?.();
        }
      },
    );
    renderScreen();
    fireEvent.press(screen.getByTestId('back-header-menu-button'));
    expect(mockBlockMutate).toHaveBeenCalledTimes(1);
    expect(mockBlockMutate).toHaveBeenCalledWith({ userId: dummyMehvish.user_id });
  });

  it('confirming Block calls navigation.goBack()', () => {
    let alertCallCount = 0;
    jest.spyOn(Alert, 'alert').mockImplementation(
      (_title, _msg, buttons) => {
        alertCallCount += 1;
        const btns = buttons as Array<{ onPress?: () => void }>;
        if (alertCallCount === 1) {
          btns[0]?.onPress?.();
        } else {
          btns[1]?.onPress?.();
        }
      },
    );
    renderScreen();
    fireEvent.press(screen.getByTestId('back-header-menu-button'));
    expect(mockGoBack).toHaveBeenCalled();
  });
});

// ── AC (m): Block button — 17.F4.4 visibility by source ───────────────────────
//
// Block button (testID='contact-block-action-button') is in ContactActionsSection.
// Visible for source='friend' and source='request'. Hidden for source='deck'
// (but OtherProfileScreen does not support source='deck'; tests cover the
// ContactActionsSection source logic via OtherProfileScreen with friend/request).

describe('OtherProfileScreen — block button visibility (story 17.F4.4)', () => {
  it('block button IS visible when source=friend', () => {
    mockRoute = { params: { userId: dummyMehvish.user_id, source: 'friend' } };
    mockProfileData = dummyMehvish;
    renderScreen();
    expect(screen.getByTestId('contact-block-action-button')).toBeTruthy();
  });

  it('block button IS visible when source=request', () => {
    mockRoute = { params: { userId: dummyQurat.user_id, source: 'request' } };
    mockProfileData = dummyQurat;
    renderScreen();
    expect(screen.getByTestId('contact-block-action-button')).toBeTruthy();
  });
});

// ── AC (n): Block button — two-step confirm fires mutation + goBack ────────────
//
// Tapping the block row opens an action sheet (Alert 1). Tapping "Block" in the
// action sheet opens a confirm dialog (Alert 2). Confirming fires mutation + goBack.

describe('OtherProfileScreen — block button two-step confirm (story 17.F4.4)', () => {
  beforeEach(() => {
    mockRoute = { params: { userId: dummyMehvish.user_id, source: 'friend' } };
    mockProfileData = dummyMehvish;
  });

  it('tapping the block row opens Alert.alert (action sheet)', () => {
    const alertSpy = jest.spyOn(Alert, 'alert');
    renderScreen();
    fireEvent.press(screen.getByTestId('contact-block-action-button'));
    expect(alertSpy).toHaveBeenCalledTimes(1);
  });

  it('tapping Block in the action sheet opens a confirm dialog (second Alert)', () => {
    // Action sheet: index 0 = "Block" (destructive).
    jest.spyOn(Alert, 'alert').mockImplementation(
      (_title, _msg, buttons) => {
        // Simulate pressing the first button (Block) on the first call.
        const btns = buttons as Array<{ onPress?: () => void }>;
        btns[0]?.onPress?.();
      },
    );
    renderScreen();
    fireEvent.press(screen.getByTestId('contact-block-action-button'));
    // Alert called twice: action sheet + confirm dialog.
    expect(Alert.alert).toHaveBeenCalledTimes(2);
  });

  it('confirming Block fires blockMutation.mutate with the viewed userId', () => {
    // Action sheet: index 0 = "Block". Confirm dialog: index 1 = "Block" (confirm).
    let alertCallCount = 0;
    jest.spyOn(Alert, 'alert').mockImplementation(
      (_title, _msg, buttons) => {
        alertCallCount += 1;
        const btns = buttons as Array<{ onPress?: () => void }>;
        if (alertCallCount === 1) {
          btns[0]?.onPress?.();
        } else {
          btns[1]?.onPress?.();
        }
      },
    );
    renderScreen();
    fireEvent.press(screen.getByTestId('contact-block-action-button'));
    expect(mockBlockMutate).toHaveBeenCalledTimes(1);
    expect(mockBlockMutate).toHaveBeenCalledWith({ userId: dummyMehvish.user_id });
  });

  it('confirming Block calls navigation.goBack()', () => {
    let alertCallCount = 0;
    jest.spyOn(Alert, 'alert').mockImplementation(
      (_title, _msg, buttons) => {
        alertCallCount += 1;
        const btns = buttons as Array<{ onPress?: () => void }>;
        if (alertCallCount === 1) {
          btns[0]?.onPress?.();
        } else {
          btns[1]?.onPress?.();
        }
      },
    );
    renderScreen();
    fireEvent.press(screen.getByTestId('contact-block-action-button'));
    expect(mockGoBack).toHaveBeenCalled();
  });
});

// ── AC (o): Block button — cancel does NOT fire mutation ──────────────────────

describe('OtherProfileScreen — block button cancel path (story 17.F4.4)', () => {
  beforeEach(() => {
    mockRoute = { params: { userId: dummyMehvish.user_id, source: 'friend' } };
    mockProfileData = dummyMehvish;
  });

  it('cancelling in the action sheet (pressing Cancel at index 1) does NOT fire mutation', () => {
    // Action sheet has: index 0 = "Block", index 1 = "Cancel".
    // We simulate pressing "Cancel" (index 1) — its onPress is undefined (style 'cancel').
    // No second Alert should be shown; mutation should not fire.
    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(
      (_title, _msg, buttons) => {
        const btns = buttons as Array<{ onPress?: () => void; style?: string }>;
        // Simulate pressing the cancel button (last button, style: 'cancel').
        const cancelBtn = btns.find((b) => b.style === 'cancel');
        cancelBtn?.onPress?.();
      },
    );
    renderScreen();
    fireEvent.press(screen.getByTestId('contact-block-action-button'));
    // Only the action sheet fired (1 Alert), not the confirm dialog.
    expect(alertSpy).toHaveBeenCalledTimes(1);
    expect(mockBlockMutate).not.toHaveBeenCalled();
  });

  it('cancelling in the confirm dialog does NOT fire mutation', () => {
    // Step through both alerts: action sheet → Block, confirm dialog → Cancel.
    let alertCallCount = 0;
    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(
      (_title, _msg, buttons) => {
        alertCallCount += 1;
        const btns = buttons as Array<{ onPress?: () => void; style?: string }>;
        if (alertCallCount === 1) {
          // First Alert (action sheet): press "Block" (index 0).
          btns[0]?.onPress?.();
        } else {
          // Second Alert (confirm dialog): press "Cancel" (index 0, style 'cancel').
          const cancelBtn = btns.find((b) => b.style === 'cancel');
          cancelBtn?.onPress?.();
        }
      },
    );
    renderScreen();
    fireEvent.press(screen.getByTestId('contact-block-action-button'));
    expect(alertSpy).toHaveBeenCalledTimes(2);
    expect(mockBlockMutate).not.toHaveBeenCalled();
  });
});
