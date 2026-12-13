/**
 * Shared fixtures for the "one test per picture case" surface tests of story
 * 18.F2.3: avatar, blurred, clear and default.
 *
 * Usage in a test file:
 *
 * ```tsx
 * jest.mock('expo-image', () => require('../../test-utils/photoCases').expoImageMock());
 * ```
 *
 * The mocked `expo-image` records every source it is asked to draw;
 * {@link expectPhotoDrawn} then checks what the surface actually showed.
 */
import React from 'react';

import { resolveGenderPlaceholder, type Sex } from '@/assets/dummyPhotoRegistry';
import { avatarSource } from '@/config/avatars';
import type { DisplayPhoto, PhotoSize } from '@/types/api/DisplayPhoto';

export type PhotoCaseName = 'avatar' | 'blurred' | 'clear' | 'default';

export const PHOTO_CASE_NAMES: readonly PhotoCaseName[] = ['avatar', 'blurred', 'clear', 'default'];

export const PHOTO_CASES: Readonly<Record<PhotoCaseName, DisplayPhoto>> = {
  avatar: { kind: 'avatar', avatar_key: 'female3' },
  blurred: {
    kind: 'photo',
    photo_id: 'photo-blur',
    blurred: true,
    urls: { thumb: 'https://cdn/blur_thumb?sig=1', card: 'https://cdn/blur_card?sig=1' },
    expires_at: '2026-12-13T14:45:00Z',
  },
  clear: {
    kind: 'photo',
    photo_id: 'photo-clear',
    blurred: false,
    urls: {
      thumb: 'https://cdn/clear_thumb?sig=1',
      card: 'https://cdn/clear_card?sig=1',
      full: 'https://cdn/clear_full?sig=1',
    },
    expires_at: '2026-12-13T14:45:00Z',
  },
  default: { kind: 'default' },
};

interface RenderedImage {
  readonly source: unknown;
}

const renderedImages: RenderedImage[] = [];

/** Forget what the mocked `expo-image` has drawn so far. Call in `beforeEach`. */
export function resetRenderedImages(): void {
  renderedImages.length = 0;
}

/** Factory for `jest.mock('expo-image', ...)`: records each drawn source. */
export function expoImageMock(): { Image: (props: RenderedImage) => React.JSX.Element } {
  const { View } = require('react-native') as typeof import('react-native');
  return {
    Image: (props: RenderedImage) => {
      renderedImages.push(props);
      return <View testID="expo-image" />;
    },
  };
}

function cacheKeyOf(source: unknown): string | undefined {
  return typeof source === 'object' && source !== null
    ? (source as { cacheKey?: string }).cacheKey
    : undefined;
}

/**
 * Asserts the surface drew the picture for `name`:
 * - `clear`: the clear file of the photo, at one of `sizes`;
 * - `blurred`: the blurred file only, never a clear one;
 * - `avatar`: the bundled avatar `female3`;
 * - `default`: the bundled default picture for `sex`.
 */
export function expectPhotoDrawn(
  name: PhotoCaseName,
  options: { sex?: Sex; sizes?: readonly PhotoSize[] } = {},
): void {
  const { sex = 'Female', sizes = ['thumb', 'card', 'full'] } = options;
  const sources = renderedImages.map((image) => image.source);
  const keys = sources.map(cacheKeyOf).filter((key): key is string => key !== undefined);

  switch (name) {
    case 'clear':
      expect(keys.some((key) => sizes.some((size) => key === `photo-clear:clear:${size}`))).toBe(true);
      expect(keys.some((key) => key.includes(':blur:'))).toBe(false);
      break;
    case 'blurred':
      expect(keys.some((key) => key.startsWith('photo-blur:blur:'))).toBe(true);
      expect(keys.some((key) => key.includes(':clear:'))).toBe(false);
      break;
    case 'avatar':
      expect(sources).toContain(avatarSource('female3'));
      break;
    case 'default':
      expect(sources).toContain(resolveGenderPlaceholder(sex));
      expect(keys).toHaveLength(0);
      break;
  }
}
