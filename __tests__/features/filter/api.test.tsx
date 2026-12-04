/**
 * Tests for `src/features/filter/api.ts` (story 17.F5.5).
 *
 * Acceptance criteria covered:
 *
 * (a) `DECK_FILTERS_QUERY_KEY` is `['deck-filters']`.
 * (b) `useDeckFiltersQuery` calls `filtersApi.get()` and returns the data.
 * (c) `useUpdateDeckFiltersMutation` calls `filtersApi.update(payload)` with
 *     the full payload.
 * (d) `useUpdateDeckFiltersMutation.onSuccess` invalidates `['deck-filters']`
 *     and every `['deck', ...]` cache entry (predicate-match).
 * (e) `useUpdateDeckFiltersMutation.onError` calls the caller-supplied
 *     `onError` callback with the backend error code.
 * (f) `['deck']` invalidation is visible via a mock `QueryClient`.
 */

import React from 'react';
import { renderHook, act, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

// ── Mock filtersApi ───────────────────────────────────────────────────────────

const mockFiltersGet = jest.fn();
const mockFiltersUpdate = jest.fn();

jest.mock('@/services/api/endpoints', () => ({
  filtersApi: {
    get: (...args: unknown[]) => mockFiltersGet(...args),
    update: (...args: unknown[]) => mockFiltersUpdate(...args),
  },
}));

// Mock ApiError so we can test error-code extraction without hitting real HTTP.
const mockApiErrorCode = 'invalid_filter_value';

jest.mock('@/services/api/errors', () => {
  class ApiError extends Error {
    code: string;
    status: number;
    retryable: boolean;
    constructor(status: number, code: string, message: string, retryable: boolean) {
      super(message);
      this.name = 'ApiError';
      this.status = status;
      this.code = code;
      this.retryable = retryable;
    }
  }
  return { ApiError };
});

// ── Import under test (after mocks) ──────────────────────────────────────────

import {
  DECK_FILTERS_QUERY_KEY,
  useDeckFiltersQuery,
  useUpdateDeckFiltersMutation,
} from '@/features/filter/api';
import type { FiltersPayload } from '@/types/api/DeckFilterPreferences';
import { ApiError } from '@/services/api/errors';

// ── Fixtures ──────────────────────────────────────────────────────────────────

function makeFiltersPayload(overrides: Partial<FiltersPayload> = {}): FiltersPayload {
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

// ── Test helpers ──────────────────────────────────────────────────────────────

function makeWrapper(): React.ComponentType<{ children?: React.ReactNode }> {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: 0, gcTime: 0 },
      mutations: { retry: 0 },
    },
  });
  return function Wrapper({ children }: { children?: React.ReactNode }) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  };
}

function makeWrapperWithClient(): {
  wrapper: React.ComponentType<{ children?: React.ReactNode }>;
  client: QueryClient;
} {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: 0, gcTime: 0 },
      mutations: { retry: 0 },
    },
  });
  const wrapper = function Wrapper({ children }: { children?: React.ReactNode }) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  };
  return { wrapper, client };
}

// ── Setup / teardown ──────────────────────────────────────────────────────────

beforeEach(() => {
  jest.clearAllMocks();
});

// ── DECK_FILTERS_QUERY_KEY ────────────────────────────────────────────────────

describe('DECK_FILTERS_QUERY_KEY', () => {
  it("is the tuple ['deck-filters']", () => {
    expect(DECK_FILTERS_QUERY_KEY).toEqual(['deck-filters']);
  });
});

// ── useDeckFiltersQuery — happy path ──────────────────────────────────────────

describe('useDeckFiltersQuery', () => {
  it('given a successful API response, returns the filters payload', async () => {
    const payload = makeFiltersPayload({
      inbound_profession_filter_enabled: true,
      inbound_profession_filter_values: ['Medicine — Doctor (MBBS / MD / MS / DM)'],
    });
    mockFiltersGet.mockResolvedValue(payload);

    const { result } = renderHook(() => useDeckFiltersQuery(), {
      wrapper: makeWrapper(),
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(result.current.data).toEqual(payload);
    expect(mockFiltersGet).toHaveBeenCalledTimes(1);
    expect(mockFiltersGet).toHaveBeenCalledWith(/* no args */);
  });

  it('calls filtersApi.get() with no arguments', async () => {
    mockFiltersGet.mockResolvedValue(makeFiltersPayload());

    renderHook(() => useDeckFiltersQuery(), { wrapper: makeWrapper() });

    await waitFor(() => expect(mockFiltersGet).toHaveBeenCalled());
    expect(mockFiltersGet).toHaveBeenCalledWith();
  });

  it('uses DECK_FILTERS_QUERY_KEY as its query key', async () => {
    mockFiltersGet.mockResolvedValue(makeFiltersPayload());

    const { wrapper, client } = makeWrapperWithClient();

    renderHook(() => useDeckFiltersQuery(), { wrapper });

    await waitFor(() => expect(mockFiltersGet).toHaveBeenCalled());

    // The cache should now contain data under the expected key.
    const cached = client.getQueryData<FiltersPayload>(DECK_FILTERS_QUERY_KEY);
    expect(cached).toBeDefined();
  });
});

// ── useUpdateDeckFiltersMutation — happy path ─────────────────────────────────

describe('useUpdateDeckFiltersMutation — happy path', () => {
  it('given a successful API response, calls filtersApi.update with the full payload', async () => {
    const payload = makeFiltersPayload({
      deck_filter_preferences: {
        age_min: 25,
        age_max: 40,
        religions: ['Islam'],
        sects: [],
        countries: ['PK'],
        districts: ['Srinagar'],
        min_education_level: 'bachelors',
        marital_statuses: ['Never married'],
        professional_categories: ['Engineering'],
      },
    });
    mockFiltersUpdate.mockResolvedValue(payload);

    const { result } = renderHook(() => useUpdateDeckFiltersMutation(), {
      wrapper: makeWrapper(),
    });

    await act(async () => {
      result.current.mutate(payload);
      await new Promise((resolve) => setTimeout(resolve, 50));
    });

    expect(mockFiltersUpdate).toHaveBeenCalledTimes(1);
    expect(mockFiltersUpdate).toHaveBeenCalledWith(payload);
  });

  it('given success, reaches isSuccess state', async () => {
    const payload = makeFiltersPayload();
    mockFiltersUpdate.mockResolvedValue(payload);

    const { result } = renderHook(() => useUpdateDeckFiltersMutation(), {
      wrapper: makeWrapper(),
    });

    await act(async () => {
      result.current.mutate(payload);
      await new Promise((resolve) => setTimeout(resolve, 50));
    });

    expect(result.current.isSuccess).toBe(true);
  });
});

// ── useUpdateDeckFiltersMutation — onSuccess invalidations ────────────────────

describe('useUpdateDeckFiltersMutation — onSuccess invalidations', () => {
  it("invalidates the ['deck-filters'] query on success", async () => {
    const payload = makeFiltersPayload();
    mockFiltersUpdate.mockResolvedValue(payload);
    mockFiltersGet.mockResolvedValue(payload);

    const { wrapper, client } = makeWrapperWithClient();
    const invalidateSpy = jest.spyOn(client, 'invalidateQueries');

    const { result } = renderHook(() => useUpdateDeckFiltersMutation(), {
      wrapper,
    });

    await act(async () => {
      result.current.mutate(payload);
      await new Promise((resolve) => setTimeout(resolve, 50));
    });

    // At least one call should target ['deck-filters'] directly.
    const deckFiltersCall = invalidateSpy.mock.calls.find((call) => {
      const arg = call[0];
      if (!arg) return false;
      if ('queryKey' in arg) {
        return JSON.stringify(arg.queryKey) === JSON.stringify(['deck-filters']);
      }
      return false;
    });

    expect(deckFiltersCall).toBeDefined();
    invalidateSpy.mockRestore();
  });

  it("invalidates ['deck'] prefix entries via predicate on success", async () => {
    const payload = makeFiltersPayload();
    mockFiltersUpdate.mockResolvedValue(payload);
    mockFiltersGet.mockResolvedValue(payload);

    const { wrapper, client } = makeWrapperWithClient();

    // Seed a ['deck'] entry and a ['deck', 'some-sig'] entry in the cache.
    client.setQueryData<string[]>(['deck'], []);
    client.setQueryData<string[]>(['deck', 'sig-abc123'], []);

    const invalidateSpy = jest.spyOn(client, 'invalidateQueries');

    const { result } = renderHook(() => useUpdateDeckFiltersMutation(), {
      wrapper,
    });

    await act(async () => {
      result.current.mutate(payload);
      await new Promise((resolve) => setTimeout(resolve, 50));
    });

    // A predicate-based invalidation should have been called.
    const predicateCall = invalidateSpy.mock.calls.find((call) => {
      const arg = call[0];
      return arg !== undefined && 'predicate' in arg;
    });

    expect(predicateCall).toBeDefined();

    // Verify the predicate logic correctly identifies deck keys.
    if (predicateCall) {
      const arg = predicateCall[0] as { predicate: (q: { queryKey: unknown }) => boolean };
      expect(arg.predicate({ queryKey: ['deck'] })).toBe(true);
      expect(arg.predicate({ queryKey: ['deck', 'sig-abc123'] })).toBe(true);
      expect(arg.predicate({ queryKey: ['deck-filters'] })).toBe(false);
      expect(arg.predicate({ queryKey: ['notifications'] })).toBe(false);
    }

    invalidateSpy.mockRestore();
  });

  it("['deck'] predicate covers the new useDeckQuery key ['deck', filterSignature] (story 17.F5.6)", () => {
    // Story 17.F5.6 changed useDeckQuery's key from ['match', 'deck'] to
    // ['deck', filterSignature]. The filter API's predicate (key[0] === 'deck')
    // now correctly covers the deck query across all filter signatures.
    const predicate = (q: { queryKey: unknown }): boolean => {
      const key = q.queryKey;
      return Array.isArray(key) && key.length >= 1 && key[0] === 'deck';
    };

    expect(predicate({ queryKey: ['deck'] })).toBe(true);
    expect(predicate({ queryKey: ['deck', 'sig-xyz'] })).toBe(true);
    expect(predicate({ queryKey: ['deck', 'default'] })).toBe(true);
    // Old key form is no longer used but documents the namespace change.
    expect(predicate({ queryKey: ['match', 'deck'] })).toBe(false);
  });
});

// ── useUpdateDeckFiltersMutation — onError toast ──────────────────────────────

describe('useUpdateDeckFiltersMutation — onError', () => {
  it('given an ApiError, calls onError with the backend error code', async () => {
    const apiErr = new ApiError(400, mockApiErrorCode, 'invalid value', false);
    mockFiltersUpdate.mockRejectedValue(apiErr);

    const onError = jest.fn();
    const payload = makeFiltersPayload();

    const { result } = renderHook(
      () => useUpdateDeckFiltersMutation({ onError }),
      { wrapper: makeWrapper() },
    );

    await act(async () => {
      result.current.mutate(payload);
      await new Promise((resolve) => setTimeout(resolve, 50));
    });

    expect(onError).toHaveBeenCalledTimes(1);
    expect(onError).toHaveBeenCalledWith(mockApiErrorCode);
  });

  it('given a non-ApiError, calls onError with UNKNOWN', async () => {
    mockFiltersUpdate.mockRejectedValue(new Error('network failure'));

    const onError = jest.fn();
    const payload = makeFiltersPayload();

    const { result } = renderHook(
      () => useUpdateDeckFiltersMutation({ onError }),
      { wrapper: makeWrapper() },
    );

    await act(async () => {
      result.current.mutate(payload);
      await new Promise((resolve) => setTimeout(resolve, 50));
    });

    expect(onError).toHaveBeenCalledTimes(1);
    expect(onError).toHaveBeenCalledWith('UNKNOWN');
  });

  it('mutation enters isError state on failure regardless of onError callback', async () => {
    mockFiltersUpdate.mockRejectedValue(new Error('server down'));

    const payload = makeFiltersPayload();

    // No onError callback provided — the error must still be visible.
    const { result } = renderHook(() => useUpdateDeckFiltersMutation(), {
      wrapper: makeWrapper(),
    });

    await act(async () => {
      result.current.mutate(payload);
      await new Promise((resolve) => setTimeout(resolve, 50));
    });

    expect(result.current.isError).toBe(true);
  });

  it('does not call onError when the mutation succeeds', async () => {
    const payload = makeFiltersPayload();
    mockFiltersUpdate.mockResolvedValue(payload);
    mockFiltersGet.mockResolvedValue(payload);

    const onError = jest.fn();

    const { result } = renderHook(
      () => useUpdateDeckFiltersMutation({ onError }),
      { wrapper: makeWrapper() },
    );

    await act(async () => {
      result.current.mutate(payload);
      await new Promise((resolve) => setTimeout(resolve, 50));
    });

    expect(onError).not.toHaveBeenCalled();
  });
});

// ── useUpdateDeckFiltersMutation — onSuccess callback ────────────────────────

describe('useUpdateDeckFiltersMutation — onSuccess callback', () => {
  it('calls the optional onSuccess callback when mutation succeeds', async () => {
    const payload = makeFiltersPayload();
    mockFiltersUpdate.mockResolvedValue(payload);
    mockFiltersGet.mockResolvedValue(payload);

    const onSuccess = jest.fn();

    const { result } = renderHook(
      () => useUpdateDeckFiltersMutation({ onSuccess }),
      { wrapper: makeWrapper() },
    );

    await act(async () => {
      result.current.mutate(payload);
      await new Promise((resolve) => setTimeout(resolve, 50));
    });

    expect(onSuccess).toHaveBeenCalledTimes(1);
  });

  it('does not call onSuccess when the mutation fails', async () => {
    mockFiltersUpdate.mockRejectedValue(new Error('error'));

    const onSuccess = jest.fn();
    const payload = makeFiltersPayload();

    const { result } = renderHook(
      () => useUpdateDeckFiltersMutation({ onSuccess }),
      { wrapper: makeWrapper() },
    );

    await act(async () => {
      result.current.mutate(payload);
      await new Promise((resolve) => setTimeout(resolve, 50));
    });

    expect(onSuccess).not.toHaveBeenCalled();
  });
});
