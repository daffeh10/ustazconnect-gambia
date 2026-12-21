// Search-engine facts shared by the sitemap, the homepage and the landing pages,
// so they all agree on the site's name and on which pages are worth indexing.

import { ALL_LOCATIONS, ALL_SUBJECTS } from '@/lib/constants'
import { toSeoSlug } from '@/lib/seo-slugs'
import {
  tutorServesLocation,
  tutorTeachesSubject,
  type PublicTutor,
} from '@/lib/tutor-listing'

export const SITE_NAME = 'TutorConnect Gambia'
// The spellings people actually type. Google reads these from the WebSite
// structured data when it decides what name to show for the site.
export const SITE_ALTERNATE_NAMES = ['Tutor Connect Gambia', 'TutorConnect', 'Tutor Connect']
export const SUPPORT_EMAIL = 'tutorconnectgambia@gmail.com'
export const SITE_DESCRIPTION =
  'Find private tutors in The Gambia for Quran, maths, English, science and WASSCE. Compare reviewed tutors by area and price, then book and pay securely.'

// Official social pages, once they exist. Google uses these to tie the brand's
// profiles to the website, which helps a search for the name find the site.
export const SOCIAL_PROFILE_URLS: string[] = []

export function getSiteUrl() {
  return (process.env.NEXT_PUBLIC_SITE_URL || 'https://tutorconnectgambia.com').replace(/\/$/, '')
}

export function absoluteUrl(path: string) {
  return `${getSiteUrl()}${path.startsWith('/') ? path : `/${path}`}`
}

const PRIORITY_SUBJECT_TERMS = ['Quran', 'Math', 'English', 'WASSCE', 'Physics', 'Arabic']

/** Subjects that get their own "subject in area" landing page. */
export const SEO_PRIORITY_SUBJECTS = ALL_SUBJECTS.filter((subject) =>
  PRIORITY_SUBJECT_TERMS.some((term) => subject.toLowerCase().includes(term.toLowerCase()))
)

/** Areas that get their own "subject in area" landing page. */
export const SEO_PRIORITY_LOCATIONS = ALL_LOCATIONS.slice(0, 30)

export function landingPagePath(location: string, subject: string) {
  return `/tutors/${toSeoSlug(location)}/${toSeoSlug(subject)}`
}

export interface LandingPageLink {
  location: string
  subject: string
  href: string
  tutorCount: number
}

/**
 * The subject-and-area pages that have at least one tutor to show. Pages with
 * none are noindex, so only these are put in the sitemap or linked internally.
 */
export function getLandingPagesWithTutors(tutors: PublicTutor[]): LandingPageLink[] {
  return SEO_PRIORITY_LOCATIONS.flatMap((location) =>
    SEO_PRIORITY_SUBJECTS.map((subject) => ({
      location,
      subject,
      href: landingPagePath(location, subject),
      tutorCount: tutors.filter(
        (tutor) => tutorTeachesSubject(tutor, subject) && tutorServesLocation(tutor, location)
      ).length,
    }))
  ).filter((page) => page.tutorCount > 0)
}

export type JsonLdObject = Record<string, unknown>

export function organizationJsonLd(): JsonLdObject {
  return {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    '@id': `${getSiteUrl()}/#organization`,
    name: SITE_NAME,
    alternateName: SITE_ALTERNATE_NAMES,
    url: `${getSiteUrl()}/`,
    logo: absoluteUrl('/icon.png'),
    email: SUPPORT_EMAIL,
    description: SITE_DESCRIPTION,
    address: {
      '@type': 'PostalAddress',
      addressLocality: 'Serrekunda',
      addressCountry: 'GM',
    },
    areaServed: { '@type': 'Country', name: 'The Gambia' },
    contactPoint: {
      '@type': 'ContactPoint',
      contactType: 'customer support',
      email: SUPPORT_EMAIL,
      areaServed: 'GM',
      availableLanguage: ['English'],
    },
    ...(SOCIAL_PROFILE_URLS.length > 0 ? { sameAs: SOCIAL_PROFILE_URLS } : {}),
  }
}

export function websiteJsonLd(): JsonLdObject {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    '@id': `${getSiteUrl()}/#website`,
    name: SITE_NAME,
    alternateName: SITE_ALTERNATE_NAMES,
    url: `${getSiteUrl()}/`,
    inLanguage: 'en',
    publisher: { '@id': `${getSiteUrl()}/#organization` },
  }
}

export interface BreadcrumbItem {
  name: string
  /** Omit for the current page, which is the last crumb. */
  path?: string
}

export function breadcrumbJsonLd(items: BreadcrumbItem[]): JsonLdObject {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: item.name,
      ...(item.path ? { item: absoluteUrl(item.path) } : {}),
    })),
  }
}
