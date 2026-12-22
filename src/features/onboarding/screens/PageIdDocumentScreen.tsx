/**
 * Page 30 — Identity document (between the phone page and the face intro).
 *
 * The user uploads one identity document: a photo (camera or library) or a
 * PDF. The server is the only record of whether it has arrived
 * (`GET /profile/identity-document`), so Continue stays disabled until the
 * server says `uploaded`, and reopening the app restores the page. Nothing
 * about the document is stored in the draft or on the device; the temporary
 * copies are deleted as soon as the upload is accepted.
 *
 * `fetch` cannot report upload progress, so the page shows an indeterminate
 * spinner with the current step (uploading, then checking).
 *
 * The page is also where the selfie step sends the user back when the server
 * answers `document_required`.
 *
 * TODO(owner-copy): `onboarding.idDocument.purpose`, `acceptedTypes` and
 * `privacy` (EN + UR) are placeholder wording. The owner supplies the final
 * legal text; see context.md -> Before shipping.
 *
 * @module features/onboarding/screens/PageIdDocumentScreen
 */

import React, { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Linking, ScrollView, StyleSheet, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { AlertCircle, Camera, CheckCircle, FileText, ImageIcon, Lock } from 'lucide-react-native';

import { Button, Heading, Screen, Text, TouchableArea, WizardFooter, WizardHeader } from '@/components';
import { t } from '@/labels';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme/theme';
import type { OnboardingStackParamList } from '@/navigation/types';
import { useIdentityDocumentStatusQuery } from '@/features/identityDocument/api';
import {
  useIdentityDocumentPicker,
  type DocumentChoice,
} from '@/features/identityDocument/useIdentityDocumentPicker';
import type { DocumentUploadErrorCode } from '@/services/uploads/documentUpload';
import { useOnboardingDraft } from '../hooks/useOnboardingDraft';

type Props = NativeStackScreenProps<OnboardingStackParamList, 'PageIdDocumentScreen'>;

/** Label for an upload error code. */
function errorLabel(code: DocumentUploadErrorCode): string {
  switch (code) {
    case 'unsupported_type':
      return t('onboarding.idDocument.error_unsupported_type');
    case 'too_large':
      return t('onboarding.idDocument.error_too_large');
    case 'too_small':
      return t('onboarding.idDocument.error_too_small');
    case 'conversion_failed':
      return t('onboarding.idDocument.error_conversion_failed');
    case 'network':
      return t('onboarding.idDocument.error_network');
    case 'request_failed':
      return t('onboarding.idDocument.error_request_failed');
    case 'upload_failed':
      return t('onboarding.idDocument.error_upload_failed');
    case 'upload_missing':
      return t('onboarding.idDocument.error_upload_missing');
    case 'invalid_document':
      return t('onboarding.idDocument.error_invalid_document');
  }
}

/**
 * Onboarding page 30: upload an identity document.
 */
export function PageIdDocumentScreen({ navigation, route }: Props): React.JSX.Element {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const { advance } = useOnboardingDraft();
  const documentRequired = route.params?.documentRequired === true;

  const statusQuery = useIdentityDocumentStatusQuery();
  const picker = useIdentityDocumentPicker();
  const [replacing, setReplacing] = useState(false);

  // Coming back from the selfie step (or any later page): ask the server again.
  const { refetch } = statusQuery;
  useFocusEffect(
    useCallback(() => {
      void refetch();
    }, [refetch]),
  );

  const { state } = picker;
  const busy = state.kind === 'preparing' || state.kind === 'uploading';
  const serverHasDocument = statusQuery.data?.status === 'uploaded';
  const showUploaded = (serverHasDocument || state.kind === 'done') && !replacing && !busy && state.kind !== 'failed';
  const showOptions = !busy && !showUploaded && !statusQuery.isPending && !statusQuery.isError;
  const continueDisabled = !serverHasDocument || busy || state.kind === 'failed';

  const handleChoose = useCallback(
    (choice: DocumentChoice): void => {
      setReplacing(false);
      void picker.choose(choice);
    },
    [picker],
  );

  const handleContinue = useCallback((): void => {
    picker.reset();
    advance(31);
    navigation.navigate('Page30FaceVerifyIntroScreen');
  }, [picker, advance, navigation]);

  const handleOpenSettings = useCallback((): void => {
    void Linking.openSettings();
  }, []);

  const progressText =
    state.kind === 'preparing'
      ? t('onboarding.idDocument.preparing')
      : state.kind === 'uploading' && state.phase === 'confirming'
        ? t('onboarding.idDocument.confirming')
        : t('onboarding.idDocument.uploading');

  return (
    <Screen paddingX="lg">
      <WizardHeader currentPage={30} onBack={() => navigation.goBack()} />

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
        <Heading variant="display.md" color="primary">
          {t('onboarding.idDocument.title')}
        </Heading>

        {documentRequired && (
          <View style={styles.notice} testID="id-document-required-notice" accessibilityRole="alert">
            <AlertCircle size={20} color={theme.colors.status.warning} />
            <View style={styles.flexText}>
              <Text variant="body.md" color="primary">
                {t('onboarding.idDocument.documentRequiredNotice')}
              </Text>
            </View>
          </View>
        )}

        <Text variant="body.md" color="secondary">
          {t('onboarding.idDocument.purpose')}
        </Text>
        <Text variant="body.md" color="secondary">
          {t('onboarding.idDocument.acceptedTypes')}
        </Text>
        <View style={styles.privacyRow}>
          <Lock size={16} color={theme.colors.text.secondary} />
          <View style={styles.flexText}>
              <Text variant="body.md" color="secondary">
                {t('onboarding.idDocument.privacy')}
              </Text>
            </View>
        </View>

        <View
          style={styles.statusArea}
          accessibilityLiveRegion="polite"
          accessibilityLabel={t('onboarding.idDocument.statusAccessibility')}
        >
          {statusQuery.isPending && (
            <View style={styles.statusRow} testID="id-document-loading">
              <ActivityIndicator color={theme.colors.accent.primary} />
              <Text variant="body.md" color="secondary">
                {t('onboarding.idDocument.loading')}
              </Text>
            </View>
          )}

          {statusQuery.isError && (
            <View style={styles.errorBlock} testID="id-document-load-error">
              <Text variant="body.md" color="primary">
                {t('onboarding.idDocument.loadFailed')}
              </Text>
              <Button
                label={t('onboarding.idDocument.retry')}
                variant="secondary"
                onPress={() => {
                  void refetch();
                }}
              />
            </View>
          )}

          {busy && (
            <View style={styles.statusRow} testID="id-document-progress">
              <ActivityIndicator color={theme.colors.accent.primary} />
              <Text variant="body.md" color="primary">
                {progressText}
              </Text>
            </View>
          )}

          {state.kind === 'failed' && (
            <View style={styles.errorBlock} testID="id-document-error">
              <View style={styles.statusRow}>
                <AlertCircle size={20} color={theme.colors.status.error} />
                <View style={styles.flexText}>
              <Text variant="body.md" color="primary">
                {errorLabel(state.code)}
              </Text>
            </View>
              </View>
              {state.document !== null && (
                <Button
                  label={t('onboarding.idDocument.retry')}
                  variant="primary"
                  onPress={() => {
                    void picker.retry();
                  }}
                  testID="id-document-retry"
                />
              )}
            </View>
          )}

          {showUploaded && (
            <View style={styles.uploadedCard} testID="id-document-uploaded">
              <CheckCircle size={24} color={theme.colors.status.success} />
              <View style={styles.uploadedText}>
                <Text variant="label.lg" color="primary">
                  {t('onboarding.idDocument.uploadedTitle')}
                </Text>
                {state.kind === 'done' && state.displayName !== null && (
                  <Text variant="body.sm" color="secondary" numberOfLines={1}>
                    {state.displayName}
                  </Text>
                )}
              </View>
              <Button
                label={t('onboarding.idDocument.replace')}
                variant="secondary"
                size="sm"
                fullWidth={false}
                onPress={() => setReplacing(true)}
                testID="id-document-replace"
              />
            </View>
          )}

          {showOptions && (
            <View style={styles.options}>
              <OptionRow
                icon={<Camera size={22} color={theme.colors.text.primary} />}
                label={t('onboarding.idDocument.optionCamera')}
                onPress={() => handleChoose('camera')}
                testID="id-document-camera"
                styles={styles}
              />
              <OptionRow
                icon={<ImageIcon size={22} color={theme.colors.text.primary} />}
                label={t('onboarding.idDocument.optionLibrary')}
                onPress={() => handleChoose('library')}
                testID="id-document-library"
                styles={styles}
              />
              <OptionRow
                icon={<FileText size={22} color={theme.colors.text.primary} />}
                label={t('onboarding.idDocument.optionPdf')}
                onPress={() => handleChoose('pdf')}
                testID="id-document-pdf"
                styles={styles}
              />
            </View>
          )}

          {picker.permissionDenied && (
            <View style={styles.errorBlock}>
              <Text variant="body.sm" color="secondary">
                {t('onboarding.idDocument.permissionDenied')}
              </Text>
              <Button
                label={t('onboarding.idDocument.openSettings')}
                variant="secondary"
                onPress={handleOpenSettings}
              />
            </View>
          )}
        </View>
      </ScrollView>

      <WizardFooter
        onContinue={handleContinue}
        disabled={continueDisabled}
        continueLabel={t('onboarding.idDocument.continueLabel')}
      />
    </Screen>
  );
}

interface OptionRowProps {
  readonly icon: React.ReactNode;
  readonly label: string;
  readonly onPress: () => void;
  readonly testID: string;
  readonly styles: ReturnType<typeof createStyles>;
}

function OptionRow({ icon, label, onPress, testID, styles }: OptionRowProps): React.JSX.Element {
  return (
    <TouchableArea onPress={onPress} accessibilityLabel={label} testID={testID}>
      <View style={styles.optionRow}>
        {icon}
        <Text variant="label.lg" color="primary">
          {label}
        </Text>
      </View>
    </TouchableArea>
  );
}

function createStyles(theme: Theme) {
  return StyleSheet.create({
    content: {
      gap: theme.spacing.lg,
      paddingBottom: theme.spacing.lg,
    },
    notice: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: theme.spacing.sm,
      padding: theme.spacing.md,
      borderRadius: theme.radii.md,
      borderWidth: 1,
      borderColor: theme.colors.status.warning,
      backgroundColor: theme.colors.bg.muted,
    },
    flexText: {
      flex: 1,
    },
    privacyRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.sm,
    },
    statusArea: {
      gap: theme.spacing.md,
    },
    statusRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.md,
    },
    errorBlock: {
      gap: theme.spacing.md,
    },
    options: {
      gap: theme.spacing.md,
    },
    optionRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.md,
      padding: theme.spacing.lg,
      borderRadius: theme.radii.lg,
      borderWidth: 1,
      borderColor: theme.colors.border.default,
      backgroundColor: theme.colors.bg.surface,
    },
    uploadedCard: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.md,
      padding: theme.spacing.lg,
      borderRadius: theme.radii.lg,
      borderWidth: 1,
      borderColor: theme.colors.border.default,
      backgroundColor: theme.colors.bg.muted,
    },
    uploadedText: {
      flex: 1,
      gap: theme.spacing.xxs,
    },
  });
}
