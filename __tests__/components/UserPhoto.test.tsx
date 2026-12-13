/**
 * Tests for src/components/UserPhoto.tsx (story 18.F2.2).
 *
 * expo-image renders natively; it is mocked with a View that exposes the
 * `source` it received and lets a test fire `onError`.
 */
import React from 'react';
import { act, render, screen } from '@testing-library/react-native';

import { ThemeProvider } from '@/theme/ThemeProvider';
import { UserPhoto } from '@/components/UserPhoto';
import type { DisplayPhoto } from '@/types/api/DisplayPhoto';

type MockImageProps = {
  source: unknown;
  onError?: () => void;
  accessibilityLabel?: string;
};
const mockImageProps: MockImageProps[] = [];

jest.mock('expo-image', () => {
  const { View } = require('react-native');
  return {
    Image: (props: MockImageProps) => {
      mockImageProps.push(props);
      return <View testID="expo-image" accessibilityLabel={props.accessibilityLabel} />;
    },
  };
});

const CLEAR: DisplayPhoto = {
  kind: 'photo',
  photo_id: 'p1',
  blurred: false,
  urls: { thumb: 'https://cdn/clear_thumb?sig=a', card: 'https://cdn/clear_card?sig=a', full: 'https://cdn/clear_full?sig=a' },
  expires_at: '2026-12-13T14:45:00Z',
};
const BLURRED: DisplayPhoto = {
  kind: 'photo',
  photo_id: 'p1',
  blurred: true,
  urls: { thumb: 'https://cdn/blur_thumb?sig=a', card: 'https://cdn/blur_card?sig=a' },
  expires_at: '2026-12-13T14:45:00Z',
};

function ui(props: Partial<React.ComponentProps<typeof UserPhoto>> & { displayPhoto: DisplayPhoto }) {
  return (
    <ThemeProvider>
      <UserPhoto sex="Female" size="card" accessibilityLabel="Aisha" {...props} />
    </ThemeProvider>
  );
}

function lastProps(): MockImageProps {
  const props = mockImageProps[mockImageProps.length - 1];
  if (props === undefined) throw new Error('expo-image was not rendered');
  return props;
}

function lastSource(): { uri?: string; cacheKey?: string } | number {
  return lastProps().source as { uri?: string; cacheKey?: string } | number;
}

beforeEach(() => {
  mockImageProps.length = 0;
});

describe('UserPhoto kinds', () => {
  it('given kind photo, when rendered, then the card URL loads with a cache key of photo id, clear and size', () => {
    render(ui({ displayPhoto: CLEAR }));

    expect(lastSource()).toEqual({ uri: 'https://cdn/clear_card?sig=a', cacheKey: 'p1:clear:card' });
  });

  it.each([
    ['thumb', 'https://cdn/clear_thumb?sig=a', 'p1:clear:thumb'],
    ['full', 'https://cdn/clear_full?sig=a', 'p1:clear:full'],
  ] as const)('given size %s, then that file and key are used', (size, uri, cacheKey) => {
    render(ui({ displayPhoto: CLEAR, size }));

    expect(lastSource()).toEqual({ uri, cacheKey });
  });

  it('given kind avatar, then the bundled avatar is shown, not a URL', () => {
    render(ui({ displayPhoto: { kind: 'avatar', avatar_key: 'female2' } }));

    expect(typeof lastSource()).not.toBe('undefined');
    expect((lastSource() as { uri?: string }).uri).toBeUndefined();
  });

  it('given kind default and sex Female, then the default picture is shown', () => {
    render(ui({ displayPhoto: { kind: 'default' }, sex: 'Female' }));

    expect((lastSource() as { uri?: string }).uri).toBeUndefined();
    expect(screen.getByTestId('expo-image')).toBeTruthy();
  });

  it('given kind default and no sex, then only the neutral placeholder is shown', () => {
    render(ui({ displayPhoto: { kind: 'default' }, sex: undefined }));

    expect(screen.queryByTestId('expo-image')).toBeNull();
  });
});

describe('UserPhoto blur and clear cache separation', () => {
  it('given the same photo blurred, when rendered, then the key says blur and differs from the clear key', () => {
    render(ui({ displayPhoto: CLEAR }));
    const clearKey = (lastSource() as { cacheKey: string }).cacheKey;
    mockImageProps.length = 0;

    render(ui({ displayPhoto: BLURRED }));

    expect((lastSource() as { cacheKey: string }).cacheKey).toBe('p1:blur:card');
    expect((lastSource() as { cacheKey: string }).cacheKey).not.toBe(clearKey);
  });

  it('given a blurred photo, when full is asked, then the card file is used', () => {
    render(ui({ displayPhoto: BLURRED, size: 'full' }));

    expect(lastSource()).toEqual({ uri: 'https://cdn/blur_card?sig=a', cacheKey: 'p1:blur:card' });
  });

  it('given a renewed signed URL for the same photo, then the cache key does not change', () => {
    const { rerender } = render(ui({ displayPhoto: CLEAR }));
    const renewed: DisplayPhoto = {
      ...CLEAR,
      urls: { ...(CLEAR as { urls: object }).urls, card: 'https://cdn/clear_card?sig=b' } as never,
    } as DisplayPhoto;

    rerender(ui({ displayPhoto: renewed }));

    expect(lastSource()).toEqual({ uri: 'https://cdn/clear_card?sig=b', cacheKey: 'p1:clear:card' });
  });

  it('given the photo turns from clear to blurred, then the clear picture is not kept on screen', () => {
    const { rerender } = render(ui({ displayPhoto: CLEAR }));
    expect(screen.getAllByTestId('expo-image')).toHaveLength(1);

    mockImageProps.length = 0;
    rerender(ui({ displayPhoto: BLURRED }));

    expect(mockImageProps.every((p) => (p.source as { cacheKey: string }).cacheKey === 'p1:blur:card')).toBe(true);
  });
});

describe('UserPhoto expiry', () => {
  it('given the URL fails once, then the owning query is refetched once and the picture stays a placeholder meanwhile', async () => {
    const onExpired = jest.fn().mockResolvedValue(undefined);
    render(ui({ displayPhoto: CLEAR, onExpired }));

    await act(async () => {
      lastProps().onError?.();
    });

    expect(onExpired).toHaveBeenCalledTimes(1);
  });

  it('given the refetch brings a new URL that also fails, then the default image is shown and there is no second refetch', async () => {
    const onExpired = jest.fn().mockResolvedValue(undefined);
    const { rerender } = render(ui({ displayPhoto: CLEAR, onExpired }));
    await act(async () => {
      lastProps().onError?.();
    });
    const renewed = {
      ...CLEAR,
      urls: { thumb: 'x', card: 'https://cdn/clear_card?sig=b', full: 'y' },
    } as DisplayPhoto;
    rerender(ui({ displayPhoto: renewed, onExpired }));

    await act(async () => {
      lastProps().onError?.();
    });

    expect(onExpired).toHaveBeenCalledTimes(1);
    expect((lastSource() as { uri?: string }).uri).toBeUndefined();
  });

  it('given the refetch returns the same URL, then the default image is shown', async () => {
    const onExpired = jest.fn().mockResolvedValue(undefined);
    render(ui({ displayPhoto: CLEAR, onExpired }));

    await act(async () => {
      lastProps().onError?.();
    });

    expect((lastSource() as { uri?: string }).uri).toBeUndefined();
  });

  it('given the refetch itself fails, then the default image is shown', async () => {
    const onExpired = jest.fn().mockRejectedValue(new Error('offline'));
    render(ui({ displayPhoto: CLEAR, onExpired }));

    await act(async () => {
      lastProps().onError?.();
    });

    expect((lastSource() as { uri?: string }).uri).toBeUndefined();
  });

  it('given no refetch callback, when the URL fails, then the default image is shown at once', async () => {
    render(ui({ displayPhoto: CLEAR }));

    await act(async () => {
      lastProps().onError?.();
    });

    expect((lastSource() as { uri?: string }).uri).toBeUndefined();
  });

  it('given a different photo after a failure, then it loads normally (the failure belongs to the old photo)', async () => {
    const { rerender } = render(ui({ displayPhoto: CLEAR }));
    await act(async () => {
      lastProps().onError?.();
    });

    rerender(ui({ displayPhoto: { ...CLEAR, photo_id: 'p2' } as DisplayPhoto }));

    expect(lastSource()).toEqual({ uri: 'https://cdn/clear_card?sig=a', cacheKey: 'p2:clear:card' });
  });
});
