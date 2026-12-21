/**
 * ProfileScrollView — ordered section catalog for profile display.
 *
 * Renders the 14 profile sections in a fixed top-to-bottom order. Each
 * section independently returns `null` if its content would be empty — no
 * empty wrapper markup is produced.
 *
 * Photos (owner request, 2026-12-20): the 2nd gallery picture is shown full
 * width after Future plans, the 3rd after Parents, and the full Photos grid
 * after Siblings. All three come from the same gallery, so they appear only
 * when this viewer has one: always on the own preview, for a friend only when
 * the response carries a gallery (the person allows friends or everyone), and
 * never on a connection request or the deck.
 *
 * This component is consumed by:
 * - `MarriageLandingScreen` (story 12.4) with `viewer="other"`.
 * - `MyProfileScreen` (story 12.5) with `viewer="self"`.
 *
 * It does NOT contain a native `ScrollView` — callers wrap it in their own
 * scroll surface (FlatList header, ScrollView, etc.) to keep scroll
 * coordination under caller control.
 *
 * @module features/profile-sections/ProfileScrollView
 */

import React from 'react';
import { View } from 'react-native';

import type { PhotoDisplayPhoto } from '@/types/api/DisplayPhoto';
import type { PublicProfile } from '@/types/api/UserProfile';
import type { DummyOverlay, ProfileViewer } from '@/types/DummyOverlay';

import { HeroBlock } from './sections/HeroBlock';
import { AboutMeSection } from './sections/AboutMeSection';
import { MarriageIntentionsSection } from './sections/MarriageIntentionsSection';
import { FaithSection } from './sections/FaithSection';
import { FuturePlansSection } from './sections/FuturePlansSection';
import { ProfileGallerySection } from './sections/ProfileGallerySection';
import { ProfileInlinePhoto } from './sections/ProfileInlinePhoto';
import { PersonalitySection } from './sections/PersonalitySection';
import { EducationSection } from './sections/EducationSection';
import { ProfessionalCareerSection } from './sections/ProfessionalCareerSection';
import { ParentsSection } from './sections/ParentsSection';
import { AddressSection } from './sections/AddressSection';
import { SiblingsSection } from './sections/SiblingsSection';
import { VerifiedProfileSection } from './sections/VerifiedProfileSection';
import {
  ContactActionsSection,
} from './sections/ContactActionsSection';
import type { ContactActionSource } from './sections/ContactActionsSection';

// ── Types ─────────────────────────────────────────────────────────────────────

export interface ProfileScrollViewProps {
  readonly profile: PublicProfile & DummyOverlay;
  readonly viewer: ProfileViewer;
  /**
   * When `false`, `ContactActionsSection` is skipped entirely — no phone row,
   * no share button, no disabled Favourite/Block/Report triad.
   *
   * Defaults to `true` so phase-12 callers (`MyProfileScreen`, pre-deck
   * `MarriageLandingScreen`) continue to render `ContactActionsSection`
   * unchanged.
   *
   * Used by `OtherProfileScreen` (story 13.4) to hide contact details when
   * the viewer is viewing a *pending-request* sender's profile — closing the
   * phone-number leak identified in brainstorm Q13 / S5.
   */
  readonly contactVisible?: boolean;
  /**
   * Which surface is displaying this profile.
   *
   * Forwarded to `ContactActionsSection` to control whether the block action
   * row is rendered. When `'friend'` or `'request'`, the block row is shown.
   * When `'deck'` or omitted, the block row is hidden.
   *
   * Story 17.F4.4 — block button on OtherProfileScreen (ContactActionsSection).
   */
  readonly source?: ContactActionSource;
  /**
   * Refetches the profile when a signed photo URL has expired. Forwarded to
   * the gallery section.
   */
  readonly onPhotoExpired?: () => Promise<unknown>;
  /**
   * Own preview only (`viewer='self'`): the owner's own clear photos for the
   * gallery section. Ignored for other viewers, whose gallery comes from the
   * response.
   */
  readonly ownGallery?: readonly PhotoDisplayPhoto[];
  /** Own preview only: shows the "Others see this blurred" badge on the hero. */
  readonly blurredForOthers?: boolean;
}

// ── Component ─────────────────────────────────────────────────────────────────

/**
 * Renders the 14 profile sections in fixed order.
 *
 * Sections that would be empty return `null` and leave no wrapper markup in
 * the tree. Callers can assert section presence/absence in tests by querying
 * the section's `testID` prop.
 */
export function ProfileScrollView({
  profile,
  viewer,
  contactVisible = true,
  source,
  onPhotoExpired,
  ownGallery,
  blurredForOthers,
}: ProfileScrollViewProps): React.ReactElement {
  // Own preview: own photos. Friend: only what the response carries. Anything
  // else (deck, connection request) never shows a gallery, even if one was sent.
  const galleryPhotos =
    viewer === 'self' ? ownGallery : source === 'friend' ? profile.gallery : undefined;

  return (
    <View testID="profile-scroll-view">
      <HeroBlock profile={profile} viewer={viewer} blurredForOthers={blurredForOthers} />
      <AboutMeSection profile={profile} />
      <MarriageIntentionsSection profile={profile} />
      <FaithSection profile={profile} />
      <FuturePlansSection profile={profile} />
      <ProfileInlinePhoto
        photos={galleryPhotos}
        index={1}
        sex={profile.sex}
        onExpired={onPhotoExpired}
      />
      <PersonalitySection profile={profile} />
      <EducationSection profile={profile} />
      <ProfessionalCareerSection profile={profile} />
      <ParentsSection profile={profile} />
      <ProfileInlinePhoto
        photos={galleryPhotos}
        index={2}
        sex={profile.sex}
        onExpired={onPhotoExpired}
      />
      <AddressSection profile={profile} />
      <SiblingsSection profile={profile} />
      <ProfileGallerySection
        photos={galleryPhotos}
        sex={profile.sex}
        onExpired={onPhotoExpired}
      />
      <VerifiedProfileSection profile={profile} />
      {contactVisible && (
        <ContactActionsSection profile={profile} viewer={viewer} source={source} />
      )}
    </View>
  );
}
