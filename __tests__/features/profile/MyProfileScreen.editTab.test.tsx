/**
 * Edit-tab wiring tests for MyProfileScreen (story 17.F7.2).
 *
 * Story 17.F7.2: The Edit tab now renders profile sections with SectionPencil
 * icons. The old "Coming soon" EmptyState and DevTriggersPanel are gone.
 *
 * AC coverage:
 * (a) Edit tab renders without crashing.
 * (b) Edit tab shows the edit scroll container (testID my-profile-edit-scroll).
 * (c) DevTriggersPanel is NOT rendered (removed in 16.FR3).
 * (d) IncomingRequestModal is NOT mounted (removed in 16.FR3).
 * (e) RequestAcceptedModal is NOT mounted (removed in 16.FR3).
 * (f) Tab switch to Preview hides the edit scroll.
 * (g) OtherProfileScreen does NOT get SectionPencil icons — verified here by
 *     confirming pencils are only on MyProfileScreen's edit view, not preview.
 */

/* eslint-disable @typescript-eslint/no-explicit-any, @typescript-eslint/no-require-imports */

import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react-native';
import { ThemeProvider } from '@/theme';
import { MyProfileScreen } from '@/features/profile/screens/MyProfileScreen';

// ── Native module mocks ────────────────────────────────────────────────────────

const mockOwnGallery: { data: unknown[] } = { data: [] };
jest.mock('@/features/photos/api', () => ({
  useGalleryQuery: () => ({ data: mockOwnGallery.data, refetch: jest.fn() }),
}));
jest.mock('@/features/photos/components/GallerySection', () => ({
  GallerySection: () => null,
}));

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

// ── Navigation mock ────────────────────────────────────────────────────────────

const mockGoBack = jest.fn();
const mockNavigate = jest.fn();

jest.mock('@react-navigation/native', () => {
  const actual = jest.requireActual('@react-navigation/native') as Record<string, unknown>;
  return {
    ...actual,
    useNavigation: () => ({ goBack: mockGoBack, navigate: mockNavigate }),
    useRoute: () => ({ params: { initialTab: 'edit' } }),
  };
});

// ── OwnProfileProvider mock ───────────────────────────────────────────────────

jest.mock('@/state/ownProfile/OwnProfileProvider', () => {
  const mockOwnProfile = require('../../../assets/dummyprofile.json');
  return {
    useOwnProfile: () => ({
      profile: mockOwnProfile,
      status: 'ready' as const,
      error: null,
      refresh: jest.fn(),
    }),
  };
});

// ── Blocks API mock ───────────────────────────────────────────────────────────
//
// ContactActionsSection (inside ProfileScrollView) now calls useBlockUserMutation
// unconditionally. Mock it so tests don't require a QueryClientProvider.
jest.mock('@/features/blocks/api', () => ({
  useBlockUserMutation: () => ({ mutate: jest.fn(), isPending: false }),
}));

// ── Profile API mock (story 17.F7.3) ─────────────────────────────────────────
//
// The 6 real edit modals now call useProfileQuery('me') and
// useUpdateProfileMutation. Mock them so tests don't need a QueryClientProvider.
const mockOwnProfileData = require('../../../assets/dummyprofile.json');
jest.mock('@/features/profile/api', () => ({
  useProfileQuery: () => ({ data: mockOwnProfileData, isLoading: false, isError: false }),
  useUpdateProfileMutation: () => ({
    mutateAsync: jest.fn().mockResolvedValue(undefined),
    isPending: false,
  }),
  OWN_PROFILE_QUERY_KEY: ['profile', 'me'],
  profileQueryKey: (userId: string) => ['profile', userId],
}));

// ── AuthProvider mock ─────────────────────────────────────────────────────────

jest.mock('@/state/auth/AuthProvider', () => ({
  useAuth: () => ({
    status: 'authenticated' as const,
    session: null,
    profileComplete: true,
    signIn: jest.fn(),
    signOut: jest.fn().mockResolvedValue(undefined),
    refresh: jest.fn(),
  }),
}));

/* eslint-enable @typescript-eslint/no-explicit-any, @typescript-eslint/no-require-imports */

// ── Render helper ──────────────────────────────────────────────────────────────

function renderScreen() {
  return render(
    <ThemeProvider>
      <MyProfileScreen />
    </ThemeProvider>,
  );
}

// ── Setup ──────────────────────────────────────────────────────────────────────

beforeEach(() => {
  mockGoBack.mockClear();
  mockNavigate.mockClear();
});

// ── (a) Edit tab renders without crashing ─────────────────────────────────────

describe('(a) Edit tab renders without crashing', () => {
  it('renders the screen testID', () => {
    renderScreen();
    expect(screen.getByTestId('my-profile-screen')).toBeTruthy();
  });

  it('renders the edit scroll container', () => {
    renderScreen();
    expect(screen.getByTestId('my-profile-edit-scroll')).toBeTruthy();
  });

  it('given own photos, then the Edit tab has no read-only photo grid (only the upload section)', () => {
    mockOwnGallery.data = [
      {
        photo_id: 'p1',
        is_main: true,
        urls: { thumb: 'https://cdn/p1_thumb', card: 'https://cdn/p1_card', full: 'https://cdn/p1_full' },
        expires_at: '2026-12-20T12:00:00Z',
      },
    ];
    try {
      renderScreen();
      expect(screen.queryByTestId('profile-gallery-section')).toBeNull();
    } finally {
      mockOwnGallery.data = [];
    }
  });
});

// ── (b) Edit tab shows SectionPencil icons (story 17.F7.2) ───────────────────

describe('(b) Edit tab shows SectionPencil icons on editable sections', () => {
  it('renders pencil-about-me', () => {
    renderScreen();
    expect(screen.getByTestId('pencil-about-me')).toBeTruthy();
  });

  it('renders pencil-marriage-intentions', () => {
    renderScreen();
    expect(screen.getByTestId('pencil-marriage-intentions')).toBeTruthy();
  });

  it('does NOT render old "Coming soon" EmptyState (removed in 17.F7.2)', () => {
    renderScreen();
    expect(screen.queryByTestId('my-profile-edit-empty-state')).toBeNull();
  });
});

// ── (c) DevTriggersPanel is NOT rendered ──────────────────────────────────────

describe('(c) DevTriggersPanel is NOT rendered on the Edit tab', () => {
  it('does not render dev-triggers-panel', () => {
    renderScreen();
    expect(screen.queryByTestId('dev-triggers-panel')).toBeNull();
  });
});

// ── (d) IncomingRequestModal is NOT in the tree ───────────────────────────────

describe('(d) IncomingRequestModal is NOT mounted in MyProfileScreen', () => {
  it('does not render incoming-request-modal', () => {
    renderScreen();
    expect(screen.queryByTestId('incoming-request-modal')).toBeNull();
  });
});

// ── (e) RequestAcceptedModal is NOT in the tree ───────────────────────────────

describe('(e) RequestAcceptedModal is NOT mounted in MyProfileScreen', () => {
  it('does not render request-accepted-modal', () => {
    renderScreen();
    expect(screen.queryByTestId('request-accepted-modal')).toBeNull();
  });
});

// ── (f) Tab switch still works ────────────────────────────────────────────────

describe('(f) tab switching', () => {
  it('switching to Preview tab hides the edit scroll', () => {
    renderScreen();
    expect(screen.getByTestId('my-profile-edit-scroll')).toBeTruthy();
    fireEvent.press(screen.getByTestId('my-profile-tab-preview'));
    expect(screen.queryByTestId('my-profile-edit-scroll')).toBeNull();
    expect(screen.getByTestId('my-profile-preview-scroll')).toBeTruthy();
  });
});

// ── (g) Preview tab has NO pencil icons ───────────────────────────────────────

describe('(g) Preview tab does not render pencil icons', () => {
  it('switching to Preview removes pencil icons from the tree', () => {
    renderScreen();
    fireEvent.press(screen.getByTestId('my-profile-tab-preview'));
    expect(screen.queryByTestId('pencil-about-me')).toBeNull();
  });
});
