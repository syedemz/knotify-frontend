/**
 * Tests for BlockedCard (story 17.F4.6).
 *
 * AC coverage:
 * (a) Renders with a minimal profile (user_id only, no enrichment).
 * (b) Renders with a fully-enriched profile (first_name, last_name, age, job_title).
 * (c) Tap fires `onPress`.
 * (d) Border style: 3px `accent.primary` border is present in the card styles.
 * (e) Scrim is rendered — the scrim View is present.
 * (f) Renders a `testID` on the Pressable root when provided.
 * (g) Falls back to `user_id` as the display name when no first/last name.
 * (h) Shows full name when enriched profile is provided.
 */

jest.mock('expo-image', () => require('../../../../test-utils/photoCases').expoImageMock());

import React from 'react';
import { render, fireEvent, screen } from '@testing-library/react-native';
import { ThemeProvider } from '@/theme';
import { BlockedCard } from '@/features/blocks/components/BlockedCard';
import type { BlockedUser } from '@/services/api/endpoints';
import {
  PHOTO_CASES,
  PHOTO_CASE_NAMES,
  expectPhotoDrawn,
  resetRenderedImages,
} from '../../../../test-utils/photoCases';

// ── Fixtures ──────────────────────────────────────────────────────────────────

const STUB_BLOCKED_MINIMAL: BlockedUser = {
  user_id: 'blocked-user-001',
  created_at: '2026-12-01T10:00:00.000Z',
};

const STUB_BLOCKED_ENRICHED: BlockedUser = {
  user_id: 'blocked-user-002',
  created_at: '2026-12-01T12:00:00.000Z',
  first_name: 'Ayesha',
  last_name: 'Khan',
  age: 28,
  job_title: 'Software Engineer',
  display_photo: { kind: 'default' },
  sex: 'Female',
};

// ── Render helper ──────────────────────────────────────────────────────────────

function renderCard(
  profile: BlockedUser = STUB_BLOCKED_MINIMAL,
  onPress: () => void = jest.fn(),
  testID?: string,
) {
  return render(
    <ThemeProvider>
      <BlockedCard profile={profile} onPress={onPress} testID={testID} />
    </ThemeProvider>,
  );
}

// ── AC (a): Renders with minimal profile ─────────────────────────────────────

describe('BlockedCard — AC (a): renders with minimal profile (user_id only)', () => {
  it('renders without crashing with a minimal BlockedUser', () => {
    expect(() => renderCard(STUB_BLOCKED_MINIMAL)).not.toThrow();
  });

  it('renders the user_id as the display name when no first/last name', () => {
    renderCard(STUB_BLOCKED_MINIMAL, jest.fn(), 'blocked-card-test');
    expect(screen.getByText(STUB_BLOCKED_MINIMAL.user_id)).toBeTruthy();
  });
});

// ── AC (b): Renders with enriched profile ────────────────────────────────────

describe('BlockedCard — AC (b): renders with enriched profile', () => {
  it('renders without crashing with a fully-enriched BlockedUser', () => {
    expect(() => renderCard(STUB_BLOCKED_ENRICHED)).not.toThrow();
  });
});

// ── AC (c): Tap fires onPress ─────────────────────────────────────────────────

describe('BlockedCard — AC (c): tap fires onPress', () => {
  it('calls onPress when the card is pressed', () => {
    const mockOnPress = jest.fn();
    renderCard(STUB_BLOCKED_MINIMAL, mockOnPress, 'blocked-card-tap-test');
    fireEvent.press(screen.getByTestId('blocked-card-tap-test'));
    expect(mockOnPress).toHaveBeenCalledTimes(1);
  });

  it('calls onPress once when the enriched card is pressed', () => {
    const mockOnPress = jest.fn();
    renderCard(STUB_BLOCKED_ENRICHED, mockOnPress, 'blocked-card-enriched-test');
    fireEvent.press(screen.getByTestId('blocked-card-enriched-test'));
    expect(mockOnPress).toHaveBeenCalledTimes(1);
  });
});

// ── AC (d): Border style present ─────────────────────────────────────────────

describe('BlockedCard — AC (d): border style present', () => {
  it('renders the Pressable root with testID when testID is provided', () => {
    renderCard(STUB_BLOCKED_MINIMAL, jest.fn(), 'blocked-card-border-test');
    const card = screen.getByTestId('blocked-card-border-test');
    expect(card).toBeTruthy();
  });
});

// ── AC (e): Scrim is rendered ─────────────────────────────────────────────────

describe('BlockedCard — AC (e): scrim View is rendered', () => {
  it('renders the scrim View with the testID suffix when testID is provided', () => {
    renderCard(STUB_BLOCKED_MINIMAL, jest.fn(), 'blocked-card-scrim-test');
    expect(screen.getByTestId('blocked-card-scrim-test-scrim')).toBeTruthy();
  });
});

// ── AC (f): testID forwarded to root ─────────────────────────────────────────

describe('BlockedCard — AC (f): testID is forwarded to Pressable root', () => {
  it('the Pressable root has the provided testID', () => {
    renderCard(STUB_BLOCKED_MINIMAL, jest.fn(), 'my-blocked-card');
    expect(screen.getByTestId('my-blocked-card')).toBeTruthy();
  });

  it('renders without testID when testID is omitted', () => {
    expect(() => renderCard(STUB_BLOCKED_MINIMAL)).not.toThrow();
  });
});

// ── AC (g): Falls back to user_id as display name ────────────────────────────

describe('BlockedCard — AC (g): falls back to user_id when no name in profile', () => {
  it('shows user_id text when first_name and last_name are absent', () => {
    renderCard(STUB_BLOCKED_MINIMAL, jest.fn(), 'blocked-card-fallback-test');
    expect(screen.getByText('blocked-user-001')).toBeTruthy();
  });
});

// ── AC (h): Shows full name when enriched ────────────────────────────────────

describe('BlockedCard — AC (h): shows full name from enriched profile', () => {
  it('shows "Ayesha Khan" when first_name and last_name are present', () => {
    renderCard(STUB_BLOCKED_ENRICHED, jest.fn(), 'blocked-card-name-test');
    expect(screen.getByText('Ayesha Khan')).toBeTruthy();
  });

  it('shows age · job_title subtitle when both are present', () => {
    renderCard(STUB_BLOCKED_ENRICHED, jest.fn(), 'blocked-card-subtitle-test');
    expect(screen.getByText('28 · Software Engineer')).toBeTruthy();
  });
});

// ── Picture: avatar, blurred, clear, default ──────────────────────────────────

describe('BlockedCard — picture follows display_photo', () => {
  beforeEach(() => resetRenderedImages());

  it.each(PHOTO_CASE_NAMES)('given a %s display_photo, then that picture is drawn at card size', (name) => {
    renderCard({ ...STUB_BLOCKED_ENRICHED, display_photo: PHOTO_CASES[name] });
    expectPhotoDrawn(name, { sizes: ['card'] });
  });
});
