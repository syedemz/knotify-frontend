/**
 * MarriageIntentionsEditModal — edits `marriage_time` and `relation`.
 *
 * Uses the same option lists as the onboarding wizard (page 20 and page 27):
 * `options.marriageTime` and `options.relation` from the central options registry.
 *
 * Sends only the two edited fields in the PATCH diff.
 *
 * @module features/profile-sections/sections/MarriageIntentionsEditModal
 */

import React, { useState, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';

import { EditModal } from '@/components/catalog/EditModal';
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
 * Props for `MarriageIntentionsEditModal`.
 */
export interface MarriageIntentionsEditModalProps {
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
 * Full-screen edit modal for the "Marriage intentions" section.
 *
 * Editable fields: `marriage_time` (dropdown) and `relation` (dropdown).
 * Both dropdowns use the same option lists as the onboarding wizard.
 *
 * @example
 * ```tsx
 * <MarriageIntentionsEditModal visible={open} onClose={() => setOpen(false)} />
 * ```
 */
export function MarriageIntentionsEditModal({
  visible,
  onClose,
}: MarriageIntentionsEditModalProps): React.ReactElement {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);

  const { profile } = useOwnProfile();

  const currentMarriageTime = profile?.marriage_time ?? undefined;
  const currentRelation = profile?.relation ?? undefined;

  const [marriageTime, setMarriageTime] = useState<string | undefined>(
    currentMarriageTime,
  );
  const [relation, setRelation] = useState<string | undefined>(currentRelation);

  // Reset draft when modal opens.
  React.useEffect(() => {
    if (visible) {
      setMarriageTime(profile?.marriage_time ?? undefined);
      setRelation(profile?.relation ?? undefined);
    }
  }, [visible, profile]);

  const dirty =
    marriageTime !== currentMarriageTime || relation !== currentRelation;

  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const mutation = useUpdateProfileMutation({
    onError: (msg) => setToastMsg(msg),
  });

  const handleSave = async () => {
    const patch: { marriage_time?: string; relation?: string } = {};
    if (marriageTime !== undefined) patch.marriage_time = marriageTime;
    if (relation !== undefined) patch.relation = relation;
    await mutation.mutateAsync(patch);
    onClose();
  };

  const marriageTimeOptions = useMemo(
    () => toSelectOptions(options.marriageTime),
    [],
  );
  const relationOptions = useMemo(
    () => toSelectOptions(options.relation),
    [],
  );

  return (
    <EditModal
      title={t('profileEdit.marriageIntentions.title')}
      visible={visible}
      onSave={handleSave}
      onCancel={onClose}
      saving={mutation.isPending}
      dirty={dirty}
    >
      <View style={styles.fields}>
        <FormField label={t('profileEdit.marriageIntentions.marriageTimeLabel')}>
          <Select
            options={marriageTimeOptions}
            value={marriageTime}
            onChange={setMarriageTime}
            placeholder={t('profileEdit.marriageIntentions.marriageTimePlaceholder')}
            accessibilityLabel={t('profileEdit.marriageIntentions.marriageTimeLabel')}
          />
        </FormField>

        <FormField label={t('profileEdit.marriageIntentions.relationLabel')}>
          <Select
            options={relationOptions}
            value={relation}
            onChange={setRelation}
            placeholder={t('profileEdit.marriageIntentions.relationPlaceholder')}
            accessibilityLabel={t('profileEdit.marriageIntentions.relationLabel')}
          />
        </FormField>

        {toastMsg !== null && (
          <View style={styles.errorRow} testID="marriage-intentions-error">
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
    errorRow: {
      marginTop: theme.spacing.xs,
    },
  });
}
