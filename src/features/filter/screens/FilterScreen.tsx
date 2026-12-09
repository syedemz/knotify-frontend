/**
 * FilterScreen — full-screen filter form with 7 preference sections.
 *
 * Presented as a modal from `MarriageStack` when the user taps the filter
 * icon in `HeaderBar` (story 17.F5.4).
 *
 * Form state is managed with `useReducer`. On mount the reducer is seeded
 * from the `useDeckFiltersQuery` cache; if the cache is empty, all defaults
 * apply (age 23–65, all arrays empty, inbound switch off).
 *
 * Sections (in order):
 * 1. Age — dual-thumb slider [23, 65].
 * 2. Religion + Sect — religion multiselect; each selected religion expands
 *    its sect sub-list (only Islam has sects in this data model).
 * 3. Country of residence — single `Select` from `countries.ts`.
 * 4. District in Kashmir — multiselect checkbox from `kashmirDistricts.json`.
 * 5. Minimum education — single `Select` from `educationLevel.json`.
 * 6. Marital status — multiselect from `maritalStatus.json`.
 * 7. Professional area — multiselect, capped at 3; 4th tap shows toast.
 *
 * Below section 7: inbound-profession `Switch` row.
 *
 * Header: Close (X) + Reset text button (top-right) + Apply button (bottom).
 *
 * **Slider decision:** `@react-native-community/slider` v5.2.0 (already in
 * package.json) is single-thumb only. The dual-thumb age range is implemented
 * by the new `DualThumbSlider` catalog component, which layers two overlapping
 * RNCSlider instances — a dependency-free alternative to `@miblanchard/react-native-slider`.
 * No new package added.
 *
 * @module features/filter/screens/FilterScreen
 */

import React, {
  useCallback,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { X } from 'lucide-react-native';

import {
  Button,
  Divider,
  Heading,
  ListRowSelectable,
  Row,
  Select,
  Switch,
  Text,
  Toast,
} from '@/components';
import { DualThumbSlider } from '@/components/catalog/DualThumbSlider';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme/theme';
import { t } from '@/labels';
import { countries } from '@/config/countries';
import { options } from '@/config/options';
import {
  useDeckFiltersQuery,
  useUpdateDeckFiltersMutation,
} from '@/features/filter/api';
import type { FiltersPayload } from '@/types/api/DeckFilterPreferences';

// ── Constants ─────────────────────────────────────────────────────────────────

/** Absolute minimum age for the deck filter. */
const AGE_MIN_DEFAULT = 23;

/** Absolute maximum age for the deck filter. */
const AGE_MAX_DEFAULT = 65;

/** Maximum number of professional categories that may be selected. */
const MAX_PROFESSIONS = 3;

// ── State ─────────────────────────────────────────────────────────────────────

/**
 * Local form state for the FilterScreen reducer.
 *
 * All array fields empty = "no preference". Matching the `FiltersPayload`
 * shape so serialisation to the mutation is a direct mapping.
 */
interface FilterFormState {
  ageMin: number;
  ageMax: number;
  religions: readonly string[];
  sects: readonly string[];
  countries: readonly string[];
  districts: readonly string[];
  minEducationLevel: string | null;
  maritalStatuses: readonly string[];
  professionalCategories: readonly string[];
  inboundProfessionEnabled: boolean;
}

type FilterAction =
  | { type: 'SET_AGE_MIN'; payload: number }
  | { type: 'SET_AGE_MAX'; payload: number }
  | { type: 'TOGGLE_RELIGION'; payload: string }
  | { type: 'TOGGLE_SECT'; payload: string }
  | { type: 'SET_COUNTRY'; payload: string | undefined }
  | { type: 'TOGGLE_DISTRICT'; payload: string }
  | { type: 'SET_MIN_EDUCATION'; payload: string | undefined }
  | { type: 'TOGGLE_MARITAL_STATUS'; payload: string }
  | { type: 'TOGGLE_PROFESSION'; payload: string }
  | { type: 'SET_INBOUND_PROFESSION_ENABLED'; payload: boolean }
  | { type: 'RESET' }
  | { type: 'INIT'; payload: FilterFormState };

function toggleItem(list: readonly string[], item: string): readonly string[] {
  if (list.includes(item)) {
    return list.filter((x) => x !== item);
  }
  return [...list, item];
}

function defaultState(): FilterFormState {
  return {
    ageMin: AGE_MIN_DEFAULT,
    ageMax: AGE_MAX_DEFAULT,
    religions: [],
    sects: [],
    countries: [],
    districts: [],
    minEducationLevel: null,
    maritalStatuses: [],
    professionalCategories: [],
    inboundProfessionEnabled: false,
  };
}

function filterReducer(
  state: FilterFormState,
  action: FilterAction,
): FilterFormState {
  switch (action.type) {
    case 'INIT':
      return action.payload;

    case 'RESET':
      return defaultState();

    case 'SET_AGE_MIN':
      return { ...state, ageMin: action.payload };

    case 'SET_AGE_MAX':
      return { ...state, ageMax: action.payload };

    case 'TOGGLE_RELIGION': {
      const religions = toggleItem(state.religions, action.payload);
      // Clear sects when Islam is deselected — sects are Islam-only in this model.
      const sects = religions.includes('Islam') ? state.sects : [];
      return { ...state, religions, sects };
    }

    case 'TOGGLE_SECT':
      return { ...state, sects: toggleItem(state.sects, action.payload) };

    case 'SET_COUNTRY':
      return {
        ...state,
        countries: action.payload !== undefined ? [action.payload] : [],
      };

    case 'TOGGLE_DISTRICT':
      return { ...state, districts: toggleItem(state.districts, action.payload) };

    case 'SET_MIN_EDUCATION':
      return {
        ...state,
        minEducationLevel: action.payload !== undefined ? action.payload : null,
      };

    case 'TOGGLE_MARITAL_STATUS':
      return {
        ...state,
        maritalStatuses: toggleItem(state.maritalStatuses, action.payload),
      };

    case 'TOGGLE_PROFESSION':
      if (!state.professionalCategories.includes(action.payload)) {
        // Guard: caller is responsible for showing toast on cap; this is a
        // safety clamp so the reducer never exceeds MAX_PROFESSIONS.
        if (state.professionalCategories.length >= MAX_PROFESSIONS) {
          return state;
        }
        return {
          ...state,
          professionalCategories: [...state.professionalCategories, action.payload],
        };
      }
      return {
        ...state,
        professionalCategories: state.professionalCategories.filter(
          (x) => x !== action.payload,
        ),
      };

    case 'SET_INBOUND_PROFESSION_ENABLED':
      return { ...state, inboundProfessionEnabled: action.payload };
  }
}

// ── Helpers ───────────────────────────────────────────────────────────────────

/**
 * Converts a `FiltersPayload` from the React Query cache into the local
 * `FilterFormState` shape used by the reducer.
 *
 * @param payload - Cached response from `GET /v1/profile/filters`.
 * @returns The equivalent local form state.
 */
function payloadToState(payload: FiltersPayload): FilterFormState {
  return {
    ageMin: payload.deck_filter_preferences.age_min,
    ageMax: payload.deck_filter_preferences.age_max,
    religions: payload.deck_filter_preferences.religions,
    sects: payload.deck_filter_preferences.sects,
    countries: payload.deck_filter_preferences.countries,
    districts: payload.deck_filter_preferences.districts,
    minEducationLevel: payload.deck_filter_preferences.min_education_level,
    maritalStatuses: payload.deck_filter_preferences.marital_statuses,
    professionalCategories:
      payload.deck_filter_preferences.professional_categories,
    inboundProfessionEnabled: payload.inbound_profession_filter_enabled,
  };
}

/**
 * Converts the local `FilterFormState` into the `FiltersPayload` shape
 * expected by `PATCH /v1/profile/filters`.
 *
 * When `inboundProfessionEnabled` is true, the selected professional
 * categories are mirrored into `inbound_profession_filter_values`.
 *
 * @param state - Current local form state.
 * @returns The serialised `FiltersPayload` for the mutation.
 */
function stateToPayload(state: FilterFormState): FiltersPayload {
  return {
    deck_filter_preferences: {
      age_min: state.ageMin,
      age_max: state.ageMax,
      religions: state.religions,
      sects: state.sects,
      countries: state.countries,
      districts: state.districts,
      min_education_level: state.minEducationLevel,
      marital_statuses: state.maritalStatuses,
      professional_categories: state.professionalCategories,
    },
    inbound_profession_filter_enabled: state.inboundProfessionEnabled,
    inbound_profession_filter_values: state.inboundProfessionEnabled
      ? state.professionalCategories
      : [],
  };
}

// ── Component ─────────────────────────────────────────────────────────────────

/**
 * FilterScreen — 7-section preference filter form.
 *
 * Presented as a full-screen modal from `MarriageStack`. Initialises form
 * state from the React Query cache for `['deck-filters']`. Applies changes
 * via `useUpdateDeckFiltersMutation` and closes on success.
 */
export function FilterScreen(): React.JSX.Element {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const styles = useMemo(() => createStyles(theme), [theme]);

  // ── Query + mutation ──────────────────────────────────────────────────────
  const { data: cachedFilters } = useDeckFiltersQuery();
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const mutation = useUpdateDeckFiltersMutation({
    onError: (code) =>
      setToastMessage(
        code === 'invalid_filter_value' || code === 'invalid_filter'
          ? t('filter.saveErrorInvalidValue')
          : t('filter.saveErrorGeneric'),
      ),
    onSuccess: () => navigation.goBack(),
  });

  // Seed reducer from cache. If the query was already resolved on first mount,
  // useReducer takes the cache-derived state immediately. If it was still
  // loading, the effect below dispatches INIT once — guarded by a ref so a
  // later refetch during editing can never overwrite in-flight user changes.
  const [formState, dispatch] = useReducer(
    filterReducer,
    cachedFilters !== undefined ? payloadToState(cachedFilters) : defaultState(),
  );
  const hasSeededRef = useRef(cachedFilters !== undefined);
  useEffect(() => {
    if (!hasSeededRef.current && cachedFilters !== undefined) {
      hasSeededRef.current = true;
      dispatch({ type: 'INIT', payload: payloadToState(cachedFilters) });
    }
  }, [cachedFilters]);

  // ── Derived values ────────────────────────────────────────────────────────
  const ageLabel = useMemo<string>(() => {
    if (
      formState.ageMin === AGE_MIN_DEFAULT &&
      formState.ageMax === AGE_MAX_DEFAULT
    ) {
      return t('filter.ageAll');
    }
    return `${formState.ageMin}–${formState.ageMax} ${t('filter.ageYears')}`;
  }, [formState.ageMin, formState.ageMax]);

  const selectedCountryIso = formState.countries[0];

  const countryOptions = useMemo(
    () => countries.map((c) => ({ value: c.iso2, label: c.name })),
    [],
  );

  const educationOptions = useMemo(
    () => options.educationLevel.map((e) => ({ value: e, label: e })),
    [],
  );

  const islamSelected = formState.religions.includes('Islam');

  // ── Handlers ─────────────────────────────────────────────────────────────
  const handleProfessionToggle = useCallback(
    (profession: string) => {
      if (
        !formState.professionalCategories.includes(profession) &&
        formState.professionalCategories.length >= MAX_PROFESSIONS
      ) {
        setToastMessage(t('filter.professionsCapToast'));
        return;
      }
      dispatch({ type: 'TOGGLE_PROFESSION', payload: profession });
    },
    [formState.professionalCategories],
  );

  const handleApply = useCallback(() => {
    mutation.mutate(stateToPayload(formState));
  }, [mutation, formState]);

  const handleReset = useCallback(() => {
    dispatch({ type: 'RESET' });
  }, []);

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <View style={styles.root} testID="filter-screen">
      {/* ── Modal header ── */}
      <View
        style={[styles.header, { paddingTop: insets.top + theme.spacing.md }]}
        testID="filter-screen-header"
      >
        <Pressable
          onPress={() => navigation.goBack()}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          accessibilityRole="button"
          accessibilityLabel={t('filter.close')}
          testID="filter-close-button"
        >
          <X size={22} color={theme.colors.text.primary} strokeWidth={1.8} />
        </Pressable>

        <Heading variant="heading.md">{t('filter.title')}</Heading>

        <Pressable
          onPress={handleReset}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          accessibilityRole="button"
          accessibilityLabel={t('filter.reset')}
          testID="filter-reset-button"
        >
          <Text variant="label.md" color="brand">
            {t('filter.reset')}
          </Text>
        </Pressable>
      </View>

      <Divider />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: insets.bottom + theme.spacing.huge },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {/* ── Section 1: Age ── */}
        <View style={styles.section} testID="filter-section-age">
          <Row justify="space-between" align="center">
            <Heading variant="heading.sm">{t('filter.sections.age')}</Heading>
            <Text variant="body.md" color="secondary">{ageLabel}</Text>
          </Row>
          <View style={styles.sliderWrapper}>
            <DualThumbSlider
              absoluteMin={AGE_MIN_DEFAULT}
              absoluteMax={AGE_MAX_DEFAULT}
              minValue={formState.ageMin}
              maxValue={formState.ageMax}
              onMinChange={(v) => dispatch({ type: 'SET_AGE_MIN', payload: v })}
              onMaxChange={(v) => dispatch({ type: 'SET_AGE_MAX', payload: v })}
              accessibilityLabelMin={t('filter.ageMinA11y')}
              accessibilityLabelMax={t('filter.ageMaxA11y')}
            />
          </View>
        </View>

        <Divider />

        {/* ── Section 2: Religion + Sect ── */}
        <View style={styles.section} testID="filter-section-religion">
          <Heading variant="heading.sm">{t('filter.sections.religion')}</Heading>
          <View style={styles.listItems}>
            {options.religion.map((religion) => (
              <ListRowSelectable
                key={religion}
                label={religion}
                selected={formState.religions.includes(religion)}
                onToggle={() =>
                  dispatch({ type: 'TOGGLE_RELIGION', payload: religion })
                }
                control="checkbox"
              />
            ))}
          </View>

          {/* Sect sub-list — visible only when Islam is selected */}
          {islamSelected && (
            <View style={styles.subSection} testID="filter-sect-sublist">
              <Text variant="label.sm" color="secondary">
                {t('filter.sections.sect')}
              </Text>
              <View style={styles.listItems}>
                {options.islamicSubsect.map((sect) => (
                  <ListRowSelectable
                    key={sect}
                    label={sect}
                    selected={formState.sects.includes(sect)}
                    onToggle={() =>
                      dispatch({ type: 'TOGGLE_SECT', payload: sect })
                    }
                    control="checkbox"
                  />
                ))}
              </View>
            </View>
          )}
        </View>

        <Divider />

        {/* ── Section 3: Country of residence ── */}
        <View style={styles.section} testID="filter-section-country">
          <Heading variant="heading.sm">{t('filter.sections.country')}</Heading>
          <View style={styles.listItems}>
            <Select
              options={countryOptions}
              value={selectedCountryIso}
              onChange={(iso) => dispatch({ type: 'SET_COUNTRY', payload: iso })}
              placeholder={t('filter.countryPlaceholder')}
              accessibilityLabel={t('filter.sections.country')}
            />
            {selectedCountryIso !== undefined && (
              <Pressable
                onPress={() =>
                  dispatch({ type: 'SET_COUNTRY', payload: undefined })
                }
                hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}
                testID="filter-country-clear"
              >
                <Text variant="label.sm" color="brand">
                  {t('filter.clearSelection')}
                </Text>
              </Pressable>
            )}
          </View>
        </View>

        <Divider />

        {/* ── Section 4: District in Kashmir ── */}
        <View style={styles.section} testID="filter-section-district">
          <Heading variant="heading.sm">{t('filter.sections.district')}</Heading>
          <View style={styles.listItems}>
            {options.kashmirDistricts.map((district) => (
              <ListRowSelectable
                key={district}
                label={district}
                selected={formState.districts.includes(district)}
                onToggle={() =>
                  dispatch({ type: 'TOGGLE_DISTRICT', payload: district })
                }
                control="checkbox"
              />
            ))}
          </View>
        </View>

        <Divider />

        {/* ── Section 5: Minimum education ── */}
        <View style={styles.section} testID="filter-section-education">
          <Heading variant="heading.sm">{t('filter.sections.education')}</Heading>
          <View style={styles.listItems}>
            <Select
              options={educationOptions}
              value={formState.minEducationLevel ?? undefined}
              onChange={(level) =>
                dispatch({ type: 'SET_MIN_EDUCATION', payload: level })
              }
              placeholder={t('filter.educationPlaceholder')}
              accessibilityLabel={t('filter.sections.education')}
            />
            {formState.minEducationLevel !== null && (
              <Pressable
                onPress={() =>
                  dispatch({ type: 'SET_MIN_EDUCATION', payload: undefined })
                }
                hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}
                testID="filter-education-clear"
              >
                <Text variant="label.sm" color="brand">
                  {t('filter.clearSelection')}
                </Text>
              </Pressable>
            )}
          </View>
        </View>

        <Divider />

        {/* ── Section 6: Marital status ── */}
        <View style={styles.section} testID="filter-section-marital">
          <Heading variant="heading.sm">{t('filter.sections.maritalStatus')}</Heading>
          <View style={styles.listItems}>
            {options.maritalStatus.map((status) => (
              <ListRowSelectable
                key={status}
                label={status}
                selected={formState.maritalStatuses.includes(status)}
                onToggle={() =>
                  dispatch({ type: 'TOGGLE_MARITAL_STATUS', payload: status })
                }
                control="checkbox"
              />
            ))}
          </View>
        </View>

        <Divider />

        {/* ── Section 7: Professional area ── */}
        <View style={styles.section} testID="filter-section-profession">
          <Row justify="space-between" align="center">
            <Heading variant="heading.sm">{t('filter.sections.profession')}</Heading>
            <Text variant="body.sm" color="tertiary">
              {`${formState.professionalCategories.length}/${MAX_PROFESSIONS}`}
            </Text>
          </Row>
          <View style={styles.listItems}>
            {options.professionalCategory.map((profession) => (
              <ListRowSelectable
                key={profession}
                label={profession}
                selected={formState.professionalCategories.includes(profession)}
                onToggle={() => handleProfessionToggle(profession)}
                control="checkbox"
              />
            ))}
          </View>
        </View>

        <Divider />

        {/* ── Inbound profession switch ── */}
        <View style={styles.switchRow} testID="filter-inbound-profession-row">
          <View style={styles.switchLabel}>
            <Text variant="body.md">
              {t('filter.onlyReceiveRequestsFromTheseProfessions')}
            </Text>
          </View>
          <Switch
            value={formState.inboundProfessionEnabled}
            onValueChange={(v) =>
              dispatch({ type: 'SET_INBOUND_PROFESSION_ENABLED', payload: v })
            }
            accessibilityLabel={t('filter.inboundSwitchA11y')}
          />
        </View>

        <Divider />

        {/* ── Apply button ── */}
        <View style={styles.applyContainer}>
          <Button
            variant="primary"
            size="lg"
            label={t('filter.apply')}
            onPress={handleApply}
            loading={mutation.isPending}
            disabled={mutation.isPending}
            testID="filter-apply-button"
          />
        </View>
      </ScrollView>

      {/* ── Toast (absolute over all content) ── */}
      <Toast
        visible={toastMessage !== null}
        message={toastMessage ?? ''}
        tone="default"
        duration={3000}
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
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingBottom: theme.spacing.md,
      paddingHorizontal: theme.spacing.lg,
    },
    scroll: {
      flex: 1,
    },
    scrollContent: {
      // paddingBottom set inline to include runtime insets.bottom.
    },
    section: {
      paddingHorizontal: theme.spacing.lg,
      paddingTop: theme.spacing.xl,
      paddingBottom: theme.spacing.md,
    },
    sliderWrapper: {
      marginTop: theme.spacing.sm,
    },
    listItems: {
      marginTop: theme.spacing.sm,
    },
    subSection: {
      marginTop: theme.spacing.md,
    },
    switchRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: theme.spacing.lg,
      paddingVertical: theme.spacing.lg,
    },
    switchLabel: {
      flex: 1,
      marginRight: theme.spacing.md,
    },
    applyContainer: {
      paddingHorizontal: theme.spacing.lg,
      paddingTop: theme.spacing.xl,
    },
  });
}
