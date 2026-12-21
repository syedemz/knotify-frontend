/**
 * Decision table of the photo-visibility requirements (story 18.F2.7).
 *
 * One test per row of "Result for every visibility case"
 * (`knotify-backend/docs/architecture/api-phase-16.md`, which follows the
 * table at the end of `questions/Final-Large-Phase.txt`). The server decides
 * `display_photo` and `gallery`; these tests check the profile screens draw
 * exactly that, on the surface each row belongs to:
 *
 * - PUBLIC rows (1-4): the deck and the profile opened from a request. Hero
 *   only, never a gallery, even if the response carried one.
 * - FRIEND rows (1-8): the friend's profile. Gallery only if the response has it.
 * - SELF rows (9-10): the own preview, always the clear photo.
 */

/* eslint-disable @typescript-eslint/no-explicit-any, @typescript-eslint/no-require-imports */
jest.mock('react-native-safe-area-context', () => {
  const RN = require('react-native') as typeof import('react-native');
  const Rct = require('react') as typeof import('react');
  const INSETS = { top: 0, right: 0, bottom: 0, left: 0 };
  const ctx = Rct.createContext(INSETS);
  return {
    SafeAreaProvider: (props: any) => Rct.createElement(ctx.Provider, { value: INSETS }, Rct.createElement(RN.View, null, props.children)),
    SafeAreaConsumer: (props: any) => props.children(INSETS),
    SafeAreaView: (props: any) => Rct.createElement(RN.View, null, props.children),
    SafeAreaInsetsContext: ctx,
    useSafeAreaInsets: () => INSETS,
    useSafeAreaFrame: () => ({ x: 0, y: 0, width: 375, height: 812 }),
    initialWindowMetrics: { insets: INSETS, frame: { x: 0, y: 0, width: 375, height: 812 } },
  };
});
jest.mock('react-native-reanimated', () => {
  const m = require('react-native-reanimated/mock');
  m.default.call = jest.fn();
  return m;
});
jest.mock('@react-navigation/native', () => ({ useNavigation: () => ({ goBack: jest.fn() }) }));
jest.mock('@/features/blocks/api', () => ({
  useBlockUserMutation: () => ({ mutate: jest.fn(), isPending: false }),
}));
const mockLoaded: string[] = [];
jest.mock('expo-image', () => {
  const { View } = require('react-native');
  return {
    Image: (props: { source: unknown; accessibilityLabel?: string }) => {
      const source = props.source as { uri?: string } | number;
      if (typeof source === 'object' && source !== null && source.uri !== undefined) {
        mockLoaded.push(source.uri);
      }
      return <View testID="expo-image" />;
    },
  };
});
/* eslint-enable @typescript-eslint/no-explicit-any, @typescript-eslint/no-require-imports */

import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';

import { ThemeProvider } from '@/theme/ThemeProvider';
import { ProfileScrollView } from '@/features/profile-sections';
import { CandidateHero } from '@/features/landing/components/CandidateHero';
import type { CandidateHeroProfile } from '@/features/landing/components/CandidateHero';
import { ownPhotoToDisplayPhoto } from '@/Helper/photoSource';
import type { DisplayPhoto, GalleryEntry, OwnGalleryPhoto } from '@/types/api/DisplayPhoto';
import { buildProfile, type TestProfile } from './_harness';

const EXPIRES = '2026-12-13T14:45:00Z';

function blurredMain(): DisplayPhoto {
  return {
    kind: 'photo',
    photo_id: 'main',
    blurred: true,
    urls: { thumb: 'https://cdn/blur_thumb', card: 'https://cdn/blur_card' },
    expires_at: EXPIRES,
  };
}
function clearMain(): DisplayPhoto {
  return {
    kind: 'photo',
    photo_id: 'main',
    blurred: false,
    urls: { thumb: 'https://cdn/clear_thumb', card: 'https://cdn/clear_card', full: 'https://cdn/clear_full' },
    expires_at: EXPIRES,
  };
}
const AVATAR: DisplayPhoto = { kind: 'avatar', avatar_key: 'female4' };
const DEFAULT: DisplayPhoto = { kind: 'default' };

function galleryEntry(id: string, isMain: boolean): GalleryEntry {
  return {
    kind: 'photo',
    photo_id: id,
    blurred: false,
    is_main: isMain,
    urls: { thumb: `https://cdn/${id}_thumb`, card: `https://cdn/${id}_card`, full: `https://cdn/${id}_full` },
    expires_at: EXPIRES,
  };
}
const GALLERY: readonly GalleryEntry[] = [galleryEntry('g1', true), galleryEntry('g2', false), galleryEntry('g3', false)];

type Surface = 'friend' | 'request' | 'deck';

function renderProfile(surface: Surface, displayPhoto: DisplayPhoto, gallery?: readonly GalleryEntry[]) {
  mockLoaded.length = 0;
  const profile = {
    ...buildProfile({ first_name: 'Aisha', sex: 'Female', display_photo: displayPhoto }),
    gallery,
  } as unknown as TestProfile;
  return render(
    <ThemeProvider>
      <CandidateHero profile={profile as unknown as CandidateHeroProfile} />
      <ProfileScrollView profile={profile} viewer="other" source={surface} />
    </ThemeProvider>,
  );
}

function galleryIsShown(): boolean {
  return screen.queryByTestId('profile-gallery-section') !== null;
}
function heroUris(): string[] {
  // The hero is the only picture loaded before the gallery tiles (thumb/card of g*).
  return mockLoaded.filter((uri) => !uri.includes('/g'));
}

describe('visibility decision table, hero and gallery per row', () => {
  it('row 1: avatar active, friend -> avatar in the hero, no gallery, no file loaded', () => {
    renderProfile('friend', AVATAR);
    expect(mockLoaded).toHaveLength(0);
    expect(galleryIsShown()).toBe(false);
  });

  it('row 1: avatar active, deck -> avatar in the hero, no gallery', () => {
    renderProfile('deck', AVATAR);
    expect(mockLoaded).toHaveLength(0);
    expect(galleryIsShown()).toBe(false);
  });

  it('row 2: no photo and no avatar, friend -> default picture, no gallery', () => {
    renderProfile('friend', DEFAULT);
    expect(mockLoaded).toHaveLength(0);
    expect(galleryIsShown()).toBe(false);
  });

  it('row 2: no photo and no avatar, request -> default picture, no gallery', () => {
    renderProfile('request', DEFAULT);
    expect(mockLoaded).toHaveLength(0);
    expect(galleryIsShown()).toBe(false);
  });

  it('row 3: public toggle off, request -> blurred card only, never the full file, no gallery', () => {
    renderProfile('request', blurredMain());
    expect(heroUris()).toEqual(['https://cdn/blur_card']);
    expect(galleryIsShown()).toBe(false);
  });

  it('row 3: public toggle off, deck -> blurred card only, no gallery', () => {
    renderProfile('deck', blurredMain());
    expect(heroUris()).toEqual(['https://cdn/blur_card']);
    expect(galleryIsShown()).toBe(false);
  });

  it('row 4: public toggle on, request -> clear hero, no gallery', () => {
    renderProfile('request', clearMain());
    expect(heroUris()).toEqual(['https://cdn/clear_full']);
    expect(galleryIsShown()).toBe(false);
  });

  it('row 4: public toggle on, deck -> clear hero, no gallery', () => {
    renderProfile('deck', clearMain());
    expect(heroUris()).toEqual(['https://cdn/clear_full']);
    expect(galleryIsShown()).toBe(false);
  });

  it('row 5: friend, everything off -> blurred hero, no gallery section', () => {
    renderProfile('friend', blurredMain());
    expect(heroUris()).toEqual(['https://cdn/blur_card']);
    expect(galleryIsShown()).toBe(false);
  });

  it('row 6: friends toggle on -> clear hero and the gallery', () => {
    renderProfile('friend', clearMain(), GALLERY);
    expect(heroUris()).toEqual(['https://cdn/clear_full']);
    expect(galleryIsShown()).toBe(true);
    expect(screen.getAllByTestId(/^profile-gallery-tile-/)).toHaveLength(3);
  });

  it('row 7: grant to this friend -> clear hero and the gallery', () => {
    renderProfile('friend', clearMain(), GALLERY);
    expect(heroUris()).toEqual(['https://cdn/clear_full']);
    expect(galleryIsShown()).toBe(true);
  });

  it('row 8: public toggle on, viewed as friend -> clear hero and the gallery', () => {
    renderProfile('friend', clearMain(), GALLERY);
    expect(heroUris()).toEqual(['https://cdn/clear_full']);
    expect(galleryIsShown()).toBe(true);
  });

  it('given a gallery in a request-source response, when rendered, then no gallery is shown (hero only)', () => {
    renderProfile('request', clearMain(), GALLERY);
    expect(heroUris()).toEqual(['https://cdn/clear_full']);
    expect(galleryIsShown()).toBe(false);
  });

  it('given a gallery in a deck-source response, when rendered, then no gallery is shown', () => {
    renderProfile('deck', clearMain(), GALLERY);
    expect(galleryIsShown()).toBe(false);
  });

  it('given a friend response with an empty gallery, when rendered, then no gallery section', () => {
    renderProfile('friend', clearMain(), []);
    expect(galleryIsShown()).toBe(false);
  });
});

describe('visibility decision table, own preview (rows 9 and 10)', () => {
  const OWN: OwnGalleryPhoto[] = [
    { photoId: 'main', isMain: true, createdAt: 'x', urls: { thumb: 'https://cdn/own_main_thumb', card: 'https://cdn/own_main_card', full: 'https://cdn/own_main_full' } },
    { photoId: 'g2', isMain: false, createdAt: 'x', urls: { thumb: 'https://cdn/g2_thumb', card: 'https://cdn/g2_card', full: 'https://cdn/g2_full' } },
  ];

  function renderOwn(overrides: Parameters<typeof buildProfile>[0], gallery: readonly OwnGalleryPhoto[], blurredForOthers = false) {
    mockLoaded.length = 0;
    const profile = buildProfile({ first_name: 'Aisha', sex: 'Female', ...overrides });
    return render(
      <ThemeProvider>
        <ProfileScrollView
          profile={profile}
          viewer="self"
          ownGallery={gallery.map(ownPhotoToDisplayPhoto)}
          blurredForOthers={blurredForOthers}
        />
      </ThemeProvider>,
    );
  }

  it('row 9: own photo (even with the avatar active) -> clear hero and the own gallery', () => {
    renderOwn({ display_photo: { ...(clearMain() as object), urls: OWN[0]!.urls } as DisplayPhoto }, OWN);
    expect(heroUris()).toContain('https://cdn/own_main_full');
    expect(galleryIsShown()).toBe(true);
    expect(screen.getAllByTestId(/^profile-gallery-tile-/)).toHaveLength(2);
  });

  it('row 10: no photo, avatar active -> avatar and no gallery', () => {
    renderOwn({ display_photo: DEFAULT, avatar_active: true, avatar_key: 'female4' }, []);
    expect(mockLoaded).toHaveLength(0);
    expect(galleryIsShown()).toBe(false);
  });

  it('given photos that others see blurred, when the own preview renders, then the badge shows', () => {
    renderOwn({ display_photo: clearMain() }, OWN, true);
    expect(screen.getByTestId('hero-blurred-badge')).toBeTruthy();
    expect(screen.getByText('Others see this blurred')).toBeTruthy();
  });

  it('given photos that others see clear, when the own preview renders, then there is no badge', () => {
    renderOwn({ display_photo: clearMain() }, OWN, false);
    expect(screen.queryByTestId('hero-blurred-badge')).toBeNull();
  });
});

describe('full-screen gallery viewer', () => {
  it('given a friend gallery, when a picture is tapped, then the viewer opens on it and loads full files', () => {
    renderProfile('friend', clearMain(), GALLERY);
    mockLoaded.length = 0;
    fireEvent.press(screen.getByTestId('profile-gallery-tile-1'));
    expect(screen.getByTestId('photo-viewer-counter')).toBeTruthy();
    expect(screen.getByText('2 / 3')).toBeTruthy();
    expect(mockLoaded).toContain('https://cdn/g2_full');
  });

  it('given the viewer is open, when the close button is pressed, then the viewer closes', () => {
    renderProfile('friend', clearMain(), GALLERY);
    fireEvent.press(screen.getByTestId('profile-gallery-tile-0'));
    fireEvent.press(screen.getByTestId('photo-viewer-close'));
    expect(screen.queryByTestId('photo-viewer-list')).toBeNull();
  });

  it('given a blurred picture in the gallery, when opened full screen, then its full file is never requested', () => {
    const blurredEntry = {
      ...galleryEntry('b1', true),
      blurred: true,
      urls: { thumb: 'https://cdn/b1_blur_thumb', card: 'https://cdn/b1_blur_card', full: 'https://cdn/b1_SHOULD_NOT_LOAD' },
    } as GalleryEntry;
    renderProfile('friend', clearMain(), [blurredEntry]);
    fireEvent.press(screen.getByTestId('profile-gallery-tile-0'));
    expect(mockLoaded.some((uri) => uri.includes('SHOULD_NOT_LOAD'))).toBe(false);
    expect(mockLoaded).toContain('https://cdn/b1_blur_card');
  });
});

// ── Full-width 2nd / 3rd pictures and the Photos section placement ───────────
// Owner request 2026-12-20: 2nd picture after Future plans, 3rd after Parents,
// the Photos grid after Siblings; all only when the viewer has a gallery.

function renderWithSections(surface: Surface, gallery?: readonly GalleryEntry[]) {
  mockLoaded.length = 0;
  const profile = {
    ...buildProfile({
      first_name: 'Aisha',
      sex: 'Female',
      display_photo: clearMain(),
      move_abroad: false,
      fathers_name: 'Ali',
      siblings: [{ name: 'Zara', sibling_age: 24, marital_status: null, gender: null, profession: null }],
    } as unknown as Partial<TestProfile>),
    gallery,
  } as unknown as TestProfile;
  return render(
    <ThemeProvider>
      <ProfileScrollView profile={profile} viewer="other" source={surface} />
    </ThemeProvider>,
  );
}

/** testIDs of the given elements, in the order they appear on screen. */
function orderOf(ids: readonly string[]): string[] {
  return screen.UNSAFE_root
    .findAll((node) => typeof node.props.testID === 'string' && ids.includes(node.props.testID) && typeof node.type !== 'string')
    .map((node) => node.props.testID as string)
    .filter((id, i, all) => all.indexOf(id) === i);
}

describe('full-width pictures between sections', () => {
  it('given a friend gallery of 3, then the 2nd picture follows Future plans, the 3rd follows Parents and the grid follows Siblings', () => {
    renderWithSections('friend', GALLERY);

    expect(
      orderOf([
        'future-plans-section',
        'profile-inline-photo-1',
        'parents-section',
        'profile-inline-photo-2',
        'siblings-section',
        'profile-gallery-section',
      ]),
    ).toEqual([
      'future-plans-section',
      'profile-inline-photo-1',
      'parents-section',
      'profile-inline-photo-2',
      'siblings-section',
      'profile-gallery-section',
    ]);
    expect(mockLoaded).toEqual(expect.arrayContaining(['https://cdn/g2_full', 'https://cdn/g3_full']));
  });

  it('given a friend gallery of 2, then only the 2nd picture is shown full width', () => {
    renderWithSections('friend', GALLERY.slice(0, 2));
    expect(screen.getByTestId('profile-inline-photo-1')).toBeTruthy();
    expect(screen.queryByTestId('profile-inline-photo-2')).toBeNull();
  });

  it('given a friend response without a gallery (photos not shared), then no full-width pictures and no Photos section', () => {
    renderWithSections('friend', undefined);
    expect(screen.queryByTestId('profile-inline-photo-1')).toBeNull();
    expect(screen.queryByTestId('profile-inline-photo-2')).toBeNull();
    expect(galleryIsShown()).toBe(false);
  });

  it('given a request-source response that carries a gallery, then no full-width pictures are shown', () => {
    renderWithSections('request', GALLERY);
    expect(screen.queryByTestId('profile-inline-photo-1')).toBeNull();
    expect(screen.queryByTestId('profile-inline-photo-2')).toBeNull();
  });

  it('given a full-width picture, when tapped, then the viewer opens on that picture', () => {
    renderWithSections('friend', GALLERY);
    fireEvent.press(screen.getByTestId('profile-inline-photo-2'));
    expect(screen.getByText('3 / 3')).toBeTruthy();
  });

  it('given the Photos section, then its title matches the other sections', () => {
    renderWithSections('friend', GALLERY);
    expect(screen.getByText('📷 Photos')).toBeTruthy();
  });
});
