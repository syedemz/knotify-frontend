/**
 * Unit tests for bookmarksStorage (stories 14.1, 18.F2.3).
 *
 * Only user ids are persisted; a picture never reaches the device storage.
 *
 * AC coverage:
 * (a) `getBookmarkIds` on empty storage returns empty lists.
 * (b) `getBookmarkIds` on corrupt JSON returns empty lists and logs `console.warn`.
 * (c) `saveBookmarkIds` writes a plain array of strings and nothing else.
 * (d) A value written by an earlier build (whole profiles, photo fields
 *     included) is rewritten as ids only, and those ids are reported once as
 *     `legacyIds`. No photo URL survives in storage.
 * (e) `clearBookmarks` wipes the key.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';

import {
  BOOKMARKS_STORAGE_KEY,
  clearBookmarks,
  getBookmarkIds,
  saveBookmarkIds,
} from '@/features/bookmarks/storage/bookmarksStorage';

const OLD_CLEAR_URL = 'https://cdn.example.com/p1/clear_full.webp?Signature=abc';

/** What an earlier build persisted: whole profiles with photo fields. */
const LEGACY_VALUE = [
  {
    user_id: 'aisha-uuid',
    first_name: 'Aisha',
    photo_url: OLD_CLEAR_URL,
    photos: [OLD_CLEAR_URL],
    chosen_profile_avatar: null,
  },
  { user_id: 'mehvish-uuid', first_name: 'Mehvish', photo_url: 'Female3.png', photos: [] },
];

beforeEach(async () => {
  await AsyncStorage.clear();
  jest.restoreAllMocks();
});

describe('bookmarksStorage — reads', () => {
  it('given empty storage, when ids are read, then both lists are empty', async () => {
    expect(await getBookmarkIds()).toEqual({ ids: [], legacyIds: [] });
  });

  it('given corrupt JSON, when ids are read, then empty lists come back and a warning is logged', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    await AsyncStorage.setItem(BOOKMARKS_STORAGE_KEY, '{not json');

    expect(await getBookmarkIds()).toEqual({ ids: [], legacyIds: [] });
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it('given ids saved, when ids are read, then they come back in order with no legacy ids', async () => {
    await saveBookmarkIds(['b', 'a']);

    expect(await getBookmarkIds()).toEqual({ ids: ['b', 'a'], legacyIds: [] });
  });
});

describe('bookmarksStorage — writes', () => {
  it('given ids, when saved, then storage holds a plain array of strings', async () => {
    await saveBookmarkIds(['aisha-uuid', 'mehvish-uuid']);

    const raw = await AsyncStorage.getItem(BOOKMARKS_STORAGE_KEY);
    expect(JSON.parse(raw ?? 'null')).toEqual(['aisha-uuid', 'mehvish-uuid']);
  });

  it('given stored ids, when cleared, then nothing is stored', async () => {
    await saveBookmarkIds(['a']);

    await clearBookmarks();

    expect(await AsyncStorage.getItem(BOOKMARKS_STORAGE_KEY)).toBeNull();
  });
});

describe('bookmarksStorage — migration of whole profiles', () => {
  it('given whole profiles from an earlier build, when ids are read, then ids come back and are reported as legacy', async () => {
    await AsyncStorage.setItem(BOOKMARKS_STORAGE_KEY, JSON.stringify(LEGACY_VALUE));

    expect(await getBookmarkIds()).toEqual({
      ids: ['aisha-uuid', 'mehvish-uuid'],
      legacyIds: ['aisha-uuid', 'mehvish-uuid'],
    });
  });

  it('given whole profiles from an earlier build, when ids are read, then no photo URL stays in storage', async () => {
    await AsyncStorage.setItem(BOOKMARKS_STORAGE_KEY, JSON.stringify(LEGACY_VALUE));

    await getBookmarkIds();

    const raw = await AsyncStorage.getItem(BOOKMARKS_STORAGE_KEY);
    expect(raw).not.toContain(OLD_CLEAR_URL);
    expect(raw).not.toContain('photo');
    expect(JSON.parse(raw ?? 'null')).toEqual(['aisha-uuid', 'mehvish-uuid']);
  });

  it('given a migrated value, when ids are read again, then no legacy ids are reported a second time', async () => {
    await AsyncStorage.setItem(BOOKMARKS_STORAGE_KEY, JSON.stringify(LEGACY_VALUE));
    await getBookmarkIds();

    expect(await getBookmarkIds()).toEqual({
      ids: ['aisha-uuid', 'mehvish-uuid'],
      legacyIds: [],
    });
  });
});
