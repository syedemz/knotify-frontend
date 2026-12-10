/**
 * Central image registry for the Knotify app.
 *
 * All screens and components import images from this registry — never via a
 * raw `require('...')` path. Swapping an asset is a one-line change here.
 *
 * @see architecture.md §5.2
 */
export const images = {
  onboarding: {
    /** Full-screen background used across most onboarding pages. */
    background: require('@/assets/images/onboarding/backgr.webp'),
    /** Knotify banner displayed on welcome/checkpoint pages. */
    banner: require('@/assets/images/onboarding/banner.webp'),
    /** Knotify logo shown on the welcome page. */
    logo: require('@/assets/images/onboarding/Logo.png'),
    /** Male gender tile image shown on the sex-selection page. */
    genderMale: require('@/assets/images/onboarding/male.webp'),
    /** Female gender tile image shown on the sex-selection page. */
    genderFemale: require('@/assets/images/onboarding/female.webp'),
  },
} as const;

/** Union of all keys in the onboarding image group. Extend per group as new groups are added. */
export type ImageKey = keyof typeof images.onboarding;
