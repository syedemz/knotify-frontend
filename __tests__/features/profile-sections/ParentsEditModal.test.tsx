/**
 * Tests for ParentsEditModal (story 17.F7.4).
 *
 * AC coverage:
 * (a) Locked rows render with correct cached values (fathers_name, mothers_name).
 * (b) Locked rows show tooltip on tap.
 * (c) Editable fields fire mutation with correct diff on Save.
 * (d) Cancel does NOT fire mutation.
 * (e) Save button disabled when no editable field is dirty.
 * (f) Locked fields (fathers_name, mothers_name) are NOT included in mutation payload.
 */

/* eslint-disable @typescript-eslint/no-explicit-any, @typescript-eslint/no-require-imports */

import React from 'react';
import { render, screen, fireEvent, act } from '@testing-library/react-native';
import { ThemeProvider } from '@/theme';
import { ParentsEditModal } from '@/features/profile-sections/sections/ParentsEditModal';

// ── Mocks ─────────────────────────────────────────────────────────────────────

jest.mock('expo-blur', () => {
  const Rct = require('react') as typeof import('react');
  const RN = require('react-native') as typeof import('react-native');
  return {
    BlurView: function (props: any) {
      return Rct.createElement(RN.View, { style: props.style }, props.children);
    },
  };
});

// Use the same stable-ref pattern as AboutMeEditModal.test.tsx.
// Variable names must start with 'mock' (case-insensitive) to be allowed inside jest.mock factories.
jest.mock('@/features/profile/api', () => {
  const mockStableProfile = {
    fathers_name: 'Khalid Khan',
    mothers_name: 'Samina Khan',
    fathers_job: 'Retired Teacher',
    mothers_job: 'Homemaker',
    father_retired: 'YES',
    mother_retired: 'NO',
  };
  const mockMutateAsync = jest.fn().mockResolvedValue(undefined);
  return {
    __stableProfile: mockStableProfile,
    __mutateAsync: mockMutateAsync,
    useProfileQuery: jest.fn(() => ({ data: mockStableProfile, isLoading: false })),
    useUpdateProfileMutation: jest.fn(() => ({
      mutateAsync: mockMutateAsync,
      isPending: false,
    })),
    OWN_PROFILE_QUERY_KEY: ['profile', 'me'],
    profileQueryKey: (userId: string) => ['profile', userId],
  };
});

// The modals read the own profile from OwnProfileProvider (single source of
// truth); serve the same stable fixture the api mock exposes.
jest.mock('@/state/ownProfile/OwnProfileProvider', () => ({
  useOwnProfile: () => ({
    profile: (jest.requireMock('@/features/profile/api') as { __stableProfile: unknown }).__stableProfile,
  }),
}));

// ── Helpers ───────────────────────────────────────────────────────────────────

function getMock() {
  return jest.requireMock('@/features/profile/api') as {
    __mutateAsync: jest.Mock;
    useProfileQuery: jest.Mock;
    useUpdateProfileMutation: jest.Mock;
  };
}

function renderModal(visible = true, onClose = jest.fn()) {
  return render(
    <ThemeProvider>
      <ParentsEditModal visible={visible} onClose={onClose} />
    </ThemeProvider>,
  );
}

// ── Setup ─────────────────────────────────────────────────────────────────────

beforeEach(() => {
  getMock().__mutateAsync.mockClear();
});

// ── (a) Locked rows render with correct cached values ────────────────────────

describe('(a) locked rows render with correct cached values', () => {
  it('renders locked fathers_name row', () => {
    renderModal();
    expect(screen.getByTestId('locked-fathers-name')).toBeTruthy();
  });

  it('renders locked mothers_name row', () => {
    renderModal();
    expect(screen.getByTestId('locked-mothers-name')).toBeTruthy();
  });

  it('shows the fathers_name value from cache', () => {
    renderModal();
    expect(screen.getByText('Khalid Khan')).toBeTruthy();
  });

  it('shows the mothers_name value from cache', () => {
    renderModal();
    expect(screen.getByText('Samina Khan')).toBeTruthy();
  });

  it('renders Lock icons for both locked rows', () => {
    renderModal();
    expect(screen.getByTestId('locked-fathers-name-lock-icon')).toBeTruthy();
    expect(screen.getByTestId('locked-mothers-name-lock-icon')).toBeTruthy();
  });
});

// ── (b) Locked rows show tooltip on tap ───────────────────────────────────────

describe('(b) locked rows show tooltip on tap', () => {
  it('tapping fathers_name row shows tooltip', () => {
    renderModal();
    fireEvent.press(screen.getByTestId('locked-fathers-name'));
    expect(screen.getByTestId('locked-fathers-name-tooltip')).toBeTruthy();
  });

  it('tapping mothers_name row shows tooltip', () => {
    renderModal();
    fireEvent.press(screen.getByTestId('locked-mothers-name'));
    expect(screen.getByTestId('locked-mothers-name-tooltip')).toBeTruthy();
  });

  it('tooltip contains immutableTooltip text', () => {
    renderModal();
    fireEvent.press(screen.getByTestId('locked-fathers-name'));
    expect(
      screen.getByText("This can't be changed after registration."),
    ).toBeTruthy();
  });
});

// ── (c) Editable fields fire mutation with correct diff on Save ───────────────

describe('(c) editable fields fire mutation on Save', () => {
  it('changing fathers_job makes Save enabled', () => {
    renderModal();
    const input = screen.getByLabelText("Father's occupation");
    fireEvent.changeText(input, 'Engineer');
    expect(
      screen.getByTestId('edit-modal-save').props.accessibilityState?.disabled,
    ).toBe(false);
  });

  it('calls mutateAsync with fathers_job diff and closes on Save', async () => {
    const onClose = jest.fn();
    renderModal(true, onClose);
    fireEvent.changeText(screen.getByLabelText("Father's occupation"), 'Engineer');
    await act(async () => {
      fireEvent.press(screen.getByTestId('edit-modal-save'));
    });
    expect(getMock().__mutateAsync).toHaveBeenCalledWith(
      expect.objectContaining({ fathers_job: 'Engineer' }),
    );
    expect(onClose).toHaveBeenCalled();
  });

  it('calls mutateAsync with mothers_job diff', async () => {
    const onClose = jest.fn();
    renderModal(true, onClose);
    fireEvent.changeText(screen.getByLabelText("Mother's occupation"), 'Doctor');
    await act(async () => {
      fireEvent.press(screen.getByTestId('edit-modal-save'));
    });
    expect(getMock().__mutateAsync).toHaveBeenCalledWith(
      expect.objectContaining({ mothers_job: 'Doctor' }),
    );
  });
});

// ── (d) Cancel does NOT fire mutation ────────────────────────────────────────

describe('(d) Cancel does not fire mutation', () => {
  it('pressing Cancel calls onClose without calling mutateAsync', () => {
    const onClose = jest.fn();
    renderModal(true, onClose);
    fireEvent.press(screen.getByTestId('edit-modal-cancel'));
    expect(getMock().__mutateAsync).not.toHaveBeenCalled();
    expect(onClose).toHaveBeenCalled();
  });
});

// ── (e) Save button disabled when no dirty editable field ────────────────────

describe('(e) Save button disabled when no editable field is dirty', () => {
  it('Save button starts disabled (no changes)', () => {
    renderModal();
    expect(
      screen.getByTestId('edit-modal-save').props.accessibilityState?.disabled,
    ).toBe(true);
  });
});

// ── (f) Locked fields NOT in mutation payload ─────────────────────────────────

describe('(f) locked fields are never included in mutation payload', () => {
  it('mutation payload does not contain fathers_name', async () => {
    const onClose = jest.fn();
    renderModal(true, onClose);
    fireEvent.changeText(screen.getByLabelText("Father's occupation"), 'Engineer');
    await act(async () => {
      fireEvent.press(screen.getByTestId('edit-modal-save'));
    });
    const callArg = getMock().__mutateAsync.mock.calls[0][0] as Record<string, unknown>;
    expect(callArg).not.toHaveProperty('fathers_name');
  });

  it('mutation payload does not contain mothers_name', async () => {
    const onClose = jest.fn();
    renderModal(true, onClose);
    fireEvent.changeText(screen.getByLabelText("Father's occupation"), 'Engineer');
    await act(async () => {
      fireEvent.press(screen.getByTestId('edit-modal-save'));
    });
    const callArg = getMock().__mutateAsync.mock.calls[0][0] as Record<string, unknown>;
    expect(callArg).not.toHaveProperty('mothers_name');
  });
});
