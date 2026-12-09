/**
 * ParentsEditModal — mixed read/write edit modal for the Parents section.
 *
 * Locked (immutable) fields displayed read-only:
 * - `fathers_name`
 * - `mothers_name`
 *
 * Editable fields (sent in the PATCH diff):
 * - `fathers_job` — text input
 * - `mothers_job` — text input
 * - `father_retired` — YES/NO pick-one (stored as TEXT per phase-7 convention)
 * - `mother_retired` — YES/NO pick-one (stored as TEXT per phase-7 convention)
 *
 * Locked fields are NEVER included in the mutation payload.
 * Save is disabled when no editable field is dirty.
 *
 * @module features/profile-sections/sections/ParentsEditModal
 */

import React, { useState, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';

import { EditModal } from '@/components/catalog/EditModal';
import { LockedRow } from '@/components/catalog/LockedRow';
import { FormField, TextInput, PillPickOneGroup } from '@/components';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme/theme';
import { t } from '@/labels';
import { useUpdateProfileMutation } from '@/features/profile/api';
import { useOwnProfile } from '@/state/ownProfile/OwnProfileProvider';
import { options } from '@/config/options';

// ── Types ─────────────────────────────────────────────────────────────────────

/**
 * Props for `ParentsEditModal`.
 */
export interface ParentsEditModalProps {
  /** Whether the modal is visible. */
  visible: boolean;
  /** Called when the modal should close (after Save succeeds or Cancel). */
  onClose: () => void;
}

// ── Component ─────────────────────────────────────────────────────────────────

/**
 * Full-screen edit modal for the "Parents" section.
 *
 * Locked rows show `fathers_name` and `mothers_name` with a `Lock` icon;
 * tapping them toggles an inline tooltip.
 *
 * Editable fields: `fathers_job`, `mothers_job`, `father_retired`, `mother_retired`.
 * Only the editable diff is sent in the PATCH call — locked fields are never
 * included in the payload.
 *
 * @example
 * ```tsx
 * <ParentsEditModal visible={open} onClose={() => setOpen(false)} />
 * ```
 */
export function ParentsEditModal({
  visible,
  onClose,
}: ParentsEditModalProps): React.ReactElement {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);

  const { profile } = useOwnProfile();

  const currentFathersJob = profile?.fathers_job ?? undefined;
  const currentMothersJob = profile?.mothers_job ?? undefined;
  const currentFatherRetired = profile?.father_retired ?? undefined;
  const currentMotherRetired = profile?.mother_retired ?? undefined;

  const [fathersJob, setFathersJob] = useState<string | undefined>(currentFathersJob);
  const [mothersJob, setMothersJob] = useState<string | undefined>(currentMothersJob);
  const [fatherRetired, setFatherRetired] = useState<string | undefined>(currentFatherRetired);
  const [motherRetired, setMotherRetired] = useState<string | undefined>(currentMotherRetired);

  // Reset draft to cached values whenever the modal becomes visible.
  React.useEffect(() => {
    if (visible) {
      setFathersJob(profile?.fathers_job ?? undefined);
      setMothersJob(profile?.mothers_job ?? undefined);
      setFatherRetired(profile?.father_retired ?? undefined);
      setMotherRetired(profile?.mother_retired ?? undefined);
    }
  }, [visible, profile]);

  const dirty =
    fathersJob !== currentFathersJob ||
    mothersJob !== currentMothersJob ||
    fatherRetired !== currentFatherRetired ||
    motherRetired !== currentMotherRetired;

  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const mutation = useUpdateProfileMutation({
    onError: (msg) => setToastMsg(msg),
  });

  const handleSave = async () => {
    // Only send editable fields — locked fields (fathers_name, mothers_name) are NEVER included.
    const patch: {
      fathers_job?: string;
      mothers_job?: string;
      father_retired?: string;
      mother_retired?: string;
    } = {};
    if (fathersJob !== undefined) patch.fathers_job = fathersJob;
    if (mothersJob !== undefined) patch.mothers_job = mothersJob;
    if (fatherRetired !== undefined) patch.father_retired = fatherRetired;
    if (motherRetired !== undefined) patch.mother_retired = motherRetired;
    await mutation.mutateAsync(patch);
    onClose();
  };

  return (
    <EditModal
      title={t('profileEdit.parents.title')}
      visible={visible}
      onSave={handleSave}
      onCancel={onClose}
      saving={mutation.isPending}
      dirty={dirty}
    >
      <View style={styles.fields}>
        {/* ── Locked rows ── */}
        <LockedRow
          label={t('profileEdit.parents.fathersNameLabel')}
          value={profile?.fathers_name}
          testID="locked-fathers-name"
        />

        <LockedRow
          label={t('profileEdit.parents.mothersNameLabel')}
          value={profile?.mothers_name}
          testID="locked-mothers-name"
        />

        {/* ── Editable fields ── */}
        <FormField label={t('profileEdit.parents.fathersJobLabel')}>
          <TextInput
            value={fathersJob ?? ''}
            onChangeText={(v) => setFathersJob(v)}
            placeholder={t('profileEdit.parents.fathersJobPlaceholder')}
            accessibilityLabel={t('profileEdit.parents.fathersJobLabel')}
          />
        </FormField>

        <PillPickOneGroup
          label={t('profileEdit.parents.fatherRetiredLabel')}
          options={options.yesNo}
          selected={fatherRetired ?? null}
          onSelect={(v) => setFatherRetired(v)}
        />

        <FormField label={t('profileEdit.parents.mothersJobLabel')}>
          <TextInput
            value={mothersJob ?? ''}
            onChangeText={(v) => setMothersJob(v)}
            placeholder={t('profileEdit.parents.mothersJobPlaceholder')}
            accessibilityLabel={t('profileEdit.parents.mothersJobLabel')}
          />
        </FormField>

        <PillPickOneGroup
          label={t('profileEdit.parents.motherRetiredLabel')}
          options={options.yesNo}
          selected={motherRetired ?? null}
          onSelect={(v) => setMotherRetired(v)}
        />

        {toastMsg !== null && (
          <View testID="parents-error">
            <FormField error={toastMsg}>
              {null}
            </FormField>
          </View>
        )}
      </View>
    </EditModal>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────────

function createStyles(theme: Theme) {
  return StyleSheet.create({
    fields: {
      gap: theme.spacing.lg,
    },
  });
}
