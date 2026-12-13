/**
 * MyProfileScreen — own-profile preview and edit shell.
 *
 * Renders the logged-in user's own profile in two segments:
 * - **Preview tab**: `<ProfileScrollView profile={profile} viewer="self" />`
 *   with `<ShareProfileButton variant="row-link" />` appended at the bottom.
 * - **Edit tab** (stories 17.F7.2–17.F7.5): Each editable section is rendered
 *   with a `SectionPencil` in the top-right corner. Tapping a pencil sets
 *   `openModal` to the section's `EditModalKey`; a dispatch map renders the
 *   corresponding real edit modal (all modals shipped: 17.F7.3–17.F7.5).
 *
 * Non-editable sections (HeroBlock, VerifiedProfileSection, ProfileGallerySection)
 * render without pencil icons per scope decision documented in the phase PRD.
 *
 * The header shows: close X (goBack) left, full name + verified tick centre,
 * share icon-only right. The in-screen tab bar is a lightweight two-segment
 * row (NOT React Navigation stack tabs) driven by local `activeTab` state.
 *
 * Route param: `{ initialTab?: 'preview' | 'edit' }` — defaults to `'preview'`.
 *
 * @module features/profile/screens/MyProfileScreen
 */

import React, { useCallback, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { X, CheckCircle } from 'lucide-react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RouteProp } from '@react-navigation/native';
import type { AppTabsParamList } from '@/navigation/types';

import {
  Row,
  Column,
  Text,
  Heading,
  TouchableArea,
  Icon,
  Button,
  LoadingState,
  EmptyState,
  SectionPencil,
  Toast,
} from '@/components';
import { t } from '@/labels';
import { ProfileScrollView } from '@/features/profile-sections';
import type { DummyOverlay } from '@/types/DummyOverlay';
import type { UserProfile } from '@/types/api/UserProfile';
import { GallerySection } from '@/features/photos/components/GallerySection';
import type { GalleryToast } from '@/features/photos/components/GallerySection';
import { useGalleryQuery } from '@/features/photos/api';
import { ownPhotoToDisplayPhoto, ownPhotosBlurredForOthers } from '@/Helper/photoSource';
import { useOwnProfile } from '@/state/ownProfile/OwnProfileProvider';

import { ShareProfileButton } from '../components/ShareProfileButton';
import { AppearanceSection } from '../components/AppearanceSection';
import { AccountSection } from '../components/AccountSection';

import { AboutMeSection } from '../../profile-sections/sections/AboutMeSection';
import { MarriageIntentionsSection } from '../../profile-sections/sections/MarriageIntentionsSection';
import { FaithSection } from '../../profile-sections/sections/FaithSection';
import { FuturePlansSection } from '../../profile-sections/sections/FuturePlansSection';
import { PersonalitySection } from '../../profile-sections/sections/PersonalitySection';
import { EducationSection } from '../../profile-sections/sections/EducationSection';
import { ProfessionalCareerSection } from '../../profile-sections/sections/ProfessionalCareerSection';
import { ParentsSection } from '../../profile-sections/sections/ParentsSection';
import { AddressSection } from '../../profile-sections/sections/AddressSection';
import { SiblingsSection } from '../../profile-sections/sections/SiblingsSection';
import { HeroBlock } from '../../profile-sections/sections/HeroBlock';
import { VerifiedProfileSection } from '../../profile-sections/sections/VerifiedProfileSection';
import { ProfileGallerySection } from '../../profile-sections/sections/ProfileGallerySection';
import { AboutMeEditModal } from '../../profile-sections/sections/AboutMeEditModal';
import { MarriageIntentionsEditModal } from '../../profile-sections/sections/MarriageIntentionsEditModal';
import { FuturePlansEditModal } from '../../profile-sections/sections/FuturePlansEditModal';
import { PersonalityEditModal } from '../../profile-sections/sections/PersonalityEditModal';
import { ProfessionalCareerEditModal } from '../../profile-sections/sections/ProfessionalCareerEditModal';
import { AddressEditModal } from '../../profile-sections/sections/AddressEditModal';
import { ParentsEditModal } from '../../profile-sections/sections/ParentsEditModal';
import { EducationEditModal } from '../../profile-sections/sections/EducationEditModal';
import { FaithEditModal } from '../../profile-sections/sections/FaithEditModal';
import { SiblingsEditModal } from '../../profile-sections/sections/SiblingsEditModal';

// ── Navigation ────────────────────────────────────────────────────────────────

type MenuLocalParamList = {
  MenuHomeScreen: undefined;
  MyProfileScreen: { initialTab?: 'preview' | 'edit' } | undefined;
};

type MyProfileRoute = RouteProp<MenuLocalParamList, 'MyProfileScreen'>;
type MyProfileNav = NativeStackNavigationProp<AppTabsParamList>;

// ── Types ─────────────────────────────────────────────────────────────────────

/** The two in-screen segments. */
type TabKey = 'preview' | 'edit';

/**
 * Keys identifying each editable profile section.
 * Maps 1:1 to the modals shipped in stories 17.F7.3–17.F7.5.
 */
export type EditModalKey =
  | 'aboutMe'
  | 'marriageIntentions'
  | 'futurePlans'
  | 'personality'
  | 'professionalCareer'
  | 'address'
  | 'parents'
  | 'education'
  | 'faith'
  | 'siblings';

// ── EditSectionRow ─────────────────────────────────────────────────────────────

interface EditSectionRowProps {
  readonly children: React.ReactNode;
  readonly onEdit: () => void;
  readonly pencilTestID: string;
}

/**
 * Wraps a profile section with an absolutely-positioned `SectionPencil`
 * in the top-right corner so the pencil sits on top of the section header.
 */
function EditSectionRow({
  children,
  onEdit,
  pencilTestID,
}: EditSectionRowProps): React.ReactElement {
  return (
    <View style={rowStyles.wrapper}>
      {children}
      <View style={rowStyles.pencilContainer}>
        <SectionPencil onPress={onEdit} testID={pencilTestID} />
      </View>
    </View>
  );
}

const rowStyles = StyleSheet.create({
  wrapper: {
    position: 'relative',
  },
  pencilContainer: {
    position: 'absolute',
    top: 16,
    right: 16,
    zIndex: 1,
  },
});

// ── Component ─────────────────────────────────────────────────────────────────

/**
 * Renders the user's own profile with Preview / Edit tabs.
 *
 * - Preview: read-only `ProfileScrollView` + bottom share row-link.
 * - Edit: editable sections each decorated with a `SectionPencil`. Tapping a
 *   pencil opens a stub `EditModal` keyed to that section.
 * - Header: close X → goBack, verified name centre, share icon-only right.
 */
export function MyProfileScreen(): React.ReactElement {
  const navigation = useNavigation<MyProfileNav>();
  const route = useRoute<MyProfileRoute>();
  const insets = useSafeAreaInsets();
  const { profile: ownProfile, status: ownStatus, refresh: refreshOwn } = useOwnProfile();

  const galleryQuery = useGalleryQuery();
  const ownGalleryPhotos = useMemo(
    () => (galleryQuery.data ?? []).map(ownPhotoToDisplayPhoto),
    [galleryQuery.data],
  );

  const initialTab: TabKey =
    route.params?.initialTab === 'edit' ? 'edit' : 'preview';

  const [activeTab, setActiveTab] = useState<TabKey>(initialTab);
  /** Which section's edit modal is currently open, or null if none. */
  const [openModal, setOpenModal] = useState<EditModalKey | null>(null);
  /** Message from the gallery section, or null when no toast is showing. */
  const [galleryToast, setGalleryToast] = useState<GalleryToast | null>(null);

  const handleDismissToast = useCallback(() => {
    setGalleryToast(null);
  }, []);

  const handleClose = useCallback(() => {
    navigation.goBack();
  }, [navigation]);

  const handleSelectPreview = useCallback(() => {
    setActiveTab('preview');
  }, []);

  const handleSelectEdit = useCallback(() => {
    setActiveTab('edit');
  }, []);

  const handleOpenModal = useCallback((key: EditModalKey) => {
    setOpenModal(key);
  }, []);

  const handleCloseModal = useCallback(() => {
    setOpenModal(null);
  }, []);

  // ── Loading / error gating ─────────────────────────────────────────────────
  if (ownProfile === null) {
    return (
      <View testID="my-profile-screen" style={{ flex: 1, paddingTop: insets.top }}>
        {ownStatus === 'error' ? (
          <Column gap="md" align="center" justify="center" flex>
            <EmptyState
              title={t('common.error')}
              description={t('myProfile.errors.loadFailed')}
            />
            <Button
              label={t('common.retry')}
              variant="primary"
              size="sm"
              fullWidth={false}
              onPress={() => { void refreshOwn(); }}
              testID="my-profile-retry-button"
            />
          </Column>
        ) : (
          <LoadingState message={t('common.loading')} />
        )}
      </View>
    );
  }

  // ── Display values ─────────────────────────────────────────────────────────

  const firstName = ownProfile.first_name ?? '';
  const lastName = ownProfile.last_name ?? '';
  const fullName = `${firstName} ${lastName}`.trim() || t('myProfile.nameFallback');
  const isVerified = ownProfile.profile_complete_verified === true;

  const profileSlice = {
    user_id: ownProfile.user_id,
    first_name: ownProfile.first_name,
  };

  const profileForSections = ownProfile as UserProfile & DummyOverlay;
  const blurredForOthers = ownPhotosBlurredForOthers(ownProfile);

  // ── Dispatch map: EditModalKey → () => ReactNode ───────────────────────────
  // All section modals are real components (stories 17.F7.3–17.F7.5).
  const editModalDispatch: Record<EditModalKey, () => React.ReactNode> = {
    aboutMe: () => (
      <AboutMeEditModal
        visible={openModal === 'aboutMe'}
        onClose={handleCloseModal}
      />
    ),
    marriageIntentions: () => (
      <MarriageIntentionsEditModal
        visible={openModal === 'marriageIntentions'}
        onClose={handleCloseModal}
      />
    ),
    futurePlans: () => (
      <FuturePlansEditModal
        visible={openModal === 'futurePlans'}
        onClose={handleCloseModal}
      />
    ),
    personality: () => (
      <PersonalityEditModal
        visible={openModal === 'personality'}
        onClose={handleCloseModal}
      />
    ),
    professionalCareer: () => (
      <ProfessionalCareerEditModal
        visible={openModal === 'professionalCareer'}
        onClose={handleCloseModal}
      />
    ),
    address: () => (
      <AddressEditModal
        visible={openModal === 'address'}
        onClose={handleCloseModal}
      />
    ),
    parents: () => (
      <ParentsEditModal
        visible={openModal === 'parents'}
        onClose={handleCloseModal}
      />
    ),
    education: () => (
      <EducationEditModal
        visible={openModal === 'education'}
        onClose={handleCloseModal}
      />
    ),
    faith: () => (
      <FaithEditModal
        visible={openModal === 'faith'}
        onClose={handleCloseModal}
      />
    ),
    siblings: () => (
      <SiblingsEditModal
        visible={openModal === 'siblings'}
        onClose={handleCloseModal}
      />
    ),
  };

  // Render the currently-open modal (if any).
  const activeModalNode: React.ReactNode =
    openModal !== null ? editModalDispatch[openModal]() : null;

  return (
    <View testID="my-profile-screen" style={{ flex: 1, paddingTop: insets.top }}>
      {/* ── Active edit modal (rendered outside scroll) ─────────────── */}
      {activeModalNode}

      {/* ── Header ──────────────────────────────────────────────────── */}
      <Row paddingX="lg" paddingY="md" align="center" justify="space-between">
        <TouchableArea
          onPress={handleClose}
          accessibilityLabel={t('myProfile.close')}
          testID="my-profile-close-button"
        >
          <Icon icon={X} size="lg" color="primary" />
        </TouchableArea>

        <Row gap="xs" align="center">
          <Heading variant="heading.sm">{fullName}</Heading>
          {isVerified && (
            <CheckCircle size={16} strokeWidth={2} />
          )}
        </Row>

        <ShareProfileButton
          profile={profileSlice}
          variant="icon-only"
          testID="my-profile-share-icon"
        />
      </Row>

      {/* ── In-screen tab bar ────────────────────────────────────────── */}
      <Row paddingX="lg" justify="center" gap="huge">
        <TouchableArea
          onPress={handleSelectPreview}
          accessibilityLabel={t('myProfile.tabs.preview')}
          testID="my-profile-tab-preview"
        >
          <Column align="center" gap="xs">
            <Text
              variant="label.md"
              color={activeTab === 'preview' ? 'brand' : 'secondary'}
            >
              {t('myProfile.tabs.preview')}
            </Text>
          </Column>
        </TouchableArea>

        <TouchableArea
          onPress={handleSelectEdit}
          accessibilityLabel={t('myProfile.tabs.edit')}
          testID="my-profile-tab-edit"
        >
          <Column align="center" gap="xs">
            <Text
              variant="label.md"
              color={activeTab === 'edit' ? 'brand' : 'secondary'}
            >
              {t('myProfile.tabs.edit')}
            </Text>
          </Column>
        </TouchableArea>
      </Row>

      {/* ── Tab content ──────────────────────────────────────────────── */}
      {activeTab === 'preview' ? (
        <ScrollView
          testID="my-profile-preview-scroll"
          contentContainerStyle={{ paddingBottom: 120 }}
        >
          <ProfileScrollView
            profile={profileForSections}
            viewer="self"
            ownGallery={ownGalleryPhotos}
            blurredForOthers={blurredForOthers}
            onPhotoExpired={galleryQuery.refetch}
          />
          <ShareProfileButton
            profile={profileSlice}
            variant="row-link"
            testID="my-profile-share-row-link"
          />
        </ScrollView>
      ) : (
        <ScrollView
          testID="my-profile-edit-scroll"
          contentContainerStyle={{ paddingBottom: 120 }}
        >
          {/* Non-editable: HeroBlock (no pencil per scope decision) */}
          <HeroBlock
            profile={profileForSections}
            viewer="self"
            blurredForOthers={blurredForOthers}
          />

          {/* Editable sections — each wrapped with a SectionPencil overlay */}
          <EditSectionRow
            onEdit={() => handleOpenModal('aboutMe')}
            pencilTestID="pencil-about-me"
          >
            <AboutMeSection profile={profileForSections} />
          </EditSectionRow>

          <EditSectionRow
            onEdit={() => handleOpenModal('marriageIntentions')}
            pencilTestID="pencil-marriage-intentions"
          >
            <MarriageIntentionsSection profile={profileForSections} />
          </EditSectionRow>

          <EditSectionRow
            onEdit={() => handleOpenModal('faith')}
            pencilTestID="pencil-faith"
          >
            <FaithSection profile={profileForSections} />
          </EditSectionRow>

          <EditSectionRow
            onEdit={() => handleOpenModal('futurePlans')}
            pencilTestID="pencil-future-plans"
          >
            <FuturePlansSection profile={profileForSections} />
          </EditSectionRow>

          {/* Non-editable: own gallery, always the owner's clear photos */}
          <ProfileGallerySection
            photos={ownGalleryPhotos}
            sex={ownProfile.sex}
            onExpired={galleryQuery.refetch}
          />

          <EditSectionRow
            onEdit={() => handleOpenModal('personality')}
            pencilTestID="pencil-personality"
          >
            <PersonalitySection profile={profileForSections} />
          </EditSectionRow>

          <EditSectionRow
            onEdit={() => handleOpenModal('education')}
            pencilTestID="pencil-education"
          >
            <EducationSection profile={profileForSections} />
          </EditSectionRow>

          <EditSectionRow
            onEdit={() => handleOpenModal('professionalCareer')}
            pencilTestID="pencil-professional-career"
          >
            <ProfessionalCareerSection profile={profileForSections} />
          </EditSectionRow>

          <EditSectionRow
            onEdit={() => handleOpenModal('parents')}
            pencilTestID="pencil-parents"
          >
            <ParentsSection profile={profileForSections} />
          </EditSectionRow>

          <EditSectionRow
            onEdit={() => handleOpenModal('address')}
            pencilTestID="pencil-address"
          >
            <AddressSection profile={profileForSections} />
          </EditSectionRow>

          <EditSectionRow
            onEdit={() => handleOpenModal('siblings')}
            pencilTestID="pencil-siblings"
          >
            <SiblingsSection profile={profileForSections} />
          </EditSectionRow>

          {/* Non-editable: VerifiedProfileSection (no pencil per scope decision) */}
          <VerifiedProfileSection profile={profileForSections} />

          {/* Appearance + Account settings */}
          <AppearanceSection />
          <GallerySection onToast={setGalleryToast} />
          <AccountSection />
        </ScrollView>
      )}

      <Toast
        visible={galleryToast !== null}
        message={galleryToast?.message ?? ''}
        tone={galleryToast?.tone}
        duration={5000}
        onDismiss={handleDismissToast}
      />
    </View>
  );
}
