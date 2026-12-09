/**
 * Per-section tolerance for missing values: `undefined` (field not returned for
 * this relationship), `null`, '' and whitespace must all behave as "no value" —
 * no "undefined"/"null" text, no "X ()" — while `false` stays a real answer.
 */

import React from 'react';
import { screen } from '@testing-library/react-native';

import { AboutMeSection } from '@/features/profile-sections/sections/AboutMeSection';
import { AddressSection } from '@/features/profile-sections/sections/AddressSection';
import { EducationSection } from '@/features/profile-sections/sections/EducationSection';
import { FaithSection } from '@/features/profile-sections/sections/FaithSection';
import { FuturePlansSection } from '@/features/profile-sections/sections/FuturePlansSection';
import { MarriageIntentionsSection } from '@/features/profile-sections/sections/MarriageIntentionsSection';
import { ParentsSection } from '@/features/profile-sections/sections/ParentsSection';
import { PersonalitySection } from '@/features/profile-sections/sections/PersonalitySection';
import { ProfessionalCareerSection } from '@/features/profile-sections/sections/ProfessionalCareerSection';
import { SiblingsSection } from '@/features/profile-sections/sections/SiblingsSection';
import type { PublicProfile } from '@/types/api/UserProfile';
import type { DummyOverlay } from '@/types/DummyOverlay';

import { renderSection } from './_harness';

type P = PublicProfile & DummyOverlay;

const deckOnly: P = { user_id: 'u1', first_name: 'Sara', view: 'deck' };

function expectNoLeakedPlaceholders(): void {
  expect(screen.queryByText(/undefined/)).toBeNull();
  expect(screen.queryByText(/null/)).toBeNull();
  expect(screen.queryByText(/\(\s*\)/)).toBeNull();
}

describe.each([
  ['AboutMeSection', (p: P) => <AboutMeSection profile={p} />, 'about-me-section'],
  ['AddressSection', (p: P) => <AddressSection profile={p} />, 'address-section'],
  ['EducationSection', (p: P) => <EducationSection profile={p} />, 'education-section'],
  ['FaithSection', (p: P) => <FaithSection profile={p} />, 'faith-section'],
  ['FuturePlansSection', (p: P) => <FuturePlansSection profile={p} />, 'future-plans-section'],
  ['MarriageIntentionsSection', (p: P) => <MarriageIntentionsSection profile={p} />, 'marriage-intentions-section'],
  ['ParentsSection', (p: P) => <ParentsSection profile={p} />, 'parents-section'],
  ['PersonalitySection', (p: P) => <PersonalitySection profile={p} />, 'personality-section'],
  ['ProfessionalCareerSection', (p: P) => <ProfessionalCareerSection profile={p} />, 'professional-career-section'],
  ['SiblingsSection', (p: P) => <SiblingsSection profile={p} />, 'siblings-section'],
])('%s', (_name, render, testID) => {
  it('given a deck-view profile (fields absent), then the section is hidden', () => {
    renderSection(render(deckOnly));
    expect(screen.queryByTestId(testID)).toBeNull();
  });
});

describe('EducationSection missing values', () => {
  it('given a degree with an undefined year, then shows the bare degree', () => {
    renderSection(
      <EducationSection profile={{ ...deckOnly, highest_degree: 'BSc', graduation_year: undefined }} />,
    );
    expect(screen.getByText('BSc')).toBeTruthy();
    expectNoLeakedPlaceholders();
  });

  it('given a degree with a null year, then shows the bare degree', () => {
    renderSection(
      <EducationSection profile={{ ...deckOnly, highest_degree: 'BSc', graduation_year: null }} />,
    );
    expect(screen.getByText('BSc')).toBeTruthy();
  });

  it('given a degree with a year, then shows it in brackets', () => {
    renderSection(
      <EducationSection profile={{ ...deckOnly, highest_degree: 'BSc', graduation_year: 2019 }} />,
    );
    expect(screen.getByText('BSc (2019)')).toBeTruthy();
  });

  it('given only a year and no degree, then the section is hidden', () => {
    renderSection(<EducationSection profile={{ ...deckOnly, graduation_year: 2019 }} />);
    expect(screen.queryByTestId('education-section')).toBeNull();
  });

  it('given blank strings, then the section is hidden', () => {
    renderSection(
      <EducationSection
        profile={{ ...deckOnly, highest_degree: '', education_level: '  ', college_name: '', high_school: ' ' }}
      />,
    );
    expect(screen.queryByTestId('education-section')).toBeNull();
  });

  it('given an empty highest_degree but an education_level, then falls back to the level', () => {
    renderSection(
      <EducationSection profile={{ ...deckOnly, highest_degree: '', education_level: 'Masters' }} />,
    );
    expect(screen.getByText('Masters')).toBeTruthy();
  });

  it('given high school and higher secondary with undefined years, then shows bare names', () => {
    renderSection(
      <EducationSection
        profile={{ ...deckOnly, high_school: 'City High', higher_secondary: 'City College' }}
      />,
    );
    expect(screen.getByText('City High')).toBeTruthy();
    expect(screen.getByText('City College')).toBeTruthy();
    expectNoLeakedPlaceholders();
  });
});

describe('FaithSection missing values', () => {
  it('given only religion, then renders exactly that chip', () => {
    renderSection(<FaithSection profile={{ ...deckOnly, religion: 'Islam' }} />);
    expect(screen.getByTestId('faith-religion-chip')).toBeTruthy();
    expect(screen.queryByTestId('faith-subsect-chip')).toBeNull();
    expect(screen.queryByTestId('faith-religious-level-chip')).toBeNull();
  });

  it('given empty-string subsect and null level, then those chips are hidden', () => {
    renderSection(
      <FaithSection
        profile={{ ...deckOnly, religion: 'Islam', subsect: '', religious_level: null }}
      />,
    );
    expect(screen.queryByTestId('faith-subsect-chip')).toBeNull();
    expect(screen.queryByTestId('faith-religious-level-chip')).toBeNull();
  });
});

describe('ProfessionalCareerSection missing values', () => {
  it('given partial fields, then only present rows render', () => {
    renderSection(
      <ProfessionalCareerSection
        profile={{ ...deckOnly, job_title: 'Engineer', employer_name: '', salary_range: null }}
      />,
    );
    expect(screen.getByTestId('career-job-title-chip')).toBeTruthy();
    expect(screen.queryByTestId('career-employer-chip')).toBeNull();
    expect(screen.queryByTestId('career-salary-chip')).toBeNull();
    expect(screen.queryByTestId('career-category-chip')).toBeNull();
  });
});

describe('AddressSection missing values', () => {
  it('given only a family address, then only that row renders', () => {
    renderSection(<AddressSection profile={{ ...deckOnly, family_residence_address: 'Ring 5' }} />);
    expect(screen.getByTestId('address-family-chip')).toBeTruthy();
    expect(screen.queryByTestId('address-city-chip')).toBeNull();
    expect(screen.queryByTestId('address-district-chip')).toBeNull();
  });

  it('given whitespace values, then the section is hidden', () => {
    renderSection(<AddressSection profile={{ ...deckOnly, district: '  ', current_residence_city: '' }} />);
    expect(screen.queryByTestId('address-section')).toBeNull();
  });
});

describe('ParentsSection missing values', () => {
  it('given only a father name, then renders father only with no mother block', () => {
    renderSection(<ParentsSection profile={{ ...deckOnly, fathers_name: 'Khalid' }} />);
    expect(screen.getByTestId('parents-father-name')).toBeTruthy();
    expect(screen.queryByTestId('parents-mother-block')).toBeNull();
    expect(screen.queryByTestId('parents-father-job-chip')).toBeNull();
    expect(screen.queryByTestId('parents-father-retired-chip')).toBeNull();
    expectNoLeakedPlaceholders();
  });

  it('given a mother name with undefined job and retired, then no job/retired chips render', () => {
    renderSection(<ParentsSection profile={{ ...deckOnly, mothers_name: 'Samina' }} />);
    expect(screen.queryByTestId('parents-mother-job-chip')).toBeNull();
    expect(screen.queryByTestId('parents-mother-retired-chip')).toBeNull();
  });

  it('given blank parent names, then the section is hidden', () => {
    renderSection(<ParentsSection profile={{ ...deckOnly, fathers_name: '', mothers_name: ' ' }} />);
    expect(screen.queryByTestId('parents-section')).toBeNull();
  });

  it('given retired "NO", then shows Not retired', () => {
    renderSection(
      <ParentsSection profile={{ ...deckOnly, fathers_name: 'K', father_retired: 'NO' }} />,
    );
    expect(screen.getByText('Not retired')).toBeTruthy();
  });
});

describe('AboutMeSection missing values', () => {
  it('given has_children false, then shows No children (false is a value)', () => {
    renderSection(<AboutMeSection profile={{ ...deckOnly, has_children: false }} />);
    expect(screen.getByText('No children')).toBeTruthy();
  });

  it('given has_children undefined or null, then no children chip', () => {
    renderSection(<AboutMeSection profile={{ ...deckOnly, marital_status: 'Single', has_children: undefined }} />);
    expect(screen.queryByTestId('about-children-chip')).toBeNull();
  });

  it('given blank marital status and blank about_me, then the section is hidden', () => {
    renderSection(
      <AboutMeSection
        profile={{ ...deckOnly, marital_status: ' ', preferences: { about_me: '   ' } }}
      />,
    );
    expect(screen.queryByTestId('about-me-section')).toBeNull();
  });

  it('given about_me text, then renders it', () => {
    renderSection(
      <AboutMeSection profile={{ ...deckOnly, preferences: { about_me: 'Hello there' } }} />,
    );
    expect(screen.getByText('Hello there')).toBeTruthy();
  });
});

describe('FuturePlansSection booleans', () => {
  it('given move_abroad false, then shows its chip (false is a value)', () => {
    renderSection(<FuturePlansSection profile={{ ...deckOnly, move_abroad: false }} />);
    expect(screen.getByText("Won't move abroad")).toBeTruthy();
    expect(screen.queryByTestId('future-children-chip')).toBeNull();
  });

  it('given has_children true, then shows the children chip', () => {
    renderSection(<FuturePlansSection profile={{ ...deckOnly, has_children: true }} />);
    expect(screen.getByTestId('future-children-chip')).toBeTruthy();
    expect(screen.queryByTestId('future-move-abroad-chip')).toBeNull();
  });
});

describe('MarriageIntentionsSection missing values', () => {
  it('given blank marriage_time, then hidden', () => {
    renderSection(<MarriageIntentionsSection profile={{ ...deckOnly, marriage_time: '  ' }} />);
    expect(screen.queryByTestId('marriage-intentions-section')).toBeNull();
  });

  it('given undefined first_name and a marriage_time, then no "undefined" text', () => {
    renderSection(
      <MarriageIntentionsSection profile={{ user_id: 'u', marriage_time: 'Within 2 years' }} />,
    );
    expect(screen.getByTestId('marriage-intentions-section')).toBeTruthy();
    expectNoLeakedPlaceholders();
  });
});

describe('SiblingsSection missing values', () => {
  it('given a sibling with only a name, then renders the name and no chips', () => {
    renderSection(<SiblingsSection profile={{ ...deckOnly, siblings: [{ name: 'Zara' } as never] }} />);
    expect(screen.getByTestId('sibling-name-0')).toBeTruthy();
    expect(screen.queryByTestId('sibling-gender-chip-0')).toBeNull();
    expect(screen.queryByTestId('sibling-age-chip-0')).toBeNull();
    expect(screen.queryByTestId('sibling-marital-chip-0')).toBeNull();
    expect(screen.queryByTestId('sibling-profession-chip-0')).toBeNull();
    expectNoLeakedPlaceholders();
  });

  it('given blank sibling fields, then they are hidden', () => {
    renderSection(
      <SiblingsSection
        profile={{
          ...deckOnly,
          siblings: [{ name: '', gender: ' ', marital_status: '', profession: '', sibling_age: '' }],
        }}
      />,
    );
    expect(screen.queryByTestId('sibling-name-0')).toBeNull();
    expect(screen.queryByTestId('sibling-gender-chip-0')).toBeNull();
    expect(screen.queryByTestId('sibling-age-chip-0')).toBeNull();
    expect(screen.queryByTestId('sibling-profession-chip-0')).toBeNull();
  });

  it('given sibling_age "24" as text, then shows 24 years', () => {
    renderSection(
      <SiblingsSection
        profile={{
          ...deckOnly,
          siblings: [{ name: 'Z', sibling_age: '24', marital_status: null, gender: null, profession: null }],
        }}
      />,
    );
    expect(screen.getByText('24 years')).toBeTruthy();
  });
});

describe('PersonalitySection missing values', () => {
  it('given preferences without traits, then hidden', () => {
    renderSection(<PersonalitySection profile={{ ...deckOnly, preferences: { about_me: 'x' } }} />);
    expect(screen.queryByTestId('personality-section')).toBeNull();
  });

  it('given undefined preferences, then hidden', () => {
    renderSection(<PersonalitySection profile={{ ...deckOnly, preferences: undefined }} />);
    expect(screen.queryByTestId('personality-section')).toBeNull();
  });
});
