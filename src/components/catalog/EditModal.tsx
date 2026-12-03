/**
 * EditModal — full-height sheet modal shell for profile-edit flows.
 *
 * Renders a bottom-anchored sheet with:
 * - A blurred backdrop via `expo-blur` `BlurView` at `intensity={30}`, with a
 *   solid `rgba(0,0,0,0.4)` fallback overlay layered on top for legibility.
 * - A draggable-looking header row with a title and a close handle.
 * - A vertically-scrollable body region for form content.
 * - A fixed footer row with Cancel (ghost) and Save (filled) buttons.
 *
 * The Save button is disabled when `saving === true` OR `dirty === false` so
 * callers can't fire a double-save or save without changes.
 *
 * Usage:
 * ```tsx
 * <EditModal
 *   title="About me"
 *   visible={open}
 *   onSave={handleSave}
 *   onCancel={() => setOpen(false)}
 *   saving={isSaving}
 *   dirty={isDirty}
 * >
 *   <FormField label="Bio" ... />
 * </EditModal>
 * ```
 *
 * @module components/catalog/EditModal
 */

import React, { useMemo } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { BlurView } from 'expo-blur';
import { Text as RNText } from 'react-native';

import { useTheme } from '@/theme';
import { textStyles } from '@/theme/typography';
import type { Theme } from '@/theme/theme';
import { t } from '@/labels';

// ── Types ─────────────────────────────────────────────────────────────────────

/**
 * Props for the `EditModal` component.
 */
export interface EditModalProps {
  /**
   * Header title shown at the top of the sheet.
   */
  title: string;
  /**
   * Whether the modal is currently visible.
   */
  visible: boolean;
  /**
   * Called when the user presses Save. May be async (the button switches to
   * loading state while `saving` is true).
   */
  onSave: () => void | Promise<void>;
  /**
   * Called when the user presses Cancel or taps outside the sheet.
   */
  onCancel: () => void;
  /**
   * When `true`, the Save button renders as loading and is non-interactive.
   *
   * @default false
   */
  saving: boolean;
  /**
   * When `false`, the Save button is disabled (no unsaved changes).
   *
   * @default false
   */
  dirty: boolean;
  /**
   * Form content rendered inside the scrollable body.
   */
  children: React.ReactNode;
}

// ── Component ─────────────────────────────────────────────────────────────────

/**
 * Full-height sheet modal with blur backdrop, scrollable body, and footer
 * actions. Used by all profile-edit section modals.
 *
 * The Save button is disabled while `saving === true` or `!dirty` to prevent
 * double-saves and unnecessary network calls.
 *
 * @example
 * ```tsx
 * <EditModal title="About me" visible onSave={save} onCancel={close} saving={false} dirty={true}>
 *   <TextInput ... />
 * </EditModal>
 * ```
 */
export function EditModal({
  title,
  visible,
  onSave,
  onCancel,
  saving,
  dirty,
  children,
}: EditModalProps): React.ReactElement {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);

  const saveDisabled = saving || !dirty;

  const handleSave = () => {
    void onSave();
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onCancel}
      accessibilityLabel="Edit section modal"
      testID="edit-modal"
    >
      {/* Blur backdrop — BlurView fills the full overlay */}
      <BlurView
        intensity={30}
        tint={theme.mode === 'dark' ? 'dark' : 'light'}
        style={styles.blurOverlay}
      >
        {/* Solid fallback overlay layered on top of blur for legibility */}
        <Pressable
          style={styles.backdropPressable}
          onPress={onCancel}
          accessibilityLabel="Close edit modal"
          testID="edit-modal-backdrop"
        />

        {/* Sheet surface — anchored at the bottom, full height */}
        <View style={styles.sheet} testID="edit-modal-sheet">
          {/* ── Handle + Header ── */}
          <View style={styles.headerContainer}>
            <View style={styles.handle} />
            <RNText style={styles.headerTitle} testID="edit-modal-title">
              {title}
            </RNText>
          </View>

          {/* ── Scrollable body ── */}
          <ScrollView
            style={styles.scrollBody}
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="handled"
            testID="edit-modal-body"
          >
            {children}
          </ScrollView>

          {/* ── Footer ── */}
          <View style={styles.footer}>
            {/* Cancel — ghost */}
            <Pressable
              onPress={onCancel}
              style={[styles.footerButton, styles.cancelButton]}
              accessibilityRole="button"
              accessibilityLabel={t('profileEdit.cancel')}
              testID="edit-modal-cancel"
            >
              <RNText style={styles.cancelLabel}>
                {t('profileEdit.cancel')}
              </RNText>
            </Pressable>

            {/* Save — filled, disabled while saving or !dirty */}
            <Pressable
              onPress={handleSave}
              disabled={saveDisabled}
              style={({ pressed }) => [
                styles.footerButton,
                styles.saveButton,
                saveDisabled && styles.saveButtonDisabled,
                pressed && !saveDisabled && styles.saveButtonPressed,
              ]}
              accessibilityRole="button"
              accessibilityLabel={t('profileEdit.save')}
              accessibilityState={{ disabled: saveDisabled }}
              testID="edit-modal-save"
            >
              <RNText
                style={[
                  styles.saveLabel,
                  saveDisabled && styles.saveLabelDisabled,
                ]}
              >
                {t('profileEdit.save')}
              </RNText>
            </Pressable>
          </View>
        </View>
      </BlurView>
    </Modal>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────────

function createStyles(theme: Theme) {
  return StyleSheet.create({
    // Full-screen blur layer
    blurOverlay: {
      flex: 1,
      justifyContent: 'flex-end',
    },
    // Transparent pressable that fills the space above the sheet
    backdropPressable: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      backgroundColor: 'rgba(0,0,0,0.4)',
    },
    // The white/dark card at the bottom
    sheet: {
      backgroundColor: theme.colors.bg.elevated,
      borderTopLeftRadius: theme.radii.xxl,
      borderTopRightRadius: theme.radii.xxl,
      maxHeight: '90%',
      ...theme.shadows.lg,
    },
    // Handle + title group
    headerContainer: {
      alignItems: 'center',
      paddingTop: theme.spacing.md,
      paddingBottom: theme.spacing.lg,
      paddingHorizontal: theme.spacing.lg,
      borderBottomWidth: 1,
      borderBottomColor: theme.colors.border.default,
    },
    handle: {
      width: 36,
      height: 4,
      borderRadius: theme.radii.pill,
      backgroundColor: theme.colors.border.strong,
      marginBottom: theme.spacing.md,
    },
    headerTitle: {
      ...textStyles.heading.md,
      color: theme.colors.text.primary,
    },
    // Scrollable content area
    scrollBody: {
      flexGrow: 0,
    },
    scrollContent: {
      paddingHorizontal: theme.spacing.lg,
      paddingTop: theme.spacing.lg,
      paddingBottom: theme.spacing.xxxl,
    },
    // Footer row
    footer: {
      flexDirection: 'row',
      gap: theme.spacing.md,
      paddingHorizontal: theme.spacing.lg,
      paddingVertical: theme.spacing.lg,
      borderTopWidth: 1,
      borderTopColor: theme.colors.border.default,
    },
    footerButton: {
      flex: 1,
      paddingVertical: theme.spacing.md,
      borderRadius: theme.radii.pill,
      alignItems: 'center',
      justifyContent: 'center',
      minHeight: 44,
    },
    // Cancel ghost button
    cancelButton: {
      borderWidth: 1,
      borderColor: theme.colors.border.strong,
      backgroundColor: 'transparent',
    },
    cancelLabel: {
      ...textStyles.label.md,
      color: theme.colors.accent.primary,
    },
    // Save filled button
    saveButton: {
      backgroundColor: theme.colors.accent.primary,
    },
    saveButtonDisabled: {
      backgroundColor: theme.colors.accent.primaryDisabled,
    },
    saveButtonPressed: {
      opacity: 0.85,
    },
    saveLabel: {
      ...textStyles.label.md,
      color: theme.colors.text.inverse,
    },
    saveLabelDisabled: {
      opacity: 0.7,
    },
  });
}
