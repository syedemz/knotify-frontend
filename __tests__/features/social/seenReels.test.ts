/**
 * The device's seen-reel list (story 18.F6.2): last 500 ids, ids only.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';

import {
  appendSeen,
  loadSeenReels,
  saveSeenReels,
  SEEN_REELS_KEY,
  SEEN_REELS_LIMIT,
} from '@/features/social/reels/seenReels';

beforeEach(async () => {
  await AsyncStorage.clear();
  jest.spyOn(console, 'warn').mockImplementation(() => undefined);
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('appendSeen', () => {
  it('given a new id, then it becomes the most recent entry', () => {
    expect(appendSeen(['a', 'b'], 'c')).toEqual(['a', 'b', 'c']);
  });

  it('given an id already in the list, then it moves to the end once', () => {
    expect(appendSeen(['a', 'b', 'c'], 'a')).toEqual(['b', 'c', 'a']);
  });

  it('given 500 ids and one more, then the oldest is dropped', () => {
    const full = Array.from({ length: SEEN_REELS_LIMIT }, (_, i) => `youtube#${i}`);

    const next = appendSeen(full, 'youtube#new');

    expect(next).toHaveLength(SEEN_REELS_LIMIT);
    expect(next[0]).toBe('youtube#1');
    expect(next[next.length - 1]).toBe('youtube#new');
  });
});

describe('seen list storage', () => {
  it('given a saved list, then it reads back the same ids and stores nothing but ids', async () => {
    await saveSeenReels(['youtube#a', 'youtube#b']);

    expect(await AsyncStorage.getItem(SEEN_REELS_KEY)).toBe('["youtube#a","youtube#b"]');
    expect(await loadSeenReels()).toEqual(['youtube#a', 'youtube#b']);
  });

  it('given nothing saved, then the list is empty', async () => {
    expect(await loadSeenReels()).toEqual([]);
  });

  it('given damaged JSON, then the list is empty and the problem is logged', async () => {
    await AsyncStorage.setItem(SEEN_REELS_KEY, '{nope');

    expect(await loadSeenReels()).toEqual([]);
    expect(console.warn).toHaveBeenCalled();
  });

  it('given a value of the wrong shape, then the list is empty and the problem is logged', async () => {
    await AsyncStorage.setItem(SEEN_REELS_KEY, '[1,2]');

    expect(await loadSeenReels()).toEqual([]);
    expect(console.warn).toHaveBeenCalled();
  });
});
