/**
 * AddressEditModal — edits address fields.
 *
 * Fields:
 * - Country picker — writes both `current_residence_country` (name) and
 *   `resident_country_code` (ISO-2). Uses the catalog `CountryPicker` component
 *   and the `countries` list from `src/config/countries.ts`.
 * - `current_residence_city` — free-text input.
 * - `district` — free-text input (NOT restricted to Kashmir here; that
 *   restriction only applies to the deck filter screen).
 * - `family_residence_address` — multiline free-text input.
 *
 * Sends only the changed fields (diff) in the PATCH body. Writes both country
 * fields (`current_residence_country` + `resident_country_code`) atomically
 * whenever the country changes.
 *
 * @module features/profile-sections/sections/AddressEditModal
 */

import React, { useState, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';

import { EditModal } from '@/components/catalog/EditModal';
import { FormField, TextInput, CountryPicker } from '@/components';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme/theme';
import { t } from '@/labels';
import { useUpdateProfileMutation } from '@/features/profile/api';
import { useOwnProfile } from '@/state/ownProfile/OwnProfileProvider';
import { countries } from '@/config/countries';

// ── Types ─────────────────────────────────────────────────────────────────────

/**
 * Props for `AddressEditModal`.
 */
export interface AddressEditModalProps {
  /** Whether the modal is visible. */
  visible: boolean;
  /** Called when the modal should close (after Save succeeds or Cancel). */
  onClose: () => void;
}

// ── Component ─────────────────────────────────────────────────────────────────

/**
 * Full-screen edit modal for the "Address" section.
 *
 * The country picker writes both `current_residence_country` and
 * `resident_country_code` in a single atomic update. All other fields are
 * free-text with no server-side restrictions beyond what the backend accepts.
 *
 * @example
 * ```tsx
 * <AddressEditModal visible={open} onClose={() => setOpen(false)} />
 * ```
 */
export function AddressEditModal({
  visible,
  onClose,
}: AddressEditModalProps): React.ReactElement {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);

  const { profile } = useOwnProfile();

  const currentCountry = profile?.current_residence_country ?? '';
  const currentCountryCode = profile?.resident_country_code ?? '';
  const currentCity = profile?.current_residence_city ?? '';
  const currentDistrict = profile?.district ?? '';
  const currentFamilyAddress = profile?.family_residence_address ?? '';

  const [country, setCountry] = useState<string>(currentCountry);
  const [countryCode, setCountryCode] = useState<string>(currentCountryCode);
  const [city, setCity] = useState<string>(currentCity);
  const [district, setDistrict] = useState<string>(currentDistrict);
  const [familyAddress, setFamilyAddress] = useState<string>(currentFamilyAddress);

  // Reset draft when modal opens.
  React.useEffect(() => {
    if (visible) {
      setCountry(profile?.current_residence_country ?? '');
      setCountryCode(profile?.resident_country_code ?? '');
      setCity(profile?.current_residence_city ?? '');
      setDistrict(profile?.district ?? '');
      setFamilyAddress(profile?.family_residence_address ?? '');
    }
  }, [visible, profile]);

  const dirty =
    country !== currentCountry ||
    countryCode !== currentCountryCode ||
    city !== currentCity ||
    district !== currentDistrict ||
    familyAddress !== currentFamilyAddress;

  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const mutation = useUpdateProfileMutation({
    onError: (msg) => setToastMsg(msg),
  });

  const handleCountrySelect = (name: string, iso2: string) => {
    setCountry(name);
    setCountryCode(iso2);
  };

  const handleSave = async () => {
    // Build the diff using a mutable plain-object type to avoid readonly constraint.
    const patch: {
      current_residence_country?: string | null;
      resident_country_code?: string | null;
      current_residence_city?: string | null;
      district?: string | null;
      family_residence_address?: string | null;
    } = {};
    if (country !== currentCountry) patch.current_residence_country = country || null;
    if (countryCode !== currentCountryCode) patch.resident_country_code = countryCode || null;
    if (city !== currentCity) patch.current_residence_city = city || null;
    if (district !== currentDistrict) patch.district = district || null;
    if (familyAddress !== currentFamilyAddress) patch.family_residence_address = familyAddress || null;
    await mutation.mutateAsync(patch);
    onClose();
  };

  return (
    <EditModal
      title={t('profileEdit.address.title')}
      visible={visible}
      onSave={handleSave}
      onCancel={onClose}
      saving={mutation.isPending}
      dirty={dirty}
    >
      <View style={styles.fields}>
        <FormField label={t('profileEdit.address.countryLabel')}>
          <CountryPicker
            countries={countries}
            onSelect={handleCountrySelect}
            selectedIso={countryCode || null}
            searchPlaceholder={t('profileEdit.address.countrySearchPlaceholder')}
            searchAccessibilityLabel={t('profileEdit.address.countryLabel')}
          />
        </FormField>

        <FormField label={t('profileEdit.address.cityLabel')}>
          <TextInput
            value={city}
            onChangeText={setCity}
            placeholder={t('profileEdit.address.cityPlaceholder')}
            accessibilityLabel={t('profileEdit.address.cityLabel')}
          />
        </FormField>

        <FormField label={t('profileEdit.address.districtLabel')}>
          <TextInput
            value={district}
            onChangeText={setDistrict}
            placeholder={t('profileEdit.address.districtPlaceholder')}
            accessibilityLabel={t('profileEdit.address.districtLabel')}
          />
        </FormField>

        <FormField label={t('profileEdit.address.familyAddressLabel')}>
          <TextInput
            value={familyAddress}
            onChangeText={setFamilyAddress}
            multiline
            numberOfLines={3}
            placeholder={t('profileEdit.address.familyAddressPlaceholder')}
            accessibilityLabel={t('profileEdit.address.familyAddressLabel')}
          />
        </FormField>

        {toastMsg !== null && (
          <FormField error={toastMsg}>
            {null}
          </FormField>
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
