/**
 * Tests for `src/features/filter/screens/FilterScreen.tsx` (story 17.F5.4).
 *
 * Acceptance criteria covered:
 *
 * (a) Each section renders with defaults from an empty cache (all sections visible,
 *     no items selected, age shows "Any age", slug labels for each section present).
 * (b) Selecting religion items updates local state (item becomes selected).
 * (c) Islam selection reveals the sect sub-list; deselection hides it.
 * (d) Selecting a marital status updates local state.
 * (e) Selecting a district updates local state.
 * (f) Cap-3 toast fires on the 4th profession tap.
 * (g) Apply tapping fires the mutation with the correct payload.
 * (h) Reset resets all local state back to defaults.
 * (i) Inbound switch toggles inboundProfessionEnabled in payload sent on Apply.
 * (j) Close button calls navigation.goBack().
 */

import React from 'react';
import {
  render,
  screen,
  fireEvent,
  waitFor,
} from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ThemeProvider } from '@/theme';

// ── Mock dependencies ─────────────────────────────────────────────────────────

// Navigation mock — FilterScreen calls useNavigation for goBack.
const mockGoBack = jest.fn();
const mockNavigate = jest.fn();

jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ goBack: mockGoBack, navigate: mockNavigate }),
}));

// Safe-area mock.
jest.mock('react-native-safe-area-context', () => {
  const Rct = require('react') as typeof import('react');
  const INSETS = { top: 0, right: 0, bottom: 0, left: 0 };
  const ctx = Rct.createContext(INSETS);
  return {
    SafeAreaProvider: function (props: any) {
      return Rct.createElement(ctx.Provider, { value: INSETS }, props.children);
    },
    useSafeAreaInsets: () => INSETS,
    SafeAreaInsetsContext: ctx,
  };
});

// Filter API mocks — capture mutation fn for assertions.
const mockMutate = jest.fn();
let mockFiltersData: any = undefined;
let mockMutationError: string | null = null;

jest.mock('@/features/filter/api', () => ({
  useDeckFiltersQuery: () => ({ data: mockFiltersData }),
  useUpdateDeckFiltersMutation: (opts: any) => ({
    mutate: (payload: any) => {
      mockMutate(payload);
      if (mockMutationError) {
        opts?.onError?.(mockMutationError);
      } else {
        opts?.onSuccess?.();
      }
    },
    isPending: false,
  }),
  DECK_FILTERS_QUERY_KEY: ['deck-filters'],
}));

// ── Import under test (after mocks) ──────────────────────────────────────────

import { FilterScreen } from '@/features/filter/screens/FilterScreen';
import { t } from '@/labels';

// ── Helpers ───────────────────────────────────────────────────────────────────

function renderScreen() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: 0 }, mutations: { retry: 0 } },
  });
  return render(
    <QueryClientProvider client={client}>
      <ThemeProvider>
        <FilterScreen />
      </ThemeProvider>
    </QueryClientProvider>,
  );
}

// ── Setup ─────────────────────────────────────────────────────────────────────

beforeEach(() => {
  jest.clearAllMocks();
  mockFiltersData = undefined;
  mockMutationError = null;
});

// ── (a) Default state renders all sections ────────────────────────────────────

describe('FilterScreen — default state (empty cache)', () => {
  it('renders the screen with the filter title', () => {
    renderScreen();
    expect(screen.getByTestId('filter-screen')).toBeTruthy();
    expect(screen.getByText(t('filter.title'))).toBeTruthy();
  });

  it('renders the age section with "Any age" label', () => {
    renderScreen();
    expect(screen.getByTestId('filter-section-age')).toBeTruthy();
    expect(screen.getByText(t('filter.sections.age'))).toBeTruthy();
    expect(screen.getByText(t('filter.ageAll'))).toBeTruthy();
  });

  it('renders the dual-thumb slider for age', () => {
    renderScreen();
    expect(screen.getByTestId('dual-thumb-slider')).toBeTruthy();
    expect(screen.getByTestId('dual-thumb-slider-min')).toBeTruthy();
    expect(screen.getByTestId('dual-thumb-slider-max')).toBeTruthy();
  });

  it('renders the religion section with all religion options unchecked', () => {
    renderScreen();
    expect(screen.getByTestId('filter-section-religion')).toBeTruthy();
    expect(screen.getByText(t('filter.sections.religion'))).toBeTruthy();
    // All options should be rendered.
    expect(screen.getByText('Islam')).toBeTruthy();
    expect(screen.getByText('Christianity')).toBeTruthy();
  });

  it('does NOT render the sect sub-list when no religion is selected', () => {
    renderScreen();
    expect(screen.queryByTestId('filter-sect-sublist')).toBeNull();
  });

  it('renders the country section', () => {
    renderScreen();
    expect(screen.getByTestId('filter-section-country')).toBeTruthy();
    expect(screen.getByText(t('filter.sections.country'))).toBeTruthy();
  });

  it('renders the district section with Kashmir districts', () => {
    renderScreen();
    expect(screen.getByTestId('filter-section-district')).toBeTruthy();
    expect(screen.getByText('Srinagar')).toBeTruthy();
    expect(screen.getByText('Baramulla')).toBeTruthy();
  });

  it('renders the education section', () => {
    renderScreen();
    expect(screen.getByTestId('filter-section-education')).toBeTruthy();
    expect(screen.getByText(t('filter.sections.education'))).toBeTruthy();
  });

  it('renders the marital status section', () => {
    renderScreen();
    expect(screen.getByTestId('filter-section-marital')).toBeTruthy();
    expect(screen.getByText('Never Married')).toBeTruthy();
    expect(screen.getByText('Divorced')).toBeTruthy();
    expect(screen.getByText('Widowed')).toBeTruthy();
  });

  it('renders the profession section', () => {
    renderScreen();
    expect(screen.getByTestId('filter-section-profession')).toBeTruthy();
    expect(screen.getByText(t('filter.sections.profession'))).toBeTruthy();
  });

  it('renders the inbound-profession switch row', () => {
    renderScreen();
    expect(screen.getByTestId('filter-inbound-profession-row')).toBeTruthy();
    expect(
      screen.getByText(t('filter.onlyReceiveRequestsFromTheseProfessions')),
    ).toBeTruthy();
  });

  it('renders the Apply button', () => {
    renderScreen();
    expect(screen.getByTestId('filter-apply-button')).toBeTruthy();
  });

  it('renders the Reset button', () => {
    renderScreen();
    expect(screen.getByTestId('filter-reset-button')).toBeTruthy();
  });

  it('renders the Close button', () => {
    renderScreen();
    expect(screen.getByTestId('filter-close-button')).toBeTruthy();
  });
});

// ── (b) Selecting religion items updates local state ──────────────────────────

describe('FilterScreen — religion selection', () => {
  it('tapping Islam marks it as selected', () => {
    renderScreen();
    const islamRow = screen.getByText('Islam');
    fireEvent.press(islamRow);
    // After pressing Islam, the sect sub-list should appear.
    expect(screen.getByTestId('filter-sect-sublist')).toBeTruthy();
  });
});

// ── (c) Islam selection reveals sect sub-list ─────────────────────────────────

describe('FilterScreen — sect sub-list visibility', () => {
  it('appears when Islam is selected and disappears when deselected', () => {
    renderScreen();
    const islamRow = screen.getByText('Islam');

    // No sub-list yet.
    expect(screen.queryByTestId('filter-sect-sublist')).toBeNull();

    // Select Islam.
    fireEvent.press(islamRow);
    expect(screen.getByTestId('filter-sect-sublist')).toBeTruthy();
    expect(screen.getByText('Sunni')).toBeTruthy();

    // Deselect Islam.
    fireEvent.press(islamRow);
    expect(screen.queryByTestId('filter-sect-sublist')).toBeNull();
  });
});

// ── (d) Selecting a marital status updates local state ────────────────────────

describe('FilterScreen — marital status selection', () => {
  it('tapping "Divorced" renders it as selected (can be verified by Apply payload)', async () => {
    renderScreen();
    fireEvent.press(screen.getByText('Divorced'));
    // Apply to observe the payload.
    fireEvent.press(screen.getByTestId('filter-apply-button'));
    await waitFor(() => {
      expect(mockMutate).toHaveBeenCalledWith(
        expect.objectContaining({
          deck_filter_preferences: expect.objectContaining({
            marital_statuses: expect.arrayContaining(['Divorced']),
          }),
        }),
      );
    });
  });
});

// ── (e) Selecting a district updates local state ──────────────────────────────

describe('FilterScreen — district selection', () => {
  it('tapping "Srinagar" includes it in the Apply payload', async () => {
    renderScreen();
    fireEvent.press(screen.getByText('Srinagar'));
    fireEvent.press(screen.getByTestId('filter-apply-button'));
    await waitFor(() => {
      expect(mockMutate).toHaveBeenCalledWith(
        expect.objectContaining({
          deck_filter_preferences: expect.objectContaining({
            districts: expect.arrayContaining(['Srinagar']),
          }),
        }),
      );
    });
  });
});

// ── (f) Cap-3 toast fires on the 4th profession tap ──────────────────────────

describe('FilterScreen — profession cap', () => {
  it('shows the cap toast after selecting 3 professions and trying a 4th', async () => {
    renderScreen();

    const professions = [
      'Healthcare',
      'Engineering',
      'Information Technology',
      'Finance',
    ];

    // Select the first 3 — should work without toast.
    for (let i = 0; i < 3; i++) {
      const prof = professions[i];
      if (prof !== undefined) {
        fireEvent.press(screen.getByText(prof));
      }
    }

    // The toast should NOT be visible yet.
    expect(screen.queryByText(t('filter.professionsCapToast'))).toBeNull();

    // Tap the 4th profession.
    const fourthProf = professions[3];
    if (fourthProf !== undefined) {
      fireEvent.press(screen.getByText(fourthProf));
    }

    // Toast should appear.
    await waitFor(() => {
      expect(screen.getByText(t('filter.professionsCapToast'))).toBeTruthy();
    });
  });
});

// ── (g) Apply fires mutation with correct payload ─────────────────────────────

describe('FilterScreen — Apply', () => {
  it('tapping Apply fires the mutation with defaults from empty cache', async () => {
    renderScreen();
    fireEvent.press(screen.getByTestId('filter-apply-button'));
    await waitFor(() => {
      expect(mockMutate).toHaveBeenCalledWith({
        deck_filter_preferences: {
          age_min: 23,
          age_max: 65,
          religions: [],
          sects: [],
          countries: [],
          districts: [],
          min_education_level: null,
          marital_statuses: [],
          professional_categories: [],
        },
        inbound_profession_filter_enabled: false,
        inbound_profession_filter_values: [],
      });
    });
  });

  it('calls navigation.goBack() on successful Apply', async () => {
    renderScreen();
    fireEvent.press(screen.getByTestId('filter-apply-button'));
    await waitFor(() => {
      expect(mockGoBack).toHaveBeenCalledTimes(1);
    });
  });

  it('Apply payload includes selected marital status and district', async () => {
    renderScreen();
    fireEvent.press(screen.getByText('Widowed'));
    fireEvent.press(screen.getByText('Kupwara'));
    fireEvent.press(screen.getByTestId('filter-apply-button'));
    await waitFor(() => {
      expect(mockMutate).toHaveBeenCalledWith(
        expect.objectContaining({
          deck_filter_preferences: expect.objectContaining({
            marital_statuses: ['Widowed'],
            districts: ['Kupwara'],
          }),
        }),
      );
    });
  });
});

// ── (h) Reset resets all local state ─────────────────────────────────────────

describe('FilterScreen — Reset', () => {
  it('tapping Reset after selecting a district clears the district selection', async () => {
    renderScreen();
    // Select Srinagar.
    fireEvent.press(screen.getByText('Srinagar'));
    // Reset.
    fireEvent.press(screen.getByTestId('filter-reset-button'));
    // Apply and verify no district selected.
    fireEvent.press(screen.getByTestId('filter-apply-button'));
    await waitFor(() => {
      expect(mockMutate).toHaveBeenCalledWith(
        expect.objectContaining({
          deck_filter_preferences: expect.objectContaining({
            districts: [],
          }),
        }),
      );
    });
  });

  it('Reset hides the sect sub-list when Islam was previously selected', () => {
    renderScreen();
    // Select Islam.
    fireEvent.press(screen.getByText('Islam'));
    expect(screen.getByTestId('filter-sect-sublist')).toBeTruthy();
    // Reset.
    fireEvent.press(screen.getByTestId('filter-reset-button'));
    expect(screen.queryByTestId('filter-sect-sublist')).toBeNull();
  });
});

// ── (i) Inbound profession switch sets the correct payload fields ─────────────

describe('FilterScreen — inbound profession switch', () => {
  it('when switch is ON, Apply sends inbound_profession_filter_enabled=true and mirrored values', async () => {
    renderScreen();
    // Select one profession.
    fireEvent.press(screen.getByText('Engineering'));
    // Toggle the switch ON.
    const switchEl = screen.getByTestId('filter-inbound-profession-row');
    // The Switch component is inside the inbound-profession-row View.
    // Find the actual Switch element inside the row.
    const rnswitches = switchEl.findAllByType(require('react-native').Switch);
    // If we can't find via type due to wrapping, fire change via the testID's Switch value.
    // Alternatively, use the accessible element:
    const firstSwitch = rnswitches[0];
    if (firstSwitch !== undefined) {
      fireEvent(firstSwitch, 'valueChange', true);
    }
    fireEvent.press(screen.getByTestId('filter-apply-button'));
    await waitFor(() => {
      expect(mockMutate).toHaveBeenCalledWith(
        expect.objectContaining({
          inbound_profession_filter_enabled: true,
          inbound_profession_filter_values: ['Engineering'],
        }),
      );
    });
  });

  it('when switch is OFF (default), Apply sends inbound_profession_filter_enabled=false', async () => {
    renderScreen();
    fireEvent.press(screen.getByTestId('filter-apply-button'));
    await waitFor(() => {
      expect(mockMutate).toHaveBeenCalledWith(
        expect.objectContaining({
          inbound_profession_filter_enabled: false,
          inbound_profession_filter_values: [],
        }),
      );
    });
  });
});

// ── (j) Close button calls navigation.goBack() ─────────────────────────────────

describe('FilterScreen — Close', () => {
  it('tapping the close button calls navigation.goBack()', () => {
    renderScreen();
    fireEvent.press(screen.getByTestId('filter-close-button'));
    expect(mockGoBack).toHaveBeenCalledTimes(1);
  });
});

// ── (k) Seeds from cached filters ────────────────────────────────────────────

describe('FilterScreen — cache seeding', () => {
  it('initialises form state from the cached FiltersPayload', async () => {
    mockFiltersData = {
      deck_filter_preferences: {
        age_min: 25,
        age_max: 40,
        religions: ['Islam'],
        sects: ['Sunni'],
        countries: ['GB'],
        districts: ['Srinagar'],
        min_education_level: 'Graduate And Above',
        marital_statuses: ['Divorced'],
        professional_categories: ['Engineering'],
      },
      inbound_profession_filter_enabled: true,
      inbound_profession_filter_values: ['Engineering'],
    };

    renderScreen();
    // Islam was pre-selected → sect sub-list should be visible.
    expect(screen.getByTestId('filter-sect-sublist')).toBeTruthy();
    // Apply and verify the payload preserves the seed.
    fireEvent.press(screen.getByTestId('filter-apply-button'));
    await waitFor(() => {
      expect(mockMutate).toHaveBeenCalledWith(
        expect.objectContaining({
          deck_filter_preferences: expect.objectContaining({
            age_min: 25,
            age_max: 40,
            religions: ['Islam'],
            marital_statuses: ['Divorced'],
            professional_categories: ['Engineering'],
          }),
          inbound_profession_filter_enabled: true,
          inbound_profession_filter_values: ['Engineering'],
        }),
      );
    });
  });

  it('seeds the form when the query resolves AFTER first render', async () => {
    // First render: cache is undefined → form boots to defaults.
    mockFiltersData = undefined;
    const { rerender } = renderScreen();
    expect(screen.queryByTestId('filter-sect-sublist')).toBeNull();

    // Query resolves with saved filters → the useEffect re-seeds the reducer.
    mockFiltersData = {
      deck_filter_preferences: {
        age_min: 23,
        age_max: 65,
        religions: ['Islam'],
        sects: [],
        countries: [],
        districts: [],
        min_education_level: null,
        marital_statuses: [],
        professional_categories: [],
      },
      inbound_profession_filter_enabled: false,
      inbound_profession_filter_values: [],
    };
    const client = new QueryClient({
      defaultOptions: { queries: { retry: 0 }, mutations: { retry: 0 } },
    });
    rerender(
      <QueryClientProvider client={client}>
        <ThemeProvider>
          <FilterScreen />
        </ThemeProvider>
      </QueryClientProvider>,
    );
    await waitFor(() => {
      expect(screen.getByTestId('filter-sect-sublist')).toBeTruthy();
    });
  });

  it('does NOT overwrite in-flight user edits when the cache refetches', async () => {
    // Start with cached filters: Christianity selected.
    mockFiltersData = {
      deck_filter_preferences: {
        age_min: 23,
        age_max: 65,
        religions: ['Christianity'],
        sects: [],
        countries: [],
        districts: [],
        min_education_level: null,
        marital_statuses: [],
        professional_categories: [],
      },
      inbound_profession_filter_enabled: false,
      inbound_profession_filter_values: [],
    };
    const { rerender } = renderScreen();

    // User edits: toggle Christianity off, toggle Islam on.
    fireEvent.press(screen.getByText('Christianity'));
    fireEvent.press(screen.getByText('Islam'));
    expect(screen.getByTestId('filter-sect-sublist')).toBeTruthy();

    // Simulate a background refetch that returns a DIFFERENT payload. The
    // hasSeededRef guard must prevent the useEffect from overwriting the
    // user's in-flight state.
    mockFiltersData = {
      deck_filter_preferences: {
        age_min: 23,
        age_max: 65,
        religions: ['Hinduism'],
        sects: [],
        countries: [],
        districts: [],
        min_education_level: null,
        marital_statuses: [],
        professional_categories: [],
      },
      inbound_profession_filter_enabled: false,
      inbound_profession_filter_values: [],
    };
    const client = new QueryClient({
      defaultOptions: { queries: { retry: 0 }, mutations: { retry: 0 } },
    });
    rerender(
      <QueryClientProvider client={client}>
        <ThemeProvider>
          <FilterScreen />
        </ThemeProvider>
      </QueryClientProvider>,
    );

    // Islam must still be selected (user's edit survived the refetch).
    expect(screen.getByTestId('filter-sect-sublist')).toBeTruthy();
  });
});

// ── (k) Error toast localisation ──────────────────────────────────────────────

describe('FilterScreen — save error toast', () => {
  it('shows a localised toast on invalid_filter_value (not the raw backend code)', async () => {
    mockMutationError = 'invalid_filter_value';
    renderScreen();

    fireEvent.press(screen.getByTestId('filter-apply-button'));
    await waitFor(() => {
      expect(screen.getByText(t('filter.saveErrorInvalidValue'))).toBeTruthy();
    });
    // Raw code must NOT be shown.
    expect(screen.queryByText('invalid_filter_value')).toBeNull();
    // Navigation.goBack must NOT have fired on error.
    expect(mockGoBack).not.toHaveBeenCalled();
  });

  it('shows the generic toast on any other backend error code', async () => {
    mockMutationError = 'UNKNOWN';
    renderScreen();

    fireEvent.press(screen.getByTestId('filter-apply-button'));
    await waitFor(() => {
      expect(screen.getByText(t('filter.saveErrorGeneric'))).toBeTruthy();
    });
  });
});
