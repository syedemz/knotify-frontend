/**
 * Tests for AccountSection — Log out + Delete account actions.
 */

import React from 'react';
import { Alert } from 'react-native';
import { render, screen, fireEvent } from '@testing-library/react-native';
import { ThemeProvider } from '@/theme';

const mockSignOut = jest.fn().mockResolvedValue(undefined);
jest.mock('@/state/auth/AuthProvider', () => ({
  useAuth: () => ({ signOut: (...a: unknown[]) => mockSignOut(...a) }),
}));

const mockDeleteAccount = jest.fn();
let mockIsDeleting = false;
jest.mock('@/features/profile/useDeleteAccount', () => ({
  useDeleteAccount: () => ({
    deleteAccount: (...a: unknown[]) => mockDeleteAccount(...a),
    isDeleting: mockIsDeleting,
  }),
}));

import { AccountSection } from '@/features/profile/components/AccountSection';

function renderSection() {
  return render(<AccountSection />, {
    wrapper: ({ children }: { children: React.ReactNode }) => (
      <ThemeProvider>{children}</ThemeProvider>
    ),
  });
}

beforeEach(() => {
  jest.clearAllMocks();
  mockIsDeleting = false;
});

describe('AccountSection delete account', () => {
  it('given the section, then a Delete account button is shown', () => {
    renderSection();
    expect(screen.getByTestId('account-delete-btn')).toBeTruthy();
  });

  it('given a tap, then a destructive confirmation shows and nothing is deleted yet', () => {
    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    renderSection();

    fireEvent.press(screen.getByTestId('account-delete-btn'));

    expect(alertSpy).toHaveBeenCalledTimes(1);
    const [title, message, buttons] = alertSpy.mock.calls[0] as [string, string, Array<{ text: string; style?: string }>];
    expect(title).toBe('Delete your account?');
    expect(message).toContain("This can't be undone.");
    expect(buttons.map((b) => b.text)).toEqual(['Cancel', 'Delete account']);
    expect(buttons[1]?.style).toBe('destructive');
    expect(mockDeleteAccount).not.toHaveBeenCalled();
  });

  it('given the user confirms, then deleteAccount runs', () => {
    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    renderSection();
    fireEvent.press(screen.getByTestId('account-delete-btn'));
    const buttons = alertSpy.mock.calls[0]?.[2] as Array<{ onPress?: () => void }>;

    buttons[1]?.onPress?.();

    expect(mockDeleteAccount).toHaveBeenCalledTimes(1);
  });

  it('given a deletion in flight, then both buttons are disabled', () => {
    mockIsDeleting = true;
    renderSection();
    expect(screen.getByTestId('account-delete-btn').props.accessibilityState.disabled).toBe(true);
    expect(screen.getByTestId('account-logout-btn').props.accessibilityState.disabled).toBe(true);
  });
});
