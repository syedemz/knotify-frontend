/**
 * OtherProfileScreen — view-aware rendering of `GET /profiles/:userId`.
 *
 * The backend returns `view: 'full' | 'request' | 'deck'`; fields outside the
 * returned view are absent. Deck-sized data for a friend (backend not deployed
 * yet) must render without "undefined"/"null" text and with empty sections hidden.
 */


// ── openChatRoom mock ──────────────────────────────────────────────────────────

const mockOpenChatRoom = jest.fn<Promise<void>, [string]>().mockResolvedValue(undefined);

jest.mock('@/features/chat/navigation/openChatRoom', () => ({
  chatRoomExistsForUser: jest.fn().mockResolvedValue(true),
  useOpenChatRoom: () => mockOpenChatRoom,
}));

// ── Native module mocks ────────────────────────────────────────────────────────

jest.mock('react-native-safe-area-context', () => {
  const RN = require('react-native') as typeof import('react-native');
  const Rct = require('react') as typeof import('react');
  const INSETS = { top: 0, right: 0, bottom: 0, left: 0 };
  const ctx = Rct.createContext(INSETS);
  return {
    SafeAreaProvider: function (props: any) {
      return Rct.createElement(ctx.Provider, { value: INSETS }, Rct.createElement(RN.View, null, props.children));
    },
    SafeAreaConsumer: function (props: any) { return props.children(INSETS); },
    SafeAreaView: function (props: any) { return Rct.createElement(RN.View, null, props.children); },
    SafeAreaInsetsContext: ctx,
    useSafeAreaInsets: function () { return INSETS; },
    useSafeAreaFrame: function () { return { x: 0, y: 0, width: 375, height: 812 }; },
    initialWindowMetrics: { insets: INSETS, frame: { x: 0, y: 0, width: 375, height: 812 } },
  };
});


import React from 'react';
import { render, screen } from '@testing-library/react-native';
import { ThemeProvider } from '@/theme';
import { OtherProfileScreen } from '@/features/profile/screens/OtherProfileScreen';
import type { PublicProfile } from '@/types/api/UserProfile';



const FRIEND_ID = 'friend-001';

const deckProfile: PublicProfile = {
  user_id: FRIEND_ID,
  first_name: 'Mehvish',
  last_name: 'Khan',
  username: 'mehvish_k',
  sex: 'Female',
  age: 27,
  photo_url: null,
  chosen_profile_avatar: null,
  current_residence_city: 'Berlin',
  current_residence_country: 'Germany',
  resident_country_code: 'DE',
  job_title: 'Designer',
  profile_complete_verified: true,
  view: 'deck',
};

const fullProfile: PublicProfile = {
  ...deckProfile,
  view: 'full',
  phone_number: '+4915112345678',
  religion: 'Islam',
  subsect: 'Sunni',
  religious_level: 'Practicing',
  highest_degree: 'MSc Design',
  graduation_year: 2020,
  college_name: 'TU Berlin',
  higher_secondary: 'Abitur School',
  higher_secondary_passing_year: 2014,
  high_school: 'Gymnasium',
  high_school_passing_year: 2012,
  professional_category: 'Creative',
  employer_name: 'Studio X',
  employment_type: 'Full-time',
  office_address: 'Mitte 1',
  salary_range: '50k-70k',
  fathers_name: 'Imran Khan',
  fathers_job: 'Engineer',
  father_retired: 'YES',
  mothers_name: 'Nadia Khan',
  mothers_job: 'Teacher',
  mother_retired: 'NO',
  district: 'Mitte',
  family_residence_address: 'Hauptstr 3',
  marital_status: 'Never Married',
  has_children: false,
  move_abroad: false,
  marriage_time: 'Within 2 years',
  preferences: { about_me: 'Love travel and art', personalityTraits: ['Creative'] },
  siblings: [
    { name: 'Omar', sibling_age: '30', marital_status: 'Married', gender: 'Male', profession: 'Doctor' },
  ],
};

let mockProfileData: PublicProfile | undefined = undefined;

jest.mock('@/features/friends/api', () => ({
  useFriendsQuery: () => ({ data: [{ user_id: FRIEND_ID }], isLoading: false, isError: false }),
}));

jest.mock('@/features/friendRequests/api', () => ({
  useIncomingRequestsQuery: () => ({
    data: [{ request_id: 'req-1', from_user_id: 'requester-001' }],
    isLoading: false,
    isError: false,
  }),
  useAcceptFriendRequestMutation: () => ({ mutate: jest.fn(), isPending: false }),
  useDeclineFriendRequestMutation: () => ({ mutate: jest.fn(), isPending: false }),
}));

jest.mock('@/features/profile/api', () => ({
  useProfileQuery: () => ({ data: mockProfileData, isLoading: false, isError: false }),
  profileQueryKey: (userId: string) => ['profile', userId],
}));

jest.mock('@/features/blocks/api', () => ({
  useBlockUserMutation: () => ({ mutate: jest.fn(), isPending: false }),
}));

let mockRoute: { params: { userId: string; source: 'friend' | 'request' } };

jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ goBack: jest.fn(), navigate: jest.fn() }),
  useRoute: () => mockRoute,
}));

function renderScreen() {
  return render(
    <ThemeProvider>
      <OtherProfileScreen />
    </ThemeProvider>,
  );
}

type Json = { children?: (Json | string)[] | null } | string;

function collectText(node: Json | Json[] | null): string[] {
  if (node === null) return [];
  if (Array.isArray(node)) return node.flatMap(collectText);
  if (typeof node === 'string') return [node];
  return (node.children ?? []).flatMap((c) => collectText(c));
}

function expectNoPlaceholderText(): void {
  const texts = collectText(screen.toJSON() as Json | Json[] | null);
  const offenders = texts.filter((t) => /undefined|null|\(\s*\)/.test(t));
  expect(offenders).toEqual([]);
}

const HIDDEN_WHEN_DECK = [
  'about-me-section',
  'faith-section',
  'education-section',
  'parents-section',
  'siblings-section',
  'personality-section',
  'future-plans-section',
  'marriage-intentions-section',
];

beforeEach(() => {
  mockRoute = { params: { userId: FRIEND_ID, source: 'friend' } };
});

describe('OtherProfileScreen — deck-view profile for a friend (backend not serving full view)', () => {
  beforeEach(() => {
    mockProfileData = deckProfile;
  });

  it('renders without crashing', () => {
    renderScreen();
    expect(screen.getByTestId('other-profile-scroll')).toBeTruthy();
  });

  it('renders no "undefined", "null" or empty-bracket text anywhere', () => {
    renderScreen();
    expectNoPlaceholderText();
  });

  it.each(HIDDEN_WHEN_DECK)('hides the empty %s', (testID) => {
    renderScreen();
    expect(screen.queryByTestId(testID)).toBeNull();
  });

  it('shows only deck-derived rows in career and address (job title, city)', () => {
    renderScreen();
    expect(screen.getByTestId('career-job-title-chip')).toBeTruthy();
    expect(screen.queryByTestId('career-employer-chip')).toBeNull();
    expect(screen.queryByTestId('career-salary-chip')).toBeNull();
    expect(screen.getByTestId('address-city-chip')).toBeTruthy();
    expect(screen.queryByTestId('address-family-chip')).toBeNull();
  });

  it('shows no phone row when phone_number is absent', () => {
    renderScreen();
    expect(screen.queryByTestId('contact-phone-row')).toBeNull();
  });
});

describe('OtherProfileScreen — full-view profile for a friend', () => {
  beforeEach(() => {
    mockProfileData = fullProfile;
  });

  it('renders no "undefined", "null" or empty-bracket text anywhere', () => {
    renderScreen();
    expectNoPlaceholderText();
  });

  it('renders the Faith values', () => {
    renderScreen();
    expect(screen.getByTestId('faith-section')).toBeTruthy();
    expect(screen.getByText('Islam')).toBeTruthy();
    expect(screen.getByText('Sunni')).toBeTruthy();
    expect(screen.getByText('Practicing')).toBeTruthy();
  });

  it('renders the Education values with years', () => {
    renderScreen();
    expect(screen.getByText('MSc Design (2020)')).toBeTruthy();
    expect(screen.getByText('TU Berlin')).toBeTruthy();
    expect(screen.getByText('Abitur School (2014)')).toBeTruthy();
    expect(screen.getByText('Gymnasium (2012)')).toBeTruthy();
  });

  it('renders the Professional career values', () => {
    renderScreen();
    expect(screen.getByTestId('professional-career-section')).toBeTruthy();
    expect(screen.getByTestId('career-category-chip')).toBeTruthy();
    expect(screen.getByText('Studio X')).toBeTruthy();
    expect(screen.getByText('50k-70k')).toBeTruthy();
  });

  it('renders the Parents values', () => {
    renderScreen();
    expect(screen.getByText('Imran Khan')).toBeTruthy();
    expect(screen.getByText('Nadia Khan')).toBeTruthy();
    expect(screen.getByText('Retired')).toBeTruthy();
    expect(screen.getByText('Not retired')).toBeTruthy();
  });

  it('renders the Address values', () => {
    renderScreen();
    expect(screen.getByText('Hauptstr 3')).toBeTruthy();
    expect(screen.getByText('Mitte')).toBeTruthy();
  });

  it('renders the Siblings values', () => {
    renderScreen();
    expect(screen.getByText('Omar')).toBeTruthy();
    expect(screen.getByText('30 years')).toBeTruthy();
    expect(screen.getByText('Doctor')).toBeTruthy();
  });

  it('renders About me, including has_children=false as "No children"', () => {
    renderScreen();
    expect(screen.getByText('Love travel and art')).toBeTruthy();
    expect(screen.getByText('Never Married')).toBeTruthy();
    expect(screen.getByText('No children')).toBeTruthy();
  });

  it('shows the phone row when phone_number is present', () => {
    renderScreen();
    expect(screen.getByText('+4915112345678')).toBeTruthy();
  });
});

describe('OtherProfileScreen — request-view profile', () => {
  it('shows sections but no phone number', () => {
    mockRoute = { params: { userId: 'requester-001', source: 'request' } };
    mockProfileData = { ...fullProfile, user_id: 'requester-001', view: 'request', phone_number: undefined };
    renderScreen();
    expect(screen.getByTestId('faith-section')).toBeTruthy();
    expect(screen.queryByTestId('contact-phone-row')).toBeNull();
    expectNoPlaceholderText();
  });
});
