/**
 * Tests for `useDeleteAccount` — soft-delete the signed-in account, then end
 * the local session.
 */

import React from 'react';
import { renderHook, act, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const mockDeleteAccount = jest.fn();
jest.mock('@/services/api/endpoints', () => ({
  profileApi: { deleteAccount: (...a: unknown[]) => mockDeleteAccount(...a) },
}));

const mockSignOut = jest.fn();
jest.mock('@/state/auth/AuthProvider', () => ({
  useAuth: () => ({ signOut: (...a: unknown[]) => mockSignOut(...a) }),
}));

const mockShowToast = jest.fn();
jest.mock('@/state/toast/toastBus', () => ({
  showToast: (...a: unknown[]) => mockShowToast(...a),
}));

import { useDeleteAccount } from '@/features/profile/useDeleteAccount';

function wrapper({ children }: { children: React.ReactNode }) {
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  return React.createElement(QueryClientProvider, { client }, children);
}

beforeEach(() => {
  jest.clearAllMocks();
  mockSignOut.mockResolvedValue(undefined);
});

describe('useDeleteAccount', () => {
  it('given the backend accepts the deletion, when run, then it signs out locally and toasts success', async () => {
    mockDeleteAccount.mockResolvedValue({ executionArn: 'arn' });
    const { result } = renderHook(() => useDeleteAccount(), { wrapper });

    await act(async () => {
      result.current.deleteAccount();
    });

    await waitFor(() => expect(mockSignOut).toHaveBeenCalledTimes(1));
    expect(mockDeleteAccount).toHaveBeenCalledTimes(1);
    expect(mockShowToast).toHaveBeenCalledWith('Your account has been deleted.', 'success');
  });

  it('given the remote sign-out fails after deletion, then the user still sees the success toast', async () => {
    mockDeleteAccount.mockResolvedValue({ executionArn: 'arn' });
    mockSignOut.mockRejectedValue(new Error('NotAuthorizedException'));
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    const { result } = renderHook(() => useDeleteAccount(), { wrapper });

    await act(async () => {
      result.current.deleteAccount();
    });

    await waitFor(() =>
      expect(mockShowToast).toHaveBeenCalledWith('Your account has been deleted.', 'success'),
    );
    warn.mockRestore();
  });

  it('given the backend rejects, then the user stays signed in and an error toast shows', async () => {
    mockDeleteAccount.mockRejectedValue(new Error('500'));
    const { result } = renderHook(() => useDeleteAccount(), { wrapper });

    await act(async () => {
      result.current.deleteAccount();
    });

    await waitFor(() =>
      expect(mockShowToast).toHaveBeenCalledWith(
        "Couldn't delete your account. Please try again.",
        'error',
      ),
    );
    expect(mockSignOut).not.toHaveBeenCalled();
  });

  it('given a deletion in flight, then isDeleting is true', async () => {
    let resolve!: (v: unknown) => void;
    mockDeleteAccount.mockReturnValue(new Promise((r) => { resolve = r; }));
    const { result } = renderHook(() => useDeleteAccount(), { wrapper });

    act(() => {
      result.current.deleteAccount();
    });
    await waitFor(() => expect(result.current.isDeleting).toBe(true));

    await act(async () => {
      resolve({ executionArn: 'arn' });
    });
  });
});
