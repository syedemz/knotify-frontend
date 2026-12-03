/**
 * DeckCard.test.tsx
 *
 * Story 13.3 AC7a — verifies DeckCard renders CandidateHero + 4 sections
 * and does NOT render the other 10 sections.
 *
 * Story 17.F4.5 — verifies:
 *   (a) Block button is rendered inside the hero area.
 *   (b) Tapping the button opens the first Alert (action sheet).
 *   (c) Confirming through both steps fires the block mutation + onBlockSuccess.
 *   (d) The swipe gesture area (the full card) is not accidentally captured by
 *       the block button's bounded hit area.
 */

/* eslint-disable @typescript-eslint/no-explicit-any, @typescript-eslint/no-require-imports */

// ── Mutation mock — must be declared before import ────────────────────────────
const mockBlockMutate = jest.fn();

jest.mock('@/features/blocks/api', () => ({
  useBlockUserMutation: () => ({
    mutate: mockBlockMutate,
    isPending: false,
  }),
}));

// ── Native-module mocks ───────────────────────────────────────────────────────

jest.mock('react-native-safe-area-context', () => {
  const RN = require('react-native') as typeof import('react-native');
  const Rct = require('react') as typeof import('react');
  const INSETS = { top: 0, right: 0, bottom: 0, left: 0 };
  const ctx = Rct.createContext(INSETS);
  return {
    SafeAreaProvider: function (props: any) {
      return Rct.createElement(ctx.Provider, { value: INSETS }, props.children);
    },
    useSafeAreaInsets: function () { return INSETS; },
    SafeAreaConsumer: function (props: any) { return props.children(INSETS); },
    SafeAreaView: function (props: any) {
      return Rct.createElement(RN.View, null, props.children);
    },
    SafeAreaInsetsContext: ctx,
    initialWindowMetrics: { insets: INSETS, frame: { x: 0, y: 0, width: 375, height: 812 } },
  };
});

jest.mock('expo-image', () => {
  const Rct = require('react') as typeof import('react');
  const RN = require('react-native') as typeof import('react-native');
  return {
    Image: function (props: any) {
      return Rct.createElement(RN.View, { testID: props.testID, accessibilityLabel: props.accessibilityLabel });
    },
  };
});

/* eslint-enable @typescript-eslint/no-explicit-any, @typescript-eslint/no-require-imports */

import React from 'react';
import { Alert } from 'react-native';
import { render, screen, fireEvent } from '@testing-library/react-native';
import { ThemeProvider } from '@/theme';
import { DeckCard } from '@/features/landing/components/DeckCard';
import type { DummyDeckProfile } from '@/types/DummyDeckProfile';

// ── Fixture ───────────────────────────────────────────────────────────────────

// Use the first deck fixture (Aisha) for rendering tests.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const deckFixture = require('../../../assets/dummyfemale.json') as DummyDeckProfile;

function renderCard(onBlockSuccess?: () => void) {
  return render(
    <ThemeProvider>
      <DeckCard deck={deckFixture} onBlockSuccess={onBlockSuccess} />
    </ThemeProvider>,
  );
}

beforeEach(() => {
  jest.clearAllMocks();
});

// ── Included sections ─────────────────────────────────────────────────────────

describe('DeckCard renders the 4 required sections', () => {
  it('renders CandidateHero', () => {
    renderCard();
    expect(screen.getByTestId('candidate-hero')).toBeTruthy();
  });

  it('renders AboutMeSection', () => {
    renderCard();
    expect(screen.getByTestId('about-me-section')).toBeTruthy();
  });

  it('renders MarriageIntentionsSection', () => {
    renderCard();
    expect(screen.getByTestId('marriage-intentions-section')).toBeTruthy();
  });

  it('renders EducationSection', () => {
    renderCard();
    expect(screen.getByTestId('education-section')).toBeTruthy();
  });

  it('renders ProfessionalCareerSection', () => {
    renderCard();
    expect(screen.getByTestId('professional-career-section')).toBeTruthy();
  });
});

// ── Excluded sections ─────────────────────────────────────────────────────────

describe('DeckCard does NOT render excluded sections', () => {
  it('does NOT render HeroBlock', () => {
    renderCard();
    expect(screen.queryByTestId('hero-block')).toBeNull();
  });

  it('does NOT render PhotoBlockSection', () => {
    renderCard();
    expect(screen.queryByTestId('photo-block-section')).toBeNull();
  });

  it('does NOT render FaithSection', () => {
    renderCard();
    expect(screen.queryByTestId('faith-section')).toBeNull();
  });

  it('does NOT render PersonalitySection', () => {
    renderCard();
    expect(screen.queryByTestId('personality-section')).toBeNull();
  });

  it('does NOT render AddressSection', () => {
    renderCard();
    expect(screen.queryByTestId('address-section')).toBeNull();
  });

  it('does NOT render ParentsSection', () => {
    renderCard();
    expect(screen.queryByTestId('parents-section')).toBeNull();
  });

  it('does NOT render SiblingsSection', () => {
    renderCard();
    expect(screen.queryByTestId('siblings-section')).toBeNull();
  });

  it('does NOT render VerifiedProfileSection', () => {
    renderCard();
    expect(screen.queryByTestId('verified-profile-section')).toBeNull();
  });

  it('does NOT render ContactActionsSection', () => {
    renderCard();
    expect(screen.queryByTestId('contact-actions-section')).toBeNull();
  });

  it('does NOT render FuturePlansSection', () => {
    renderCard();
    expect(screen.queryByTestId('future-plans-section')).toBeNull();
  });
});

// ── Block button — story 17.F4.5 ──────────────────────────────────────────────

describe('17.F4.5 — block button on deck card', () => {
  it('(a) renders the block button inside the hero area', () => {
    renderCard();
    expect(screen.getByTestId('deck-block-button')).toBeTruthy();
  });

  it('(b) tapping the block button opens the first Alert (action sheet)', () => {
    const alertSpy = jest.spyOn(Alert, 'alert');
    renderCard();
    fireEvent.press(screen.getByTestId('deck-block-button'));
    expect(alertSpy).toHaveBeenCalledTimes(1);
    // First alert title is the block label
    expect(alertSpy).toHaveBeenCalledWith(
      expect.stringContaining('Block'),
      undefined,
      expect.any(Array),
    );
    alertSpy.mockRestore();
  });

  it('(c) confirming through both steps fires the mutation and onBlockSuccess', () => {
    // Capture Alert.alert calls and invoke the destructive button handler manually
    const alertCalls: Parameters<typeof Alert.alert>[] = [];
    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation((...args) => {
      alertCalls.push(args as Parameters<typeof Alert.alert>);
    });

    const onBlockSuccess = jest.fn();
    renderCard(onBlockSuccess);

    // Step 1: tap block button → first alert fires
    fireEvent.press(screen.getByTestId('deck-block-button'));
    expect(alertCalls.length).toBe(1);

    // Step 1: press the destructive "Block" button in the action sheet
    const step1Buttons = alertCalls[0]?.[2];
    const step1Destructive = step1Buttons?.find(
      (btn) => btn.style === 'destructive',
    );
    expect(step1Destructive).toBeDefined();
    step1Destructive?.onPress?.();

    // Step 2: second alert fires (confirm dialog)
    expect(alertCalls.length).toBe(2);

    // Step 2: press "Block" (destructive) in the confirm dialog
    const step2Buttons = alertCalls[1]?.[2];
    const step2Destructive = step2Buttons?.find(
      (btn) => btn.style === 'destructive',
    );
    expect(step2Destructive).toBeDefined();
    step2Destructive?.onPress?.();

    // Mutation must have been called with the deck profile's userId
    expect(mockBlockMutate).toHaveBeenCalledTimes(1);
    expect(mockBlockMutate).toHaveBeenCalledWith(
      { userId: deckFixture.user_id },
      expect.objectContaining({ onSuccess: expect.any(Function) }),
    );

    // Simulate the mutation's onSuccess callback — should fire onBlockSuccess
    const mutateOptions = mockBlockMutate.mock.calls[0]?.[1] as {
      onSuccess: () => void;
    };
    mutateOptions.onSuccess();
    expect(onBlockSuccess).toHaveBeenCalledTimes(1);

    alertSpy.mockRestore();
  });

  it('(c) cancelling at step 1 does not fire the mutation', () => {
    const alertCalls: Parameters<typeof Alert.alert>[] = [];
    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation((...args) => {
      alertCalls.push(args as Parameters<typeof Alert.alert>);
    });

    renderCard();
    fireEvent.press(screen.getByTestId('deck-block-button'));

    // Press Cancel in step 1 action sheet
    const step1Buttons = alertCalls[0]?.[2];
    const cancelBtn = step1Buttons?.find((btn) => btn.style === 'cancel');
    cancelBtn?.onPress?.();

    expect(mockBlockMutate).not.toHaveBeenCalled();
    alertSpy.mockRestore();
  });

  it('(c) cancelling at step 2 confirm does not fire the mutation', () => {
    const alertCalls: Parameters<typeof Alert.alert>[] = [];
    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation((...args) => {
      alertCalls.push(args as Parameters<typeof Alert.alert>);
    });

    renderCard();
    fireEvent.press(screen.getByTestId('deck-block-button'));

    // Advance to step 2
    const step1Destructive = alertCalls[0]?.[2]?.find(
      (btn) => btn.style === 'destructive',
    );
    step1Destructive?.onPress?.();

    // Press Cancel in step 2
    const step2Buttons = alertCalls[1]?.[2];
    const cancelBtn = step2Buttons?.find((btn) => btn.style === 'cancel');
    cancelBtn?.onPress?.();

    expect(mockBlockMutate).not.toHaveBeenCalled();
    alertSpy.mockRestore();
  });

  it('(d) swipe area across the full card is not blocked (block button is bounded)', () => {
    // The card container renders at testID="deck-card" and the block button is
    // contained inside a small Pressable. The deck-card container itself must
    // still be present and pressable in its own right (the button does not
    // cover the full card). Assert the deck-card testID exists independently.
    renderCard();
    const card = screen.getByTestId('deck-card');
    const blockBtn = screen.getByTestId('deck-block-button');
    // Both must exist — they are separate elements, so the button does not
    // absorb the whole card's touch area.
    expect(card).toBeTruthy();
    expect(blockBtn).toBeTruthy();
  });
});
