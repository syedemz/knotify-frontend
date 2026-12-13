/**
 * Screen-wiring tests for MyProfileScreen (story 12.5, 16.FR3, 17.F7.2).
 *
 * Story 17.F7.2: Edit tab now shows each editable section with a SectionPencil
 * in the top-right corner. Tapping a pencil opens a stub EditModal for that
 * section. Non-editable sections (HeroBlock, VerifiedProfileSection,
 * gallery section) have no pencil.
 *
 * (a) Preview tab (default) renders HeroBlock (self variant), AboutMe,
 *     MarriageIntentions, Faith, FuturePlans, Personality, Education,
 *     ProfessionalCareer, Parents, Address, VerifiedProfile;
 *     SiblingsSection NOT rendered (dummyprofile.siblings is empty);
 *     gallery section NOT rendered (dummyprofile.photos.length === 1);
 *     ContactActionsSection NOT rendered (viewer === 'self').
 * (b) Edit tab renders SectionPencil icons on editable sections only.
 * (c) top-right icon-only Share triggers Share.share.
 * (d) bottom row-link Share triggers Share.share.
 * (e) tapping the close X calls navigation.goBack.
 * (f) tapping a pencil opens the right modal.
 */

/* eslint-disable @typescript-eslint/no-explicit-any, @typescript-eslint/no-require-imports */

import React from 'react';
import { Share } from 'react-native';
import { render, screen, fireEvent } from '@testing-library/react-native';

// ── OwnProfileProvider mock ───────────────────────────────────────────────────
// MyProfileScreen reads the user's own profile via useOwnProfile().
// Mock it with the dummyprofile fixture so all sections render as before.

const mockOwnProfileFixture = require('../../../assets/dummyprofile.json');

jest.mock('@/state/ownProfile/OwnProfileProvider', () => ({
  useOwnProfile: () => ({
    profile: mockOwnProfileFixture,
    status: 'ready' as const,
    error: null,
    refresh: jest.fn(),
  }),
}));

// ── Blocks API mock ───────────────────────────────────────────────────────────
//
// ContactActionsSection (inside ProfileScrollView) now calls useBlockUserMutation
// unconditionally. Mock it so tests don't require a QueryClientProvider.
jest.mock('@/features/blocks/api', () => ({
  useBlockUserMutation: () => ({ mutate: jest.fn(), isPending: false }),
}));

// ── Profile API mock (story 17.F7.3) ─────────────────────────────────────────
//
// The 6 real edit modals (AboutMe, MarriageIntentions, FuturePlans, Personality,
// ProfessionalCareer, Address) now call useProfileQuery('me') and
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
//
// AccountSection (mounted on the Edit tab) calls useAuth().signOut(). Without
// a mock the hook throws because tests don't wrap the screen in AuthProvider.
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

// ── Native module mocks ───────────────────────────────────────────────────────

jest.mock('@/features/photos/api', () => ({
  useGalleryQuery: () => ({ data: [], refetch: jest.fn() }),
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

// ── Navigation mock ───────────────────────────────────────────────────────────

const mockGoBack = jest.fn();

jest.mock('@react-navigation/native', () => {
  const actual = jest.requireActual('@react-navigation/native') as Record<string, unknown>;
  return {
    ...actual,
    useNavigation: () => ({ goBack: mockGoBack }),
    useRoute: () => ({ params: {} }),
  };
});

/* eslint-enable @typescript-eslint/no-explicit-any, @typescript-eslint/no-require-imports */

import { ThemeProvider } from '@/theme';
import { MyProfileScreen } from '@/features/profile/screens/MyProfileScreen';

// ── Helper ────────────────────────────────────────────────────────────────────

function renderScreen(initialTab?: 'preview' | 'edit') {
  // Inject initialTab via the mocked useRoute.
  if (initialTab !== undefined) {
    (jest.requireMock('@react-navigation/native') as any).useRoute = () => ({
      params: { initialTab },
    });
  } else {
    (jest.requireMock('@react-navigation/native') as any).useRoute = () => ({
      params: {},
    });
  }

  return render(
    <ThemeProvider>
      <MyProfileScreen />
    </ThemeProvider>,
  );
}

// ── (a) Preview tab — sections present / absent ───────────────────────────────

describe('(a) Preview tab renders expected sections', () => {
  beforeEach(() => {
    renderScreen('preview');
  });

  it('HeroBlock (self variant) is in the tree', () => {
    expect(screen.getByTestId('hero-block')).toBeTruthy();
  });

  it('AboutMeSection is in the tree', () => {
    expect(screen.getByTestId('about-me-section')).toBeTruthy();
  });

  it('MarriageIntentionsSection is in the tree', () => {
    expect(screen.getByTestId('marriage-intentions-section')).toBeTruthy();
  });

  it('FaithSection is in the tree', () => {
    expect(screen.getByTestId('faith-section')).toBeTruthy();
  });

  it('FuturePlansSection is in the tree', () => {
    expect(screen.getByTestId('future-plans-section')).toBeTruthy();
  });

  it('PersonalitySection is in the tree', () => {
    expect(screen.getByTestId('personality-section')).toBeTruthy();
  });

  it('EducationSection is in the tree', () => {
    expect(screen.getByTestId('education-section')).toBeTruthy();
  });

  it('ProfessionalCareerSection is in the tree', () => {
    expect(screen.getByTestId('professional-career-section')).toBeTruthy();
  });

  it('ParentsSection is in the tree', () => {
    expect(screen.getByTestId('parents-section')).toBeTruthy();
  });

  it('AddressSection is in the tree', () => {
    expect(screen.getByTestId('address-section')).toBeTruthy();
  });

  it('VerifiedProfileSection is in the tree', () => {
    expect(screen.getByTestId('verified-profile-section')).toBeTruthy();
  });

  // SiblingsSection hides because dummyprofile.siblings is empty.
  it('SiblingsSection is NOT rendered (siblings is empty)', () => {
    expect(screen.queryByTestId('siblings-section')).toBeNull();
  });

  // gallery section hides because dummyprofile.photos.length === 1.
  it('gallery section is NOT rendered (no photos)', () => {
    expect(screen.queryByTestId('profile-gallery-section')).toBeNull();
  });

  // ContactActionsSection hides because viewer === 'self'.
  it('ContactActionsSection is NOT rendered (viewer === "self")', () => {
    expect(screen.queryByTestId('contact-actions-section')).toBeNull();
  });
});

// ── (b) Edit tab — pencil icons on editable sections (story 17.F7.2) ─────────
//
// The Edit tab now renders profile sections with SectionPencil icons.
// HeroBlock, VerifiedProfileSection, and gallery section do NOT get pencils.

describe('(b) Edit tab renders SectionPencil icons on editable sections only', () => {
  beforeEach(() => {
    renderScreen('edit');
  });

  it('renders the edit scroll container', () => {
    expect(screen.getByTestId('my-profile-edit-scroll')).toBeTruthy();
  });

  it('pencil-about-me is present', () => {
    expect(screen.getByTestId('pencil-about-me')).toBeTruthy();
  });

  it('pencil-marriage-intentions is present', () => {
    expect(screen.getByTestId('pencil-marriage-intentions')).toBeTruthy();
  });

  it('pencil-faith is present', () => {
    expect(screen.getByTestId('pencil-faith')).toBeTruthy();
  });

  it('pencil-future-plans is present', () => {
    expect(screen.getByTestId('pencil-future-plans')).toBeTruthy();
  });

  it('pencil-personality is present', () => {
    expect(screen.getByTestId('pencil-personality')).toBeTruthy();
  });

  it('pencil-education is present', () => {
    expect(screen.getByTestId('pencil-education')).toBeTruthy();
  });

  it('pencil-professional-career is present', () => {
    expect(screen.getByTestId('pencil-professional-career')).toBeTruthy();
  });

  it('pencil-parents is present', () => {
    expect(screen.getByTestId('pencil-parents')).toBeTruthy();
  });

  it('pencil-address is present', () => {
    expect(screen.getByTestId('pencil-address')).toBeTruthy();
  });

  // SiblingsSection returns null for dummyprofile (siblings empty) so its pencil
  // wrapper still exists in the tree but the section itself is hidden.
  it('pencil-siblings wrapper is present', () => {
    expect(screen.getByTestId('pencil-siblings')).toBeTruthy();
  });

  it('no pencil is rendered for HeroBlock (non-editable)', () => {
    expect(screen.queryByTestId('pencil-hero-block')).toBeNull();
  });

  it('no pencil is rendered for VerifiedProfileSection (non-editable)', () => {
    expect(screen.queryByTestId('pencil-verified-profile')).toBeNull();
  });

  it('no pencil is rendered for gallery section (non-editable, gallery deferred)', () => {
    expect(screen.queryByTestId('pencil-profile-gallery')).toBeNull();
  });

  it('does NOT render the old "Coming soon" EmptyState', () => {
    expect(screen.queryByTestId('my-profile-edit-empty-state')).toBeNull();
  });
});

// ── (f) Pencil tap opens the correct modal ─────────────────────────────────────

describe('(f) pencil tap opens the correct stub modal', () => {
  it('tapping pencil-about-me renders the edit-modal-sheet', () => {
    renderScreen('edit');
    fireEvent.press(screen.getByTestId('pencil-about-me'));
    expect(screen.getByTestId('edit-modal-sheet')).toBeTruthy();
  });

  it('tapping pencil-faith renders the edit-modal-sheet', () => {
    renderScreen('edit');
    fireEvent.press(screen.getByTestId('pencil-faith'));
    expect(screen.getByTestId('edit-modal-sheet')).toBeTruthy();
  });

  it('tapping pencil-education renders the edit-modal-sheet', () => {
    renderScreen('edit');
    fireEvent.press(screen.getByTestId('pencil-education'));
    expect(screen.getByTestId('edit-modal-sheet')).toBeTruthy();
  });

  it('tapping pencil-about-me and then Cancel closes the modal', () => {
    renderScreen('edit');
    fireEvent.press(screen.getByTestId('pencil-about-me'));
    expect(screen.getByTestId('edit-modal-sheet')).toBeTruthy();
    fireEvent.press(screen.getByTestId('edit-modal-cancel'));
    expect(screen.queryByTestId('edit-modal-sheet')).toBeNull();
  });
});

// ── (c) Top-right icon-only Share triggers Share.share ────────────────────────

describe('(c) icon-only Share triggers Share.share', () => {
  let shareSpy: jest.SpyInstance;

  beforeEach(() => {
    shareSpy = jest
      .spyOn(Share, 'share')
      .mockResolvedValue({ action: Share.sharedAction });
  });

  afterEach(() => {
    shareSpy.mockRestore();
  });

  it('pressing the header icon-only Share calls Share.share', () => {
    renderScreen('preview');
    const shareIcon = screen.getByTestId('my-profile-share-icon');
    fireEvent.press(shareIcon);
    expect(shareSpy).toHaveBeenCalledTimes(1);
  });
});

// ── (d) Bottom row-link Share triggers Share.share ────────────────────────────

describe('(d) row-link Share triggers Share.share', () => {
  let shareSpy: jest.SpyInstance;

  beforeEach(() => {
    shareSpy = jest
      .spyOn(Share, 'share')
      .mockResolvedValue({ action: Share.sharedAction });
  });

  afterEach(() => {
    shareSpy.mockRestore();
  });

  it('pressing the bottom row-link Share calls Share.share', () => {
    renderScreen('preview');
    const shareRowLink = screen.getByTestId('my-profile-share-row-link');
    fireEvent.press(shareRowLink);
    expect(shareSpy).toHaveBeenCalledTimes(1);
  });
});

// ── (e) Close X calls navigation.goBack ───────────────────────────────────────

describe('(e) close X calls navigation.goBack', () => {
  beforeEach(() => {
    mockGoBack.mockClear();
  });

  it('pressing the close button calls goBack', () => {
    renderScreen('preview');
    const closeBtn = screen.getByTestId('my-profile-close-button');
    fireEvent.press(closeBtn);
    expect(mockGoBack).toHaveBeenCalledTimes(1);
  });
});
