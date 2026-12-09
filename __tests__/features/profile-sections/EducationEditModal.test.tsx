/**
 * Tests for EducationEditModal (story 17.F7.4).
 *
 * AC coverage:
 * (a) Locked rows render with correct cached values (college_name, higher_secondary, high_school).
 * (b) Locked rows show tooltip on tap.
 * (c) Editable fields fire mutation with correct diff on Save.
 * (d) Cancel does NOT fire mutation.
 * (e) Save button disabled when no editable field is dirty.
 * (f) Locked fields are NOT included in mutation payload.
 */

/* eslint-disable @typescript-eslint/no-explicit-any, @typescript-eslint/no-require-imports */

import React from 'react';
import { render, screen, fireEvent, act } from '@testing-library/react-native';
import { ThemeProvider } from '@/theme';
import { EducationEditModal } from '@/features/profile-sections/sections/EducationEditModal';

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
    college_name: 'Oxford University',
    higher_secondary: 'St. Paul School',
    higher_secondary_passing_year: 2013,
    high_school: 'City High School',
    high_school_passing_year: 2011,
    education_level: 'Graduate And Above',
    highest_degree: 'BSc Computer Science',
    graduation_year: 2019,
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
      <EducationEditModal visible={visible} onClose={onClose} />
    </ThemeProvider>,
  );
}

// ── Setup ─────────────────────────────────────────────────────────────────────

beforeEach(() => {
  getMock().__mutateAsync.mockClear();
});

// ── (a) Locked rows render with correct cached values ────────────────────────

describe('(a) locked rows render with correct cached values', () => {
  it('renders locked college_name row', () => {
    renderModal();
    expect(screen.getByTestId('locked-college-name')).toBeTruthy();
  });

  it('renders locked higher_secondary row', () => {
    renderModal();
    expect(screen.getByTestId('locked-higher-secondary')).toBeTruthy();
  });

  it('renders locked high_school row', () => {
    renderModal();
    expect(screen.getByTestId('locked-high-school')).toBeTruthy();
  });

  it('shows college_name value from cache', () => {
    renderModal();
    expect(screen.getByText('Oxford University')).toBeTruthy();
  });

  it('shows higher_secondary value with year from cache', () => {
    renderModal();
    expect(screen.getByText('St. Paul School (2013)')).toBeTruthy();
  });

  it('shows high_school value with year from cache', () => {
    renderModal();
    expect(screen.getByText('City High School (2011)')).toBeTruthy();
  });
});

// ── (b) Locked rows show tooltip on tap ───────────────────────────────────────

describe('(b) locked rows show tooltip on tap', () => {
  it('tapping college_name row shows tooltip', () => {
    renderModal();
    fireEvent.press(screen.getByTestId('locked-college-name'));
    expect(screen.getByTestId('locked-college-name-tooltip')).toBeTruthy();
  });

  it('tapping higher_secondary row shows tooltip', () => {
    renderModal();
    fireEvent.press(screen.getByTestId('locked-higher-secondary'));
    expect(screen.getByTestId('locked-higher-secondary-tooltip')).toBeTruthy();
  });

  it('tapping high_school row shows tooltip', () => {
    renderModal();
    fireEvent.press(screen.getByTestId('locked-high-school'));
    expect(screen.getByTestId('locked-high-school-tooltip')).toBeTruthy();
  });
});

// ── (c) Editable fields fire mutation with correct diff on Save ───────────────

describe('(c) editable fields fire mutation on Save', () => {
  it('changing highest_degree makes Save enabled', () => {
    renderModal();
    fireEvent.changeText(
      screen.getByLabelText('Highest degree'),
      'MSc Machine Learning',
    );
    expect(
      screen.getByTestId('edit-modal-save').props.accessibilityState?.disabled,
    ).toBe(false);
  });

  it('calls mutateAsync with highest_degree diff and closes on Save', async () => {
    const onClose = jest.fn();
    renderModal(true, onClose);
    fireEvent.changeText(
      screen.getByLabelText('Highest degree'),
      'MSc Machine Learning',
    );
    await act(async () => {
      fireEvent.press(screen.getByTestId('edit-modal-save'));
    });
    expect(getMock().__mutateAsync).toHaveBeenCalledWith(
      expect.objectContaining({ highest_degree: 'MSc Machine Learning' }),
    );
    expect(onClose).toHaveBeenCalled();
  });

  it('calls mutateAsync with graduation_year as number', async () => {
    const onClose = jest.fn();
    renderModal(true, onClose);
    fireEvent.changeText(screen.getByLabelText('Graduation year'), '2022');
    await act(async () => {
      fireEvent.press(screen.getByTestId('edit-modal-save'));
    });
    expect(getMock().__mutateAsync).toHaveBeenCalledWith(
      expect.objectContaining({ graduation_year: 2022 }),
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
  it('mutation payload does not contain college_name', async () => {
    const onClose = jest.fn();
    renderModal(true, onClose);
    fireEvent.changeText(screen.getByLabelText('Highest degree'), 'PhD');
    await act(async () => {
      fireEvent.press(screen.getByTestId('edit-modal-save'));
    });
    const callArg = getMock().__mutateAsync.mock.calls[0][0] as Record<string, unknown>;
    expect(callArg).not.toHaveProperty('college_name');
  });

  it('mutation payload does not contain higher_secondary', async () => {
    const onClose = jest.fn();
    renderModal(true, onClose);
    fireEvent.changeText(screen.getByLabelText('Highest degree'), 'PhD');
    await act(async () => {
      fireEvent.press(screen.getByTestId('edit-modal-save'));
    });
    const callArg = getMock().__mutateAsync.mock.calls[0][0] as Record<string, unknown>;
    expect(callArg).not.toHaveProperty('higher_secondary');
  });

  it('mutation payload does not contain high_school', async () => {
    const onClose = jest.fn();
    renderModal(true, onClose);
    fireEvent.changeText(screen.getByLabelText('Highest degree'), 'PhD');
    await act(async () => {
      fireEvent.press(screen.getByTestId('edit-modal-save'));
    });
    const callArg = getMock().__mutateAsync.mock.calls[0][0] as Record<string, unknown>;
    expect(callArg).not.toHaveProperty('high_school');
  });

  it('mutation payload does not contain higher_secondary_passing_year', async () => {
    const onClose = jest.fn();
    renderModal(true, onClose);
    fireEvent.changeText(screen.getByLabelText('Highest degree'), 'PhD');
    await act(async () => {
      fireEvent.press(screen.getByTestId('edit-modal-save'));
    });
    const callArg = getMock().__mutateAsync.mock.calls[0][0] as Record<string, unknown>;
    expect(callArg).not.toHaveProperty('higher_secondary_passing_year');
  });
});
