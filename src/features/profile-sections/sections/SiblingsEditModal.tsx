/**
 * SiblingsEditModal — list editor for the Siblings profile section.
 *
 * Renders the current `profile.siblings` list from cache. Each row shows:
 * - An `Avatar` with initials (name first letter, or '?' for blank siblings).
 * - A name + age summary ("Name, 25" or "New sibling" for blank rows).
 * - An Edit button (Pencil icon) that expands/collapses an inline form.
 * - A Trash button with a 2-step `Alert.alert` confirmation before removal.
 *
 * "Add sibling" button at the bottom appends a new blank inline-form row.
 *
 * Save → serializes the draft array to `SerializedSibling[]` via
 * `serializeSiblings()` and calls `useUpdateProfileMutation` with the full
 * array (full-array replace semantics — backend treats this as the authoritative
 * state). Consistent with 17.F5.5's full-shape pattern.
 *
 * The `SiblingDraft` shape from `draftSchema.ts` is used as the in-modal edit
 * type, with `DummySibling → SiblingDraft` conversion on open and
 * `SiblingDraft → SerializedSibling` conversion on save via `serializeSiblings`.
 *
 * Dirty detection: `JSON.stringify` comparison of the serialized draft vs the
 * serialized original. Save button disabled when not dirty.
 *
 * @module features/profile-sections/sections/SiblingsEditModal
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { Trash2, Pencil, Plus } from 'lucide-react-native';

import { EditModal } from '@/components/catalog/EditModal';
import {
  Avatar,
  Column,
  FormField,
  Icon,
  Row,
  Text,
  TextInput,
  TouchableArea,
} from '@/components';
import { PillPickOneGroup } from '@/components';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme/theme';
import { t } from '@/labels';
import { useProfileQuery, useUpdateProfileMutation } from '@/features/profile/api';
import { serializeSiblings } from '@/features/onboarding/buildPatchBody';
import type { SiblingDraft } from '@/features/onboarding/draftSchema';
import type { UserProfileWritable } from '@/types/api/UserProfile';
import type { DummySibling } from '@/types/DummySibling';
import { options } from '@/config/options';

// ── Types ─────────────────────────────────────────────────────────────────────

/**
 * Props for `SiblingsEditModal`.
 */
export interface SiblingsEditModalProps {
  /** Whether the modal is visible. */
  visible: boolean;
  /** Called when the modal should close (after Save succeeds or Cancel). */
  onClose: () => void;
}


// ── Helpers ───────────────────────────────────────────────────────────────────

/**
 * Converts a `DummySibling` (the display shape read from cache) into the
 * `SiblingDraft` shape used for in-modal editing.
 *
 * The two types differ in field naming:
 * - `DummySibling.marital_status` → `SiblingDraft.maritalStatus`
 * - `DummySibling.name: string | null` → `SiblingDraft.name: string`
 *   (null name becomes `''` while editing)
 *
 * @param s - The display sibling from the profile cache.
 * @returns An editable `SiblingDraft`.
 */
function displayToEdit(s: DummySibling): SiblingDraft {
  return {
    name: s.name ?? '',
    age: s.age,
    maritalStatus: s.marital_status,
    gender: s.gender,
    profession: s.profession,
  };
}

/** Returns a blank sibling draft for a newly-added row. */
function blankSibling(): SiblingDraft {
  return {
    name: '',
    age: null,
    maritalStatus: null,
    gender: null,
    profession: null,
  };
}

/** Returns a stable serialization string for dirty-detection. */
function draftKey(draft: readonly SiblingDraft[]): string {
  return JSON.stringify(serializeSiblings(draft));
}

// ── Component ─────────────────────────────────────────────────────────────────

/**
 * Full-screen edit modal for the "Siblings" section.
 *
 * Shows a list of sibling rows sourced from the own-profile cache's `siblings`
 * field (DummyOverlay). Each row can be expanded to an inline edit form or
 * trashed with a 2-step confirmation. An "Add sibling" button appends a new
 * blank row. Save sends the full serialized array as `{ siblings: [...] }`.
 *
 * @example
 * ```tsx
 * <SiblingsEditModal visible={open} onClose={() => setOpen(false)} />
 * ```
 */
export function SiblingsEditModal({
  visible,
  onClose,
}: SiblingsEditModalProps): React.ReactElement {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);

  // ── Cache read ────────────────────────────────────────────────────────────
  // The own profile is read from the ['profile','me'] cache. Siblings live on
  // the DummyOverlay extension which the cache exposes as a typed extra field.
  // We cast to access DummyOverlay.siblings — the cache shape at runtime always
  // has the DummyOverlay fields populated for own-profile.
  const { data: rawProfile } = useProfileQuery('me');
  const profile = rawProfile as (typeof rawProfile & { siblings?: DummySibling[] }) | undefined;

  // ── Local draft state ─────────────────────────────────────────────────────
  const [draft, setDraft] = useState<SiblingDraft[]>([]);
  /** Index of the row currently open in expand-to-edit mode, or null. */
  const [expandedIndex, setExpandedIndex] = useState<number | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Seed / reset draft whenever the modal becomes visible.
  useEffect(() => {
    if (visible) {
      const cached = profile?.siblings ?? [];
      setDraft(cached.map(displayToEdit));
      setExpandedIndex(null);
      setToastMsg(null);
    }
  }, [visible, profile]);

  // ── Dirty detection ───────────────────────────────────────────────────────
  const originalKey = useMemo(() => {
    const cached = profile?.siblings ?? [];
    return draftKey(cached.map(displayToEdit));
  }, [profile]);

  const dirty = draftKey(draft) !== originalKey;

  // ── Mutation ──────────────────────────────────────────────────────────────
  const mutation = useUpdateProfileMutation({
    onError: (msg) => setToastMsg(msg),
  });

  // ── Handlers ──────────────────────────────────────────────────────────────

  const handleSave = useCallback(async () => {
    // Cast extended payload — `siblings` is accepted at top level by the backend
    // (see buildPatchBody.ts) even though it isn't part of UserProfileWritable.
    const patch = {
      siblings: serializeSiblings(draft),
    } as unknown as Partial<UserProfileWritable>;
    await mutation.mutateAsync(patch);
    onClose();
  }, [draft, mutation, onClose]);

  const handleUpdateRow = useCallback(
    (index: number, updated: SiblingDraft) => {
      setDraft((prev) => {
        const next = [...prev];
        next[index] = updated;
        return next;
      });
    },
    [],
  );

  const handleExpandToggle = useCallback((index: number) => {
    setExpandedIndex((prev) => (prev === index ? null : index));
  }, []);

  const handleDelete = useCallback(
    (index: number) => {
      const sibling = draft[index];
      const displayName =
        sibling !== undefined && sibling.name.trim() !== ''
          ? sibling.name
          : t('profileEdit.siblings.newSiblingLabel');

      Alert.alert(
        t('profileEdit.siblings.deleteConfirmTitle'),
        t('profileEdit.siblings.deleteConfirmBody').replace('{name}', displayName),
        [
          {
            text: t('profileEdit.siblings.deleteConfirmCancel'),
            style: 'cancel',
          },
          {
            text: t('profileEdit.siblings.deleteConfirmYes'),
            style: 'destructive',
            onPress: () => {
              setDraft((prev) => prev.filter((_, i) => i !== index));
              setExpandedIndex((prev) => {
                if (prev === index) return null;
                if (prev !== null && prev > index) return prev - 1;
                return prev;
              });
            },
          },
        ],
      );
    },
    [draft],
  );

  const handleAdd = useCallback(() => {
    setDraft((prev) => [...prev, blankSibling()]);
    // Expand the new row immediately (last index after append).
    setExpandedIndex(draft.length);
  }, [draft.length]);

  // ── Render ────────────────────────────────────────────────────────────────

  return (
    <EditModal
      title={t('profileEdit.siblings.title')}
      visible={visible}
      onSave={handleSave}
      onCancel={onClose}
      saving={mutation.isPending}
      dirty={dirty}
    >
      <View style={styles.container}>
        {/* Sibling rows */}
        {draft.map((sibling, index) => (
          <SiblingRow
            key={index}
            index={index}
            sibling={sibling}
            expanded={expandedIndex === index}
            onExpandToggle={handleExpandToggle}
            onDelete={handleDelete}
            onUpdate={handleUpdateRow}
            styles={styles}
          />
        ))}

        {/* Add sibling button */}
        <TouchableArea
          onPress={handleAdd}
          accessibilityLabel={t('profileEdit.siblings.addButton')}
          testID="siblings-add-button"
        >
          <Row align="center" gap="sm" paddingY="md">
            <Icon icon={Plus} size="md" color="primary" />
            <Text variant="label.md" color="brand">
              {t('profileEdit.siblings.addButton')}
            </Text>
          </Row>
        </TouchableArea>

        {/* Error toast */}
        {toastMsg !== null && (
          <View testID="siblings-error">
            <FormField error={toastMsg}>{null}</FormField>
          </View>
        )}
      </View>
    </EditModal>
  );
}

// ── SiblingRow ────────────────────────────────────────────────────────────────

interface SiblingRowProps {
  readonly index: number;
  readonly sibling: SiblingDraft;
  readonly expanded: boolean;
  readonly onExpandToggle: (index: number) => void;
  readonly onDelete: (index: number) => void;
  readonly onUpdate: (index: number, updated: SiblingDraft) => void;
  readonly styles: ReturnType<typeof createStyles>;
}

/**
 * A single sibling entry row with collapsed summary + expand-to-edit form.
 *
 * Collapsed view: avatar initials + name/age summary + Edit (Pencil) + Trash
 * buttons.
 * Expanded view: adds an inline form below the summary row.
 */
function SiblingRow({
  index,
  sibling,
  expanded,
  onExpandToggle,
  onDelete,
  onUpdate,
  styles,
}: SiblingRowProps): React.ReactElement {
  const displayName =
    sibling.name.trim() !== ''
      ? sibling.name
      : t('profileEdit.siblings.newSiblingLabel');

  const initials =
    sibling.name.trim() !== ''
      ? sibling.name.trim().slice(0, 1).toUpperCase()
      : '?';

  const ageSuffix = sibling.age !== null ? `, ${sibling.age}` : '';
  const summary = `${displayName}${ageSuffix}`;

  return (
    <View style={styles.siblingCard} testID={`sibling-row-${index}`}>
      {/* ── Collapsed summary row ── */}
      <Row align="center" gap="md">
        <Avatar
          initials={initials}
          size="sm"
          accessibilityLabel={`${t('profileEdit.siblings.avatarA11y')} ${displayName}`}
        />
        <Column flex gap="xxs">
          <Text variant="label.md" color="primary">{summary}</Text>
        </Column>
        {/* Edit toggle — expands/collapses inline form */}
        <TouchableArea
          onPress={() => onExpandToggle(index)}
          accessibilityLabel={`${t('profileEdit.siblings.editButton')} ${displayName}`}
          testID={`sibling-edit-${index}`}
        >
          <Icon icon={Pencil} size="sm" color="secondary" />
        </TouchableArea>
        {/* Delete with 2-step confirm */}
        <TouchableArea
          onPress={() => onDelete(index)}
          accessibilityLabel={`${t('profileEdit.siblings.deleteButton')} ${displayName}`}
          testID={`sibling-delete-${index}`}
        >
          <Icon icon={Trash2} size="sm" color="error" />
        </TouchableArea>
      </Row>

      {/* ── Expanded inline form ── */}
      {expanded && (
        <SiblingInlineForm
          index={index}
          sibling={sibling}
          onUpdate={onUpdate}
          styles={styles}
        />
      )}
    </View>
  );
}

// ── SiblingInlineForm ─────────────────────────────────────────────────────────

interface SiblingInlineFormProps {
  readonly index: number;
  readonly sibling: SiblingDraft;
  readonly onUpdate: (index: number, updated: SiblingDraft) => void;
  readonly styles: ReturnType<typeof createStyles>;
}

/**
 * Inline form for editing a single sibling's fields.
 *
 * Fields match the phase-7 wire shape exactly:
 * - `name` — text input
 * - `age` — numeric text input (integer 0–99; maps to `sibling_age` on the wire)
 * - `gender` — pill pick-one (Male / Female)
 * - `maritalStatus` — pill pick-one from `options.maritalStatus` (wire: `marital_status`)
 * - `profession` — text input
 *
 * The `ageText` local string tracks the mid-typing state (empty string allowed
 * while user is typing). The resolved numeric `age` stored in `SiblingDraft` is
 * null whenever `ageText` is not a valid integer 0–99.
 */
function SiblingInlineForm({
  index,
  sibling,
  onUpdate,
  styles,
}: SiblingInlineFormProps): React.ReactElement {
  // Local string mirrors for inputs that need mid-typing state.
  const [ageText, setAgeText] = useState(
    sibling.age !== null ? String(sibling.age) : '',
  );

  // Synchronize ageText when the sibling prop changes externally
  // (e.g. when the same expanded form is reused across row re-renders).
  useEffect(() => {
    setAgeText(sibling.age !== null ? String(sibling.age) : '');
  }, [sibling.age]);

  const emit = useCallback(
    (updated: Partial<SiblingDraft>) => {
      onUpdate(index, { ...sibling, ...updated });
    },
    [index, sibling, onUpdate],
  );

  const handleAgeChange = useCallback(
    (text: string) => {
      const sanitized = text.replace(/[^0-9]/g, '');
      setAgeText(sanitized);
      const parsed = parseInt(sanitized, 10);
      const resolved =
        sanitized !== '' &&
        Number.isInteger(parsed) &&
        parsed >= 0 &&
        parsed <= 99 &&
        String(parsed) === sanitized
          ? parsed
          : null;
      emit({ age: resolved });
    },
    [emit],
  );

  return (
    <View style={styles.inlineForm} testID={`sibling-form-${index}`}>
      {/* Name */}
      <FormField label={t('profileEdit.siblings.nameLabel')}>
        <TextInput
          value={sibling.name}
          onChangeText={(v) => emit({ name: v })}
          placeholder={t('profileEdit.siblings.namePlaceholder')}
          autoCapitalize="words"
          autoCorrect={false}
          returnKeyType="next"
          accessibilityLabel={`${t('profileEdit.siblings.nameLabel')} ${index + 1}`}
        />
      </FormField>

      {/* Age */}
      <FormField label={t('profileEdit.siblings.ageLabel')}>
        <TextInput
          value={ageText}
          onChangeText={handleAgeChange}
          placeholder={t('profileEdit.siblings.agePlaceholder')}
          keyboardType="number-pad"
          maxLength={2}
          returnKeyType="next"
          accessibilityLabel={`${t('profileEdit.siblings.ageLabel')} ${index + 1}`}
        />
      </FormField>

      {/* Gender */}
      <PillPickOneGroup
        label={t('profileEdit.siblings.genderLabel')}
        options={options.gender}
        selected={sibling.gender}
        onSelect={(v) => emit({ gender: v as 'Male' | 'Female' })}
      />

      {/* Marital status */}
      <PillPickOneGroup
        label={t('profileEdit.siblings.maritalStatusLabel')}
        options={options.maritalStatus}
        selected={sibling.maritalStatus}
        onSelect={(v) => emit({ maritalStatus: v })}
      />

      {/* Profession */}
      <FormField label={t('profileEdit.siblings.professionLabel')}>
        <TextInput
          value={sibling.profession ?? ''}
          onChangeText={(v) => emit({ profession: v.trim() !== '' ? v : null })}
          placeholder={t('profileEdit.siblings.professionPlaceholder')}
          autoCapitalize="words"
          autoCorrect={false}
          returnKeyType="done"
          accessibilityLabel={`${t('profileEdit.siblings.professionLabel')} ${index + 1}`}
        />
      </FormField>
    </View>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────────

function createStyles(theme: Theme) {
  return StyleSheet.create({
    container: {
      gap: theme.spacing.md,
    },
    siblingCard: {
      backgroundColor: theme.colors.bg.chip,
      borderRadius: theme.radii.md,
      padding: theme.spacing.md,
      gap: theme.spacing.sm,
    },
    inlineForm: {
      gap: theme.spacing.md,
      paddingTop: theme.spacing.sm,
      borderTopWidth: 1,
      borderTopColor: theme.colors.border.default,
    },
  });
}
