/**
 * Tests for BookmarkCard (story 14.3).
 *
 * AC coverage:
 * (a) Draws the bookmark's `display_photo` through `UserPhoto` — avatar,
 *     blurred, clear and default (story 18.F2.3).
 * (b) Renders `${first_name} ${last_name}` and `${age} · ${job_title}` in
 *     the overlay.
 * (c) `onPress` fires when the card is pressed.
 * (d) Accessibility label composes name + age + job title.
 * (e) Missing `job_title` (null) renders age only — no ` · ` separator.
 */

/* eslint-disable @typescript-eslint/no-explicit-any, @typescript-eslint/no-require-imports */

import React from 'react';
import { render, fireEvent, screen } from '@testing-library/react-native';
import { ThemeProvider } from '@/theme';
import { BookmarkCard } from '@/features/bookmarks/components/BookmarkCard';
import type { DummyDeckProfile } from '@/types/DummyDeckProfile';
import {
  PHOTO_CASES,
  PHOTO_CASE_NAMES,
  expectPhotoDrawn,
  resetRenderedImages,
} from '../../../../test-utils/photoCases';

jest.mock('expo-image', () => require('../../../../test-utils/photoCases').expoImageMock());

// ── Fixtures ──────────────────────────────────────────────────────────────────

/** A minimal DummyDeckProfile fixture that satisfies the type. */
const AISHA_FIXTURE: DummyDeckProfile = {
  user_id: 'aisha-test-id',
  first_name: 'Aisha',
  last_name: 'Khan',
  sex: 'Female',
  age: 27,
  display_photo: { kind: 'default' },
  current_residence_city: 'Berlin',
  current_residence_country: 'Germany',
  resident_country_code: 'DE',
  religion: 'Islam',
  job_title: 'Product Designer',
  username: 'aisha_khan',
  profile_complete_verified: true,
  // Frontend extensions
  photos: ['assets/female/Female3.png', 'assets/female/Female4.png'],
  faceSelfieUri: null,
  marital_status: 'Never Married',
  has_children: false,
  marriage_time: 'Within 1 year',
  meet_time: 'Within 3 months',
  professional_category: 'Design',
  employer_name: 'Acme Corp',
  employment_type: 'Full-time',
  office_address: null,
  salary_range: null,
  highest_degree: 'MSc Human-Computer Interaction',
  education_level: 'Masters',
  college_name: 'TU Berlin',
  graduation_year: 2021,
  higher_secondary: null,
  higher_secondary_passing_year: null,
  high_school: null,
  high_school_passing_year: null,
  __dummy_display_only: {
    is_active_today: true,
    membership_tier: 'gold',
    has_unread_notifications: false,
  },
};

/** Fixture with `job_title` set to null for the guard test. */
const NO_JOB_FIXTURE: DummyDeckProfile = {
  ...AISHA_FIXTURE,
  user_id: 'no-job-id',
  first_name: 'Sara',
  last_name: 'Mirza',
  age: 25,
  job_title: null as unknown as string, // guard test: null job_title
};

// ── Render helper ─────────────────────────────────────────────────────────────

function renderCard(props: Partial<React.ComponentProps<typeof BookmarkCard>> = {}) {
  return render(
    <ThemeProvider>
      <BookmarkCard
        bookmark={AISHA_FIXTURE}
        onPress={jest.fn()}
        {...props}
      />
    </ThemeProvider>,
  );
}

// ── AC (a): picture follows display_photo ────────────────────────────────────

describe('BookmarkCard — AC (a): picture follows display_photo', () => {
  beforeEach(() => resetRenderedImages());

  it.each(PHOTO_CASE_NAMES)('given a %s display_photo, then that picture is drawn at card size', (name) => {
    renderCard({ bookmark: { ...AISHA_FIXTURE, display_photo: PHOTO_CASES[name] } });
    expectPhotoDrawn(name, { sizes: ['card'] });
  });
});

// ── AC (b): renders overlay text ─────────────────────────────────────────────

describe('BookmarkCard — AC (b): overlay name and age · job_title', () => {
  it('given Aisha fixture, then full name is visible in the overlay', () => {
    renderCard();
    expect(screen.getByText('Aisha Khan')).toBeTruthy();
  });

  it('given Aisha fixture, then age and job title are rendered with separator', () => {
    renderCard();
    expect(screen.getByText('27 · Product Designer')).toBeTruthy();
  });
});

// ── AC (c): onPress fires ─────────────────────────────────────────────────────

describe('BookmarkCard — AC (c): onPress fires when card is pressed', () => {
  it('given a press on the card, then onPress callback is called once', () => {
    const onPress = jest.fn();
    renderCard({ onPress });
    fireEvent.press(screen.getByRole('button'));
    expect(onPress).toHaveBeenCalledTimes(1);
  });
});

// ── AC (d): accessibility label ───────────────────────────────────────────────

describe('BookmarkCard — AC (d): accessibility label composes name + age + job title', () => {
  it('given Aisha fixture, then accessibilityLabel contains name, age, and job title', () => {
    renderCard({ testID: 'aisha-card' });
    const card = screen.getByTestId('aisha-card');
    expect(card.props.accessibilityLabel).toContain('Aisha Khan');
    expect(card.props.accessibilityLabel).toContain('27');
    expect(card.props.accessibilityLabel).toContain('Product Designer');
  });
});

// ── AC (e): null job_title renders age only, no · separator ──────────────────

describe('BookmarkCard — AC (e): null job_title renders age only', () => {
  it('given a bookmark with null job_title, then only age is shown with no separator', () => {
    render(
      <ThemeProvider>
        <BookmarkCard
          bookmark={NO_JOB_FIXTURE}
          onPress={jest.fn()}
          testID="no-job-card"
        />
      </ThemeProvider>,
    );
    // Age should be visible
    expect(screen.getByText('25')).toBeTruthy();
    // The dot separator must NOT appear
    expect(screen.queryByText(/·/)).toBeNull();
  });

  it('given a bookmark with null job_title, then accessibilityLabel has no separator', () => {
    render(
      <ThemeProvider>
        <BookmarkCard
          bookmark={NO_JOB_FIXTURE}
          onPress={jest.fn()}
          testID="no-job-card"
        />
      </ThemeProvider>,
    );
    const card = screen.getByTestId('no-job-card');
    expect(card.props.accessibilityLabel).not.toContain('·');
  });
});
