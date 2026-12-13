import {
  heroPhotoSize,
  ownDisplayPhoto,
  ownPhotosBlurredForOthers,
  photoCacheKey,
  pickPhotoFile,
} from '@/Helper/photoSource';
import type { PhotoDisplayPhoto } from '@/types/api/DisplayPhoto';

const CLEAR: PhotoDisplayPhoto = {
  kind: 'photo',
  photo_id: 'p1',
  blurred: false,
  urls: { thumb: 'u-thumb', card: 'u-card', full: 'u-full' },
  expires_at: '2026-12-13T14:45:00Z',
};
const BLURRED: PhotoDisplayPhoto = {
  ...CLEAR,
  blurred: true,
  urls: { thumb: 'b-thumb', card: 'b-card' },
};

describe('photoCacheKey', () => {
  it('given the same photo, when blurred and clear, then the keys differ', () => {
    expect(photoCacheKey('p1', true, 'card')).not.toBe(photoCacheKey('p1', false, 'card'));
  });

  it('given the same photo, when sizes differ, then the keys differ', () => {
    expect(photoCacheKey('p1', false, 'thumb')).not.toBe(photoCacheKey('p1', false, 'card'));
  });

  it('given a renewed URL, then the key is unchanged because it never includes the URL', () => {
    expect(photoCacheKey(CLEAR.photo_id, CLEAR.blurred, 'card')).toBe('p1:clear:card');
  });
});

describe('pickPhotoFile', () => {
  it.each([
    ['thumb', 'u-thumb'],
    ['card', 'u-card'],
    ['full', 'u-full'],
  ] as const)('given a clear photo, when size is %s, then the %s file is used', (size, uri) => {
    expect(pickPhotoFile(CLEAR, size)).toEqual({ size, uri });
  });

  it('given a blurred photo, when full is asked, then it falls back to card', () => {
    expect(pickPhotoFile(BLURRED, 'full')).toEqual({ size: 'card', uri: 'b-card' });
  });
});

describe('heroPhotoSize', () => {
  it('given a clear photo, then full is asked', () => {
    expect(heroPhotoSize(CLEAR)).toBe('full');
  });

  it.each([
    ['blurred photo', BLURRED],
    ['avatar', { kind: 'avatar', avatar_key: 'male1' }],
    ['default', { kind: 'default' }],
  ] as const)('given a %s, then card is asked', (_label, photo) => {
    expect(heroPhotoSize(photo)).toBe('card');
  });
});

describe('ownDisplayPhoto', () => {
  it('given no profile yet, then the default picture is returned', () => {
    expect(ownDisplayPhoto(null)).toEqual({ kind: 'default' });
  });

  it('given a profile with a clear photo and no avatar in use, then the photo is returned', () => {
    expect(
      ownDisplayPhoto({ display_photo: CLEAR, avatar_active: false, avatar_key: 'male1' }),
    ).toBe(CLEAR);
  });

  it('given the avatar is active, then the avatar replaces the clear photo', () => {
    expect(
      ownDisplayPhoto({ display_photo: CLEAR, avatar_active: true, avatar_key: 'male1' }),
    ).toEqual({ kind: 'avatar', avatar_key: 'male1' });
  });

  it('given the avatar is flagged active but no key is stored, then the photo is kept', () => {
    expect(ownDisplayPhoto({ display_photo: CLEAR, avatar_active: true, avatar_key: null })).toBe(CLEAR);
  });
});

describe('pickPhotoFile with a blurred photo that carries a full file', () => {
  it('given a blurred photo with a full URL, when full is wanted, then the card file is used', () => {
    const odd: PhotoDisplayPhoto = { ...BLURRED, urls: { thumb: 'b-thumb', card: 'b-card', full: 'u-full' } };
    expect(pickPhotoFile(odd, 'full')).toEqual({ size: 'card', uri: 'b-card' });
  });
});

describe('ownPhotosBlurredForOthers', () => {
  it('given a photo and the public setting off, then others see it blurred', () => {
    expect(ownPhotosBlurredForOthers({ display_photo: CLEAR, public_photos_visible: false })).toBe(true);
  });

  it('given a photo and the public setting on, then the badge is off', () => {
    expect(ownPhotosBlurredForOthers({ display_photo: CLEAR, public_photos_visible: true })).toBe(false);
  });

  it('given the avatar is active, then the badge is off', () => {
    expect(
      ownPhotosBlurredForOthers({
        display_photo: CLEAR,
        public_photos_visible: false,
        avatar_active: true,
        avatar_key: 'female4',
      }),
    ).toBe(false);
  });

  it('given no photo, then the badge is off', () => {
    expect(ownPhotosBlurredForOthers({ display_photo: { kind: 'default' }, public_photos_visible: false })).toBe(false);
  });
});
