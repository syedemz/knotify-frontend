/**
 * Tests for LockedRow (story 17.F7.4).
 *
 * AC coverage:
 * (a) Renders with label and value.
 * (b) Renders Lock icon.
 * (c) Shows tooltip on tap.
 * (d) Tooltip dismissed on second tap.
 * (e) Renders dash placeholder when value is null.
 */

import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react-native';
import { ThemeProvider } from '@/theme';
import { LockedRow } from '@/components/catalog/LockedRow';

// ── Helpers ───────────────────────────────────────────────────────────────────

function renderLockedRow(
  label = "Father's name",
  value: string | null | undefined = 'Ahmad Khan',
  testID = 'locked-fathers-name',
) {
  return render(
    <ThemeProvider>
      <LockedRow label={label} value={value} testID={testID} />
    </ThemeProvider>,
  );
}

function renderLockedRowExplicit(
  label: string,
  value: string | null | undefined,
  testID: string,
) {
  return render(
    <ThemeProvider>
      <LockedRow label={label} value={value} testID={testID} />
    </ThemeProvider>,
  );
}

// ── (a) Renders with label and value ─────────────────────────────────────────

describe('(a) renders with label and value', () => {
  it('renders the row testID', () => {
    renderLockedRow();
    expect(screen.getByTestId('locked-fathers-name')).toBeTruthy();
  });

  it('renders the field label text', () => {
    renderLockedRow();
    expect(screen.getByText("Father's name")).toBeTruthy();
  });

  it('renders the field value text', () => {
    renderLockedRow();
    expect(screen.getByText('Ahmad Khan')).toBeTruthy();
  });
});

// ── (b) Renders Lock icon ─────────────────────────────────────────────────────

describe('(b) renders Lock icon', () => {
  it('renders the lock icon testID', () => {
    renderLockedRow();
    expect(screen.getByTestId('locked-fathers-name-lock-icon')).toBeTruthy();
  });
});

// ── (c) Shows tooltip on tap ─────────────────────────────────────────────────

describe('(c) shows tooltip on tap', () => {
  it('tooltip is not shown before tap', () => {
    renderLockedRow();
    expect(screen.queryByTestId('locked-fathers-name-tooltip')).toBeNull();
  });

  it('tooltip appears after first tap', () => {
    renderLockedRow();
    fireEvent.press(screen.getByTestId('locked-fathers-name'));
    expect(screen.getByTestId('locked-fathers-name-tooltip')).toBeTruthy();
  });

  it('tooltip contains the immutableTooltip label text', () => {
    renderLockedRow();
    fireEvent.press(screen.getByTestId('locked-fathers-name'));
    // The label text is "This can't be changed after registration."
    expect(
      screen.getByText("This can't be changed after registration."),
    ).toBeTruthy();
  });
});

// ── (d) Tooltip dismissed on second tap ───────────────────────────────────────

describe('(d) tooltip dismissed on second tap', () => {
  it('tooltip disappears after second tap', () => {
    renderLockedRow();
    fireEvent.press(screen.getByTestId('locked-fathers-name'));
    expect(screen.getByTestId('locked-fathers-name-tooltip')).toBeTruthy();
    fireEvent.press(screen.getByTestId('locked-fathers-name'));
    expect(screen.queryByTestId('locked-fathers-name-tooltip')).toBeNull();
  });
});

// ── (e) Renders dash when value is null ───────────────────────────────────────

describe('(e) renders dash placeholder when value is null or undefined', () => {
  it('renders — when value is null', () => {
    renderLockedRowExplicit("Father's name", null, 'locked-null-test');
    expect(screen.getByText('—')).toBeTruthy();
  });

  it('renders — when value is explicitly undefined via JSX prop', () => {
    // Note: renderLockedRowExplicit bypasses JS default-param behaviour
    // so undefined is passed through as-is to the component.
    renderLockedRowExplicit("Father's name", undefined, 'locked-undefined-test');
    expect(screen.getByText('—')).toBeTruthy();
  });
});
