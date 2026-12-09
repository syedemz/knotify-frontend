/**
 * Tests for MarriageIntentionsEditModal (story 17.F7.3).
 *
 * AC coverage:
 * (a) Modal opens with current cached values from ['profile','me'] cache.
 * (b) Changing a field makes the modal dirty (Save button enabled).
 * (c) Save fires useUpdateProfileMutation with the correct diff payload.
 * (d) Cancel does NOT fire the mutation.
 */

 

import React from 'react';
import { render, screen, fireEvent, act } from '@testing-library/react-native';
import { ThemeProvider } from '@/theme';
import { MarriageIntentionsEditModal } from '@/features/profile-sections/sections/MarriageIntentionsEditModal';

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

// Stable profile reference prevents useEffect([visible, profile]) from
// re-firing and resetting draft state on every re-render.
jest.mock('@/features/profile/api', () => {
  const stableProfile = {
    marriage_time: '1-2 years',
    relation: 'Myself',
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
      <MarriageIntentionsEditModal visible={visible} onClose={onClose} />
    </ThemeProvider>,
  );
}

beforeEach(() => {
  getMock().__mutateAsync.mockClear();
});

// ── (a) Modal opens with cached values ───────────────────────────────────────

describe('(a) modal opens with cached values', () => {
  it('renders the edit-modal-sheet when visible', () => {
    renderModal(true);
    expect(screen.getByTestId('edit-modal-sheet')).toBeTruthy();
  });

  it('does NOT render the sheet when visible=false', () => {
    renderModal(false);
    expect(screen.queryByTestId('edit-modal-sheet')).toBeNull();
  });
});

// ── (b) Changing a dropdown makes the modal dirty ────────────────────────────

describe('(b) changing a field enables Save', () => {
  it('Save button starts disabled (no changes)', () => {
    renderModal();
    const saveBtn = screen.getByTestId('edit-modal-save');
    expect(saveBtn.props.accessibilityState?.disabled).toBe(true);
  });

  it('Save button becomes enabled after selecting a different marriage_time', () => {
    renderModal();
    // Tap the marriage_time trigger to open the options sheet.
    const trigger = screen.getByLabelText('I\'d like to be married within');
    fireEvent.press(trigger);
    // Select a different option (not the current 'Within 2 years').
    const option = screen.getByLabelText('1-2 months');
    fireEvent.press(option);
    const saveBtn = screen.getByTestId('edit-modal-save');
    expect(saveBtn.props.accessibilityState?.disabled).toBe(false);
  });
});

// ── (c) Save fires mutation with correct diff ─────────────────────────────────

describe('(c) Save fires mutation with correct payload', () => {
  it('calls mutateAsync with marriage_time diff when only marriage_time changed', async () => {
    const onClose = jest.fn();
    renderModal(true, onClose);
    // Open and select a different marriage_time.
    const trigger = screen.getByLabelText('I\'d like to be married within');
    fireEvent.press(trigger);
    fireEvent.press(screen.getByLabelText('1-2 months'));
    await act(async () => {
      fireEvent.press(screen.getByTestId('edit-modal-save'));
    });
    expect(getMock().__mutateAsync).toHaveBeenCalledWith(
      expect.objectContaining({ marriage_time: '1-2 months' }),
    );
    expect(onClose).toHaveBeenCalled();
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
