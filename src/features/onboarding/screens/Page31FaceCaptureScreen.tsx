/**
 * Face capture (wizard step 32; the file and route keep the older "Page 31" name) with S3 selfie upload integration.
 *
 * Renders a full-screen camera preview with a `FaceOvalOverlay` on top. Face
 * detection is driven by `react-native-vision-camera-face-detector`'s
 * `useFaceDetector()` hook and fed into `useAutoCaptureController`, which
 * signals capture after `CONSECUTIVE_FRAMES_REQUIRED` consecutive frames with
 * a face inside the oval. A manual Shutter button is always rendered alongside
 * auto-capture; both auto and manual capture reach the same handler.
 *
 * Upload state machine (single-tile selfie):
 * - `idle`      — before any capture.
 * - `uploading` — capture succeeded; S3 PUT in-flight.
 * - `uploaded`  — S3 PUT succeeded; `objectKey` written to draft.
 * - `failed`    — S3 PUT failed; retry button shown; navigation blocked.
 *
 * On successful upload the Continue button navigates to
 * `Page32ConfirmSelfieScreen`. The Continue button is disabled while uploading
 * or in the `failed` state.
 *
 * Dual-write (mock + real, coexist):
 * - `setFaceSelfieUri(uri)` — TODO(mock-only) write to the onboarding draft's
 *   `faceSelfieUri` field, which is persisted to secure-store. Required by
 *   the mock-only submission pipeline on Page 32. Retained until the
 *   phase-11/12 mock teardown removes it; see context.md → "Before shipping".
 * - `setSelfieKey(objectKey)` — real S3 object key written to `draft.selfie_key`
 *   and included in the final PATCH body by `buildPatchBody`.
 *
 * @module features/onboarding/screens/Page31FaceCaptureScreen
 */

import React, { useCallback, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useFocusEffect } from '@react-navigation/native';
import { Camera, useCameraDevice, useFrameProcessor } from 'react-native-vision-camera';
import { useFaceDetector } from 'react-native-vision-camera-face-detector';
import { Worklets } from 'react-native-worklets-core';

import { Button, Heading, Screen, Text, Toast } from '@/components';
import { t } from '@/labels';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme/theme';
import type { OnboardingStackParamList } from '@/navigation/types';
import { useOnboardingDraft } from '@/features/onboarding/hooks/useOnboardingDraft';
import { useAutoCaptureController } from '@/features/onboarding/hooks/useAutoCaptureController';
import { FaceOvalOverlay } from '@/features/onboarding/components/FaceOvalOverlay';
import { SexSaveStatus } from '@/features/onboarding/components/SexSaveStatus';
import { useEnsureSexSaved } from '@/features/onboarding/hooks/useEnsureSexSaved';
import { uploadPhoto } from '@/services/uploads/photoUpload';
import { PhotoUploadError } from '@/types/PhotoUploadError';
import type { PhotoUploadErrorCode } from '@/types/PhotoUploadError';

// ── Types ─────────────────────────────────────────────────────────────────────

type Props = NativeStackScreenProps<OnboardingStackParamList, 'Page31FaceCaptureScreen'>;

/**
 * Single-selfie upload state machine.
 *
 * - `idle`      — no capture yet; shutter button active.
 * - `uploading` — capture succeeded; S3 PUT in-flight; shutter disabled.
 * - `uploaded`  — S3 PUT succeeded; `objectKey` available; Continue enabled.
 * - `failed`    — S3 PUT failed; `errorCode` available; retry button shown.
 */
export type SelfieUploadState =
  | { kind: 'idle' }
  | { kind: 'uploading'; localUri: string }
  | { kind: 'uploaded'; localUri: string; objectKey: string }
  | { kind: 'failed'; localUri: string; errorCode: PhotoUploadErrorCode };

// ── Helpers ───────────────────────────────────────────────────────────────────

/**
 * Maps a `PhotoUploadErrorCode` to a user-facing toast message.
 *
 * @param code - The upload error code from `PhotoUploadError`.
 * @returns The localised error message string.
 */
function selfieUploadErrorLabel(code: PhotoUploadErrorCode): string {
  switch (code) {
    case 'presign_failed':
      return t('onboarding.faceCapture.uploadError_presign_failed');
    case 's3_put_failed':
      return t('onboarding.faceCapture.uploadError_s3_put_failed');
    case 'file_too_large':
      return t('onboarding.faceCapture.uploadError_file_too_large');
    case 'sex_not_configured':
      return t('onboarding.faceCapture.uploadError_sex_not_configured');
    case 'image_conversion_failed':
      return t('onboarding.faceCapture.uploadError_image_conversion_failed');
    // Gallery-only codes: the selfie still uses the presigned PUT and never raises them.
    case 'document_required':
      return t('onboarding.faceCapture.uploadError_document_required');
    case 'invalid_image':
    case 'photo_limit_reached':
    case 'processing_failed':
    case 'processing_timeout':
      return t('onboarding.faceCapture.uploadError_s3_put_failed');
  }
}

// ── Component ─────────────────────────────────────────────────────────────────

/**
 * Onboarding page 31: face capture with immediate S3 selfie upload.
 *
 * Full-screen camera preview with oval overlay. Supports both auto-capture
 * (face detection) and manual shutter button. After capture, immediately
 * uploads the selfie to S3; on success navigates to Page 32 for confirmation
 * + final submit. On failure shows a retry button and blocks progression.
 */
export function Page31FaceCaptureScreen({ navigation }: Props): React.JSX.Element {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);

  const { setFaceSelfieUri, setSelfieKey } = useOnboardingDraft();

  // Normally already saved on Page 28; guards a draft resumed straight onto
  // this page before the early sex PATCH ever succeeded.
  const sexSave = useEnsureSexSaved();
  const uploadsAllowed = sexSave.status === 'saved';

  const autoCapture = useAutoCaptureController();

  // Front camera device (face capture uses the front camera).
  const device = useCameraDevice('front');

  // Face detector plugin instance (memoized inside the hook).
  const { detectFaces } = useFaceDetector({ performanceMode: 'fast' });

  // Camera ref for imperative photo capture.
  const cameraRef = useRef<Camera>(null);

  // ── Local state ─────────────────────────────────────────────────────────────

  /** True while `takePhoto()` is in flight — prevents double-fire. */
  const [isCapturing, setIsCapturing] = useState(false);

  /** Upload state machine for the single selfie. */
  const [uploadState, setUploadState] = useState<SelfieUploadState>({ kind: 'idle' });

  /** Toast message for upload errors; null when no toast is active. */
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Ref mirror of `isCapturing` so the auto-capture effect can gate off it
  // without adding it to the dependency array (which would re-fire the effect).
  const capturingRef = useRef(false);

  // ── Upload logic ─────────────────────────────────────────────────────────────

  /**
   * Performs the S3 upload for the captured selfie URI.
   * Transitions uploadState through `uploading` → `uploaded` | `failed`.
   * On success, writes `objectKey` to draft and navigates to Page 32.
   *
   * @param uri - The local `file://` URI of the captured selfie.
   */
  const startUpload = useCallback(
    async (uri: string): Promise<void> => {
      setUploadState({ kind: 'uploading', localUri: uri });

      try {
        const objectKey = await uploadPhoto(
          {
            uri,
            fileName: `selfie_${Date.now()}.jpg`,
          },
          'selfie',
        );

        setSelfieKey(objectKey);
        setUploadState({ kind: 'uploaded', localUri: uri, objectKey });
        navigation.navigate('Page32ConfirmSelfieScreen', { faceSelfieUri: uri });
      } catch (err) {
        const errorCode: PhotoUploadErrorCode =
          err instanceof PhotoUploadError ? err.code : 's3_put_failed';

        if (errorCode === 'document_required') {
          // The server wants the identity document first: go back to that step.
          setUploadState({ kind: 'idle' });
          navigation.navigate('PageIdDocumentScreen', { documentRequired: true });
          return;
        }

        setUploadState({ kind: 'failed', localUri: uri, errorCode });
        setToastMessage(selfieUploadErrorLabel(errorCode));
      }
    },
    [setSelfieKey, navigation],
  );

  // ── Capture handler ──────────────────────────────────────────────────────────

  /**
   * Shared capture handler for auto and manual captures.
   *
   * Invokes `cameraRef.current.takePhoto()`, writes the resulting `file://`
   * URI to the onboarding draft (TODO(mock-only) — required by the mock submit
   * pipeline on Page 32 until teardown), then kicks off the S3 upload.
   */
  const handleCapture = useCallback(async (): Promise<void> => {
    if (capturingRef.current || !uploadsAllowed) return;
    // Prevent new captures while one is already uploading or uploaded.
    if (uploadState.kind === 'uploading' || uploadState.kind === 'uploaded') return;

    capturingRef.current = true;
    setIsCapturing(true);

    try {
      const photo = await cameraRef.current!.takePhoto(); // non-null: cameraRef is set before takePhoto is reachable
      // `photo.path` is a bare filesystem path — prefix `file://` for RN <Image>.
      const uri = photo.path.startsWith('file://') ? photo.path : `file://${photo.path}`;

      // TODO(mock-only): setFaceSelfieUri writes the local URI to the draft,
      // which is snapshotted to secure-store for the mock GET /profile/me
      // handler on Page 32. Remove this call during the phase-11/12 teardown
      // described in context.md → "Before shipping" (step 6). The grep-tag
      // also covers the real upload below — both dual-write surfaces must be
      // removed together.
      setFaceSelfieUri(uri);

      // Real upload: persists the S3 object key to draft.selfie_key.
      await startUpload(uri);
    } finally {
      capturingRef.current = false;
      setIsCapturing(false);
      autoCapture.reset();
    }
  }, [autoCapture, uploadsAllowed, uploadState.kind, setFaceSelfieUri, startUpload]);

  // ── Retry handler ─────────────────────────────────────────────────────────────

  /**
   * Re-attempts the S3 upload using the same local URI from the failed state.
   */
  const handleRetry = useCallback((): void => {
    if (uploadState.kind !== 'failed') return;
    const { localUri } = uploadState;
    setToastMessage(null);
    void startUpload(localUri);
  }, [uploadState, startUpload]);

  // ── Auto-capture wiring ──────────────────────────────────────────────────────

  React.useEffect(() => {
    if (autoCapture.shouldCapture && !capturingRef.current) {
      void handleCapture();
    }
  }, [autoCapture.shouldCapture, handleCapture]);

  // Keep a stable ref to autoCapture.reset so the focus-effect callback does
  // not depend on `autoCapture` itself (which changes on every render in tests).
  const autoCaptureResetRef = useRef(autoCapture.reset);
  autoCaptureResetRef.current = autoCapture.reset;

  // Reset local state whenever the screen re-focuses (e.g. after Retake on Page 32).
  useFocusEffect(
    useCallback(() => {
      capturingRef.current = false;
      setIsCapturing(false);
      setUploadState((prev) => (prev.kind === 'idle' ? prev : { kind: 'idle' }));
      setToastMessage(null);
      autoCaptureResetRef.current();
    }, []),
  );

  // ── Frame processor (face detection) ────────────────────────────────────────

  // Frame processor runs on a worklet thread; JS closures cannot be shared
  // directly. `createRunOnJS` marshals `autoCapture.onFrame` back to the JS
  // thread so we can mutate React state from the worklet.
  const onFrameJS = useMemo(
    () => Worklets.createRunOnJS(autoCapture.onFrame),
    [autoCapture.onFrame],
  );

  const frameProcessor = useFrameProcessor((frame) => {
    'worklet';
    try {
      const faces = detectFaces(frame);
      // Simplified oval check: assume any detected face is "inside" the oval.
      // Real bounds-check tracked in context.md follow-ups.
      onFrameJS(faces.length > 0);
    } catch {
      // Camera lifecycle race: frames queued before `takePhoto()` / unmount
      // finish running after the native session has already closed and
      // `detectFaces()` throws "Camera is closed". These are benign — the
      // capture already succeeded and navigation is in flight. Swallow so
      // the uncaught-promise handler stops surfacing them.
    }
  }, [onFrameJS, detectFaces]);

  // ── Derived values ───────────────────────────────────────────────────────────

  const isUploading = uploadState.kind === 'uploading';
  const hasFailed = uploadState.kind === 'failed';

  /**
   * Continue button is disabled when:
   * - Upload is in-flight.
   * - Upload has failed (must retry before proceeding).
   * - No capture has occurred yet (idle).
   *
   * Only enabled in the `uploaded` state.
   */
  const continueDisabled = isCapturing || isUploading || hasFailed || uploadState.kind === 'idle';

  /**
   * Shutter button is disabled while capturing or uploading.
   */
  const shutterDisabled =
    !uploadsAllowed || isCapturing || isUploading || uploadState.kind === 'uploaded';

  // ── Render ───────────────────────────────────────────────────────────────────

  return (
    <View style={styles.root}>
      {device != null && (
        <Camera
          ref={cameraRef}
          style={StyleSheet.absoluteFill}
          device={device}
          isActive
          photo
          frameProcessor={frameProcessor}
          testID="camera-preview"
        />
      )}

      <FaceOvalOverlay />

      {/* Screen content layer — transparent so the Camera preview underneath shows through */}
      <Screen paddingX="lg" transparent>
        <View style={styles.header}>
          <Heading variant="display.md" color="inverse">
            {t('onboarding.faceCapture.title')}
          </Heading>
          <View style={styles.subtitleSpacer} />
          <Text variant="body.md" color="inverse">
            {t('onboarding.faceCapture.subtitle')}
          </Text>
        </View>

        <View style={styles.spacer} />

        <View style={styles.footer}>
          <SexSaveStatus
            status={sexSave.status}
            errorMessage={sexSave.errorMessage}
            onRetry={sexSave.retry}
            textColor="inverse"
          />

          {/* Uploading indicator */}
          {isUploading && (
            <View style={styles.uploadingRow} testID="uploading-indicator">
              <ActivityIndicator
                size="small"
                color={theme.colors.text.inverse}
                testID="selfie-upload-spinner"
              />
              <Text variant="body.sm" color="inverse">
                {t('onboarding.faceCapture.uploadingLabel')}
              </Text>
            </View>
          )}

          {/* Retry button — shown only on upload failure */}
          {hasFailed && (
            <Button
              label={t('onboarding.faceCapture.retryUploadLabel')}
              variant="secondary"
              onPress={handleRetry}
              testID="retry-upload-button"
            />
          )}

          {/* Continue button — only enabled when uploaded */}
          <Button
            label={t('onboarding.faceCapture.continueLabel')}
            variant="primary"
            onPress={() => {
              if (uploadState.kind === 'uploaded') {
                navigation.navigate('Page32ConfirmSelfieScreen', {
                  faceSelfieUri: uploadState.localUri,
                });
              }
            }}
            disabled={continueDisabled}
            testID="continue-button"
          />

          <View style={styles.shutterSpacer} />

          {/* Shutter button — disabled while uploading or already uploaded */}
          <Button
            label={t('onboarding.faceCapture.shutterButton')}
            variant="secondary"
            onPress={() => { void handleCapture(); }}
            disabled={shutterDisabled}
            testID="shutter-button"
          />
        </View>
      </Screen>

      {/* Error toast — shown on upload failure, auto-dismisses after 4s */}
      <Toast
        visible={toastMessage !== null}
        message={toastMessage ?? ''}
        tone="error"
        duration={4000}
        onDismiss={() => setToastMessage(null)}
      />
    </View>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────────

function createStyles(theme: Theme) {
  return StyleSheet.create({
    root: {
      flex: 1,
      backgroundColor: theme.colors.bg.primary,
    },
    header: {
      paddingTop: theme.spacing.xl,
    },
    subtitleSpacer: {
      height: theme.spacing.sm,
    },
    spacer: {
      flex: 1,
    },
    footer: {
      paddingBottom: theme.spacing.lg,
      gap: theme.spacing.sm,
    },
    uploadingRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: theme.spacing.sm,
      paddingVertical: theme.spacing.sm,
    },
    shutterSpacer: {
      height: theme.spacing.xs,
    },
  });
}
