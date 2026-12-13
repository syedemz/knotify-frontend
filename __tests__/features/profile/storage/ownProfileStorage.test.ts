/**
 * ownProfileStorage (story 18.F2.3): the cached own profile never holds a
 * picture. `display_photo` carries signed URLs that expire, so it is left out
 * on write and replaced by the default picture on read.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';

import {
  OWN_PROFILE_STORAGE_KEY,
  getCachedOwnProfile,
  saveCachedOwnProfile,
} from '@/features/profile/storage/ownProfileStorage';
import type { UserProfile } from '@/types/api/UserProfile';

const CLEAR_URL = 'https://cdn.example.com/p1/clear_full.webp?Signature=abc';

const PROFILE = {
  user_id: 'me',
  first_name: 'Adnan',
  display_photo: {
    kind: 'photo',
    photo_id: 'p1',
    blurred: false,
    urls: { thumb: CLEAR_URL, card: CLEAR_URL, full: CLEAR_URL },
    expires_at: '2026-12-13T14:45:00Z',
  },
  avatar_active: false,
  avatar_key: 'male3',
} as unknown as UserProfile;

beforeEach(async () => {
  await AsyncStorage.clear();
});

describe('ownProfileStorage', () => {
  it('given a profile with a clear photo, when saved, then no photo URL or display_photo is written to storage', async () => {
    await saveCachedOwnProfile(PROFILE);

    const raw = await AsyncStorage.getItem(OWN_PROFILE_STORAGE_KEY);
    expect(raw).not.toContain(CLEAR_URL);
    expect(raw).not.toContain('display_photo');
    expect(JSON.parse(raw ?? '{}')).toMatchObject({ user_id: 'me', avatar_key: 'male3' });
  });

  it('given a snapshot written by an earlier build with a photo, when read, then the default picture replaces it', async () => {
    await AsyncStorage.setItem(OWN_PROFILE_STORAGE_KEY, JSON.stringify(PROFILE));

    const cached = await getCachedOwnProfile();

    expect(cached?.display_photo).toEqual({ kind: 'default' });
    expect(cached?.first_name).toBe('Adnan');
  });

  it('given nothing stored, when read, then null comes back', async () => {
    expect(await getCachedOwnProfile()).toBeNull();
  });
});
