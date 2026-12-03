/**
 * Tests for src/components/catalog/EditModal.tsx (story 17.F7.2).
 *
 * AC coverage:
 * (a) Save button is disabled when `dirty === false`.
 * (b) Save button is disabled when `saving === true` (even if dirty).
 * (c) Cancel fires `onCancel`.
 * (d) Save fires `onSave` when `dirty === true && !saving`.
 * (e) Modal renders children.
 * (f) Modal renders the title.
 */

import React from 'react';
import { Text } from 'react-native';
import { render, screen, fireEvent } from '@testing-library/react-native';
import { ThemeProvider } from '@/theme/ThemeProvider';
import { EditModal } from '@/components/catalog/EditModal';

// ── Helpers ───────────────────────────────────────────────────────────────────

function renderModal(overrides: Partial<React.ComponentProps<typeof EditModal>> = {}) {
  const defaults: React.ComponentProps<typeof EditModal> = {
    title: 'Edit section',
    visible: true,
    onSave: jest.fn(),
    onCancel: jest.fn(),
    saving: false,
    dirty: false,
    children: <Text testID="modal-child">Child content</Text>,
  };
  const props = { ...defaults, ...overrides };
  return render(
    <ThemeProvider>
      <EditModal {...props} />
    </ThemeProvider>,
  );
}

// ── (a) Save disabled when dirty === false ────────────────────────────────────

describe('(a) given dirty={false}', () => {
  it('then Save button has accessibilityState disabled=true', () => {
    renderModal({ dirty: false, saving: false });
    const saveBtn = screen.getByTestId('edit-modal-save');
    expect(saveBtn.props.accessibilityState?.disabled).toBe(true);
  });

  it('then pressing Save does NOT call onSave', () => {
    const onSave = jest.fn();
    renderModal({ dirty: false, saving: false, onSave });
    fireEvent.press(screen.getByTestId('edit-modal-save'));
    expect(onSave).not.toHaveBeenCalled();
  });
});

// ── (b) Save disabled during saving === true ──────────────────────────────────

describe('(b) given saving={true}', () => {
  it('then Save button has accessibilityState disabled=true even when dirty', () => {
    renderModal({ dirty: true, saving: true });
    const saveBtn = screen.getByTestId('edit-modal-save');
    expect(saveBtn.props.accessibilityState?.disabled).toBe(true);
  });

  it('then pressing Save does NOT call onSave', () => {
    const onSave = jest.fn();
    renderModal({ dirty: true, saving: true, onSave });
    fireEvent.press(screen.getByTestId('edit-modal-save'));
    expect(onSave).not.toHaveBeenCalled();
  });
});

// ── (c) Cancel fires onCancel ─────────────────────────────────────────────────

describe('(c) Cancel button', () => {
  it('fires onCancel when pressed', () => {
    const onCancel = jest.fn();
    renderModal({ onCancel });
    fireEvent.press(screen.getByTestId('edit-modal-cancel'));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });
});

// ── (d) Save fires onSave when dirty && !saving ───────────────────────────────

describe('(d) Save button when dirty={true} and saving={false}', () => {
  it('then Save button has accessibilityState disabled=false', () => {
    renderModal({ dirty: true, saving: false });
    const saveBtn = screen.getByTestId('edit-modal-save');
    expect(saveBtn.props.accessibilityState?.disabled).toBe(false);
  });

  it('fires onSave when pressed', () => {
    const onSave = jest.fn();
    renderModal({ dirty: true, saving: false, onSave });
    fireEvent.press(screen.getByTestId('edit-modal-save'));
    expect(onSave).toHaveBeenCalledTimes(1);
  });
});

// ── (e) Children are rendered ─────────────────────────────────────────────────

describe('(e) children', () => {
  it('renders child content', () => {
    renderModal({
      children: <Text testID="modal-child">My form field</Text>,
    });
    expect(screen.getByTestId('modal-child')).toBeTruthy();
  });
});

// ── (f) Title is rendered ─────────────────────────────────────────────────────

describe('(f) title', () => {
  it('renders the title text in the header', () => {
    renderModal({ title: 'About me' });
    expect(screen.getByTestId('edit-modal-title')).toBeTruthy();
    expect(screen.getByText('About me')).toBeTruthy();
  });
});

// ── (g) Hidden when visible={false} ──────────────────────────────────────────

describe('(g) given visible={false}', () => {
  it('does not render modal content', () => {
    renderModal({ visible: false });
    expect(screen.queryByTestId('edit-modal-title')).toBeNull();
  });
});
