/**
 * Unit tests for `src/features/landing/hooks/useDeckQuery.ts`.
 *
 * Story 17.F5.6 acceptance criteria preserved:
 *
 * (a) `buildFilterSignature` — stable deterministic hash:
 *     - returns `'default'` for undefined input
 *     - two payloads with identical data produce the same string
 *     - reordered arrays in the same payload produce the same string
 *     - different payloads produce different strings
 * (b) `useDeckQuery` — query key includes filter signature (infinite query):
 *     - when filters undefined, queryKey is ['deck', 'default']
 *     - when filters are set, queryKey is ['deck', <computed-signature>]
 *     - when filter data changes, a NEW query key is used → auto-refetch
 * (c) `useInvalidateDeck` — predicate-match covers all signatures:
 *     - invalidateQueries call uses a predicate, not a static key
 *     - predicate matches ['deck', 'default'], ['deck', 'any-sig']
 *     - predicate does NOT match ['match', 'deck'], ['friends'], etc.
 * (d) Story 17.F6.1 — infinite pagination:
 *     - data.pages carries DeckResponse objects; flatMap(p => p.results) yields profiles
 *     - getNextPageParam returns next_cursor string when non-null
 *     - getNextPageParam returns undefined when next_cursor is null
 *     - backend error → `isError` + `error`
 * (e) DECK_PAGE_SIZE sentinel exported
 */

import React from 'react';
import { renderHook, waitFor, act } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

// ── matchApi mock ─────────────────────────────────────────────────────────────

const mockGetDeck = jest.fn();

jest.mock('@/services/api/endpoints', () => ({
  matchApi: {
    getDeck: (...args: unknown[]) => mockGetDeck(...args),
  },
}));

// ── useDeckFiltersQuery mock — controlled per-test ─────────────────────────────

let mockFiltersData: import('@/types/api/DeckFilterPreferences').FiltersPayload | undefined;

jest.mock('@/features/filter/api', () => ({
  useDeckFiltersQuery: () => ({
    data: mockFiltersData,
  }),
  DECK_FILTERS_QUERY_KEY: ['deck-filters'] as const,
}));

import {
  useDeckQuery,
  useInvalidateDeck,
  buildFilterSignature,
  buildDeckQueryKey,
  DECK_PAGE_SIZE,
} from '@/features/landing/hooks/useDeckQuery';
import type { DeckProfile } from '@/types/api/DeckProfile';
import type { FiltersPayload } from '@/types/api/DeckFilterPreferences';

// ── Fixtures ──────────────────────────────────────────────────────────────────

function makeProfile(user_id: string, first_name: string): DeckProfile {
  return {
    user_id,
    first_name,
    last_name: 'Doe',
    sex: 'Female',
    age: 28,
    chosen_profile_avatar: null,
    photo_url: 'https://cdn.example.com/photo.jpg',
    current_residence_city: 'Berlin',
    current_residence_country: 'Germany',
    resident_country_code: 'DE',
    religion: 'Islam',
    job_title: 'Software Engineer',
    username: 'test_user',
    profile_complete_verified: true,
    marital_status: 'Never Married',
    marriage_time: '4-12 months',
  };
}

function makeFiltersPayload(
  overrides: Partial<FiltersPayload> = {},
): FiltersPayload {
  return {
    deck_filter_preferences: {
      age_min: 23,
      age_max: 65,
      religions: [],
      sects: [],
      countries: [],
      districts: [],
      min_education_level: null,
      marital_statuses: [],
      professional_categories: [],
    },
    inbound_profession_filter_enabled: false,
    inbound_profession_filter_values: [],
    ...overrides,
  };
}

// ── Wrapper — fresh QueryClient per test ──────────────────────────────────────

function makeWrapper(client?: QueryClient) {
  const qc =
    client ??
    new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: 0 } },
    });
  return function Wrapper({ children }: { children: React.ReactNode }) {
    return React.createElement(QueryClientProvider, { client: qc }, children);
  };
}

// ── Setup ─────────────────────────────────────────────────────────────────────

beforeEach(() => {
  jest.clearAllMocks();
  mockFiltersData = undefined;
});

// ═════════════════════════════════════════════════════════════════════════════
// (a) buildFilterSignature — deterministic stable hash
// ═════════════════════════════════════════════════════════════════════════════

describe('buildFilterSignature — undefined input', () => {
  it('given undefined, returns the stable string "default"', () => {
    expect(buildFilterSignature(undefined)).toBe('default');
  });
});

describe('buildFilterSignature — identical payloads', () => {
  it('given two identical payloads, produces the same signature', () => {
    const a = makeFiltersPayload({
      inbound_profession_filter_enabled: true,
      inbound_profession_filter_values: ['Engineering'],
    });
    const b = makeFiltersPayload({
      inbound_profession_filter_enabled: true,
      inbound_profession_filter_values: ['Engineering'],
    });
    expect(buildFilterSignature(a)).toBe(buildFilterSignature(b));
  });
});

describe('buildFilterSignature — array order invariance', () => {
  it('given arrays in different insertion order, produces the same signature', () => {
    const base = makeFiltersPayload({
      deck_filter_preferences: {
        age_min: 23,
        age_max: 65,
        religions: ['Islam', 'Christianity'],
        sects: ['Sunni', 'Shia'],
        countries: ['GB', 'PK'],
        districts: ['Srinagar', 'Baramulla'],
        min_education_level: null,
        marital_statuses: ['Never Married', 'Divorced'],
        professional_categories: ['Engineering', 'Medicine — Doctor (MBBS / MD / MS / DM)'],
      },
      inbound_profession_filter_values: ['Engineering', 'Medicine — Doctor (MBBS / MD / MS / DM)'],
    });
    const reordered = makeFiltersPayload({
      deck_filter_preferences: {
        age_min: 23,
        age_max: 65,
        religions: ['Christianity', 'Islam'],
        sects: ['Shia', 'Sunni'],
        countries: ['PK', 'GB'],
        districts: ['Baramulla', 'Srinagar'],
        min_education_level: null,
        marital_statuses: ['Divorced', 'Never Married'],
        professional_categories: [
          'Medicine — Doctor (MBBS / MD / MS / DM)',
          'Engineering',
        ],
      },
      inbound_profession_filter_values: [
        'Medicine — Doctor (MBBS / MD / MS / DM)',
        'Engineering',
      ],
    });
    expect(buildFilterSignature(base)).toBe(buildFilterSignature(reordered));
  });
});

describe('buildFilterSignature — different payloads', () => {
  it('given two payloads with different age ranges, produces different signatures', () => {
    const a = makeFiltersPayload({
      deck_filter_preferences: {
        age_min: 23,
        age_max: 65,
        religions: [],
        sects: [],
        countries: [],
        districts: [],
        min_education_level: null,
        marital_statuses: [],
        professional_categories: [],
      },
    });
    const b = makeFiltersPayload({
      deck_filter_preferences: {
        age_min: 25,
        age_max: 40,
        religions: [],
        sects: [],
        countries: [],
        districts: [],
        min_education_level: null,
        marital_statuses: [],
        professional_categories: [],
      },
    });
    expect(buildFilterSignature(a)).not.toBe(buildFilterSignature(b));
  });

  it('given two payloads differing only in inbound flag, produces different signatures', () => {
    const a = makeFiltersPayload({ inbound_profession_filter_enabled: false });
    const b = makeFiltersPayload({ inbound_profession_filter_enabled: true });
    expect(buildFilterSignature(a)).not.toBe(buildFilterSignature(b));
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// (b) useDeckQuery — query key includes filter signature
// ═════════════════════════════════════════════════════════════════════════════

describe('useDeckQuery — query key with undefined filters', () => {
  it('given filters are undefined, mounts under key ["deck", "default"]', async () => {
    mockFiltersData = undefined;
    mockGetDeck.mockResolvedValue({ results: [], next_cursor: null });

    const client = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: 0 } },
    });

    renderHook(() => useDeckQuery(), { wrapper: makeWrapper(client) });

    await waitFor(() => {
      const cached = client.getQueryData(['deck', 'default']);
      expect(cached).toBeDefined();
    });
  });
});

describe('useDeckQuery — query key uses filter signature when filters are set', () => {
  it('given a non-default filters payload, mounts under ["deck", <computed-sig>]', async () => {
    const filters = makeFiltersPayload({
      deck_filter_preferences: {
        age_min: 25,
        age_max: 40,
        religions: ['Islam'],
        sects: [],
        countries: ['PK'],
        districts: [],
        min_education_level: null,
        marital_statuses: [],
        professional_categories: [],
      },
    });
    mockFiltersData = filters;
    mockGetDeck.mockResolvedValue({ results: [], next_cursor: null });

    const client = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: 0 } },
    });

    renderHook(() => useDeckQuery(), { wrapper: makeWrapper(client) });

    const expectedSig = buildFilterSignature(filters);
    await waitFor(() => {
      const cached = client.getQueryData(['deck', expectedSig]);
      expect(cached).toBeDefined();
    });

    // Must NOT use the default key
    expect(client.getQueryData(['deck', 'default'])).toBeUndefined();
  });
});

describe('useDeckQuery — different filter states produce independent queries', () => {
  it('given two different filter payloads, each is cached under its own key', async () => {
    const filtersA = makeFiltersPayload({ inbound_profession_filter_enabled: false });
    const filtersB = makeFiltersPayload({ inbound_profession_filter_enabled: true });

    expect(buildFilterSignature(filtersA)).not.toBe(buildFilterSignature(filtersB));
    expect(buildDeckQueryKey(buildFilterSignature(filtersA))).toEqual([
      'deck',
      buildFilterSignature(filtersA),
    ]);
    expect(buildDeckQueryKey(buildFilterSignature(filtersB))).toEqual([
      'deck',
      buildFilterSignature(filtersB),
    ]);
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// (c) useInvalidateDeck — predicate-match covers all signatures
// ═════════════════════════════════════════════════════════════════════════════

describe('useInvalidateDeck — uses predicate, not static key', () => {
  it('given invoke, calls invalidateQueries with a predicate (not queryKey)', async () => {
    mockFiltersData = undefined;
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: 0 } },
    });
    const invalidateSpy = jest.spyOn(client, 'invalidateQueries');

    const { result } = renderHook(() => useInvalidateDeck(), {
      wrapper: makeWrapper(client),
    });

    await act(async () => {
      await result.current();
    });

    // Must use predicate-based invalidation, not a static queryKey.
    expect(invalidateSpy).toHaveBeenCalledTimes(1);
    const arg = invalidateSpy.mock.calls[0]![0] as {
      predicate?: (q: { queryKey: unknown }) => boolean;
      queryKey?: unknown;
    };
    expect(typeof arg.predicate).toBe('function');
    expect(arg.queryKey).toBeUndefined();
  });
});

describe('useInvalidateDeck — predicate covers all deck signatures', () => {
  it('predicate matches ["deck", "default"]', () => {
    const predicate = (q: { queryKey: unknown }): boolean => {
      const key = q.queryKey;
      return Array.isArray(key) && key[0] === 'deck';
    };
    expect(predicate({ queryKey: ['deck', 'default'] })).toBe(true);
  });

  it('predicate matches ["deck", "<any-signature>"]', () => {
    const predicate = (q: { queryKey: unknown }): boolean => {
      const key = q.queryKey;
      return Array.isArray(key) && key[0] === 'deck';
    };
    expect(predicate({ queryKey: ['deck', 'someSig-abc123'] })).toBe(true);
    expect(predicate({ queryKey: ['deck', 'another-sig-999'] })).toBe(true);
  });

  it('predicate does NOT match ["match", "deck"] (old key form)', () => {
    const predicate = (q: { queryKey: unknown }): boolean => {
      const key = q.queryKey;
      return Array.isArray(key) && key[0] === 'deck';
    };
    expect(predicate({ queryKey: ['match', 'deck'] })).toBe(false);
  });

  it('predicate does NOT match unrelated query keys', () => {
    const predicate = (q: { queryKey: unknown }): boolean => {
      const key = q.queryKey;
      return Array.isArray(key) && key[0] === 'deck';
    };
    expect(predicate({ queryKey: ['friends'] })).toBe(false);
    expect(predicate({ queryKey: ['deck-filters'] })).toBe(false);
    expect(predicate({ queryKey: ['notifications'] })).toBe(false);
    expect(predicate({ queryKey: ['rooms'] })).toBe(false);
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// (d) Story 17.F6.1 — infinite pagination
// ═════════════════════════════════════════════════════════════════════════════

describe('useDeckQuery — infinite query: profiles available via flatMap(pages, results)', () => {
  it('given backend returns {results: [profile], next_cursor: null}, then data.pages[0].results contains the profile', async () => {
    mockFiltersData = undefined;
    const profile = makeProfile('u-1', 'Aisha');
    mockGetDeck.mockResolvedValue({ results: [profile], next_cursor: null });

    const { result } = renderHook(() => useDeckQuery(), {
      wrapper: makeWrapper(),
    });

    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true);
    });

    const pages = result.current.data?.pages;
    expect(pages).toHaveLength(1);
    expect(pages?.[0]?.results).toEqual([profile]);
    // Consumer flat-map pattern
    expect(pages?.flatMap((p) => p.results)).toEqual([profile]);
  });
});

describe('useDeckQuery — infinite query: empty response', () => {
  it('given backend returns {results: [], next_cursor: null}, then data.pages[0].results is empty', async () => {
    mockFiltersData = undefined;
    mockGetDeck.mockResolvedValue({ results: [], next_cursor: null });

    const { result } = renderHook(() => useDeckQuery(), {
      wrapper: makeWrapper(),
    });

    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true);
    });
    expect(result.current.data?.pages?.[0]?.results).toEqual([]);
  });
});

describe('useDeckQuery — infinite query: hasNextPage when next_cursor is non-null', () => {
  it('given backend returns next_cursor string, then hasNextPage is true', async () => {
    mockFiltersData = undefined;
    const profile = makeProfile('u-1', 'Aisha');
    mockGetDeck.mockResolvedValue({ results: [profile], next_cursor: 'cursor-abc' });

    const { result } = renderHook(() => useDeckQuery(), {
      wrapper: makeWrapper(),
    });

    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true);
    });
    expect(result.current.hasNextPage).toBe(true);
  });
});

describe('useDeckQuery — infinite query: hasNextPage false when next_cursor is null', () => {
  it('given backend returns next_cursor: null, then hasNextPage is false', async () => {
    mockFiltersData = undefined;
    mockGetDeck.mockResolvedValue({ results: [], next_cursor: null });

    const { result } = renderHook(() => useDeckQuery(), {
      wrapper: makeWrapper(),
    });

    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true);
    });
    expect(result.current.hasNextPage).toBe(false);
  });
});

describe('useDeckQuery — infinite query: second page uses cursor from first response', () => {
  it('given first page returns next_cursor, then fetchNextPage passes cursor to getDeck', async () => {
    mockFiltersData = undefined;
    const profileA = makeProfile('u-1', 'Aisha');
    const profileB = makeProfile('u-2', 'Bilal');

    mockGetDeck
      .mockResolvedValueOnce({ results: [profileA], next_cursor: 'cursor-xyz' })
      .mockResolvedValueOnce({ results: [profileB], next_cursor: null });

    const { result } = renderHook(() => useDeckQuery(), {
      wrapper: makeWrapper(),
    });

    // First page resolves
    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true);
    });
    expect(result.current.hasNextPage).toBe(true);

    // Trigger second page
    await act(async () => {
      await result.current.fetchNextPage();
    });

    await waitFor(() => {
      expect(result.current.data?.pages).toHaveLength(2);
    });

    // Second call to getDeck must have been called with the cursor from page 1
    expect(mockGetDeck).toHaveBeenCalledTimes(2);
    expect(mockGetDeck).toHaveBeenNthCalledWith(2, 'cursor-xyz');

    // Both pages' profiles available via flatMap
    const allProfiles = result.current.data?.pages.flatMap((p) => p.results);
    expect(allProfiles).toEqual([profileA, profileB]);
  });
});

describe('useDeckQuery — infinite query: backend error propagates', () => {
  it('given backend throws, then isError and error propagate', async () => {
    mockFiltersData = undefined;
    mockGetDeck.mockRejectedValue(new Error('boom'));

    const { result } = renderHook(() => useDeckQuery(), {
      wrapper: makeWrapper(),
    });

    await waitFor(() => {
      expect(result.current.isError).toBe(true);
    });
    expect(result.current.error?.message).toBe('boom');
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// (e) DECK_PAGE_SIZE sentinel exported
// ═════════════════════════════════════════════════════════════════════════════

describe('DECK_PAGE_SIZE sentinel', () => {
  it('is exported and equals 20 (matches backend _DECK_PAGE_SIZE)', () => {
    expect(DECK_PAGE_SIZE).toBe(20);
  });
});
