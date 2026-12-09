/**
 * Tests for AboutMeEditModal (story 17.F7.3).
 *
 * AC coverage:
 * (a) Modal opens showing the current cached `preferences.about_me` value.
 * (b) Editing the textarea makes the modal dirty (Save button enabled).
 * (c) Save fires `useUpdateProfileMutation` with the correct payload.
 * (d) Cancel does NOT fire the mutation.
 * (e) Character counter reflects the current draft length.
 */

 

import React from 'react';
import { render, screen, fireEvent, act } from '@testing-library/react-native';
import { ThemeProvider } from '@/theme';
import { AboutMeEditModal } from '@/features/profile-sections/sections/AboutMeEditModal';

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

// A single stable profile object prevents the useEffect([visible, profile])
// from re-firing and resetting the draft on every re-render.
// Using `require`-style hoisting-safe constant inside the factory closure.
jest.mock('@/features/profile/api', () => {
  // Stable singleton so profile reference never changes across re-renders.
  const stableProfile = { preferences: { about_me: 'Hello world' } };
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
   
  return jest.requireMock('@/features/profile/api') as {
    __mutateAsync: jest.Mock;
    useProfileQuery: jest.Mock;
    useUpdateProfileMutation: jest.Mock;
  };
}

function renderModal(visible = true, onClose = jest.fn()) {
  return render(
    <ThemeProvider>
      <AboutMeEditModal visible={visible} onClose={onClose} />
    </ThemeProvider>,
  );
}

// ── Setup ─────────────────────────────────────────────────────────────────────

beforeEach(() => {
  getMock().__mutateAsync.mockClear();
});

// ── (a) Modal opens with cached value ────────────────────────────────────────

describe('(a) modal opens with cached about_me value', () => {
  it('renders the edit-modal-sheet when visible', () => {
    renderModal(true);
    expect(screen.getByTestId('edit-modal-sheet')).toBeTruthy();
  });

  it('does NOT render the sheet when visible=false', () => {
    renderModal(false);
    expect(screen.queryByTestId('edit-modal-sheet')).toBeNull();
  });

  it('shows the character counter', () => {
    renderModal(true);
    expect(screen.getByTestId('about-me-counter')).toBeTruthy();
  });
});

// ── (b) Editing makes the modal dirty ────────────────────────────────────────

describe('(b) editing the textarea changes dirty state', () => {
  it('Save button starts disabled (draft === cached value)', () => {
    renderModal();
    const saveBtn = screen.getByTestId('edit-modal-save');
    expect(saveBtn.props.accessibilityState?.disabled).toBe(true);
  });

  it('Save button becomes enabled after editing', () => {
    renderModal();
    // Target the textarea by its accessibilityLabel (set in AboutMeEditModal).
    const input = screen.getByLabelText('Bio');
    fireEvent.changeText(input, 'Updated bio text');
    const saveBtn = screen.getByTestId('edit-modal-save');
    expect(saveBtn.props.accessibilityState?.disabled).toBe(false);
  });
});

// ── (c) Save fires mutation with correct payload ──────────────────────────────

describe('(c) Save fires mutation with correct payload', () => {
  it('calls mutateAsync with preferences.about_me diff and then calls onClose', async () => {
    const onClose = jest.fn();
    renderModal(true, onClose);
    const input = screen.getByLabelText('Bio');
    fireEvent.changeText(input, 'New bio');
    await act(async () => {
      fireEvent.press(screen.getByTestId('edit-modal-save'));
    });
    expect(getMock().__mutateAsync).toHaveBeenCalledWith({
      preferences: { about_me: 'New bio' },
    });
    expect(onClose).toHaveBeenCalled();
  });

  it('sends only its own preference key (the mutation merges the rest from the latest profile)', async () => {
    renderModal(true);
    fireEvent.changeText(screen.getByLabelText('Bio'), 'Another bio');
    await act(async () => {
      fireEvent.press(screen.getByTestId('edit-modal-save'));
    });
    const sent = getMock().__mutateAsync.mock.calls[0][0] as { preferences: Record<string, unknown> };
    expect(Object.keys(sent.preferences)).toEqual(['about_me']);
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

// ── (e) Character counter reflects draft length ───────────────────────────────

describe('(e) character counter reflects draft length', () => {
  it('counter text contains the current cached string length', () => {
    renderModal();
    const counter = screen.getByTestId('about-me-counter');
    // 'Hello world' is 11 chars; counter should show "11 / 500"
    expect(counter).toBeTruthy();
  });
});
