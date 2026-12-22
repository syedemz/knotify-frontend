/**
 * Empties the image cache (memory and disk). Called on sign-out so the next
 * person to use the phone never sees the previous account's pictures.
 *
 * @module services/photos/clearPhotoCache
 */

import { Image } from 'expo-image';

/** Clears both caches; resolves when the disk cache is cleared. */
export async function clearPhotoCache(): Promise<void> {
  Image.clearMemoryCache();
  await Image.clearDiskCache();
}
