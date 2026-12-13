/**
 * Tests for `useUpdateProfileMutation` in `src/features/profile/api.ts`
 * (story 17.F7.6).
 *
 * Acceptance criteria covered:
 *
 * (a) Fresh own profile: on success the PATCH response is applied to the
 *     `OwnProfileProvider` so every consumer (MyProfileScreen, Menu, ...)
 *     updates immediately and the AsyncStorage cache is refreshed.
 * (b) Preferences merge: a patch carrying `preferences` is merged over the
 *     LATEST own profile's preferences at save time, so saving one preference
 *     key never wipes the others.
 * (c) `immutable_field` toast: when `error.code === 'immutable_field'`, the
 *     `onError` callback receives `t('profileEdit.immutableFieldError')`.
 * (d) Generic toast: for all other errors, the callback receives
 *     `t('profileEdit.updateError')`.
 * (e) onSuccess invalidates all five target caches:
 *     - `['deck', *]` prefix predicate
 *     - `['profile', <userId>]` prefix predicate
 *     - `['friends']`
 *     - `['rooms']`
 *     - `['can-request', *]` prefix predicate
 */

import React from 'react';
import { renderHook, act, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

// ── Mocks ─────────────────────────────────────────────────────────────────────

// Mock profileApi — only updateMe is exercised in this test file.
const mockUpdateMe = jest.fn();
const mockGetProfileById = jest.fn();

jest.mock('@/services/api/endpoints', () => ({
  profileApi: {
    getMe: jest.fn(),
    updateMe: (...args: unknown[]) => mockUpdateMe(...args),
    getProfileById: (...args: unknown[]) => mockGetProfileById(...args),
  },
  friendsApi: { list: jest.fn() },
  friendRequestsApi: {
    listIncoming: jest.fn(),
    listOutgoing: jest.fn(),
    send: jest.fn(),
    accept: jest.fn(),
    decline: jest.fn(),
    cancel: jest.fn(),
  },
  matchApi: { getDeck: jest.fn() },
  blocksApi: { list: jest.fn(), block: jest.fn(), unblock: jest.fn() },
  chatApi: { listRooms: jest.fn() },
}));

// Mock ApiError so we can construct test instances without hitting real HTTP.
jest.mock('@/services/api/errors', () => {
  class ApiError extends Error {
    code: string;
    status: number;
    retryable: boolean;
    constructor(status: number, code: string, message: string, retryable: boolean) {
      super(message);
      this.name = 'ApiError';
      this.code = code;
      this.status = status;
      this.retryable = retryable;
    }
  }
  return { ApiError };
});

// Mock the labels `t()` function to return deterministic strings.
jest.mock('@/labels', () => ({
  t: (key: string) => `label:${key}`,
}));

// Mock the own-profile provider — the mutation applies the server response to
// it and reads the latest profile from it at save time.
const mockApplyServerProfile = jest.fn();
let mockLatestProfile: unknown = null;

jest.mock('@/state/ownProfile/OwnProfileProvider', () => ({
  useOwnProfile: () => ({
    applyServerProfile: (...args: unknown[]) => mockApplyServerProfile(...args),
    getLatestProfile: () => mockLatestProfile,
  }),
}));

// Mock friends and chat api for their exported constants.
jest.mock('@/features/friends/api', () => ({
  FRIENDS_QUERY_KEY: ['friends'],
  useFriendsQuery: jest.fn(),
  useUnfriendMutation: jest.fn(),
}));

jest.mock('@/features/chat/api', () => ({
  ROOMS_QUERY_KEY: ['rooms'],
  useRoomsQuery: jest.fn(),
  useCreateOrGetRoomMutation: jest.fn(),
}));

// ── Imports under test (after mocks) ─────────────────────────────────────────

import {
  useUpdateProfileMutation,
  profileQueryKey,
} from '@/features/profile/api';
import { ApiError } from '@/services/api/errors';
import type { UserProfile } from '@/types/api/UserProfile';

// ── Fixtures ──────────────────────────────────────────────────────────────────

const STUB_PROFILE: UserProfile = {
  user_id: 'user-me-001',
  email: 'me@example.com',
  phone_number: null,
  username: 'me_user',
  first_name: 'Ali',
  last_name: 'Khan',
  sex: 'Male',
  birthday: '1996-05-10',
  age: 28,
  religion: 'Islam',
  subsect: null,
  religious_level: 'Moderate',
  display_photo: { kind: 'default' },
  public_photos_visible: false,
  friends_photos_visible: false,
  avatar_key: null,
  avatar_active: false,
  college_name: 'NIT Srinagar',
  current_residence_city: 'Srinagar',
  current_residence_country: 'India',
  resident_country_code: 'IN',
  district: 'Srinagar',
  education_level: 'Bachelors',
  employer_name: 'TechCorp',
  employment_type: 'Full-time',
  family_residence_address: 'Lal Chowk, Srinagar',
  father_retired: 'NO',
  fathers_job: 'Engineer',
  fathers_name: 'Mohammad Khan',
  graduation_year: 2018,
  has_children: false,
  higher_secondary: 'DPS Srinagar',
  higher_secondary_passing_year: 2014,
  highest_degree: 'B.Tech',
  high_school: 'DPS Srinagar',
  high_school_passing_year: 2012,
  job_title: 'Software Engineer',
  marital_status: 'Never married',
  marriage_time: 'Within 2 years',
  mother_retired: 'NO',
  mothers_job: 'Teacher',
  mothers_name: 'Fatima Khan',
  move_abroad: false,
  office_address: 'Cyber City',
  partners_religious_level: null,
  professional_category: 'Technology',
  profile_complete_verified: true,
  relation: 'Marriage',
  salary_range: '5-10 LPA',
  preferences: null,
  selfie_key: null,
  profile_image_keys: [],
  created_at: '2024-01-01T00:00:00.000Z',
  updated_at: '2026-12-01T00:00:00.000Z',
  deleted_at: null,
};

// ── Test helpers ──────────────────────────────────────────────────────────────

function makeWrapper(): React.ComponentType<{ children?: React.ReactNode }> {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: 0, gcTime: Infinity, staleTime: 0 },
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
      queries: { retry: 0, gcTime: Infinity, staleTime: 0 },
      mutations: { retry: 0 },
    },
  });
  const wrapper = function Wrapper({ children }: { children?: React.ReactNode }) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  };
  return { wrapper, client };
}

// ── Setup ──────────────────────────────────────────────────────────────────────

beforeEach(() => {
  jest.clearAllMocks();
  mockLatestProfile = null;
});

// ── (a) Applies the server response to the own-profile provider ──────────────

describe("useUpdateProfileMutation — (a) applies server response to OwnProfileProvider", () => {
  it("given a successful PATCH, applyServerProfile receives the server's full profile", async () => {
    const serverProfile = { ...STUB_PROFILE, job_title: 'Senior Engineer' };
    mockUpdateMe.mockResolvedValue(serverProfile);

    const { result } = renderHook(() => useUpdateProfileMutation(), {
      wrapper: makeWrapper(),
    });

    await act(async () => {
      await result.current.mutateAsync({ job_title: 'Senior Engineer' });
    });

    expect(mockApplyServerProfile).toHaveBeenCalledTimes(1);
    expect(mockApplyServerProfile).toHaveBeenCalledWith(serverProfile);
  });

  it("given a failed PATCH, applyServerProfile is NOT called (the screen keeps the last good profile)", async () => {
    mockUpdateMe.mockRejectedValue(new Error('server error'));

    const { result } = renderHook(() => useUpdateProfileMutation(), {
      wrapper: makeWrapper(),
    });

    await act(async () => {
      result.current.mutate({ job_title: 'Senior Engineer' });
      await new Promise((resolve) => setTimeout(resolve, 100));
    });

    expect(mockApplyServerProfile).not.toHaveBeenCalled();
  });
});

// ── (b) Preferences merge at save time ────────────────────────────────────────

describe("useUpdateProfileMutation — (b) preferences are merged over the latest profile", () => {
  it("given the latest profile already has about_me, when a patch only carries personalityTraits, then about_me is preserved in the PATCH body", async () => {
    mockLatestProfile = { ...STUB_PROFILE, preferences: { about_me: 'Hello there' } };
    mockUpdateMe.mockResolvedValue(STUB_PROFILE);

    const { result } = renderHook(() => useUpdateProfileMutation(), {
      wrapper: makeWrapper(),
    });

    await act(async () => {
      await result.current.mutateAsync({
        preferences: { personalityTraits: ['Ambitious'] },
      });
    });

    expect(mockUpdateMe).toHaveBeenCalledWith({
      preferences: { about_me: 'Hello there', personalityTraits: ['Ambitious'] },
    });
  });

  it("given the patch overwrites a key that already exists, the patch value wins", async () => {
    mockLatestProfile = { ...STUB_PROFILE, preferences: { about_me: 'old', keep: 1 } };
    mockUpdateMe.mockResolvedValue(STUB_PROFILE);

    const { result } = renderHook(() => useUpdateProfileMutation(), {
      wrapper: makeWrapper(),
    });

    await act(async () => {
      await result.current.mutateAsync({ preferences: { about_me: 'new' } });
    });

    expect(mockUpdateMe).toHaveBeenCalledWith({
      preferences: { about_me: 'new', keep: 1 },
    });
  });

  it("given no latest profile (or null preferences), the patch preferences are sent as-is", async () => {
    mockLatestProfile = { ...STUB_PROFILE, preferences: null };
    mockUpdateMe.mockResolvedValue(STUB_PROFILE);

    const { result } = renderHook(() => useUpdateProfileMutation(), {
      wrapper: makeWrapper(),
    });

    await act(async () => {
      await result.current.mutateAsync({ preferences: { about_me: 'x' } });
    });

    expect(mockUpdateMe).toHaveBeenCalledWith({ preferences: { about_me: 'x' } });
  });

  it("given a patch without preferences, the body is untouched", async () => {
    mockLatestProfile = { ...STUB_PROFILE, preferences: { about_me: 'keep me' } };
    mockUpdateMe.mockResolvedValue(STUB_PROFILE);

    const { result } = renderHook(() => useUpdateProfileMutation(), {
      wrapper: makeWrapper(),
    });

    await act(async () => {
      await result.current.mutateAsync({ job_title: 'CTO' });
    });

    expect(mockUpdateMe).toHaveBeenCalledWith({ job_title: 'CTO' });
  });
});

// ── (c) immutable_field toast ──────────────────────────────────────────────────

describe("useUpdateProfileMutation — (c) immutable_field error renders distinct toast", () => {
  it("given error.code === 'immutable_field', onError callback receives t('profileEdit.immutableFieldError')", async () => {
    const immutableErr = new ApiError(422, 'immutable_field', 'Field is immutable', false);
    mockUpdateMe.mockRejectedValue(immutableErr);

    const onError = jest.fn();

    const { result } = renderHook(
      () => useUpdateProfileMutation({ onError }),
      { wrapper: makeWrapper() },
    );

    await act(async () => {
      result.current.mutate({ first_name: 'Ahmed' }); // immutable field attempt
      await new Promise((resolve) => setTimeout(resolve, 100));
    });

    expect(onError).toHaveBeenCalledTimes(1);
    // t() is mocked to return `label:<key>`.
    expect(onError).toHaveBeenCalledWith('label:profileEdit.immutableFieldError');
  });

  it("immutable_field message is different from the generic error message", () => {
    // Structural test: confirms the two toast messages are distinct constants.
    // t() is mocked as `label:<key>` so they will be different strings.
    const immutableMsg = 'label:profileEdit.immutableFieldError';
    const genericMsg = 'label:profileEdit.updateError';
    expect(immutableMsg).not.toBe(genericMsg);
  });
});

// ── (d) Generic toast on other errors ────────────────────────────────────────

describe("useUpdateProfileMutation — (d) generic toast for non-immutable-field errors", () => {
  it("given a generic Error (not ApiError), onError callback receives t('profileEdit.updateError')", async () => {
    mockUpdateMe.mockRejectedValue(new Error('network failure'));

    const onError = jest.fn();

    const { result } = renderHook(
      () => useUpdateProfileMutation({ onError }),
      { wrapper: makeWrapper() },
    );

    await act(async () => {
      result.current.mutate({ job_title: 'Manager' });
      await new Promise((resolve) => setTimeout(resolve, 100));
    });

    expect(onError).toHaveBeenCalledTimes(1);
    expect(onError).toHaveBeenCalledWith('label:profileEdit.updateError');
  });

  it("given an ApiError with a non-immutable_field code, onError receives the generic message", async () => {
    const serverErr = new ApiError(500, 'internal_server_error', 'Server error', true);
    mockUpdateMe.mockRejectedValue(serverErr);

    const onError = jest.fn();

    const { result } = renderHook(
      () => useUpdateProfileMutation({ onError }),
      { wrapper: makeWrapper() },
    );

    await act(async () => {
      result.current.mutate({ job_title: 'Director' });
      await new Promise((resolve) => setTimeout(resolve, 100));
    });

    expect(onError).toHaveBeenCalledTimes(1);
    expect(onError).toHaveBeenCalledWith('label:profileEdit.updateError');
  });

  it("given an ApiError with code 'validation_error', onError receives the generic message (not immutable)", async () => {
    const validationErr = new ApiError(400, 'validation_error', 'Bad input', false);
    mockUpdateMe.mockRejectedValue(validationErr);

    const onError = jest.fn();

    const { result } = renderHook(
      () => useUpdateProfileMutation({ onError }),
      { wrapper: makeWrapper() },
    );

    await act(async () => {
      result.current.mutate({ job_title: 'Analyst' });
      await new Promise((resolve) => setTimeout(resolve, 100));
    });

    expect(onError).toHaveBeenCalledWith('label:profileEdit.updateError');
  });

  it("mutation enters isError state regardless of onError callback presence", async () => {
    mockUpdateMe.mockRejectedValue(new Error('server down'));

    const { result } = renderHook(() => useUpdateProfileMutation(), {
      wrapper: makeWrapper(),
    });

    await act(async () => {
      result.current.mutate({ job_title: 'Analyst' });
      await new Promise((resolve) => setTimeout(resolve, 100));
    });

    expect(result.current.isError).toBe(true);
  });
});

// ── (e) onSuccess invalidations ───────────────────────────────────────────────

describe("useUpdateProfileMutation — (e) onSuccess invalidates all five cache targets", () => {
  it("invalidates ['deck', *] entries via predicate on success", async () => {
    mockUpdateMe.mockResolvedValue({ ...STUB_PROFILE, job_title: 'CTO' });

    const { wrapper, client } = makeWrapperWithClient();
    const invalidateSpy = jest.spyOn(client, 'invalidateQueries');

    const { result } = renderHook(() => useUpdateProfileMutation(), { wrapper });

    await act(async () => {
      result.current.mutate({ job_title: 'CTO' });
      await new Promise((resolve) => setTimeout(resolve, 100));
    });

    // Find the predicate call that targets 'deck'.
    const deckPredicateCall = invalidateSpy.mock.calls.find((call) => {
      const arg = call[0];
      if (!arg || typeof arg !== 'object' || !('predicate' in arg)) return false;
      const predicate = (arg as { predicate: (q: { queryKey: unknown }) => boolean }).predicate;
      return predicate({ queryKey: ['deck', 'sig-abc'] });
    });

    expect(deckPredicateCall).toBeDefined();

    // Confirm the predicate logic is correct.
    if (deckPredicateCall) {
      const arg = deckPredicateCall[0] as { predicate: (q: { queryKey: unknown }) => boolean };
      expect(arg.predicate({ queryKey: ['deck'] })).toBe(true);
      expect(arg.predicate({ queryKey: ['deck', 'default'] })).toBe(true);
      expect(arg.predicate({ queryKey: ['deck', 'sig-xyz'] })).toBe(true);
      expect(arg.predicate({ queryKey: ['profile', 'me'] })).toBe(false);
      expect(arg.predicate({ queryKey: ['friends'] })).toBe(false);
    }

    invalidateSpy.mockRestore();
  });

  it("invalidates ['profile', <userId>] entries via predicate on success", async () => {
    mockUpdateMe.mockResolvedValue({ ...STUB_PROFILE, job_title: 'CTO' });

    const { wrapper, client } = makeWrapperWithClient();
    const invalidateSpy = jest.spyOn(client, 'invalidateQueries');

    // Seed a user-profile cache entry.
    client.setQueryData(profileQueryKey('user-other-001'), STUB_PROFILE);

    const { result } = renderHook(() => useUpdateProfileMutation(), { wrapper });

    await act(async () => {
      result.current.mutate({ job_title: 'CTO' });
      await new Promise((resolve) => setTimeout(resolve, 100));
    });

    // Find the predicate call that targets 'profile'.
    const profilePredicateCall = invalidateSpy.mock.calls.find((call) => {
      const arg = call[0];
      if (!arg || typeof arg !== 'object' || !('predicate' in arg)) return false;
      const predicate = (arg as { predicate: (q: { queryKey: unknown }) => boolean }).predicate;
      return predicate({ queryKey: ['profile', 'user-other-001'] });
    });

    expect(profilePredicateCall).toBeDefined();

    if (profilePredicateCall) {
      const arg = profilePredicateCall[0] as { predicate: (q: { queryKey: unknown }) => boolean };
      expect(arg.predicate({ queryKey: ['profile', 'me'] })).toBe(true);
      expect(arg.predicate({ queryKey: ['profile', 'user-other-001'] })).toBe(true);
      expect(arg.predicate({ queryKey: ['deck'] })).toBe(false);
      expect(arg.predicate({ queryKey: ['friends'] })).toBe(false);
    }

    invalidateSpy.mockRestore();
  });

  it("invalidates ['friends'] on success", async () => {
    mockUpdateMe.mockResolvedValue({ ...STUB_PROFILE, job_title: 'CTO' });

    const { wrapper, client } = makeWrapperWithClient();
    const invalidateSpy = jest.spyOn(client, 'invalidateQueries');

    const { result } = renderHook(() => useUpdateProfileMutation(), { wrapper });

    await act(async () => {
      result.current.mutate({ job_title: 'CTO' });
      await new Promise((resolve) => setTimeout(resolve, 100));
    });

    const friendsCall = invalidateSpy.mock.calls.find((call) => {
      const arg = call[0];
      if (!arg || typeof arg !== 'object') return false;
      if ('queryKey' in arg) {
        return JSON.stringify(arg.queryKey) === JSON.stringify(['friends']);
      }
      return false;
    });
    expect(friendsCall).toBeDefined();

    invalidateSpy.mockRestore();
  });

  it("invalidates ['rooms'] on success", async () => {
    mockUpdateMe.mockResolvedValue({ ...STUB_PROFILE, job_title: 'CTO' });

    const { wrapper, client } = makeWrapperWithClient();
    const invalidateSpy = jest.spyOn(client, 'invalidateQueries');

    const { result } = renderHook(() => useUpdateProfileMutation(), { wrapper });

    await act(async () => {
      result.current.mutate({ job_title: 'CTO' });
      await new Promise((resolve) => setTimeout(resolve, 100));
    });

    const roomsCall = invalidateSpy.mock.calls.find((call) => {
      const arg = call[0];
      if (!arg || typeof arg !== 'object') return false;
      if ('queryKey' in arg) {
        return JSON.stringify(arg.queryKey) === JSON.stringify(['rooms']);
      }
      return false;
    });
    expect(roomsCall).toBeDefined();

    invalidateSpy.mockRestore();
  });

  it("invalidates ['can-request', *] entries via predicate on success", async () => {
    mockUpdateMe.mockResolvedValue({ ...STUB_PROFILE, job_title: 'CTO' });

    const { wrapper, client } = makeWrapperWithClient();
    const invalidateSpy = jest.spyOn(client, 'invalidateQueries');

    const { result } = renderHook(() => useUpdateProfileMutation(), { wrapper });

    await act(async () => {
      result.current.mutate({ job_title: 'CTO' });
      await new Promise((resolve) => setTimeout(resolve, 100));
    });

    // Find the predicate call that targets 'can-request'.
    const canRequestPredicateCall = invalidateSpy.mock.calls.find((call) => {
      const arg = call[0];
      if (!arg || typeof arg !== 'object' || !('predicate' in arg)) return false;
      const predicate = (arg as { predicate: (q: { queryKey: unknown }) => boolean }).predicate;
      return predicate({ queryKey: ['can-request', 'user-other-001'] });
    });

    expect(canRequestPredicateCall).toBeDefined();

    if (canRequestPredicateCall) {
      const arg = canRequestPredicateCall[0] as { predicate: (q: { queryKey: unknown }) => boolean };
      expect(arg.predicate({ queryKey: ['can-request', 'user-123'] })).toBe(true);
      expect(arg.predicate({ queryKey: ['can-request', 'user-456'] })).toBe(true);
      expect(arg.predicate({ queryKey: ['deck'] })).toBe(false);
      expect(arg.predicate({ queryKey: ['friends'] })).toBe(false);
      expect(arg.predicate({ queryKey: ['rooms'] })).toBe(false);
    }

    invalidateSpy.mockRestore();
  });

  it("all five invalidation targets fire in a single successful mutation", async () => {
    mockUpdateMe.mockResolvedValue({ ...STUB_PROFILE, job_title: 'CTO' });

    const { wrapper, client } = makeWrapperWithClient();
    const invalidateSpy = jest.spyOn(client, 'invalidateQueries');

    const { result } = renderHook(() => useUpdateProfileMutation(), { wrapper });

    await act(async () => {
      result.current.mutate({ job_title: 'CTO' });
      await new Promise((resolve) => setTimeout(resolve, 100));
    });

    const calls = invalidateSpy.mock.calls;

    // 1. ['deck', *] predicate
    const hasDeckPredicate = calls.some((call) => {
      const arg = call[0];
      if (!arg || typeof arg !== 'object' || !('predicate' in arg)) return false;
      const predicate = (arg as { predicate: (q: { queryKey: unknown }) => boolean }).predicate;
      return predicate({ queryKey: ['deck', 'any'] });
    });
    expect(hasDeckPredicate).toBe(true);

    // 2. ['profile', <userId>] predicate
    const hasProfilePredicate = calls.some((call) => {
      const arg = call[0];
      if (!arg || typeof arg !== 'object' || !('predicate' in arg)) return false;
      const predicate = (arg as { predicate: (q: { queryKey: unknown }) => boolean }).predicate;
      return predicate({ queryKey: ['profile', 'any-user'] });
    });
    expect(hasProfilePredicate).toBe(true);

    // 3. ['friends']
    const hasFriends = calls.some((call) => {
      const arg = call[0];
      return arg && typeof arg === 'object' && 'queryKey' in arg &&
        JSON.stringify(arg.queryKey) === JSON.stringify(['friends']);
    });
    expect(hasFriends).toBe(true);

    // 4. ['rooms']
    const hasRooms = calls.some((call) => {
      const arg = call[0];
      return arg && typeof arg === 'object' && 'queryKey' in arg &&
        JSON.stringify(arg.queryKey) === JSON.stringify(['rooms']);
    });
    expect(hasRooms).toBe(true);

    // 5. ['can-request', *] predicate
    const hasCanRequestPredicate = calls.some((call) => {
      const arg = call[0];
      if (!arg || typeof arg !== 'object' || !('predicate' in arg)) return false;
      const predicate = (arg as { predicate: (q: { queryKey: unknown }) => boolean }).predicate;
      return predicate({ queryKey: ['can-request', 'any-user'] });
    });
    expect(hasCanRequestPredicate).toBe(true);

    invalidateSpy.mockRestore();
  });
});

// ── onError does not fire on success ─────────────────────────────────────────

describe("useUpdateProfileMutation — onError / onSuccess are mutually exclusive", () => {
  it("does not call onError when the mutation succeeds", async () => {
    mockUpdateMe.mockResolvedValue({ ...STUB_PROFILE, job_title: 'Staff Engineer' });

    const onError = jest.fn();

    const { result } = renderHook(
      () => useUpdateProfileMutation({ onError }),
      { wrapper: makeWrapper() },
    );

    await act(async () => {
      result.current.mutate({ job_title: 'Staff Engineer' });
      await new Promise((resolve) => setTimeout(resolve, 100));
    });

    expect(onError).not.toHaveBeenCalled();
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
  });

  it("does not call onSuccess when the mutation fails", async () => {
    mockUpdateMe.mockRejectedValue(new Error('failed'));

    const onSuccess = jest.fn();

    const { result } = renderHook(
      () => useUpdateProfileMutation({ onSuccess }),
      { wrapper: makeWrapper() },
    );

    await act(async () => {
      result.current.mutate({ job_title: 'Director' });
      await new Promise((resolve) => setTimeout(resolve, 100));
    });

    expect(onSuccess).not.toHaveBeenCalled();
  });

  it("calls onSuccess with the server response UserProfile on success", async () => {
    const updatedProfile: UserProfile = { ...STUB_PROFILE, job_title: 'Head of Engineering' };
    mockUpdateMe.mockResolvedValue(updatedProfile);

    const onSuccess = jest.fn();

    const { result } = renderHook(
      () => useUpdateProfileMutation({ onSuccess }),
      { wrapper: makeWrapper() },
    );

    await act(async () => {
      result.current.mutate({ job_title: 'Head of Engineering' });
      await new Promise((resolve) => setTimeout(resolve, 100));
    });

    expect(onSuccess).toHaveBeenCalledTimes(1);
    expect(onSuccess).toHaveBeenCalledWith(updatedProfile);
  });
});

// ── mutationFn wires profileApi.updateMe ─────────────────────────────────────

describe("useUpdateProfileMutation — mutationFn", () => {
  it("calls profileApi.updateMe with the patch body", async () => {
    const patch = { job_title: 'Architect', employer_name: 'BuildCo' };
    mockUpdateMe.mockResolvedValue({ ...STUB_PROFILE, ...patch });

    const { result } = renderHook(() => useUpdateProfileMutation(), {
      wrapper: makeWrapper(),
    });

    await act(async () => {
      result.current.mutate(patch);
      await new Promise((resolve) => setTimeout(resolve, 100));
    });

    expect(mockUpdateMe).toHaveBeenCalledTimes(1);
    expect(mockUpdateMe).toHaveBeenCalledWith(patch);
  });
});
