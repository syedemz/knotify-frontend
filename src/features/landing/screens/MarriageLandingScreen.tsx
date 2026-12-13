/**
 * MarriageLandingScreen — Marriage-tab deck of condensed candidate cards.
 *
 * Phase-13 refactor: replaces the single Aisha full-profile view with a
 * swipeable deck backed by `DECK_FIXTURES`. Each card is rendered by
 * `DeckCard` (condensed: CandidateHero + 4 sections). Users advance through
 * the deck via the four `CollapsingActionBar` buttons.
 *
 * **Deck navigation (story 13.3 AC3):**
 * - Dislike (X) → advance index, no snackbar.
 * - Like (✓) → advance index + Snackbar "Friend request sent" (mock theatre
 *   only — no FriendshipProvider write; real request-create ships in phase 15).
 * - Undo (↺) → decrement index (bounded at 0).
 * - Star (⭐) → Snackbar "Available in a later phase".
 *
 * **Card-transition animation (post-story-13.5 polish):**
 * Dislike / Like / Undo run a three-phase Reanimated sequence on the deck
 * card so index changes are cinematic rather than instantaneous. Total
 * duration ≈ 1.75 s (250 ms pinch + 750 ms exit + 750 ms enter) with
 * `Easing.inOut(cubic)` on both slides so the visible motion stays evenly
 * paced end-to-end:
 * 1. **Pinch** — the outgoing card scales down to 0.86, easing out to a
 *    settled "receded" state (screenshot press beat).
 * 2. **Exit** — the outgoing card translates off-screen (up for Dislike/Like,
 *    down for Undo) while fading to zero opacity.
 * 3. **Enter** — the incoming card slides in from the opposite direction
 *    (from 65 % of the screen below for Dislike/Like, from above for Undo),
 *    scaling back up to 1 and fading in.
 * The index swap happens at the end of the exit phase via `runOnJS` so the
 * new card is offscreen when it mounts and never flashes into view at the
 * old card's position. A ref guards against overlapping presses.
 *
 * **Auto-fetch next page (story 17.F6.1):** when `currentDeckIndex` nears the
 * end of the loaded pool (`currentDeckIndex >= deck.length - NEAR_END_THRESHOLD`)
 * AND `hasNextPage` AND `!isFetchingNextPage`, the screen automatically calls
 * `fetchNextPage()`. While the fetch is in-flight, `DeckRefreshingAnimation`
 * (three-dot pulse, story 17.F6.2) is rendered in the card slot. The
 * "come back later" / `deckExhausted` empty-state has been removed — the
 * endless-loop cursor-advance backend means a new page is always available.
 *
 * **Deck-advance resets (AC5 + S4):** a `useEffect` on `currentDeckIndex`
 * resets `tabBarHidden.value` to 0 AND scrolls to the top, so both
 * the tab bar and the action bar spring back into view on every new card.
 * The reset happens between the exit and enter phases of the animation, so
 * the outer scroll snap is invisible (the card is offscreen at that moment).
 *
 * **HeaderBar unread-dot (story 17.F2.5):** driven by real `useNotificationsQuery`
 * data inside `HeaderBar`. The dummy-profile coupling has been removed.
 *
 * **Scroll-driven tab-bar collapse:** preserved from phase 12 — the
 * `useAnimatedScrollHandler` with 8 px delta threshold is unchanged.
 *
 * @module features/landing/screens/MarriageLandingScreen
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Dimensions, ScrollView, View } from 'react-native';
import Animated, {
  Easing,
  runOnJS,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { useQueryClient } from '@tanstack/react-query';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { MarriageStackParamList } from '@/navigation/types';

import { EmptyState, LoadingState, Snackbar, Button } from '@/components';
import { t } from '@/labels';
import { useBookmarks } from '@/state/bookmarks/BookmarksProvider';
import {
  INCOMING_REQUESTS_QUERY_KEY,
  OUTGOING_REQUESTS_QUERY_KEY,
  useSendFriendRequestMutation,
} from '@/features/friendRequests/api';
import { useFriendRequestPreflight } from '@/features/friendRequests/useFriendRequestPreflight';
import { FRIENDS_QUERY_KEY } from '@/features/friends/api';
import { useDeckQuery } from '@/features/landing/hooks/useDeckQuery';
import type { DeckProfile } from '@/types/api/DeckProfile';
import type { DummyDeckProfile } from '@/types/DummyDeckProfile';

import { HeaderBar } from '../components/HeaderBar';
import { DeckCard } from '../components/DeckCard';
import { CollapsingActionBar } from '../components/CollapsingActionBar';
import { SendRequestModal } from '../components/SendRequestModal';
import { DeckRefreshingAnimation } from '../components/DeckRefreshingAnimation';
import { tabBarHidden } from '@/state/ui/tabBarHidden';

// ── Constants ─────────────────────────────────────────────────────────────────

/** Minimum scroll delta (px) before the tab bar starts collapsing. */
const SCROLL_DELTA_THRESHOLD = 8;

/**
 * How many cards from the end of the loaded pool to begin pre-fetching the
 * next page.  Set to 2 so the transition into the loading state is rare in
 * practice (the new page will usually resolve before the user reaches the
 * last card).
 */
const NEAR_END_THRESHOLD = 2;

/** Screen height — used to translate a deck card fully off-screen during exit. */
const SCREEN_HEIGHT = Dimensions.get('window').height;

/**
 * Distance (as a fraction of screen height) that the incoming card starts
 * off-screen before it slides into position. Larger fraction = more dramatic
 * slide-in that takes longer to travel and reinforces the cinematic feel.
 */
const ENTER_OFFSET_FRACTION = 0.65;

/**
 * Card-transition animation timings (ms). Total ≈ 1.75 s.
 * Tuned for a deliberate, cinematic feel — long enough that the fade + scale
 * are perceptibly gradual and the visible motion reads as a full "one second"
 * of slide, not a quick snap.
 */
const PINCH_DURATION_MS = 250;
const EXIT_DURATION_MS = 750;
const ENTER_DURATION_MS = 750;

/**
 * Scale value the outgoing card shrinks to during the pinch beat, and the
 * incoming card starts at before growing back to 1. Deeper (smaller) than
 * a screenshot pinch — reinforces the "pushed into the distance" feel.
 */
const PINCH_SCALE = 0.86;

/**
 * Easing curves for the three phases.
 *
 * Slides use `inOut` (smooth acceleration in the first half, symmetric
 * deceleration in the second) so the motion feels continuous and paced
 * throughout — a straight `Easing.in` on exit would compress most of the
 * visible motion into the last third, making the whole slide feel much
 * shorter than the actual duration.
 */
const PINCH_EASING = Easing.out(Easing.quad);
const EXIT_EASING = Easing.inOut(Easing.cubic);
const ENTER_EASING = Easing.inOut(Easing.cubic);

// ── Backend → UI adapter ──────────────────────────────────────────────────────

/**
 * Adapts a backend `DeckProfile` (16 columns from `deck_view`) to the
 * UI-side `DummyDeckProfile` shape expected by `DeckCard`, `addBookmark`,
 * etc. Frontend-extension fields (photos, faceSelfieUri, education /
 * employment blocks, `__dummy_display_only`) are filled with safe defaults
 * so dependent sections hide gracefully until the backend extends
 * `deck_view`.
 *
 * **Fixture-friendly**: when the input happens to already carry the
 * extension fields (e.g. a `DummyDeckProfile` passed through the real
 * code path in tests), those are preserved via the `b.* ?? default`
 * pattern. Real backend responses have them undefined → defaults kick in.
 */
function toUiDeck(backend: DeckProfile): DummyDeckProfile {
  // Spread the input first so any extra fields the caller carries (test
  // fixtures include relation / religious_level / subsect / siblings /
  // created_at / updated_at — fields declared on neighbouring types but not
  // DummyDeckProfile) ride through untouched. Then overwrite with the
  // backend-mandatory fields + extension defaults. Real backend responses
  // have only the 14 backend fields; the spread picks those up and the
  // `?? default` clauses fill the extensions.
  const b = backend as unknown as DummyDeckProfile & Record<string, unknown>;
  return {
    ...b,
    user_id: backend.user_id,
    first_name: backend.first_name,
    last_name: backend.last_name,
    sex: backend.sex,
    age: backend.age,
    // TODO(18.F2.3): carry backend.display_photo to UserPhoto instead of these dummy fields.
    chosen_profile_avatar: b.chosen_profile_avatar ?? null,
    photo_url: b.photo_url ?? '',
    current_residence_city: backend.current_residence_city,
    current_residence_country: backend.current_residence_country,
    resident_country_code: backend.resident_country_code,
    religion: backend.religion,
    job_title: backend.job_title,
    username: backend.username,
    profile_complete_verified: backend.profile_complete_verified,
    marital_status: backend.marital_status,
    marriage_time: backend.marriage_time,
    // Frontend-extension fields — not served by deck_view yet. ?? defaults
    // kick in only when the spread didn't provide a value (real backend).
    photos: b.photos ?? [],
    faceSelfieUri: b.faceSelfieUri ?? null,
    has_children: b.has_children ?? null,
    meet_time: b.meet_time ?? null,
    professional_category: b.professional_category ?? null,
    employer_name: b.employer_name ?? null,
    employment_type: b.employment_type ?? null,
    office_address: b.office_address ?? null,
    salary_range: b.salary_range ?? null,
    highest_degree: b.highest_degree ?? null,
    education_level: b.education_level ?? null,
    college_name: b.college_name ?? null,
    graduation_year: b.graduation_year ?? null,
    higher_secondary: b.higher_secondary ?? null,
    higher_secondary_passing_year: b.higher_secondary_passing_year ?? null,
    high_school: b.high_school ?? null,
    high_school_passing_year: b.high_school_passing_year ?? null,
    __dummy_display_only: b.__dummy_display_only ?? {
      is_active_today: false,
      membership_tier: null,
      has_unread_notifications: false,
    },
  };
}

// ── Component ─────────────────────────────────────────────────────────────────

/**
 * Marriage-tab landing screen — deck of condensed candidate cards.
 */
export function MarriageLandingScreen(): React.ReactElement {
  // ── Navigation — used by the filtered-out empty state CTA ───────────────────
  const navigation =
    useNavigation<NativeStackNavigationProp<MarriageStackParamList>>();

  // ── Bookmarks state ─────────────────────────────────────────────────────────
  const { addBookmark, removeBookmark, isBookmarked } = useBookmarks();

  // ── Friend request mutation + preflight ─────────────────────────────────────
  const sendRequestMutation = useSendFriendRequestMutation();
  const preflight = useFriendRequestPreflight();
  const queryClient = useQueryClient();

  // Keep the friends + incoming/outgoing-requests caches fresh on screen
  // focus so the preflight check never fires against stale data. Without
  // this, a user who leaves and returns to the deck could still see a
  // preflight PASS for someone who accepted their request in the meantime
  // (and is now a friend) or who sent them a request while they were
  // elsewhere in the app — either of which would then be rejected by the
  // backend (409 `already_friends` or `reverse_pending`).
  useFocusEffect(
    useCallback(() => {
      void queryClient.invalidateQueries({ queryKey: FRIENDS_QUERY_KEY });
      void queryClient.invalidateQueries({ queryKey: INCOMING_REQUESTS_QUERY_KEY });
      void queryClient.invalidateQueries({ queryKey: OUTGOING_REQUESTS_QUERY_KEY });
    }, [queryClient]),
  );

  // ── Deck data (real backend GET /match/deck, cursor-paginated) ──────────────
  const deckQuery = useDeckQuery();
  const { fetchNextPage, hasNextPage, isFetchingNextPage } = deckQuery;
  const deck: DummyDeckProfile[] = React.useMemo(
    () => (deckQuery.data?.pages.flatMap((p) => p.results) ?? []).map(toUiDeck),
    [deckQuery.data],
  );

  // ── Deck index state ────────────────────────────────────────────────────────
  const [currentDeckIndex, setCurrentDeckIndex] = useState(0);

  // ── Local snackbar state ───────────────────────────────────────────────────
  const [snackbarMsg, setSnackbarMsg] = useState<string | null>(null);

  // ── Send-request modal state ───────────────────────────────────────────────
  // Like now opens a two-step confirmation modal instead of advancing directly.
  // The modal's `onConfirmed` callback is what actually triggers the deck
  // slide-out animation + snackbar; No at any step just dismisses.
  const [requestModalVisible, setRequestModalVisible] = useState(false);

  // ── Scroll ref for position reset on card advance ──────────────────────────
  const scrollRef = useRef<ScrollView>(null);

  // ── Animated scroll handler for tab-bar collapse (phase 12, unchanged) ─────
  const previousScrollY = useSharedValue(0);

  const scrollHandler = useAnimatedScrollHandler({
    onScroll: (event) => {
      'worklet';
      const currentY = event.contentOffset.y;
      const delta = currentY - previousScrollY.value;

      if (delta > SCROLL_DELTA_THRESHOLD) {
        // Scrolling down — hide the tab bar.
        tabBarHidden.value = withTiming(1, { duration: 220 });
      } else if (delta < -SCROLL_DELTA_THRESHOLD) {
        // Scrolling up — show the tab bar.
        tabBarHidden.value = withTiming(0, { duration: 220 });
      }

      previousScrollY.value = currentY;
    },
  });

  // ── Card-transition animation shared values ────────────────────────────────
  const cardScale = useSharedValue(1);
  const cardTranslateY = useSharedValue(0);
  const cardOpacity = useSharedValue(1);
  const isAnimatingRef = useRef(false);

  const cardAnimatedStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: cardTranslateY.value },
      { scale: cardScale.value },
    ],
    opacity: cardOpacity.value,
  }));

  // ── Deck-advance resets (AC5 + S4) ─────────────────────────────────────────
  // Runs whenever the index actually changes (i.e. between the exit and enter
  // phases of the animation). At that moment the card is offscreen, so the
  // scroll snap and tab-bar reset are invisible.
  useEffect(() => {
    scrollRef.current?.scrollTo({ y: 0, animated: false });
    tabBarHidden.value = withTiming(0, { duration: 220 });
  }, [currentDeckIndex]);

  // ── Card-transition helpers ────────────────────────────────────────────────

  /**
   * Runs the three-phase pinch → exit → enter animation on the deck card and
   * swaps `currentDeckIndex` by `delta` at the moment the card is offscreen.
   *
   * Guarded by `isAnimatingRef` so rapid taps queue at most one transition.
   * Direction:
   * - `delta = +1` (Dislike / Like): exit UP, enter from BELOW.
   * - `delta = -1` (Undo):           exit DOWN, enter from ABOVE.
   */
  const animateDeckTransition = useCallback(
    (delta: 1 | -1) => {
      if (isAnimatingRef.current) return;
      // Undo at index 0 is a no-op — do not animate, do not decrement.
      if (delta === -1 && currentDeckIndex === 0) return;

      isAnimatingRef.current = true;

      const exitTranslate = delta > 0 ? -SCREEN_HEIGHT : SCREEN_HEIGHT;
      const enterStart =
        delta > 0
          ? SCREEN_HEIGHT * ENTER_OFFSET_FRACTION
          : -SCREEN_HEIGHT * ENTER_OFFSET_FRACTION;

      const commitSwap = () => {
        setCurrentDeckIndex((prev) => prev + delta);
      };
      const unlock = () => {
        isAnimatingRef.current = false;
      };

      // Scale: hold 1 → pinch to PINCH_SCALE (screenshot press beat) → hold
      // small during exit → jump to PINCH_SCALE for the incoming card → grow
      // back to 1 with a decelerating ease (settles into position).
      cardScale.value = withSequence(
        withTiming(PINCH_SCALE, { duration: PINCH_DURATION_MS, easing: PINCH_EASING }),
        withTiming(PINCH_SCALE, { duration: EXIT_DURATION_MS }),
        withTiming(PINCH_SCALE, { duration: 0 }),
        withTiming(1, { duration: ENTER_DURATION_MS, easing: ENTER_EASING }),
      );

      // TranslateY: hold 0 during pinch → slide off in exit direction with an
      // accelerating ease (starts slow, picks up speed) → instant jump to
      // enterStart (offscreen on opposite side) → slide back to 0 with a
      // decelerating ease. The `runOnJS(commitSwap)` in the exit step ensures
      // the state update lands while the card is at translateY = exitTranslate;
      // the 0-duration jump to enterStart puts the incoming render offscreen.
      cardTranslateY.value = withSequence(
        withTiming(0, { duration: PINCH_DURATION_MS }),
        withTiming(
          exitTranslate,
          { duration: EXIT_DURATION_MS, easing: EXIT_EASING },
          (finished) => {
            if (finished === true) {
              runOnJS(commitSwap)();
            }
          },
        ),
        withTiming(enterStart, { duration: 0 }),
        withTiming(0, { duration: ENTER_DURATION_MS, easing: ENTER_EASING }),
      );

      // Opacity: 1 during pinch → fade to 0 across the exit (same easing as
      // translate so fade and motion stay locked together) → hold 0 during
      // the jump → fade back to 1 during enter. The final `finished` callback
      // unlocks the guard.
      cardOpacity.value = withSequence(
        withTiming(1, { duration: PINCH_DURATION_MS }),
        withTiming(0, { duration: EXIT_DURATION_MS, easing: EXIT_EASING }),
        withTiming(0, { duration: 0 }),
        withTiming(
          1,
          { duration: ENTER_DURATION_MS, easing: ENTER_EASING },
          (finished) => {
            if (finished === true) {
              runOnJS(unlock)();
            }
          },
        ),
      );
    },
    [currentDeckIndex, cardScale, cardTranslateY, cardOpacity],
  );

  // ── Action handlers ────────────────────────────────────────────────────────

  const handleDislike = useCallback(() => {
    animateDeckTransition(1);
  }, [animateDeckTransition]);

  const handleLike = useCallback(() => {
    // Preflight guard: if the current deck candidate is already a friend or
    // has already been sent a pending request, show an alert and skip the
    // modal entirely. The backend is the source of truth (returns 409
    // already_friends / already_pending) — this is a UX improvement.
    const target = deck[currentDeckIndex];
    if (target !== undefined) {
      const result = preflight(target.user_id);
      if (!result.canSend) {
        const fullName = `${target.first_name ?? ''} ${target.last_name ?? ''}`.trim();
        Alert.alert(
          t(`friendRequests.preflight.${result.reason}.title`),
          t(`friendRequests.preflight.${result.reason}.message`).replace('{name}', fullName),
        );
        return;
      }
    }

    // Like opens the send-request confirmation modal. Only after the user
    // confirms twice AND the pleasewait animation completes does the deck
    // actually advance — see handleRequestConfirmed below.
    setRequestModalVisible(true);
  }, [currentDeckIndex, deck, preflight]);

  const handleRequestCancel = useCallback(() => {
    setRequestModalVisible(false);
  }, []);

  const handleRequestConfirmed = useCallback(() => {
    const currentDeck = deck[currentDeckIndex];
    if (currentDeck !== undefined) {
      sendRequestMutation.mutate({ toUserId: currentDeck.user_id });
    }
    animateDeckTransition(1);
    setSnackbarMsg(t('landing.likeSent'));
  }, [animateDeckTransition, currentDeckIndex, deck, sendRequestMutation]);

  const handleUndo = useCallback(() => {
    animateDeckTransition(-1);
  }, [animateDeckTransition]);

  const handleSuperLike = useCallback(() => {
    // Defensive guard: if the deck is exhausted the Star button is hidden
    // (CollapsingActionBar returns null), but guard here as well.
    const currentDeck = deck[currentDeckIndex];
    if (!currentDeck) return;

    if (!isBookmarked(currentDeck.user_id)) {
      addBookmark(currentDeck).catch(console.warn);
      setSnackbarMsg(t('landing.bookmark.added'));
    } else {
      removeBookmark(currentDeck.user_id).catch(console.warn);
      setSnackbarMsg(t('landing.bookmark.removed'));
    }
    // Deck index does NOT change. tabBarHidden.value does NOT reset.
  }, [currentDeckIndex, deck, isBookmarked, addBookmark, removeBookmark]);

  const handleSnackbarDismiss = useCallback(() => {
    setSnackbarMsg(null);
  }, []);

  // ── Auto-fetch next page near the end of the loaded pool ──────────────────
  // Fires when the user is NEAR_END_THRESHOLD cards from the end of the
  // current pool AND a next page exists AND no fetch is already in-flight.
  // A `useRef` guard (`nextPageFiredRef`) prevents firing more than once for
  // the same deck length, complementing React Query's built-in deduplication.
  const nextPageFiredRef = useRef(false);
  useEffect(() => {
    const nearEnd = currentDeckIndex >= deck.length - NEAR_END_THRESHOLD;
    if (nearEnd && hasNextPage && !isFetchingNextPage && !nextPageFiredRef.current) {
      nextPageFiredRef.current = true;
      void fetchNextPage();
    }
    // Reset the guard once a new page lands (deck.length grows) so the
    // threshold can fire again when the user approaches the new end.
    if (!nearEnd) {
      nextPageFiredRef.current = false;
    }
  }, [currentDeckIndex, deck.length, hasNextPage, isFetchingNextPage, fetchNextPage]);

  // ── Loading / error gates ──────────────────────────────────────────────────
  // Loading: first fetch in flight with no data yet. Error: network fetch
  // failed AND we have no cached data (TanStack Query `isError`). Each
  // renders inline so the header + tab bar stay mounted.

  if (deckQuery.isLoading && deck.length === 0) {
    return (
      <View testID="marriage-landing-screen" style={{ flex: 1 }}>
        <HeaderBar />
        <LoadingState message={t('common.loading')} />
      </View>
    );
  }

  if (deckQuery.isError && deck.length === 0) {
    return (
      <View testID="marriage-landing-screen" style={{ flex: 1 }}>
        <HeaderBar />
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 16 }}>
          <EmptyState
            title={t('common.error')}
            description={t('landing.errors.deckLoadFailed')}
          />
          <Button
            label={t('common.retry')}
            variant="primary"
            size="sm"
            fullWidth={false}
            onPress={() => { void deckQuery.refetch(); }}
            testID="deck-retry-button"
          />
        </View>
      </View>
    );
  }

  // ── Filtered-out empty state (state branch #3) ─────────────────────────────
  // Renders when every candidate has been excluded by the user's active filters.
  // Gate: data loaded (not initial load, not fetching next page) but deck empty.
  // Visually distinct from DeckRefreshingAnimation (branch #4) by this guard:
  //   - this branch: !isLoading && !isFetchingNextPage
  //   - animation branch: currentDeckIndex >= deck.length && isFetchingNextPage
  if (deck.length === 0 && !deckQuery.isLoading && !isFetchingNextPage) {
    return (
      <View testID="marriage-landing-screen" style={{ flex: 1 }}>
        <HeaderBar />
        <View
          testID="deck-filtered-out-empty-state"
          style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 16 }}
        >
          <EmptyState
            title={t('deck.filteredOutTitle')}
            description={t('deck.filteredOutBody')}
            testID="deck-filtered-out-empty-state-content"
          />
          <Button
            label={t('deck.filteredOutCta')}
            variant="primary"
            size="md"
            fullWidth={false}
            onPress={() => { navigation.navigate('FilterScreen'); }}
            testID="deck-filtered-out-open-filters"
          />
        </View>
      </View>
    );
  }

  return (
    <View testID="marriage-landing-screen" style={{ flex: 1 }}>
      {/* Sticky header — unread dot driven by real useNotificationsQuery (17.F2.5) */}
      <HeaderBar />

      {/* Scrollable content */}
      <Animated.ScrollView
        ref={scrollRef as React.RefObject<ScrollView>}
        testID="marriage-landing-scroll"
        onScroll={scrollHandler}
        scrollEventThrottle={16}
        contentContainerStyle={{ paddingBottom: 200 }}
      >
        {/* Deck-transition wrapper — animates the card in/out on index change. */}
        <Animated.View style={cardAnimatedStyle} testID="deck-card-wrapper">
          {currentDeckIndex >= deck.length ? (
            /* Between-deck loading state — next page is in-flight (or pending
               the auto-fetch trigger). Three-dot pulse animation (story 17.F6.2). */
            <DeckRefreshingAnimation
              testID="deck-next-page-loading"
            />
          ) : (
            /* Active deck card — index is in bounds */
            <DeckCard deck={deck[currentDeckIndex]!} />
          )}
        </Animated.View>
      </Animated.ScrollView>

      {/* Floating 4-button action bar — hidden during between-deck loading */}
      {currentDeckIndex < deck.length && (
        <CollapsingActionBar
          onPass={handleDislike}
          onLike={handleLike}
          onUndo={handleUndo}
          onSuperLike={handleSuperLike}
          hidden={tabBarHidden}
          isSuperLikeActive={isBookmarked(deck[currentDeckIndex]?.user_id ?? '')}
        />
      )}

      {/* Local snackbar */}
      <Snackbar
        visible={snackbarMsg !== null}
        message={snackbarMsg ?? ''}
        onDismiss={handleSnackbarDismiss}
        duration={3000}
      />

      {/* Send-request confirmation modal — Like button opens it; the deck
          advance only fires after the two-step Yes + pleasewait sequence. */}
      <SendRequestModal
        visible={requestModalVisible}
        userId={deck[currentDeckIndex]?.user_id ?? ''}
        targetName={
          `${deck[currentDeckIndex]?.first_name ?? ''} ${deck[currentDeckIndex]?.last_name ?? ''}`.trim()
        }
        onCancel={handleRequestCancel}
        onConfirmed={handleRequestConfirmed}
      />
    </View>
  );
}
