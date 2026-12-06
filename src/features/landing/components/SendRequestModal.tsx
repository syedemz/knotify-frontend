/**
 * SendRequestModal — two-step confirmation modal for the Like button on
 * the Marriage-tab deck. Sits centered over the landing page and gates the
 * deck advance behind a preflight check and an ask → confirm → sending
 * sequence.
 *
 * **State machine (story 17.F4.7 preflight layer):**
 *
 * When `visible` transitions to `true` the modal immediately fires
 * `useCanRequestQuery(userId)` to validate the send is permitted.
 *
 * - `preflight_loading` — spinner while the check is in-flight.
 * - `cannot_send`       — `can_request: false, reason: 'blocked'` OR
 *                          `can_request: false, reason: 'criteria_not_met'`.
 *                          Both reasons collapse to the same dismiss-only
 *                          copy (B4 decision 2026-12-03: avoid identity leak).
 * - `already_friends`   — dismiss-only variant with `alreadyFriends` copy.
 * - `request_pending`   — dismiss-only variant with `requestPending` copy.
 * - `ask`               — "Do you wish to send {name} a connection request?"
 *                          Lottie sendRequest plays. Buttons: Yes / No.
 * - `confirm`           — "CONFIRM?" — Yes / No.
 * - `sending`           — Lottie swaps to pleasewait for ~1 s; buttons hidden;
 *                          timer fires `onConfirmed()` at the end.
 *
 * On any `can_request: false` branch the `['deck']` query cache is invalidated
 * via a predicate match so the user does not re-see the same profile.
 *
 * **Theme coloring:** Lottie `colorFilters` retint the letter-mask fills
 * and the button background to `theme.colors.accent.primary` so the
 * animation matches the brand rather than the source cyan/teal.
 *
 * @module features/landing/components/SendRequestModal
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Dimensions,
  Modal,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import LottieView from 'lottie-react-native';
import { useQueryClient } from '@tanstack/react-query';

import { Row, Heading, Text, Button } from '@/components';
import { t } from '@/labels';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme/theme';
import { useCanRequestQuery } from '@/features/friendRequests/api';

// ── Lottie sources ────────────────────────────────────────────────────────────
// eslint-disable-next-line @typescript-eslint/no-require-imports
const SEND_REQUEST_ANIM = require('@/assets/animations/sendRequest.json');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const PLEASE_WAIT_ANIM = require('@/assets/animations/pleasewait.json');

// ── Constants ─────────────────────────────────────────────────────────────────

/** Duration to hold on the `sending` step before firing `onConfirmed` (ms). */
const SENDING_HOLD_MS = 1000;

/** Fraction of screen width the modal card fills. Height is content-driven
 *  with a `MAX_HEIGHT_FRACTION` cap so the card never dominates the screen. */
const MODAL_WIDTH_FRACTION = 0.85;
const MODAL_MAX_HEIGHT_FRACTION = 0.6;

/** Fixed pixel size of the Lottie block at the top of the card. */
const LOTTIE_SIZE = 140;

// ── Types ─────────────────────────────────────────────────────────────────────

type ModalStep =
  | 'preflight_loading'
  | 'cannot_send'
  | 'already_friends'
  | 'request_pending'
  | 'error'
  | 'ask'
  | 'confirm'
  | 'sending';

export interface SendRequestModalProps {
  /** Whether the modal is currently visible. */
  readonly visible: boolean;
  /** `user_id` of the target — used to key the preflight query. */
  readonly userId: string;
  /** Full name of the target friend — interpolated into the ask question. */
  readonly targetName: string;
  /**
   * Called when the user cancels (No at any step, Dismiss on blocked/pending
   * variants) OR after `onConfirmed` has fired and the modal should dismiss.
   * The parent uses this to flip its `visible` prop back to `false`.
   */
  readonly onCancel: () => void;
  /**
   * Called at the end of the `sending` step, after the pleasewait animation
   * has played for `SENDING_HOLD_MS`. The parent uses this to trigger the
   * deck advance + friend-request-sent snackbar. `onCancel` will also fire
   * immediately after so the modal dismisses in the same frame.
   */
  readonly onConfirmed: () => void;
}

// ── Component ─────────────────────────────────────────────────────────────────

export function SendRequestModal({
  visible,
  userId,
  targetName,
  onCancel,
  onConfirmed,
}: SendRequestModalProps): React.ReactElement {
  const theme = useTheme();
  const queryClient = useQueryClient();
  const { width: screenWidth, height: screenHeight } = Dimensions.get('window');
  const styles = useMemo(
    () => createStyles(theme, screenWidth, screenHeight),
    [theme, screenWidth, screenHeight],
  );

  const [step, setStep] = useState<ModalStep>('preflight_loading');

  // Preflight query — enabled only while the modal is visible and userId is
  // non-empty. The 30-second staleTime keeps repeat opens cheap.
  const {
    data: canRequestData,
    isLoading: isPreflightLoading,
    isError: isPreflightError,
  } = useCanRequestQuery(visible ? userId : '');

  // ── Drive the step from preflight query state ──────────────────────────────
  useEffect(() => {
    if (!visible) return;

    // Any query failure (network / 401 after refresh / 403 Lambda-level denial /
    // 5xx) → render a dismiss-only error card so the user is never trapped
    // behind the loading spinner. Without this, isPreflightLoading would be
    // false but canRequestData undefined and the modal would stay stuck.
    if (isPreflightError) {
      setStep('error');
      return;
    }

    if (isPreflightLoading || canRequestData === undefined) {
      setStep('preflight_loading');
      return;
    }

    if (canRequestData.can_request) {
      setStep((prev) =>
        // Preserve the ask/confirm/sending state once we've progressed past
        // the initial load — avoids a re-render resetting the user mid-flow.
        prev === 'preflight_loading' ? 'ask' : prev,
      );
      return;
    }

    // can_request: false — resolve reason and invalidate deck
    void queryClient.invalidateQueries({
      predicate: (q) => q.queryKey[0] === 'deck',
    });

    const reason = canRequestData.reason;
    // B4 decision 2026-12-03: 'blocked' and 'criteria_not_met' collapse to the
    // same dismiss-only UI to avoid identity leak. The backend still surfaces
    // the distinct reason for audit/telemetry, but the UI must not branch on it.
    if (reason === 'blocked' || reason === 'criteria_not_met') {
      setStep('cannot_send');
    } else if (reason === 'already_friends') {
      setStep('already_friends');
    } else {
      // 'request_pending'
      setStep('request_pending');
    }
  }, [visible, isPreflightLoading, isPreflightError, canRequestData, queryClient]);

  // Reset to loading state whenever visible flips so a re-open starts fresh
  // (the preflight query will re-evaluate from its cache / network).
  useEffect(() => {
    if (!visible) {
      setStep('preflight_loading');
    }
  }, [visible]);

  // On the sending step, hold for SENDING_HOLD_MS then fire onConfirmed + onCancel.
  useEffect(() => {
    if (step !== 'sending') return;
    const timer = setTimeout(() => {
      onConfirmed();
      onCancel();
    }, SENDING_HOLD_MS);
    return () => clearTimeout(timer);
  }, [step, onConfirmed, onCancel]);

  // ── Handlers ───────────────────────────────────────────────────────────────

  const handleYesAsk = useCallback(() => setStep('confirm'), []);
  const handleYesConfirm = useCallback(() => setStep('sending'), []);
  const handleNo = useCallback(() => onCancel(), [onCancel]);

  // ── Lottie color filters ────────────────────────────────────────────────────
  // Retint the Lottie layers to brand-primary. Layer keypaths were derived
  // by inspecting the JSON (letter masks + Button). Colors in the source
  // JSON are cyan/teal; overriding with theme.colors.accent.primary makes
  // the animation read as brand pink regardless of theme mode.
  const brandColor = theme.colors.accent.primary;
  const sendRequestColorFilters = useMemo(
    () => [
      { keypath: 'Mask D', color: brandColor },
      { keypath: 'Mask N', color: brandColor },
      { keypath: 'Mask E', color: brandColor },
      { keypath: 'Mask S', color: brandColor },
      { keypath: 'Mask Arrow In', color: brandColor },
      { keypath: 'Mask Arrow Out', color: brandColor },
      { keypath: 'Button', color: brandColor },
    ],
    [brandColor],
  );

  // Runtime text override for the pleasewait animation — the JSON ships
  // with "Please wait..." baked in; swap to "Sending Request" via Lottie's
  // per-platform text filter APIs. Only applied during the sending step.
  const sendingText = t('landing.request.sending');
  const sendingTextFiltersAndroid = useMemo(
    () => [{ find: 'Please wait...', replace: sendingText }],
    [sendingText],
  );
  const sendingTextFiltersIOS = useMemo(
    () => [{ keypath: 'Please wait..', text: sendingText }],
    [sendingText],
  );

  // ── Render ─────────────────────────────────────────────────────────────────

  const isConfirmationFlow = step === 'ask' || step === 'confirm' || step === 'sending';
  const questionText =
    step === 'confirm'
      ? t('landing.request.confirmDouble')
      : t('landing.request.confirmQuestion').replace('{name}', targetName);
  const showLottieButtons = step !== 'sending';
  const lottieSource = step === 'sending' ? PLEASE_WAIT_ANIM : SEND_REQUEST_ANIM;
  const lottieFilters = step === 'sending' ? undefined : sendRequestColorFilters;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={handleNo}
      statusBarTranslucent
    >
      {/* Backdrop — dims the underlying screen. Tapping it dismisses the
          modal (same as No). */}
      <Pressable
        style={styles.backdrop}
        onPress={handleNo}
        testID="send-request-backdrop"
      >
        {/* Card — swallow presses so tapping inside doesn't dismiss. */}
        <Pressable
          style={styles.card}
          onPress={(e) => e.stopPropagation?.()}
          testID="send-request-card"
        >

          {/* ── Preflight loading ─────────────────────────────────────────── */}
          {step === 'preflight_loading' && (
            <View style={styles.spinnerBlock} testID="send-request-preflight-spinner">
              <ActivityIndicator
                size="large"
                color={theme.colors.accent.primary}
              />
            </View>
          )}

          {/* ── Dismiss-only variants (can_request: false OR preflight error) ── */}
          {(step === 'cannot_send' ||
            step === 'already_friends' ||
            step === 'request_pending' ||
            step === 'error') && (
            <View style={styles.dismissBlock} testID={`send-request-blocked-${step}`}>
              <View style={styles.textBlock}>
                <Heading variant="heading.md" color="primary" align="center">
                  {step === 'cannot_send'
                    ? t('sendRequest.cannotSendTitle')
                    : step === 'already_friends'
                    ? t('sendRequest.alreadyFriendsTitle')
                    : step === 'request_pending'
                    ? t('sendRequest.requestPendingTitle')
                    : t('sendRequest.errorTitle')}
                </Heading>
              </View>
              <View style={styles.textBlock}>
                <Text variant="body.md" color="secondary" align="center">
                  {step === 'cannot_send'
                    ? t('sendRequest.cannotSendBody')
                    : step === 'already_friends'
                    ? t('sendRequest.alreadyFriendsBody')
                    : step === 'request_pending'
                    ? t('sendRequest.requestPendingBody')
                    : t('sendRequest.errorBody')}
                </Text>
              </View>
              <View style={styles.buttonRow}>
                <Button
                  label={t('common.dismiss')}
                  variant="primary"
                  size="md"
                  fullWidth={false}
                  onPress={handleNo}
                  testID="send-request-dismiss"
                />
              </View>
            </View>
          )}

          {/* ── Confirmation flow (can_request: true) ─────────────────────── */}
          {isConfirmationFlow && (
            <>
              {/* Lottie at the top, compact fixed size */}
              <View style={styles.lottieWrapper}>
                <LottieView
                  key={step === 'sending' ? 'sending' : 'ask'}
                  source={lottieSource}
                  autoPlay
                  loop
                  style={styles.lottie}
                  colorFilters={lottieFilters}
                  textFiltersAndroid={
                    step === 'sending' ? sendingTextFiltersAndroid : undefined
                  }
                  textFiltersIOS={
                    step === 'sending' ? sendingTextFiltersIOS : undefined
                  }
                  testID={
                    step === 'sending' ? 'send-request-lottie-wait' : 'send-request-lottie-send'
                  }
                />
              </View>

              {/* Question text — larger + bolder now that the card is compact */}
              <View style={styles.textBlock}>
                {step === 'confirm' ? (
                  <Heading variant="heading.lg" color="primary" align="center">
                    {questionText}
                  </Heading>
                ) : (
                  <Heading variant="heading.md" color="primary" align="center">
                    {questionText}
                  </Heading>
                )}
              </View>

              {showLottieButtons && (
                <View style={styles.buttonRow}>
                  <Row gap="lg" justify="center">
                    <Button
                      label={t('landing.request.yes')}
                      variant="primary"
                      size="md"
                      fullWidth={false}
                      onPress={step === 'confirm' ? handleYesConfirm : handleYesAsk}
                      testID={
                        step === 'confirm'
                          ? 'send-request-yes-confirm'
                          : 'send-request-yes-ask'
                      }
                    />
                    <Button
                      label={t('landing.request.no')}
                      variant="ghost"
                      size="md"
                      fullWidth={false}
                      onPress={handleNo}
                      testID={
                        step === 'confirm'
                          ? 'send-request-no-confirm'
                          : 'send-request-no-ask'
                      }
                    />
                  </Row>
                </View>
              )}
            </>
          )}

        </Pressable>
      </Pressable>
    </Modal>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────────

function createStyles(theme: Theme, screenWidth: number, screenHeight: number) {
  const cardWidth = screenWidth * MODAL_WIDTH_FRACTION;
  const cardMaxHeight = screenHeight * MODAL_MAX_HEIGHT_FRACTION;
  return StyleSheet.create({
    backdrop: {
      flex: 1,
      backgroundColor: 'rgba(0, 0, 0, 0.55)',
      alignItems: 'center',
      justifyContent: 'center',
    },
    card: {
      width: cardWidth,
      maxHeight: cardMaxHeight,
      // Height is driven by content — Lottie + text + buttons stack tight
      // rather than spreading across a fixed-height card.
      backgroundColor: theme.colors.bg.primary,
      borderRadius: theme.radii.xl,
      paddingHorizontal: theme.spacing.lg,
      paddingTop: theme.spacing.md,
      paddingBottom: theme.spacing.lg,
      alignItems: 'center',
      ...theme.shadows.lg,
    },
    spinnerBlock: {
      paddingVertical: theme.spacing.xxl,
      alignItems: 'center',
      justifyContent: 'center',
    },
    dismissBlock: {
      width: '100%',
      alignItems: 'center',
      paddingTop: theme.spacing.lg,
    },
    lottieWrapper: {
      width: LOTTIE_SIZE,
      height: LOTTIE_SIZE,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: theme.spacing.md,
    },
    lottie: {
      width: LOTTIE_SIZE,
      height: LOTTIE_SIZE,
    },
    textBlock: {
      width: '100%',
      paddingHorizontal: theme.spacing.sm,
      marginBottom: theme.spacing.xl,
    },
    buttonRow: {
      width: '100%',
      alignItems: 'center',
    },
  });
}
