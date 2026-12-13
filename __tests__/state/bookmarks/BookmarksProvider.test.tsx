/**
 * Tests for BookmarksProvider and useBookmarks (stories 14.1, 18.F2.3).
 *
 * Only ids are persisted on the device; names and pictures always come from a
 * fresh `GET /bookmarks` response.
 *
 * AC coverage:
 * (a) Cold start: stored ids make `isBookmarked` true at once, but no card is
 *     shown until the server list arrives, and the picture comes from it.
 * (b) `addBookmark` stores the id only (no photo field in storage) and tells
 *     the server; the server row's picture replaces the session one.
 * (c) `removeBookmark` mirrors the reverse.
 * (d) Idempotency: adding twice keeps one id.
 * (e) Ids written by an earlier build as whole profiles are sent to the
 *     server once and storage is rewritten without photo fields.
 * (f) Signing out clears the stored ids.
 */

import React from 'react';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import { BookmarksProvider, useBookmarks } from '@/state/bookmarks/BookmarksProvider';
import { BOOKMARKS_STORAGE_KEY } from '@/features/bookmarks/storage/bookmarksStorage';
import type { DeckRow } from '@/types/api/DeckProfile';
import type { DisplayPhoto } from '@/types/api/DisplayPhoto';
import type { DummyDeckProfile } from '@/types/DummyDeckProfile';

// ── Mocks ─────────────────────────────────────────────────────────────────────

let mockAuthStatus: 'authenticated' | 'unauthenticated' | 'loading' = 'authenticated';
jest.mock('@/state/auth/AuthProvider', () => ({
  useAuth: () => ({ status: mockAuthStatus }),
}));

const mockList = jest.fn<Promise<readonly DeckRow[]>, []>();
const mockAdd = jest.fn<Promise<unknown>, [string]>();
const mockRemove = jest.fn<Promise<unknown>, [string]>();
jest.mock('@/services/api/endpoints', () => ({
  bookmarksApi: {
    list: () => mockList(),
    add: (id: string) => mockAdd(id),
    remove: (id: string) => mockRemove(id),
  },
}));

// ── Fixtures ──────────────────────────────────────────────────────────────────

const CLEAR_SESSION_PHOTO: DisplayPhoto = {
  kind: 'photo',
  photo_id: 'photo-1',
  blurred: false,
  urls: { thumb: 'https://cdn/t', card: 'https://cdn/c', full: 'https://cdn/f' },
  expires_at: '2026-12-13T14:45:00Z',
};
const BLURRED_SERVER_PHOTO: DisplayPhoto = {
  kind: 'photo',
  photo_id: 'photo-1',
  blurred: true,
  urls: { thumb: 'https://cdn/bt', card: 'https://cdn/bc' },
  expires_at: '2026-12-13T14:45:00Z',
};

function deckRow(userId: string, displayPhoto: DisplayPhoto): DeckRow {
  return {
    user_id: userId,
    first_name: 'Mehvish',
    last_name: 'Hayat',
    sex: 'Female',
    age: 26,
    display_photo: displayPhoto,
    current_residence_city: 'Hamburg',
    current_residence_country: 'Germany',
    resident_country_code: 'DE',
    job_title: 'Engineer',
    username: 'mehvish',
    profile_complete_verified: true,
  };
}

const MEHVISH: DummyDeckProfile = {
  ...(deckRow('mehvish-uuid', CLEAR_SESSION_PHOTO) as unknown as DummyDeckProfile),
  marital_status: 'Never Married',
};

function renderBookmarksHook() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={client}>
      <BookmarksProvider>{children}</BookmarksProvider>
    </QueryClientProvider>
  );
  return renderHook(() => useBookmarks(), { wrapper });
}

async function storedValue(): Promise<unknown> {
  const raw = await AsyncStorage.getItem(BOOKMARKS_STORAGE_KEY);
  return raw === null ? null : JSON.parse(raw);
}

beforeEach(async () => {
  await AsyncStorage.clear();
  jest.clearAllMocks();
  mockAuthStatus = 'authenticated';
  mockList.mockResolvedValue([]);
  mockAdd.mockResolvedValue({ bookmarked: true });
  mockRemove.mockResolvedValue({ deleted: true });
});

// ── (a) cold start ────────────────────────────────────────────────────────────

describe('BookmarksProvider — (a) cold start', () => {
  it('given stored ids, when the provider mounts, then isBookmarked is true but no card shows until the server list arrives', async () => {
    await AsyncStorage.setItem(BOOKMARKS_STORAGE_KEY, JSON.stringify(['mehvish-uuid']));
    let release: (rows: readonly DeckRow[]) => void = () => undefined;
    mockList.mockReturnValue(new Promise((resolve) => { release = resolve; }));

    const { result } = renderBookmarksHook();
    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.isBookmarked('mehvish-uuid')).toBe(true);
    expect(result.current.bookmarks).toEqual([]);

    await act(async () => release([deckRow('mehvish-uuid', BLURRED_SERVER_PHOTO)]));
    await waitFor(() => expect(result.current.bookmarks).toHaveLength(1));

    expect(result.current.bookmarks[0]?.display_photo).toEqual(BLURRED_SERVER_PHOTO);
  });

  it('given empty storage, when the provider mounts, then loading flips to false and the list is empty', async () => {
    const { result } = renderBookmarksHook();

    expect(result.current.loading).toBe(true);
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.bookmarks).toEqual([]);
  });
});

// ── (b) add ───────────────────────────────────────────────────────────────────

describe('BookmarksProvider — (b) addBookmark', () => {
  it('given a profile with a clear photo, when added, then storage holds the id only and the server is told', async () => {
    const { result } = renderBookmarksHook();
    await waitFor(() => expect(result.current.loading).toBe(false));

    await act(async () => {
      await result.current.addBookmark(MEHVISH);
    });

    expect(await storedValue()).toEqual(['mehvish-uuid']);
    expect(await AsyncStorage.getItem(BOOKMARKS_STORAGE_KEY)).not.toContain('https://cdn');
    expect(mockAdd).toHaveBeenCalledWith('mehvish-uuid');
    expect(result.current.isBookmarked('mehvish-uuid')).toBe(true);
    expect(result.current.bookmarks[0]?.user_id).toBe('mehvish-uuid');
  });

  it('given a server row with a blurred photo, when the list arrives, then the picture comes from the server and deck-only fields are kept', async () => {
    mockList.mockResolvedValue([deckRow('mehvish-uuid', BLURRED_SERVER_PHOTO)]);
    const { result } = renderBookmarksHook();
    await waitFor(() => expect(result.current.loading).toBe(false));

    await act(async () => {
      await result.current.addBookmark(MEHVISH);
    });
    await waitFor(() =>
      expect(result.current.getBookmark('mehvish-uuid')?.display_photo).toEqual(BLURRED_SERVER_PHOTO),
    );

    expect(result.current.getBookmark('mehvish-uuid')?.marital_status).toBe('Never Married');
  });

  it('given the same profile added twice, then one id is kept', async () => {
    const { result } = renderBookmarksHook();
    await waitFor(() => expect(result.current.loading).toBe(false));

    await act(async () => {
      await result.current.addBookmark(MEHVISH);
    });
    await act(async () => {
      await result.current.addBookmark(MEHVISH);
    });

    expect(await storedValue()).toEqual(['mehvish-uuid']);
  });
});

// ── (c) remove ────────────────────────────────────────────────────────────────

describe('BookmarksProvider — (c) removeBookmark', () => {
  it('given a bookmarked profile, when removed, then the id is gone from state and storage and the server is told', async () => {
    const { result } = renderBookmarksHook();
    await waitFor(() => expect(result.current.loading).toBe(false));
    await act(async () => {
      await result.current.addBookmark(MEHVISH);
    });

    await act(async () => {
      await result.current.removeBookmark('mehvish-uuid');
    });

    expect(result.current.isBookmarked('mehvish-uuid')).toBe(false);
    expect(result.current.bookmarks).toEqual([]);
    expect(await storedValue()).toEqual([]);
    expect(mockRemove).toHaveBeenCalledWith('mehvish-uuid');
  });
});

// ── (e) legacy migration ──────────────────────────────────────────────────────

describe('BookmarksProvider — (e) whole profiles from an earlier build', () => {
  it('given whole profiles in storage, when signed in, then they are sent to the server once and storage keeps ids only', async () => {
    await AsyncStorage.setItem(
      BOOKMARKS_STORAGE_KEY,
      JSON.stringify([{ user_id: 'mehvish-uuid', photo_url: 'https://cdn/old-clear.webp', photos: ['https://cdn/old-clear.webp'] }]),
    );

    const { result } = renderBookmarksHook();
    await waitFor(() => expect(result.current.loading).toBe(false));
    await waitFor(() => expect(mockAdd).toHaveBeenCalledWith('mehvish-uuid'));

    expect(mockAdd).toHaveBeenCalledTimes(1);
    expect(await storedValue()).toEqual(['mehvish-uuid']);
    expect(await AsyncStorage.getItem(BOOKMARKS_STORAGE_KEY)).not.toContain('old-clear');
  });
});

// ── (f) sign out ──────────────────────────────────────────────────────────────

describe('BookmarksProvider — (f) sign out', () => {
  it('given stored ids, when the session is signed out, then the ids are cleared', async () => {
    await AsyncStorage.setItem(BOOKMARKS_STORAGE_KEY, JSON.stringify(['mehvish-uuid']));
    mockAuthStatus = 'unauthenticated';

    const { result } = renderBookmarksHook();
    await waitFor(() => expect(result.current.loading).toBe(false));
    await waitFor(async () => expect(await AsyncStorage.getItem(BOOKMARKS_STORAGE_KEY)).toBeNull());

    expect(result.current.isBookmarked('mehvish-uuid')).toBe(false);
  });
});
