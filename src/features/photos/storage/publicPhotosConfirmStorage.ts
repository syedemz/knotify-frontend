/**
 * AsyncStorage helper remembering that an account has already confirmed
 * "Show my photos to everyone".
 *
 * Stores one flag per account (`photos.publicConfirmed.<userId>` = `'1'`).
 * Never a picture, a URL or any photo setting: the real switch state always
 * comes from the server.
 *
 * @module features/photos/storage/publicPhotosConfirmStorage
 */

import AsyncStorage from '@react-native-async-storage/async-storage';

function keyFor(userId: string): string {
  return `photos.publicConfirmed.${userId}`;
}

/** True once the account confirmed on this device. A read failure counts as not confirmed. */
export async function hasConfirmedPublicPhotos(userId: string): Promise<boolean> {
  try {
    return (await AsyncStorage.getItem(keyFor(userId))) === '1';
  } catch {
    return false;
  }
}

/** Remembers the confirmation for the account. */
export async function markPublicPhotosConfirmed(userId: string): Promise<void> {
  await AsyncStorage.setItem(keyFor(userId), '1');
}
