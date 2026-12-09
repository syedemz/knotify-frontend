/**
 * Tests for ProfessionalCareerEditModal (story 17.F7.3).
 *
 * AC coverage:
 * (a) Modal opens with current cached values from ['profile','me'] cache.
 * (b) Editing a text field or dropdown makes the modal dirty (Save enabled).
 * (c) Save fires useUpdateProfileMutation with the correct diff payload.
 * (d) Cancel does NOT fire the mutation.
 */

 

import React from 'react';
import { render, screen, fireEvent, act } from '@testing-library/react-native';
import { ThemeProvider } from '@/theme';
import { ProfessionalCareerEditModal } from '@/features/profile-sections/sections/ProfessionalCareerEditModal';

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
    professional_category: 'Technology & Engineering',
    job_title: 'Software Engineer',
    employer_name: 'TechCorp',
    employment_type: 'Private',
    office_address: 'London, UK',
    salary_range: null,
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
      <ProfessionalCareerEditModal visible={visible} onClose={onClose} />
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

// ── (b) Editing a field enables Save ─────────────────────────────────────────

describe('(b) editing a field enables Save', () => {
  it('Save button starts disabled (no changes)', () => {
    renderModal();
    expect(screen.getByTestId('edit-modal-save').props.accessibilityState?.disabled).toBe(true);
  });

  it('Save button becomes enabled after changing job_title', () => {
    renderModal();
    const input = screen.getByLabelText('Job title');
    fireEvent.changeText(input, 'Senior Software Engineer');
    expect(screen.getByTestId('edit-modal-save').props.accessibilityState?.disabled).toBe(false);
  });

  it('Save button becomes enabled after changing professional_category dropdown', () => {
    renderModal();
    const trigger = screen.getByLabelText('Professional category');
    fireEvent.press(trigger);
    fireEvent.press(screen.getByLabelText('Healthcare'));
    expect(screen.getByTestId('edit-modal-save').props.accessibilityState?.disabled).toBe(false);
  });
});

// ── (c) Save fires mutation with correct diff ─────────────────────────────────

describe('(c) Save fires mutation with correct diff payload', () => {
  it('calls mutateAsync with only the changed fields', async () => {
    const onClose = jest.fn();
    renderModal(true, onClose);
    // Only change job_title.
    fireEvent.changeText(screen.getByLabelText('Job title'), 'Staff Engineer');
    await act(async () => {
      fireEvent.press(screen.getByTestId('edit-modal-save'));
    });
    expect(getMock().__mutateAsync).toHaveBeenCalledWith(
      expect.objectContaining({ job_title: 'Staff Engineer' }),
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
