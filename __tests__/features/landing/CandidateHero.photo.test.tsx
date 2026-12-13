/**
 * CandidateHero picture (story 18.F2.3): the hero draws the server-decided
 * `display_photo` — avatar, blurred, clear and default — and asks for the
 * `full` file only when the photo is clear.
 */
import React from 'react';
import { render } from '@testing-library/react-native';

import { ThemeProvider } from '@/theme';
import { CandidateHero } from '@/features/landing/components/CandidateHero';
import type { CandidateHeroProfile } from '@/features/landing/components/CandidateHero';
import {
  PHOTO_CASES,
  PHOTO_CASE_NAMES,
  expectPhotoDrawn,
  resetRenderedImages,
} from '../../../test-utils/photoCases';

jest.mock('expo-image', () => require('../../../test-utils/photoCases').expoImageMock());

const BASE: CandidateHeroProfile = {
  first_name: 'Zara',
  age: 25,
  current_residence_city: 'London',
  current_residence_country: 'United Kingdom',
  resident_country_code: 'GB',
  job_title: 'Designer',
  sex: 'Female',
};

function renderHero(profile: CandidateHeroProfile) {
  return render(
    <ThemeProvider>
      <CandidateHero profile={profile} />
    </ThemeProvider>,
  );
}

beforeEach(() => resetRenderedImages());

describe('CandidateHero — picture follows display_photo', () => {
  it.each(PHOTO_CASE_NAMES)('given a %s display_photo, then that picture is drawn', (name) => {
    renderHero({ ...BASE, display_photo: PHOTO_CASES[name] });

    expectPhotoDrawn(name, { sizes: ['full'] });
  });

  it('given a blurred display_photo, then the card file is drawn because a blurred photo has no full file', () => {
    renderHero({ ...BASE, display_photo: PHOTO_CASES.blurred });

    expectPhotoDrawn('blurred');
  });

  it('given no display_photo, then the default picture for the sex is drawn', () => {
    renderHero(BASE);

    expectPhotoDrawn('default');
  });
});
