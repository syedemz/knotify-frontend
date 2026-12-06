/**
 * SendRequestModal.test.tsx — preflight check + two-step confirmation modal.
 *
 * Story 17.F4.7 adds a preflight `useCanRequestQuery` gate. This file covers:
 *
 *   Preflight behaviour
 *   ─────────────────
 *   1. Loading state renders a spinner, no Lottie / buttons.
 *   2. `can_request: true` → existing ask → confirm → sending flow unblocked.
 *   3. `can_request: false, reason: 'blocked'` → dismiss-only cannotSend copy.
 *   4. `can_request: false, reason: 'criteria_not_met'` → dismiss-only cannotSend
 *      copy (IDENTICAL text to 'blocked', per B4 decision 2026-12-03).
 *   5. `can_request: false, reason: 'already_friends'` → dismiss-only alreadyFriends.
 *   6. `can_request: false, reason: 'request_pending'` → dismiss-only requestPending.
 *   7. 'blocked' and 'criteria_not_met' render IDENTICAL modal text.
 *   8. Send button (Yes ask/confirm) is only present on `can_request: true` path.
 *   9. `['deck']` invalidation fires on each `can_request: false` branch.
 *
 *   Existing confirmation-flow behaviour (unchanged, now needs can_request: true)
 *   ──────────────────────────────────────────────────────────────────────────────
 *   - Visibility: card hidden when visible=false; shown when visible=true.
 *   - Ask step: question text, Yes + No buttons.
 *   - Confirm step: advances on Yes at ask.
 *   - Sending step: Lottie swap, timer fires onConfirmed + onCancel.
 *   - Reopen resets to loading (which then resolves to ask on can_request: true).
 */

/* eslint-disable @typescript-eslint/no-explicit-any, @typescript-eslint/no-require-imports */

// ── Mocks (must be before imports) ───────────────────────────────────────────

// Control the preflight query result per test.
let mockCanRequestData: { can_request: boolean; reason?: string } | undefined;
let mockCanRequestIsLoading = false;
let mockCanRequestIsError = false;

jest.mock('@/features/friendRequests/api', () => ({
  ...jest.requireActual('@/features/friendRequests/api'),
  useCanRequestQuery: () => ({
    data: mockCanRequestData,
    isLoading: mockCanRequestIsLoading,
    isError: mockCanRequestIsError,
  }),
}));

// Mock QueryClient so invalidateQueries is spy-able.
const mockInvalidateQueries = jest.fn();
jest.mock('@tanstack/react-query', () => {
  const actual = jest.requireActual('@tanstack/react-query');
  return {
    ...actual,
    useQueryClient: () => ({
      invalidateQueries: mockInvalidateQueries,
    }),
  };
});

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

/* eslint-enable @typescript-eslint/no-explicit-any, @typescript-eslint/no-require-imports */

import React from 'react';
import { render, screen, fireEvent, act } from '@testing-library/react-native';
import { ThemeProvider } from '@/theme';
import { t } from '@/labels';
import { SendRequestModal } from '@/features/landing/components/SendRequestModal';

// ── Helpers ───────────────────────────────────────────────────────────────────

const STUB_USER_ID = 'user-abc-123';

function renderModal(overrides: Partial<React.ComponentProps<typeof SendRequestModal>> = {}) {
  const props: React.ComponentProps<typeof SendRequestModal> = {
    visible: true,
    userId: STUB_USER_ID,
    targetName: 'Aisha Khan',
    onCancel: jest.fn(),
    onConfirmed: jest.fn(),
    ...overrides,
  };
  const utils = render(
    <ThemeProvider>
      <SendRequestModal {...props} />
    </ThemeProvider>,
  );
  return { ...utils, props };
}

/** Set up the mock to return `can_request: true` (normal flow). */
function mockCanRequest() {
  mockCanRequestIsLoading = false;
  mockCanRequestIsError = false;
  mockCanRequestData = { can_request: true };
}

/** Set up the mock to return a denied response with the given reason. */
function mockCannotRequest(reason: string) {
  mockCanRequestIsLoading = false;
  mockCanRequestIsError = false;
  mockCanRequestData = { can_request: false, reason };
}

/** Set up the mock to simulate a loading in-flight preflight. */
function mockPreflightLoading() {
  mockCanRequestIsLoading = true;
  mockCanRequestIsError = false;
  mockCanRequestData = undefined;
}

/**
 * Set up the mock to simulate a failed preflight query (e.g. 403 from the
 * backend, 5xx, network failure, or a 401 that couldn't be recovered via
 * silent refresh). Modal must not get stuck on the loading spinner —
 * covered by the "SendRequestModal — preflight error" describe block below.
 */
function mockPreflightError() {
  mockCanRequestIsLoading = false;
  mockCanRequestIsError = true;
  mockCanRequestData = undefined;
}

// ── Setup / teardown ──────────────────────────────────────────────────────────

beforeEach(() => {
  mockInvalidateQueries.mockClear();
  // Default: can send (most existing tests rely on this).
  mockCanRequest();
});

afterEach(() => {
  mockCanRequestData = undefined;
  mockCanRequestIsLoading = false;
  mockCanRequestIsError = false;
});

// ── Preflight: loading state ──────────────────────────────────────────────────

describe('SendRequestModal — preflight loading', () => {
  it('renders a spinner and NOT the Lottie or ask buttons while preflight is loading', () => {
    mockPreflightLoading();
    renderModal();
    expect(screen.getByTestId('send-request-preflight-spinner')).toBeTruthy();
    expect(screen.queryByTestId('send-request-lottie-send')).toBeNull();
    expect(screen.queryByTestId('send-request-yes-ask')).toBeNull();
  });

  it('renders the card wrapper even while loading', () => {
    mockPreflightLoading();
    renderModal();
    expect(screen.getByTestId('send-request-card')).toBeTruthy();
  });
});

// ── Preflight: can_request: false branches ────────────────────────────────────

describe('SendRequestModal — cannot_send (blocked)', () => {
  beforeEach(() => mockCannotRequest('blocked'));

  it('renders cannotSend title', () => {
    renderModal();
    expect(screen.getByText(t('sendRequest.cannotSendTitle'))).toBeTruthy();
  });

  it('renders cannotSend body', () => {
    renderModal();
    expect(screen.getByText(t('sendRequest.cannotSendBody'))).toBeTruthy();
  });

  it('shows a Dismiss button, NOT Yes / No', () => {
    renderModal();
    expect(screen.getByTestId('send-request-dismiss')).toBeTruthy();
    expect(screen.queryByTestId('send-request-yes-ask')).toBeNull();
  });

  it('Dismiss fires onCancel', () => {
    const { props } = renderModal();
    fireEvent.press(screen.getByTestId('send-request-dismiss'));
    expect(props.onCancel).toHaveBeenCalledTimes(1);
    expect(props.onConfirmed).not.toHaveBeenCalled();
  });

  it('invalidates the deck cache', () => {
    renderModal();
    expect(mockInvalidateQueries).toHaveBeenCalledWith(
      expect.objectContaining({ predicate: expect.any(Function) }),
    );
    // Verify the predicate matches deck keys
    const call = mockInvalidateQueries.mock.calls[0]![0] as { predicate: (q: { queryKey: unknown[] }) => boolean };
    expect(call.predicate({ queryKey: ['deck'] })).toBe(true);
    expect(call.predicate({ queryKey: ['deck', 'someSig'] })).toBe(true);
    expect(call.predicate({ queryKey: ['friends'] })).toBe(false);
  });
});

describe('SendRequestModal — cannot_send (criteria_not_met)', () => {
  beforeEach(() => mockCannotRequest('criteria_not_met'));

  it('renders cannotSend title', () => {
    renderModal();
    expect(screen.getByText(t('sendRequest.cannotSendTitle'))).toBeTruthy();
  });

  it('renders cannotSend body', () => {
    renderModal();
    expect(screen.getByText(t('sendRequest.cannotSendBody'))).toBeTruthy();
  });

  it('renders IDENTICAL text to the blocked reason (B4 decision — no identity leak)', () => {
    // blocked variant
    mockCannotRequest('blocked');
    const { unmount: unmount1 } = renderModal();
    const blockedTitle = screen.getByText(t('sendRequest.cannotSendTitle')).props.children as string;
    const blockedBody = screen.getByText(t('sendRequest.cannotSendBody')).props.children as string;
    unmount1();

    // criteria_not_met variant
    mockCannotRequest('criteria_not_met');
    renderModal();
    const criteriaTitle = screen.getByText(t('sendRequest.cannotSendTitle')).props.children as string;
    const criteriaBody = screen.getByText(t('sendRequest.cannotSendBody')).props.children as string;

    expect(blockedTitle).toBe(criteriaTitle);
    expect(blockedBody).toBe(criteriaBody);
  });

  it('invalidates the deck cache', () => {
    renderModal();
    expect(mockInvalidateQueries).toHaveBeenCalledWith(
      expect.objectContaining({ predicate: expect.any(Function) }),
    );
  });
});

describe('SendRequestModal — already_friends', () => {
  beforeEach(() => mockCannotRequest('already_friends'));

  it('renders alreadyFriends title', () => {
    renderModal();
    expect(screen.getByText(t('sendRequest.alreadyFriendsTitle'))).toBeTruthy();
  });

  it('renders alreadyFriends body', () => {
    renderModal();
    expect(screen.getByText(t('sendRequest.alreadyFriendsBody'))).toBeTruthy();
  });

  it('shows Dismiss, NOT Yes / No', () => {
    renderModal();
    expect(screen.getByTestId('send-request-dismiss')).toBeTruthy();
    expect(screen.queryByTestId('send-request-yes-ask')).toBeNull();
  });

  it('Dismiss fires onCancel', () => {
    const { props } = renderModal();
    fireEvent.press(screen.getByTestId('send-request-dismiss'));
    expect(props.onCancel).toHaveBeenCalledTimes(1);
  });

  it('invalidates the deck cache', () => {
    renderModal();
    expect(mockInvalidateQueries).toHaveBeenCalledWith(
      expect.objectContaining({ predicate: expect.any(Function) }),
    );
  });
});

describe('SendRequestModal — preflight error (query failed)', () => {
  beforeEach(() => mockPreflightError());

  it('renders error title (modal is NOT stuck on the spinner)', () => {
    renderModal();
    expect(screen.getByText(t('sendRequest.errorTitle'))).toBeTruthy();
    expect(screen.queryByTestId('send-request-preflight-spinner')).toBeNull();
  });

  it('renders error body', () => {
    renderModal();
    expect(screen.getByText(t('sendRequest.errorBody'))).toBeTruthy();
  });

  it('shows a Dismiss button, NOT Yes / No', () => {
    renderModal();
    expect(screen.getByTestId('send-request-dismiss')).toBeTruthy();
    expect(screen.queryByTestId('send-request-yes-ask')).toBeNull();
  });

  it('Dismiss fires onCancel', () => {
    const { props } = renderModal();
    fireEvent.press(screen.getByTestId('send-request-dismiss'));
    expect(props.onCancel).toHaveBeenCalledTimes(1);
    expect(props.onConfirmed).not.toHaveBeenCalled();
  });

  it('does NOT invalidate the deck cache on a transient error', () => {
    renderModal();
    expect(mockInvalidateQueries).not.toHaveBeenCalled();
  });
});

describe('SendRequestModal — request_pending', () => {
  beforeEach(() => mockCannotRequest('request_pending'));

  it('renders requestPending title', () => {
    renderModal();
    expect(screen.getByText(t('sendRequest.requestPendingTitle'))).toBeTruthy();
  });

  it('renders requestPending body', () => {
    renderModal();
    expect(screen.getByText(t('sendRequest.requestPendingBody'))).toBeTruthy();
  });

  it('shows Dismiss, NOT Yes / No', () => {
    renderModal();
    expect(screen.getByTestId('send-request-dismiss')).toBeTruthy();
    expect(screen.queryByTestId('send-request-yes-ask')).toBeNull();
  });

  it('Dismiss fires onCancel', () => {
    const { props } = renderModal();
    fireEvent.press(screen.getByTestId('send-request-dismiss'));
    expect(props.onCancel).toHaveBeenCalledTimes(1);
  });

  it('invalidates the deck cache', () => {
    renderModal();
    expect(mockInvalidateQueries).toHaveBeenCalledWith(
      expect.objectContaining({ predicate: expect.any(Function) }),
    );
  });
});

// ── Send button only on can_request: true ─────────────────────────────────────

describe('SendRequestModal — Send button gate', () => {
  it('Yes (ask) button IS present when can_request: true', () => {
    mockCanRequest();
    renderModal();
    expect(screen.getByTestId('send-request-yes-ask')).toBeTruthy();
  });

  it('Yes button is NOT present on blocked reason', () => {
    mockCannotRequest('blocked');
    renderModal();
    expect(screen.queryByTestId('send-request-yes-ask')).toBeNull();
  });

  it('Yes button is NOT present on criteria_not_met reason', () => {
    mockCannotRequest('criteria_not_met');
    renderModal();
    expect(screen.queryByTestId('send-request-yes-ask')).toBeNull();
  });

  it('Yes button is NOT present on already_friends reason', () => {
    mockCannotRequest('already_friends');
    renderModal();
    expect(screen.queryByTestId('send-request-yes-ask')).toBeNull();
  });

  it('Yes button is NOT present on request_pending reason', () => {
    mockCannotRequest('request_pending');
    renderModal();
    expect(screen.queryByTestId('send-request-yes-ask')).toBeNull();
  });
});

// ── Existing confirmation flow — requires can_request: true ──────────────────

describe('SendRequestModal — visibility', () => {
  it('does NOT render the card when visible=false', () => {
    renderModal({ visible: false });
    expect(screen.queryByTestId('send-request-card')).toBeNull();
  });

  it('renders the card + Lottie when visible=true and can_request: true', () => {
    mockCanRequest();
    renderModal();
    expect(screen.getByTestId('send-request-card')).toBeTruthy();
    expect(screen.getByTestId('send-request-lottie-send')).toBeTruthy();
  });
});

describe('SendRequestModal — initial ask step', () => {
  it('shows the ask question interpolating the target name', () => {
    mockCanRequest();
    renderModal({ targetName: 'Mehvish Hayat' });
    const expected = t('landing.request.confirmQuestion').replace(
      '{name}',
      'Mehvish Hayat',
    );
    expect(screen.getByText(expected)).toBeTruthy();
  });

  it('shows Yes + No buttons on the ask step', () => {
    mockCanRequest();
    renderModal();
    expect(screen.getByTestId('send-request-yes-ask')).toBeTruthy();
    expect(screen.getByTestId('send-request-no-ask')).toBeTruthy();
  });

  it('No at ask fires onCancel and NOT onConfirmed', () => {
    mockCanRequest();
    const { props } = renderModal();
    fireEvent.press(screen.getByTestId('send-request-no-ask'));
    expect(props.onCancel).toHaveBeenCalledTimes(1);
    expect(props.onConfirmed).not.toHaveBeenCalled();
  });
});

describe('SendRequestModal — confirm step', () => {
  it('Yes at ask advances to the confirm step (question changes)', () => {
    mockCanRequest();
    renderModal({ targetName: 'Aisha Khan' });
    fireEvent.press(screen.getByTestId('send-request-yes-ask'));
    expect(screen.getByText(t('landing.request.confirmDouble'))).toBeTruthy();
    expect(screen.getByTestId('send-request-yes-confirm')).toBeTruthy();
    expect(screen.getByTestId('send-request-no-confirm')).toBeTruthy();
  });

  it('No at confirm fires onCancel and NOT onConfirmed', () => {
    mockCanRequest();
    const { props } = renderModal();
    fireEvent.press(screen.getByTestId('send-request-yes-ask'));
    fireEvent.press(screen.getByTestId('send-request-no-confirm'));
    expect(props.onCancel).toHaveBeenCalledTimes(1);
    expect(props.onConfirmed).not.toHaveBeenCalled();
  });
});

describe('SendRequestModal — sending step', () => {
  it('Yes at confirm swaps the Lottie to pleasewait and hides the buttons', () => {
    mockCanRequest();
    renderModal();
    fireEvent.press(screen.getByTestId('send-request-yes-ask'));
    fireEvent.press(screen.getByTestId('send-request-yes-confirm'));
    expect(screen.getByTestId('send-request-lottie-wait')).toBeTruthy();
    expect(screen.queryByTestId('send-request-yes-confirm')).toBeNull();
    expect(screen.queryByTestId('send-request-no-confirm')).toBeNull();
  });

  it('after the pleasewait hold, fires both onConfirmed and onCancel', () => {
    mockCanRequest();
    jest.useFakeTimers();
    try {
      const { props } = renderModal();
      fireEvent.press(screen.getByTestId('send-request-yes-ask'));
      fireEvent.press(screen.getByTestId('send-request-yes-confirm'));
      // Advance past the 1000 ms pleasewait hold
      act(() => {
        jest.advanceTimersByTime(1100);
      });
      expect(props.onConfirmed).toHaveBeenCalledTimes(1);
      expect(props.onCancel).toHaveBeenCalledTimes(1);
    } finally {
      jest.useRealTimers();
    }
  });
});

describe('SendRequestModal — reopens fresh', () => {
  it('re-opening resets to loading then resolves to ask on can_request: true', () => {
    mockCanRequest();
    const { rerender, props } = renderModal();
    // Advance to confirm
    fireEvent.press(screen.getByTestId('send-request-yes-ask'));
    expect(screen.getByText(t('landing.request.confirmDouble'))).toBeTruthy();
    // Close (visible: false)
    rerender(
      <ThemeProvider>
        <SendRequestModal {...props} visible={false} />
      </ThemeProvider>,
    );
    // Re-open — loading then resolves to ask (can_request: true mock is still set)
    rerender(
      <ThemeProvider>
        <SendRequestModal {...props} visible={true} />
      </ThemeProvider>,
    );
    // Confirm step copy should be gone; ask buttons should be visible
    expect(screen.queryByText(t('landing.request.confirmDouble'))).toBeNull();
    expect(screen.getByTestId('send-request-yes-ask')).toBeTruthy();
  });
});
