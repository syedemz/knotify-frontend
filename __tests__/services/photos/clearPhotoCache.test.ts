const mockClearMemoryCache = jest.fn();
const mockClearDiskCache = jest.fn().mockResolvedValue(true);
jest.mock('expo-image', () => ({
  Image: {
    clearMemoryCache: (...args: unknown[]) => mockClearMemoryCache(...args),
    clearDiskCache: (...args: unknown[]) => mockClearDiskCache(...args),
  },
}));

import { clearPhotoCache } from '@/services/photos/clearPhotoCache';

describe('clearPhotoCache', () => {
  it('when called, then both the memory cache and the disk cache are cleared', async () => {
    await clearPhotoCache();

    expect(mockClearMemoryCache).toHaveBeenCalledTimes(1);
    expect(mockClearDiskCache).toHaveBeenCalledTimes(1);
  });
});
