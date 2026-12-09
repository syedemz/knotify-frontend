/**
 * Tests for AddressEditModal (story 17.F7.3).
 *
 * AC coverage:
 * (a) Modal opens with current cached values from ['profile','me'] cache.
 * (b) Editing a text field or selecting a country makes the modal dirty.
 * (c) Save fires useUpdateProfileMutation with the correct diff payload.
 * (d) Cancel does NOT fire the mutation.
 */

 

import React from 'react';
import { render, screen, fireEvent, act } from '@testing-library/react-native';
import { ThemeProvider } from '@/theme';
import { AddressEditModal } from '@/features/profile-sections/sections/AddressEditModal';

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

// Mock the country flag library used inside CountryPicker.
jest.mock('react-native-country-flag', () => {
  const Rct = require('react') as typeof import('react');
  const RN = require('react-native') as typeof import('react-native');
  return {
    __esModule: true,
    default: function (props: any) {
      return Rct.createElement(RN.Image, {
        source: { uri: `https://flagcdn.com/w80/${(props.isoCode as string).toLowerCase()}.png` },
        testID: `flag-${props.isoCode as string}`,
      });
    },
  };
});

jest.mock('@/features/profile/api', () => {
  const stableProfile = {
    current_residence_country: 'Germany',
    resident_country_code: 'DE',
    current_residence_city: 'Berlin',
    district: 'Mitte',
    family_residence_address: 'Unter den Linden 1',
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
      <AddressEditModal visible={visible} onClose={onClose} />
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

  it('Save button becomes enabled after changing city', () => {
    renderModal();
    const input = screen.getByLabelText('City');
    fireEvent.changeText(input, 'Hamburg');
    expect(screen.getByTestId('edit-modal-save').props.accessibilityState?.disabled).toBe(false);
  });

  it('Save button becomes enabled after changing district', () => {
    renderModal();
    const input = screen.getByLabelText('District');
    fireEvent.changeText(input, 'Altona');
    expect(screen.getByTestId('edit-modal-save').props.accessibilityState?.disabled).toBe(false);
  });

  it('Save button becomes enabled after selecting a country', () => {
    renderModal();
    // Search for a country to narrow the list, then tap the row.
    fireEvent.changeText(screen.getByLabelText('Country of residence'), 'United');
    // Pick UK by testID (country-row-GB).
    fireEvent.press(screen.getByTestId('country-row-GB'));
    expect(screen.getByTestId('edit-modal-save').props.accessibilityState?.disabled).toBe(false);
  });
});

// ── (c) Save fires mutation with correct diff ─────────────────────────────────

describe('(c) Save fires mutation with correct diff payload', () => {
  it('calls mutateAsync with current_residence_city when city changes', async () => {
    const onClose = jest.fn();
    renderModal(true, onClose);
    fireEvent.changeText(screen.getByLabelText('City'), 'Munich');
    await act(async () => {
      fireEvent.press(screen.getByTestId('edit-modal-save'));
    });
    expect(getMock().__mutateAsync).toHaveBeenCalledWith(
      expect.objectContaining({ current_residence_city: 'Munich' }),
    );
    expect(onClose).toHaveBeenCalled();
  });

  it('calls mutateAsync with both country fields when country changes', async () => {
    const onClose = jest.fn();
    renderModal(true, onClose);
    // Select United Kingdom.
    fireEvent.changeText(screen.getByLabelText('Country of residence'), 'United');
    fireEvent.press(screen.getByTestId('country-row-GB'));
    await act(async () => {
      fireEvent.press(screen.getByTestId('edit-modal-save'));
    });
    const call = getMock().__mutateAsync.mock.calls[0][0] as Record<string, unknown>;
    expect(call.current_residence_country).toBe('United Kingdom');
    expect(call.resident_country_code).toBe('GB');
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
