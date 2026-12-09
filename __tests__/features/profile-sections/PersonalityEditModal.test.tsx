/**
 * Tests for PersonalityEditModal (story 17.F7.3).
 *
 * AC coverage:
 * (a) Modal opens with current cached personality traits from ['profile','me'].
 * (b) Toggling a trait chip makes the modal dirty (Save button enabled).
 * (c) Save fires useUpdateProfileMutation with the correct preferences diff.
 * (d) Cancel does NOT fire the mutation.
 */

 

import React from 'react';
import { render, screen, fireEvent, act } from '@testing-library/react-native';
import { ThemeProvider } from '@/theme';
import { PersonalityEditModal } from '@/features/profile-sections/sections/PersonalityEditModal';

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
  const stableProfile = {
    preferences: { personalityTraits: ['Adventurous', 'Ambitious'] },
  };
  const mutateAsync = jest.fn().mockResolvedValue(undefined);
  return {
    __stableProfile: stableProfile,
    __mutateAsync: mutateAsync,
    useProfileQuery: jest.fn(() => ({ data: stableProfile, isLoading: false })),
    useUpdateProfileMutation: jest.fn(() => ({ mutateAsync, isPending: false })),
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
  return jest.requireMock('@/features/profile/api') as { __mutateAsync: jest.Mock };
}

function renderModal(visible = true, onClose = jest.fn()) {
  return render(
    <ThemeProvider>
      <PersonalityEditModal visible={visible} onClose={onClose} />
    </ThemeProvider>,
  );
}

beforeEach(() => {
  getMock().__mutateAsync.mockClear();
});

// ── (a) Modal opens with cached traits ───────────────────────────────────────

describe('(a) modal opens with cached personality traits', () => {
  it('renders the edit-modal-sheet when visible', () => {
    renderModal(true);
    expect(screen.getByTestId('edit-modal-sheet')).toBeTruthy();
  });

  it('does NOT render the sheet when visible=false', () => {
    renderModal(false);
    expect(screen.queryByTestId('edit-modal-sheet')).toBeNull();
  });

  it('renders the chip grid', () => {
    renderModal(true);
    expect(screen.getByTestId('personality-chip-grid')).toBeTruthy();
  });

  it('renders chips for cached traits (Adventurous, Ambitious)', () => {
    renderModal(true);
    expect(screen.getByTestId('personality-chip-Adventurous')).toBeTruthy();
    expect(screen.getByTestId('personality-chip-Ambitious')).toBeTruthy();
  });
});

// ── (b) Toggling a chip makes the modal dirty ─────────────────────────────────

describe('(b) toggling a trait chip enables Save', () => {
  it('Save button starts disabled (no changes)', () => {
    renderModal();
    const saveBtn = screen.getByTestId('edit-modal-save');
    expect(saveBtn.props.accessibilityState?.disabled).toBe(true);
  });

  it('Save button becomes enabled after adding a new trait', () => {
    renderModal();
    // 'Active Listener' is not in the cached traits — adding it makes it dirty.
    const chip = screen.getByTestId('personality-chip-Active Listener');
    fireEvent.press(chip);
    const saveBtn = screen.getByTestId('edit-modal-save');
    expect(saveBtn.props.accessibilityState?.disabled).toBe(false);
  });

  it('Save button becomes enabled after removing an existing trait', () => {
    renderModal();
    // 'Adventurous' is in the cached traits — removing it makes it dirty.
    const chip = screen.getByTestId('personality-chip-Adventurous');
    fireEvent.press(chip);
    const saveBtn = screen.getByTestId('edit-modal-save');
    expect(saveBtn.props.accessibilityState?.disabled).toBe(false);
  });
});

// ── (c) Save fires mutation with correct payload ──────────────────────────────

describe('(c) Save fires mutation with correct preferences diff', () => {
  it('calls mutateAsync with updated personalityTraits array', async () => {
    const onClose = jest.fn();
    renderModal(true, onClose);
    // Add 'Active Listener' to the existing traits.
    fireEvent.press(screen.getByTestId('personality-chip-Active Listener'));
    await act(async () => {
      fireEvent.press(screen.getByTestId('edit-modal-save'));
    });
    expect(getMock().__mutateAsync).toHaveBeenCalledWith({
      preferences: {
        personalityTraits: expect.arrayContaining(['Adventurous', 'Ambitious', 'Active Listener']),
      },
    });
    expect(onClose).toHaveBeenCalled();
  });

  it('sends only personalityTraits so an earlier about_me is never overwritten', async () => {
    renderModal(true);
    fireEvent.press(screen.getByTestId('personality-chip-Active Listener'));
    await act(async () => {
      fireEvent.press(screen.getByTestId('edit-modal-save'));
    });
    const sent = getMock().__mutateAsync.mock.calls[0][0] as { preferences: Record<string, unknown> };
    expect(Object.keys(sent.preferences)).toEqual(['personalityTraits']);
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
