/**
 * Tests for ContactActionsSection (story 12.2 + story 17.F4.4).
 *
 * (a) Full-data render — viewer=other, phone_number set, no source prop.
 * (b) Section-level hide — viewer=self returns null.
 * (c) Chip-level hide — phone row hides when phone_number is null.
 * (d) Block button visibility — story 17.F4.4.
 */

const mockGoBack = jest.fn();
const mockBlockMutate = jest.fn();

jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({
    goBack: mockGoBack,
  }),
}));

jest.mock('@/features/blocks/api', () => ({
  useBlockUserMutation: () => ({
    mutate: mockBlockMutate,
    isPending: false,
  }),
}));

import React from 'react';
import { Share } from 'react-native';
import { screen, fireEvent } from '@testing-library/react-native';
import { ContactActionsSection } from '@/features/profile-sections/sections/ContactActionsSection';
import { renderSection, fullProfile, buildProfile } from './_harness';

beforeEach(() => {
  jest.clearAllMocks();
});

describe('ContactActionsSection', () => {
  let shareSpy: jest.SpyInstance;

  beforeEach(() => {
    shareSpy = jest
      .spyOn(Share, 'share')
      .mockResolvedValue({ action: Share.sharedAction });
  });

  afterEach(() => {
    shareSpy.mockRestore();
  });

  describe('(a) full-data render — viewer=other, no source', () => {
    it('renders contact-actions-section testID', () => {
      renderSection(<ContactActionsSection profile={fullProfile} viewer="other" />);
      expect(screen.getByTestId('contact-actions-section')).toBeTruthy();
    });

    it('renders phone row when phone_number is set (source not set → not request)', () => {
      renderSection(<ContactActionsSection profile={fullProfile} viewer="other" />);
      expect(screen.getByTestId('contact-phone-row')).toBeTruthy();
    });

    it('renders the Share profile row-link button (source not set → not request)', () => {
      renderSection(<ContactActionsSection profile={fullProfile} viewer="other" />);
      expect(screen.getByTestId('share-profile-button-row-link')).toBeTruthy();
    });

    it('pressing Share calls Share.share', () => {
      renderSection(<ContactActionsSection profile={fullProfile} viewer="other" />);
      fireEvent.press(screen.getByTestId('share-profile-button-row-link'));
      expect(shareSpy).toHaveBeenCalledTimes(1);
    });

    it('renders disabled Favourite button', () => {
      renderSection(<ContactActionsSection profile={fullProfile} viewer="other" />);
      expect(screen.getByTestId('contact-favourite-btn')).toBeTruthy();
    });

    it('renders disabled Block button (triad)', () => {
      renderSection(<ContactActionsSection profile={fullProfile} viewer="other" />);
      expect(screen.getByTestId('contact-block-btn')).toBeTruthy();
    });

    it('renders disabled Report button', () => {
      renderSection(<ContactActionsSection profile={fullProfile} viewer="other" />);
      expect(screen.getByTestId('contact-report-btn')).toBeTruthy();
    });

    it('does NOT render block action button when source is not friend|request', () => {
      renderSection(<ContactActionsSection profile={fullProfile} viewer="other" />);
      expect(screen.queryByTestId('contact-block-action-button')).toBeNull();
    });
  });

  describe('(b) section-level hide — viewer=self', () => {
    it('returns null for viewer=self', () => {
      renderSection(<ContactActionsSection profile={fullProfile} viewer="self" />);
      expect(screen.queryByTestId('contact-actions-section')).toBeNull();
    });
  });

  describe('(c) chip-level hide — phone row', () => {
    it('hides phone row when phone_number is null but still renders section', () => {
      const profile = buildProfile({ phone_number: null });
      renderSection(<ContactActionsSection profile={profile} viewer="other" />);
      expect(screen.queryByTestId('contact-phone-row')).toBeNull();
      // Section still renders (disabled triad is always available)
      expect(screen.getByTestId('contact-actions-section')).toBeTruthy();
    });
  });

  describe('(d) block button visibility — story 17.F4.4', () => {
    it('renders block action button when source=friend', () => {
      renderSection(
        <ContactActionsSection profile={fullProfile} viewer="other" source="friend" />,
      );
      expect(screen.getByTestId('contact-block-action-button')).toBeTruthy();
    });

    it('renders block action button when source=request', () => {
      renderSection(
        <ContactActionsSection profile={fullProfile} viewer="other" source="request" />,
      );
      expect(screen.getByTestId('contact-block-action-button')).toBeTruthy();
    });

    it('does NOT render block action button when source=deck', () => {
      renderSection(
        <ContactActionsSection profile={fullProfile} viewer="other" source="deck" />,
      );
      expect(screen.queryByTestId('contact-block-action-button')).toBeNull();
    });

    it('hides phone row for source=request (privacy guard)', () => {
      renderSection(
        <ContactActionsSection profile={fullProfile} viewer="other" source="request" />,
      );
      expect(screen.queryByTestId('contact-phone-row')).toBeNull();
    });

    it('hides share button for source=request (privacy guard)', () => {
      renderSection(
        <ContactActionsSection profile={fullProfile} viewer="other" source="request" />,
      );
      expect(screen.queryByTestId('share-profile-button-row-link')).toBeNull();
    });

    it('shows phone row for source=friend', () => {
      renderSection(
        <ContactActionsSection profile={fullProfile} viewer="other" source="friend" />,
      );
      expect(screen.getByTestId('contact-phone-row')).toBeTruthy();
    });
  });
});
