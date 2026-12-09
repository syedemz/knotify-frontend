/**
 * Tests for SiblingsEditModal (story 17.F7.5).
 *
 * AC coverage:
 * (a) Renders siblings from cache as row list.
 * (b) Add new sibling appends a blank row (local list updated).
 * (c) Edit existing sibling — inline form updates the row (local list updated).
 * (d) Delete fires 2-step Alert.alert confirm; on confirm, row is removed.
 * (e) Save fires mutation with full serialized array.
 * (f) Mutation payload matches phase-7 wire shape (SerializedSibling keys).
 * (g) Save button disabled when not dirty; enabled when dirty.
 * (h) Cancel does NOT fire mutation.
 */

/* eslint-disable @typescript-eslint/no-explicit-any, @typescript-eslint/no-require-imports */

import React from 'react';
import { render, screen, fireEvent, act } from '@testing-library/react-native';
import { Alert } from 'react-native';
import { ThemeProvider } from '@/theme';
import { SiblingsEditModal } from '@/features/profile-sections/sections/SiblingsEditModal';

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

// Stable-ref mock for the profile/api module. The mock profile exposes a
// `siblings` field via DummyOverlay (cast at runtime), matching the cache shape.
// All constants are defined INSIDE the jest.mock factory (variable names
// must start with 'mock' so Jest's hoisting allows them in the factory).
jest.mock('@/features/profile/api', () => {
  const mockMutateAsync = jest.fn().mockResolvedValue(undefined);
  const mockStableProfile = {
    first_name: 'Ali',
    last_name: 'Khan',
    // GET /v1/profile/me wire shape: `sibling_age` (DB TEXT, so a string).
    siblings: [
      {
        name: 'Zara Khan',
        sibling_age: '24',
        marital_status: 'Never Married',
        gender: 'Female',
        profession: 'Doctor',
      },
    ],
  };
  return {
    __mutateAsync: mockMutateAsync,
    __stableProfile: mockStableProfile,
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
      <SiblingsEditModal visible={visible} onClose={onClose} />
    </ThemeProvider>,
  );
}

// ── Setup ─────────────────────────────────────────────────────────────────────

beforeEach(() => {
  getMock().__mutateAsync.mockClear();
});

// ── (a) Renders siblings from cache ──────────────────────────────────────────

describe('(a) renders siblings from cache as rows', () => {
  it('renders a row for each cached sibling', () => {
    renderModal();
    expect(screen.getByTestId('sibling-row-0')).toBeTruthy();
  });

  it('shows the sibling name and age in the collapsed summary', () => {
    renderModal();
    expect(screen.getByText('Zara Khan, 24')).toBeTruthy();
  });

  it('renders the edit toggle button for each row', () => {
    renderModal();
    expect(screen.getByTestId('sibling-edit-0')).toBeTruthy();
  });

  it('renders the delete button for each row', () => {
    renderModal();
    expect(screen.getByTestId('sibling-delete-0')).toBeTruthy();
  });

  it('renders the Add sibling button', () => {
    renderModal();
    expect(screen.getByTestId('siblings-add-button')).toBeTruthy();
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

// ── (b) Add new sibling updates local list ────────────────────────────────────

describe('(b) add new sibling updates local list', () => {
  it('tapping Add sibling appends a new blank row', () => {
    renderModal();
    expect(screen.queryByTestId('sibling-row-1')).toBeNull();
    fireEvent.press(screen.getByTestId('siblings-add-button'));
    expect(screen.getByTestId('sibling-row-1')).toBeTruthy();
  });

  it('newly added row shows "New sibling" fallback label', () => {
    renderModal();
    fireEvent.press(screen.getByTestId('siblings-add-button'));
    expect(screen.getByText('New sibling')).toBeTruthy();
  });

  it('the new row is expanded (inline form visible) immediately after add', () => {
    renderModal();
    fireEvent.press(screen.getByTestId('siblings-add-button'));
    // The inline form for the newly-added row should be visible.
    expect(screen.getByTestId('sibling-form-1')).toBeTruthy();
  });

  it('adding a sibling makes Save enabled (draft is now dirty)', () => {
    renderModal();
    fireEvent.press(screen.getByTestId('siblings-add-button'));
    expect(
      screen.getByTestId('edit-modal-save').props.accessibilityState?.disabled,
    ).toBe(false);
  });
});

// ── (c) Edit existing sibling updates local list ──────────────────────────────

describe('(c) edit existing sibling updates local list', () => {
  it('tapping the Edit button expands the inline form', () => {
    renderModal();
    fireEvent.press(screen.getByTestId('sibling-edit-0'));
    expect(screen.getByTestId('sibling-form-0')).toBeTruthy();
  });

  it('tapping the Edit button again collapses the inline form', () => {
    renderModal();
    fireEvent.press(screen.getByTestId('sibling-edit-0'));
    expect(screen.getByTestId('sibling-form-0')).toBeTruthy();
    fireEvent.press(screen.getByTestId('sibling-edit-0'));
    expect(screen.queryByTestId('sibling-form-0')).toBeNull();
  });

  it('changing the name in the inline form updates the summary', () => {
    renderModal();
    fireEvent.press(screen.getByTestId('sibling-edit-0'));
    const nameInput = screen.getByLabelText('Name 1');
    fireEvent.changeText(nameInput, 'Sara Khan');
    expect(screen.getByText('Sara Khan, 24')).toBeTruthy();
  });

  it('changing the name makes Save enabled', () => {
    renderModal();
    fireEvent.press(screen.getByTestId('sibling-edit-0'));
    const nameInput = screen.getByLabelText('Name 1');
    fireEvent.changeText(nameInput, 'Sara Khan');
    expect(
      screen.getByTestId('edit-modal-save').props.accessibilityState?.disabled,
    ).toBe(false);
  });
});

// ── (d) Delete fires 2-step confirm ──────────────────────────────────────────

describe('(d) delete fires 2-step Alert.alert confirm', () => {
  it('pressing the Trash button opens an Alert', () => {
    const alertSpy = jest.spyOn(Alert, 'alert');
    renderModal();
    fireEvent.press(screen.getByTestId('sibling-delete-0'));
    expect(alertSpy).toHaveBeenCalledWith(
      expect.any(String), // title
      expect.stringContaining('Zara Khan'), // body interpolated with name
      expect.any(Array), // buttons
    );
    alertSpy.mockRestore();
  });

  it('the Alert has a cancel and a confirm button', () => {
    let capturedButtons: any[] = [];
    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(
      (_title, _msg, buttons) => { capturedButtons = buttons ?? []; },
    );
    renderModal();
    fireEvent.press(screen.getByTestId('sibling-delete-0'));
    expect(capturedButtons).toHaveLength(2);
    expect(capturedButtons[0].style).toBe('cancel');
    expect(capturedButtons[1].style).toBe('destructive');
    alertSpy.mockRestore();
  });

  it('confirming delete removes the row from the list', () => {
    let capturedButtons: any[] = [];
    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(
      (_title, _msg, buttons) => { capturedButtons = buttons ?? []; },
    );
    renderModal();
    expect(screen.getByTestId('sibling-row-0')).toBeTruthy();
    fireEvent.press(screen.getByTestId('sibling-delete-0'));
    // Confirm the destructive action.
    act(() => { capturedButtons[1].onPress?.(); });
    expect(screen.queryByTestId('sibling-row-0')).toBeNull();
    alertSpy.mockRestore();
  });

  it('cancelling delete keeps the row in the list', () => {
    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => { /* no-op */ });
    renderModal();
    fireEvent.press(screen.getByTestId('sibling-delete-0'));
    // Alert dismissed (cancel pressed = no onPress called).
    expect(screen.getByTestId('sibling-row-0')).toBeTruthy();
    alertSpy.mockRestore();
  });
});

// ── (e) Save fires mutation with full array ───────────────────────────────────

describe('(e) Save fires mutation with full serialized array', () => {
  it('calls mutateAsync with the siblings array on Save', async () => {
    renderModal();
    // Add a change so Save becomes enabled.
    fireEvent.press(screen.getByTestId('sibling-edit-0'));
    fireEvent.changeText(screen.getByLabelText('Name 1'), 'Zara Edited');
    await act(async () => {
      fireEvent.press(screen.getByTestId('edit-modal-save'));
    });
    expect(getMock().__mutateAsync).toHaveBeenCalledWith(
      expect.objectContaining({ siblings: expect.any(Array) }),
    );
  });

  it('the mutation is called with an array of length matching the draft', async () => {
    renderModal();
    fireEvent.press(screen.getByTestId('sibling-edit-0'));
    fireEvent.changeText(screen.getByLabelText('Name 1'), 'Zara Edited');
    await act(async () => {
      fireEvent.press(screen.getByTestId('edit-modal-save'));
    });
    const callArg = getMock().__mutateAsync.mock.calls[0][0] as Record<string, unknown>;
    const siblings = callArg['siblings'] as unknown[];
    expect(siblings).toHaveLength(1);
  });
});

// ── (f) Mutation payload matches phase-7 wire shape ──────────────────────────

describe('(f) mutation payload matches phase-7 SerializedSibling wire shape', () => {
  it('serializes name correctly', async () => {
    renderModal();
    // Existing sibling from cache: name='Zara Khan'
    // The draft is seeded from cache on mount — no edit needed for clean value.
    // We edit the name so Save becomes enabled.
    fireEvent.press(screen.getByTestId('sibling-edit-0'));
    fireEvent.changeText(screen.getByLabelText('Name 1'), 'Zara Khan');
    // After typing same name, let's force dirty via profession change instead.
    const professionInput = screen.getByLabelText('Profession 1');
    fireEvent.changeText(professionInput, 'Surgeon');
    await act(async () => {
      fireEvent.press(screen.getByTestId('edit-modal-save'));
    });
    const callArg = getMock().__mutateAsync.mock.calls[0][0] as Record<string, unknown>;
    const sibling = (callArg['siblings'] as Record<string, unknown>[])[0]!;
    // Phase-7 wire shape: `name` (string)
    expect(sibling).toHaveProperty('name');
    expect(typeof sibling['name']).toBe('string');
  });

  it('serializes age as sibling_age (not age)', async () => {
    renderModal();
    fireEvent.press(screen.getByTestId('sibling-edit-0'));
    fireEvent.changeText(screen.getByLabelText('Profession 1'), 'Surgeon');
    await act(async () => {
      fireEvent.press(screen.getByTestId('edit-modal-save'));
    });
    const callArg = getMock().__mutateAsync.mock.calls[0][0] as Record<string, unknown>;
    const sibling = (callArg['siblings'] as Record<string, unknown>[])[0]!;
    // Phase-7 wire: `sibling_age` (not `age`)
    expect(sibling).toHaveProperty('sibling_age');
    expect(sibling).not.toHaveProperty('age');
  });

  it('serializes maritalStatus as marital_status (not maritalStatus)', async () => {
    renderModal();
    fireEvent.press(screen.getByTestId('sibling-edit-0'));
    fireEvent.changeText(screen.getByLabelText('Profession 1'), 'Surgeon');
    await act(async () => {
      fireEvent.press(screen.getByTestId('edit-modal-save'));
    });
    const callArg = getMock().__mutateAsync.mock.calls[0][0] as Record<string, unknown>;
    const sibling = (callArg['siblings'] as Record<string, unknown>[])[0]!;
    // Phase-7 wire: `marital_status` (not `maritalStatus`)
    expect(sibling).toHaveProperty('marital_status');
    expect(sibling).not.toHaveProperty('maritalStatus');
  });

  it('the wire shape has exactly the expected keys', async () => {
    renderModal();
    fireEvent.press(screen.getByTestId('sibling-edit-0'));
    fireEvent.changeText(screen.getByLabelText('Profession 1'), 'Surgeon');
    await act(async () => {
      fireEvent.press(screen.getByTestId('edit-modal-save'));
    });
    const callArg = getMock().__mutateAsync.mock.calls[0][0] as Record<string, unknown>;
    const sibling = (callArg['siblings'] as Record<string, unknown>[])[0]!;
    // SerializedSibling keys: name, sibling_age, marital_status, gender, profession
    expect(Object.keys(sibling).sort()).toEqual(
      ['gender', 'marital_status', 'name', 'profession', 'sibling_age'],
    );
  });
});

// ── (g) Save button disabled when not dirty ───────────────────────────────────

describe('(g) Save button disabled when not dirty', () => {
  it('Save button starts disabled (no changes)', () => {
    renderModal();
    expect(
      screen.getByTestId('edit-modal-save').props.accessibilityState?.disabled,
    ).toBe(true);
  });
});

// ── (h) Cancel does NOT fire mutation ────────────────────────────────────────

describe('(h) Cancel does not fire mutation', () => {
  it('pressing Cancel calls onClose without calling mutateAsync', () => {
    const onClose = jest.fn();
    renderModal(true, onClose);
    fireEvent.press(screen.getByTestId('edit-modal-cancel'));
    expect(getMock().__mutateAsync).not.toHaveBeenCalled();
    expect(onClose).toHaveBeenCalled();
  });
});
