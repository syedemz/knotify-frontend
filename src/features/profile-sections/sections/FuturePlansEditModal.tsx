/**
 * FuturePlansEditModal — edits `move_abroad`, `has_children`, `marital_status`.
 *
 * - `move_abroad`: yes/no pill group (backend stores as boolean after coercion).
 * - `has_children`: yes/no pill group (backend stores as boolean after coercion).
 * - `marital_status`: dropdown from `options.maritalStatus`.
 *
 * Uses `options.yesNo` and `options.maritalStatus` from the central registry —
 * the same lists the onboarding wizard uses.
 *
 * @module features/profile-sections/sections/FuturePlansEditModal
 */

import React, { useState, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';

import { EditModal } from '@/components/catalog/EditModal';
import { FormField, Select, PillPickOneGroup } from '@/components';
import type { SelectOption } from '@/components/Select';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme/theme';
import { t } from '@/labels';
import { useUpdateProfileMutation } from '@/features/profile/api';
import { useOwnProfile } from '@/state/ownProfile/OwnProfileProvider';
import { options } from '@/config/options';

// ── Types ─────────────────────────────────────────────────────────────────────

/**
 * Props for `FuturePlansEditModal`.
 */
export interface FuturePlansEditModalProps {
  /** Whether the modal is visible. */
  visible: boolean;
  /** Called when the modal should close (after Save succeeds or Cancel). */
  onClose: () => void;
}

// ── Helpers ────────────────────────────────────────────────────────────────────

function toSelectOptions(list: readonly string[]): SelectOption[] {
  return list.map((v) => ({ value: v, label: v }));
}

/** Converts a yes/no string to a boolean or null. */
function yesNoToBoolean(value: string | null): boolean | null {
  if (value === 'YES') return true;
  if (value === 'NO') return false;
  return null;
}

/** Converts a boolean to the yes/no string used in the draft. */
function booleanToYesNo(value: boolean | null): string | undefined {
  if (value === true) return 'YES';
  if (value === false) return 'NO';
  return undefined;
}

// ── Component ─────────────────────────────────────────────────────────────────

/**
 * Full-screen edit modal for the "Future plans" section.
 *
 * Editable fields: `move_abroad` (yes/no), `has_children` (yes/no),
 * `marital_status` (dropdown).
 *
 * @example
 * ```tsx
 * <FuturePlansEditModal visible={open} onClose={() => setOpen(false)} />
 * ```
 */
export function FuturePlansEditModal({
  visible,
  onClose,
}: FuturePlansEditModalProps): React.ReactElement {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);

  const { profile } = useOwnProfile();

  const currentMoveAbroad = booleanToYesNo(profile?.move_abroad ?? null);
  const currentHasChildren = booleanToYesNo(profile?.has_children ?? null);
  const currentMaritalStatus = profile?.marital_status ?? undefined;

  const [moveAbroad, setMoveAbroad] = useState<string | undefined>(
    currentMoveAbroad,
  );
  const [hasChildren, setHasChildren] = useState<string | undefined>(
    currentHasChildren,
  );
  const [maritalStatus, setMaritalStatus] = useState<string | undefined>(
    currentMaritalStatus,
  );

  // Reset draft when modal opens.
  React.useEffect(() => {
    if (visible) {
      setMoveAbroad(booleanToYesNo(profile?.move_abroad ?? null));
      setHasChildren(booleanToYesNo(profile?.has_children ?? null));
      setMaritalStatus(profile?.marital_status ?? undefined);
    }
  }, [visible, profile]);

  const dirty =
    moveAbroad !== currentMoveAbroad ||
    hasChildren !== currentHasChildren ||
    maritalStatus !== currentMaritalStatus;

  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const mutation = useUpdateProfileMutation({
    onError: (msg) => setToastMsg(msg),
  });

  const handleSave = async () => {
    const patch: {
      move_abroad?: boolean | null;
      has_children?: boolean | null;
      marital_status?: string;
    } = {};
    if (moveAbroad !== undefined) patch.move_abroad = yesNoToBoolean(moveAbroad);
    if (hasChildren !== undefined) patch.has_children = yesNoToBoolean(hasChildren);
    if (maritalStatus !== undefined) patch.marital_status = maritalStatus;
    await mutation.mutateAsync(patch);
    onClose();
  };

  const maritalStatusOptions = useMemo(
    () => toSelectOptions(options.maritalStatus),
    [],
  );

  return (
    <EditModal
      title={t('profileEdit.futurePlans.title')}
      visible={visible}
      onSave={handleSave}
      onCancel={onClose}
      saving={mutation.isPending}
      dirty={dirty}
    >
      <View style={styles.fields}>
        <PillPickOneGroup
          label={t('profileEdit.futurePlans.moveAbroadLabel')}
          options={options.yesNo}
          selected={moveAbroad ?? null}
          onSelect={setMoveAbroad}
        />

        <PillPickOneGroup
          label={t('profileEdit.futurePlans.hasChildrenLabel')}
          options={options.yesNo}
          selected={hasChildren ?? null}
          onSelect={setHasChildren}
        />

        <FormField label={t('profileEdit.futurePlans.maritalStatusLabel')}>
          <Select
            options={maritalStatusOptions}
            value={maritalStatus}
            onChange={setMaritalStatus}
            placeholder={t('profileEdit.futurePlans.maritalStatusPlaceholder')}
            accessibilityLabel={t('profileEdit.futurePlans.maritalStatusLabel')}
          />
        </FormField>

        {toastMsg !== null && (
          <View testID="future-plans-error">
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
