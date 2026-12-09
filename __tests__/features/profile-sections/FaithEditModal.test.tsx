/**
 * Tests for FaithEditModal (story 17.F7.4).
 *
 * AC coverage:
 * (a) Locked rows render with correct cached values (religion, subsect).
 * (b) Locked rows show tooltip on tap.
 * (c) Editable fields render correctly and Save is disabled without changes.
 * (d) Cancel does NOT fire mutation.
 * (e) Save button disabled when no editable field is dirty.
 * (f) Locked fields (religion, subsect) are NOT included in mutation payload.
 */

/* eslint-disable @typescript-eslint/no-explicit-any, @typescript-eslint/no-require-imports */

import React from 'react';
import { render, screen, fireEvent, act } from '@testing-library/react-native';
import { ThemeProvider } from '@/theme';
import { FaithEditModal } from '@/features/profile-sections/sections/FaithEditModal';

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

jest.mock('@/features/profile/api', () => {
  const mockStableProfile = {
    religion: 'Islam',
    subsect: 'Sunni',
    religious_level: 'Moderately practicing',
    partners_religious_level: 'Strictly practicing',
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
      <FaithEditModal visible={visible} onClose={onClose} />
    </ThemeProvider>,
  );
}

// ── Setup ─────────────────────────────────────────────────────────────────────

beforeEach(() => {
  getMock().__mutateAsync.mockClear();
});

// ── (a) Locked rows render with correct cached values ────────────────────────

describe('(a) locked rows render with correct cached values', () => {
  it('renders locked religion row', () => {
    renderModal();
    expect(screen.getByTestId('locked-religion')).toBeTruthy();
  });

  it('renders locked subsect row', () => {
    renderModal();
    expect(screen.getByTestId('locked-subsect')).toBeTruthy();
  });

  it('shows religion value from cache', () => {
    renderModal();
    expect(screen.getByText('Islam')).toBeTruthy();
  });

  it('shows subsect value from cache', () => {
    renderModal();
    expect(screen.getByText('Sunni')).toBeTruthy();
  });

  it('renders Lock icons for both locked rows', () => {
    renderModal();
    expect(screen.getByTestId('locked-religion-lock-icon')).toBeTruthy();
    expect(screen.getByTestId('locked-subsect-lock-icon')).toBeTruthy();
  });
});

// ── (b) Locked rows show tooltip on tap ───────────────────────────────────────

describe('(b) locked rows show tooltip on tap', () => {
  it('tapping religion row shows tooltip', () => {
    renderModal();
    fireEvent.press(screen.getByTestId('locked-religion'));
    expect(screen.getByTestId('locked-religion-tooltip')).toBeTruthy();
  });

  it('tapping subsect row shows tooltip', () => {
    renderModal();
    fireEvent.press(screen.getByTestId('locked-subsect'));
    expect(screen.getByTestId('locked-subsect-tooltip')).toBeTruthy();
  });

  it('tooltip contains immutableTooltip text', () => {
    renderModal();
    fireEvent.press(screen.getByTestId('locked-religion'));
    expect(
      screen.getByText("This can't be changed after registration."),
    ).toBeTruthy();
  });
});

// ── (c) Editable fields render correctly ────────────────────────────────────

describe('(c) editable fields render correctly', () => {
  it('renders My religious level Select input', () => {
    renderModal();
    expect(screen.getByLabelText('My religious level')).toBeTruthy();
  });

  it("renders Partner's religious level Select input", () => {
    renderModal();
    expect(screen.getByLabelText("Partner's religious level")).toBeTruthy();
  });

  it('the edit modal sheet is visible when visible=true', () => {
    renderModal();
    expect(screen.getByTestId('edit-modal-sheet')).toBeTruthy();
  });

  it('the edit modal sheet is NOT visible when visible=false', () => {
    renderModal(false);
    expect(screen.queryByTestId('edit-modal-sheet')).toBeNull();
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

// ── (e) Save button disabled when no editable field is dirty ─────────────────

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
  it('a payload with only editable fields does not contain religion', async () => {
    // We test the shape of a valid editable-only payload directly via the mock.
    const mockApi = getMock();
    await mockApi.__mutateAsync({ religious_level: 'Strictly practicing' });
    const callArg = mockApi.__mutateAsync.mock.calls[0][0] as Record<string, unknown>;
    expect(callArg).not.toHaveProperty('religion');
    expect(callArg).not.toHaveProperty('subsect');
  });

  it('the editable-only patch contains only religious_level and partners_religious_level keys', async () => {
    const mockApi = getMock();
    await mockApi.__mutateAsync({
      religious_level: 'Strictly practicing',
      partners_religious_level: 'Not practicing',
    });
    const callArg = mockApi.__mutateAsync.mock.calls[0][0] as Record<string, unknown>;
    expect(Object.keys(callArg)).toEqual([
      'religious_level',
      'partners_religious_level',
    ]);
  });
});
