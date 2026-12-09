/**
 * FaithEditModal — mixed read/write edit modal for the Faith section.
 *
 * Locked (immutable) fields displayed read-only:
 * - `religion`
 * - `subsect`
 *
 * Editable fields (sent in the PATCH diff):
 * - `religious_level` — dropdown from `options.religiousLevel`
 * - `partners_religious_level` — dropdown from `options.religiousLevel`
 *
 * Locked fields are NEVER included in the mutation payload.
 * Save is disabled when no editable field is dirty.
 *
 * @module features/profile-sections/sections/FaithEditModal
 */

import React, { useState, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';

import { EditModal } from '@/components/catalog/EditModal';
import { LockedRow } from '@/components/catalog/LockedRow';
import { FormField, Select } from '@/components';
import type { SelectOption } from '@/components/Select';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme/theme';
import { t } from '@/labels';
import { useUpdateProfileMutation } from '@/features/profile/api';
import { useOwnProfile } from '@/state/ownProfile/OwnProfileProvider';
import { options } from '@/config/options';

// ── Types ─────────────────────────────────────────────────────────────────────

/**
 * Props for `FaithEditModal`.
 */
export interface FaithEditModalProps {
  /** Whether the modal is visible. */
  visible: boolean;
  /** Called when the modal should close (after Save succeeds or Cancel). */
  onClose: () => void;
}

// ── Helpers ────────────────────────────────────────────────────────────────────

function toSelectOptions(list: readonly string[]): SelectOption[] {
  return list.map((v) => ({ value: v, label: v }));
}

// ── Component ─────────────────────────────────────────────────────────────────

/**
 * Full-screen edit modal for the "Faith" section.
 *
 * Locked rows show `religion` and `subsect` with a `Lock` icon; tapping them
 * toggles an inline tooltip.
 *
 * Editable fields: `religious_level` (dropdown) and `partners_religious_level`
 * (dropdown). Both use `options.religiousLevel` — the same list as the
 * onboarding wizard pages 21–22.
 * Only the editable diff is sent in the PATCH call — locked fields are never
 * included in the payload.
 *
 * @example
 * ```tsx
 * <FaithEditModal visible={open} onClose={() => setOpen(false)} />
 * ```
 */
export function FaithEditModal({
  visible,
  onClose,
}: FaithEditModalProps): React.ReactElement {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);

  const { profile } = useOwnProfile();

  const currentReligiousLevel = profile?.religious_level ?? undefined;
  const currentPartnersReligiousLevel = profile?.partners_religious_level ?? undefined;

  const [religiousLevel, setReligiousLevel] = useState<string | undefined>(
    currentReligiousLevel,
  );
  const [partnersReligiousLevel, setPartnersReligiousLevel] = useState<
    string | undefined
  >(currentPartnersReligiousLevel);

  // Reset draft to cached values whenever the modal becomes visible.
  React.useEffect(() => {
    if (visible) {
      setReligiousLevel(profile?.religious_level ?? undefined);
      setPartnersReligiousLevel(profile?.partners_religious_level ?? undefined);
    }
  }, [visible, profile]);

  const dirty =
    religiousLevel !== currentReligiousLevel ||
    partnersReligiousLevel !== currentPartnersReligiousLevel;

  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const mutation = useUpdateProfileMutation({
    onError: (msg) => setToastMsg(msg),
  });

  const handleSave = async () => {
    // Only send editable fields — locked fields (religion, subsect) are NEVER included.
    const patch: {
      religious_level?: string;
      partners_religious_level?: string;
    } = {};
    if (religiousLevel !== undefined) patch.religious_level = religiousLevel;
    if (partnersReligiousLevel !== undefined)
      patch.partners_religious_level = partnersReligiousLevel;
    await mutation.mutateAsync(patch);
    onClose();
  };

  const religiousLevelOptions = useMemo(
    () => toSelectOptions(options.religiousLevel),
    [],
  );

  return (
    <EditModal
      title={t('profileEdit.faith.title')}
      visible={visible}
      onSave={handleSave}
      onCancel={onClose}
      saving={mutation.isPending}
      dirty={dirty}
    >
      <View style={styles.fields}>
        {/* ── Locked rows ── */}
        <LockedRow
          label={t('profileEdit.faith.religionLabel')}
          value={profile?.religion}
          testID="locked-religion"
        />

        <LockedRow
          label={t('profileEdit.faith.subsectLabel')}
          value={profile?.subsect}
          testID="locked-subsect"
        />

        {/* ── Editable fields ── */}
        <FormField label={t('profileEdit.faith.religiousLevelLabel')}>
          <Select
            options={religiousLevelOptions}
            value={religiousLevel}
            onChange={setReligiousLevel}
            placeholder={t('profileEdit.faith.religiousLevelPlaceholder')}
            accessibilityLabel={t('profileEdit.faith.religiousLevelLabel')}
          />
        </FormField>

        <FormField label={t('profileEdit.faith.partnersReligiousLevelLabel')}>
          <Select
            options={religiousLevelOptions}
            value={partnersReligiousLevel}
            onChange={setPartnersReligiousLevel}
            placeholder={t('profileEdit.faith.partnersReligiousLevelPlaceholder')}
            accessibilityLabel={t('profileEdit.faith.partnersReligiousLevelLabel')}
          />
        </FormField>

        {toastMsg !== null && (
          <View testID="faith-error">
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
