/**
 * Tests for FuturePlansEditModal (story 17.F7.3).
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
import { FuturePlansEditModal } from '@/features/profile-sections/sections/FuturePlansEditModal';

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
    move_abroad: true,     // maps to 'YES'
    has_children: false,   // maps to 'NO'
    marital_status: 'Never Married',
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
      <FuturePlansEditModal visible={visible} onClose={onClose} />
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

// ── (b) Changing a field enables Save ────────────────────────────────────────

describe('(b) changing a field enables Save', () => {
  it('Save button starts disabled (no changes)', () => {
    renderModal();
    const saveBtn = screen.getByTestId('edit-modal-save');
    expect(saveBtn.props.accessibilityState?.disabled).toBe(true);
  });

  it('Save button becomes enabled after changing move_abroad pill', () => {
    renderModal();
    // Profile has move_abroad=true (YES). Tap NO to change it.
    // PillPickOneGroup accessibilityLabel = `${prefix} ${option}` where prefix = label.
    const noOption = screen.getByLabelText('Open to moving abroad? NO');
    fireEvent.press(noOption);
    const saveBtn = screen.getByTestId('edit-modal-save');
    expect(saveBtn.props.accessibilityState?.disabled).toBe(false);
  });
});

// ── (c) Save fires mutation with correct payload ──────────────────────────────

describe('(c) Save fires mutation with correct payload', () => {
  it('calls mutateAsync with move_abroad=false when NO selected', async () => {
    const onClose = jest.fn();
    renderModal(true, onClose);
    // Change move_abroad from YES (true) to NO (false).
    fireEvent.press(screen.getByLabelText('Open to moving abroad? NO'));
    await act(async () => {
      fireEvent.press(screen.getByTestId('edit-modal-save'));
    });
    expect(getMock().__mutateAsync).toHaveBeenCalledWith(
      expect.objectContaining({ move_abroad: false }),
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
